// 倉庫コース: 構内を一周できる物流倉庫。2段の棚・資材置場・トレーラーバースがある
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ROAD_Y, flat, box, yawQ, random, scatter, signboard, addClouds, bake } from './kit.js';

// 棚: 正面の向き face（+1 は +z を向く）。1マスに1パレット
const BAY = 1.7, DEPTH = 1.3, TIERS = [0.02, 2.0];
const RACKS = [
  { x0: -14, n: 16, z: -41.2, face: 1 }, { x0: -14, n: 16, z: -27.2, face: -1 }, { x0: -14, n: 16, z: -25.5, face: 1 },
];
const HOUSE = { x0: -24, x1: 32, z0: -43, z1: -6, h: 7.5 };
const YARD = { x0: 4, x1: 22, z0: 30, z1: 39 };  // 資材置場
const LOT = { x0: -58, x1: 62, z0: -58, z1: 48 };

export function buildWarehouse({ scene, world, fixed, cargo }) {
  const C = RAPIER.ColliderDesc, rnd = random(5);
  const solid = (x, y, z, hx, hy, hz) => world.createCollider(C.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.9), fixed);
  world.createCollider(C.cuboid(300, 0.5, 300).setTranslation(0, ROAD_Y - 0.5, 0).setFriction(1), fixed);
  const G = ROAD_Y, st = new THREE.Group(); scene.add(st); // st: 動かない物（あとでまとめる）
  const slab = (x0, z0, x1, z1, c, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), flat(c)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); scene.add(m); m.receiveShadow = true; return m; };
  slab(-200, -200, 200, 200, 0x6fae58, -0.05);
  slab(LOT.x0, LOT.z0, LOT.x1, LOT.z1, 0x74777d, G - 0.02);
  slab(HOUSE.x0, HOUSE.z0, HOUSE.x1, HOUSE.z1, 0xb9bcb8, G);
  // 塗り線
  const lines = [], line = (x1, z1, x2, z2, w = 0.15, c = 0xffffff) => lines.push({ p: [(x1 + x2) / 2, G + 0.012, (z1 + z2) / 2], yaw: Math.atan2(x2 - x1, z2 - z1), s: [w, 1, Math.hypot(x2 - x1, z2 - z1)], c });
  const frame = (x0, z0, x1, z1, w, c) => { line(x0, z0, x1, z0, w, c); line(x1, z0, x1, z1, w, c); line(x1, z1, x0, z1, w, c); line(x0, z1, x0, z0, w, c); };

  // ---- 建物: 外から見る壁・屋根（shell）は、外の視点で中が見えるように消す ----
  const shell = new THREE.Group(), WALL = 0xdfe4e8, H = HOUSE.h; scene.add(shell);
  const inner = new THREE.MeshLambertMaterial({ color: 0xe8ebee });
  const pane = (x, z, w, yaw) => { // 内側の壁（外からは透ける）
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), inner); m.position.set(x, G + H / 2, z); m.rotation.y = yaw; scene.add(m);
  };
  const { x0: hx0, x1: hx1, z0: hz0, z1: hz1 } = HOUSE, cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2, w = hx1 - hx0, d = hz1 - hz0;
  box(w + 0.4, H, 0.2, WALL, cx, G + H / 2, hz0 - 0.15, shell); pane(cx, hz0, w, 0); solid(cx, 2, hz0 - 0.2, w / 2, 3, 0.2);
  box(0.2, H, d, WALL, hx0 - 0.15, G + H / 2, cz, shell); pane(hx0, cz, d, Math.PI / 2); solid(hx0 - 0.2, 2, cz, 0.2, 3, d / 2);
  box(0.2, H, d, WALL, hx1 + 0.15, G + H / 2, cz, shell); pane(hx1, cz, d, -Math.PI / 2); solid(hx1 + 0.2, 2, cz, 0.2, 3, d / 2);
  box(w + 1.6, 0.3, d + 2.4, 0x5f7f9c, cx, G + H + 0.1, cz + 0.6, shell);
  // 南面: 幅8mの出入口が3つ
  const doors = [-16, 4, 24], pillars = [[hx0, -20], [-12, 0], [8, 20], [28, hx1]];
  for (const [a, b] of pillars) { box(b - a, H, 0.2, WALL, (a + b) / 2, G + H / 2, hz1 + 0.15, shell); pane((a + b) / 2, hz1, b - a, Math.PI); solid((a + b) / 2, 2, hz1 + 0.1, (b - a) / 2, 3, 0.2); }
  for (const x of doors) {
    box(8, H - 5, 0.2, 0x3f86c9, x, G + 5 + (H - 5) / 2, hz1 + 0.15, shell);
    for (const s of [1, -1]) { box(0.18, 1, 0.18, 0xf2b632, x + s * 3.9, G + 0.5, hz1 + 0.5, st); line(x + s * 3.8, hz1 + 0.4, x + s * 3.8, hz1 + 3, 0.12, 0xf2b632); }
  }
  // 天井の灯り
  for (const lx of [-14, 4, 22]) for (const lz of [-34, -20, -12]) { const m = new THREE.Mesh(new THREE.BoxGeometry(5, 0.08, 0.3), new THREE.MeshBasicMaterial({ color: 0xfffbe6 })); m.position.set(lx, H - 0.3, lz); shell.add(m); }

  // ---- 棚 ----
  const POST = 0x2f6fb5, BEAM = 0xf08a24, slots = [];
  RACKS.forEach((r, ri) => {
    const len = r.n * BAY, zf = r.z + r.face * DEPTH / 2, zb = r.z - r.face * DEPTH / 2;
    for (let i = 0; i <= r.n; i += 2) {
      const x = r.x0 + i * BAY;
      for (const z of [zf, zb]) { box(0.09, 3.7, 0.09, POST, x, G + 1.85, z, st); solid(x, G + 1.85, z, 0.045, 1.85, 0.045); }
      for (const y of [0.5, 1.5, 2.6, 3.4]) box(0.05, 0.05, DEPTH, POST, x, G + y, r.z, st);
    }
    box(len, 0.1, 0.06, BEAM, r.x0 + len / 2, G + 1.94, zf, st); box(len, 0.1, 0.06, BEAM, r.x0 + len / 2, G + 1.94, zb, st);
    box(len, 0.03, DEPTH - 0.08, 0xaab0b8, r.x0 + len / 2, G + TIERS[1] - 0.02, r.z, st);  // 2段目の網棚
    solid(r.x0 + len / 2, G + TIERS[1] - 0.055, r.z, len / 2, 0.05, DEPTH / 2);
    for (let i = 0; i < r.n; i++) {
      const x = r.x0 + (i + 0.5) * BAY; line(x - BAY / 2 + 0.1, zf + r.face * 0.12, x + BAY / 2 - 0.1, zf + r.face * 0.12, 0.08, i % 2 ? 0xf2b632 : 0xffffff);
      TIERS.forEach((t, k) => slots.push({ x, y: G + (k ? t : 0), z: r.z, tier: k + 1, rack: 'ABC'[ri], i }));
    }
    const { grp } = signboard(`棚 ${'ABC'[ri]}`); grp.position.set(r.x0 - 1.8, G + 1.4, r.z); grp.rotation.y = r.face > 0 ? 0 : Math.PI; scene.add(grp);
  });
  // 通路の線
  line(hx0 + 1, -38.5, hx1 - 1, -38.5, 0.1, 0xf2b632); line(hx0 + 1, -30, hx1 - 1, -30, 0.1, 0xf2b632); line(hx0 + 1, -22.3, hx1 - 1, -22.3, 0.1, 0xf2b632);

  // ---- 構内 ----
  frame(YARD.x0, YARD.z0, YARD.x1, YARD.z1, 0.2, 0xf2b632);
  for (let i = 0; i < 4; i++) { const x = -22 + i * 5; line(x, 2, x, 17, 0.15); }              // トレーラーバース
  for (let i = 0; i < 3; i++) line(-22 + i * 5, 2, -17 + i * 5, 2, 0.3);
  for (let x = LOT.x0 + 8; x < LOT.x1 - 8; x += 6) { line(x, 23.5, x + 3, 23.5, 0.15); line(x, -50.5, x + 3, -50.5, 0.15); }
  for (let z = -46; z < 20; z += 6) { line(-41, z, -41, z + 3, 0.15); line(47, z, 47, z + 3, 0.15); }
  scatter(new THREE.BoxGeometry(1, 0.02, 1), flat(0xffffff), lines, scene);
  const labels = [], sign = (text, x, z, yaw = 0, bg) => {
    const { grp, sprite } = signboard(text, bg); grp.position.set(x, G, z); grp.rotation.y = yaw; scene.add(grp); solid(x, 1.2, z, 0.3, 1.2, 0.3);
    sprite.position.set(x, 9, z); scene.add(sprite); labels.push(sprite);
  };
  sign('資材置場', 13, 41, Math.PI, '#b0761a'); sign('バース', -25, 1, 0); sign('倉庫', 36, -4, 0);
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
    forklift: { x: 4, y: G, z: -1, th: -Math.PI / 2 },
    tractor: { x: -7, y: G, z: 12, th: Math.PI / 2 },
    crane: { x: 13, y: G, z: 25.5, th: -Math.PI / 2 },
  };
  function load() {
    cargo.clear();
    // トレーラーの荷台（トラクターの向きに合わせて置く）
    const t = spawns.tractor, kx = t.x + Math.sin(t.th) * -0.6, on = (s, side, y, z = t.z) => [kx - Math.sin(t.th) * s, y, z + side];
    ['box', 'drum', 'sack'].forEach((k, i) => { for (const side of [-0.58, 0.58]) cargo.add(k, on(1.6 + i * 2.6, side, G + 1.3), t.th, 'rack'); });
    // クレーン車の荷台の資材
    const c = spawns.crane; [['steel', -0.62], ['pipe', 0.42]].forEach(([k, side]) => cargo.add(k, [c.x + 2.3, G + 1.15, c.z + side], c.th, 'yard'));
    // もともとある荷物
    for (const [i, k] of [[1, 'box'], [4, 'sack'], [6, 'box'], [13, 'drum'], [35, 'box'], [40, 'drum'], [66, 'sack'], [71, 'box'], [77, 'box']]) { const s = slots[i]; cargo.add(k, [s.x, s.y, s.z], 0); }
    for (const [x, z, k] of [[-20, -14, 'box'], [-18.4, -14, 'box'], [28, -12, 'drum']]) cargo.add(k, [x, G, z], 0);
  }
  const inHouse = (x, z) => x > hx0 && x < hx1 && z > hz0 && z < hz1 + 2;
  const inRack = (p) => slots.some((s) => Math.abs(p.x - s.x) < 0.75 && Math.abs(p.z - s.z) < 0.5 && Math.abs(p.y - s.y) < 0.15);
  const inYard = (p) => p.x > YARD.x0 && p.x < YARD.x1 && p.z > YARD.z0 && p.z < YARD.z1 && p.y < G + 0.2;
  return {
    start: spawns.forklift, spawns, slots, shadows: true, fog: [150, 420],
    load, reset: load,
    areaAt: (x, z) => inHouse(x, z) ? '倉庫の中' : x > YARD.x0 - 3 && x < YARD.x1 + 3 && z > 27 ? '資材置場' : x > -24 && x < -4 && z > 0 && z < 19 ? 'トレーラーバース' : '構内',
    offRoad: () => false,
    setView(v) { labels.forEach((l) => (l.visible = v === 2)); clouds.forEach((c) => (c.visible = v !== 2)); },
    status() {
      const n = { rack: [0, 0], yard: [0, 0] };
      for (const c of cargo.items) if (c.goal) { n[c.goal][1]++; const p = c.body.translation(); if (!c.joint && !c.rope && (c.goal === 'rack' ? inRack(p) : inYard(p))) n[c.goal][0]++; }
      return { rack: n.rack, yard: n.yard };
    },
    step() {},
    sync(t, view, car) { shell.visible = view === 0 || !inHouse(car.x, car.z); },
  };
}
