// 子供向けの台で共通の道具
export function pick(list, rnd = Math.random) {
  let r = rnd() * list.reduce((s, c) => s + c.w, 0);
  for (const c of list) if ((r -= c.w) < 0) return c;
  return list[0];
}
export const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
export const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
