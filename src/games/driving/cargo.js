// 荷役: パレットと資材、フォークリフトのツメ、クレーン。
// 荷物はふつうの剛体。ツメには摩擦だけで乗っている（急停車すれば滑り、傾きすぎれば落ちる）。
// 吊り荷はワイヤーで車体につながり、重さで車体が傾く。走る車の荷台では、荷締めベルトの代わりに固定する
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { V3, Q, M4, flat, box, cyl, bake, yawQ } from './kit.js';
import { FORK, CRANE } from './vehicles.js';

// 当たり判定の組: 1=地面や建物 2=荷物 4=ツメ 8=車体。ツメは荷物とだけ当たる
const grp = (member, filter) => (member << 16) | filter;
export const G_FIXED = grp(1, 0xffff), G_CARGO = grp(2, 0xffff), G_FORK = grp(4, 2), G_BODY = grp(8, 0xffff);
const P = { h: 0.15, deck: 0.13, half: 0.55 }; // パレット 1.1m 角
const KINDS = {
  box: { name: '段ボール', mass: 350, half: [0.55, 0.55], h: 1.2 },
  sack: { name: '米袋', mass: 600, half: [0.55, 0.55], h: 0.95 },
  drum: { name: 'ドラム缶', mass: 700, half: [0.55, 0.55], h: 1.05 },
  steel: { name: '鋼材', mass: 1100, half: [0.4, 2.0], h: 0.62, long: true },
  pipe: { name: '土管', mass: 800, half: [0.55, 1.2], h: 0.98, long: true },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createCargo({ scene, world, say, beep }) {
  const items = [], C = RAPIER.ColliderDesc, SLING = 0.8;

  function look(kind) {
    const g = new THREE.Group();
    if (!KINDS[kind].long) {
      const WOOD = 0xc79a5e;
      for (const x of [-0.48, 0, 0.48]) for (const z of [-0.48, 0, 0.48]) box(0.12, P.deck, 0.12, 0xa87c45, x, P.deck / 2, z, g);
      for (let i = 0; i < 6; i++) box(0.15, 0.025, 1.1, WOOD, -0.475 + i * 0.19, P.h - 0.012, 0, g);
    }
    if (kind === 'box') for (let y = 0; y < 3; y++) for (const x of [-0.27, 0.27]) for (const z of [-0.27, 0.27]) { box(0.52, 0.335, 0.52, (x * z > 0) === !(y % 2) ? 0xc99a63 : 0xb98a54, x, P.h + 0.175 + y * 0.345, z, g); box(0.07, 0.34, 0.525, 0xe3cda2, x, P.h + 0.176 + y * 0.345, z, g); }
    if (kind === 'sack') for (let y = 0; y < 5; y++) for (let i = 0; i < 3; i++) { const a = -0.34 + i * 0.34; const s = y % 2 ? box(0.32, 0.15, 1.0, 0xf1ead8, a, 0, 0, g) : box(1.0, 0.15, 0.32, 0xe4dac0, 0, 0, a, g); s.position.y = P.h + 0.08 + y * 0.158; }
    if (kind === 'drum') for (const x of [-0.27, 0.27]) for (const z of [-0.27, 0.27]) { cyl(0.255, 0.88, 0x2f6fb5, 'y', x, P.h + 0.45, z, g, 12); for (const y of [0.18, 0.45, 0.72]) cyl(0.268, 0.03, 0x255a94, 'y', x, P.h + y, z, g, 12); }
    if (kind === 'steel') { // H形鋼の束
      for (const z of [-1.3, 1.3]) box(0.8, 0.1, 0.1, 0xa87c45, 0, 0.05, z, g);
      for (let y = 0; y < 2; y++) for (const x of [-0.2, 0.2]) { for (const s of [0, 0.22]) box(0.34, 0.03, 4, 0x8d5a4a, x, 0.12 + y * 0.26 + s, 0, g); box(0.03, 0.2, 4, 0x7d4d3f, x, 0.23 + y * 0.26, 0, g); }
      for (const z of [-1, 1]) box(0.76, 0.54, 0.04, 0xf2b632, 0, 0.35, z, g);
    }
    if (kind === 'pipe') { // 土管3本の俵積み
      for (const z of [-0.7, 0.7]) box(1.1, 0.08, 0.1, 0xa87c45, 0, 0.04, z, g);
      for (const [x, y] of [[-0.27, 0.34], [0.27, 0.34], [0, 0.72]]) { cyl(0.26, 2.4, 0xb9b4aa, 'z', x, y, 0, g, 14); cyl(0.19, 2.42, 0x4a4844, 'z', x, y, 0, g, 12); }
      for (const z of [-0.6, 0.6]) for (const s of [1, -1]) { const b = box(0.62, 0.03, 0.05, 0xf2b632, s * 0.3, 0.74, z, g); b.rotation.z = -s * 0.95; }
    }
    bake(g); g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    return g;
  }

  function add(kind, [x, y, z], th, goal = null) {
    const K = KINDS[kind], body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + 0.005, z).setRotation(yawQ(th)).setLinearDamping(0.1).setAngularDamping(0.6));
    const mk = (hx, hy, hz, px, py, pz, m) => world.createCollider(C.cuboid(hx, hy, hz).setTranslation(px, py, pz).setMass(m).setFriction(0.9).setCollisionGroups(G_CARGO), body);
    if (K.long) mk(K.half[0], K.h / 2, K.half[1], 0, K.h / 2, 0, K.mass);
    else { // 四方から差せるパレット（桁の当たり判定は見た目より細くして、差しやすくする）
      for (const a of [-0.49, 0, 0.49]) for (const b of [-0.49, 0, 0.49]) mk(0.04, P.deck / 2, 0.04, a, P.deck / 2, b, 4);
      mk(0.55, 0.01, 0.55, 0, P.h - 0.01, 0, 10); mk(0.53, (K.h - P.h) / 2, 0.53, 0, (K.h + P.h) / 2, 0, K.mass - 46);
    }
    const mesh = look(kind); scene.add(mesh);
    const it = { kind, ...K, body, mesh, goal, joint: null, host: null, rope: null }; items.push(it); return it;
  }
  function clear() { for (const it of items) { world.removeRigidBody(it.body); scene.remove(it.mesh); it.mesh.traverse((o) => o.isMesh && o.geometry.dispose()); } items.length = 0; hooked = null; held = null; }

  // ---- 位置あわせの計算 ----
  const pose = (body) => { const t = body.translation(), r = body.rotation(); return new M4().compose(new V3(t.x, t.y, t.z), new Q(r.x, r.y, r.z, r.w), new V3(1, 1, 1)); };
  const parts = (m) => { const p = new V3(), q = new Q(), s = new V3(); m.decompose(p, q, s); return [p, q]; };
  const weld = (it, host, rel) => { // rel: host から見た荷物の姿勢
    if (it.joint) world.removeImpulseJoint(it.joint, true);
    const [p, q] = parts(rel);
    it.joint = world.createImpulseJoint(RAPIER.JointData.fixed(p, q, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }), host, it.body, true);
    it.joint.setContactsEnabled(false); it.host = host;
  };
  const free = (it) => { if (it.joint) world.removeImpulseJoint(it.joint, true); it.joint = null; it.host = null; };
  const DOWN = { x: 0, y: -1, z: 0 };
  // 点から真下（真上）に、except 以外の物までの距離
  const gap = (p, dir, except, max = 0.5) => {
    const h = world.castRay(new RAPIER.Ray({ x: p.x, y: p.y - dir.y * 0.05, z: p.z }, dir), max + 0.05, true, undefined, undefined, undefined, undefined, (c) => !except.includes(c.parent()?.handle));
    return h ? h.timeOfImpact - 0.05 : max;
  };
  const corners = (it, m, y) => { const [a, b] = it.half, o = []; for (const x of [-a + 0.07, a - 0.07]) for (const z of [-b + 0.07, b - 0.07]) o.push(new V3(x, y, z).applyMatrix4(m)); return o; };
  const bottomGaps = (it, except) => corners(it, pose(it.body), 0).map((p) => gap(p, DOWN, except));

  // ---- フォークリフト ----
  // ツメとマストの動く部分は別の剛体。毎ステップ、車体とのつなぎ目をレバーの位置に合わせて動かす
  let held = null; // { u, it, z, off } ツメに乗って浮いている荷物。z はすくったときの前後位置、off は離れてからの時間
  const carriage = (f) => new M4().makeTranslation(...FORK.pivot).multiply(new M4().makeRotationX(f.tilt)).multiply(new M4().makeTranslation(f.shift, f.lift - FORK.pivot[1], FORK.z0));
  const tineBox = (z) => [FORK.gap, FORK.t / 2, 0.035 + z];
  function initFork(u) {
    const f = u.fork = { lift: 0.15, tilt: 0, shift: 0, v: [0, 0, 0], joint: null };
    f.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setAdditionalSolverIterations(4));
    const [gx, gy, gz] = tineBox(FORK.len / 2);
    const col = (d, m) => world.createCollider(d.setMass(m).setFriction(FORK.mu).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(G_FORK), f.body);
    f.cols = [-1, 1].map((k) => col(C.cuboid(0.05, FORK.t / 2, FORK.len / 2).setTranslation(k * gx, gy, gz), 60));
    col(C.cuboid(0.45, 0.5, 0.04).setTranslation(0, 0.55, -0.02), 180);
    placeFork(u, true);
  }
  function placeFork(u, snap) {
    const f = u.fork, m = carriage(f), [p, q] = parts(m);
    const [wp, wq] = parts(pose(u.body).multiply(m)), t = f.body.translation();
    if (snap || wp.distanceTo(t) > 0.6) { f.body.setTranslation(wp, true); f.body.setRotation(wq, true); f.body.setLinvel(u.body.linvel(), true); f.body.setAngvel(u.body.angvel(), true); }
    if (f.joint) world.removeImpulseJoint(f.joint, true);
    f.joint = world.createImpulseJoint(RAPIER.JointData.fixed(p, q, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }), u.body, f.body, true);
    f.joint.setContactsEnabled(false);
  }
  function removeFork(u) { if (held?.u === u) held = null; world.removeRigidBody(u.fork.body); }
  // ツメの上に乗って、ほかの何にも支えられていない荷物
  function carried(u) {
    const f = u.fork, W = pose(f.body).invert();
    for (const it of items) {
      if (it.rope || it.joint) continue;
      const t = it.body.translation(), c = new V3(t.x, t.y, t.z).applyMatrix4(W);
      if (Math.abs(c.x) > 1.2 || c.z < -0.3 || c.z > 2.6 || Math.abs(c.y) > 0.9) continue;
      let on = false;
      for (const a of f.cols) for (let i = 0; i < it.body.numColliders(); i++) world.contactPair(a, it.body.collider(i), (m) => { if (m.numContacts()) on = true; });
      if (on && Math.min(...bottomGaps(it, [it.body.handle, u.body.handle, f.body.handle])) > 0.012) return { it, z: c.z };
    }
    return null;
  }
  // 静止摩擦: 計算の誤差でじわじわ滑らないよう、加減速していないときのごく遅いずれを止める
  function grip(u, it, dt) {
    const f = u.fork, v = f.body.linvel(), w = f.body.angvel(), l = it.body.linvel(), a = it.body.angvel(), k = Math.min(1, dt * 12);
    f.acc = (f.acc || 0) * (1 - k) + k * (f.pv ? Math.hypot(v.x - f.pv.x, v.z - f.pv.z) / dt : 0); f.pv = v;
    if (f.acc > 1.2) { f.stick = null; return; }
    const p = it.body.worldCom(), o = f.body.worldCom(); let dx = v.x + w.y * (p.z - o.z) - l.x, dz = v.z - w.y * (p.x - o.x) - l.z;
    const W = pose(f.body), t = it.body.translation();
    if (Math.hypot(dx, dz) > 0.04) { f.stick = null; return; }
    if (f.stick?.it !== it) f.stick = { it, at: new V3(t.x, t.y, t.z).applyMatrix4(W.invert()) };
    else { const g = f.stick.at.clone().applyMatrix4(W); dx += clamp((g.x - t.x) * 6, -0.03, 0.03); dz += clamp((g.z - t.z) * 6, -0.03, 0.03); }
    { it.body.setLinvel({ x: l.x + dx, y: l.y, z: l.z + dz }, true); it.body.setAngvel({ x: a.x, y: w.y, z: a.z }, true); }
  }
  function watchLoad(u, dt) {
    const now = carried(u); if (now) grip(u, now.it, dt); else u.fork.pv = u.fork.stick = null;
    const up = (it) => new V3(0, 1, 0).applyQuaternion(new Q().copy(it.body.rotation())).y;
    if (now && held?.it === now.it) {
      held.off = 0;
      if (now.z - held.z > 0.06) { held.z = now.z; beep(300); say('荷物が前に滑っています！ 後傾にして、ゆっくり走ってください', 2200); }
    } else if (now) { held = { u, off: 0, ...now }; beep(760); say(`${now.it.name} ${now.it.mass}kg をすくいました。ティルトを手前に引いて後傾に`, 2600); }
    else if (held?.u === u && (held.off += dt) > 0.25) {
      const it = held.it, l = it.body.linvel(), bad = up(it) < 0.95 || Math.hypot(l.x, l.y, l.z) > 0.6; held = null;
      if (bad) { beep(180); say('荷物が落ちました！ 急ブレーキ・急旋回・前傾に注意', 3500); } else { beep(520); say(`${it.name}を置きました。ツメを少し下げてから、まっすぐ後退`, 2600); }
    }
  }
  // ツメの近くのパレットとのずれ（案内と、すくう判定に使う）
  function sight(u) {
    const f = u.fork, W = pose(f.body); let best = null;
    for (const it of items) {
      if (it.long || it.rope) continue;
      const t = it.body.translation(), c = new V3(t.x, t.y, t.z).applyMatrix4(W.clone().invert());
      if (Math.abs(c.x) > 1.2 || c.z < 0 || c.z > 3 || Math.abs(c.y) > 0.7) continue;
      if (!best || c.length() < best.c.length()) best = { it, c, W };
    }
    if (!best) return null;
    const inv = pose(best.it.body).invert().multiply(best.W), heel = new V3(0, FORK.t, 0.1).applyMatrix4(inv), tip = new V3(0, FORK.t, 0.035 + FORK.len).applyMatrix4(inv), d = tip.clone().sub(heel);
    const alongZ = Math.abs(d.z) > Math.abs(d.x), side = alongZ ? (heel.x + tip.x) / 2 : (heel.z + tip.z) / 2, yaw = Math.min(Math.abs(d.x), Math.abs(d.z)) / FORK.len;
    const depth = alongZ ? tip.z * Math.sign(d.z) : tip.x * Math.sign(d.x); // 先端が中心からどれだけ奥か
    return { it: best.it, dx: -best.c.x, dy: (heel.y + tip.y) / 2 - FORK.t / 2 - P.deck / 2, side, yaw, depth, top: Math.max(heel.y, tip.y), low: Math.min(heel.y, tip.y) };
  }
  function stepFork(u, lv, dt) { // lv: [リフト, ティルト, サイドシフト] 手前に引く = +1
    const f = u.fork, away = parts(pose(u.body).multiply(carriage(f)))[0].distanceTo(f.body.translation()); if (away > 0.6) placeFork(u, true); // 車だけ動かされたとき
    watchLoad(u, dt);
    const mine = held?.u === u ? held.it : null, rate = [mine ? 0.42 : 0.55, 0.1, 0.12];
    f.v = f.v.map((v, i) => { const k = dt * rate[i] * (lv[i] ? 4 : 14); return v + clamp((lv[i] || 0) * rate[i] - v, -k, k); }); // 離すとすぐ止まる
    const before = [f.lift, f.tilt, f.shift], ex = [u.body.handle, f.body.handle];
    let dy = f.v[0] * dt; const s = dy && sight(u), inside = s && s.top > 0 && s.top < P.h + 0.03 && s.depth > -0.5;
    if (dy < 0 && !mine) { // ツメの下に棚板などがあれば、そこで止まる
      const W = pose(f.body); if (inside) ex.push(s.it.body.handle);
      for (const k of [-1, 1]) for (const z of [0.15, 0.6, 1.08]) if (gap(new V3(k * FORK.gap, 0, z).applyMatrix4(W), DOWN, ex) < 0.02) { dy = 0; f.v[0] = 0; }
    } else if (dy > 0) {
      if (mine && corners(mine, pose(mine.body), mine.h).some((p) => gap(p, { x: 0, y: 1, z: 0 }, [...ex, mine.body.handle]) < 0.05)) { dy = 0; f.v[0] = 0; say('上がつかえています', 1500); }
      else if (!mine && inside && s.top > P.deck - 0.022 && s.depth <= 0.12) { dy = 0; f.v[0] = 0; say('ツメをもっと奥まで差してください', 1500); }
    }
    f.lift = clamp(f.lift + dy, FORK.min, FORK.max);
    f.tilt = clamp(f.tilt - f.v[1] * dt, -FORK.tiltB, FORK.tiltF); // 手前に引くと後傾
    if (!lv[1] && Math.abs(f.tilt) < 0.012) f.tilt = 0;
    f.shift = clamp(f.shift + f.v[2] * dt, -FORK.shift, FORK.shift);
    if (f.lift !== before[0] || f.tilt !== before[1] || f.shift !== before[2]) placeFork(u);
  }
  function drawFork(u, lv) {
    const f = u.fork, m = u.model;
    m.mast.rotation.x = f.tilt; m.inner.position.y = Math.max(0, (f.lift - 0.1) / 2); m.fork.position.set(f.shift, f.lift - FORK.pivot[1], FORK.z0);
    m.levers.forEach((g, i) => (g.rotation.x += (-(lv[i] || 0) * 0.35 - g.rotation.x) * 0.3));
  }

  // ---- クレーン ----
  let hooked = null; // 吊っている荷物
  const ropeMat = new THREE.MeshBasicMaterial({ color: 0x22242a });
  function initCrane(u) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 5).translate(0, -0.5, 0), ropeMat), hook = new THREE.Group(), slings = [];
    cyl(0.13, 0.12, 0xf2b632, 'x', 0, 0.1, 0, hook, 10); box(0.05, 0.2, 0.05, 0x24262c, 0, -0.05, 0, hook); const ho = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 5, 9, 4.4), flat(0x24262c)); ho.position.y = -0.2; ho.rotation.z = -2; hook.add(ho);
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 4).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xe8622c })); s.visible = false; scene.add(s); slings.push(s); }
    const shade = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 20), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.8, depthTest: false })); shade.rotation.x = -Math.PI / 2; shade.renderOrder = 5;
    scene.add(rope, hook, shade);
    u.crane = { on: false, out: 0, slew: 0, luff: 0.02, len: CRANE.min, rope: CRANE.ropeMin, v: [0, 0, 0, 0], safe: true, lean: 0, legs: [1, -1].map((s) => ({ s, at: null, press: 0 })), ropeMesh: rope, hook, shade, slings, hp: new V3(), hv: new V3(), stow: false };
    u.crane.hp.copy(tipAt(u)).y -= CRANE.ropeMin;
  }
  const boomAt = (len, luff, slew) => { const r = Math.cos(luff) * len; return new V3(Math.sin(slew) * r, CRANE.y + Math.sin(luff) * len, CRANE.z + Math.cos(slew) * r); }; // 車体から見た位置
  const tipAt = (u) => { const c = u.crane; return boomAt(c.len, c.luff, c.slew).applyMatrix4(pose(u.body)); };
  // アウトリガー: 張り出した足で車体を支えるばね。押す力しか出ないので、荷が重すぎると反対側が浮く
  const push = (u, p, f, dt) => u.body.applyImpulseAtPoint({ x: f.x * dt, y: f.y * dt, z: f.z * dt }, p, true);
  function stepLegs(u, dt) {
    const c = u.crane, W = pose(u.body), v = u.body.linvel(), w = u.body.angvel(), reach = CRANE.leg.down * Math.max(0, c.out - 0.5) * 2;
    for (const g of c.legs) {
      const top = new V3(g.s * (1.08 + c.out * 0.85), 1, CRANE.z).applyMatrix4(W), d = gap(top, DOWN, [u.body.handle], 2), foot = top.clone(); foot.y -= d;
      g.press = c.out > 0.5 ? Math.max(0, reach - d) : 0; g.up = d - reach;
      if (!g.press) { g.at = null; continue; }
      if (c.out < 1 || !g.at) g.at = foot.clone(); // 接地した場所で踏ん張る
      const r = foot.clone().sub(u.body.worldCom()), pv = new V3(w.x, w.y, w.z).cross(r).add(v), K = CRANE.leg.k, D = CRANE.leg.d;
      const n = Math.max(0, g.press * K - pv.y * D), side = new V3((g.at.x - foot.x) * K - pv.x * D, 0, (g.at.z - foot.z) * K - pv.z * D).clampLength(0, n * 0.8);
      push(u, foot, side.setY(n), dt);
    }
    // 接地したタイヤと足が、旋回の反動で車体が回るのをこらえる
    const th = Math.atan2(W.elements[8], W.elements[10]);
    if (c.out < 1) c.th = th;
    else { const e = Math.atan2(Math.sin(c.th - th), Math.cos(c.th - th)), T = clamp(e * 2e6 - w.y * 2e5, -5e4, 5e4); u.body.applyTorqueImpulse({ x: 0, y: T * dt, z: 0 }, true); }
    // ブームの自重: 格納したときとの差を車体にかける
    const B = CRANE.boom * 9.81; push(u, boomAt(c.len / 2, c.luff, c.slew).applyMatrix4(W), { x: 0, y: -B, z: 0 }, dt); push(u, boomAt(CRANE.min / 2, 0.02, 0).applyMatrix4(W), { x: 0, y: B, z: 0 }, dt);
    c.lean = Math.acos(clamp(W.elements[5], -1, 1));
    c.lifted = c.out >= 1 && !!hooked && c.legs.some((g) => g.up > 0.13);
  }
  const radius = (c) => Math.cos(c.luff) * c.len;
  const rated = (c) => Math.min(2.9, 7.8 / Math.max(1, radius(c))); // 定格総荷重 t（遠いほど小さい）
  const loadTop = (it) => new V3(0, it.h + SLING, 0).applyMatrix4(pose(it.body));
  function rope(u) { // ブームの先と荷物をワイヤーでつなぎ直す
    const c = u.crane; if (hooked.rope) world.removeImpulseJoint(hooked.rope, true);
    hooked.rope = world.createImpulseJoint(RAPIER.JointData.rope(c.rope, boomAt(c.len, c.luff, c.slew), { x: 0, y: hooked.h + SLING, z: 0 }), u.body, hooked.body, true); hooked.by = u;
  }
  function removeCrane(u) { const c = u.crane; if (hooked?.by === u) { world.removeImpulseJoint(hooked.rope, true); hooked.rope = null; hooked = null; } scene.remove(c.ropeMesh, c.hook, c.shade, ...c.slings); }
  // 荷物の真上にフックがあるか
  function hookTarget(u) {
    const c = u.crane; let best = null, bd = 0.9;
    for (const it of items) { if (it.joint) continue; const t = loadTop(it), d = Math.hypot(t.x - c.hp.x, t.z - c.hp.z); if (d < bd && c.hp.y - t.y < 1.6 && c.hp.y - t.y > -SLING - 0.1) { bd = d; best = it; } }
    return best;
  }
  function toggleHook(u) {
    const c = u.crane; if (!c.on || c.out < 1) return say('先にアウトリガーを張り出してください');
    if (hooked) {
      if (Math.min(...bottomGaps(hooked, [hooked.body.handle])) > 0.03) return say('荷物を着地させてから玉外ししてください');
      world.removeImpulseJoint(hooked.rope, true); hooked.rope = null; hooked.body.setAngularDamping(0.6); hooked.body.setLinearDamping(0.1);
      c.hp.copy(loadTop(hooked)); c.hv.set(0, 0, 0); c.rope = Math.max(CRANE.ropeMin, tipAt(u).distanceTo(c.hp)); beep(520); say(`${hooked.name}の玉掛けを外しました`); hooked = null;
    } else {
      const it = hookTarget(u); if (!it) return say('フックを荷物の真上まで動かしてください');
      hooked = it; it.body.setAngularDamping(2.5); it.body.setLinearDamping(0.35); c.rope = tipAt(u).distanceTo(loadTop(it)); rope(u); beep(760); say(`${it.name} ${it.mass}kg に玉掛けしました。ウインチを巻き上げて地切り`, 2600);
    }
  }
  function setCrane(u, on) {
    const c = u.crane;
    if (on) { if (Math.abs(u.v) > 0.1) return say('止まってからクレーンに切り替えてください'); c.on = true; c.stow = false; }
    else { if (hooked) return say('荷物を下ろして玉外ししてから格納してください'); c.stow = true; say('クレーンを格納しています'); }
  }
  const RATE = [0.55, 0.75, 0.13, 0.24]; // 伸縮 m/s, ウインチ m/s, 起伏 rad/s, 旋回 rad/s
  function stepCrane(u, lv, dt) { // lv: [伸縮, ウインチ, 起伏, 旋回] 手前に引く = +1（縮・巻上・起・右旋回）
    const c = u.crane; c.alarm = false;
    if (c.on) {
      c.out = clamp(c.out + (c.stow && c.luff < 0.03 ? -1 : c.stow ? 0 : 1) * dt * 0.8, 0, 1);
      if (c.stow) { // 自動格納: 起こす → 縮める → 前へ旋回 → 寝かせる
        const go = (k, to, r) => { const d = to - c[k]; c[k] += clamp(d, -r * dt, r * dt); return Math.abs(d) < 0.01; };
        const a = go('rope', CRANE.ropeMin, 2.5) & go('len', CRANE.min, 1.6), s = Math.atan2(Math.sin(c.slew), Math.cos(c.slew)); c.slew = s;
        const b = Math.abs(s) < 0.01 || (c.luff >= 0.6 ? go('slew', 0, 0.8) : (go('luff', 0.62, 0.5), false));
        if (a && b) { c.slew = 0; go('luff', 0.02, 0.5); }
        if (!c.out) { c.on = false; c.stow = false; say('格納完了。走れます'); }
      } else if (c.out >= 1) {
        c.v = c.v.map((v, i) => v + clamp((lv[i] || 0) * RATE[i] - v, -dt * RATE[i] * 2.5, dt * RATE[i] * 2.5));
        let [tele, win, luff, slew] = c.v;
        const over = hooked && hooked.mass / 1000 > rated(c) * 0.98;
        if (over) {
          c.alarm = true;
          if (c.safe) { if (tele < 0) tele = c.v[0] = 0; if (luff < 0) luff = c.v[2] = 0; if (win > 0) win = c.v[1] = 0; if (lv[0] < 0 || lv[2] < 0 || lv[1] > 0) say('過負荷防止装置が作動。ブームを縮めるか起こしてください', 1500); }
        }
        if (c.lifted) { c.alarm = true; say('アウトリガーが浮いています！ すぐ巻き下げるか、ブームを縮めて', 1500); }
        if (c.luff < 0.55 && Math.abs(Math.atan2(Math.sin(c.slew), Math.cos(c.slew))) < 0.5 && c.luff < 0.12 && lv[3]) { slew = c.v[3] = 0; say('先に起伏レバーを手前に引いて、ブームを起こしてください', 1500); }
        const old = [c.rope, c.len, c.luff, c.slew];
        c.len = clamp(c.len - tele * dt, CRANE.min, CRANE.max); c.luff = clamp(c.luff + luff * dt, 0.02, CRANE.luff); c.slew -= slew * dt;
        if (win < 0 && !hooked && c.hp.y < 0.45) win = 0;
        if (win < 0 && hooked && tipAt(u).distanceTo(loadTop(hooked)) < c.rope - 0.12) win = 0; // 着地したら巻き下げを止める
        c.rope = clamp(c.rope - win * dt, CRANE.ropeMin, CRANE.ropeMax);
        if (hooked && (c.rope !== old[0] || c.len !== old[1] || c.luff !== old[2] || c.slew !== old[3])) rope(u);
      }
    }
    if (c.on) stepLegs(u, dt);
    const t = tipAt(u);
    if (hooked) c.hp.copy(loadTop(hooked));
    else { // 空のフックは振り子
      c.hv.y -= 9.8 * dt; c.hv.multiplyScalar(1 - dt * 1.6); c.hp.addScaledVector(c.hv, dt);
      const d = c.hp.clone().sub(t), l = d.length();
      if (l > c.rope || l < 0.01) { d.normalize(); c.hp.copy(t).addScaledVector(d, c.rope); const r = c.hv.dot(d); if (r > 0) c.hv.addScaledVector(d, -r); }
      if (l > c.rope + 3 || c.hp.y > t.y) { c.hp.copy(t); c.hp.y -= c.rope; c.hv.set(0, 0, 0); }
      if (c.hp.y < 0.36) { c.hp.y = 0.36; c.hv.set(0, 0, 0); }
    }
  }
  const UP = new V3(0, 1, 0), dirv = new V3(), qq = new Q();
  const cable = (m, a, b) => { dirv.copy(a).sub(b); const l = dirv.length(); m.position.copy(a); m.quaternion.copy(qq.setFromUnitVectors(UP, dirv.normalize())); m.scale.set(1, l, 1); };
  function drawCrane(u, active) {
    const c = u.crane, m = u.model, t = tipAt(u); t.y -= 0.12;
    m.slew.rotation.y = c.slew; m.boom.rotation.x = -c.luff;
    { // ブーム側の取り付け点 (0, -0.2, 0.95) へ向けて、シリンダーを伸ばす
      const s = Math.sin(c.luff), k = Math.cos(c.luff), y = CRANE.y - 0.2 * k + 0.95 * s - m.ram.position.y, z = 0.95 * k + 0.2 * s - m.ram.position.z;
      m.ram.rotation.x = -Math.atan2(y, z); m.rod.position.z = Math.hypot(y, z);
    }
    m.secs.forEach((g, i) => (g.position.z = ((c.len - CRANE.min) / 3) * i));
    for (const r of m.rigs) { r.g.position.x = r.s * c.out * 0.85; r.f.position.y = -Math.max(0, c.out - 0.5) * 2 * 0.62 + Math.max(0, c.legs.find((g) => g.s === r.s).press - (CRANE.leg.down - 1)); }
    c.hook.position.copy(c.hp); c.hook.position.y += 0.2; cable(c.ropeMesh, t, c.hook.position);
    c.shade.visible = active && c.on; if (c.shade.visible) { const g = gap(c.hp, DOWN, hooked ? [hooked.body.handle] : [], 14); c.shade.position.set(c.hp.x, c.hp.y - g + 0.03, c.hp.z); }
    c.slings.forEach((s, i) => { s.visible = !!hooked; if (hooked) cable(s, c.hp, new V3((i & 1 ? 1 : -1) * hooked.half[0] * 0.8, hooked.h - 0.02, (i & 2 ? 1 : -1) * hooked.half[1] * 0.5).applyMatrix4(pose(hooked.body))); });
  }

  // 走り出すときに、荷台の荷物をラッシング（固定）する。止めてパーキングブレーキをかけたら外す
  function lash(part, on) {
    const D = part.phys.deck; if (!D || part.lashed === on) return; part.lashed = on;
    const W = pose(part.body), inv = W.clone().invert();
    for (const it of items) {
      if (!on) { if (it.host === part.body) free(it); continue; }
      if (it.joint || it.rope) continue;
      const p = it.body.translation(), l = new V3(p.x, p.y, p.z).applyMatrix4(inv);
      if (Math.abs(l.x) < D.x + 0.2 && l.z > D.z0 - 0.3 && l.z < D.z1 + 0.3 && l.y > D.y - 0.1 && l.y < D.y + 2.6) weld(it, part.body, inv.clone().multiply(pose(it.body)));
    }
  }
  return {
    items, add, clear, removeFork, removeCrane, initFork, stepFork, drawFork, sight, initCrane, stepCrane, drawCrane, toggleHook, setCrane, lash, radius, rated, hookTarget,
    holding: (u) => held?.u === u ? held.it : null, hooked: () => hooked,
    sync() { for (const it of items) { const t = it.body.translation(), r = it.body.rotation(); it.mesh.position.set(t.x, t.y, t.z); it.mesh.quaternion.set(r.x, r.y, r.z, r.w); } },
  };
}
