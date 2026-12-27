// ピエロとカラスの台に共通の、1人用プッシャー（Rapier）。DOM / three に依存しないので Node でも動く。
//   上の段（前後に動く台）に落ちたメダルが、奥の壁に止められて前へ押し出され、下の段へ落ちる。
//   下の段の手前のふちから、まんなかの口へ落ちた分が獲得。両はしの口に落ちた分は、獲得にならない
// 座標: x=右、y=上、z=手前。メダルの直径は 1
export const BASE = {
  G: -32, DT: 1 / 120, R: 0.5, HH: 0.065,
  top: 0.95, half: 2.7,                    // 上の段の高さ / 上の段の半幅
  back: 0, c: 2.1, a: 0.85, T: 4.2,        // 奥の壁 / 上の段の前の面 z = c + a*sin / 往復の秒数
  flare: 3.2, edge: 7.2, wide: 4.1,        // 下の段は flare から手前へ広がり、ふち edge で半幅 wide になる
  mouth: 1.85,                             // 獲得になる口の半幅
  tall: 6, left: 6, wall: 7,               // 右、左、奥の壁の上の高さ
  max: 420,                                // 台にのる枚数の上限（計算が重くなりすぎないように）
  fill: 115,                               // 初めての時に敷く枚数
};
export const halfAt = (z, p = BASE) => p.half + Math.max(0, (z - p.flare) / (p.edge - p.flare)) * (p.wide - p.half);

const rnd = (a, b) => a + Math.random() * (b - a);

// on: { pay(coin), lost(coin), hit(v), step(dt) 物理の1刻みごと } / size: BASE から変える寸法
export function createPusher(R, { saved = null, on = {}, size = {} } = {}) {
  const P = { ...BASE, ...size };
  const world = new R.World({ x: 0, y: P.G, z: 0 });
  world.timestep = P.DT; world.integrationParameters.numSolverIterations = 6;
  const fixed = (hx, hy, hz, x, y, z, o = {}) => {
    const d = R.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (o.yaw) d.setRotation({ x: 0, y: Math.sin(o.yaw / 2), z: 0, w: Math.cos(o.yaw / 2) });
    world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setFriction(o.f ?? 0.1).setRestitution(0.1), world.createRigidBody(d));
  };
  fixed(P.wide + 0.4, 0.3, P.edge / 2 + 1, 0, -0.3, P.edge / 2 - 1, { f: 0.5 });
  fixed(P.half + 0.4, (P.wall - P.top - 0.02) / 2, 0.3, 0, (P.wall + P.top + 0.02) / 2, P.back - 0.3);
  const len = Math.hypot(P.edge - P.flare, P.wide - P.half), yaw = Math.atan2(P.wide - P.half, P.edge - P.flare);
  for (const [s, h] of [[-1, P.left / 2], [1, P.tall / 2]]) {
    fixed(0.2, h, P.flare / 2 + 0.5, s * (P.half + 0.2), h, P.flare / 2 - 0.5);
    fixed(0.2, h, len / 2 + 0.1, s * ((P.half + P.wide) / 2 + 0.2 * Math.cos(yaw)), h, (P.flare + P.edge) / 2 - 0.2 * Math.sin(yaw), { yaw: s * yaw });
  }
  const table = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, P.top / 2, 0));
  world.createCollider(R.ColliderDesc.cuboid(P.half - 0.03, P.top / 2 - 0.01, 3).setFriction(0.35).setRestitution(0.05), table);

  const S = {
    P, world, coins: [], t: 0, acc: 0,
    get front() { return P.c + P.a * Math.sin((S.t / P.T) * Math.PI * 2); },
    // 補間した、描く時の前の面
    get shown() { return P.c + P.a * Math.sin(((S.t - P.DT + S.acc) / P.T) * Math.PI * 2); },
    drop(x, y, z, v = {}, q = null) {
      if (S.coins.length >= P.max) return null;
      const yawQ = rnd(0, Math.PI), t = rnd(-0.2, 0.2);
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q ?? { x: Math.sin(t / 2), y: Math.sin(yawQ / 2) * Math.cos(t / 2), z: 0, w: Math.cos(yawQ / 2) * Math.cos(t / 2) }).setLinearDamping(0.05).setAngularDamping(0.4));
      world.createCollider(R.ColliderDesc.cylinder(P.HH, P.R).setFriction(0.3).setRestitution(0.12).setDensity(1), b);
      b.setLinvel({ x: v.x ?? 0, y: v.y ?? 0, z: v.z ?? 0 }, true);
      const c = { b, air: !q }; S.coins.push(c);
      return c;
    },
    update(dt) { S.acc += dt; for (let n = 0; S.acc >= P.DT && n < 7; n++) { S.acc -= P.DT; step(); } if (S.acc > P.DT) S.acc = 0; },
    snapshot: () => ({ v: 1, half: P.half, t: +(S.t % P.T).toFixed(3), coins: S.coins.flatMap(({ b }) => { const p = b.translation(), q = b.rotation(); return [p.x, p.y, p.z, q.x, q.y, q.z, q.w].map((n) => Math.round(n * 1000)); }) }),
    dispose() { world.free(); },
  };
  let quiet = false;
  function step() {
    S.t += P.DT;
    table.setNextKinematicTranslation({ x: 0, y: P.top / 2, z: S.front - 3 });
    if (!quiet) on.step?.(P.DT);
    world.step();
    for (let i = S.coins.length - 1; i >= 0; i--) {
      const c = S.coins[i], p = c.b.translation();
      if (c.air && c.b.linvel().y > -2) { c.air = false; if (!quiet) on.hit?.(p); }
      if (p.y > -0.7 && Math.abs(p.x) < 9 && p.z > -4 && p.y < 30) continue;
      world.removeRigidBody(c.b); S.coins.splice(i, 1);
      if (!quiet) (p.z > P.edge - 0.5 && Math.abs(p.x) < P.mouth ? on.pay : on.lost)?.(p);
    }
  }
  // 幅のちがう台で保存した盤面は使わない
  function restore(s) {
    if (s?.v !== 1 || (s.half ?? BASE.half) !== P.half || !Number.isFinite(s.t) || !Array.isArray(s.coins) || s.coins.length % 7 || s.coins.length > P.max * 7 || !s.coins.every((n) => Number.isInteger(n) && Math.abs(n) < 2e4)) return false;
    S.t = s.t; table.setTranslation({ x: 0, y: P.top / 2, z: S.front - 3 }, true);
    for (let i = 0; i < s.coins.length; i += 7) {
      const [x, y, z, a, b, c, w] = s.coins.slice(i, i + 7).map((n) => n / 1000), l = Math.hypot(a, b, c, w) || 1;
      S.drop(x, y, z, {}, l > 0.5 ? { x: a / l, y: b / l, z: c / l, w: w / l } : { x: 0, y: 0, z: 0, w: 1 });
    }
    return true;
  }
  // 初めての時は、両方の段にメダルを敷いて落ち着かせる
  if (!restore(saved)) {
    quiet = true;
    for (let i = 0; i < P.fill; i++) {
      const up = i % 4 === 0, z = up ? rnd(0.6, 1.6) : rnd(3.4, P.edge - 1.1), w = (up ? P.half : halfAt(z, P)) - 0.6;
      S.drop(rnd(-w, w), (up ? P.top : 0) + 0.5 + (i % 10) * 0.2, z);
      if (i % 10 === 9) for (let k = 0; k < 24; k++) step();
    }
    for (let k = 0; k < 600; k++) step();
    quiet = false;
  }
  return S;
}
