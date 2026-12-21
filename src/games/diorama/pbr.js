// Poly Haven の写真テクスチャをワールド座標で貼る小道具。
// nrm テクスチャは (法線X, 法線Y, 粗さ) を詰めてある。
import { texture, vec3, vec4, normalWorld, cameraViewMatrix } from 'three/tsl';
import { tex } from './assets.js';

export function samp(name, uv) {
  const C = texture(tex(name + '_col'), uv);
  const N = texture(tex(name + '_nrm'), uv);
  return { c: C.rgb, n: N.rg.mul(2).sub(1), r: N.b };
}

// ワールド法線 → ビュー法線（normalNode 用）
export function worldToViewNormal(n) {
  return cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();
}

// 3方向から投影（側面の崖用）。重みは法線の向き。
export function triplanar(name, p, scale) {
  const w0 = normalWorld.abs().pow(vec3(4));
  const w = w0.div(w0.x.add(w0.y).add(w0.z));
  const X = samp(name, p.zy.mul(scale)), Y = samp(name, p.xz.mul(scale)), Z = samp(name, p.xy.mul(scale));
  const c = X.c.mul(w.x).add(Y.c.mul(w.y)).add(Z.c.mul(w.z));
  const r = X.r.mul(w.x).add(Y.r.mul(w.y)).add(Z.r.mul(w.z));
  const dn = vec3(0, X.n.y, X.n.x).mul(w.x).add(vec3(Y.n.x, 0, Y.n.y).mul(w.y)).add(vec3(Z.n.x, Z.n.y, 0).mul(w.z));
  return { c, r, dn };
}
