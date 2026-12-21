// 峠のコース（単位はメートル）。山の地形 M と、その斜面を登る道。
// 道は「長さと曲率」の区間を亀のように進んで作り、曲率をならしてクロソイド風につなぐ。
import { fbm2, noise2, smoothstep } from '../diorama/noise.js';

export const ROAD_W = 3.6; // 片側の幅（2車線で約 7.2m）
export const STEP = 1; // 中心線の点の間隔

// 山: 北（+z）へ登る斜面 + 尾根と谷 + 細かい起伏
export function mountain(x, z) {
  const slope = z * 0.2;
  const ridge = 28 * fbm2(x * 0.0024 + 3.1, z * 0.0024 - 1.7, 4);
  const detail = 5 * fbm2(x * 0.012, z * 0.012, 3);
  // 遠くは高い山並み（背景）
  const r = Math.hypot(x - 80, z - 360);
  const far = 220 * smoothstep(520, 1600, r) * (0.6 + 0.4 * noise2(Math.atan2(z - 360, x - 80) * 2.2, 0.5));
  return slope + ridge + detail + far;
}

// 区間: ['S', 長さ] は直線、['A', 向きの変化(度), 半径] は円弧（正 = side>0 側へ曲がる）。
// 斜面を北へジグザグに登る。きついヘアピンは 100〜120°。
const PLAN = [
  ['S', 150],
  ['A', -50, 120], ['S', 100],
  ['A', 100, 60], ['S', 80],
  ['A', -30, 50], ['S', 20], ['A', 30, 50], // S字
  ['S', 90],
  ['A', -120, 22], // ヘアピン
  ['S', 110],
  ['A', 30, 120], ['S', 60],
  ['A', 110, 24], // ヘアピン
  ['S', 120],
  ['A', -40, 70], ['S', 20], ['A', 45, 60], ['S', 20], ['A', -40, 45], // 連続コーナー
  ['S', 120],
  ['A', -105, 26], // ヘアピン
  ['S', 90],
  ['A', 40, 80], ['S', 30], ['A', 60, 90],
  ['S', 170],
];
const SEGS = PLAN.map((p) => (p[0] === 'S' ? [p[1], 0] : [Math.abs(p[1]) * Math.PI / 180 * p[2], Math.sign(p[1]) / p[2]]));

function smoothArr(a, r) {
  const out = new Float64Array(a.length);
  // 移動平均（端は短い窓）
  for (let i = 0; i < a.length; i++) {
    let s = 0, n = 0;
    for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++) { s += a[k]; n++; }
    out[i] = s / n;
  }
  return out;
}

export function buildCourse() {
  // 1) 曲率の列
  const kap = [];
  for (const [len, k] of SEGS) for (let i = 0; i < len / STEP; i++) kap.push(k);
  const ks = smoothArr(kap, 14);
  // 2) 平面の線
  const N = ks.length + 1;
  const x = new Float64Array(N), z = new Float64Array(N);
  let a = 0; // 進行方向（0 = +z）
  for (let i = 1; i < N; i++) {
    a += ks[i - 1] * STEP;
    x[i] = x[i - 1] + Math.sin(a) * STEP;
    z[i] = z[i - 1] + Math.cos(a) * STEP;
  }
  // 3) 高さ: 山の地形をなぞり、なめらかにして勾配を抑える
  let y = new Float64Array(N);
  for (let i = 0; i < N; i++) y[i] = mountain(x[i], z[i]);
  y = smoothArr(y, 40);
  y = smoothArr(y, 25);
  const maxG = 0.09;
  for (let it = 0; it < 4; it++) {
    for (let i = 1; i < N; i++) y[i] = Math.min(y[i], y[i - 1] + maxG * STEP);
    for (let i = N - 2; i >= 0; i--) y[i] = Math.min(y[i], y[i + 1] + maxG * STEP);
    y = smoothArr(y, 8);
  }
  // 4) 向き・横方向・バンク
  const tx = new Float64Array(N), tz = new Float64Array(N), bank = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(N - 1, i + 1);
    const dx = x[i1] - x[i0], dz = z[i1] - z[i0], l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
  }
  const kk = smoothArr(Array.from({ length: N }, (_, i) => ks[Math.min(i, ks.length - 1)]), 10);
  for (let i = 0; i < N; i++) bank[i] = Math.max(-0.07, Math.min(0.07, -kk[i] * 2.2)); // 曲がる内側（曲率が正なら side>0 側）を低く
  return { N, x, z, y, tx, tz, bank, length: (N - 1) * STEP };
}

// 近くの道の点をすばやく探すための格子
export function makeIndex(C, cell = 24) {
  const map = new Map();
  const key = (i, j) => i * 100003 + j;
  for (let n = 0; n < C.N; n++) {
    const k = key(Math.floor(C.x[n] / cell), Math.floor(C.z[n] / cell));
    let a = map.get(k);
    if (!a) map.set(k, (a = []));
    a.push(n);
  }
  // 点 (px,pz) から最も近い中心線の点（半径 range 以内）
  function nearest(px, pz, range = 60) {
    const r = Math.ceil(range / cell);
    const ci = Math.floor(px / cell), cj = Math.floor(pz / cell);
    let best = -1, bd = range * range;
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const a = map.get(key(i, j));
      if (!a) continue;
      for (const n of a) {
        const dx = C.x[n] - px, dz = C.z[n] - pz, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = n; }
      }
    }
    return best;
  }
  return { nearest };
}

// 中心線の点 n に対する (px,pz) の横位置（左が正）と、道の高さ
export function lateral(C, n, px, pz) {
  const dx = px - C.x[n], dz = pz - C.z[n];
  // 横方向 L = (tz, -tx)。曲率が正のとき道は L 側へ曲がる
  const lx = C.tz[n], lz = -C.tx[n];
  const side = dx * lx + dz * lz;
  const along = dx * C.tx[n] + dz * C.tz[n];
  return { side, along };
}

export function roadHeight(C, n, side) {
  return C.y[n] + side * C.bank[n];
}
