// 地形（島の上面）と、切り立った側面（土の地層→岩の底）。
import * as THREE from 'three/webgpu';
import {
  attribute, positionWorld, normalWorld, vec3, vec4, float, mix, smoothstep, color, cameraViewMatrix,
  mx_fractal_noise_float as fnoise, mx_worley_noise_float as worley, max, clamp,
} from 'three/tsl';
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

// ワールド空間の高さ関数 H から法線を求め、ビュー空間で返す
function bumped(H, n, scale, e = 0.004) {
  const p = positionWorld;
  const h0 = H(p);
  const hx = H(p.add(vec3(e, 0, 0))).sub(h0).div(e);
  const hy = H(p.add(vec3(0, e, 0))).sub(h0).div(e);
  const hz = H(p.add(vec3(0, 0, e))).sub(h0).div(e);
  const g = vec3(hx, hy, hz).mul(scale);
  const gt = g.sub(n.mul(g.dot(n))); // 面に沿った成分だけ
  const nw = n.sub(gt).normalize();
  return cameraViewMatrix.mul(vec4(nw, 0)).xyz.normalize();
}

function topMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const s = attribute('surf', 'vec4');
  const grassW = s.x, pathW = s.y, rockW = s.z, wetW = s.w;
  const p = positionWorld;
  const big = fnoise(p.xz.mul(0.9), 3).mul(0.5).add(0.5);
  const mid = fnoise(p.xz.mul(5.0), 3).mul(0.5).add(0.5);
  const fine = fnoise(p.xz.mul(26.0), 2).mul(0.5).add(0.5);

  // 土の道: 小石（ボロノイ）＋細かい凹凸
  const peb = worley(p.xz.mul(24.0));
  const pebMask = smoothstep(0.32, 0.12, peb).mul(smoothstep(0.35, 0.65, fnoise(p.xz.mul(3.0), 2).mul(0.5).add(0.5)));

  const cGround = mix(color(0x2f3a17), color(0x4f4a22), big.mul(0.7).add(fine.mul(0.3)));
  const cDirt = mix(color(0x5d4630), color(0x8a6c4b), mid.mul(0.6).add(fine.mul(0.4)));
  const cPeb = mix(color(0x7d776c), color(0xa49c8c), fine);
  const cRock = mix(color(0x5d5a55), color(0x8b877e), mid.mul(0.5).add(fine.mul(0.5)));
  const cMud = color(0x3a3024);

  let c = cGround.mul(grassW);
  c = c.add(mix(cDirt, cPeb, pebMask).mul(pathW));
  c = c.add(cRock.mul(rockW));
  const wsum = grassW.add(pathW).add(rockW);
  c = mix(cMud, c.div(max(wsum, 0.001)), clamp(wsum, 0, 1));
  // 濡れると暗く
  c = c.mul(mix(float(1), float(0.55), wetW));
  // 水の下は泥と藻
  const under = smoothstep(WATER + 0.01, WATER - 0.12, p.y);
  c = mix(c, mix(color(0x2a2a17), color(0x39401c), mid), under);
  m.colorNode = c;
  m.roughnessNode = mix(mix(float(0.95), float(0.82), rockW), float(0.5), wetW.mul(0.8));

  const H = (q) => {
    const gh = fnoise(q.xz.mul(30), 2).mul(0.0025);
    const dh = fnoise(q.xz.mul(14), 3).mul(0.004).add(smoothstep(0.34, 0.0, worley(q.xz.mul(24))).mul(0.006));
    const rh = fnoise(q.mul(5.0), 4).mul(0.025);
    return gh.mul(grassW).add(dh.mul(pathW)).add(rh.mul(rockW));
  };
  m.normalNode = bumped(H, normalWorld, 1.0);
  return m;
}

function skirtMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const d = attribute('sdepth', 'float');
  const p = positionWorld;
  const warp = fnoise(p.mul(1.7), 3).mul(0.08);
  const dd = d.add(warp);
  const n = fnoise(p.mul(6), 4).mul(0.5).add(0.5);
  const fine = fnoise(p.mul(30), 2).mul(0.5).add(0.5);
  // 地層: 表土（黒）→ 粘土（茶）→ 砂利まじり → 岩
  const band = fnoise(vec3(p.x.mul(0.6), dd.mul(9), p.z.mul(0.6)), 2).mul(0.5).add(0.5);
  const top = mix(color(0x1e1710), color(0x33261a), n);
  const clay = mix(color(0x5a3e26), color(0x7c5a3a), band.mul(0.7).add(fine.mul(0.3)));
  const grav = mix(color(0x6a5a48), color(0x8d8070), fine);
  const rock = mix(color(0x4a4640), color(0x7a756c), n.mul(0.6).add(fine.mul(0.4)));
  let c = mix(top, clay, smoothstep(0.1, 0.22, dd));
  c = mix(c, grav, smoothstep(0.42, 0.6, dd).mul(0.8));
  c = mix(c, rock, smoothstep(0.65, 1.1, dd));
  // 根っこの筋（表土〜粘土のあたり）
  const root = smoothstep(0.03, 0.0, fnoise(vec3(p.x.mul(4), dd.mul(1.5), p.z.mul(4)), 2).abs()).mul(smoothstep(0.55, 0.1, dd));
  c = mix(c, color(0x2a1d12), root.mul(0.8));
  // 小石
  const peb = smoothstep(0.25, 0.08, worley(p.mul(9)));
  c = mix(c, mix(color(0x8a8478), color(0x5c574f), fine), peb.mul(smoothstep(0.15, 0.4, dd)).mul(0.85));
  // 下ほど暗く（島の影・湿り気）
  c = c.mul(mix(float(1), float(0.6), smoothstep(0.5, 3.0, d)));
  m.colorNode = c;
  m.roughnessNode = float(0.92);
  const H = (q) => fnoise(q.mul(5), 4).mul(0.04).add(smoothstep(0.25, 0.08, worley(q.mul(9))).mul(0.02)).add(fnoise(q.mul(22), 2).mul(0.006));
  m.normalNode = bumped(H, normalWorld, 1.0, 0.006);
  return m;
}

export function createTerrain() {
  const group = new THREE.Group();
  const top = new THREE.Mesh(buildTop(), topMaterial());
  top.receiveShadow = true; top.castShadow = true;
  top.name = 'ground';
  const skirt = new THREE.Mesh(buildSkirt(), skirtMaterial());
  skirt.receiveShadow = true; skirt.castShadow = true;
  group.add(top, skirt);
  return { group, top, skirt };
}

export { R };
