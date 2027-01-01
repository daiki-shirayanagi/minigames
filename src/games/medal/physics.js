// メダルプッシャーの物理シミュレーション（Rapier）。DOM / three に依存しないので Node でも回せる。
//
// 座標系: x=右, y=上, z=手前（プレイヤー側）。コイン直径=1。
//   ・盤面レーン（ピン盤）: z∈[-1.3, 0.65] の縦長の隙間。コインはここでは z 方向に固定され、
//     正面向きの円盤として落ちる（ピンやバーに当たる様子が読みやすい）。
//   ・盤面の下をプッシャー(kinematic)が前後し、手前のステージ上のコインを押し出す。
//   ・ステージ前縁から落ちたコインがペイアウト。

import { JEWELS, lotteryFor } from './jewels.js';
import { createCascade } from './cascade.js';

// どの台にも共通の寸法。選んだ台の違いは useMachine で上書きする
const BASE = {
  G: -32,
  DT: 1 / 120,

  halfW: 5.15,          // 側壁の内側 x
  laneZ0: -1.3,         // ピン盤の奥ガラス（内側）
  laneZ1: 0.65,         // ピン盤の手前ガラス（内側）
  laneC: -0.325,        // コインを固定する z
  boardTop: 11.4,
  boardBottom: 2.75,    // 手前ガラスの下端。入口から出たビッグジュエルがくぐれる高さ
  stageEdge: 7.5,       // ステージ前縁 z
  stageBack: -1.3,

  pusherTop: 0.32,
  pusherC: 0.6, pusherA: 0.9, pusherT: 4.0,   // 前面 z = C + A*sin(...)。引っ込んでも奥の壁からコイン1枚分残る
  // 台のメダルが増えると、押し台の上まで山が乗り、押し台だけがその下ですべって何も進まなくなる。
  // そこで、多い時は前へ出る間だけ上面をすべりにくくして、上の山ごと前へ運ぶ。戻る時はすべるので、山は奥の壁で止まって前へ落ちる
  // from: 効き始める枚数 / full: 最大になる枚数 / min, max: 上面の摩擦
  grip: { from: 350, full: 650, min: 0.1, max: 1.5 },

  slotX: 0, slotY: 10.35,          // コイン吐き出し位置
  pivotY: 10.5, barOff: 0.8, barLen: 2.2, barSwing: 0.5, barPeriod: 2.7,

  pins: [],             // 台ごとのピン [x, y, 半径]（machines.js）
  pinR: 0.12,

  gateHalf: 1.05, gateTop: 2.5,    // 城の入口（奥の壁の中央、プッシャーの上面から）。ジュエルはここから出る
  gateSpeed: 1.3,                  // 入口から出てくる速さ

  // 左のボーナスプッシャー: 縁の手前だけ上り坂になった平らな台。押し台はふだん奥の壁の中にしまってあり、プッシュの時だけ台の半分（drum + push）まで出る
  bonus: { y: 3.2, z: 3.9, halfZ: 2.6, back: -9.3, edge: -4.3, bulge: 0.9, drum: -9.35, drumBulge: 0.9, drumH: 0.7, push: 2.55, T: 3.4, wallH: 1.3, rampL: 1.2, rampH: 0.28 }, // rampL, rampH: 縁の手前の上り坂の長さと高さ
  // 右の円盤抽選機: 台から落ちたビッグジュエルが、回る円盤の穴に落ちる（穴はジュエルよりひと回り大きい）
  disc: { x: 8.42, y: 3.0, z: 4.0, n: 5, ring: 1.55, holeR: 0.85, r: 2.42, R: 2.92, rise: 0.42, wall: 1.1, omega: 1.1 },

  // チャッカー: ピンの下を左右に動く輪。投入したメダルも、ごほうびで降ってきたメダルも、上から通るとすごろくのさいころが1回分たまる。増えすぎる分は横穴の長さ（hole.len）で抑える。当たり判定はなく、メダルはそのまま下の台へ落ちる
  // half: メダルの中心が通れば数える半幅。描いた輪の内側と同じ（engine.js） / swing: 左右に動く幅（台ごとに、メダルの落ち方に合わせる）/ wide: グリーンのジュエルで広がる倍率
  chucker: { y: 3.05, half: 0.55, swing: 3.3, T: 8, wide: 2 },

  coinR: 0.5, coinHH: 0.065,
  ballSmall: 0.55, ballBig: 0.8,

  rampZ0: 6.0, rampH: 0.3,    // 前縁手前の上り坂（z0 から前縁まで高さ rampH まで上がる）
  // コインタワー: 中心は空洞。六角形の角と辺の中点に交互に6枚ずつ積む。テーブル下の昇降口からせり上がる。
  towerRigid: false,                     // true: 立っている間は1つの剛体 / false: 1枚ずつ物理で積む
  towerX: 0, towerZ: 3.3,                // 昇降口の位置（プッシャーが届かないギリギリ）
  // towerRing: 六角形の外接円の半径。辺の中点の段でも隣のコインと重ならないよう 1.0/cos30° 以上にする
  towerLayers: 24, towerRing: 1.17, towerR: 1.62,
  hatchHalf: 1.8,                       // 昇降口（正方形）の半幅
  // 横穴: 左右の壁の手前寄りの、床に接した穴。落ちたメダルは獲得にならない。len: 奥行き（長いほど吐き出し率が下がる） / z1: 手前の端 / h: 高さ（小ジュエルの直径より低い）
  // bite: 床の側へ切りこむ幅。壁ぞいに進むメダルが、ここで傾いて落ちる。上り坂（rampZ0）より奥に収める
  hole: { len: 2.9, z1: 6.15, h: 0.75, bite: 0.65 },
};
// 今の台の寸法。動かすのは1度に1台だけなので、共有して書きかえる
export const C = { ...BASE };
export function useMachine(m) { Object.assign(C, BASE, m.board, { pins: m.pins, chucker: { ...BASE.chucker, ...m.chucker }, hole: { ...BASE.hole, len: m.hole ?? BASE.hole.len } }); }

// 衝突グループ（上位16bit=所属, 下位16bit=当たる相手）
const DOOR_GROUPS = 0x0002ffff, EXIT_GROUPS = 0x0001fffd, ALL_GROUPS = 0xffffffff;

// タワーを構成するコインの、タワー中心から見た位置（物理と描画で共用）
// n: 枚数。6枚に足りない一番上の段は、偏らないように間をあけて置く
export const towerMax = () => C.towerLayers * 6;
export function towerLayout(n = towerMax()) {
  const pitch = C.coinHH * 2 + 0.004, layers = Math.ceil(n / 6), H = layers * pitch, coins = [];
  for (let i = 0; i < layers; i++) {
    // 偶数段は六角形の角、奇数段は辺の中点にコインの中心を置く
    const y = -H / 2 + pitch / 2 + i * pitch, odd = i % 2 === 1;
    const r = odd ? C.towerRing * Math.cos(Math.PI / 6) : C.towerRing;
    const m = Math.min(6, n - i * 6);
    for (let k = 0; k < m; k++) {
      const j = Math.round((k * 6) / m), a = (j * Math.PI) / 3 + (odd ? Math.PI / 6 : 0);
      coins.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, yaw: a, layer: i });
    }
  }
  return { coins, H, layers };
}

