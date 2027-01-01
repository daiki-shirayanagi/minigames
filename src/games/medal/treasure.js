// カギが全部そろった時の演出（見た目の側）。台の動きは cascade.js、文字は TreasureShow.svelte。
//   集まったカギが台の上で1本の大きなカギになって回る → 台がせり上がって傾き、滝になる → 滝が左右に割れて、奥の扉が開く → 財宝があふれる
// 財宝の枚数は払い出しそのもの。まだ渡していない枚数は owed で、途中で閉じても失わないよう engine.js が保存する。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { C, rampPose } from './physics.js';
import { DECK_Z0, LIFT, SHOW, ease } from './cascade.js';
import { JEWELS } from './jewels.js';
import { PAL, canvasTex, gatePath, gemGeometry, gemMaterial, planarUV, star } from './theme.js';
import { mergeStatic } from './merge.js';

const DOOR = { half: 2.15, h: 2.45, sill: -2.86 };    // 扉の大きさと、台の上面から見た敷居の高さ
const FLY = 150, HEAP = 260, GEMS = ['ruby', 'sapphire', 'topaz', 'green', 'purple'], GEM_N = 9;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v) => Math.max(0, Math.min(1, v));

// ctx: { scene, camera, sim, M, coinGeo, burst(), audio(), keys: カギの本数, jackpot, pay(枚数), show(状態), onEnd() }
export function createTreasure(ctx) {
  const { scene, camera, sim, M, burst, jackpot } = ctx, cas = sim.cascade;
  const W = C.halfW, E = C.stageEdge, len = E - DECK_Z0;
  const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const shine = (o) => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, ...o });

  // ---------- せり上がる台 ----------
  // deck: 傾く床。原点は前の縁 / base: 床の下の箱。正面に扉がある
  const deck = new THREE.Group(), base = new THREE.Group();
  {
    planarUV(add(box(W * 2 - 0.02, 0.2, len), M.carpet, 0, -0.094, -len / 2, deck), 1.5);
    const r = rampPose(), ramp = add(box(W * 2 - 0.02, r.hy * 2, r.hz * 2), M.carpet, 0, r.y + 0.006, r.z - E, deck);
    ramp.rotation.x = r.angle; planarUV(ramp, 1.5);
    add(new RoundedBoxGeometry(W * 2, 0.34, 0.22, 3, 0.05), M.trim, 0, C.rampH - 0.16, -0.06, deck);
    for (const s of [-1, 1]) {
      add(box(0.06, 1.2, len), M.glass, s * (W - 0.01), 0.6, -len / 2, deck);
      add(box(0.12, 0.12, len), M.trim, s * (W - 0.01), 1.2, -len / 2, deck);
      add(box(0.12, 0.3, len), M.trim, s * (W - 0.03), -0.05, -len / 2, deck);
      add(box(0.12, 1.3, 0.12), M.trim, s * (W - 0.01), 0.6, -0.1, deck);
    }
    add(box(W * 2, 0.3, 0.12), M.trim, 0, -0.05, -len, deck);
  }
  const H = 3.5, FACE = -0.09; // 箱の高さと、正面の壁の z
  {
    for (const s of [-1, 1]) add(box(0.06, H, len - 0.2), M.lattice, s * (W - 0.05), -H / 2 - 0.2, -len / 2 - 0.05, base);
    add(box(W * 2 - 0.1, 0.06, len - 0.2), M.dark, 0, -0.24, -len / 2 - 0.05, base);
    add(box(W * 2 - 0.1, H, 0.06), M.dark, 0, -H / 2 - 0.2, -len + 0.08, base);
    // 扉の形に抜いた石の壁
    const wall = new THREE.Shape();
    wall.moveTo(-W + 0.02, -H - 0.2); wall.lineTo(W - 0.02, -H - 0.2); wall.lineTo(W - 0.02, -0.2); wall.lineTo(-W + 0.02, -0.2); wall.closePath();
    const hole = new THREE.Path(), up = (p) => p.getPoints(20).map((v) => new THREE.Vector2(v.x, v.y + DOOR.sill));
    gatePath(hole, DOOR.half, DOOR.h);
    wall.holes.push(new THREE.Path(up(hole)));
    const g = new THREE.ShapeGeometry(wall, 20), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.4 + 0.5, p.getY(i) / 3.4);
    const stone = canvasTex(512, (c, s) => {
      c.fillStyle = PAL.lapisDark; c.fillRect(0, 0, s, s);
      const rows = 6, h = s / rows;
      for (let y = 0; y < rows; y++) for (let x = -1; x < 4; x++) {
        const w = s / 3, x0 = x * w + (y % 2 ? w / 2 : 0), v = ((x + 3) % 3) * 7 + y * 5;
        c.fillStyle = PAL.lapis; c.globalAlpha = 0.55 + (v % 5) * 0.09; c.fillRect(x0 + 4, y * h + 4, w - 8, h - 8);
        c.globalAlpha = 0.25; c.fillStyle = '#fff'; c.fillRect(x0 + 4, y * h + 4, w - 8, 5);
        c.globalAlpha = 1;
      }
    }, { repeat: [1, 1] });
    add(g, new THREE.MeshStandardMaterial({ map: stone, roughness: 0.75, metalness: 0.1 }), 0, 0, FACE, base);
    // 扉をふちどる金のアーチと、両わきの柱
    const line = new THREE.Shape(); gatePath(line, DOOR.half + 0.06, DOOR.h + 0.06);
    const arch = new THREE.CatmullRomCurve3(line.getPoints(24).map((v) => new THREE.Vector3(v.x, v.y + DOOR.sill, FACE + 0.04)), false, 'catmullrom', 0.1);
    add(new THREE.TubeGeometry(arch, 120, 0.1, 10), M.trim, 0, 0, 0, base);
    for (const s of [-1, 1]) for (const x of [2.95, 4.75]) {
      add(new THREE.CylinderGeometry(0.17, 0.2, 2.6, 20), M.trim, s * x, -1.6, FACE - 0.02, base);
      add(gemGeometry(0.24, false), M.turquoise, s * x, -0.5, FACE + 0.1, base);
    }
  }
  // 扉の奥の宝物庫: 光る部屋、メダルの山、宝箱
  const vault = new THREE.Group();
  base.add(vault);
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffb52e', side: THREE.BackSide, fog: false });
  {
    const d = 3.6, back = canvasTex(256, (c, s) => {
      const grd = c.createRadialGradient(s / 2, s * 0.55, 0, s / 2, s * 0.55, s * 0.62);
      grd.addColorStop(0, '#fffbe0'); grd.addColorStop(0.35, '#ffd65a'); grd.addColorStop(1, '#a8480a');
      c.fillStyle = grd; c.fillRect(0, 0, s, s);
    });
    glowMat.map = back;
    add(box(DOOR.half * 2 + 0.6, DOOR.h + 0.2, d), glowMat, 0, DOOR.sill + DOOR.h / 2, FACE - 0.1 - d / 2, vault);
    const heap = new THREE.InstancedMesh(ctx.coinGeo, [M.gold, M.face, M.face], HEAP), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < HEAP; i++) {
      const x = rnd(-DOOR.half, DOOR.half), z = rnd(0.45, d - 0.3), top = 0.12 + (z / d) * 1.15 + Math.cos(x * 1.9) * 0.22;
      q.setFromEuler(new THREE.Euler(rnd(0, 0.9), rnd(0, 6), rnd(-0.4, 0.4)));
      heap.setMatrixAt(i, m.compose(new THREE.Vector3(x, DOOR.sill + Math.max(0.08, top * Math.sqrt(Math.random())), FACE - 0.1 - z), q, one));
    }
    heap.frustumCulled = false;
    vault.add(heap);
    const wood = new THREE.MeshStandardMaterial({ color: '#8a3b16', roughness: 0.55, metalness: 0.1 });
    for (const [x, z, s, turn] of [[-1.3, 1.5, 0.95, 0.35], [1.35, 1.7, 0.85, -0.4]]) {
      const chest = new THREE.Group();
      add(new RoundedBoxGeometry(1.3, 0.7, 0.85, 2, 0.06), wood, 0, 0.35, 0, chest);
      const lid = add(new THREE.CylinderGeometry(0.43, 0.43, 1.3, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood, 0, 0.95, -0.55, chest); lid.rotation.x = -1.1;
      for (const k of [-0.5, 0, 0.5]) add(box(0.12, 0.74, 0.9), M.trim, k, 0.36, 0, chest);
      for (let i = 0; i < 9; i++) { const c = add(ctx.coinGeo, M.gold, rnd(-0.45, 0.45), 0.74 + rnd(0, 0.16), rnd(-0.2, 0.3), chest); c.rotation.set(rnd(-0.8, 0.8), 0, rnd(-0.8, 0.8)); c.scale.setScalar(0.7); }
      chest.position.set(x, DOOR.sill + 0.5, FACE - 0.1 - z); chest.rotation.y = turn; chest.scale.setScalar(s);
      vault.add(chest);
    }
    GEMS.forEach((k, i) => { add(gemGeometry(0.34, false), gemMaterial(JEWELS[k].color, true), -1.7 + i * 0.85, DOOR.sill + 0.5 + (i % 2) * 0.25, FACE - 0.75 - (i % 2) * 0.3, vault); });
  }
  // 左右へ引っこむ扉。真ん中に鍵穴の紋章がある
  const doorMap = canvasTex(1024, (c, s) => {
    const grd = c.createLinearGradient(0, 0, 0, s); grd.addColorStop(0, '#f3c65a'); grd.addColorStop(1, '#8f5a12');
    c.fillStyle = PAL.sign; c.fillRect(0, 0, s, s);
    c.strokeStyle = grd; c.lineWidth = 20;
    for (const x of [0, s / 2]) c.strokeRect(x + 26, 26, s / 2 - 52, s - 52);
    c.lineWidth = 6;
    for (let y = 90; y < s; y += 140) for (let x = 64; x < s; x += 128) { star(c, x, y, 46, 30, 8); c.stroke(); star(c, x, y, 15, 7, 8); c.fillStyle = grd; c.fill(); }
    c.beginPath(); c.arc(s / 2, s * 0.56, 190, 0, 7); c.fillStyle = grd; c.fill();
    c.beginPath(); c.arc(s / 2, s * 0.56, 150, 0, 7); c.fillStyle = PAL.lapisDark; c.fill(); c.lineWidth = 8; c.stroke();
    c.fillStyle = '#fff3b0'; c.shadowColor = '#ffc93a'; c.shadowBlur = 40;
    c.beginPath(); c.arc(s / 2, s * 0.52, 46, 0, 7); c.fill();
    c.beginPath(); c.moveTo(s / 2 - 20, s * 0.53); c.lineTo(s / 2 + 20, s * 0.53); c.lineTo(s / 2 + 44, s * 0.66); c.lineTo(s / 2 - 44, s * 0.66); c.fill();
  });
  const leafMat = new THREE.MeshStandardMaterial({ map: doorMap, roughness: 0.4, metalness: 0.35, emissive: '#ffffff', emissiveMap: doorMap, emissiveIntensity: 0.12 });
  const leaves = [-1, 1].map((s) => {
    const w = DOOR.half + 0.12, g = new THREE.PlaneGeometry(w, DOOR.h + 0.2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (s > 0 ? 0.5 : 0));
    return { s, w, m: add(g, leafMat, 0, DOOR.sill + DOOR.h / 2, FACE - 0.05, base) };
  });
  // 扉のすき間からもれる光
  const ray = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const rayMap = canvasTex(64, (c, w, h) => {
    const a = c.createLinearGradient(0, h, 0, 0); a.addColorStop(0, 'rgba(255,255,255,.9)'); a.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = a; c.beginPath(); c.moveTo(w * 0.4, h); c.lineTo(0, 0); c.lineTo(w, 0); c.lineTo(w * 0.6, h); c.fill();
  }, { h: 256 });
  const rays = Array.from({ length: 9 }, (_, i) => { const m = add(ray, shine({ map: rayMap, color: i % 2 ? '#ffe28a' : '#ffb52e' }), 0, DOOR.sill + 1.1, 0.15 + i * 0.01, base); m.rotation.z = -(i - 4) * 0.36; return m; });
  const halo = add(new THREE.PlaneGeometry(1, 1), shine({ color: '#ffc040', map: canvasTex(128, (c, s) => {
    const a = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); a.addColorStop(0, 'rgba(255,255,255,.9)'); a.addColorStop(0.4, 'rgba(255,255,255,.3)'); a.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = a; c.fillRect(0, 0, s, s);
  }) }), 0, DOOR.sill + 1.2, 0.12, base);

  // 滝の光の幕。落ちるメダルの量で濃くなり、扉が開く時に左右へ割れる
  const fallMap = canvasTex(512, (c, w, h) => {
    for (let i = 0; i < 340; i++) {
      const x = Math.random() * w, y = Math.random() * h, l = rnd(40, 200), a = rnd(0.15, 0.75);
      for (const dy of [0, -h]) {
        const grd = c.createLinearGradient(0, y + dy, 0, y + dy + l); grd.addColorStop(0, 'rgba(255,214,90,0)'); grd.addColorStop(0.7, `rgba(255,206,80,${a})`); grd.addColorStop(1, 'rgba(255,255,230,0)');
        c.fillStyle = grd; c.fillRect(x, y + dy, rnd(2, 11), l);
      }
    }
  }, { repeat: [1, 1] });
  const sheets = [-1, 1].map((s) => {
    // 縁から前へ飛び出して落ちる曲面
    const g = new THREE.PlaneGeometry(W - 0.1, 1, 1, 14), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const u = 0.5 - p.getY(i); p.setXYZ(i, p.getX(i) + (W - 0.1) / 2, 0.25 - u * u * 4.6, 0.1 + u * 1.5); uv.setX(i, uv.getX(i) * 0.5 + (s > 0 ? 0.5 : 0)); }
    const m = add(g, shine({ map: fallMap, color: '#ffc23a' }), 0, 0, 0, base); m.userData.s = s;
    return m;
  });

  // ---------- 集まるカギ ----------
  const keyMat = new THREE.MeshStandardMaterial({ color: '#ffcf5e', metalness: 0.9, roughness: 0.22, emissive: '#b06a08', emissiveIntensity: 0.55 });
  function keyModel() {
    const g = new THREE.Group();
    add(new THREE.TorusGeometry(0.42, 0.1, 12, 36), keyMat, 0, 1.25, 0, g);
    for (const a of [0, 1, 2]) add(new THREE.SphereGeometry(0.13, 14, 10), keyMat, Math.cos((a * Math.PI) / 2) * 0.5, 1.25 + Math.sin((a * Math.PI) / 2) * 0.5, 0, g);
    add(gemGeometry(0.2, false), M.ruby, 0, 1.25, 0, g);
    add(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 16), keyMat, 0, -0.1, 0, g);
    add(new THREE.TorusGeometry(0.13, 0.05, 8, 20).rotateX(Math.PI / 2), keyMat, 0, 0.7, 0, g);
    for (const [y, w] of [[-0.95, 0.5], [-0.7, 0.34], [-0.45, 0.45]]) add(box(w, 0.14, 0.12), keyMat, w / 2, y, 0, g);
    mergeStatic(g);
    return g;
  }
  const big = keyModel(), small = Array.from({ length: ctx.keys }, () => { const k = big.clone(); scene.add(k); return k; });
  scene.add(big);

  // ---------- あふれ出る財宝 ----------
  const fly = new THREE.InstancedMesh(ctx.coinGeo, [M.gold, M.face, M.face], FLY);
  const flyGems = GEMS.map((k) => new THREE.InstancedMesh(gemGeometry(0.3, false), gemMaterial(JEWELS[k].color, true), GEM_N));
  const items = [...Array.from({ length: FLY }, (_, i) => ({ im: fly, i })), ...flyGems.flatMap((im) => Array.from({ length: GEM_N }, (_, i) => ({ im, i })))]
    .map((o) => ({ ...o, on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0 })).sort(() => Math.random() - 0.5);
  for (const im of [fly, ...flyGems]) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), none = new THREE.Matrix4().makeScale(0, 0, 0);
  let spawn = 0, next = 0;
  function spout(dt, rate) {
    for (spawn += rate * dt; spawn >= 1; spawn--) {
      const o = items[next++ % items.length];
      if (o.on) continue;
      o.on = true; o.p.set(rnd(-1.5, 1.5), LIFT + DOOR.sill + rnd(0.5, 1.5), E - rnd(0.3, 1)); o.v.set(o.p.x * 1.1 + rnd(-1.6, 1.6), rnd(3, 9), rnd(2.2, 5)); o.r.set(rnd(0, 6), rnd(0, 6), 0); o.w = rnd(5, 14);
    }
  }
  function updateFly(dt) {
    for (const o of items) {
      if (!o.on) { o.im.setMatrixAt(o.i, none); continue; }
      o.v.y -= 20 * dt; o.p.addScaledVector(o.v, dt); o.r.x += o.w * dt; o.r.y += o.w * 0.4 * dt;
      if (o.p.y < -2) { o.on = false; burst(o.p.x, -0.4, o.p.z, 1, '#ffd23f', 2, 3); }
      o.im.setMatrixAt(o.i, m4.compose(o.p, q.setFromEuler(o.r), one));
    }
    for (const im of [fly, ...flyGems]) im.instanceMatrix.needsUpdate = true;
  }

  mergeStatic(deck); mergeStatic(base, [vault, ...leaves.map((l) => l.m)]); mergeStatic(vault);
  scene.add(deck, base);

  // ---------- 進行 ----------
  let owed = 0, n = 0, count = 0, lootT = 0, T = 0, near = 0, veil = 0, flow = 0, fell = 0, clock = 0, pourT = 0, told = '', hit = false;
  const tell = () => {
    const s = cas.phase && { phase: cas.phase, n, count, fell: cas.fell, done: !owed }, k = JSON.stringify(s);
    if (k !== told) { told = k; ctx.show(s || null); }
  };
  function hide() { for (const o of [deck, base, big, fly, ...small, ...flyGems]) o.visible = false; for (const o of items) o.on = false; }
  hide();

  function updateKeys() {
    const t = cas.t, join = ease((t - 1.1) / 0.7), cy = 5.4, cz = 6;
    small.forEach((k, i) => {
      const a = (i / small.length) * Math.PI * 2 + t * (1.6 + join * 5), r = (3.9 - ease(t / 1) * 0.5) * (1 - join);
      k.visible = join < 1;
      k.position.set(Math.cos(a) * r, cy + Math.sin(a) * r * 0.75 + (1 - ease(t / 0.7)) * 7, cz);
      k.rotation.set(0, Math.sin(t * 3 + i) * 0.9, 0); k.scale.setScalar(1.15);
    });
    if (join === 1 && !hit) {
      hit = true;
      ctx.audio()?.boom(); ctx.audio()?.shimmer(); jackpot.quake(0.4);
      jackpot.ring(0, cy, cz, '#ffe28a', 9, 0.8);
      burst(0, cy, cz, 90, '#ffd23f', 8, 3); burst(0, cy, cz, 30, '#ffffff', 5, 2);
    }
    // 大きなカギが差しこまれて、かちりと回る
    const turn = ease((t - 2.35) / 0.4), out = ease((t - SHOW.keys) / 0.35);
    big.visible = hit && out < 1;
    big.position.set(0, cy - 0.3 - ease((t - 1.95) / 0.3) * 0.7, cz);
    big.rotation.set(0, turn * Math.PI, 0); big.scale.setScalar(2.3 * (1 + 0.25 * (1 - ease((t - 1.8) / 0.3))) * (1 - out));
    if (turn === 1 && !big.userData.rang) {
      big.userData.rang = true;
      ctx.audio()?.clink(10, 0.6); ctx.audio()?.key(true); jackpot.quake(0.3); navigator.vibrate?.([40, 40, 90]);
      for (let i = 0; i < 3; i++) jackpot.ring(0, 0.8 + i * 0.2, 4.5, i % 2 ? '#fff4c0' : '#ffc040', 8 + i * 4, 0.9 + i * 0.3, true);
    }
  }

  // 場面が替わった時の音と光。engine.js の hooks.cascade から呼ばれる
  function enter(phase) {
    const a = ctx.audio();
    if (phase === 'keys') { hit = big.userData.rang = false; fell = 0; a?.bonus(true); }
    else if (phase === 'part') { a?.door(); a?.rumble(SHOW.part); }
    else if (phase === 'rise') {
      deck.visible = base.visible = true;
      a?.rumble(SHOW.rise + 0.3); navigator.vibrate?.(200);
      for (const s of [-1, 1]) for (const i of [0, 1]) jackpot.jet(s * (W + 0.2), -0.2, E - i * 4, i ? '#fff4c0' : '#ffb52e', 7, 0.5, 1.8, i * 0.2);
    } else if (phase === 'fall') { a?.boom(); jackpot.quake(0.5); a?.drumroll(1.4); }
    else if (phase === 'door') { a?.rumble(SHOW.door); a?.shimmer(); }
    else if (phase === 'loot') {
      lootT = 0; count = 0; T = Math.max(2.6, Math.min(5.5, 2.2 + n / 130));
      a?.boom(); a?.jackpotHit(true); jackpot.quake(0.5); navigator.vibrate?.([80, 40, 80, 40, 200]);
      for (const c of ['#ffd23f', '#fff4c0', '#ff8a3a', '#6fd8ff']) burst(0, 1.6, E + 0.3, 55, c, 9, 4);
      jackpot.ring(0, 1.6, E + 0.3, '#ffe28a', 12, 0.9);
    } else if (phase === 'back') a?.rumble(SHOW.back - 0.4);
    else if (!phase) { hide(); a?.land?.(8, 0.7); ctx.onEnd(); }
    tell();
  }

  function update(dt) {
    if (cas.paused) return;
    clock += dt;
    const { phase } = cas, on = !!phase, show = phase === 'door' || phase === 'loot';
    // 滝の間は少し寄り、扉が開く時に正面まで寄る
    near += ((show ? 1 : phase === 'fall' ? 0.42 : 0) - near) * Math.min(1, dt * (show ? 2.2 : phase === 'fall' ? 1.2 : 3));
    veil += ((on && phase !== 'back' && phase !== 'join' ? 1 : 0) - veil) * Math.min(1, dt * 4);
    jackpot.veil = veil;
    if (!on) return;
    updateKeysIfNeeded();
    deck.position.set(0, sim.smooth('lift'), E); deck.rotation.x = sim.smooth('tilt');
    base.position.set(0, sim.smooth('lift'), E);

    // 滝
    const d = cas.fell - fell; fell = cas.fell;
    flow = Math.max(0, Math.min(1.2, flow + d * 0.06)) * Math.exp(-dt * (show ? 0.25 : 0.7));
    const split = ease(cas.door * 1.6), vis = phase === 'fall' || show ? flow : 0;
    fallMap.offset.y = clock * 1.9;
    for (const m of sheets) { m.visible = vis > 0.02; m.material.opacity = Math.min(1, vis * 1.3); m.scale.x = m.userData.s * (1 - split * 0.52); m.position.x = m.userData.s * split * (W - 0.1) * 0.52; }
    if (phase === 'fall' && vis > 0.05) {
      if (Math.random() < vis) burst(rnd(-W, W), LIFT + 0.3, E + 0.1, 1, '#fff4c0', 1.5, 0.5);
      burst(rnd(-W, W), -0.6, E + rnd(0.6, 1.8), 2, '#ffd23f', 3, 3.5);
      if ((pourT -= dt) <= 0) { pourT = 0.5; ctx.audio()?.pour(0.6); }
      jackpot.quake(0.06 * vis);
    }
    if (phase === 'rise') { jackpot.quake(0.14); burst(rnd(-W, W), 0.3, E + 0.2, 2, '#e0b070', 2.5, 1); }

    // 扉
    const o = cas.door;
    for (const { s, w, m } of leaves) m.position.x = s * (w / 2 - 0.02 + o * (DOOR.half + 0.1)) + (phase === 'door' && o === 0 ? Math.sin(clock * 60) * 0.015 : 0);
    leafMat.emissiveIntensity = 0.12 + (phase === 'fall' ? 0.1 : 0) + (phase === 'door' ? 0.5 * (1 - o) : 0);
    const pulse = 0.85 + Math.sin(clock * 5) * 0.15;
    rays.forEach((m, i) => { m.visible = o > 0.01; m.material.opacity = o * pulse * 0.34 * (0.7 + Math.sin(clock * 2 + i * 2) * 0.3); m.scale.set(1.5, 4.5 + Math.sin(clock * 1.7 + i) * 0.8, 1); });
    halo.visible = o > 0.01; halo.material.opacity = o * 0.4 * pulse; halo.scale.set(8 * (0.3 + o * 0.7), 6, 1);
    vault.visible = o > 0;

    if (phase === 'loot') {
      lootT += dt;
      const want = Math.min(n, Math.ceil(n * clamp(lootT / (T - 1)))), k = want - count;
      if (k > 0) { count = want; owed = n - count; ctx.pay(k); }
      if (lootT < T - 0.8) {
        spout(dt, 75); jackpot.quake(0.07);
        if ((pourT -= dt) <= 0) { pourT = 0.4; ctx.audio()?.pour(0.5); }
      }
      if (lootT > T + 0.9) cas.loot = false;
    }
    fly.visible = phase === 'loot' || phase === 'back'; for (const g of flyGems) g.visible = fly.visible;
    if (fly.visible) updateFly(dt);
    tell();
  }
  // カギは、part に入ってからも消えきるまで動かす
  let keyT = 0;
  function updateKeysIfNeeded() {
    if (cas.phase === 'keys') { keyT = cas.t; updateKeys(); } else if (big.visible) { big.scale.multiplyScalar(0.8); if (big.scale.x < 0.1) big.visible = false; }
    else for (const k of small) k.visible = false;
  }

  const eye = new THREE.Vector3(), at = new THREE.Vector3(), aim = new THREE.Vector3(0, 1.5, E);
  return {
    get owed() { return owed; }, // まだ渡していない財宝の枚数
    start(count) { if (!cas.start()) return false; n = owed = count; return true; },
    enter, update,
    // 扉が開く時は、正面の低い所まで寄る。カメラを決めた後に呼ぶ
    pose(target) {
      if (near < 0.002) return;
      const k = ease(near), tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), d = Math.max(4.9 / (tan * camera.aspect), 5.2 / tan);
      eye.set(0, 1.5 + d * 0.3, E + d * 0.95);
      camera.position.lerp(eye, k);
      camera.lookAt(at.copy(target).lerp(aim, k));
    },
  };
}
