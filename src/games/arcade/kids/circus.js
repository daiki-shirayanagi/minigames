// くるくるサーカスのルール。DOM / three に依存しない。
//   回る台のふちに、メダルを立てるすき間が並ぶ。ボタンで上からメダルを落とし、下に来たすき間に差し込む。
//   同じ色の3つがうまると当たり。4色を全部うめると、サーカスパレード
import { createMeter } from './meter.js';

export const COLORS = [
  { id: 'red', name: 'あか', hex: '#ff4f5e' }, { id: 'blue', name: 'あお', hex: '#3f9bff' },
  { id: 'yellow', name: 'きいろ', hex: '#ffcf33' }, { id: 'green', name: 'みどり', hex: '#45d17a' },
];
export const SLOTS = 12, SET = 3, SET_PAY = 3, PARADE = 12;
export const R = 4.3, COIN = 0.56;                 // すき間が並ぶ半径 / メダルの半径
export const DROP = 2.1;                           // メダルを落とす高さ（すき間の底から）
const G = 17, FIT = 0.3, SPEED = 0.72, TAU = Math.PI * 2; // FIT: これだけずれても入る
export const FALL = Math.sqrt((2 * DROP) / G);     // 落ちるまでの秒数
export const colorAt = (i) => i % COLORS.length;

export function createCircus({ saved = null, on = () => {}, rnd = Math.random } = {}) {
  const meter = createMeter(saved?.meter);
  let turn = 6 + rnd() * 6, wave = rnd() * 9, dir = 1, way = 1; // turn: 次に向きが変わるまで / way: 向かっている回転の向き
  const S = {
    get pace() { return meter.pace(); }, // 動きの速さ
    angle: 0, speed: SPEED,
    filled: Array.from({ length: SLOTS }, (_, i) => !!saved?.filled?.[i]),
    done: COLORS.map((_, i) => !!saved?.done?.[i]),
    coins: [],      // 落ちているメダル { y, vy, x, z, vx, vz, state }
    hold: 0,        // 当たりを見せている間は、台が止まる
    slotAngle: (i) => S.angle + (i / SLOTS) * TAU,
    get ready() { return !S.hold && !S.coins.some((c) => !c.miss && c.y > DROP * 0.55); },
    drop() {
      if (!S.ready) return false;
      const c = { y: DROP, vy: 0, x: 0, z: R, vx: 0, vz: 0, spin: 0 };
      S.coins.push(c); meter.in(); on('drop', c);
      return true;
    },
    update(dt) {
      if (S.hold > 0) { S.hold -= dt; if (S.hold <= 0) { S.hold = 0; clear(); } }
      else {
        wave += dt; turn -= dt;
        if (turn < 0) { turn = 7 + rnd() * 7; way = -way; on('turn', way); }
        dir += Math.sign(way - dir) * Math.min(Math.abs(way - dir), dt * 1.6);
        S.speed = SPEED * dir * (1 + 0.22 * Math.sin(wave * 0.9)) * meter.pace();
        S.angle += S.speed * dt;
      }
      for (const c of [...S.coins]) {
        const y0 = c.y;
        c.vy -= G * dt; c.y += c.vy * dt; c.x += c.vx * dt; c.z += c.vz * dt;
        if (c.miss) { c.spin += dt * 11; if (c.y < -3) S.coins.splice(S.coins.indexOf(c), 1); }
        else if (y0 > 0 && c.y <= 0) land(c);
      }
    },
    save: () => ({ filled: S.filled, done: S.done, meter: meter.save() }),
    flying: () => S.coins.filter((c) => !c.miss).length,
  };
  let clearing = [];
  function land(c) {
    // いちばん近いすき間との、横のずれ
    const u = ((Math.PI / 2 - S.angle) / TAU) * SLOTS, i = ((Math.round(u) % SLOTS) + SLOTS) % SLOTS, off = (u - Math.round(u)) * (TAU / SLOTS) * R;
    if (Math.abs(off) > FIT || S.filled[i] || S.hold) {
      Object.assign(c, { miss: true, y: 0.9, vy: 6, vx: (off > 0 ? 1 : -1) * (2 + rnd() * 1.5), vz: 3.4 + rnd() });
      return on('miss', { near: Math.abs(off) < FIT * 1.7, full: S.filled[i] });
    }
    S.coins.splice(S.coins.indexOf(c), 1);
    S.filled[i] = true;
    const k = colorAt(i), mine = S.filled.map((_, j) => j).filter((j) => colorAt(j) === k), set = mine.every((j) => S.filled[j]);
    let n = 1, parade = false;
    if (set) {
      n += SET_PAY; S.done[k] = true; clearing = mine;
      if (S.done.every(Boolean)) { parade = true; n += PARADE; }
      S.hold = parade ? 3.4 : 1.6;
    }
    meter.out(n);
    on('fit', { i, k, n, set, parade });
  }
  function clear() {
    for (const j of clearing) S.filled[j] = false;
    if (S.done.every(Boolean)) S.done.fill(false);
    on('clear', { slots: clearing }); clearing = [];
  }
  // そろった所で閉じた続き
  COLORS.forEach((_, k) => { const mine = S.filled.map((_, j) => j).filter((j) => colorAt(j) === k); if (mine.every((j) => S.filled[j])) for (const j of mine) S.filled[j] = false; });
  if (S.done.every(Boolean)) S.done.fill(false);
  return S;
}
