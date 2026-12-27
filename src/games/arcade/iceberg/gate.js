// 1段目の物理。氷の城のゲートが並ぶ輪が回り、ボールはその手前の、弓なりのレールを左右にゆれる。
// DOM / three に依存しない。
//
//   レールは両端が高く、まん中が低い。速いうちは外側へふくらんでレールに乗り、遅くなるとまん中でゲートへ寄っていく。
//   口に合えば入り、柱に当たればはじかれる。UP のゲートだけ、入り口に小さな段がある（遅すぎると乗り越えられない）。
//   角度は x = cos, y = sin。画面では y が手前で、手前のまん中は π/2
import { BALL } from './table.js';

const DT = 1 / 240, TAU = Math.PI * 2, FRONT = Math.PI / 2;
const SWAY = 53, DRAG = 0.42, DRAW_IN = 15, HOLD_OUT = 5, NEAR = 0.4, STEP = 11, TIRED = 7;
// Rf ゲートの面、Ro レールの外のふち、gap 口の幅の半分、end レールの端の角度
export const GATE = { Rf: 7.6, Ro: 9.15, gap: 0.75, end: 0.86 };
// ゲート1つ分が回る秒数。しばらくごとに速さが変わる
const PACE = [0.8, 0.7, 0.75, 0.65], HOLD = 13;

export const railHeight = (off) => 2.7 * (1 - Math.cos(off)); // off は手前のまん中からの角度

export function createGate(holes, rnd = Math.random) {
  const count = holes.length, pitch = TAU / count;
  let acc = 0, spin = 0;
  const T = {
    count, angle: rnd() * TAU, balls: [], plugged: new Set(), t: rnd() * HOLD * 4,
    holeAngle: (i) => T.angle + i * pitch,
    // 左の端から転がし始める
    launch(ball) {
      const a = FRONT + GATE.end, r = GATE.Ro - BALL, v = 1.6 + rnd() * 3.2;
      Object.assign(ball, { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, age: 0, hit: 0, drag: DRAG * (0.7 + rnd() * 0.6) }); // 転がり方は1球ごとに少し違う
      T.balls.push(ball);
    },
    step(dt) {
      const fell = [];
      if (!T.balls.length) { T.t += dt; T.angle += turn(dt) * dt; acc = 0; return fell; }
      acc = Math.min(acc + dt, 0.1);
      while (acc >= DT) { acc -= DT; tick(fell); }
      return fell;
    },
    // ボールの位置。[x, 高さ, z]
    place(b) { const r = Math.hypot(b.x, b.y), off = Math.atan2(b.y, b.x) - FRONT, k = Math.min(1, Math.max(0, (r - GATE.Rf) / 0.5)); return [b.x, railHeight(off) * k + BALL, b.y]; },
  };
  function turn(dt) {
    const want = pitch / PACE[Math.floor(T.t / HOLD) % PACE.length];
    spin = spin ? spin + (want - spin) * Math.min(1, dt * 1.5) : want;
    return spin;
  }
  function tick(fell) {
    const w = turn(DT);
    T.t += DT; T.angle += w * DT;
    for (const b of T.balls) {
      b.age += DT;
      const r = Math.hypot(b.x, b.y), nx = b.x / r, ny = b.y / r, tx = -ny, ty = nx; // n は外向き、t は回る向き
      const a = Math.atan2(b.y, b.x), off = a - FRONT;
      let vn = b.vx * nx + b.vy * ny, vt = b.vx * tx + b.vy * ty, dn = 0, dt = 0;
      const tired = Math.max(0, b.age - TIRED);
      // 今いちばん近い口。s は口のまん中からのずれ
      const i = ((Math.round((a - T.angle) / pitch) % count) + count) % count;
      let s = a - T.holeAngle(i); s = (s - Math.round(s / TAU) * TAU) * r;
      const inside = r < GATE.Rf + BALL * 0.8;
      if (!inside) vt -= SWAY * Math.sin(off) * DT;
      vt -= vt * (b.drag + tired * 0.4) * DT;
      vn += (HOLD_OUT - (HOLD_OUT + DRAW_IN) * Math.exp(-((off / NEAR) ** 2)) - tired * 6) * DT;
      if (inside && holes[i].t === 'up' && r > GATE.Rf && Math.abs(s) < GATE.gap && !tired) vn += STEP * 2 * DT;
      if (inside && Math.abs(s) < GATE.gap - BALL * 0.6 && r < GATE.Rf) vt += (w * r - vt) * 12 * DT; // 口に入ったら、輪と一緒に回る
      // 柱。正面に当たればはね返り、角に当たれば横へそれる
      const depth = GATE.Rf - r, over = Math.abs(s) - GATE.gap;
      let px = 0, pn = 0, d = 9;
      if (over >= 0) { pn = 1; d = -depth; } else { px = -Math.sign(s); pn = 0; d = -over; if (depth < 0) { d = Math.hypot(over, depth); px = (-Math.sign(s) * -over) / d; pn = -depth / d; } }
      if (d < BALL) {
        dn = pn * (BALL - d); dt = px * (BALL - d);
        const wt = w * r, hit = vn * pn + (vt - wt) * px;
        if (hit < 0) { vn -= 1.45 * hit * pn; vt -= 1.45 * hit * px; b.hit = Math.max(b.hit, -hit); }
        if (pn > 0.9) vt += (wt - vt) * 0.5 * DT;
      }
      if (r > GATE.Ro - BALL) { dn -= r - (GATE.Ro - BALL); if (vn > 0) { if (vn > 1.2) b.hit = Math.max(b.hit, vn * 0.5); vn *= -0.2; } }
      if (Math.abs(off) > GATE.end) { const o = Math.abs(off) - GATE.end, g = Math.sign(off); dt -= g * o * r; if (vt * g > 0) vt *= -0.4; }
      b.vx = vn * nx + vt * tx; b.vy = vn * ny + vt * ty;
      b.x += b.vx * DT + nx * dn + tx * dt; b.y += b.vy * DT + ny * dn + ty * dt;
      if (depth > 0.45) { fell.push([b, i]); b.gone = true; }
    }
    if (T.balls.some((b) => b.gone)) { T.balls = T.balls.filter((b) => !b.gone); for (const [b] of fell) delete b.gone; }
  }
  return T;
}
