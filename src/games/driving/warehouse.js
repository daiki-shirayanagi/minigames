// 倉庫コース: 構内を一周できる物流倉庫。床はトレーラーの荷台と同じ高さ（高床式）で、
// バースに後ろ付けすると渡し板が出て、フォークリフトがそのまま荷台へ乗り込める。地面へは東のスロープで降りる
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ROAD_Y, flat, box, yawQ, random, scatter, signboard, addClouds, bake } from './kit.js';

// 棚: 正面の向き face（+1 は +z を向く）。1マスに1パレット
const BAY = 1.7, DEPTH = 1.3, TIERS = [0.02, 2.0];
const RACKS = [
  { x0: -14, n: 16, z: -41.2, face: 1 }, { x0: -14, n: 16, z: -27.2, face: -1 }, { x0: -14, n: 16, z: -25.5, face: 1 },
];
const POOL = [-32, -25, -18];                      // 荷台置場の枠の x
const HOUSE = { x0: -24, x1: 32, z0: -43, z1: -6, h: 7.5 };
const YARD = { x0: 4, x1: 22, z0: 30, z1: 39 };  // 資材置場
const FLOOR = 1.3;                                // 倉庫の床の高さ（地面から）
const DOCKS = [-17, -10, -3, 4], DOCK_W = 3.2;     // バースの中心の x と、開口の幅
const SLOPE = { x0: 22, x1: 28, z1: 8 };           // 床から地面へのスロープ
const LOT = { x0: -58, x1: 62, z0: -58, z1: 48 };

