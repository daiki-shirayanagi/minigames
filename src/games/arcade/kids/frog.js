// ぱっくんガエルのルール。DOM / three に依存しない。
//   ボタンを押している間、力のメーターが行ったり来たりし、離すとメダルが飛ぶ。力が強いほど遠くへ飛ぶ。
//   口が開いているカエルに入れば当たり。1匹が FULL 枚食べると「おなかいっぱい」で大当たり
import { createMeter, int } from './meter.js';

export const FULL = 5;
// z 口の位置（奥がマイナス）、r 口の半径、y 口の高さ、pay 1枚の当たり、full おなかいっぱいの当たり、cycle 口の開け閉めの周期 秒、open 開いている割合
export const FROGS = [
  { id: 'mid', name: 'ケロ', z: 2.2, r: 1.15, y: 1.35, pay: 1, full: 3, cycle: 3.4, open: 0.72 },
  { id: 'small', name: 'ピョコ', z: -2.6, r: 1.02, y: 1.25, pay: 1, full: 6, cycle: 2.9, open: 0.66 },
  { id: 'king', name: 'ガマ王', z: -8.0, r: 1.15, y: 1.8, pay: 2, full: 10, cycle: 2.5, open: 0.6 },
];
export const FROM = { y: 1.5, z: 8.2 };          // メダルを打ち出す所
export const FAR = 18.6, NEAR = 3.4;              // 力が最大と最小の時に、メダルが届く距離
const G = 17, ANGLE = 1.02, GAUGE = 1.25;         // 重力 / 打ち出す角度 / メーターが端から端まで動く秒数
export const reach = (p) => NEAR + (FAR - NEAR) * p;
export const powerFor = (z) => (FROM.z - z - NEAR) / (FAR - NEAR);

export function createFrog({ saved = null, on = () => {}, rnd = Math.random } = {}) {
  const meter = createMeter(saved?.meter), gauss = () => rnd() + rnd() + rnd() - 1.5;
  const S = {
    get pace() { return meter.pace(); }, // 動きの速さ
    charge: null,   // 力をためている秒数。null はためていない
    coins: [],      // 飛んでいるメダル { x, y, z, vx, vy, vz }
    frogs: FROGS.map((f, i) => ({ f, ate: int(saved?.ate?.[i], 0, FULL - 1, 0), t: rnd() * f.cycle, open: 1, burp: 0 })),
    get power() { if (S.charge === null) return 0; const k = (S.charge / GAUGE) % 2; return k > 1 ? 2 - k : k; },
    press() { if (S.charge === null) S.charge = 0; },
    cancel() { S.charge = null; },
    // 離した時に打つ。払いは呼ぶ側が先に済ませる
    release() {
      if (S.charge === null) return false;
      const d = reach(S.power) + gauss() * 0.22, v = Math.sqrt((d * G) / Math.sin(2 * ANGLE));
      const c = { x: 0, y: FROM.y, z: FROM.z, vx: gauss() * 0.16, vy: v * Math.sin(ANGLE), vz: -v * Math.cos(ANGLE), spin: 0 };
      S.coins.push(c); meter.in(); S.charge = null;
      on('shoot', c);
      return true;
    },
    update(dt) {
      const pace = meter.pace();
      if (S.charge !== null) S.charge += dt * pace;
      for (const a of S.frogs) {
        a.burp = Math.max(0, a.burp - dt);
        a.t = (a.t + dt * pace) % a.f.cycle;
        const k = a.t / a.f.cycle, w = 0.05; // w: 開け閉めにかかる割合
        a.open = a.burp ? 0 : k < a.f.open ? Math.min(1, k / w) : Math.max(0, 1 - (k - a.f.open) / w);
      }
      for (const c of [...S.coins]) {
        const y0 = c.y;
        c.vy -= G * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.spin += dt * 14;
        if (!c.lost && c.vy < 0) for (const a of S.frogs) {
          if (y0 < a.f.y || c.y > a.f.y) continue;
          const d = Math.hypot(c.x, c.z - a.f.z);
          if (d < a.f.r * 0.92 && a.open > 0.6) { eat(a, c); break; }
          if (d < a.f.r * 1.45) { // 閉じた口やふちに当たって、池へはね返る
            Object.assign(c, { lost: true, vy: 5.5, vx: (c.x >= 0 ? 1 : -1) * (2.6 + rnd()), vz: c.vz * 0.25, y: a.f.y });
            on('bonk', { i: S.frogs.indexOf(a), c }); break;
          }
        }
        if (c.y < 0.1) { S.coins.splice(S.coins.indexOf(c), 1); if (!c.eaten) on('splash', c); }
        if (c.eaten) S.coins.splice(S.coins.indexOf(c), 1);
      }
    },
    save: () => ({ ate: S.frogs.map((a) => a.ate), meter: meter.save() }),
    // 閉じる時に飛んでいるメダルは返す
    flying: () => S.coins.filter((c) => !c.lost && !c.eaten).length,
  };
  function eat(a, c) {
    const i = S.frogs.indexOf(a);
    c.eaten = true; a.ate++;
    const full = a.ate >= FULL, n = a.f.pay + (full ? a.f.full : 0);
    if (full) { a.ate = 0; a.burp = 1.8; }
    meter.out(n);
    on('eat', { i, n, full, name: a.f.name });
  }
  return S;
}
