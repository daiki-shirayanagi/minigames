// 峠で使う写真テクスチャ（Poly Haven, CC0）。col は sRGB、nrm は (法線X, 法線Y, 粗さ)。
import * as THREE from 'three/webgpu';
import { texture } from 'three/tsl';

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