// 長方形から穴をくり抜いた残り
function cut([x0, x1, z0, z1], [a0, a1, b0, b1]) {
  if (a0 >= x1 || a1 <= x0 || b0 >= z1 || b1 <= z0) return [[x0, x1, z0, z1]];
  const p = Math.max(z0, b0), q = Math.min(z1, b1), a = Math.max(x0, a0), b = Math.min(x1, a1);
  return [[x0, x1, z0, p], [x0, x1, q, z1], [x0, a, p, q], [b, x1, p, q]].filter((r) => r[1] - r[0] > 1e-6 && r[3] - r[2] > 1e-6);
}
// ステージ床を、昇降口と横穴を避けて分けたもの [x0, x1, z0, z1]（物理と描画で共用）
export function floorPieces() {
  const W = C.halfW + 0.2, h = C.hatchHalf, tx = C.towerX, tz = C.towerZ, z0 = C.stageBack - 0.2, z1 = C.stageEdge;
  const { len, z1: b1, bite } = C.hole, a = C.halfW - bite, holes = [[-W, -a, b1 - len, b1], [a, W, b1 - len, b1]];
  const pieces = [[-W, W, z0, tz - h], [-W, W, tz + h, z1], [-W, tx - h, tz - h, tz + h], [tx + h, W, tz - h, tz + h]];
  return holes.reduce((list, hole) => list.flatMap((r) => cut(r, hole)), pieces);
}
export const towerShaftDepth = () => C.towerLayers * (C.coinHH * 2 + 0.004) + 0.4;

// ボーナスプッシャーの台と押し板の輪郭 [x, z]（z は台の中心から。物理と描画で共用）
function bulgeOutline(back, front, bulge, half, n = 16) {
  const out = [[back, -half]];
  for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1; out.push([front - bulge * u * u, u * half]); }
  out.push([back, half]);
  return out;
}
export const bonusOutline = (n) => bulgeOutline(C.bonus.back, C.bonus.edge, C.bonus.bulge, C.bonus.halfZ, n);
export const drumOutline = (n) => bulgeOutline(C.bonus.drum - 3.4, C.bonus.drum, C.bonus.drumBulge, C.bonus.halfZ - 0.06, n);

// 横穴のフタ（壁の板と、その下から床の切りこみへのびる板）の x。shut: 0 で壁の奥に引っ込み、1 でふさぐ（物理と描画で共用）
export const plugX = (s, shut) => s * (C.halfW + 0.05 + (1 - shut) * (0.85 + C.hole.bite));

// 台の縁に沿った上り坂を、縁の曲線に合わせて n 個に分けたもの。坂の下の端 a と縁 b の [x, z] を並べる（物理と描画で共用）
export function bonusRamp(n = 12) {
  const { edge, bulge, halfZ, rampL } = C.bonus;
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = (i / n) * 2 - 1, x = edge - bulge * u * u, z = u * halfZ;
    return { a: [x - rampL, z], b: [x, z] };
  });
}
// 上り坂で持ち上がる高さ（坂の外では 0）。main / bonus は縁の高さ
function rampLift(x, y, z, main, bonus) {
  const B = C.bonus, on = (d, len, h) => (d > 0 && d < len + 0.3 ? h * Math.min(1, d / len) : 0);
  if (x < -C.halfW) {
    const u = (z - B.z) / B.halfZ;
    return y > B.y && Math.abs(u) < 1 ? on(x - (B.edge - B.bulge * u * u - B.rampL), B.rampL, bonus) : 0;
  }
  return y > 0 ? on(z - C.rampZ0, C.stageEdge - C.rampZ0, main) : 0;
}

