// オーロラ氷山の3D。進行（game.js）の知らせを受けて、ボール、光、カメラを動かす。
//   手前から、回る城のゲートとレール（1段目）、傾く流氷（2段目）、回る皿（3段目）。形は parts.js、UP の演出は climb.js
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { canvasTex } from '../../medal/theme.js';
import { createVendor } from '../vendor.js';
import { SHAPES, BALL, heightAt } from './table.js';
import { GATE, railHeight } from './gate.js';
import { FLOE } from './floe.js';
import { START } from './game.js';
import { createClimb } from './climb.js';
import { TAU, rnd, clamp, smooth, COLOR, colorOf, labelTex, iceWall, penguin, skyMat, seaMat, castle, gateSign, railGeometry, floeHalf, plateTex } from './parts.js';

const POS = { t1: [0, 0, 0], t2: [0, 3.5, 3.1], t3: [0, 6.5, -4.1], rush: [0, 13, 0] }; // 各段のまん中
const SEA = -4.4, CUP = 0.42;  // 海面 / 穴の深さ
const RING_TILT = 1.0;         // ラッシュの輪を手前に傾ける角度

export function createScene(canvas, G) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const maxPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(maxPR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#0a1c3c', 60, 170);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400), target = new THREE.Vector3();

  scene.add(new THREE.HemisphereLight('#bfe3ff', '#16406e', 0.8));
  const moon = new THREE.DirectionalLight('#eaf4ff', 1.7);
  moon.position.set(-11, 26, 10); moon.castShadow = true;
  moon.shadow.mapSize.set(1536, 1536); moon.shadow.normalBias = 0.04;
  Object.assign(moon.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 4, far: 60 });
  const glow = new THREE.PointLight('#4dffc0', 0, 40, 1.4);
  glow.position.set(0, 12, 4);
  scene.add(moon, glow);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), skyMat());
  const sea = new THREE.Mesh(new THREE.CircleGeometry(190, 64).rotateX(-Math.PI / 2), seaMat());
  sea.position.y = SEA;
  scene.add(sky, sea);

  // ---------- 氷山 ----------
  const ice = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.22, metalness: 0.05, emissive: '#0c3f74', emissiveIntensity: 0.35 });
  const snow = new THREE.MeshStandardMaterial({ color: '#9ccdec', roughness: 0.28, emissive: '#0d3f7a', emissiveIntensity: 0.22, side: THREE.DoubleSide });
  const rail = new THREE.MeshStandardMaterial({ color: '#d8f3ff', roughness: 0.15, emissive: '#58b8f0', emissiveIntensity: 0.35 });
  const shaded = (geo, mat, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  // まわりの流氷
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, TAU), d = rnd(16, 58), s = rnd(0.7, 2.6), m = shaded(iceWall(s * 1.15, s * 0.95, 0, 0.55, 1, 9, 0.25), ice);
    const top = shaded(new THREE.CircleGeometry(s * 0.95, 9).rotateX(-Math.PI / 2), snow, m); top.position.y = 0.55;
    m.position.set(Math.cos(a) * d, SEA - 0.1, Math.sin(a) * d); m.castShadow = false;
  }

  const own = (m, o) => { const c = m.clone(); for (const k in o) c[k]?.isColor ? c[k].set(o[k]) : (c[k] = o[k]); return c; };
  // 段ごとに、home ボールの座標の親 / disc 回る部分 / cups 穴（o ボールが落ちる場所、mat 光らせる材質、rest 落ちた時の高さ）
  const tiers = {};

  // ---------- 1段目: 回る城のゲートと、手前のレール ----------
  shaded(iceWall(11.2, 9.6, SEA - 0.6, -0.7, 4, 36, 0.8), ice);
  const shore = shaded(new THREE.RingGeometry(5.5, 9.75, 72).rotateX(-Math.PI / 2), own(snow, { color: '#3f86bd' })); shore.position.y = -0.7;
  {
    const g = new THREE.Group(), disc = new THREE.Group(); g.add(disc); scene.add(g);
    const floor = shaded(new THREE.RingGeometry(6.2, GATE.Rf + 0.02, 72).rotateX(-Math.PI / 2), own(snow, { color: '#2a5f98' }), disc); floor.receiveShadow = true;
    const skirt = shaded(new THREE.CylinderGeometry(GATE.Rf, GATE.Rf, 0.7, 72, 1, true).translate(0, -0.35, 0), rail, disc); skirt.castShadow = false;
    const roof = shaded(new THREE.RingGeometry(6.2, GATE.Rf - 0.5, 72).rotateX(-Math.PI / 2), own(snow, { color: '#8fc6ea' }), disc); roof.position.y = 1.42;
    const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, emissive: '#0c3f74', emissiveIntensity: 0.3 });
    const silver = own(stone, { roughness: 0.22, metalness: 0.45, emissive: '#5a6f92', emissiveIntensity: 0.35 });
    const geo = { up: castle(true), out: castle(false) }, sign = {};
    const cups = G.HOLES.t1.map((h, i) => {
      const a = (i / G.HOLES.t1.length) * TAU, up = h.t === 'up', o = new THREE.Group(), gate = new THREE.Group();
      gate.position.set(Math.cos(a) * GATE.Rf, 0, Math.sin(a) * GATE.Rf); gate.rotation.y = Math.PI / 2 - a; disc.add(gate);
      shaded(up ? geo.up : geo.out, up ? silver : stone, gate);
      const tex = (sign[h.t] ??= gateSign(h)), mat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.5, side: THREE.DoubleSide });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(up ? 1.75 : 1.6, up ? 0.76 : 0.7), mat);
      board.position.set(0, up ? 1.95 : 1.62, 0.1); board.rotation.x = -0.25;
      gate.add(board);
      if (up) { const mouth = new THREE.Mesh(new THREE.BoxGeometry(GATE.gap * 2, 0.07, 0.5), new THREE.MeshBasicMaterial({ color: '#ff7cc0' })); mouth.position.set(0, 0.02, -0.2); gate.add(mouth); }
      o.position.set(0, 0, -0.95); gate.add(o);
      return { o, mat, flash: 0, rest: BALL };
    });
    tiers.t1 = { g, home: g, disc, cups };
  }
  shaded(railGeometry(), new THREE.MeshPhysicalMaterial({ color: '#5fb4e8', roughness: 0.12, clearcoat: 0.6, emissive: '#0f6fc0', emissiveIntensity: 0.5, side: THREE.DoubleSide }));
  // レールの灯り。ボールが近づくと明るくなる
  const LEDS = 23, leds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' }), LEDS), ledAt = [];
  { const m4 = new THREE.Matrix4(); for (let i = 0; i < LEDS; i++) { const off = -0.8 + (i / (LEDS - 1)) * 1.6; ledAt.push(off); leds.setMatrixAt(i, m4.makeTranslation(Math.sin(off) * 9.28, railHeight(off) + 0.3, Math.cos(off) * 9.28)); leds.setColorAt(i, new THREE.Color('#39a8ff')); } }
  leds.frustumCulled = false; scene.add(leds);
  // ボールが出てくる筒
  const glass = new THREE.MeshPhysicalMaterial({ color: '#c9efff', roughness: 0.05, transparent: true, opacity: 0.42, emissive: '#3aa9e8', emissiveIntensity: 0.3, side: THREE.DoubleSide, depthWrite: false });
  {
    const e = GATE.end + 0.05, r = GATE.Ro - BALL, y = railHeight(e) + BALL, p = (off, rr, yy) => new THREE.Vector3(-Math.sin(off) * rr, yy, Math.cos(off) * rr);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p(e, r, y), p(e + 0.14, r + 0.05, y + 0.45), p(e + 0.3, r - 0.3, y + 1.4), p(e + 0.45, r - 1.3, y + 2.4)]), 24, 0.55, 16), glass));
  }

  // ---------- 山の体 ----------
  shaded(iceWall(6.35, 5.7, -0.7, 2.35, 4, 30, 0.22), ice);
  const ledge = shaded(new THREE.CircleGeometry(5.75, 48).rotateX(-Math.PI / 2), snow); ledge.position.y = 2.33;
  const hump = shaded(iceWall(4.2, 3.62, 2.2, POS.t3[1] + 0.35, 4, 24, 0.2), ice); hump.position.z = POS.t3[2];

  // ---------- 2段目: 左右に傾く流氷 ----------
  const holes2 = G.HOLES.t2, spots = holes2.map((h) => ({ x: h.spot.x, side: h.spot.side, y: 0 }));
  const deck = new THREE.Group(), halves = {};
  {
    const T2 = G.T.t2; spots.forEach((s, i) => (s.y = T2.spots[i].y));
    deck.position.set(...POS.t2); scene.add(deck);
    const top = own(snow, { color: '#a9d8f2', side: THREE.FrontSide }), edge = own(rail, { color: '#7fc4ec' });
    for (const side of [1, -1]) { const h = (halves[side] = new THREE.Group()); deck.add(h); shaded(floeHalf(side > 0, spots), [top, edge], h); }
    // 溝の底と、流氷の下の軸
    const bed = shaded(new THREE.BoxGeometry(FLOE.half * 2 + 0.8, 0.12, 1.1), own(snow, { color: '#123f74' }), deck); bed.position.y = -0.5;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(FLOE.half * 2 + 0.6, 0.05, 0.12), new THREE.MeshBasicMaterial({ color: '#9ff0ff' })); bar.position.y = -0.41; deck.add(bar);
    const keel = shaded(iceWall(1.2, 2.6, -1.5, -0.45, 2, 14, 0.15), ice, deck); keel.scale.z = 0.75;
    const cups = holes2.map((h, i) => {
      const { x, side, y } = spots[i], [c, base] = colorOf(h), up = h.t === 'up', half = halves[side], o = new THREE.Group();
      o.position.set(x, 0, y); half.add(o);
      const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, roughness: 0.3 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(FLOE.hole, 0.08, 10, 32).rotateX(Math.PI / 2), mat); ring.position.y = 0.02;
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(FLOE.hole, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: base, emissive: base, emissiveIntensity: 0.6 })); bottom.position.y = -CUP;
      o.add(ring, bottom);
      const tex = plateTex(h), pm = new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.4, side: THREE.DoubleSide });
      const [w, hh] = up ? [1.45, 1.45] : [1.3, 0.83], plate = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), pm);
      if (side > 0) { plate.position.set(x, 0.06, y + 1.0); plate.rotation.x = -0.75; plate.rotation.y = 0; } else { plate.position.set(x, hh / 2 + 0.05, y - 0.86); plate.rotation.x = -0.25; }
      plate.castShadow = true; half.add(plate);
      return { o, mat, plate: pm, flash: 0, rest: BALL - CUP };
    });
    tiers.t2 = { g: deck, home: deck, cups };
    // 左の入り口のかぎ形のレール
    const hook = new THREE.CatmullRomCurve3([[-6.9, 2.0, -1.6], [-6.7, 1.7, -0.4], [-6.0, 1.3, 0.1], [-5.3, 0.9, 0]].map((v) => new THREE.Vector3(...v)));
    const h = new THREE.Mesh(new THREE.TubeGeometry(hook, 20, 0.5, 14), glass); h.position.set(...POS.t2); scene.add(h);
  }

  // ---------- 3段目とラッシュの輪 ----------
  function tier(id) {
    const S = SHAPES[id], holes = G.HOLES[id], n = holes.length, g = new THREE.Group(), ro = S.P + S.hole + 0.25, ri = S.P - S.hole - 0.25;
    g.position.set(...POS[id]);
    const lathe = (pts) => shaded(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 96), snow, g);
    lathe([[ro, 0], [S.R, heightAt(S, S.R)], [S.R + 0.02, heightAt(S, S.R) + 0.5]]);
    lathe([[S.in - 0.02, heightAt(S, S.in) + 0.5], [S.in, heightAt(S, S.in)], [ri, 0]]);
    const rim = shaded(new THREE.TorusGeometry(S.R + 0.16, 0.17, 12, 96).rotateX(Math.PI / 2), rail, g); rim.position.y = heightAt(S, S.R) + 0.5;
    // 回る皿。穴は本当に抜いてある
    const disc = new THREE.Group(); g.add(disc);
    const shape = new THREE.Shape(); shape.absarc(0, 0, ro, 0, TAU);
    const cut = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, TAU, true); shape.holes.push(p); };
    cut(0, 0, ri);
    const at = (i) => { const a = (i / n) * TAU; return [Math.cos(a) * S.P, Math.sin(a) * S.P]; };
    holes.forEach((_, i) => { const [x, z] = at(i); cut(x, -z, S.hole); });
    shaded(new THREE.ShapeGeometry(shape, 24).rotateX(-Math.PI / 2), id === 'rush' ? own(snow, { color: '#8fd6d8' }) : snow, disc);
    // 穴の間の仕切り。色で大きな当たりの位置がわかるよう、穴の外側に光の弧も付ける
    const spike = new THREE.ConeGeometry(0.15, 0.62, 6).translate(0, 0.3, 0);
    const posts = new THREE.InstancedMesh(spike, rail, n), m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; posts.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * S.P, 0, Math.sin(a) * S.P)); }
    posts.castShadow = true; disc.add(posts);
    const cups = holes.map((h, i) => {
      const [x, z] = at(i), [c] = colorOf(h), o = new THREE.Group();
      o.position.set(x, 0, z); disc.add(o);
      const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, roughness: 0.3 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(S.hole, 0.09, 10, 36).rotateX(Math.PI / 2), mat); ring.position.y = 0.02;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(S.hole, S.hole * 0.94, CUP, 32, 1, true).translate(0, -CUP / 2, 0), new THREE.MeshStandardMaterial({ color: colorOf(h)[1], side: THREE.BackSide, roughness: 0.6 }));
      const tex = labelTex(h);
      const face = new THREE.Mesh(new THREE.CircleGeometry(S.hole * 0.95, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.6 }));
      face.position.y = -CUP;
      o.add(ring, wall, face);
      return { o, mat, face, flash: 0, rest: BALL - CUP };
    });
    scene.add(g);
    tiers[id] = { g, home: g, disc, cups };
  }
  for (const id of ['t3', 'rush']) tier(id);
  // 頂上の水晶
  const crystal = new THREE.MeshStandardMaterial({ color: '#9ff5e0', emissive: '#2fe0a8', emissiveIntensity: 0.6, roughness: 0.1, flatShading: true });
  const crown = new THREE.Group(); crown.position.set(...POS.t3);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * TAU, mid = i === 6, h = mid ? 2.0 : rnd(0.9, 1.3), m = shaded(new THREE.CylinderGeometry(0, mid ? 0.5 : 0.3, h, 6).translate(0, h / 2, 0), crystal, crown);
    if (!mid) { m.position.set(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68); m.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); }
  }
  scene.add(crown);
  const ring = tiers.rush.g; ring.visible = false;
  // 輪の下側と、まわりの光
  shaded(new THREE.CylinderGeometry(4.45, 2.6, 1.1, 48, 1, true).translate(0, -0.55, 0), own(snow, { color: '#3f9fa8' }), ring);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.08, 10, 90).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8dffd6' }));
  halo.position.y = 0.6; ring.add(halo);

  // ---------- ペンギン ----------
  const pengMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), pengGeo = penguin();
  const pengs = [[-5.0, 2.35, -1.5, 1.05], [5.0, 2.35, -1.5, 1.05], [-6.9, -1.9, 9.6, 1.2, 1], [6.9, -1.9, 9.6, 1.2, 1]].map(([x, y, z, s, floe], i) => {
    const m = shaded(pengGeo, pengMat); m.position.set(x, y, z); m.scale.setScalar(s);
    if (floe) { const f = shaded(iceWall(1.8, 1.45, SEA - 0.6, y, 2, 9, 0.3), ice); f.position.set(x, 0, z); const top = shaded(new THREE.CircleGeometry(1.45, 9).rotateX(-Math.PI / 2), snow); top.position.set(x, y, z); }
    return { m, y, i, hop: 0 };
  });

  // ---------- ボール ----------
  const ballGeo = new THREE.SphereGeometry(BALL * 1.12, 28, 20), ballTex = canvasTex(128, (g, w, h) => {
    g.fillStyle = '#ff7a2e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff4df'; g.fillRect(0, h * 0.4, w, h * 0.2);
    g.fillStyle = '#ffd0a0'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((i + 0.5) * w / 6, h * 0.22, 7, 0, 7); g.arc((i + 0.5) * w / 6, h * 0.78, 7, 0, 7); g.fill(); }
  });
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.18, metalness: 0.1, emissive: '#ff5a14', emissiveIntensity: 0.4 });
  // mode: table 転がる / cup 穴の中 / fly 段の間を飛ぶ / wait 打ち出し待ち
  let balls = [];
  function newBall() { const m = shaded(ballGeo, ballMat); const e = { m, mode: 'wait', t: 0 }; balls.push(e); return e; }
  function drop(e) { e.m.removeFromParent(); balls = balls.filter((b) => b !== e); }
  // ボールがその段に入ってくる場所（世界の座標）
  const inlet = (id, out = new THREE.Vector3()) => {
    const [x, y, z] = POS[id];
    if (id === 't2') return out.set(x - FLOE.half, y + BALL, z);
    const S = SHAPES[id], a = START[id], r = S.R - BALL;
    return out.set(x + Math.cos(a) * r, y + heightAt(S, r) + BALL, z + Math.sin(a) * r);
  };
  function fly(e, id, delay = 0) { scene.attach(e.m); Object.assign(e, { mode: 'fly', t: -delay, from: e.m.position.clone(), to: inlet(id), id, sec: 0.75 }); }
  const cupBall = (e, id, hole) => { tiers[id].cups[hole].o.attach(e.m); Object.assign(e, { mode: 'cup', id, hole, t: 0, from: e.m.position.clone() }); };
  for (const i of G.held.keys()) { const e = newBall(); tiers.t2.cups[i].o.add(e.m); e.m.position.set(0, BALL - CUP, 0); cupBall(e, 't2', i); }

  // ---------- 粒の光と雪 ----------
  const spark = canvasTex(64, (g, s) => { const c = s / 2, grd = g.createRadialGradient(c, c, 0, c, c, c); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, s, s); });
  const PN = 1400, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), pv = new Float32Array(PN * 3), pb = new Float32Array(PN * 3), pl = new Float32Array(PN);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.5, map: spark, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  points.frustumCulled = false; scene.add(points);
  let pn = 0;
  const tint = new THREE.Color();
  function burst(x, y, z, n, color, speed = 4, upv = 3) {
    tint.set(color);
    for (let k = 0; k < n; k++) {
      const i = (pn = (pn + 1) % PN), a = Math.random() * TAU, b = Math.random() * speed;
      pp.set([x, y, z], i * 3); pv.set([Math.cos(a) * b, Math.random() * speed * 0.7 + upv, Math.sin(a) * b], i * 3);
      pb.set([tint.r, tint.g, tint.b], i * 3); pl[i] = rnd(0.6, 1.2);
    }
  }
  const SN = 260, sp = new Float32Array(SN * 3).map((_, i) => (i % 3 === 1 ? rnd(SEA, 22) : rnd(-20, 20)));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const flakes = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.17, map: spark, color: '#e6f7ff', transparent: true, opacity: 0.75, depthWrite: false }));
  flakes.frustumCulled = false; scene.add(flakes);
  // UP と AURORA の光の柱
  const beamMat = new THREE.MeshBasicMaterial({ map: canvasTex(64, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.62, 9, 28, 1, true).translate(0, 4.5, 0), beamMat); scene.add(beam);
  const p3 = new THREE.Vector3();
  const holePos = (id, i) => tiers[id].cups[i].o.getWorldPosition(p3);

  // ---------- カメラ ----------
  // [見る高さ, 見る z, 収める横の半径, 収める縦の半径, 見下ろす角度]
  const VIEW = { t1: [2.5, 3.4, 8.0, 7.3, 0.54], t2: [POS.t2[1] + 0.2, POS.t2[2] - 0.1, 6.3, 4.4, 0.8], t3: [POS.t3[1] + 0.2, POS.t3[2] + 0.2, 4.7, 4.5, 0.95], rush: [POS.rush[1] + 0.5, 0, 5.9, 6, -0.03] };
  const cam = [...VIEW.t1];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let view = 't1', aspect = 1, shake = 0;
  // 台の画面でのふだんの位置（コイン購入の「台へ歩く」演出の行き先にもなる）
  function pose() {
    const [y, z, rx, ry, a] = cam, half = Math.tan((camera.fov * Math.PI) / 360), d = Math.max(rx / (half * aspect), ry / half);
    target.set(0, y, z);
    camera.position.set(0, y + Math.sin(a) * d, z + Math.cos(a) * d);
    camera.up.set(0, 1, 0); camera.lookAt(target); camera.updateMatrixWorld();
  }
  function moveCamera(dt, shot) {
    const v = VIEW[view], k = 1 - Math.exp(-dt * 3.4);
    for (let i = 0; i < cam.length; i++) cam[i] += (v[i] - cam[i]) * k;
    pose();
    if (shot) { camera.position.lerp(shot.eye, shot.k); target.lerp(shot.look, shot.k); camera.lookAt(target); }
    if (shake > 0) { shake = Math.max(0, shake - dt); if (!calm) { camera.position.x += rnd(-1, 1) * shake * 0.3; camera.position.y += rnd(-1, 1) * shake * 0.3; } }
  }

  // ---------- 進行の知らせ ----------
  let hot = 0, ringT = 0;
  const cheer = (n) => pengs.forEach((p) => { if (Math.random() < n) p.hop = Math.max(p.hop, 0.9 + Math.random() * 0.6); });
  const show = createClimb({ scene, burst, shakeBy: (v) => (shake = Math.max(shake, v)), inlet, sea: SEA });
  const flash = (id, i) => { tiers[id].cups[i].flash = 1; };
  const on = {
    launch({ id, ball }) {
      const e = balls.find((b) => (b.id === id && (b.mode === 'fly' || b.mode === 'wait')) || b.mode === 'climb') ?? newBall();
      tiers[id].home.add(e.m); e.m.scale.setScalar(1); Object.assign(e, { mode: 'table', id, ball });
    },
    fall({ id, ball, i, hole, back }) {
      const e = balls.find((b) => b.ball === ball); if (!e) return;
      cupBall(e, id, i); flash(id, i);
      const p = holePos(id, i), good = !back && !['gem', 'torch'].includes(hole.t);
      if (good || (back && hole.hold)) burst(p.x, p.y + 0.3, p.z, 40, colorOf(hole)[0]);
      if (hole.t === 'up' && !back) { beam.position.copy(p); beamMat.color.set('#ff7cc0'); beamMat.opacity = 0.9; cheer(0.8); }
      if (hole.t === 'rush') { beam.position.copy(p); beamMat.color.set('#7dffc8'); beamMat.opacity = 1; cheer(1); shake = 0.5; hot = 1; burst(p.x, p.y + 0.5, p.z, 160, '#7dffc8', 7, 6); }
    },
    climb(c) {
      show.start(c, balls.filter((b) => b.mode === 'cup' && b.id === c.from));
      view = c.from === 't1' ? 't2' : 't3'; cheer(1);
    },
    stage({ stage }) {
      if (stage === 't2' || stage === 't3' || stage === 'rush') view = stage;
      else view = stage === 'back' ? 't2' : 't1';
      if (stage === 'rush') { ringT = Math.max(ringT, 0.001); ring.visible = true; }
      hot = stage === 'rush' ? 1 : 0;
      if (stage === 'back') { let i = 0; for (const e of [...balls]) if (e.id === 't3') fly(e, 't2', i++ * 0.2); else if (e.id === 'rush') drop(e); }
      if (!stage) for (const e of [...balls]) if (e.mode === 'cup' && !(e.id === 't2' && G.held.has(e.hole))) e.leave = 1;
    },
    rush() { for (const e of [...balls]) if (e.id === 'rush') drop(e); },
    win({ n, bet, x }) {
      const e = [...balls].reverse().find((b) => b.mode === 'cup'), big = bet && x >= 5;
      if (e) { e.m.getWorldPosition(p3); burst(p3.x, p3.y + 0.4, p3.z, big ? 130 : 46, '#ffd23f', big ? 7 : 4, big ? 6 : 4); }
      cheer(big ? 1 : 0.5); if (n && big) shake = Math.max(shake, 0.25);
    },
  };
  const off = new THREE.Vector3();

  function update(dt, time) {
    for (const id in tiers) {
      const t = tiers[id], a = G.T[id].angle;
      if (t.disc) t.disc.rotation.y = -a;
      for (const c of t.cups) {
        if (c.face) c.face.rotation.y = a; // 文字はいつも正面を向ける
        c.flash = Math.max(0, c.flash - dt * 0.8);
        const lit = c.flash ? (0.5 + 0.5 * Math.sin(time * 24)) * 3 * c.flash : 0;
        c.mat.emissiveIntensity = (id === 't1' ? 0.6 : 0.75) + lit; if (c.plate) c.plate.emissiveIntensity = 0.6 + lit * 0.5;
      }
    }
    // 流氷の傾きと、溝の開き
    const T2 = G.T.t2; deck.rotation.z = -T2.lean * FLOE.tilt;
    for (const s of [1, -1]) halves[s].position.z = s * T2.gap * 0.28;
    // レールの灯り
    const run = G.T.t1.balls[0], bo = run ? Math.PI / 2 - Math.atan2(run.y, run.x) : null;
    for (let i = 0; i < LEDS; i++) { const v = run ? 0.8 + 2.2 * Math.exp(-(((ledAt[i] - bo) / 0.13) ** 2)) : 1 + 0.45 * Math.sin(time * 3 - i * 0.5); leds.setColorAt(i, tint.setRGB(0.35 * v + (v > 1 ? v - 1 : 0), 0.8 * v, 1.2 * v)); }
    leds.instanceColor.needsUpdate = true;
    for (const e of [...balls]) {
      e.t += dt;
      if (e.leave) { e.leave -= dt * 3; e.m.scale.setScalar(Math.max(0.001, e.leave)); if (e.leave <= 0) { drop(e); continue; } }
      if (e.mode === 'table') {
        off.set(...G.T[e.id].place(e.ball)).sub(e.m.position);
        const move = Math.hypot(off.x, off.z);
        if (move > 1e-4 && move < 2) e.m.rotateOnWorldAxis(p3.set(off.z / move, 0, -off.x / move), move / BALL);
        e.m.position.add(off);
      } else if (e.mode === 'cup') {
        const k = smooth(e.t / 0.22);
        e.m.position.set(e.from.x * (1 - k), e.from.y + (tiers[e.id].cups[e.hole].rest - e.from.y) * k + Math.abs(Math.sin(clamp((e.t - 0.22) / 0.3) * Math.PI)) * 0.2, e.from.z * (1 - k));
      } else if (e.mode === 'fly' && e.t > 0) {
        const k = smooth(e.t / e.sec);
        e.m.position.lerpVectors(e.from, e.to, k); e.m.position.y += Math.sin(k * Math.PI) * 3;
        if (Math.random() < dt * 40 && k < 1) burst(e.m.position.x, e.m.position.y, e.m.position.z, 1, '#ffd9f0', 0.6, 0);
      }
    }
    const shot = show.update(dt, time, aspect, calm);
    beamMat.opacity = Math.max(0, beamMat.opacity - dt * 0.75);
    // ラッシュの輪は空から降りてきて、終わると帰っていく
    if (ring.visible) {
      ringT += (G.stage === 'rush' ? dt : -dt) / 2.2; ringT = Math.min(1, ringT);
      if (ringT <= 0) ring.visible = false;
      const k = smooth(ringT); ring.position.y = POS.rush[1] + (1 - k) * 16; ring.rotation.x = RING_TILT + (1 - k) * 0.6;
      halo.material.color.setHSL(0.42 + Math.sin(time * 1.4) * 0.12, 1, 0.72);
    }
    const sky1 = G.climb ? 0.8 : hot; // UP の間も、空のオーロラが強くなる
    glow.intensity += (sky1 * 60 - glow.intensity) * Math.min(1, dt * 3);
    crystal.emissiveIntensity = 0.55 + Math.sin(time * 2) * 0.12 + hot * 1.2;
    for (const m of [sky, sea]) { const u = m.material.uniforms; u.t.value = time; u.k.value += (sky1 - u.k.value) * Math.min(1, dt * 2); }
    for (const p of pengs) {
      p.hop = Math.max(0, p.hop - dt);
      const j = p.hop ? Math.abs(Math.sin(p.hop * 9)) * 0.9 : 0;
      p.m.position.y = p.y + j; p.m.rotation.set(0, Math.sin(time * 0.7 + p.i) * 0.3 + (p.hop ? Math.sin(time * 9) * 0.5 : 0), Math.sin(time * 1.3 + p.i * 2) * 0.05);
    }
    for (let i = 0; i < PN; i++) {
      const j = i * 3;
      if (pl[i] <= 0) { pc[j] = pc[j + 1] = pc[j + 2] = 0; continue; }
      pl[i] -= dt; pv[j + 1] -= 9 * dt; for (let q = 0; q < 3; q++) pp[j + q] += pv[j + q] * dt;
      const k = clamp(pl[i] * 1.6); for (let q = 0; q < 3; q++) pc[j + q] = pb[j + q] * k;
    }
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
    for (let i = 0; i < SN; i++) { const j = i * 3; sp[j + 1] -= dt * (0.8 + (i % 5) * 0.2); sp[j] += Math.sin(time + i) * dt * 0.3; if (sp[j + 1] < SEA) sp[j + 1] = 22; }
    sg.attributes.position.needsUpdate = true;
    moveCamera(dt, shot);
  }

  let vw = 1, vh = 1, shop = null, level = 0;
  function resize(w, h) {
    vw = w; vh = h; aspect = w / Math.max(1, h);
    renderer.setSize(w, h, false); camera.aspect = aspect; camera.updateProjectionMatrix(); pose();
    shop?.resize(w, h);
  }
  const render = () => renderer.render(scene, camera);

  // 氷の色の販売機
  const makeShop = async (o) => (shop = await createVendor({
    ...o, renderer, scene, camera, target, pose, render, burst,
    colors: { trim: '#d8f2ff', ruby: '#ff5fae', dome: '#5fd8ff', carpet: ['#0b5a8a', '#1f8fc4', '#0a3d6c', '#cfefff'], wall: ['#0c2a5a', '#17498c', '#9fdcff'] },
    size: [vw, vh],
  }));

  return {
    on, update, render, resize, makeShop, burst,
    info: () => renderer.info.render, // 動作確認用
    // 重い端末では、影、細かさの順に落とす
    lighter() {
      if (level > 2) return;
      if (++level === 1) { renderer.shadowMap.enabled = false; scene.traverse((o) => { for (const m of [o.material ?? []].flat()) m.needsUpdate = true; }); }
      else { renderer.setPixelRatio(Math.min(maxPR, level === 2 ? 1.5 : 1.1)); resize(vw, vh); }
    },
    dispose() {
      shop?.end();
      scene.traverse((o) => { o.geometry?.dispose(); });
      renderer.dispose(); renderer.forceContextLoss(); pmrem.dispose();
    },
  };
}
