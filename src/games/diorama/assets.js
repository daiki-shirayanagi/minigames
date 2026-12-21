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

// アニメーション付きで欲しい時
export function gltf(name) {
  return gltfLoader.loadAsync(URLS[name]);
}

export function model(name) {
  return gltfLoader.loadAsync(URLS[name]).then((g) => g.scene);
}
