// Poly Haven（CC0）の素材を読み込む。テクスチャは先に器だけ返し、届いたら差し替わる。
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const URLS = {
  ground_col: new URL('./assets/ground_col.webp', import.meta.url).href,
  ground_nrm: new URL('./assets/ground_nrm.webp', import.meta.url).href,
  path_col: new URL('./assets/path_col.webp', import.meta.url).href,
  path_nrm: new URL('./assets/path_nrm.webp', import.meta.url).href,
  mud_col: new URL('./assets/mud_col.webp', import.meta.url).href,
  mud_nrm: new URL('./assets/mud_nrm.webp', import.meta.url).href,
  soil_col: new URL('./assets/soil_col.webp', import.meta.url).href,
  soil_nrm: new URL('./assets/soil_nrm.webp', import.meta.url).href,
  cliff_col: new URL('./assets/cliff_col.webp', import.meta.url).href,
  cliff_nrm: new URL('./assets/cliff_nrm.webp', import.meta.url).href,
  // 曇り空 HDRI（kloofendal_overcast_puresky）の明るさを 1/2.5 にして 8bit に収めたもの
  sky: new URL('./assets/sky_lum.webp', import.meta.url).href,
  rock_moss_set_01: new URL('./assets/rock_moss_set_01.gltf.json', import.meta.url).href,
  rock_07: new URL('./assets/rock_07.gltf.json', import.meta.url).href,
  dead_tree_trunk: new URL('./assets/dead_tree_trunk.gltf.json', import.meta.url).href,
  tree_stump_01: new URL('./assets/tree_stump_01.gltf.json', import.meta.url).href,
  fern_02: new URL('./assets/fern_02.gltf.json', import.meta.url).href,
  walker: new URL('./assets/walker.gltf.json', import.meta.url).href,
  stone_fire_pit: new URL('./assets/stone_fire_pit.gltf.json', import.meta.url).href,
};

export const manager = new THREE.LoadingManager();
const texLoader = new THREE.TextureLoader(manager);
const gltfLoader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);

const texCache = new Map();
// col は sRGB、nrm は (法線X, 法線Y, 粗さ) のリニア。preload() の後に使う。
export function tex(name) { return texCache.get(name); }
let sky = null;
export function skyTexture() { return sky; }

const TEX = ['ground', 'path', 'mud', 'soil', 'cliff'].flatMap((n) => [n + '_col', n + '_nrm']);
export async function preload() {
  await Promise.all([
    ...TEX.map(async (name) => {
      const t = await texLoader.loadAsync(URLS[name]);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = name.endsWith('_col') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      texCache.set(name, t);
    }),
    texLoader.loadAsync(URLS.sky).then((t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      sky = t;
    }),
  ]);
}

// glTF（.gltf.json）はバイナリを base64 で埋め込んである。
// data: URL の読み込みを禁じるページ（Claude のアーティファクトなど）でも動くよう、
// ここで base64 をほどいて GLB に組み直し、ネットワークを通さずに解析する。
async function loadGltf(name) {
  const url = URLS[name];
  manager.itemStart(url);
  try {
    const js = await (await fetch(url)).json();
    const buf = js.buffers[0];
    const b64 = buf.uri.slice(buf.uri.indexOf(',') + 1);
    delete buf.uri;
    const raw = atob(b64);
    const bin = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
    const json = new TextEncoder().encode(JSON.stringify(js));
    const pad4 = (n) => (n + 3) & ~3;
    const jl = pad4(json.length), bl = pad4(bin.length);
    const glb = new Uint8Array(12 + 8 + jl + 8 + bl);
    const dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
    dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true);
    glb.set(json, 20); glb.fill(0x20, 20 + json.length, 20 + jl);
    dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004e4942, true);
    glb.set(bin, 28 + jl);
    return await gltfLoader.parseAsync(glb.buffer, '');
  } finally {
    manager.itemEnd(url);
  }
}

// アニメーション付きで欲しい時
export function gltf(name) {
  return loadGltf(name);
}

export function model(name) {
  return loadGltf(name).then((g) => g.scene);
}
