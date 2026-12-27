// 子供向けの台の、むずかしさの自動調整。遊ぶ人の上手さで出る枚数が大きく変わるので、動きの速さで合わせる。
//   1枚ごとに「出た枚数 − TARGET」を足していき、出すぎている間は速く、出ていない間はゆっくりになる。
//   長く遊ぶと、だれが遊んでも戻り率が TARGET に近づく（速さの限界に達した時を除く）。目標はメダルプッシャーと同じ
import { TARGET } from '../../medal/balance.js';

const GAIN = 0.012, SLOW = Math.log(0.5), FAST = Math.log(3);
const clamp = (v) => Math.max(SLOW, Math.min(FAST, v));

export function createMeter(saved) {
  let level = Number.isFinite(saved) ? clamp(saved) : Math.log(0.85); // 初めての人には、少しゆっくりから
  return {
    in() { level = clamp(level - GAIN * TARGET); },
    out(n) { level = clamp(level + GAIN * n); },
    pace: () => Math.exp(level),
    save: () => +level.toFixed(4),
  };
}
export function pick(list, rnd) {
  let r = rnd() * list.reduce((s, c) => s + c.w, 0);
  for (const c of list) if ((r -= c.w) < 0) return c;
  return list[0];
}
export const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
