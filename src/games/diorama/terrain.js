// 地形（島の上面）と、切り立った側面（土の地層→岩の底）。
import * as THREE from 'three/webgpu';
import { attribute, positionWorld, normalWorld, vec2, vec3, float, mix, smoothstep, color, max, clamp } from 'three/tsl';
import { N2, N3 } from './noisetex.js';
import { samp, triplanar, worldToViewNormal } from './pbr.js';
import { R, rim, height, surface, WATER } from './layout.js';
import { fbm3, noise3, smoothstep as ss } from './noise.js';

const NR = 150, NS = 420;

// 地面の法線（数値微分）
export function groundNormal(x, z, e = 0.02) {
  const hx = height(x + e, z) - height(x - e, z);
  const hz = height(x, z + e) - height(x, z - e);
  const n = new THREE.Vector3(-hx, 2 * e, -hz);
  return n.normalize();
}

function buildTop() {
  const pos = [], nor = [], surf = [], idx = [];
  // 中心
  const push = (x, z) => {
    const y = height(x, z);
    const n = groundNormal(x, z);
    pos.push(x, y, z); nor.push(n.x, n.y, n.z);
    surf.push(...surface(x, z, 1 - n.y));
  };
  push(0, 0);
  for (let i = 1; i <= NR; i++) {
    for (let j = 0; j < NS; j++) {
      const th = (j / NS) * Math.PI * 2;
      const r = rim(th) * (i / NR);
      push(Math.cos(th) * r, Math.sin(th) * r);
    }
  }
  const V = (i, j) => (i === 0 ? 0 : 1 + (i - 1) * NS + (j % NS));
  for (let j = 0; j < NS; j++) idx.push(0, V(1, j + 1), V(1, j));
  for (let i = 1; i < NR; i++) {
    for (let j = 0; j < NS; j++) {
      const a = V(i, j), b = V(i, j + 1), c = V(i + 1, j), d = V(i + 1, j + 1);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 4));
  g.setIndex(idx);
  return g;
}

