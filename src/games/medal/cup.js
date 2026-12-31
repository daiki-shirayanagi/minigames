// メダルのカップと、カップにメダルがたまる物理（Rapier）。DOM / three に依存しないので Node でも回せる。
// 原点はカップの底の中心。大きさの単位は台と同じ（メダルの直径 = 1）
import { C } from './physics.js';

// 買う枚数が増えるほど大きいカップになる。pour: 実際に落として見せる枚数（多い時は間引き、枚数の表示で補う） / rate: 1秒に落とす枚数
export const CUPS = [
  { rb: 0.85, rt: 1.1, h: 1.9, pour: 20, rate: 14 },
  { rb: 1.25, rt: 1.6, h: 3.1, pour: 100, rate: 36 },
  { rb: 1.5, rt: 1.92, h: 3.5, pour: 165, rate: 50 },
  { rb: 1.65, rt: 2.12, h: 3.8, pour: 220, rate: 60 },
  { rb: 1.75, rt: 2.3, h: 4.0, pour: 275, rate: 70 },
  { rb: 1.9, rt: 2.55, h: 4.3, pour: 340, rate: 80 },
];
export const SPOUT = { y: 6.1, z: -1.1 }; // メダルが出る口
const DT = 1 / 90, SIDES = 20, GUARD = 3;  // GUARD: ふちからこぼれないよう、見えない壁を上に延ばす高さ
const rnd = (a, b) => a + Math.random() * (b - a);

export function createPour(RAPIER, cup) {
  const world = new RAPIER.World({ x: 0, y: C.G, z: 0 });
  world.timestep = DT;
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(4, 0.5, 4).setTranslation(0, -0.5, 0).setFriction(0.4), fixed);
  const slope = (cup.rt - cup.rb) / cup.h, tilt = Math.atan(slope), H = cup.h + GUARD, T = 0.3;
  const rMid = cup.rb + slope * (H / 2), rTop = cup.rb + slope * H;
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2, r = rMid + T / Math.cos(tilt);
    // y 軸で -a 回し、上が外へ開くように傾ける
    const sy = Math.sin(-a / 2), cy = Math.cos(-a / 2), sz = Math.sin(-tilt / 2), cz = Math.cos(-tilt / 2);
    world.createCollider(RAPIER.ColliderDesc.cuboid(T, H / 2 / Math.cos(tilt), (rTop + T) * Math.tan(Math.PI / SIDES))
      .setTranslation(Math.cos(a) * r, H / 2, Math.sin(a) * r)
      .setRotation({ x: sy * sz, y: sy * cz, z: cy * sz, w: cy * cz }).setFriction(0.15).setRestitution(0.2), fixed);
  }
  const P = {
    coins: [], hits: 0, // hits: 前に見てから、メダルや底に当たって止まり始めた枚数（音に使う）
    get full() { return P.coins.length >= cup.pour; },
    step(dt, pouring = true) {
      acc = Math.min(acc + dt, DT * 6);
      while (acc >= DT) {
        acc -= DT;
        if (pouring && !P.full) for (due += DT * cup.rate; due >= 1 && !P.full; due--) spawn();
        world.step();
        for (const c of P.coins) if (!c.hit && c.body.linvel().y > -4 && c.body.translation().y < cup.h) { c.hit = true; P.hits++; }
      }
    },
    free() { world.free(); },
  };
  let acc = 0, due = 0;
  function spawn() {
    const q = { x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(-1, 1), w: rnd(-1, 1) }, l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(rnd(-0.4, 0.4), SPOUT.y + rnd(-0.1, 0.1), SPOUT.z)
      .setRotation({ x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l })
      .setLinvel(rnd(-1.2, 1.2), -5, rnd(1.8, 5)).setAngvel({ x: rnd(-6, 6), y: rnd(-6, 6), z: rnd(-6, 6) })
      .setLinearDamping(0.1).setAngularDamping(0.6));
    world.createCollider(RAPIER.ColliderDesc.cylinder(C.coinHH, C.coinR).setFriction(0.25).setRestitution(0.2), body);
    P.coins.push({ body, hit: false });
  }
  return P;
}
