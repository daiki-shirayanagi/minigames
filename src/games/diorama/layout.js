// 箱庭の地形設計（高さ・池・小道）。CPU 側で一度だけ計算し、草や木の配置にも使う。
import { fbm2, noise2, smoothstep, clamp01 } from './noise.js';

export const R = 4.2; // 島の半径
export const POND = { x: -1.05, z: 1.05, r: 1.45 };
export const PATH = [
  [1.55, 4.6], [1.25, 3.4], [0.55, 2.5], [0.55, 1.35], [1.05, 0.35], [1.75, -0.45], [2.05, -1.25],
];

// 島のふち（角度ごとの半径）。少しいびつにして手作りの箱庭らしく
export function rim(theta) {
  return R * (1 + 0.035 * Math.sin(theta * 3 + 0.7) + 0.025 * noise2(Math.cos(theta) * 2.2 + 5, Math.sin(theta) * 2.2) + 0.012 * Math.sin(theta * 11));
}

function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const t = clamp01(((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz));
  const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
  return Math.hypot(dx, dz);
}
export function pathDist(x, z) {
  let d = 1e9;
  for (let i = 0; i < PATH.length - 1; i++) d = Math.min(d, segDist(x, z, PATH[i][0], PATH[i][1], PATH[i + 1][0], PATH[i + 1][1]));
  return d + 0.06 * noise2(x * 3.1, z * 3.1);
}
export function pondD(x, z) {
  const a = Math.atan2(z - POND.z, x - POND.x);
  const rr = POND.r * (1 + 0.12 * Math.sin(a * 2 + 1) + 0.07 * Math.sin(a * 5 - 0.4) + 0.05 * noise2(x * 1.7, z * 1.7));
  return Math.hypot(x - POND.x, z - POND.z) / rr;
}

export function height(x, z) {
  let h = 0.16 * fbm2(x * 0.32 + 3, z * 0.32 - 1, 5);
  h += 0.62 * Math.exp(-((x - 1.9) ** 2 + (z + 1.7) ** 2) / 3.2); // 奥の丘
  h += 0.28 * Math.exp(-((x + 2.3) ** 2 + (z + 1.9) ** 2) / 2.2);
  h += 0.04 * fbm2(x * 2.1, z * 2.1, 3);
  // 池のくぼみ
  const pd = pondD(x, z);
  h -= 0.5 * smoothstep(1.25, 0.15, pd);
  h -= 0.08 * smoothstep(0.7, 0.0, pd);
  // 小道は少し踏み固められて低い
  h -= 0.025 * smoothstep(0.32, 0.05, pathDist(x, z));
  // ふちは少し丸める
  const r = Math.hypot(x, z) / R;
  h -= 0.12 * smoothstep(0.82, 1.02, r);
  return h;
}

export const WATER = -0.2;

// 地面の材質の割合: [草, 土の道, 岩, 濡れ]
export function surface(x, z, slope) {
  const pd = pondD(x, z);
  const h = height(x, z);
  const path = smoothstep(0.3, 0.12, pathDist(x, z));
  const shore = smoothstep(WATER + 0.1, WATER + 0.01, h) * smoothstep(1.35, 1.1, pd); // 水ぎわ（池のまわりだけ）
  const wet = Math.max(shore, smoothstep(1.15, 0.9, pd) * 0.6);
  const rock = clamp01(smoothstep(0.35, 0.6, slope) + 0.0);
  const grass = clamp01(1 - path - rock - shore * 1.2) * (0.75 + 0.25 * smoothstep(-0.4, 0.4, fbm2(x * 0.9 + 9, z * 0.9, 3)));
  return [grass, path, rock, wet];
}
