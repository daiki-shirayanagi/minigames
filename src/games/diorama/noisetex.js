// 手続きノイズを一度だけテクスチャに焼き、シェーダーではそれを読むだけにする（スマホで軽くするため）。
// R: 大きなうねり / G: 別のうねり / B: セル（小石・ひび）/ A: 細かいざらつき。どれも 0..1、縦横にループする。
import * as THREE from 'three/webgpu';
import { texture, vec2, vec3, abs, normalWorld } from 'three/tsl';

const S = 256;

function hashP(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function vnoise(x, y, P, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = fade(x - ix), fy = fade(y - iy);
  const w = (i) => ((i % P) + P) % P;
  const a = hashP(w(ix), w(iy), seed), b = hashP(w(ix + 1), w(iy), seed);
  const c = hashP(w(ix), w(iy + 1), seed), d = hashP(w(ix + 1), w(iy + 1), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u, v, P, oct, seed) {
  let s = 0, a = 0.5, n = 0, p = P;
  for (let i = 0; i < oct; i++) { s += a * vnoise(u * p, v * p, p, seed + i * 31); n += a; a *= 0.5; p *= 2; }
  return s / n;
}
function cells(u, v, P, seed) {
  const x = u * P, y = v * P;
  const ix = Math.floor(x), iy = Math.floor(y);
  let d = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cy = iy + j;
    const wx = ((cx % P) + P) % P, wy = ((cy % P) + P) % P;
    const px = cx + hashP(wx, wy, seed), py = cy + hashP(wx, wy, seed + 7);
    d = Math.min(d, Math.hypot(px - x, py - y));
  }
  return Math.min(1, d);
}

let tex = null;
export function noiseTexture() {
  if (tex) return tex;
  const data = new Uint8Array(S * S * 4);
  // コントラストを広げる（fbm は 0.5 付近に集まるので）
  const st = (x) => Math.max(0, Math.min(1, (x - 0.5) * 1.9 + 0.5));
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, k = (y * S + x) * 4;
      data[k] = st(fbm(u, v, 4, 6, 1)) * 255;
      data[k + 1] = st(fbm(u, v, 4, 6, 101)) * 255;
      data[k + 2] = cells(u, v, 16, 7) * 255;
      data[k + 3] = st(fbm(u, v, 16, 4, 201)) * 255;
    }
  }
  tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// 2D 座標で読む
export const N2 = (uv) => texture(noiseTexture(), uv);
// 頂点シェーダー用（ミップなし）
export const N2v = (uv) => texture(noiseTexture(), uv).level(0);
// 3D の位置から読む（3 面投影、法線で重み付け）
export function N3(p, n = normalWorld) {
  const w = abs(n).pow(vec3(4)).toVar();
  const ws = w.x.add(w.y).add(w.z);
  const a = N2(p.yz).mul(w.x), b = N2(p.zx.add(vec2(0.37, 0.11))).mul(w.y), c = N2(p.xy.add(vec2(0.71, 0.53))).mul(w.z);
  return a.add(b).add(c).div(ws);
}
