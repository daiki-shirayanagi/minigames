// 氷の皿をボールが転がる物理。上から見た2次元で計算し、高さは皿の形から決める。DOM / three に依存しない。
//
//   外側の坂はボールを穴の列へ落とし、内側の壁ははね返す。穴の列だけが回る（または揺れる）。
//   穴はボールを引き込み、ボールが十分に遅ければ落ちる。速いと、ふちでそれて次の穴へ向かう。
//   角度は x = cos, y = sin。画面では y が手前になる

export const BALL = 0.4;
const DT = 1 / 240, TAU = Math.PI * 2;
const SLOPE = 5.2, PULL = 26, FRICTION = 0.2, DISC_DRAG = 0.55, POST = 0.13, LEAN = 1.6, CATCH = 5.2;

// R 外のふち、P 穴の列、hole 穴の半径、in 内側の壁、spin 1秒の回転（rad）、sway それに足す揺れ [幅 rad, 周期 秒]
export const SHAPES = {
  t1: { R: 9.3, P: 7.75, hole: 0.74, in: 6.65, spin: 0.45, launch: [9.5, 12.5] },
  t2: { R: 6.2, P: 4.85, hole: 0.72, in: 3.85, spin: 0.07, sway: [0.75, 5.2], launch: [6.5, 8.5] },
  t3: { R: 3.5, P: 2.2, hole: 0.6, in: 1.3, spin: -0.75, launch: [4.5, 6.5] },
  rush: { R: 4.3, P: 2.75, hole: 0.74, in: 1.5, spin: 0.9, launch: [5, 7.5] },
};

