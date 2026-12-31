// 山道コース: 榛名山の下りをモチーフにした架空の峠（約2.6km、5連ヘアピン）。線形と山の形は pass-road.js
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { V3, flat, box, cyl, yawQ, random, scatter, signboard, addClouds } from './kit.js';
import { makeRoad, makeTerrain } from './pass-road.js';

const CELL = 4, REACH = 170; // 地形の目の細かさと、道からどこまで作るか

export function buildMountain({ scene, world, fixed, say, vehicle }) {
  const C = RAPIER.ColliderDesc, rnd = random(11), pts = makeRoad(), T = makeTerrain(pts), N = pts.length;
  const at = (i, off, dy = 0) => { const p = pts[Math.max(0, Math.min(N - 1, i))]; return [p.x + p.nx * off, p.y + dy, p.z + p.nz * off]; };
  const mesh = (pos, idx, mat, col) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
    g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); scene.add(m); return m;
  };

  // ---- 山 ----
  const x0 = Math.min(...pts.map((p) => p.x)) - REACH, z0 = Math.min(...pts.map((p) => p.z)) - REACH;
  const W = Math.ceil((Math.max(...pts.map((p) => p.x)) + REACH - x0) / CELL), H = Math.ceil((Math.max(...pts.map((p) => p.z)) + REACH - z0) / CELL);
  const cell = new Array((W + 1) * (H + 1)); // 使う点だけ計算する
  {
    const near = new Uint8Array((W + 1) * (H + 1)), R = Math.ceil(REACH / CELL);
    for (let k = 0; k < N; k += 8) {
      const ci = Math.round((pts[k].x - x0) / CELL), cj = Math.round((pts[k].z - z0) / CELL);
      for (let j = Math.max(0, cj - R); j <= Math.min(H, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(W, ci + R); i++) if ((i - ci) ** 2 + (j - cj) ** 2 <= R * R) near[j * (W + 1) + i] = 1;
    }
    const pos = [], col = [], idx = [], id = new Int32Array(near.length).fill(-1), c = new THREE.Color();
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const k = j * (W + 1) + i; if (!near[k]) continue;
      const x = x0 + i * CELL, z = z0 + j * CELL, t = T(x, z); cell[k] = t; id[k] = pos.length / 3; pos.push(x, t.h, z);
      c.setHex(t.e < 5 ? 0x8a8a5c : [0x5c9a46, 0x4f8c3f, 0x679f48][(rnd() * 3) | 0]); col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = id[j * (W + 1) + i], b = id[j * (W + 1) + i + 1], d = id[(j + 1) * (W + 1) + i], e = id[(j + 1) * (W + 1) + i + 1];
      if (a < 0 || b < 0 || d < 0 || e < 0) continue;
      idx.push(a, d, b, b, d, e);
    }
    mesh(pos, idx, flat(0xffffff, { vertexColors: true }), col);
    world.createCollider(C.trimesh(new Float32Array(pos), new Uint32Array(idx)).setFriction(1), fixed);
  }

  // ---- 道（路肩つきの帯）と白線・黄線 ----
  const strip = (cols, mat, solid) => { // cols: 点 i → [[横位置, 高さ], ...]
    const pos = [], idx = []; let w = 0;
    for (let i = 0; i < N; i++) { const c = cols(pts[i]); w = c.length; for (const [o, dy] of c) pos.push(...at(i, o, dy)); }
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
    const m = mesh(pos, idx, mat);
    if (solid) world.createCollider(C.trimesh(new Float32Array(pos), new Uint32Array(idx)).setFriction(1), fixed);
    return m;
  };
  strip((p) => [[p.hw + 2.6, -0.5], [p.hw + 0.8, -0.04], [p.hw, 0], [0, 0.02], [-p.hw, 0], [-p.hw - 0.8, -0.04], [-p.hw - 2.6, -0.5]], flat(0x7d7f78, { side: THREE.DoubleSide }), true);
  const paint = (c) => flat(c, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  strip((p) => [[p.hw, 0.02], [0, 0.035], [-p.hw, 0.02]], paint(0x55585f));                           // 舗装
  for (const s of [1, -1]) strip((p) => [[s * (p.hw - 0.35) + 0.075, 0.045], [s * (p.hw - 0.35) - 0.075, 0.045]], paint(0xf4f4f0)); // 外側線
  strip(() => [[0.08, 0.05], [-0.08, 0.05]], paint(0xf2b632));                                       // はみ出し禁止の黄線

  // ---- ガードレール（谷側）と石積み（山側） ----
  const rails = [], posts = [], walls = [], marks = [], solid = (x, y, z, th, hx, hy, hz) => world.createCollider(C.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(yawQ(th)).setFriction(0.15), fixed);
  for (let i = 2; i < N - 2; i++) for (const s of [1, -1]) {
    const p = pts[i], q = pts[i + 1], off = s * (p.hw + 0.9), [ax, , az] = at(i, off), [bx, , bz] = at(i + 1, s * (q.hw + 0.9));
    const x = (ax + bx) / 2, z = (az + bz) / 2, y = (p.y + q.y) / 2, len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az), pitch = Math.atan2(p.y - q.y, len);
    const [ox, , oz] = at(i, s * (p.hw + 10)), dy = T(ox, oz).h - p.y;
    if (dy < 0.6) {
      rails.push({ p: [x, y + 0.62, z], yaw, pitch, s: [1, 1, len * 1.03] }); posts.push({ p: [ax, p.y + 0.35, az], yaw });
      solid(x + p.nx * s * 0.2, y + 0.45, z + p.nz * s * 0.2, yaw, 0.25, 0.6, len / 2 + 0.05);
    } else {
      walls.push({ p: [x + p.nx * s * 0.5, y + 0.35, z + p.nz * s * 0.5], yaw, pitch, s: [1, 1, len * 1.03], c: rnd() < 0.5 ? 0xa7a59c : 0x97958d });
      solid(x + p.nx * s * 0.6, y + 0.4, z + p.nz * s * 0.6, yaw, 0.5, 0.7, len / 2 + 0.05);
    }
    if (i % 12 === 0) marks.push({ p: [ax - p.nx * s * 0.25, p.y + 0.45, az - p.nz * s * 0.25] });
  }
  scatter(new THREE.BoxGeometry(0.1, 0.34, 1), flat(0xe8ebee), rails, scene); scatter(new THREE.BoxGeometry(0.12, 0.8, 0.12), flat(0xb8bdc4), posts, scene);
  scatter(new THREE.BoxGeometry(0.9, 1.2, 1), flat(0xffffff), walls, scene);
  scatter(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5), flat(0xffffff), marks, scene);
  scatter(new THREE.BoxGeometry(0.13, 0.12, 0.13), new THREE.MeshBasicMaterial({ color: 0xff8a2f }), marks.map((m) => ({ p: [m.p[0], m.p[1] + 0.35, m.p[2]] })), scene);
  // 両端の車止め
  for (const [i, th] of [[1, pts[0].th], [N - 2, pts[N - 1].th]]) { const p = pts[i]; const b = box(22, 0.9, 0.4, 0xe8ebee, p.x, p.y + 0.45, p.z, scene); b.rotation.y = th; world.createCollider(C.cuboid(11, 1, 0.5).setTranslation(p.x, p.y + 0.6, p.z).setRotation(yawQ(th)), fixed); }

  // ---- 矢印板・カーブミラー・看板 ----
  const board = (() => { const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#f7d417'; g.fillRect(0, 0, 96, 64); g.strokeStyle = '#111'; g.lineWidth = 13; g.beginPath(); g.moveTo(34, 6); g.lineTo(62, 32); g.lineTo(34, 58); g.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const chevR = [], chevL = [];
  for (let i = 4; i < N - 4; i++) {
    const p = pts[i]; if (Math.abs(p.k) < 0.03 || i % 3) continue;
    const s = p.k > 0 ? -1 : 1, [x, y, z] = at(i, s * (p.hw + 1.7), 1.45); // 曲がりの外側
    // 下る人・上る人のそれぞれに向けて1枚ずつ
    for (const d of [-1, 1]) (p.k * d < 0 ? chevL : chevR).push({ p: [x, y, z], yaw: Math.atan2(Math.sin(p.th) * d - p.nx * s, Math.cos(p.th) * d - p.nz * s) });
  }
  // 曲がっていく向き（運転する人から見た左右）に矢印を向ける
  const chev = (flip) => { const g = new THREE.PlaneGeometry(1.1, 0.75), uv = g.attributes.uv; if (flip) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); return g; };
  const chevMat = new THREE.MeshBasicMaterial({ map: board });
  scatter(chev(true), chevMat, chevL, scene); scatter(chev(false), chevMat, chevR, scene);
  const labels = [], sign = (i, side, text, bg) => {
    const p = pts[i], [x, , z] = at(i, side * (p.hw + 3.4)), { grp, sprite } = signboard(text, bg); grp.position.set(x, Math.min(p.y, T(x, z).h + 0.2), z); grp.rotation.y = p.th + Math.PI; scene.add(grp);
    sprite.position.set(x, p.y + 8, z); scene.add(sprite); labels.push(sprite);
  };
  let last = '';
  pts.forEach((p, i) => { if (p.area !== last && i > 30 && i < N - 40) sign(i - 6, 1, p.area, /ヘアピン/.test(p.area) ? '#c4401d' : undefined); last = p.area; });
  sign(12, -1, '峠の駐車場', '#1f7a4a'); sign(N - 16, 1, 'ふもと', '#1f7a4a');
  for (let i = 10; i < N - 10; i++) { // ヘアピンの外側にカーブミラー
    const p = pts[i]; if (Math.abs(p.k) < 0.05 || Math.abs(pts[i - 1].k) >= 0.05) continue;
    const m = i + 8, q = pts[m], s = q.k > 0 ? -1 : 1, [x, , z] = at(m, s * (q.hw + 2.1)), y = q.y - 0.3;
    cyl(0.06, 3.4, 0xf08a24, 'y', x, y + 1.7, z, scene, 6);
    const face = new THREE.Group(); face.position.set(x, y + 3.2, z); face.rotation.y = Math.atan2(-q.nx * s, -q.nz * s); cyl(0.48, 0.06, 0xf08a24, 'z', 0, 0, 0, face, 14); cyl(0.41, 0.08, 0xbfe0f2, 'z', 0, 0, 0.01, face, 14); scene.add(face);
  }

  // ---- 木 ----
  const cedar = [], broad = [], trunks = [];
  for (let k = 0; k < 9000 && cedar.length + broad.length < 1700; k++) {
    const p = pts[(rnd() * N) | 0], a = rnd() * Math.PI * 2, r = 9 + rnd() * rnd() * 110, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, t = T(x, z);
    if (t.e < 4.5) continue;
    const s = 0.8 + rnd() * 0.9;
    if (rnd() < 0.7) cedar.push({ p: [x, t.h - 0.3, z], s: [s, s * 1.3, s], c: [0x2f7a45, 0x2a6b3d, 0x37864a][(rnd() * 3) | 0] });
    else { broad.push({ p: [x, t.h + 3.4 * s, z], s: [s * 1.7, s * 1.9, s * 1.7], yaw: rnd() * 6, c: [0x5fae4a, 0x74b84e, 0x4c9a45, 0xc98a3a][(rnd() * 4) | 0] }); }
    trunks.push({ p: [x, t.h, z], s: [s, s, s] });
    if (t.e < 22) world.createCollider(C.cylinder(3, 0.3 * s).setTranslation(x, t.h + 3, z), fixed);
  }
  scatter(new THREE.ConeGeometry(2, 7.5, 6).translate(0, 5, 0), flat(0xffffff), cedar, scene);
  scatter(new THREE.IcosahedronGeometry(1.3, 0), flat(0xffffff), broad, scene);
  scatter(new THREE.CylinderGeometry(0.22, 0.3, 3.4, 5).translate(0, 1.4, 0), flat(0x6d4a30), trunks, scene);
  // 遠くの山
  const far = [];
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r = 1000 + rnd() * 250; far.push({ p: [Math.cos(a) * r, 40, Math.sin(a) * r], yaw: rnd() * 6, s: [170 + rnd() * 140, 200 + rnd() * 190, 170 + rnd() * 140], c: [0x7fa3b8, 0x8bb0c0, 0x7497ae][i % 3] }); }
  scatter(new THREE.ConeGeometry(1.3, 1.6, 6), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, fog: false }), far, scene);
  const base = new THREE.Mesh(new THREE.CircleGeometry(1500, 40), flat(0x5c8f52)); base.rotation.x = -Math.PI / 2; base.position.y = -40; scene.add(base);
  const clouds = addClouds(scene, rnd, [1400, 1600], 330);
  // 休憩所
  {
    const p = pts[16], [x, , z] = at(16, p.hw + 7), g = new THREE.Group(); g.position.set(x, p.y - 0.5, z); g.rotation.y = p.th - Math.PI / 2;
    box(11, 3.4, 5.5, 0xf0e6d2, 0, 1.7, 0, g); box(12, 0.35, 6.6, 0x7a4a34, 0, 3.55, 0, g); box(6, 2, 0.1, 0x7fc8ff, 0, 1.6, 2.8, g); scene.add(g);
    world.createCollider(C.cuboid(5.5, 2, 2.75).setTranslation(x, p.y + 1.5, z).setRotation(yawQ(p.th - Math.PI / 2)), fixed);
  }

  // ---- 計測（駐車場の出口から、反対側の駐車場の入口まで。上りも下りも） ----
  const A = 32, B = N - 33; // 計測線
  for (const [i, c] of [[A, 0xffffff], [B, 0xffd23f]]) { const p = pts[i], m = box(p.hw * 2 - 0.8, 0.02, 0.5, c, p.x, p.y + 0.06, p.z, scene); m.rotation.y = p.th; }
  let near = 0, run = null, from = null;
  const locate = (x, z) => { // 近くから探し、離れていたら全体から
    let b = 1e9, bi = near;
    for (let i = Math.max(0, near - 12); i <= Math.min(N - 1, near + 12); i++) { const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (d < b) { b = d; bi = i; } }
    if (b > 400) for (let i = 0; i < N; i++) { const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (d < b) { b = d; bi = i; } }
    near = bi; return Math.sqrt(b);
  };
  const keyOf = (dir) => `driving-pass-${dir}-${vehicle()}`;
  const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  let status = '';
  const pose = (i, back) => { const p = pts[i]; const o = back ? -1.8 : 1.8; return { x: p.x + p.nx * o, y: p.y + 0.05, z: p.z + p.nz * o, th: p.th + (back ? Math.PI : 0) }; };
  return {
    pts, at, start: pose(10), fog: [160, 900], far: 2200, sky: 0x86cdf5,
    areaAt(x, z) { locate(x, z); return pts[near].area; },
    offRoad(x, z) { const d = locate(x, z); return d > pts[near].hw + 0.8; },
    lost: (x, y, z) => { const d = locate(x, z); return d > 60 || y < pts[near].y - 45; },
    recover(x, z, th) { locate(x, z); const i = Math.max(4, Math.min(N - 5, near)); run = null; from = null; status = ''; return pose(i, Math.cos(th - pts[i].th) < 0); },
    setView(v) { labels.forEach((l) => (l.visible = v === 2)); clouds.forEach((c) => (c.visible = v !== 2)); },
    reset() { run = null; from = null; status = ''; },
    status: () => status,
    step(dt, car) {
      locate(car.x, car.z);
      const zone = near < A ? 'top' : near > B ? 'bottom' : 'road';
      if (zone !== 'road') {
        if (run && run.from !== zone) {
          const dir = run.from === 'top' ? 'down' : 'up', best = +localStorage.getItem(keyOf(dir)) || 0, name = dir === 'down' ? '下り' : '上り';
          if (!best || run.t < best) { localStorage.setItem(keyOf(dir), run.t.toFixed(2)); say(`${name} ${fmt(run.t)}　${best ? '自己ベスト更新！' : '初完走！'}`, 6000); } else say(`${name} ${fmt(run.t)}（ベスト ${fmt(best)}）`, 6000);
        }
        run = null; from = zone; status = '';
      } else if (from) { run = { from, t: 0 }; from = null; say(run.from === 'top' ? '下り 計測スタート' : '上り 計測スタート', 1500); }
      if (run) { run.t += dt; status = `⏱ ${fmt(run.t)}`; }
    },
    sync() {},
  };
}