// クォータニオンでベクトルを回す
function qrot(q, v) {
  const { x, y, z, w } = q;
  const ix = w * v.x + y * v.z - z * v.y, iy = w * v.y + z * v.x - x * v.z, iz = w * v.z + x * v.y - y * v.x, iw = -x * v.x - y * v.y - z * v.z;
  return { x: ix * w + iw * -x + iy * -z - iz * -y, y: iy * w + iw * -y + iz * -x - ix * -z, z: iz * w + iw * -z + ix * -y - iy * -x };
}
function qmul(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

// 上り坂の板の姿勢（物理と描画で共用）
export function rampPose() {
  const dz = C.stageEdge - C.rampZ0, h = C.rampH, a = Math.atan2(h, dz), hy = 0.2;
  const ny = Math.cos(a), nz = -Math.sin(a); // 坂の上面の法線
  return {
    hy, hz: Math.hypot(dz, h) / 2, angle: -a,
    x: 0, y: h / 2 - hy * ny, z: (C.rampZ0 + C.stageEdge) / 2 - hy * nz,
    q: { x: Math.sin(-a / 2), y: 0, z: 0, w: Math.cos(-a / 2) },
  };
}

const rotX90 = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
const rnd = (a, b) => a + Math.random() * (b - a);

export function createSim(RAPIER, hooks = {}) {
  const world = new RAPIER.World({ x: 0, y: C.G, z: 0 });
  world.timestep = C.DT;
  world.integrationParameters.numSolverIterations = 6;
  const eq = new RAPIER.EventQueue(true);
  const info = new Map(); // collider handle -> kind

  const sim = {
    world, t: 0, acc: 0,
    coins: [], balls: [],
    pusherZ: C.pusherC, barAngle: 0,
    chuckX: 0, chuckHalf: C.chucker.half, chuckWide: false, // chuckWide: 広げておくか
    tower: null,
    bonusQueue: [], bonusTimer: 0,
    impacts: [],
    stats: { payouts: 0, dropped: 0, lost: 0 },   // lost: 横穴に落ちた枚数
    dispenseCooldown: 0,
    hooks,
  };

  // ---------- static ----------
  function addStatic(kind, hx, hy, hz, cx, cy, cz, o = {}) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz));
    const cd = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(o.friction ?? 0.2).setRestitution(o.rest ?? 0.2);
    const col = world.createCollider(cd, body);
    info.set(col.handle, kind);
    return col;
  }
  const W = C.halfW;
  // ステージ床（昇降口と横穴をあけてある）
  for (const [x0, x1, z0, z1] of floorPieces()) {
    addStatic('floor', (x1 - x0) / 2, 0.25, (z1 - z0) / 2, (x0 + x1) / 2, -0.25, (z0 + z1) / 2, { friction: 0.6, rest: 0.1 });
  }
  // 昇降口の縦穴
  {
    const h = C.hatchHalf, d = towerShaftDepth() + 0.6, tx = C.towerX, tz = C.towerZ;
    for (const sx of [-1, 1]) addStatic('wall', 0.1, d / 2, h, tx + sx * (h + 0.1), -d / 2, tz);
    for (const sz of [-1, 1]) addStatic('wall', h + 0.2, d / 2, 0.1, tx, -d / 2, tz + sz * (h + 0.1));
    addStatic('wall', h, 0.1, h, tx, -d - 0.1, tz);
  }
  // 前縁手前の上り坂: 傾けた板の上面を坂にする
  {
    const r = rampPose();
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(r.x, r.y, r.z).setRotation(r.q));
    const col = world.createCollider(RAPIER.ColliderDesc.cuboid(W, r.hy, r.hz).setFriction(0.6).setRestitution(0.1), body);
    info.set(col.handle, 'floor');
  }
  // ステージの前の受け皿
  addStatic('tray', 6.7, 0.25, 2.0, 1.55, -2.7, 8.5, { friction: 0.6, rest: 0.1 });
  // ピン盤の奥壁（床から天井まで）と手前ガラス（下端 boardBottom から）
  // 入口の扉の部分だけ別の当たり判定にして、出てくる途中のジュエルだけを通す（コインは入れない）
  {
    const g = C.gateHalf, side = (W - g) / 2, z = C.laneZ0 - 0.05;
    for (const s of [-1, 1]) addStatic('wall', side, 5.7, 0.05, s * (g + side), 5.7, z);
    addStatic('wall', g, (11.4 - C.gateTop) / 2, 0.05, 0, (11.4 + C.gateTop) / 2, z);
    addStatic('wall', g, C.gateTop / 2, 0.05, 0, C.gateTop / 2, z).setCollisionGroups(DOOR_GROUPS);
  }
  addStatic('glass', W, (C.boardTop - C.boardBottom) / 2, 0.05, 0, (C.boardTop + C.boardBottom) / 2, C.laneZ1 + 0.05);
  // 左右の壁: ピン盤部分は天井まで、ステージ部分は低い
  addStatic('wall', 0.1, C.boardTop / 2, (C.laneZ1 - C.laneZ0) / 2, -W - 0.1, C.boardTop / 2, C.laneC);
  addStatic('wall', 0.1, C.boardTop / 2, (C.laneZ1 - C.laneZ0) / 2, W + 0.1, C.boardTop / 2, C.laneC);
  // ステージの横の壁は、横穴を残して奥、手前、上に分ける
  for (const side of [-1, 1]) {
    const { len, z1, h } = C.hole, z0 = z1 - len, x = side * (W + 0.1);
    addStatic('wall', 0.1, 1.2, (z0 - C.laneZ1) / 2, x, 1.2, (z0 + C.laneZ1) / 2);
    addStatic('wall', 0.1, 1.2, (C.stageEdge - z1) / 2, x, 1.2, (C.stageEdge + z1) / 2);
    addStatic('wall', 0.1, (2.4 - h) / 2, len / 2, x, (2.4 + h) / 2, z1 - len / 2);
  }

  // ピン
  for (const [x, y, r = C.pinR] of C.pins) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, C.laneC));
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.97, r).setRotation(rotX90).setRestitution(0.55).setFriction(0.1), body);
    info.set(col.handle, 'pin');
  }

  // バー（ピボットから吊られた2本）
  const bars = [-1, 1].map((s) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(s * C.barOff, C.pivotY - C.barLen / 2, C.laneC));
    const col = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.12, C.barLen / 2, 0.95).setRestitution(0.35).setFriction(0.1), body);
    info.set(col.handle, 'bar');
    return { body, s };
  });

  // プッシャー
  const pusher = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, C.pusherTop / 2, 0));
  const pusherCol = world.createCollider(
    RAPIER.ColliderDesc.cuboid(W - 0.08, C.pusherTop / 2, 3.0).setFriction(C.grip.min).setRestitution(0.1)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min), pusher);
  info.set(pusherCol.handle, 'pusher');
  function updateGrip() {
    const { from, full, min, max } = C.grip, u = Math.min(1, (sim.coins.length - from) / (full - from));
    const on = u > 0 && Math.cos((sim.t / C.pusherT) * Math.PI * 2) > 0; // 前へ出ている間
    // メダルの側の摩擦（0.3）より大きくできるよう、効いている間は大きい方をとる
    pusherCol.setFrictionCombineRule(on ? RAPIER.CoefficientCombineRule.Max : RAPIER.CoefficientCombineRule.Min);
    pusherCol.setFriction(on ? min + (max - min) * u : min);
  }

  // 昇降口: エレベーター台と、穴をふさぐ左右2枚のハッチ（閉じると床と面一、開くと床下に引っ込む）
  const h = C.hatchHalf;
  const elevator = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(C.towerX, -0.1, C.towerZ));
  info.set(world.createCollider(RAPIER.ColliderDesc.cuboid(h - 0.02, 0.1, h - 0.02).setFriction(0.6).setRestitution(0.1), elevator).handle, 'floor');
  const hatches = [-1, 1].map((sx) => {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(C.towerX + sx * h * 1.55, -0.1, C.towerZ));
    info.set(world.createCollider(RAPIER.ColliderDesc.cuboid(h / 2 - 0.01, 0.1, h - 0.02).setFriction(0.35).setRestitution(0.1), b).handle, 'floor');
    return { b, sx };
  });
  // 横穴のフタ。閉じる時は、穴に入りかけたメダルを台へ押し戻す
  sim.holeShut = false; // true にすると閉じていく
  sim.plug = 0;         // 0: 開いている 〜 1: 閉じている
  const plugPos = (s) => ({ x: plugX(s, sim.plug), y: C.hole.h / 2, z: C.hole.z1 - C.hole.len / 2 });
  const plugs = [-1, 1].map((s) => {
    const { x, y, z } = plugPos(s), b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    info.set(world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, C.hole.h / 2 - 0.02, C.hole.len / 2 - 0.02).setFriction(0.1), b).handle, 'wall');
    info.set(world.createCollider(RAPIER.ColliderDesc.cuboid(C.hole.bite / 2 + 0.05, 0.05, C.hole.len / 2 - 0.02).setTranslation(-s * C.hole.bite / 2, -C.hole.h / 2 - 0.05, 0).setFriction(0.4), b).handle, 'floor');
    return { b, s };
  });
  function updatePlugs(dt) {
    sim.plug += Math.max(-dt * 2, Math.min(dt * 2, (sim.holeShut ? 1 : 0) - sim.plug));
    for (const { b, s } of plugs) b.setNextKinematicTranslation(plugPos(s));
  }
  // sim.elevY: エレベーター台の上面の高さ / sim.hatchOpen: 1 で床下に引っ込み、0 で穴をふさぐ（タワーの節で初期化）

  // ---------- コイン / ボール ----------
  let nextId = 1;
  function makeCoin(x, y, z, { flat = false, locked = false, rot = null } = {}) {
    const q = rot || (flat ? { x: 0, y: 0, z: 0, w: 1 } : rotX90);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q)
        .setLinearDamping(0.02).setAngularDamping(0.15).setCanSleep(true));
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(C.coinHH, C.coinR).setRestitution(0.3).setFriction(0.3).setDensity(1)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
    info.set(col.handle, 'coin');
    const coin = { id: nextId++, body, col, locked: false, pitch: rnd(0.88, 1.15), slow: 0, age: 0, synced: false };
    if (locked) lock(coin);
    sim.coins.push(coin);
    return coin;
  }
  function lock(c) {
    c.locked = true;
    c.body.setEnabledTranslations(true, true, false, true);
    c.body.setEnabledRotations(false, false, true, true);
  }
  function unlock(c) {
    c.locked = false;
    c.body.setEnabledTranslations(true, true, true, true);
    c.body.setEnabledRotations(true, true, true, true);
    // 縁から着地した時にどちらかへ倒れるよう、軽くひねる
    c.body.applyTorqueImpulse({ x: rnd(-0.004, 0.004), y: 0, z: 0 }, true);
  }
  function removeCoin(c) {
    info.delete(c.col.handle);
    world.removeRigidBody(c.body);
    const i = sim.coins.indexOf(c);
    if (i >= 0) sim.coins.splice(i, 1);
  }
  // ジュエル（形は球で近似）。転がり続けて勝手に落ちないよう減衰を強めにし、メダルに押されて進むようにする
  function makeBall(kind, x, y, z = C.laneC) {
    const big = JEWELS[kind].big, r = big ? C.ballBig : C.ballSmall;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.1).setAngularDamping(1.5));
    const col = world.createCollider(
      RAPIER.ColliderDesc.ball(r).setRestitution(0.5).setFriction(0.3).setDensity(big ? 2.2 : 1.6)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
    info.set(col.handle, 'ball');
    const ball = { id: nextId++, kind, big, r, body, col, age: 0, exiting: false };
    sim.balls.push(ball);
    return ball;
  }
  function removeBall(b) {
    info.delete(b.col.handle);
    world.removeRigidBody(b.body);
    sim.balls.splice(sim.balls.indexOf(b), 1);
  }

  // ---------- 公開操作 ----------
  sim.canDrop = () => {
    if (sim.dispenseCooldown > 0 || sim.cascade.active) return false; // 台がせり上がっている間は、投入口を閉じる
    // 吐き出し位置にコインが残っていたらダブり不可
    for (const c of sim.coins) {
      if (!c.locked) continue;
      const p = c.body.translation();
      if (p.y > C.slotY - 1.05 && Math.abs(p.x - C.slotX) < 1.1) return false;
    }
    return true;
  };
  sim.dropCoin = () => {
    if (!sim.canDrop()) return false;
    const c = makeCoin(C.slotX + rnd(-0.03, 0.03), C.slotY, C.laneC, { locked: true });
    c.body.setLinvel({ x: 0, y: -1.5, z: 0 }, true);
    sim.dispenseCooldown = 0.12;
    sim.stats.dropped++;
    hooks.dispense?.();
    return true;
  };
  // ボーナスコイン: ランダムな位置から、間隔を置いて落とす
  sim.queueBonus = (n, interval = 0.11) => { sim.bonusQueue.push(...Array(n).fill(interval)); };
  // 出現位置が空いているか（バー・ピン・他のコインやボールと重なると、押し出されて弾け飛ぶ）。
  // 1ステップで動く分を見込んで、ひと回り大きい形で調べる。
  const coinProbe = new RAPIER.Cylinder(C.coinHH + 0.12, C.coinR + 0.15);
  const isFree = (x, y, shape, rot = rotX90, z = C.laneC, flags = undefined) =>
    !world.intersectionWithShape({ x, y, z }, rot, shape, flags);
  function spawnBonusCoin() {
    for (let i = 0; i < 16; i++) {
      const x = rnd(-4.3, 4.3), y = 8.2 + rnd(0, 0.6);
      if (!isFree(x, y, coinProbe)) continue;
      const c = makeCoin(x, y, C.laneC, { locked: true });
      c.body.setLinvel({ x: rnd(-1.2, 1.2), y: -2, z: 0 }, true);
      c.body.setAngvel({ x: 0, y: 0, z: rnd(-4, 4) }, true);
      hooks.bonusCoin?.(x, y);
      return true;
    }
    return false; // 空きがなければ次のステップで出し直す
  }
  // RED JP の💰: 破れた底（at の中心、半径 r）から、n 枚を一気に落とす。1ステップに多くても2枚、重ならないよう向かい合わせに出す
  sim.gush = null;
  sim.startGush = (n, at) => { sim.gush = { ...at, left: n, rate: Math.max(110, Math.min(200, n * 0.7)), t: 0 }; };
  function updateGush(dt) {
    const g = sim.gush;
    if (!g) return;
    // 台にメダルが多い時は、計算が重くなりすぎないようゆっくり出す
    g.t = Math.min(2, g.t + dt * (sim.coins.length > 700 ? g.rate / 3 : g.rate));
    let first = null; // このステップで先に出した1枚の向き。物理が進むまでは isFree に見えない
    for (let i = 0; g.t >= 1 && i < 14; i++) {
      const a = first === null ? Math.random() * Math.PI * 2 : first + Math.PI + rnd(-0.4, 0.4), d = Math.sqrt(rnd(0.25, 1)) * g.r, dx = Math.cos(a) * d, dz = Math.sin(a) * d;
      const s = rnd(-0.12, 0.12), rot = { x: s, y: 0, z: 0, w: Math.sqrt(1 - s * s) };
      const y = g.y + rnd(-0.6, 0.6);
      if (!isFree(g.x + dx, y, coinProbe, rot, g.z + dz)) continue;
      const c = makeCoin(g.x + dx, y, g.z + dz, { rot });
      c.body.setLinvel({ x: dx * 1.5, y: -13, z: dz * 1.2 }, true);
      c.body.setAngvel({ x: rnd(-4, 4), y: 0, z: rnd(-4, 4) }, true);
      g.t -= 1;
      if (first !== null) g.t = Math.min(g.t, 0.99);
      first = a;
      if (--g.left === 0) { sim.gush = null; return; }
    }
  }
  // ビッグジュエルは、城の入口から出す。扉の奥で作り、壁を抜けるまで前へ歩かせる
  sim.spawnBall = (kind) => {
    if (sim.balls.some((b) => b.exiting)) return null; // 前のジュエルが出終わるまで待つ
    const r = JEWELS[kind].big ? C.ballBig : C.ballSmall;
    const b = makeBall(kind, 0, C.pusherTop + r + 0.05, C.laneZ0 - r - 0.4);
    b.exiting = true;
    b.col.setCollisionGroups(EXIT_GROUPS);
    hooks.ballSpawn?.(b);
    return b;
  };
  function updateExit(b, p) {
    if (p.z > C.laneZ0 + b.r + 0.05) {
      b.exiting = false;
      b.col.setCollisionGroups(ALL_GROUPS);
      b.body.setLinvel({ x: rnd(-3, 3), y: 0, z: C.gateSpeed }, true);
    } else {
      b.body.setLinvel({ x: -p.x * 4, y: Math.min(0, b.body.linvel().y), z: C.gateSpeed }, true);
    }
  }

  // ---------- ボーナスプッシャー ----------
  const B = C.bonus, bonusParts = []; // bonusParts: 左の台がよける時に一緒に動かす物
  {
    // 台の板（縁は丸い）と、台の胴、前後の壁
    const pts = [];
    for (const [x, z] of bonusOutline()) for (const y of [-0.3, 0]) pts.push(x, y, z);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, B.y, B.z));
    bonusParts.push(body);
    info.set(world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)).setFriction(0.3).setRestitution(0.1), body).handle, 'floor');
    // 縁の手前の上り坂。へこんだ曲面になるので、細かく分けて並べる
    const ramp = bonusRamp();
    for (let i = 1; i < ramp.length; i++) {
      const hull = [];
      for (const { a, b } of [ramp[i - 1], ramp[i]]) hull.push(a[0], 0, a[1], b[0], B.rampH, b[1], a[0], -0.3, a[1], b[0], -0.3, b[1]);
      info.set(world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(hull)).setFriction(0.3).setRestitution(0.1), body).handle, 'floor');
    }
    const part = (...a) => bonusParts.push(addStatic('wall', ...a).parent());
    part((-6.3 - B.back) / 2, B.y / 2, B.halfZ, (-6.3 + B.back) / 2, B.y / 2 - 0.05, B.z); // 横穴に入ったメダルが通れるように、見た目より細い
    // 奥の壁。押し台はここを通り抜けて出てくる（上に乗った物は、戻る時に壁で止まって台に残る）
    part(0.1, 1.2, B.halfZ, B.back - 0.1, B.y + 1.2, B.z);
    for (const s of [-1, 1]) part((-5.0 - B.back) / 2, 0.8, 0.05, (-5.0 + B.back) / 2, B.y + 0.8, B.z + s * (B.halfZ + 0.05));
  }
  const drum = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, B.y, B.z));
  {
    const pts = [];
    for (const [x, z] of drumOutline()) for (const y of [0.01, B.drumH]) pts.push(x, y, z);
    info.set(world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)).setFriction(0.1).setRestitution(0.05), drum).handle, 'pusher');
  }
  sim.bonusX = 0;          // 押し板の前進量
  sim.pushQueue = 0;       // 残りのボーナスプッシュ回数
  sim.pushing = false;
  sim.queuePush = (n) => { sim.pushQueue += n; };
  let bonusT = 0;
  function updateBonus(dt) {
    // 続けて押す時は、少し間をあける
    bonusT += dt;
    if (sim.pushing ? bonusT >= B.T : bonusT >= 0.8 && sim.pushQueue > 0) {
      bonusT = 0;
      sim.pushing = !sim.pushing;
      if (sim.pushing) { sim.pushQueue--; hooks.push?.(); }
    }
    sim.bonusX = sim.pushing ? B.push * (0.5 - Math.cos((bonusT / B.T) * Math.PI * 2) / 2) : 0;
    drum.setNextKinematicTranslation({ x: sim.bonusX - sim.part, y: B.y, z: B.z });
  }
  // 足す物は、押し台が届く奥の半分に落とす
  const bonusDropX = () => B.back + rnd(0.7, 2.2);
  // 台の上では転がりにくくしておく
  function toUpper(b) { b.upper = true; b.body.setLinearDamping(2.5); b.body.setAngularDamping(4); }
  // 小ジュエルを足す
  sim.addBonusJewel = (kind) => {
    if (sim.pushing) return null;
    const probe = new RAPIER.Ball(C.ballSmall + 0.05);
    for (let i = 0; i < 8; i++) {
      const x = bonusDropX(), z = B.z + rnd(-1.9, 1.9), y = B.y + 2;
      if (!isFree(x, y, probe, { x: 0, y: 0, z: 0, w: 1 }, z)) continue;
      const b = makeBall(kind, x, y, z);
      toUpper(b);
      hooks.bonusAdd?.(b, { x, y, z });
      return b;
    }
    return null;
  };
  // プッシュ中でなければ、縁の手前で止める（後から来たジュエルやメダルに押されて落ちないように）
  function holdOnBonus(b, p) {
    const u = (p.z - B.z) / B.halfZ, over = p.x + sim.part - (B.edge - B.bulge * u * u - 0.3), v = b.body.linvel();
    if (over > 0 && over < 0.35 && v.x > -0.3) b.body.setLinvel({ x: -0.3, y: v.y, z: v.z }, true);
  }
  function leaveBonus(b) {
    b.upper = false; b.age = 0;
    b.body.setLinearDamping(0.1); b.body.setAngularDamping(1.5);
    // 勢いあまって台を飛び越え、ペイアウトへ直接落ちないよう、台の中ほどへ向ける
    const p = b.body.translation(), v = b.body.linvel();
    b.body.setLinvel({ x: Math.min(v.x, 2.5), y: v.y, z: Math.min(v.z, (4 - p.z) * 1.2) }, true);
    hooks.bonusFall?.(b);
  }
  sim.addBonusCoin = () => makeCoin(bonusDropX(), B.y + 1.8, B.z + rnd(-1.9, 1.9), { flat: true });
  // プッシュの前に、獲得したメダルを奥へ降らせる
  sim.addPushCoin = () => {
    const c = sim.addBonusCoin();
    c.body.setLinvel({ x: 0, y: -5, z: 0 }, true);
    return c;
  };
  // 開始時にステージへ小ジュエルを置く
  sim.placeJewel = (kind, x, z) => { makeBall(kind, x, 1.2, z); };
  // 開始時に台の上へジュエルとメダルを並べる
  sim.fillBonus = (kinds, coins) => {
    const saved = [hooks.payout, hooks.bonusAdd, hooks.bonusFall];
    hooks.payout = hooks.bonusAdd = hooks.bonusFall = null;
    for (let i = 0; i < coins; i++) { makeCoin(rnd(B.back + 0.6, -5.4), B.y + 0.3 + (i % 6) * 0.2, B.z + rnd(-2, 2), { flat: true }); if (i % 6 === 5) for (let s = 0; s < 30; s++) step(); }
    for (const k of kinds) { sim.addBonusJewel(k); for (let s = 0; s < 70; s++) step(); }
    [hooks.payout, hooks.bonusAdd, hooks.bonusFall] = saved;
    sim.stats.payouts = 0;
    sim.impacts.length = 0;
  };

  // ---------- 円盤抽選機 ----------
  const D = C.disc;
  sim.discAngle = 0;
  // 大きなジュエルを回る網目の当たり判定にのせると弾け飛ぶことがあるので、円盤の上の動きは spin() で直接計算する
  // 台から落ちたビッグジュエルは消さずに、fly（円盤の後ろへ飛ぶ）→ wait（順番待ち）→ enter（円盤へ入る）→ spin（転がる）→ sit（穴に落ちる）→ rest（結果が出た）と進む
  sim.spins = [];
  const waitSpot = (i) => ({ x: D.x, y: D.y + 1 + i * 1.75, z: D.z - D.R - 1.1 });
  const FLY = 1.5, ENTER = 0.7;
  function carry(b, phase) {
    b.phase = phase; b.t = 0; b.from = b.body.translation(); b.exiting = false;
    b.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    b.col.setCollisionGroups(0); // 運ぶ間は何にも当たらない
    sim.spins.push(b);
  }
  // 落ちたジュエルなしで順番待ちに加える（保存した続きから始める時）
  sim.addSpin = (kind) => {
    const p = waitSpot(sim.spins.length), b = makeBall(kind, p.x, p.y, p.z);
    sim.balls.pop();
    carry(b, 'wait');
    return b;
  };
  // 待っているジュエルを円盤へ入れる。まだ飛んでいる途中なら、着いてから入る。結果は hooks.discResult(穴の番号)
  sim.launchDisc = (kind) => { (sim.spins.find((b) => b.kind === kind && !b.go) ?? sim.addSpin(kind)).go = true; };
  // 抽選が終わったジュエルを片づけ、あった場所を返す
  sim.endDisc = () => {
    const i = sim.spins.findIndex((b) => b.phase === 'rest');
    if (i < 0) return null;
    const [b] = sim.spins.splice(i, 1), p = b.body.translation();
    info.delete(b.col.handle);
    world.removeRigidBody(b.body);
    return p;
  };
  const bezier = (a, c, b, u) => { const v = 1 - u, f = (k) => v * v * a[k] + 2 * v * u * c[k] + u * u * b[k]; return { x: f('x'), y: f('y'), z: f('z') }; };
  const smoothstep = (u) => u * u * (3 - 2 * u);
  function updateDisc(dt) {
    sim.discAngle = (sim.discAngle + D.omega * dt) % (Math.PI * 2);
    let line = 0; // 順番待ちの列の何番目か
    for (const b of sim.spins) {
      b.t += dt;
      if (b.phase === 'fly' || b.phase === 'wait') {
        const to = waitSpot(line++);
        if (b.phase === 'fly') {
          // 払い出し口から手前へ浮き上がり、円盤の上をこえて後ろへ
          b.body.setNextKinematicTranslation(bezier(b.from, { x: (b.from.x + D.x) / 2 + 1, y: 10, z: 9 }, to, smoothstep(Math.min(1, b.t / FLY))));
          if (b.t >= FLY) b.phase = 'wait';
        } else {
          const p = b.body.translation(), k = Math.min(1, dt * 6);
          b.body.setNextKinematicTranslation({ x: p.x + (to.x - p.x) * k, y: p.y + (to.y - p.y) * k, z: p.z + (to.z - p.z) * k });
          if (b.go) { b.phase = 'enter'; b.t = 0; b.from = p; }
        }
      } else if (b.phase === 'enter') {
        const to = { x: D.x, y: D.y + b.r + 0.1, z: D.z - (D.R - b.r - 0.03) }, u = Math.min(1, b.t / ENTER);
        b.body.setNextKinematicTranslation(bezier(b.from, { x: D.x, y: Math.max(b.from.y, D.y + 1) + 2, z: (b.from.z + to.z) / 2 }, to, u));
        if (u === 1) {
          b.phase = 'spin'; b.t = 0;
          Object.assign(b, { x: 0, z: to.z - D.z, vx: rnd(8, 11), vz: 0, y: to.y - D.y, vy: 0 }); // 円盤の中心から見た位置と速度
        }
      } else if (b.phase === 'spin') spin(b, dt);
      else if (b.phase === 'sit' || b.phase === 'rest') sit(b, dt);
    }
  }
  // 円盤の上の1刻み。縁の坂を回り、勢いが落ちると円盤へ下りて、穴のふちに当たりながら落ちる
  const tilt = Math.atan2(D.rise, D.R - D.r);
  const knock = (b, v) => { const p = b.body.translation(); sim.impacts.push({ a: 'discball', b: 'disc', v, x: p.x, y: p.y, z: p.z, big: true }); };
  function spin(b, dt) {
    const g = -C.G * (5 / 7), dist = Math.hypot(b.x, b.z) || 1e-6, ux = b.x / dist, uz = b.z / dist; // 5/7: 転がる球の加速
    // y 軸まわりの回転 θ で、円盤上の角度 a は世界では a - θ に来る
    const st = (Math.PI * 2) / D.n, near = Math.round((Math.atan2(b.z, b.x) + sim.discAngle) / st);
    const a = near * st - sim.discAngle, hx = Math.cos(a) * D.ring - b.x, hz = Math.sin(a) * D.ring - b.z, l = Math.hypot(hx, hz) || 1e-6;
    const wx = D.omega * b.z, wz = -D.omega * b.x; // 足もとの円盤の速度
    const slope = dist - (D.r - b.r * Math.sin(tilt)), onSlope = slope > 0 && b.y > b.r - 0.15; // 縁の坂に乗り上げた分
    let ax = 0, az = 0;
    const push = (x, z, k) => { ax += x * k; az += z * k; };
    if (onSlope) push(ux, uz, -g * Math.sin(tilt) * Math.cos(tilt));
    else if (dist < D.ring - D.holeR) push(ux, uz, dist < 0.4 ? 20 : 2); // 中央は少し高い
    if (b.t > 3) push(hx / l, hz / l, Math.min(12, b.t - 3)); // いつまでも穴の間に残らないように
    push(b.vx - (onSlope ? 0 : wx), b.vz - (onSlope ? 0 : wz), onSlope ? -0.25 : -0.5);
    b.vx += ax * dt; b.vz += az * dt; b.vy += C.G * dt;
    b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
    if (onSlope) { b.y = b.r + slope * Math.tan(tilt); b.vy = 0; } else {
      // いちばん近い支え（穴の外では真下の円盤、穴の上ではふち）に当たったら、めりこみを戻してはね返す
      const d = Math.max(0, D.holeR - l), len = Math.hypot(d, b.y);
      if (len < b.r) {
        const nx = (hx / l) * (d / len), ny = b.y / len, nz = (hz / l) * (d / len), over = b.r - len;
        b.x += nx * over; b.y += ny * over; b.z += nz * over;
        const hit = -((b.vx - wx) * nx + b.vy * ny + (b.vz - wz) * nz);
        if (hit > 0) { b.vx += nx * hit * 1.35; b.vy += ny * hit * 1.35; b.vz += nz * hit * 1.35; }
        if (hit > 1.2) knock(b, hit);
      }
    }
    // 外の壁
    const d2 = Math.hypot(b.x, b.z), lim = D.R - b.r - 0.03;
    if (d2 > lim) {
      const nx = b.x / d2, nz = b.z / d2, out = b.vx * nx + b.vz * nz;
      b.x = nx * lim; b.z = nz * lim;
      if (out > 0) { b.vx -= nx * out * 1.3; b.vz -= nz * out * 1.3; }
      if (out > 1.5) knock(b, out);
    }
    place(b, b.y, { x: b.vz / b.r, y: 0, z: -b.vx / b.r }, dt);
    // 真ん中まで沈んだら、もう出られない
    if (b.y < 0.3) { b.phase = 'sit'; b.t = 0; b.hole = ((near % D.n) + D.n) % D.n; knock(b, 6); }
  }
  // 穴に半分沈んで、円盤と一緒に回る
  function sit(b, dt) {
    const a = (b.hole / D.n) * Math.PI * 2 - sim.discAngle, k = Math.min(1, dt * 14);
    // 円盤と一緒に動かしたうえで、穴の真ん中へ寄せる
    b.x += D.omega * b.z * dt; b.z -= D.omega * b.x * dt;
    b.x += (Math.cos(a) * D.ring - b.x) * k; b.z += (Math.sin(a) * D.ring - b.z) * k;
    b.y -= b.y * k;
    place(b, b.y, { x: 0, y: D.omega, z: 0 }, dt);
    if (b.phase === 'sit' && b.t > 0.35) { b.phase = 'rest'; hooks.discResult?.(b.hole); }
  }
  // w: 回る速さ
  function place(b, y, w, dt) {
    b.body.setNextKinematicTranslation({ x: D.x + b.x, y: D.y + y, z: D.z + b.z });
    const q = qmul({ x: (w.x * dt) / 2, y: (w.y * dt) / 2, z: (w.z * dt) / 2, w: 1 }, b.body.rotation()), n = Math.hypot(q.x, q.y, q.z, q.w);
    b.body.setNextKinematicRotation({ x: q.x / n, y: q.y / n, z: q.z / n, w: q.w / n });
  }

  // 盤面ではなくステージに初期コインを敷く
  // 初期コイン: ランダムな位置・向き・傾きで何回かに分けてばらまき、物理で落ち着かせる。
  // ところどころに小さな山ができるよう、一部は塊の中心の近くに寄せる。
  // 落ち着く間に前縁から落ちたコインは払い出しに数えない。
  sim.fillStage = (n, settleSec = 2.5) => {
    const saved = hooks.payout;
    hooks.payout = null;
    const heaps = Array.from({ length: 4 }, () => ({ x: rnd(-3.5, 3.5), z: rnd(1.8, 6.0) }));
    const batch = 16;
    for (let k = 0; k < n; k += batch) {
      for (let i = 0; i < batch && k + i < n; i++) {
        let x, z;
        if (Math.random() < 0.35) {
          const h = heaps[(Math.random() * heaps.length) | 0];
          x = h.x + rnd(-0.9, 0.9); z = h.z + rnd(-0.9, 0.9);
        } else {
          x = rnd(-4.5, 4.5); z = rnd(1.0, C.stageEdge - 0.4);
        }
        x = Math.max(-4.55, Math.min(4.55, x));
        z = Math.max(0.95, Math.min(C.stageEdge - 0.45, z));
        // ランダムな軸まわりに少し傾ける
        const ax = rnd(-1, 1), az = rnd(-1, 1), al = Math.hypot(ax, az) || 1, ang = rnd(0, 0.45);
        const yaw = rnd(0, Math.PI);
        const sa = Math.sin(ang / 2), sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2);
        const qa = { x: (ax / al) * sa, y: 0, z: (az / al) * sa, w: Math.cos(ang / 2) };
        // qa * qyaw
        const rot = { x: qa.x * cy + qa.z * sy, y: qa.w * sy, z: qa.z * cy - qa.x * sy, w: qa.w * cy };
        const c = makeCoin(x, 0.6 + i * 0.32, z, { rot });
        c.body.setAngvel({ x: rnd(-2, 2), y: rnd(-3, 3), z: rnd(-2, 2) }, true);
      }
      for (let s = 0; s < 36; s++) step();
    }
    for (let s = 0; s < settleSec / C.DT; s++) step();
    hooks.payout = saved;
    sim.stats.payouts = 0;
    sim.impacts.length = 0;
  };

  // ---------- 盤面の保存と復元 ----------
  // メダルとジュエルの位置と向きを 1/1000 の整数で並べる。床下のタワーは含めない（出ている途中なら、engine.js が出し直す）
  const pose = (b) => { const p = sim.cascade.home(b.translation()), q = b.rotation(); return [p.x, p.y, p.z, q.x, q.y, q.z, q.w].map((v) => Math.round(v * 1000)); };
  sim.snapshot = () => ({
    t: +(sim.t % 1e5).toFixed(3),
    ramp: [C.rampH, C.bonus.rampH],
    coins: sim.coins.flatMap((c) => [...pose(c.body), c.locked ? 1 : 0]),
    balls: sim.balls.map((b) => [b.kind, ...pose(b.body), b.upper ? 1 : b.exiting ? 2 : 0]),
  });
  // 復元できない内容なら、何もせず false を返す
  sim.restore = (s) => {
    const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isInteger(v) && Math.abs(v) < 2e4);
    if (!Number.isFinite(s?.t) || !Array.isArray(s.coins) || s.coins.length % 8 || !nums(s.coins, s.coins.length)) return false;
    if (!Array.isArray(s.balls) || !s.balls.every((b) => Array.isArray(b) && Object.hasOwn(JEWELS, b[0]) && nums(b.slice(1), 8))) return false;
    // 坂の高さが今と違う頃の盤面は、坂の上の物が埋まらないよう差の分だけ持ち上げる（ramp がないのは、下の台が 0.14、左の台が平らだった頃）
    const was = Array.isArray(s.ramp) && s.ramp.length === 2 && s.ramp.every((h) => h >= 0 && h < 2) ? s.ramp : [0.14, 0];
    const lift = (p) => { p.y += Math.max(0, rampLift(p.x, p.y, p.z, C.rampH - was[0], C.bonus.rampH - was[1])); return p; };
    const read = (a) => {
      const [x, y, z, qx, qy, qz, qw] = a.map((v) => v / 1000), l = Math.hypot(qx, qy, qz, qw);
      // 昇降口の中にあった物は、床の上へ出す
      return lift({ x, y: y < -0.05 && z < C.stageEdge ? 1.5 : y, z, rot: l > 0.5 ? { x: qx / l, y: qy / l, z: qz / l, w: qw / l } : { x: 0, y: 0, z: 0, w: 1 } });
    };
    // 押し台とバーを、保存した時の位置に置いてから並べる（最初の1歩で盤面をはじき飛ばさないように）
    sim.t = s.t;
    moveMachine(true);
    for (let i = 0; i < s.coins.length; i += 8) {
      const p = read(s.coins.slice(i, i + 7));
      makeCoin(p.x, p.y, p.z, { rot: p.rot, locked: s.coins[i + 7] === 1 });
    }
    for (const [kind, ...v] of s.balls) {
      const p = read(v.slice(0, 7)), b = makeBall(kind, p.x, p.y, p.z);
      b.body.setRotation(p.rot, true);
      if (v[7] === 1) toUpper(b);
      if (v[7] === 2) { b.exiting = true; b.col.setCollisionGroups(EXIT_GROUPS); }
    }
    // 並べた物は、1歩進めるまで isFree に見えない。そのままだと、待っていたごほうびのメダルが重なって出て、盤面が吹き飛ぶ
    world.step();
    return true;
  };

  // ---------- タワー ----------
  // 普段からテーブル下のエレベーター台にタワーを積んで待機させておき（ハッチは閉じて床と面一）、
  // 出す時はハッチを開けてせり上げる。上がりきったら、台の上面と同じ高さにハッチを瞬時に差し込んで床にし、
  // 空になった台だけを下ろして次のタワーを床下で積み直す。コインは1枚も消さない。
  const fullTower = towerLayout();
  let readyY = -0.28 - fullTower.H;     // 待機中の台の高さ（タワーの頂上がハッチのすぐ下）
  sim.rigidTowers = [];             // 剛体モードで立っているタワー
  const rot0 = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  function makeRigidTower(T, layout = fullTower) {
    const TL = T.layout = layout;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(C.towerX, sim.elevY + TL.H / 2 + 0.002, C.towerZ)
        .setLinearDamping(0.05).setAngularDamping(0.4).setCanSleep(true));
    const vol = Math.PI * C.towerR * C.towerR * TL.H;
    const mass = TL.coins.length * Math.PI * C.coinR * C.coinR * C.coinHH * 2;
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(TL.H / 2, C.towerR).setDensity(mass / vol).setFriction(0.5).setRestitution(0.05)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
    info.set(col.handle, 'tower');
    T.body = body; T.col = col;
  }
  // 剛体を、同じ位置・速度の1枚ずつのコインにばらす
  function dissolve(RT) {
    const t = RT.body.translation(), q = RT.body.rotation(), v = RT.body.linvel(), w = RT.body.angvel();
    info.delete(RT.col.handle);
    world.removeRigidBody(RT.body);
    for (const c of RT.layout.coins) {
      const r = qrot(q, c);
      const coin = makeCoin(t.x + r.x, t.y + r.y, t.z + r.z, { rot: qmul(q, rot0(c.yaw)) });
      coin.body.setLinvel({ x: v.x + w.y * r.z - w.z * r.y, y: v.y + w.z * r.x - w.x * r.z, z: v.z + w.x * r.y - w.y * r.x }, true);
      coin.body.setAngvel(w, true);
      coin.tower = true;
    }
    return t;
  }
  function breakTower(RT) {
    sim.rigidTowers.splice(sim.rigidTowers.indexOf(RT), 1);
    const t = dissolve(RT);
    hooks.tower?.('break', { x: t.x, y: t.y, z: t.z, n: RT.layout.coins.length });
  }
  // 待機中のタワーを床下に作る。せり上がりきるまでは1つの剛体として動かし、
  // 上がりきったら（towerRigid でなければ）1枚ずつのコインにばらす。
  sim.elevY = readyY;
  sim.hatchOpen = 0;
  elevator.setTranslation({ x: C.towerX, y: readyY - 0.1, z: C.towerZ }, true);
  let hatchSnap = true;
  sim.tower = { phase: 'stack', t: 0, layer: 0, body: null, rigid: C.towerRigid };
  makeRigidTower(sim.tower);
  sim.tower.layer = C.towerLayers;
  sim.tower.phase = 'ready';

  sim.towerReady = () => sim.tower.phase === 'ready';
  // n 枚のタワーを出す。待機中のタワーは、まだ見えないうちにその枚数で作り直す
  sim.startTower = (n = towerMax()) => {
    const T = sim.tower;
    if (T.phase !== 'ready') return false;
    info.delete(T.col.handle);
    world.removeRigidBody(T.body);
    const layout = towerLayout(n);
    readyY = sim.elevY = -0.28 - layout.H;
    elevator.setTranslation({ x: C.towerX, y: readyY - 0.1, z: C.towerZ }, true);
    makeRigidTower(T, layout);
    T.layer = layout.layers;
    T.phase = 'open'; T.t = 0;
    hooks.tower?.('open', T);
    return true;
  };
  const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  function updateTower(dt) {
    const T = sim.tower;
    T.t += dt;
    if (T.phase === 'open') {
      sim.hatchOpen = ease(Math.min(1, T.t / 0.9));
      if (T.t > 1.0) { T.phase = 'rise'; T.t = 0; hooks.tower?.('rise', T); }
    } else if (T.phase === 'rise') {
      // ゆっくりせり上げる
      const D = 1.5 + (3 * T.layout.H) / fullTower.H;
      sim.elevY = readyY * (1 - ease(Math.min(1, T.t / D)));
      if (T.t > D + 0.3) {
        sim.elevY = 0;
        hooks.tower?.('placed', T);
        const RT = { body: T.body, col: T.col, layout: T.layout };
        if (T.rigid) sim.rigidTowers.push(RT);
        else dissolve(RT);
        T.body = null;
        // 台の上面と同じ高さにハッチを差し込んで床にする（上のコインはそのままハッチに乗る）
        sim.hatchOpen = 0; hatchSnap = true;
        T.phase = 'lower'; T.t = 0; T.layer = 0;
        hooks.tower?.('end');
      }
    } else if (T.phase === 'lower') {
      sim.elevY = readyY * ease(Math.min(1, T.t / 1.5));
      if (T.t > 1.6) { T.phase = 'stack'; T.t = 0; readyY = sim.elevY = -0.28 - fullTower.H; makeRigidTower(T); }
    } else if (T.phase === 'stack') {
      // 床下で次のタワーを積む（見えないので音は出さない）
      const want = Math.min(C.towerLayers, Math.floor(T.t / 0.06) + 1);
      T.layer = want;
      if (T.layer >= C.towerLayers && T.t > C.towerLayers * 0.06 + 0.5) { T.phase = 'ready'; T.t = 0; }
    }
    for (const RT of sim.rigidTowers.slice()) {
      const q = RT.body.rotation(), p = RT.body.translation();
      const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
      if (upY < C.towerBreakTilt || p.y < RT.layout.H / 2 - 0.5) breakTower(RT);
    }
    elevator.setNextKinematicTranslation({ x: C.towerX, y: sim.elevY - 0.1, z: C.towerZ });
    for (const { b, sx } of hatches) {
      const pos = { x: C.towerX + sx * (h / 2 + sim.hatchOpen * h * 1.05), y: -0.1, z: C.towerZ };
      if (hatchSnap) b.setTranslation(pos, true);
      b.setNextKinematicTranslation(pos);
    }
    hatchSnap = false;
  }
  sim.towerBusy = () => sim.tower.phase === 'open' || sim.tower.phase === 'rise';

  const cascade = createCascade(RAPIER, sim, { info, bonusParts, hooks });

  // 描画用: 直前の刻みとの間を補った値（端末の画面更新と物理の刻みがずれてもカクつかない）
  const SMOOTH = ['chuckX', 'pusherZ', 'barAngle', 'discAngle', 'bonusX', 'elevY', 'plug', 'lift', 'tilt', 'part'], prev = {};
  sim.smooth = (k) => {
    let d = sim[k] - (prev[k] ?? sim[k]);
    if (k === 'discAngle' && d < -1) d += Math.PI * 2; // 一周して 0 に戻った時
    return sim[k] - d * (1 - Math.min(1, sim.acc / C.DT));
  };

  // プッシャーとバーを sim.t の位置へ動かす。jump: 途中の物を押さずに、その場所へ置く
  function moveMachine(jump = false) {
    const turn = (sim.t / C.pusherT) * Math.PI * 2, pz = C.pusherC + C.pusherA * Math.sin(turn);
    sim.pusherSpeed = cascade.held ? 0 : Math.abs(Math.cos(turn));
    sim.pusherZ = pz;
    const pp = { x: 0, y: C.pusherTop / 2, z: pz - 3.0 };
    if (jump) pusher.setTranslation(pp, true);
    pusher.setNextKinematicTranslation(pp);
    const K = C.chucker;
    const lim = C.halfW - sim.chuckHalf; // 広がった時に壁へめりこまない
    sim.chuckX = Math.max(-lim, Math.min(lim, K.swing * Math.sin((sim.t / K.T) * Math.PI * 2)));
    // バー
    const th = C.barSwing * Math.sin((sim.t / C.barPeriod) * Math.PI * 2);
    sim.barAngle = th;
    const cs = Math.cos(th), sn = Math.sin(th);
    const q = { x: 0, y: 0, z: Math.sin(th / 2), w: Math.cos(th / 2) };
    for (const b of bars) {
      const lx = b.s * C.barOff, ly = -C.barLen / 2;
      const bp = { x: lx * cs - ly * sn, y: C.pivotY + lx * sn + ly * cs, z: C.laneC };
      if (jump) { b.body.setTranslation(bp, true); b.body.setRotation(q, true); }
      b.body.setNextKinematicTranslation(bp);
      b.body.setNextKinematicRotation(q);
    }
  }

  // ---------- 1ステップ ----------
  function step() {
    const dt = C.DT;
    for (const k of SMOOTH) prev[k] = sim[k];
    sim.t += dt;
    sim.dispenseCooldown = Math.max(0, sim.dispenseCooldown - dt);
    cascade.update(dt);
    moveMachine();
    updateGrip();
    sim.chuckHalf += (C.chucker.half * (sim.chuckWide ? C.chucker.wide : 1) - sim.chuckHalf) * Math.min(1, dt * 5);
    updateTower(dt);
    updateBonus(dt);
    updateDisc(dt);
    updatePlugs(dt);

    updateGush(dt);
    // ボーナスコイン投入
    if (sim.bonusQueue.length && !cascade.active) {
      sim.bonusTimer -= dt;
      if (sim.bonusTimer <= 0) {
        if (spawnBonusCoin()) sim.bonusTimer = sim.bonusQueue.shift();
        else sim.bonusTimer = 0.03;
      }
    }

    world.step(eq);

    // 衝突音
    let n = 0;
    eq.drainCollisionEvents((h1, h2, started) => {
      if (!started || n > 10) return;
      const k1 = info.get(h1), k2 = info.get(h2);
      if (!k1 || !k2) return;
      const c1 = world.getCollider(h1), c2 = world.getCollider(h2);
      const b1 = c1.parent(), b2 = c2.parent();
      const v1 = b1.isFixed() ? null : b1.linvel(), v2 = b2.isFixed() ? null : b2.linvel();
      let sp;
      if (v1 && v2) sp = Math.hypot(v1.x - v2.x, v1.y - v2.y, v1.z - v2.z);
      else { const v = v1 || v2; sp = v ? Math.hypot(v.x, v.y, v.z) : 0; }
      if (k1 === 'pusher' || k2 === 'pusher') sp = Math.max(sp, 0.9 * sim.pusherSpeed);
      if (sp < 1.2) return;
      const p = (v1 ? b1 : b2).translation();
      n++;
      sim.impacts.push({ a: k1, b: k2, v: sp, x: p.x, y: p.y, z: p.z, big: (b1.mass() > 3 || b2.mass() > 3) });
    });

    // コイン後処理
    for (let i = sim.coins.length - 1; i >= 0; i--) {
      const c = sim.coins[i];
      c.age += dt;
      const p = c.body.translation();
      // チャッカーの輪を、上から下へ通りぬけた（数えるのは1枚につき1度だけ）
      const top = C.chucker.y;
      if (c.locked && !c.chucked && c.lastY >= top && p.y < top && Math.abs(p.x - sim.chuckX) < sim.chuckHalf) { c.chucked = true; hooks.chucker?.(p); }
      c.lastY = p.y;
      if (c.locked && (p.y < 1.35 || c.age > 15)) unlock(c);
      // 盤面で引っかかった時のゆすり
      if (c.locked) {
        const v = c.body.linvel();
        if (Math.hypot(v.x, v.y) < 0.15) c.slow += dt; else c.slow = 0;
        if (c.slow > 0.9) {
          c.slow = 0;
          c.body.applyImpulse({ x: (p.x > 0 ? -1 : 1) * rnd(0.08, 0.16), y: 0.06, z: 0 }, true);
        }
      }
      if (p.y < -1.3 && p.z > C.stageEdge - (cascade.active ? 0.3 : 0)) { // 滝は、せり上がった台の前の壁ぞいにも落ちる
        sim.stats.payouts++;
        if (cascade.active) cascade.fell++;
        hooks.payout?.(c, p);
        removeCoin(c);
      } else if (p.z < C.stageEdge - (cascade.active ? 0.3 : 0) && Math.abs(p.x) > W - C.hole.bite - 0.6 && Math.abs(p.x) < W + 1.5 && (p.y < -0.6 || (Math.abs(p.x) > W + 0.4 && p.y < C.hole.h))) {
        sim.stats.lost++;
        hooks.lost?.(p);
        removeCoin(c);
      } else if (p.y < -6 || Math.abs(p.x) > 12 || p.z < -6 || p.z > 14) {
        removeCoin(c);
      }
    }
    // ボール後処理
    for (let i = sim.balls.length - 1; i >= 0; i--) {
      const b = sim.balls[i];
      b.age += dt;
      const p = b.body.translation();
      if (b.exiting) updateExit(b, p);
      if (b.upper && p.y < C.bonus.y) leaveBonus(b);
      else if (b.upper && !sim.pushing) holdOnBonus(b, p);
      // 当たりになるのは、台の前縁からペイアウトへ落ちた時だけ。それ以外の所へこぼれた物は黙って片づける
      if (p.y < -1.3 && p.z > C.stageEdge - 0.5 && Math.abs(p.x) < W + 0.8) {
        hooks.ballOut?.(b, p);
        // 右の円盤で抽選するジュエルは、そのまま円盤へ運ぶ
        if (lotteryFor(b.kind)?.holes) { sim.balls.splice(i, 1); carry(b, 'fly'); } else removeBall(b);
      } else if (p.y < -6) removeBall(b);
    }
  }

  sim.advance = (dtReal) => {
    sim.acc = Math.min(sim.acc + dtReal, 0.05);
    let k = 0;
    while (sim.acc >= C.DT && k < 6) { step(); sim.acc -= C.DT; k++; }
  };
  sim.step = step;
  sim.removeCoin = removeCoin;
  sim.makeCoin = makeCoin;
  return sim;
}
