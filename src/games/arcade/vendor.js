// コイン購入の演出。メダルプッシャーの販売機（medal/shop3d.js）を、台に合わせた色で使う。
// 重いので、初めて買う時にだけ読み込む
import * as THREE from 'three';
import { coinFace, starTile } from '../medal/theme.js';

// colors: { trim, ruby, dome, carpet: [地, 模様, 内側, 線], wall: [地, 模様, 線] }
export async function createVendor({ renderer, scene, camera, target, pose, render, burst, audio, onPhase, onArrive, colors: c, size }) {
  const [{ createShop }, { loadPhysics }, { C }] = await Promise.all([import('../medal/shop3d.js'), import('../medal/rapier.js'), import('../medal/physics.js')]);
  const RAPIER = await loadPhysics();
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const glow = (v) => new THREE.Color(v).multiplyScalar(0.18);
  const M = {
    gold: std({ color: '#f0be4a', metalness: 0.9, roughness: 0.28 }), face: std({ map: coinFace(false), bumpMap: coinFace(true), bumpScale: 1.4, metalness: 0.85, roughness: 0.3 }),
    trim: std({ color: c.trim, metalness: 0.9, roughness: 0.2 }), dark: std({ color: '#0c0a24', roughness: 0.8 }),
    ruby: std({ color: c.ruby, metalness: 0.4, roughness: 0.15, emissive: glow(c.ruby) }), turquoise: std({ color: c.dome, metalness: 0.45, roughness: 0.25, emissive: glow(c.dome) }),
    carpet: std({ map: starTile({ bg: c.carpet[0], fill: c.carpet[1], inner: c.carpet[2], line: c.carpet[3] }), roughness: 0.85 }),
    lattice: std({ map: starTile({ bg: c.wall[0], fill: c.wall[1], inner: c.wall[0], line: c.wall[2], lw: 9 }), metalness: 0.3, roughness: 0.45, envMapIntensity: 0.5 }),
  };
  const shop = createShop({
    RAPIER, renderer, M, coinGeo: new THREE.CylinderGeometry(C.coinR, C.coinR, C.coinHH * 2, 32, 1), environment: scene.environment, burst, audio, onPhase, onArrive,
    main: { scene, camera, target, pose, render },
  });
  shop.resize(...size);
  return shop;
}
