// 峠の景色: 地形（道の周りは切り土・盛り土）、舗装路、ガードレール、杉林、標識。
import * as THREE from 'three/webgpu';
import {
  attribute, positionWorld, normalWorld, vec2, vec3, vec4, float, mix, smoothstep, max, abs, clamp, fract, cameraViewMatrix, color, uv, texture,
} from 'three/tsl';
import { samp } from './assets.js';
import { ROAD_W as W, mountain, roadHeight, lateral } from './course.js';
import { mulberry32, fbm2 } from '../diorama/noise.js';
import { N2 } from '../diorama/noisetex.js';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const toView = (n) => cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();
const mixS = (A, B, t) => ({ c: mix(A.c, B.c, t), n: mix(A.n, B.n, t), r: mix(A.r, B.r, t) });

// ---------------- 地形 ----------------
export function buildTerrain(C, { spacing = 3 } = {}) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let n = 0; n < C.N; n++) {
    x0 = Math.min(x0, C.x[n]); x1 = Math.max(x1, C.x[n]); z0 = Math.min(z0, C.z[n]); z1 = Math.max(z1, C.z[n]);
  }
  const M = 170;
  x0 -= M; x1 += M; z0 -= M; z1 += M;
  const nx = Math.ceil((x1 - x0) / spacing) + 1, nz = Math.ceil((z1 - z0) / spacing) + 1;
  x1 = x0 + (nx - 1) * spacing; z1 = z0 + (nz - 1) * spacing;
  // 各頂点に一番近い道の点を「判子押し」で求める（総当たりより速い）
  const R = 80;
  const bestD = new Float32Array(nx * nz).fill(R * R), bestN = new Int32Array(nx * nz).fill(-1);
  const r = Math.ceil(R / spacing);
  for (let n = 0; n < C.N; n++) {
    const ci = Math.round((C.x[n] - x0) / spacing), cj = Math.round((C.z[n] - z0) / spacing);
    for (let j = Math.max(0, cj - r); j <= Math.min(nz - 1, cj + r); j++) {
      const dz = z0 + j * spacing - C.z[n];
      for (let i = Math.max(0, ci - r); i <= Math.min(nx - 1, ci + r); i++) {
        const dx = x0 + i * spacing - C.x[n], d = dx * dx + dz * dz, k = j * nx + i;
        if (d < bestD[k]) { bestD[k] = d; bestN[k] = n; }
      }
    }
  }
  let H = new Float32Array(nx * nz);
  const RD = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + i * spacing, z = z0 + j * spacing;
    const hm = mountain(x, z), n = bestN[k];
    if (n < 0) { H[k] = hm; RD[k] = 999; continue; }
    const { side, along } = lateral(C, n, x, z);
    let d = Math.abs(side);
    if ((n === 0 && along < 0) || (n === C.N - 1 && along > 0)) d = Math.hypot(side, along);
    const rh = roadHeight(C, n, Math.max(-W - 2, Math.min(W + 2, side))) - 0.7;
    // 法面: 高さの差が大きいほど幅を広く（最大でおよそ 45°）
    const width = 5 + 1.25 * Math.abs(hm - rh);
    const t = sstep(W + 2.6, W + 2.6 + width, d);
    H[k] = rh + (hm - rh) * t;
    RD[k] = d;
  }
  // つづら折りの間にできる折れ目をならす（道のすぐそばは動かさない）
  for (let it = 0; it < 3; it++) {
    const H2 = H.slice();
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i, w = sstep(W + 5, W + 14, RD[k]);
      if (w <= 0) continue;
      const avg = (H[k - 1] + H[k + 1] + H[k - nx] + H[k + nx] + H[k] * 4) / 8;
      H2[k] = H[k] + (avg - H[k]) * w;
    }
    H = H2;
  }
  const pos = new Float32Array(nx * nz * 3);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    pos[k * 3] = x0 + i * spacing; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z0 + j * spacing;
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let q = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('rd', new THREE.BufferAttribute(RD, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();

  // 高さを読む（木を置く用）
  function heightAt(x, z) {
    const fx = (x - x0) / spacing, fz = (z - z0) / spacing;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(nz - 2, Math.floor(fz)));
    const u = fx - i, v = fz - j, k = j * nx + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nx] * (1 - u) + H[k + nx + 1] * u) * v;
  }
  function roadDist(x, z) {
    const i = Math.round((x - x0) / spacing), j = Math.round((z - z0) / spacing);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return 999;
    return RD[j * nx + i];
  }
  return { geometry: g, heightAt, roadDist, bbox: { x0, x1, z0, z1 } };
}