export function createTable(id, count, rnd = Math.random) {
  const S = SHAPES[id];
  const T = {
    S, count, angle: rnd() * TAU, balls: [], plugged: new Set(), t: rnd() * 10,
    holeAngle: (i) => T.angle + (i / count) * TAU,
    // ふちの角度 at から、ふちに沿って打ち出す
    launch(ball, at, dir = 1) {
      const v = S.launch[0] + rnd() * (S.launch[1] - S.launch[0]), r = S.R - BALL;
      Object.assign(ball, { x: Math.cos(at) * r, y: Math.sin(at) * r, vx: -Math.sin(at) * v * dir, vy: Math.cos(at) * v * dir, age: 0, hits: 0, hit: 0 });
      T.balls.push(ball);
    },
    // dt 進め、落ちた [ボール, 穴] の並びを返す
    step(dt) {
      const fell = [];
      if (!T.balls.length) { T.t += dt; T.angle += T.turn() * dt; acc = 0; return fell; } // 誰もいない皿は回すだけ
      acc = Math.min(acc + dt, 0.1);
      while (acc >= DT) { acc -= DT; tick(fell); }
      return fell;
    },
    turn() { return S.spin + (S.sway ? Math.cos((T.t / S.sway[1]) * TAU) * S.sway[0] * (TAU / S.sway[1]) : 0); },
  };
  let acc = 0;
  function bounce(b, nx, ny, e, wx = 0, wy = 0) {
    const vn = (b.vx - wx) * nx + (b.vy - wy) * ny;
    if (vn >= 0) return;
    b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
    b.hit = Math.max(b.hit, -vn); if (vn < -0.8) b.hits++;
  }
  function tick(fell) {
    const w = T.turn();
    T.t += DT; T.angle += w * DT;
    for (const b of T.balls) {
      b.age += DT;
      const r = Math.hypot(b.x, b.y) || 1e-6, nx = b.x / r, ny = b.y / r;
      const onDisc = Math.abs(r - S.P) < S.hole + 0.1;
      // 皿の傾き。穴の列へ向かう
      const g = onDisc ? (S.P - r) * 2.4 : r > S.P ? -SLOPE : SLOPE * 0.8;
      b.vx += nx * g * DT; b.vy += ny * g * DT;
      // 転がりの抵抗。長く回っているほど強くして、必ず落ちるようにする
      const tired = 1 + Math.max(0, b.age - 3) * 0.8;
      const dx = onDisc ? -w * b.y : 0, dy = onDisc ? w * b.x : 0, k = (onDisc ? DISC_DRAG : FRICTION) * tired * DT;
      b.vx -= (b.vx - dx) * k; b.vy -= (b.vy - dy) * k;
      b.x += b.vx * DT; b.y += b.vy * DT;
      if (r > S.R - BALL) { const o = r - (S.R - BALL); b.x -= nx * o; b.y -= ny * o; bounce(b, -nx, -ny, 0.25); }
      if (r < S.in + BALL) { const o = S.in + BALL - r; b.x += nx * o; b.y += ny * o; bounce(b, nx, ny, 0.45); }
      if (r > S.P + S.hole + 1) continue;
      if (onDisc) {
        // 穴と穴の間は、近いほうの空いた穴へゆるく下っている。長く止まっているボールは、氷がゆれて動く
        const u = (Math.atan2(b.y, b.x) - T.angle) / TAU * count;
        let to = 0, near = Infinity;
        for (let i = 0; i < count; i++) { if (T.plugged.has(i)) continue; const o = (((i - u) % count) + count * 1.5) % count - count / 2; if (Math.abs(o) < near) { near = Math.abs(o); to = Math.sign(o); } }
        b.vx += -ny * to * LEAN * DT; b.vy += nx * to * LEAN * DT;
        if (b.age > 7 && rnd() < DT * 3) { b.vx += (rnd() - 0.5) * 6; b.vy += (rnd() - 0.5) * 6; }
      }
      const near = Math.round(((Math.atan2(b.y, b.x) - T.angle) / TAU) * count);
      for (let k = near - 1; k <= near + 1; k++) { // 届くのは、いちばん近い穴とその両どなりだけ
        const i = ((k % count) + count) % count, a = T.holeAngle(i), hx = Math.cos(a) * S.P, hy = Math.sin(a) * S.P, ox = hx - b.x, oy = hy - b.y, d = Math.hypot(ox, oy);
        const wx = -w * hy, wy = w * hx;
        if (T.plugged.has(i)) { // HOLD のボールが入っている穴は、ふさがっている
          if (d < BALL * 2) { const o = BALL * 2 - d; b.x -= (ox / d) * o; b.y -= (oy / d) * o; bounce(b, -ox / d, -oy / d, 0.6, wx, wy); }
        } else if (d < S.hole) {
          b.vx += (ox / (d || 1)) * PULL * DT; b.vy += (oy / (d || 1)) * PULL * DT;
          b.vx -= (b.vx - wx) * 1.6 * DT; b.vy -= (b.vy - wy) * 1.6 * DT;
          if (d < S.hole * 0.5 && Math.hypot(b.vx - wx, b.vy - wy) < CATCH * Math.max(1, tired * 0.7)) { fell.push([b, i]); b.gone = true; break; }
        }
        // 穴と穴の間の、氷の柱
        const pa = a + TAU / count / 2, px = Math.cos(pa) * S.P, py = Math.sin(pa) * S.P, qx = b.x - px, qy = b.y - py, pd = Math.hypot(qx, qy), min = POST + BALL;
        if (pd < min) { b.x += (qx / pd) * (min - pd); b.y += (qy / pd) * (min - pd); bounce(b, qx / pd, qy / pd, 0.55, -w * py, w * px); }
      }
    }
    if (T.balls.some((b) => b.gone)) { T.balls = T.balls.filter((b) => !b.gone); for (const [b] of fell) delete b.gone; }
    for (let i = 0; i < T.balls.length; i++) for (let j = i + 1; j < T.balls.length; j++) {
      const a = T.balls[i], b = T.balls[j], x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1e-6;
      if (d >= BALL * 2) continue;
      const nx = x / d, ny = y / d, o = (BALL * 2 - d) / 2, vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      if (vn < 0) { const p = vn * 0.8; a.vx += p * nx; a.vy += p * ny; b.vx -= p * nx; b.vy -= p * ny; a.hit = Math.max(a.hit, -vn); }
    }
  }
  return T;
}