export function buildWarehouse({ scene, world, fixed, cargo, trailers }) {
  const C = RAPIER.ColliderDesc, rnd = random(5);
  const solid = (x, y, z, hx, hy, hz) => world.createCollider(C.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.9), fixed);
  world.createCollider(C.cuboid(300, 0.5, 300).setTranslation(0, ROAD_Y - 0.5, 0).setFriction(1), fixed);
  const G = ROAD_Y, F = G + FLOOR, st = new THREE.Group(); scene.add(st); // st: 動かない物（あとでまとめる）
  const slab = (x0, z0, x1, z1, c, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), flat(c)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); scene.add(m); m.receiveShadow = true; return m; };
  slab(-200, -200, 200, 200, 0x6fae58, -0.05);
  slab(LOT.x0, LOT.z0, LOT.x1, LOT.z1, 0x74777d, G - 0.02);
  slab(HOUSE.x0, HOUSE.z0, HOUSE.x1, HOUSE.z1, 0xb9bcb8, F);
  // 塗り線
  const lines = [], line = (x1, z1, x2, z2, w = 0.15, c = 0xffffff, y = G) => lines.push({ p: [(x1 + x2) / 2, y + 0.012, (z1 + z2) / 2], yaw: Math.atan2(x2 - x1, z2 - z1), s: [w, 1, Math.hypot(x2 - x1, z2 - z1)], c });
  const frame = (x0, z0, x1, z1, w, c) => { line(x0, z0, x1, z0, w, c); line(x1, z0, x1, z1, w, c); line(x1, z1, x0, z1, w, c); line(x0, z1, x0, z0, w, c); };

  // ---- 建物: 外から見る壁・屋根（shell）は、外の視点で中が見えるように消す ----
  const shell = new THREE.Group(), WALL = 0xdfe4e8, H = HOUSE.h, front = new THREE.Group(); scene.add(shell, front); // front: 南の壁の内側
  const inner = new THREE.MeshLambertMaterial({ color: 0xe8ebee });
  const pane = (x, z, w, yaw, h = H, y = F, to = scene) => { // 内側の壁（外からは透ける）
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inner); m.position.set(x, y + h / 2, z); m.rotation.y = yaw; to.add(m);
  };
  const { x0: hx0, x1: hx1, z0: hz0, z1: hz1 } = HOUSE, cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2, w = hx1 - hx0, d = hz1 - hz0;
  const T = H + FLOOR, wall = (x, z, hx, hz) => solid(x, G + 3, z, hx, 3, hz); // T: 地面から屋根まで
  world.createCollider(C.cuboid(w / 2, FLOOR / 2, d / 2).setTranslation(cx, G + FLOOR / 2, cz).setFriction(1), fixed);
  box(w + 0.4, T, 0.2, WALL, cx, G + T / 2, hz0 - 0.15, shell); pane(cx, hz0, w, 0); wall(cx, hz0 - 0.2, w / 2, 0.2);
  box(0.2, T, d, WALL, hx0 - 0.15, G + T / 2, cz, shell); pane(hx0, cz, d, Math.PI / 2); wall(hx0 - 0.2, cz, 0.2, d / 2);
  box(0.2, T, d, WALL, hx1 + 0.15, G + T / 2, cz, shell); pane(hx1, cz, d, -Math.PI / 2); wall(hx1 + 0.2, cz, 0.2, d / 2);
  box(w + 1.6, 0.3, d + 2.4, 0x5f7f9c, cx, G + T + 0.1, cz + 0.6, shell);
  // 南面: トレーラーのバースと、スロープの出入口
  const holes = [...DOCKS.map((x) => [x - DOCK_W / 2, x + DOCK_W / 2, 3.6]), [SLOPE.x0, SLOPE.x1, 4.6]];
  let edge = hx0;
  for (const [a, b, h] of [...holes, [hx1, hx1, 0]]) {
    if (a > edge) { const m = (edge + a) / 2, l = a - edge; box(l, T, 0.2, WALL, m, G + T / 2, hz1 + 0.15, shell); pane(m, hz1, l, Math.PI, H, F, front); wall(m, hz1 + 0.1, l / 2, 0.15); }
    if (h) { const m = (a + b) / 2, l = b - a; box(l, H - h, 0.2, 0x3f86c9, m, F + h + (H - h) / 2, hz1 + 0.15, shell); pane(m, hz1, l, Math.PI, H - h, F + h, front); solid(m, F + h + 1, hz1 + 0.1, l / 2, 1, 0.15); }
    edge = b;
  }
  box(SLOPE.x0 - hx0, FLOOR, 0.1, 0x8d9299, (hx0 + SLOPE.x0) / 2, G + FLOOR / 2, hz1 + 0.02, st); // 高床の前面
  // 渡し板（ドックレベラー）とシャッター: トレーラーが付いて止まると開く
  const docks = DOCKS.map((x, i) => {
    for (const s of [1, -1]) { box(0.28, 0.5, 0.16, 0x1b1c20, x + s * 0.85, F - 0.3, hz1 + 0.12, st); solid(x + s * 0.85, F - 0.3, hz1 + 0.1, 0.14, 0.25, 0.1); line(x + s * 1.45, hz1 + 0.4, x + s * 1.45, 12, 0.15, 0xf2b632); }
    const { grp } = signboard(`${i + 1}`, '#1d4f91'); grp.position.set(x, F + 1.7, hz1 + 0.3); shell.add(grp);
    const door = new THREE.Mesh(new THREE.BoxGeometry(DOCK_W, 3.6, 0.08), flat(0x9fb4c6)); door.position.set(x, F + 1.8, hz1 + 0.05); scene.add(door);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.03, 1), flat(0xf2b632)); plate.visible = false; scene.add(plate);
    const pc = world.createCollider(C.cuboid(1.05, 0.015, 0.6).setFriction(1), fixed); pc.setEnabled(false);
    return { n: i + 1, x, door, plate, pc, dc: solid(x, F + 1.8, hz1 + 0.05, DOCK_W / 2, 1.8, 0.05), open: 0, by: null };
  });
  { // スロープ
    const { x0, x1, z1 } = SLOPE, a = hz1 - 0.02, v = [];
    for (const x of [x0, x1]) v.push(x, 0, a, x, F, a, x, G, z1, x, 0, z1);
    world.createCollider(C.convexHull(new Float32Array(v)).setFriction(1), fixed);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, F, a, x0, G, z1, x1, F, a, x1, F, a, x0, G, z1, x1, G, z1, x0, 0, a, x0, G, z1, x0, F, a, x1, 0, a, x1, F, a, x1, G, z1], 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x9a9da2 })); m.receiveShadow = true; scene.add(m);
    const len = Math.hypot(z1 - a, FLOOR);
    for (const x of [x0 + 0.08, x1 - 0.08]) { const b = box(0.12, 0.14, len, 0xf2b632, x, (F + G) / 2 + 0.07, (a + z1) / 2, scene); b.rotation.x = Math.atan2(FLOOR, z1 - a); const q = new THREE.Quaternion().setFromEuler(b.rotation); world.createCollider(C.cuboid(0.06, 0.07, len / 2).setTranslation(x, b.position.y, b.position.z).setRotation(q), fixed); }
  }
  // 天井の灯り
  for (const lx of [-14, 4, 22]) for (const lz of [-34, -20, -12]) { const m = new THREE.Mesh(new THREE.BoxGeometry(5, 0.08, 0.3), new THREE.MeshBasicMaterial({ color: 0xfffbe6 })); m.position.set(lx, F + H - 0.5, lz); shell.add(m); }

  // ---- 棚 ----
  const POST = 0x2f6fb5, BEAM = 0xf08a24, slots = [];
  RACKS.forEach((r, ri) => {
    const len = r.n * BAY, zf = r.z + r.face * DEPTH / 2, zb = r.z - r.face * DEPTH / 2;
    for (let i = 0; i <= r.n; i += 2) {
      const x = r.x0 + i * BAY;
      for (const z of [zf, zb]) { box(0.09, 3.7, 0.09, POST, x, F + 1.85, z, st); solid(x, F + 1.85, z, 0.045, 1.85, 0.045); }
      for (const y of [0.5, 1.5, 2.6, 3.4]) box(0.05, 0.05, DEPTH, POST, x, F + y, r.z, st);
    }
    box(len, 0.1, 0.06, BEAM, r.x0 + len / 2, F + 1.94, zf, st); box(len, 0.1, 0.06, BEAM, r.x0 + len / 2, F + 1.94, zb, st);
    box(len, 0.03, DEPTH - 0.08, 0xaab0b8, r.x0 + len / 2, F + TIERS[1] - 0.02, r.z, st);  // 2段目の網棚
    solid(r.x0 + len / 2, F + TIERS[1] - 0.055, r.z, len / 2, 0.05, DEPTH / 2);
    for (let i = 0; i < r.n; i++) {
      const x = r.x0 + (i + 0.5) * BAY; line(x - BAY / 2 + 0.1, zf + r.face * 0.12, x + BAY / 2 - 0.1, zf + r.face * 0.12, 0.08, i % 2 ? 0xf2b632 : 0xffffff, F);
      TIERS.forEach((t, k) => slots.push({ x, y: F + (k ? t : 0), z: r.z, tier: k + 1, rack: 'ABC'[ri], i }));
    }
    const { grp } = signboard(`棚 ${'ABC'[ri]}`); grp.position.set(r.x0 - 1.8, F + 1.4, r.z); grp.rotation.y = r.face > 0 ? 0 : Math.PI; scene.add(grp);
  });
  // 通路の線
  line(hx0 + 1, -38.5, hx1 - 1, -38.5, 0.1, 0xf2b632, F); line(hx0 + 1, -30, hx1 - 1, -30, 0.1, 0xf2b632, F); line(hx0 + 1, -22.3, hx1 - 1, -22.3, 0.1, 0xf2b632, F);

  // ---- 構内 ----
  frame(YARD.x0, YARD.z0, YARD.x1, YARD.z1, 0.2, 0xf2b632);
  for (const x of POOL) { for (const s of [-1.7, 1.7]) line(x + s, 29, x + s, 43, 0.15); line(x - 1.7, 43, x + 1.7, 43, 0.15); } // 荷台置場
  for (let x = LOT.x0 + 8; x < LOT.x1 - 8; x += 6) { line(x, 23.5, x + 3, 23.5, 0.15); line(x, -50.5, x + 3, -50.5, 0.15); }
  for (let z = -46; z < 20; z += 6) { line(-41, z, -41, z + 3, 0.15); line(47, z, 47, z + 3, 0.15); }
  scatter(new THREE.BoxGeometry(1, 0.02, 1), flat(0xffffff), lines, scene);
  const labels = [], sign = (text, x, z, yaw = 0, bg) => {
    const { grp, sprite } = signboard(text, bg); grp.position.set(x, G, z); grp.rotation.y = yaw; scene.add(grp); solid(x, 1.2, z, 0.3, 1.2, 0.3);
    sprite.position.set(x, 9, z); scene.add(sprite); labels.push(sprite);
  };
  sign('資材置場', 13, 41, Math.PI, '#b0761a'); sign('荷台置場', POOL[1], 45.5, Math.PI); sign('スロープ', 31, 5, 0); sign('倉庫', 36, -4, 0);
  // フェンス・外の木と建物
  for (const [x, z, a, b] of [[2, LOT.z0, 120, 0.2], [2, LOT.z1, 120, 0.2], [LOT.x0, -5, 0.2, 106], [LOT.x1, -5, 0.2, 106]]) { box(a, 1.8, b, 0xbfc7d1, x, 0.9, z, st); solid(x, 1.5, z, a / 2 + 0.1, 1.5, b / 2 + 0.1); }
  const trees = [];
  for (let i = 0; i < 70; i++) { const a = rnd() * 6.3, r = 1 + rnd() * 0.45, x = 2 + Math.cos(a) * 92 * r, z = -5 + Math.sin(a) * 84 * r; if (x > LOT.x0 - 4 && x < LOT.x1 + 4 && z > LOT.z0 - 4 && z < LOT.z1 + 4) continue; const s = 0.9 + rnd() * 0.8; trees.push({ p: [x, 0, z], s: [s, s, s] }); }
  scatter(new THREE.ConeGeometry(2.2, 5, 6).translate(0, 4.5, 0), flat(0x2fae4f), trees, scene); scatter(new THREE.CylinderGeometry(0.3, 0.4, 2, 5).translate(0, 1, 0), flat(0x8a5a35), trees, scene);
  box(14, 7, 9, 0xe8e6e0, 51, 3.5, 36, st); solid(51, 3.5, 36, 7, 3.5, 4.5); box(14.6, 0.4, 9.6, 0x6a7a8a, 51, 7.2, 36, st);    // 事務所
  for (const x of [46, 51, 56]) box(2.4, 1.6, 0.1, 0x7fc8ff, x, 4.6, 31.45, st);
  const clouds = addClouds(scene, rnd);
  bake(st);
  st.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });

  // ---- 車両と荷物の初期位置 ----
  const spawns = {
    forklift: { x: 13, y: F, z: -13, th: Math.PI / 2 * -1 },
    tractor: { x: -4, y: G, z: 18, th: Math.PI / 2 },
    crane: { x: 13, y: G, z: 25.5, th: -Math.PI / 2 },
  };
  // 荷台: load は [種類, キングピンから後ろへの距離, 左右, 行き先]
  const pairs = (kinds) => kinds.flatMap((k, i) => [-0.58, 0.58].map((side) => [k, 1.9 + i * 2.5, side, 'rack']));
  const defs = [
    { name: '青', color: 0x2f7fd0, len: 10.4, x: DOCKS[0], z: hz1 + 0.35 + 9.4, th: 0, load: pairs(['box', 'drum', 'sack']) },
    { name: '赤', color: 0xd0402f, len: 10.4, x: spawns.tractor.x - 0.6, z: 18, th: Math.PI / 2, load: pairs(['sack', 'box', 'drum']), coupled: true },
    { name: '緑', color: 0x2f9e58, len: 10.4, x: POOL[0], z: 31.5, th: Math.PI, load: [['steel', 3.2, -0.62, 'yard'], ['pipe', 3.2, 0.42, 'yard']] },
    { name: '黄', color: 0xe0a21c, len: 7.6, x: POOL[1], z: 31.5, th: Math.PI, load: [] },
  ].map((d) => ({ ...d, y: G }));
  function load() {
    cargo.clear();
    for (const d of defs) for (const [k, s, side, goal] of d.load) cargo.add(k, [d.x - Math.sin(d.th) * s + Math.cos(d.th) * side, G + 1.3, d.z - Math.cos(d.th) * s - Math.sin(d.th) * side], d.th, goal);
    // クレーン車の荷台の資材
    const c = spawns.crane; [['steel', -0.62], ['pipe', 0.42]].forEach(([k, side]) => cargo.add(k, [c.x + 2.3, G + 1.15, c.z + side], c.th, 'yard'));
    // もともとある荷物
    for (const [i, k] of [[1, 'box'], [4, 'sack'], [6, 'box'], [13, 'drum'], [35, 'box'], [40, 'drum'], [66, 'sack'], [71, 'box'], [77, 'box']]) { const s = slots[i]; cargo.add(k, [s.x, s.y, s.z], 0); }
    for (const [x, z, k] of [[-21, -19, 'box'], [-19.4, -19, 'box'], [30, -14, 'drum']]) cargo.add(k, [x, F, z], 0);
  }
  // ---- 接車 ----
  const v = new THREE.Vector3(), q = new THREE.Quaternion();
  // 荷台の後ろの端から、いちばん近いバースまで
  function dockSight(t) {
    const D = t.phys.deck; q.copy(t.body.rotation()); const p = t.body.translation(), r = v.set(0, D.y, D.z0).applyQuaternion(q).add(p).clone(), f = v.set(0, 0, 1).applyQuaternion(q);
    let k = docks[0]; for (const o of docks) if (Math.abs(o.x - r.x) < Math.abs(k.x - r.x)) k = o;
    const gap = r.z - hz1; if (f.z < 0.8 || gap > 12 || gap < -1 || Math.abs(k.x - r.x) > 3) return null;
    return { k, n: k.n, gap, side: k.x - r.x, y: r.y, f: f.clone(), rear: r, ready: gap < 0.95 && Math.abs(k.x - r.x) < 0.55 && f.z > 0.985, on: k.by === t };
  }
  function step(dt) {
    for (const k of docks) {
      let s = null; for (const t of trailers) { const o = t.body.isFixed() && dockSight(t); if (o && o.ready && o.k === k) s = { ...o, t }; }
      if (!!s !== !!k.by) {
        k.by = s?.t || null; k.pc.setEnabled(!!s); k.plate.visible = !!s; k.dc.setEnabled(!s);
        if (s) { // 床の端から荷台の 45cm 奥まで
          const a = new THREE.Vector3(k.x, F - 0.012, hz1 - 0.15), b = s.rear.clone().addScaledVector(s.f, 0.45); b.y += 0.012; b.x = (b.x + k.x) / 2;
          const len = a.distanceTo(b); k.plate.position.copy(a).add(b).multiplyScalar(0.5); k.plate.lookAt(b); k.plate.scale.z = len;
          k.pc.setHalfExtents({ x: 1.05, y: 0.015, z: len / 2 }); k.pc.setTranslation(k.plate.position); k.pc.setRotation(k.plate.quaternion);
        }
      }
      k.open += ((k.by ? 1 : 0) - k.open) * Math.min(1, dt * 3); k.door.scale.y = 1 - k.open * 0.97; k.door.position.y = F + 3.6 - 1.8 * k.door.scale.y;
    }
  }
  const inHouse = (x, z) => x > hx0 && x < hx1 && z > hz0 && z < hz1 + 2;
  const inRack = (p) => slots.some((s) => Math.abs(p.x - s.x) < BAY / 2 && Math.abs(p.z - s.z) < 0.5 && Math.abs(p.y - s.y) < 0.15);
  const inYard = (p) => p.x > YARD.x0 && p.x < YARD.x1 && p.z > YARD.z0 && p.z < YARD.z1 && p.y < G + 0.2;
  return {
    start: { ...spawns.forklift, ground: G }, spawns, slots, trailers: defs, docks, dockSight,
    floorAt: (x, z) => (x > hx0 && x < hx1 && z > hz0 && z < hz1 ? F : G) + 0.05, shadows: true, fog: [150, 420],
    load, reset: load,
    areaAt: (x, z) => inHouse(x, z) ? '倉庫の中' : x > YARD.x0 - 3 && x < YARD.x1 + 3 && z > 27 ? '資材置場' : x > SLOPE.x0 - 1 && x < SLOPE.x1 + 1 && z < SLOPE.z1 && z > hz1 ? 'スロープ' : x > -24 && x < 10 && z > hz1 && z < 14 ? 'トレーラーバース' : x > POOL[0] - 4 && x < POOL[2] + 4 && z > 27 ? '荷台置場' : '構内',
    offRoad: () => false,
    setView(v) { labels.forEach((l) => (l.visible = v === 2)); clouds.forEach((c) => (c.visible = v !== 2)); },
    status() {
      const n = { rack: [0, 0], yard: [0, 0] };
      for (const c of cargo.items) if (c.goal) { n[c.goal][1]++; const p = c.body.translation(); if (!c.joint && !c.rope && (c.goal === 'rack' ? inRack(p) : inYard(p))) n[c.goal][0]++; }
      return { rack: n.rack, yard: n.yard };
    },
    step,
    // 倉庫の中やバースの荷台の上にいるとき、カメラが建物に入るときは、車が隠れないよう壁と屋根を消す
    sync(t, view, car, cam) {
      const within = cam.z < hz1 + 2 && inHouse(cam.x, Math.min(cam.z, hz1)), up = car.y > 0.9 || inHouse(car.x, car.z);
      shell.visible = view === 0 || !(up || within); front.visible = view === 0 || inHouse(car.x, car.z - 2.5);
    },
  };
}