// 遠景の山（粗い格子、近景の下に潜らせる）
export function buildFarTerrain(bbox, { size = 3200, cell = 40 } = {}) {
  const cx = (bbox.x0 + bbox.x1) / 2, cz = (bbox.z0 + bbox.z1) / 2;
  const n = Math.ceil((size * 2) / cell) + 1;
  const pos = new Float32Array(n * n * 3), rd = new Float32Array(n * n).fill(999);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx - size + i * cell, z = cz - size + j * cell, k = j * n + i;
    let y = mountain(x, z) - 1.5;
    const inside = x > bbox.x0 + cell && x < bbox.x1 - cell && z > bbox.z0 + cell && z < bbox.z1 - cell;
    if (inside) y -= 80;
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
  }
  const idx = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('rd', new THREE.BufferAttribute(rd, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function terrainMaterial({ lite }) {
  const m = new THREE.MeshStandardNodeMaterial();
  const p = positionWorld;
  const rd = attribute('rd', 'float');
  const slope = float(1).sub(normalWorld.y);
  const big = N2(p.xz.mul(0.0031)), mid = N2(p.xz.mul(0.023));
  const G = samp('grass', p.xz.mul(0.28));
  const F = samp('forest', p.xz.mul(0.2));
  const S = samp('soil', p.xz.mul(0.35));
  // 岩は斜面の向きに合わせて横から投影
  const side = abs(normalWorld.x).greaterThan(abs(normalWorld.z));
  const rp = side.select(p.zy, p.xy).mul(0.11);
  const Rk = samp('rock', rp);
  // 森の床（杉林の下）か草地か
  const forestW = clamp(smoothstep(0.35, 0.6, big.r).add(smoothstep(W + 6, W + 14, rd)).sub(0.5), 0, 1);
  let s = mixS(G, F, forestW);
  // 道ばたは土と砂利
  s = mixS(s, S, smoothstep(W + 7, W + 3, rd).mul(0.85));
  // 急な法面は岩
  const rockW = smoothstep(0.3, 0.5, slope.add(mid.g.sub(0.5).mul(0.15)));
  s = mixS(s, Rk, rockW);
  let c = s.c.mul(mix(float(0.7), float(1.15), big.g)).mul(vec3(0.92, 1.0, 0.82));
  // 遠く（木を植えていない所）は杉林の濃い緑で塗る
  const farForest = smoothstep(120, 160, rd).mul(float(1).sub(rockW));
  const conifer = mix(color(0x16230f), color(0x2b3a1a), mid.r).mul(mix(float(0.6), float(1.2), big.b));
  c = mix(c, conifer, farForest);
  m.colorNode = c;
  m.roughnessNode = mix(s.r, float(0.95), farForest);
  if (lite) m.normalNode = toView(normalWorld);
  else m.normalNode = toView(normalWorld.add(vec3(s.n.x, 0, s.n.y).mul(mix(float(0.8), float(0.1), farForest))).normalize());
  return m;
}

// ---------------- 道路 ----------------
// 断面（横位置, 下がり量）。外側は地面の中へ潜るスカート
const SECTION = [
  [-W - 3.4, -1.8], [-W - 2.3, -0.2], [-W - 0.6, -0.03], [-W, 0], [-W / 2, 0], [0, 0], [W / 2, 0], [W, 0], [W + 0.6, -0.03], [W + 2.3, -0.2], [W + 3.4, -1.8],
];
export function buildRoad(C) {
  const K = SECTION.length;
  const pos = new Float32Array(C.N * K * 3), lat = new Float32Array(C.N * K), sv = new Float32Array(C.N * K);
  for (let n = 0; n < C.N; n++) {
    const lx = C.tz[n], lz = -C.tx[n];
    for (let k = 0; k < K; k++) {
      const [s, drop] = SECTION[k], v = n * K + k;
      pos[v * 3] = C.x[n] + lx * s;
      pos[v * 3 + 1] = roadHeight(C, n, Math.max(-W - 0.6, Math.min(W + 0.6, s))) + drop;
      pos[v * 3 + 2] = C.z[n] + lz * s;
      lat[v] = s; sv[v] = n;
    }
  }
  const idx = [];
  for (let n = 0; n < C.N - 1; n++) for (let k = 0; k < K - 1; k++) {
    const a = n * K + k, b = a + 1, c = a + K, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('lat', new THREE.BufferAttribute(lat, 1));
  g.setAttribute('sv', new THREE.BufferAttribute(sv, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function roadMaterial({ lite, startS, finishS }) {
  const m = new THREE.MeshStandardNodeMaterial();
  const lat = attribute('lat', 'float'), s = attribute('sv', 'float');
  const al = abs(lat);
  const ruv = vec2(lat, s);
  const A1 = samp('asphalt', ruv.mul(0.3));
  const A = lite ? A1 : mixS(A1, samp('asphalt', ruv.mul(0.083).add(0.31)), 0.4);
  const big = N2(ruv.mul(vec2(0.04, 0.012))), mid = N2(ruv.mul(vec2(0.25, 0.05)));
  // 補修跡のつぎはぎ（色の違うアスファルト）
  const patch = smoothstep(0.62, 0.64, big.g).mul(smoothstep(W - 0.2, W - 0.6, al));
  let c = A.c.mul(vec3(0.95, 0.95, 0.97)).mul(mix(float(0.8), float(1.12), big.r));
  c = mix(c, c.mul(0.68), patch);
  // タイヤの通り道は少し黒く、つるつる
  const track = smoothstep(0.55, 0.1, abs(al.sub(W / 2))).mul(0.25);
  c = c.mul(float(1).sub(track.mul(0.45)));
  // 白線（外側線）と黄色のセンターライン
  const wear = smoothstep(0.25, 0.55, mid.r).mul(0.35).add(0.65);
  const edge = smoothstep(0.012, 0.0, abs(al.sub(W - 0.3)).sub(0.075));
  const center = smoothstep(0.012, 0.0, al.sub(0.075));
  // スタートとゴールの線（ゴールは市松模様）
  const startL = smoothstep(0.02, 0.0, abs(s.sub(startS)).sub(0.25)).mul(step(al, W));
  const fz = s.sub(finishS);
  const inFin = smoothstep(0.02, 0.0, abs(fz).sub(1.2)).mul(step(al, W));
  const checker = fract(lat.mul(0.5).add(0.5).floor().add(fz.mul(0.833).floor()).mul(0.5)).mul(2);
  c = mix(c, color(0xe8e6df), edge.add(startL).mul(wear).clamp(0, 1));
  c = mix(c, color(0xe8a41c).mul(0.9), center.mul(wear));
  c = mix(c, mix(color(0x111111), color(0xeeeeee), checker), inFin);
  // 路肩（砂利と土）
  const S = samp('soil', ruv.mul(0.4));
  const shoulder = smoothstep(W + 0.25, W + 0.9, al);
  c = mix(c, S.c.mul(0.85), shoulder);
  m.colorNode = c;
  const paint = clamp(edge.add(center).add(startL).add(inFin), 0, 1);
  let rgh = mix(A.r.mul(0.95).add(0.05), float(0.55), paint);
  rgh = mix(rgh, rgh.mul(0.8), track);
  m.roughnessNode = mix(rgh, S.r, shoulder);
  const dn = mix(A.n, S.n, shoulder).mul(mix(float(1), float(0.3), paint));
  m.normalNode = lite ? toView(normalWorld) : toView(normalWorld.add(vec3(dn.x, 0, dn.y).mul(0.7)).normalize());
  return m;
}
const step = (x, edge) => float(1).sub(smoothstep(edge - 0.01, edge, x)); // x < edge で 1

// ---------------- ガードレール ----------------
// 道の片側の下がり具合を見て、谷側にだけ付ける。rail[side][n] = 1 なら壁あり
export function railSides(C) {
  const rail = { L: new Uint8Array(C.N), R: new Uint8Array(C.N) };
  for (const [key, sg] of [['L', 1], ['R', -1]]) {
    const a = rail[key];
    for (let n = 0; n < C.N; n++) {
      const lx = C.tz[n], lz = -C.tx[n];
      const o = sg * (W + 9);
      const h = mountain(C.x[n] + lx * o, C.z[n] + lz * o);
      a[n] = h < roadHeight(C, n, sg * W) - 1.0 ? 1 : 0;
    }
    // 短い切れ目は埋め、短い区間は消す、端は少し伸ばす
    const fill = (val, minLen) => {
      let i = 0;
      while (i < C.N) {
        let j = i;
        while (j < C.N && a[j] === a[i]) j++;
        if (a[i] === val && j - i < minLen && i > 0 && j < C.N) a.fill(1 - val, i, j);
        i = j;
      }
    };
    fill(0, 25); fill(1, 15);
    const b = a.slice();
    for (let n = 0; n < C.N; n++) if (b[n]) for (let k = -8; k <= 8; k++) { const m = n + k; if (m >= 0 && m < C.N) a[m] = 1; }
    // スタート直後とゴール付近は両側に
    for (let n = 0; n < C.N; n++) if (n < 20 || n > C.N - 25) a[n] = 1;
  }
  return rail;
}

export const RAIL_OFF = W + 1.35;

export function buildRails(C, rail, { lite }) {
  const group = new THREE.Group();
  // W 形の板（道側を向く）: (道側への出っ張り, 高さ)
  const prof = [[0, 0.44], [0.07, 0.49], [0.09, 0.55], [0.035, 0.61], [0.09, 0.67], [0.07, 0.73], [0, 0.78]];
  const pos = [], idx = [];
  const posts = [];
  for (const [key, sg] of [['L', 1], ['R', -1]]) {
    const a = rail[key];
    let start = -1;
    for (let n = 0; n <= C.N; n++) {
      const on = n < C.N && a[n];
      if (on && start < 0) start = n;
      if (!on && start >= 0) {
        const base = pos.length / 3;
        for (let m = start; m < n; m++) {
          const lx = C.tz[m], lz = -C.tx[m];
          const y0 = roadHeight(C, m, sg * W) - 0.03;
          for (const [d, h] of prof) {
            const o = sg * (RAIL_OFF - d);
            pos.push(C.x[m] + lx * o, y0 + h, C.z[m] + lz * o);
          }
          if ((m - start) % 4 === 0) posts.push([C.x[m] + lx * sg * (RAIL_OFF + 0.12), y0, C.z[m] + lz * sg * (RAIL_OFF + 0.12), Math.atan2(C.tx[m], C.tz[m])]);
        }
        const P = prof.length;
        for (let m = 0; m < n - start - 1; m++) for (let k = 0; k < P - 1; k++) {
          const v = base + m * P + k;
          if (sg > 0) idx.push(v, v + P, v + 1, v + 1, v + P, v + P + 1);
          else idx.push(v, v + 1, v + P, v + 1, v + P + 1, v + P);
        }
        start = -1;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const metal = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const pw = positionWorld;
  const dirt = N2(pw.xz.mul(0.15).add(pw.y.mul(0.3)));
  metal.colorNode = mix(color(0xb9bec2), color(0x8d8a80), smoothstep(0.45, 0.8, dirt.r).mul(0.7));
  metal.metalnessNode = float(lite ? 0.55 : 0.75);
  metal.roughnessNode = mix(float(0.38), float(0.7), dirt.g);
  const beam = new THREE.Mesh(g, metal);
  beam.castShadow = true; beam.receiveShadow = true;
  group.add(beam);
  // 支柱
  const pg = new THREE.CylinderGeometry(0.06, 0.06, 1.1, 8);
  pg.translate(0, 0.35, 0);
  const pm = new THREE.InstancedMesh(pg, metal, posts.length);
  const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  posts.forEach(([x, y, z, a], i) => { q.setFromAxisAngle(up, a); mat.compose(new THREE.Vector3(x, y, z), q, one); pm.setMatrixAt(i, mat); });
  pm.castShadow = true;
  group.add(pm);
  return group;
}

// ---------------- 標識（急カーブの矢印板）と視線誘導標 ----------------
function chevronTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 160;
  const g = cv.getContext('2d');
  g.fillStyle = '#f2c200'; g.fillRect(0, 0, 128, 160);
  g.fillStyle = '#111';
  g.beginPath();
  g.moveTo(30, 18); g.lineTo(70, 18); g.lineTo(108, 80); g.lineTo(70, 142); g.lineTo(30, 142); g.lineTo(68, 80); g.closePath();
  g.fill();
  g.strokeStyle = '#111'; g.lineWidth = 8; g.strokeRect(4, 4, 120, 152);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildSigns(C, rail) {
  const group = new THREE.Group();
  // 曲率
  const ang = new Float64Array(C.N);
  for (let n = 0; n < C.N; n++) ang[n] = Math.atan2(C.tx[n], C.tz[n]);
  const kap = (n) => {
    const a = Math.max(0, n - 6), b = Math.min(C.N - 1, n + 6);
    let d = ang[b] - ang[a];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d / (b - a);
  };
  const boards = [], poles = [];
  for (let n = 10; n < C.N - 10; n += 11) {
    const k = kap(n);
    if (Math.abs(k) < 1 / 42) continue;
    const sg = -Math.sign(k); // 外側
    const lx = C.tz[n], lz = -C.tx[n];
    const o = sg * (RAIL_OFF + 0.45);
    const y = roadHeight(C, n, sg * W);
    boards.push({ x: C.x[n] + lx * o, y: y + 1.3, z: C.z[n] + lz * o, a: Math.atan2(-C.tx[n], -C.tz[n]), flip: k > 0 });
    poles.push([C.x[n] + lx * o, y, C.z[n] + lz * o]);
  }
  const tex = chevronTexture();
  const bm = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  bm.colorNode = texture(tex, uv());
  bm.roughnessNode = float(0.45);
  // 矢印の向き: 道が曲がる方へ
  const bgL = new THREE.PlaneGeometry(0.6, 0.75), bgR = new THREE.PlaneGeometry(0.6, 0.75);
  { const u = bgR.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); }
  for (const b of boards) {
    const mesh = new THREE.Mesh(b.flip ? bgL : bgR, bm);
    mesh.position.set(b.x, b.y, b.z);
    mesh.rotation.y = b.a;
    mesh.castShadow = true;
    group.add(mesh);
  }
  const pg = new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6);
  pg.translate(0, 0.65, 0);
  const pmat = new THREE.MeshStandardNodeMaterial({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.4 });
  const pm = new THREE.InstancedMesh(pg, pmat, Math.max(1, poles.length));
  const m4 = new THREE.Matrix4();
  poles.forEach(([x, y, z], i) => pm.setMatrixAt(i, m4.makeTranslation(x, y, z)));
  pm.count = poles.length;
  group.add(pm);

  // 視線誘導標（白いポールに橙の反射板）: ガードレールのない側に 20m ごと
  const dl = [];
  for (const [key, sg] of [['L', 1], ['R', -1]]) {
    for (let n = 6; n < C.N - 6; n += 20) {
      if (rail[key][n]) continue;
      const lx = C.tz[n], lz = -C.tx[n], o = sg * (W + 1.2);
      dl.push([C.x[n] + lx * o, roadHeight(C, n, sg * W) - 0.05, C.z[n] + lz * o]);
    }
  }
  const dg = new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6);
  dg.translate(0, 0.5, 0);
  const dmat = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 });
  dmat.colorNode = mix(color(0xe9e9e4), color(0xff6a10), smoothstep(0.86, 0.87, uv().y).mul(smoothstep(0.97, 0.96, uv().y)));
  dmat.emissiveNode = color(0xff5a00).mul(smoothstep(0.86, 0.87, uv().y).mul(smoothstep(0.97, 0.96, uv().y))).mul(0.25);
  const dm = new THREE.InstancedMesh(dg, dmat, Math.max(1, dl.length));
  dl.forEach(([x, y, z], i) => dm.setMatrixAt(i, m4.makeTranslation(x, y, z)));
  dm.count = dl.length;
  dm.castShadow = true;
  group.add(dm);
  return group;
}

// ---------------- 杉林 ----------------
function cedarGeometry() {
  // 幹
  const trunk = new THREE.CylinderGeometry(0.006, 0.022, 1, 7, 1, true);
  trunk.translate(0, 0.5, 0);
  // 葉: ぎざぎざの円錐を重ねた尖塔形。法線は外向き＋上向きでふんわり
  const pos = [], nor = [], occ = [], idx = [];
  const rnd = mulberry32(7);
  const layers = 11, segs = 9;
  for (let L = 0; L < layers; L++) {
    const t0 = 0.3 + (L / layers) * 0.66, t1 = t0 + 0.13;
    const rad = 0.15 * Math.pow(1 - (L / layers), 0.8) + 0.015;
    const base = pos.length / 3;
    pos.push(0, Math.min(1.0, t1 + 0.02), 0); nor.push(0, 1, 0); occ.push(1);
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2 + L * 0.7;
      const rr = rad * (0.75 + rnd() * 0.5);
      const droop = (rnd() - 0.2) * 0.03;
      pos.push(Math.cos(a) * rr, t0 - droop, Math.sin(a) * rr);
      const nx = Math.cos(a), nz = Math.sin(a);
      nor.push(nx * 0.8, 0.6, nz * 0.8); occ.push(0.35 + 0.15 * (L / layers));
    }
    for (let s = 0; s < segs; s++) idx.push(base, base + 1 + ((s + 1) % segs), base + 1 + s);
    // 下面（影になる側）
    const c = pos.length / 3;
    pos.push(0, t0 + 0.04, 0); nor.push(0, -1, 0); occ.push(0.1);
    for (let s = 0; s < segs; s++) idx.push(c, base + 1 + s, base + 1 + ((s + 1) % segs));
  }
  const fol = new THREE.BufferGeometry();
  fol.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fol.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  fol.setAttribute('occ', new THREE.Float32BufferAttribute(occ, 1));
  fol.setIndex(idx);
  return { trunk, fol };
}

export function buildForest(C, T, { count, rail }) {
  const rnd = mulberry32(11);
  const pts = [];
  const { x0, x1, z0, z1 } = T.bbox;
  let tries = 0;
  while (pts.length < count && tries < count * 40) {
    tries++;
    // 道の近くを多めに: 道の点から横に飛ばす
    const n = Math.floor(rnd() * C.N);
    const sg = rnd() < 0.5 ? -1 : 1;
    const off = W + 4.5 + Math.pow(rnd(), 1.6) * 125;
    const lx = C.tz[n], lz = -C.tx[n];
    const x = C.x[n] + lx * sg * off + (rnd() - 0.5) * 6, z = C.z[n] + lz * sg * off + (rnd() - 0.5) * 6;
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    const rd = T.roadDist(x, z);
    if (rd < W + 4.2) continue;
    // 林の切れ目（草地）
    const clump = fbm2(x * 0.012 + 4, z * 0.012 - 2, 3);
    if (clump < -0.25 && rnd() < 0.85) continue;
    // 急すぎる法面には生えない
    const e = 1.5;
    const gx = T.heightAt(x + e, z) - T.heightAt(x - e, z), gz = T.heightAt(x, z + e) - T.heightAt(x, z - e);
    if (Math.hypot(gx, gz) / (2 * e) > 0.9) continue;
    const h = 11 + rnd() * 11 + clump * 3;
    pts.push([x, T.heightAt(x, z) - 0.3, z, h, rnd()]);
  }
  const { trunk, fol } = cedarGeometry();
  const barkMat = new THREE.MeshStandardNodeMaterial();
  const pw = positionWorld;
  const bark = N2(vec2(pw.x.add(pw.z).mul(3), pw.y.mul(0.6)));
  barkMat.colorNode = mix(color(0x3a2a1f), color(0x6b5240), bark.a);
  barkMat.roughnessNode = float(0.9);
  const folMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const occ = attribute('occ', 'float');
  const leaf = N2(pw.xz.mul(1.7).add(pw.y.mul(1.3)));
  const base = mix(color(0x1a2a12), color(0x34481f), leaf.r); // 木ごとの色ムラは instanceColor が自動で掛かる
  folMat.colorNode = base.mul(mix(float(0.35), float(1.05), occ)).mul(mix(float(0.75), float(1.1), leaf.a));
  folMat.roughnessNode = float(0.85);
  const tr = new THREE.InstancedMesh(trunk, barkMat, pts.length);
  const fm = new THREE.InstancedMesh(fol, folMat, pts.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  pts.forEach(([x, y, z, h, r], i) => {
    q.setFromAxisAngle(up, r * 6.28);
    const w = h * (0.85 + r * 0.3);
    m4.compose(p.set(x, y, z), q, s.set(w, h, w));
    tr.setMatrixAt(i, m4); fm.setMatrixAt(i, m4);
    col.setRGB(0.85 + r * 0.3, 0.9 + ((r * 7.3) % 1) * 0.2, 0.8 + ((r * 3.1) % 1) * 0.25);
    fm.setColorAt(i, col);
  });
  tr.castShadow = fm.castShadow = true;
  tr.receiveShadow = fm.receiveShadow = true;
  const group = new THREE.Group();
  group.add(tr, fm);
  return { group, count: pts.length };
}

