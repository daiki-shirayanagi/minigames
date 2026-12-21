// 峠で使う写真テクスチャ（Poly Haven, CC0）。col は sRGB、nrm は (法線X, 法線Y, 粗さ)。
import * as THREE from 'three/webgpu';
import { texture } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const URLS = {
  asphalt_col: new URL('./assets/asphalt_col.webp', import.meta.url).href,
  asphalt_nrm: new URL('./assets/asphalt_nrm.webp', import.meta.url).href,
  forest_col: new URL('./assets/forest_col.webp', import.meta.url).href,
  forest_nrm: new URL('./assets/forest_nrm.webp', import.meta.url).href,
  rock_col: new URL('./assets/rock_col.webp', import.meta.url).href,
  rock_nrm: new URL('./assets/rock_nrm.webp', import.meta.url).href,
  // 箱庭と共通の素材
  grass_col: new URL('../diorama/assets/ground_col.webp', import.meta.url).href,
  grass_nrm: new URL('../diorama/assets/ground_nrm.webp', import.meta.url).href,
  soil_col: new URL('../diorama/assets/soil_col.webp', import.meta.url).href,
  soil_nrm: new URL('../diorama/assets/soil_nrm.webp', import.meta.url).href,
  sky: new URL('../diorama/assets/sky_lum.webp', import.meta.url).href,
};
// Meshy で作った車（バイナリは base64 で埋め込み）
const CAR_URL = new URL('./assets/car.gltf.json', import.meta.url).href;

export const manager = new THREE.LoadingManager();
const loader = new THREE.TextureLoader(manager);
const cache = new Map();

export async function preload(anisotropy = 4) {
  await Promise.all(Object.entries(URLS).map(async ([name, url]) => {
    const t = await loader.loadAsync(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = name.endsWith('_col') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = anisotropy;
    cache.set(name, t);
  }));
}

export const tex = (name) => cache.get(name);

// 色・法線(xy)・粗さを一度に読む
export function samp(name, uv) {
  const C = texture(tex(name + '_col'), uv);
  const N = texture(tex(name + '_nrm'), uv);
  return { c: C.rgb, n: N.rg.mul(2).sub(1), r: N.b };
}

// .gltf.json の base64 をほどいて GLB に組み直し、ネットワークを通さずに解析する
// （data: URL の読み込みを禁じるページでも動くように）
const gltfLoader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
export async function loadCar() {
  manager.itemStart(CAR_URL);
  try {
    const js = await (await fetch(CAR_URL)).json();
    const buf = js.buffers[0];
    const raw = atob(buf.uri.slice(buf.uri.indexOf(',') + 1));
    delete buf.uri;
    const bin = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
    const json = new TextEncoder().encode(JSON.stringify(js));
    const pad4 = (n) => (n + 3) & ~3;
    const jl = pad4(json.length), bl = pad4(bin.length);
    const glb = new Uint8Array(28 + jl + bl);
    const dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
    dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true);
    glb.set(json, 20); glb.fill(0x20, 20 + json.length, 20 + jl);
    dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004e4942, true);
    glb.set(bin, 28 + jl);
    return (await gltfLoader.parseAsync(glb.buffer, '')).scene;
  } finally {
    manager.itemEnd(CAR_URL);
  }
}