function buildSkirt() {
  const K = 56;
  const pos = [], depth = [], idx = [];
  for (let j = 0; j <= NS; j++) {
    const th = (j / NS) * Math.PI * 2;
    const rr0 = rim(th);
    const ex = Math.cos(th) * rr0, ez = Math.sin(th) * rr0;
    const eh = height(ex, ez);
    for (let k = 0; k <= K; k++) {
      const t = k / K;
      // 上 15% はほぼ垂直な土の壁、その下で岩の底へすぼまる
      const shrink = 1 - 0.94 * Math.pow(ss(0.1, 1.0, t), 1.15);
      const y0 = eh - (0.04 + 0.55 * Math.min(t / 0.18, 1) * 0.5 + 2.6 * Math.pow(Math.max(0, t - 0.08), 1.35));
      const bx = Math.cos(th) * rr0 * shrink, bz = Math.sin(th) * rr0 * shrink;
      // 岩らしいでこぼこ（上端は地形にぴったり合わせるので 0）
      const amp = Math.min(1, t * 10) * (0.1 + 0.28 * t);
      const n1 = fbm3(bx * 0.9, y0 * 0.9, bz * 0.9, 5);
      const n2 = noise3(bx * 3.3, y0 * 4.5, bz * 3.3) * 0.25;
      const push = 1 + (n1 + n2) * amp / Math.max(0.3, rr0 * shrink) * 1.6;
      const x = bx * push, z = bz * push;
      const y = y0 + (k === 0 ? 0 : noise3(bx * 1.3 + 7, y0, bz * 1.3) * 0.12 * t);
      if (k === 0) pos.push(ex, eh, ez);
      else pos.push(x, y, z);
      depth.push(k === 0 ? 0 : eh - y);
    }
  }
  const W = K + 1;
  for (let j = 0; j < NS; j++) {
    for (let k = 0; k < K; k++) {
      const a = j * W + k, b = (j + 1) * W + k, c = a + 1, d = b + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  // 底の先端（閉じる）
  const tip = pos.length / 3;
  pos.push(0.1, -2.85, -0.05); depth.push(3.0);
  for (let j = 0; j < NS; j++) idx.push(j * W + K, (j + 1) * W + K, tip);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('sdepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function topMaterial(lite) {
  const m = new THREE.MeshStandardNodeMaterial();
  const s = attribute('surf', 'vec4');
  const grassW = s.x, pathW = s.y, rockW = s.z, wetW = s.w;
  const p = positionWorld;
  const T0 = N2(p.xz.mul(0.225)), T1 = N2(p.xz.mul(1.25));
  const big = T0.r, mid = T1.g;
  // 写真テクスチャ（Poly Haven）。同じ模様の繰り返しが見えないよう、2つの大きさを低周波ノイズで混ぜる
  const rot = (v, a) => vec2(v.x.mul(Math.cos(a)).sub(v.y.mul(Math.sin(a))), v.x.mul(Math.sin(a)).add(v.y.mul(Math.cos(a))));
  const anti = smoothstep(0.35, 0.65, T0.g);
  const G1 = samp('ground', p.xz.mul(1.4)), G2 = samp('ground', rot(p.xz, 1.1).mul(0.93).add(0.37));
  const P1 = samp('path', p.xz.mul(1.6)), P2 = samp('path', rot(p.xz, 2.3).mul(1.1).add(0.61));
  const M = samp('mud', p.xz.mul(1.5));
  const mixS = (A, B, t) => ({ c: mix(A.c, B.c, t), n: mix(A.n, B.n, t), r: mix(A.r, B.r, t) });
  // スマホでは1回だけ読む（テクスチャ読み出しを減らす）
  const G = lite ? G1 : mixS(G1, G2, anti), P = lite ? P1 : mixS(P1, P2, anti);

  // 色味は島の雰囲気に合わせて少し整える（草地は緑寄り、明るさに大きなムラ）
  const cGround = G.c.mul(vec3(0.82, 0.95, 0.62)).mul(mix(float(0.75), float(1.1), big));
  const cDirt = P.c.mul(vec3(1.0, 0.93, 0.82)).mul(mix(float(0.85), float(1.08), mid));
  const cRock = mix(P.c, vec3(0.42, 0.4, 0.37), 0.55);
  const cMud = M.c.mul(0.8);

  let c = cGround.mul(grassW).add(cDirt.mul(pathW)).add(cRock.mul(rockW));
  const wsum = grassW.add(pathW).add(rockW);
  c = mix(cMud, c.div(max(wsum, 0.001)), clamp(wsum, 0, 1));
  // 濡れると暗く
  c = c.mul(mix(float(1), float(0.55), wetW));
  // 水の下は泥と藻
  const under = smoothstep(WATER + 0.01, WATER - 0.12, p.y);
  c = mix(c, mix(color(0x2a2a17), color(0x39401c), mid).mul(M.c.mul(2.2)), under);
  m.colorNode = c;

  const wn = (k) => k.div(max(wsum, 0.001)).mul(clamp(wsum, 0, 1));
  const rest = float(1).sub(clamp(wsum, 0, 1));
  const r = G.r.mul(wn(grassW)).add(P.r.mul(wn(pathW.add(rockW)))).add(M.r.mul(rest));
  m.roughnessNode = mix(r, float(0.35), wetW.mul(0.8));
  const dn = G.n.mul(wn(grassW)).add(P.n.mul(wn(pathW.add(rockW)))).add(M.n.mul(rest));
  m.normalNode = worldToViewNormal(normalWorld.add(vec3(dn.x, 0, dn.y).mul(0.9)).normalize());
  return m;
}

function skirtMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const d = attribute('sdepth', 'float');
  const p = positionWorld;
  const A = N3(p.mul(0.45));
  const warp = A.r.sub(0.5).mul(0.16);
  const dd = d.add(warp);
  // 上は土と石まじりの層、下は岩肌（どちらも Poly Haven の写真テクスチャを3方向から投影）
  const S = triplanar('soil', p, 1.5);
  const K = triplanar('cliff', p, 0.7);
  const t = smoothstep(0.4, 0.95, dd);
  // 地表すぐ下は黒っぽい表土
  const topsoil = smoothstep(0.14, 0.04, dd);
  let c = mix(S.c.mul(0.85), K.c.mul(vec3(0.95, 0.9, 0.85)), t);
  c = mix(c, c.mul(vec3(0.45, 0.38, 0.3)), topsoil);
  // 根っこの筋（表土〜粘土のあたり）
  const root = smoothstep(0.03, 0.0, N2(vec2(p.x.add(p.z), dd.mul(0.4))).g.sub(0.5).abs()).mul(smoothstep(0.55, 0.1, dd));
  c = mix(c, color(0x2a1d12), root.mul(0.7));
  // 下ほど暗く（島の影・湿り気）
  c = c.mul(mix(float(1), float(0.6), smoothstep(0.5, 3.0, d)));
  m.colorNode = c;
  m.roughnessNode = mix(S.r, K.r, t);
  m.normalNode = worldToViewNormal(normalWorld.add(mix(S.dn, K.dn, t).mul(1.1)).normalize());
  return m;
}

export function createTerrain({ lite = false } = {}) {
  const group = new THREE.Group();
  const top = new THREE.Mesh(buildTop(), topMaterial(lite));
  top.receiveShadow = true; top.castShadow = true;
  top.name = 'ground';
  const skirt = new THREE.Mesh(buildSkirt(), skirtMaterial());
  skirt.receiveShadow = true; skirt.castShadow = true;
  group.add(top, skirt);
  return { group, top, skirt };
}

export { R };
