// 2段目の物理。舟の形をした流氷が左右に傾き、ボールは板のまん中の溝をゆらゆら転がる。
// しばらくすると溝が閉じ、手前か奥の列へ押し出されて、どれかの穴に入る。DOM / three に依存しない。
//   x は右、y は手前。流氷のまん中が原点
import { BALL } from './table.js';

const DT = 1 / 240, TAU = Math.PI * 2;
const PERIOD = 3.1, PUSH = 12.5, DRAG = 0.55, ROW = 5.5, CENTER = 1.6, PULL = 34, CATCH = 6, WALL = 0.55;
export const FLOE = { half: 4.75, hole: 0.62, tilt: 0.15 }; // half ボールが届く左右の端、tilt 見た目の傾き（rad）
// 穴の列のまん中を通る線
export const rowY = (side, x) => side * (side > 0 ? 1.95 - 0.045 * x * x : 1.75 - 0.05 * x * x);

export function createFloe(holes, rnd = Math.random) {
  const spots = holes.map(({ spot: { x, side } }) => ({ x, side, y: rowY(side, x) }));
  let acc = 0, shut = 0;
  const T = {
    count: holes.length, spots, balls: [], plugged: new Set(), t: rnd() * PERIOD,
    lean: 0, // -1〜1。プラスで右が下がる
    gap: 0,  // 溝の開き 0〜1
    launch(ball) {
      if (!T.balls.length) { shut = 0; }
      Object.assign(ball, { x: -FLOE.half, y: 0, vx: 2.5 + rnd() * 1.5, vy: 0, side: 0, age: 0, hit: 0 });
      T.balls.push(ball);
      shut = Math.max(shut, T.t + 3.4 + Math.floor(rnd() * 4) * (PERIOD / 4)); // 閉じるのは、ゆれの4つのタイミングのどれか
    },
    step(dt) {
      const fell = [];
      acc = Math.min(acc + dt, 0.1);
      while (acc >= DT) { acc -= DT; tick(fell); }
      return fell;
    },
    place: (b) => [b.x, BALL - 0.16 * T.gap * (b.side ? 0 : 1), b.y],
  };
  // 手前の端の穴が HOLD でふさがっていると、その外側にいるボールは手前へ行けない
  const blocked = (b) => Math.abs(b.x) > 2.8 && spots.some((h, i) => h.side > 0 && h.x * b.x > 0 && Math.abs(h.x) > 3 && T.plugged.has(i));
  function tick(fell) {
    T.t += DT;
    const run = T.balls.length > 0, open = run && T.t < shut;
    T.gap += ((open ? 1 : 0) - T.gap) * DT * 9;
    const amp = !run ? 0.35 : open ? 1 : 0.4;
    T.amp = (T.amp ?? 0.35) + (amp - (T.amp ?? 0.35)) * DT * 2.5;
    T.lean = T.amp * Math.sin((T.t / PERIOD) * TAU);
    if (!run) return;
    for (const b of T.balls) {
      b.age += DT;
      const tired = 1 + Math.max(0, b.age - 8) * 0.8;
      b.vx += T.lean * PUSH * DT; b.vx -= b.vx * (b.side ? 1.5 : DRAG) * tired * DT;
      if (!b.side) {
        b.vy += (-b.y * 90 - b.vy * 12) * DT;
        if (!open) { b.side = rnd() < 0.5 || blocked(b) ? -1 : 1; b.vy = b.side * (2.2 + rnd() * 1.4); }
      } else {
        const o = b.y - rowY(b.side, b.x);
        b.vy += (Math.abs(o) < 0.25 ? -o * 8 : -Math.sign(o) * ROW) * DT; b.vy -= b.vy * 1.6 * DT;
        b.vx -= b.x * CENTER * DT; // 閉じた流氷は、まん中が少し低い
        if (b.age > 10 && rnd() < DT * 3) { b.vx += (rnd() - 0.5) * 6; b.vy += (rnd() - 0.5) * 4; }
        const over = o * b.side - WALL; // 列の外側の壁
        if (over > 0) { b.y -= b.side * over; if (b.vy * b.side > 0) { b.hit = Math.max(b.hit, Math.abs(b.vy)); b.vy *= -0.35; } }
        if (b.y * b.side < BALL * 0.6) { b.y = b.side * BALL * 0.6; if (b.vy * b.side < 0) b.vy *= -0.3; } // 閉じた溝のふち
        for (let i = 0; i < spots.length; i++) {
          const h = spots[i]; if (h.side !== b.side) continue;
          const dx = h.x - b.x, dy = h.y - b.y, d = Math.hypot(dx, dy) || 1e-6;
          if (b.age > 18 && !T.plugged.has(i)) { fell.push([b, i]); b.gone = true; break; } // 万一止まった時の備え
          if (T.plugged.has(i)) { // HOLD のボールがふさいでいる
            const min = BALL * 1.9; if (d >= min) continue;
            const nx = -dx / d, ny = -dy / d, v = b.vx * nx + b.vy * ny;
            b.x += nx * (min - d); b.y += ny * (min - d);
            if (v < 0) { b.vx -= 1.5 * v * nx; b.vy -= 1.5 * v * ny; b.hit = Math.max(b.hit, -v); }
            b.vx -= Math.sign(b.x) * 16 * DT; b.vy -= b.side * 26 * DT; // 溝の側へ回りこんで、まん中へ向かう
          } else if (d < FLOE.hole) {
            b.vx += ((dx / d) * PULL - b.vx * 1.6) * DT; b.vy += ((dy / d) * PULL - b.vy * 1.6) * DT;
            if (d < FLOE.hole * 0.5 && Math.hypot(b.vx, b.vy) < CATCH * tired) { fell.push([b, i]); b.gone = true; break; }
          }
        }
      }
      b.x += b.vx * DT; b.y += b.vy * DT;
      const end = b.side ? 4.35 : FLOE.half;
      if (Math.abs(b.x) > end) { const g = Math.sign(b.x); b.x = g * end; if (b.vx * g > 0) { b.hit = Math.max(b.hit, Math.abs(b.vx) * 0.6); b.vx *= -0.35; } }
    }
    if (T.balls.some((b) => b.gone)) { T.balls = T.balls.filter((b) => !b.gone); for (const [b] of fell) delete b.gone; }
    for (let i = 0; i < T.balls.length; i++) for (let j = i + 1; j < T.balls.length; j++) {
      const a = T.balls[i], b = T.balls[j], x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1e-6;
      if (d >= BALL * 2) continue;
      const nx = x / d, ny = y / d, o = (BALL * 2 - d) / 2, v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      if (v < 0) { const p = v * 0.8; a.vx += p * nx; a.vy += p * ny; b.vx -= p * nx; b.vy -= p * ny; a.hit = Math.max(a.hit, -v); }
    }
  }
  return T;
}
