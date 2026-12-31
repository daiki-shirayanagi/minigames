// 山道の線形（道の形と高さ）。画面や物理には触らない、数字だけの部分
// 群馬・榛名山の下りをモチーフにした架空の峠: 湖畔の直線 → ゆるいS字 → 長い直線 → 5連ヘアピン → 高速コーナー → ふもと
export const HALF = 3.7; // 道の半分の幅
const STEP = 3;          // 中心線の点の間隔（m）

// [長さ m, 曲がる角度 度（+左 / -右）, 下り勾配, 名前]
const HP = (deg, name) => [48, deg, 0.055, name];
const PLAN = [
  [90, 0, 0, '峠の駐車場'], [90, 0, 0.02, '湖畔ストレート'],
  [90, -50, 0.05, 'ゆるいS字'], [40, 0, 0.06], [95, 75, 0.06], [30, 0, 0.06], [85, -65, 0.06], [30, 0, 0.06], [75, 60, 0.06],
  [190, 0, 0.055, 'ロングストレート'],
  [70, -80, 0.06, '中速コーナー'], [50, 0, 0.06], [70, 70, 0.06], [35, 0, 0.06], [60, 55, 0.06], [70, 0, 0.06],
  HP(-180, 'ヘアピン 1'), [110, 0, 0.075], HP(180, 'ヘアピン 2'), [105, 0, 0.075], HP(-180, 'ヘアピン 3'), [115, 0, 0.075], HP(180, 'ヘアピン 4'), [100, 0, 0.075], HP(-180, 'ヘアピン 5'),
  [120, 0, 0.07, '高速コーナー'], [110, 60, 0.065], [60, 0, 0.065], [120, -85, 0.06], [70, 0, 0.055], [90, 60, 0.05], [110, 0, 0.04], [90, 0, 0, 'ふもとの駐車場'],
];

export function makeRoad() {
  const raw = [];
  for (const [len, deg, grade, name] of PLAN) {
    const n = Math.round(len / STEP), k = (deg * Math.PI / 180) / (n * STEP);
    for (let i = 0; i < n; i++) raw.push({ k, grade, name });
  }
  // 曲がり具合と勾配をならす（ハンドルを急に切らなくてよいように）
  const smooth = (key, w) => raw.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(raw.length - 1, i + w); j++) { s += raw[j][key]; c++; } return s / c; });
  const K = smooth('k', 2), G = smooth('grade', 7);
  const pts = []; let x = 0, z = 0, th = 0, y = 0, area = '';
  raw.forEach((r, i) => {
    th += K[i] * STEP / 2; area = r.name || area;
    const end = Math.min(i, raw.length - 1 - i) * STEP; // 両端は駐車場として広げる
    const lot = Math.max(0, Math.min(1, (84 - end) / 14));
    pts.push({ x, z, y, th, k: K[i], hw: HALF + lot * 6 + Math.min(1.1, Math.abs(K[i]) * 18), area, s: i * STEP });
    x += Math.sin(th) * STEP; z += Math.cos(th) * STEP; y -= G[i] * STEP; th += K[i] * STEP / 2;
  });
  // 真ん中を原点に、いちばん低いところを高さ20に
  const cx = (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2, cz = (Math.min(...pts.map((p) => p.z)) + Math.max(...pts.map((p) => p.z))) / 2, y0 = pts[pts.length - 1].y;
  for (const p of pts) { p.x -= cx; p.z -= cz; p.y += 20 - y0; p.nx = Math.cos(p.th); p.nz = -Math.sin(p.th); } // n は左向き
  return pts;
}

// 山の形: 道の高さをなめらかに広げ、離れるほど起伏を足す
export function makeTerrain(pts) {
  // 道全体にいちばん合う傾いた平面（最小二乗）
  const n = pts.length; let mx = 0, mz = 0, my = 0;
  for (const p of pts) { mx += p.x / n; mz += p.z / n; my += p.y / n; }
  let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0;
  for (const p of pts) { const a = p.x - mx, b = p.z - mz, c = p.y - my; xx += a * a; zz += b * b; xz += a * b; xy += a * c; zy += b * c; }
  const det = xx * zz - xz * xz, ga = (xy * zz - zy * xz) / det, gb = (zy * xx - xy * xz) / det;
  const plane = (x, z) => my + ga * (x - mx) + gb * (z - mz);
  const P = pts.map((p) => [p.x, p.z, p.y, p.y - plane(p.x, p.z), p.hw]);
  const noise = (x, z) => Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.018) * 0.5 + Math.sin(x * 0.047 + z * 0.031) * 0.3 + Math.cos(z * 0.067 - x * 0.039) * 0.2;
  return (x, z) => {
    let best = 1e9, bi = 0, sw = 0, sh = 0;
    for (let i = 0; i < n; i++) {
      const p = P[i], a = x - p[0], b = z - p[1], d2 = a * a + b * b;
      if (d2 < best) { best = d2; bi = i; }
      if (i & 1) continue;
      const w = 1 / ((d2 + 9) * Math.sqrt(d2 + 9)); sw += w; sh += w * p[3];
    }
    const d = Math.sqrt(best), e = d - P[bi][4]; // 路肩からの距離
    const t = Math.max(0, Math.min(1, (e - 2.4) / 9)), s = t * t * (3 - 2 * t);
    const far = Math.max(0, Math.min(1, (e - 10) / 70));
    const wild = plane(x, z) + sh / sw + noise(x, z) * 26 * far + far * far * 10;
    return { d, e, i: bi, h: e < 2.4 ? P[bi][2] - 0.3 : P[bi][2] * (1 - s) + wild * s - 0.3 * (1 - s) };
  };
}
