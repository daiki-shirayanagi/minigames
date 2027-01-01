// ビッグジュエルが落ちた時と、ジャックポットの演出。
//   drop   落ちた瞬間に時間が遅くなり、台が暗くなって、落ちた所から光が吹き上がる。色と動きはジュエルごと（LOOK）
//   red    RED JP: 台の真上に大きな💰が降りてきて、底が破れ、メダルが一気に落ちる
//   blue   BLUE JP: 大きなサファイアが浮かび上がって砕け、流れ星と一緒にメダルが降る
// 降ってくるメダルは払い出しそのもの。まだ出していない枚数は owed で、途中で閉じても失わないよう engine.js が保存する。
import * as THREE from 'three';
import { C } from './physics.js';
import { JEWELS } from './jewels.js';
import { canvasTex, gemGeometry, gemMaterial } from './theme.js';

const LOOK = {
  ruby: { light: '#ff3a1c', ray: '#ff5a2a', spark: ['#ff2a10', '#ff8a1e', '#ffd23f'], T: 2.3 },
  sapphire: { light: '#2f7bff', ray: '#4aa8ff', spark: ['#2f7bff', '#6fd8ff', '#ffffff'], T: 2.3 },
  topaz: { light: '#ffb020', ray: '#ffc040', spark: ['#ff8a00', '#ffd23f', '#fff4c0'], T: 2.1 },
};
// 各場面が始まる秒数
const RED = { fall: 0.7, land: 1.9, tear: 3.5 };
const BLUE = { rise: 0.5, glow: 2.1, burst: 2.8, end: 5.4 };
const BAG_Y = 8.1, BAG_Z = 3.9;
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const rnd = (a, b) => a + Math.random() * (b - a);

// ctx: { scene, camera, sim, M, burst(), audio(), lights: [], glow, show(状態), shower(枚数) }
export function createJackpot(ctx) {
  const { scene, camera, sim, M, burst } = ctx;
  const calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const add = (geo, mat, parent = scene) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  const shine = (o) => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, ...o });

  // ---------- 光 ----------
  // 台のうしろで回る光の筋
  const rays = add(new THREE.PlaneGeometry(64, 64), shine({
    map: canvasTex(512, (g, s) => {
      g.translate(s / 2, s / 2);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2, w = i % 2 ? 0.05 : 0.1;
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, s, a - w, a + w); g.closePath(); g.fillStyle = '#fff'; g.fill();
      }
      const fade = g.createRadialGradient(0, 0, 0, 0, 0, s / 2);
      fade.addColorStop(0, '#fff'); fade.addColorStop(0.35, 'rgba(255,255,255,.55)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = fade; g.fillRect(-s, -s, s * 2, s * 2);
    }),
  }));
  rays.position.set(0, 7, -5);
  // 広がる輪
  const band = new THREE.RingGeometry(0.68, 1, 72, 5);
  {
    // ふちがぼけるよう、外寄りをいちばん明るくする
    const p = band.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill([0, 0.1, 0.3, 0.7, 1, 0][Math.round((Math.hypot(p.getX(i), p.getY(i)) - 0.68) / 0.064)], i * 3, i * 3 + 3);
    band.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const rings = Array.from({ length: 6 }, () => ({ m: add(band, shine({ vertexColors: true })), t: 1, T: 1, size: 1 }));
  function ring(x, y, z, color, size, T, flat = false) {
    const r = rings.reduce((a, b) => (b.t / b.T > a.t / a.T ? b : a));
    Object.assign(r, { t: 0, T, size, flat });
    r.m.material.color.set(color); r.m.position.set(x, y, z);
    if (flat) r.m.rotation.set(-Math.PI / 2, 0, 0);
  }
  // 吹き上がる光の柱。下が濃く、上へ消える
  const column = new THREE.CylinderGeometry(1.25, 0.7, 1, 24, 1, true).translate(0, 0.5, 0);
  const columnMap = canvasTex(64, (g, w, h) => {
    const grd = g.createLinearGradient(0, h, 0, 0);
    grd.addColorStop(0, 'rgba(255,255,255,.95)'); grd.addColorStop(0.35, 'rgba(255,255,255,.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }, { h: 128 });
  const jets = Array.from({ length: 9 }, () => ({ m: add(column, shine({ map: columnMap })), t: 1, T: 1, h: 1, w: 1 }));
  let jetNext = 0;
  function jet(x, y, z, color, h, w, T, wait = 0) {
    const j = jets[jetNext++ % jets.length];
    Object.assign(j, { t: -wait, T, h, w, color });
    j.m.material.color.set(color); j.m.position.set(x, y, z);
  }
  // 流れ星
  const DIR = new THREE.Vector3(-0.5, -1, 0).normalize();
  const tail = new THREE.PlaneGeometry(0.32, 7).translate(0, 3.5, 0);
  const tailMap = canvasTex(32, (g, w, h) => {
    const grd = g.createLinearGradient(0, h, 0, 0);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.12, 'rgba(190,230,255,.8)'); grd.addColorStop(1, 'rgba(80,150,255,0)');
    g.fillStyle = grd; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w, h * 0.94); g.quadraticCurveTo(w / 2, h * 1.06, 0, h * 0.94); g.fill();
  }, { h: 256 });
  const meteors = Array.from({ length: 10 }, () => {
    const m = add(tail, shine({ map: tailMap }));
    m.rotation.z = Math.atan2(DIR.x, -DIR.y);
    return { m, t: 1, T: 1, end: new THREE.Vector3() };
  });
  let meteorT = 0, meteorNext = 0;
  function meteor() {
    const s = meteors[meteorNext++ % meteors.length];
    s.t = 0; s.T = rnd(0.45, 0.65); s.end.set(rnd(-4.6, 4.6), rnd(7.6, 9.4), 1.2);
    s.m.scale.setScalar(rnd(0.8, 1.4));
  }

  // ---------- 💰 ----------
  const bag = new THREE.Group(), sack = new THREE.Group(), petals = [];
  const HEM = { r: 2.5, y: -0.8 }, N = 9; // 破れる所の高さと、破れた布の枚数
  {
    const cloth = new THREE.MeshStandardMaterial({ color: '#c98a34', roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide, emissive: '#5a2c06', emissiveIntensity: 0.35 });
    const lathe = (pts, n, ...arc) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n), ...arc);
    const body = lathe([[HEM.r, HEM.y], [2.62, -0.1], [2.38, 0.85], [1.6, 1.75], [0.72, 2.3], [0.6, 2.5], [0.95, 2.95], [1.35, 3.25]], 40, 72);
    // 口を結んだ所へ向かって、布のひだを深くする
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(Math.atan2(x, z) * 12) * 0.1 * smooth((y - 0.5) / 2);
      p.setX(i, x * k); p.setZ(i, z * k);
    }
    body.computeVertexNormals();
    add(body, cloth, sack);
    const arc = (Math.PI * 2) / N;
    const petal = lathe([[0.02, -2.75], [1.1, -2.62], [1.95, -2.05], [2.4, -1.35], [HEM.r, HEM.y]], 16, 8, -arc / 2, arc).translate(0, -HEM.y, -HEM.r);
    for (let i = 0; i < N; i++) {
      const g = new THREE.Group(), a = (i + 0.5) * arc; // 正面はすき間にして、落ちるメダルを見せる
      g.position.set(Math.sin(a) * HEM.r, HEM.y, Math.cos(a) * HEM.r); g.rotation.order = 'YXZ'; g.rotation.y = a;
      add(petal, cloth, g); sack.add(g); petals.push(g);
    }
    // 結び目のリボンと、正面の大きなメダルの紋章
    const ribbon = new THREE.MeshStandardMaterial({ color: '#d3122f', roughness: 0.35, metalness: 0.2, emissive: '#5a0410' });
    add(new THREE.TorusGeometry(0.68, 0.17, 14, 40).rotateX(Math.PI / 2), ribbon, sack).position.y = 2.42;
    for (const s of [-1, 1]) {
      const loop = add(new THREE.TorusGeometry(0.42, 0.13, 12, 28).scale(1.35, 0.8, 1), ribbon, sack);
      loop.position.set(s * 0.62, 2.45, 0.78); loop.rotation.set(-0.3, 0, s * 0.35);
      const end = add(new THREE.CapsuleGeometry(0.13, 0.75, 4, 10), ribbon, sack);
      end.position.set(s * 0.32, 1.98, 1.25); end.rotation.set(-0.75, 0, s * 0.35);
    }
    const crest = add(new THREE.CylinderGeometry(1.15, 1.15, 0.16, 56).rotateY(Math.PI / 2), [M.trim, M.face, M.face], sack);
    crest.position.set(0, 0.35, 2.52); crest.rotation.x = Math.PI / 2 - 0.22;
    // 吊っている金の綱
    const rope = add(new THREE.CylinderGeometry(0.1, 0.1, 30, 12), M.trim, bag);
    rope.position.y = 18;
    bag.add(sack);
  }
  // 破れ目からもれる光と、中につまったメダルの色
  const inside = add(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: '#ffc93a', fog: false }), sack);
  scene.add(bag);
  const openPetals = (k, t = 0) => petals.forEach((g, i) => { g.rotation.x = -k * (1.85 + Math.sin(i * 2.4) * 0.25) - k * Math.sin(t * 17 + i * 1.9) * 0.09; });

  // ---------- 巨大なサファイアと破片 ----------
  const gemMat = gemMaterial(JEWELS.sapphire.color, true);
  const gem = add(gemGeometry(2.1, true), gemMat);
  const SHARDS = 48;
  const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.3).scale(0.6, 1.3, 0.6), gemMat, SHARDS);
  shards.frustumCulled = false; scene.add(shards);
  const bits = Array.from({ length: SHARDS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0 }));
  let shardT = 9;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3();
  function shatter(at) {
    shardT = 0;
    for (const b of bits) {
      const a = Math.random() * Math.PI * 2, up = rnd(-0.4, 1), s = rnd(5, 13);
      b.p.copy(at); b.v.set(Math.cos(a) * s, up * s, Math.sin(a) * s * 0.7); b.r.set(rnd(0, 6), rnd(0, 6), 0); b.w = rnd(4, 14);
    }
  }

  // ---------- 進行 ----------
  let now = null;       // 進行中の演出 { type: 'drop' | 'red' | 'blue', kind, t, n, half, count }
  let dim = 0, power = 0, shake = 0, slowT = 0, low = 0, clock = 0, owed = 0, showering = false, veil = 0;
  const calls = new Set();
  const tint = new THREE.Color('#ffffff'), home = new THREE.Color(ctx.glow.color), base = ctx.glow.intensity;
  const lights = ctx.lights.map(([o, k]) => [o, k, o[k]]);
  // 場面の始まりに1度だけ true になる
  const cue = (at) => { if (now.t < at || calls.has(at)) return false; calls.add(at); return true; };
  const quake = (v) => { if (!calm) shake = Math.max(shake, v); };
  const buzz = (v) => navigator.vibrate?.(v);
  const tell = () => ctx.show(now && { type: now.type, kind: now.kind, n: now.n, half: now.half, count: now.count, open: now.open });
  function begin(o) { now = { t: 0, n: 0, count: 0, open: false, ...o }; calls.clear(); tint.set(LOOK[now.kind].light); rays.material.color.set(LOOK[now.kind].ray); tell(); }
  function finish() { now = null; bag.visible = gem.visible = false; tell(); }

  // 落ちた所から光を吹き上げる。ほかの演出の途中なら、これだけを出す
  function erupt(kind, x) {
    const { spark, light } = LOOK[kind], z = C.stageEdge + 0.4;
    for (const c of spark) burst(x, 0.3, z, 60, c, 7, 6);
    ring(x, 1, z, light, 9, 0.8);
    if (kind === 'ruby') {
      // 炎の柱が、落ちた所から左右へ走る
      jet(x, -0.6, z, '#ff7a2a', 13, 1.3, 1.5);
      for (let i = 1; i <= 3; i++) for (const s of [-1, 1]) if (Math.abs(x + s * i * 2.2) < C.halfW + 0.6) jet(x + s * i * 2.2, -0.6, z, i % 2 ? '#ff2a10' : '#ff9a2a', 10 - i * 1.5, 0.8, 1.1, i * 0.13);
      ring(x, 1, z, '#ffd23f', 14, 1.1);
    } else if (kind === 'sapphire') {
      // 台の上に波紋が広がり、両わきから細い水の柱が立つ
      jet(x, -0.6, z, '#5ab4ff', 15, 0.8, 1.9);
      for (const s of [-1, 1]) for (const k of [0, 1]) jet(s * (C.halfW + 0.1 - k * 0.9), -0.4, z - k * 1.2, k ? '#bfe8ff' : '#2f7bff', 9 - k * 3, 0.4, 1.8, 0.35 + k * 0.2);
      for (let i = 0; i < 3; i++) ring(x, 0.9 + i * 0.25, 5, i % 2 ? '#bfe8ff' : '#2f7bff', 7 + i * 3, 1.1 + i * 0.4, true);
    } else {
      jet(x, -0.6, z, '#ffc040', 12, 1.1, 1.6);
      ring(x, 1, z, '#fff4c0', 13, 1.2);
    }
  }

  function updateDrop() {
    const { kind } = now, T = LOOK[kind].T;
    dim = Math.min(smooth(now.t / 0.15), smooth((T - now.t) / 0.6)) * 0.75;
    power = Math.min(smooth(now.t / 0.2), smooth((T - now.t) / 0.7));
    if (now.t >= T) finish();
  }

  const top = new THREE.Vector3();
  function updateRed(dt) {
    const { t, n, half } = now, k = half ? 0.76 : 1, x = 0;
    low = smooth(t / 1.2) * (now.gone ? 1 - smooth(now.gone / 1.2) : 1);
    power = low;
    dim = (t < RED.tear ? 0.8 * smooth(t / 0.4) : 0.35) * low;
    if (cue(0)) { ctx.audio()?.jackpotIntro(true); ctx.audio()?.rumble(RED.land); quake(0.25); }
    // 加速しながら降りてきて、綱がぴんと張って止まる
    const f = clamp((t - RED.fall) / (RED.land - RED.fall)), after = Math.max(0, t - RED.land);
    bag.visible = t >= RED.fall;
    let y = BAG_Y + (1 - f * f) * 22 - (after && Math.exp(-after * 4) * Math.sin(after * 13) * 1.1);
    let sway = after && Math.exp(-after * 1.3) * Math.sin(after * 5) * 0.09;
    if (cue(RED.land)) {
      ctx.audio()?.boom(); quake(0.55); buzz(60);
      ring(0, BAG_Y - 1, BAG_Z, '#ffd23f', 9, 0.7);
      for (const c of LOOK.ruby.spark) burst(0, BAG_Y - 1, BAG_Z + 2, 25, c, 6, 2);
      ctx.audio()?.drumroll(RED.tear - RED.land);
    }
    // ふくらんで震え、破れ目から光がもれる
    const swell = smooth((t - RED.land - 0.3) / (RED.tear - RED.land - 0.3));
    let sx = 1 + swell * 0.13, sy = 1 - swell * 0.03, open = swell * 0.08;
    if (t < RED.tear) {
      sway += Math.sin(t * 46) * 0.035 * swell;
      if (swell > 0.25) { quake(swell * 0.12); if (Math.random() < dt * 30) burst(rnd(-1.6, 1.6), BAG_Y - 1.8, BAG_Z + 1.6, 2, '#ffd23f', 2, 0); }
    } else {
      if (cue(RED.tear)) {
        now.open = true; owed = 0;
        sim.startGush(n, { x, y: BAG_Y - 1.4 * k, z: BAG_Z, r: 1.55 * k });
        ctx.audio()?.boom(); ctx.audio()?.jackpotHit(true); quake(0.9); buzz([80, 40, 80, 40, 200]);
        for (const c of ['#ff2a10', '#ffd23f', '#fff4c0', '#ffd23f']) burst(0, BAG_Y - 2, BAG_Z + 1, 70, c, 11, 3);
        ring(0, BAG_Y - 1.6, BAG_Z, '#ffd23f', 16, 0.9); ring(0, BAG_Y - 1.6, BAG_Z, '#ff3a1c', 11, 0.7);
        tell();
      }
      const left = sim.gush?.left ?? 0, spent = 1 - left / n, u = t - RED.tear;
      if (n - left !== now.count) { now.count = n - left; tell(); }
      // 中身が減るにつれて、しぼんでいく
      open = 1 - Math.exp(-u * 11) * Math.cos(u * 16);
      const flap = left ? 1 : Math.max(0, 1 - (now.gone ?? 0));
      sx = 1.13 - spent * 0.36 + Math.sin(u * 23) * 0.025 * flap; sy = 0.97 + spent * 0.12 + Math.sin(u * 19) * 0.02 * flap;
      if (left) {
        quake(0.2);
        if ((now.jetT = (now.jetT ?? 0.4) - dt) <= 0) {
          now.jetT = 0.55; now.side = -(now.side ?? 1);
          for (const s of [-1, 1]) jet(s * (C.halfW + 0.5), -0.4, C.stageEdge - (now.side * s > 0 ? 0 : 3), now.side > 0 ? '#ff3a1c' : '#ffc040', 9, 0.6, 0.9);
        }
        if ((now.pourT = (now.pourT ?? 0) - dt) <= 0) { now.pourT = 0.5; ctx.audio()?.pour(0.6); }
        burst(rnd(-3.5, 3.5), rnd(0.8, 1.6), rnd(2.5, 7), 2, '#ffd23f', 3, 3);
      } else {
        now.gone = (now.gone ?? 0) + dt;
        y += smooth((now.gone - 0.9) / 1.0) ** 2 * 26;
        if (now.gone > 2) { finish(); return; }
      }
      inside.position.y = -0.3; inside.scale.set(2.1 - spent * 0.9, 1.3 - spent * 0.7, 2.1 - spent * 0.9);
    }
    if (t < RED.tear) { inside.position.y = -0.75; inside.scale.set(2.2, 1.7, 2.2); }
    bag.position.set(x, y, BAG_Z); bag.rotation.z = sway; bag.scale.setScalar(k);
    sack.scale.set(sx, sy, sx);
    openPetals(open, t);
  }

  function updateBlue(dt) {
    const { t, n } = now;
    low = Math.min(smooth(t / 1.2), smooth((BLUE.end - t) / 1));
    power = low;
    dim = (t < BLUE.burst ? 0.8 * smooth(t / 0.5) : 0.45) * low;
    if (cue(0)) ctx.audio()?.jackpotIntro(false);
    if (t < BLUE.burst) {
      // 払い出し口から、回りながら浮かび上がる
      const k = smooth((t - BLUE.rise) / (BLUE.glow - BLUE.rise)), g = smooth((t - BLUE.glow) / (BLUE.burst - BLUE.glow));
      gem.visible = t > BLUE.rise;
      gem.position.set(Math.sin(k * Math.PI) * 1.6, -3 + k * 9.6, C.stageEdge + 1 - k * 4.4);
      gem.rotation.set(0.3, t * t * 1.6, 0);
      gem.scale.setScalar((0.35 + k * 0.65) * (1 - g * 0.3));
      gemMat.emissiveIntensity = 0.5 + k * 0.3 + g * 2.2;
      if (gem.visible) {
        // らせんを描いて集まる光の粒
        for (const s of [0, 1, 2]) { const a = t * 7 + (s * Math.PI * 2) / 3, r = 3.2 - g * 2.4; burst(gem.position.x + Math.cos(a) * r, gem.position.y + Math.sin(a * 0.6), gem.position.z + Math.sin(a) * r, 1, s ? '#6fd8ff' : '#ffffff', 0.4, 0.6); }
      }
      if (cue(BLUE.glow)) { ctx.audio()?.shimmer(); ring(gem.position.x, gem.position.y, gem.position.z, '#bfe8ff', 6, 0.7); }
      return;
    }
    if (cue(BLUE.burst)) {
      now.open = true; owed = 0; gem.visible = false; showering = true;
      gemMat.emissiveIntensity = 0.9;
      shatter(gem.position);
      ctx.shower(n);
      ctx.audio()?.jackpotHit(false); quake(0.35); buzz([40, 60, 120]);
      for (const c of ['#2f7bff', '#6fd8ff', '#ffffff']) burst(0, 6.6, 4, 80, c, 10, 3);
      ring(0, 6.6, 4, '#bfe8ff', 15, 1.2);
      for (let i = 0; i < 3; i++) ring(0, 0.8 + i * 0.3, 4, i % 2 ? '#bfe8ff' : '#2f7bff', 8 + i * 4, 1.2 + i * 0.4, true);
      for (const s of [-1, 1]) for (const i of [0, 1]) jet(s * (C.halfW + 0.3), -0.4, C.stageEdge - i * 3.4, i ? '#bfe8ff' : '#2f7bff', 12 - i * 3, 0.55, 2.4, i * 0.25);
    }
    const count = Math.floor(n * smooth((t - BLUE.burst) / 1.2));
    if (count !== now.count) { now.count = count; tell(); }
    if (t >= BLUE.end) finish();
  }

  function updateParts(dt) {
    for (const r of rings) {
      r.t += dt; const k = Math.min(1, r.t / r.T); r.m.visible = k < 1;
      if (!r.m.visible) continue;
      r.m.scale.setScalar(0.3 + r.size * (1 - (1 - k) ** 2.4)); r.m.material.opacity = (1 - k) * 0.85;
      if (!r.flat) r.m.quaternion.copy(camera.quaternion);
    }
    for (const j of jets) {
      j.t += dt; const k = clamp(j.t / j.T); j.m.visible = j.t > 0 && k < 1;
      if (!j.m.visible) continue;
      j.m.scale.set(j.w * (1 - k * 0.5), j.h * (1 - Math.exp(-k * 7)), j.w * (1 - k * 0.5)); j.m.material.opacity = (1 - k) * 0.9;
      if (Math.random() < dt * 40) burst(j.m.position.x, rnd(0, j.h * 0.4), j.m.position.z, 1, j.color, 1.5, 4);
    }
    // メダルが降っている間は、流れ星も降り続ける
    if (showering) {
      if (!sim.bonusQueue.length) showering = false;
      else if ((meteorT -= dt) <= 0) { meteorT = calm ? 0.8 : rnd(0.12, 0.3); meteor(); }
    }
    for (const s of meteors) {
      if (s.t < s.T && s.t + dt >= s.T) { burst(s.end.x, s.end.y, s.end.z, 12, '#6fd8ff', 3, 1); burst(s.end.x, s.end.y, s.end.z, 5, '#ffffff', 2, 1); }
      s.t += dt; const k = s.t / s.T; s.m.visible = k < 1;
      if (s.m.visible) { s.m.position.copy(s.end).addScaledVector(DIR, (k - 1) * 17); s.m.material.opacity = Math.min(1, k * 4); }
    }
    shards.visible = shardT < 1.6;
    if (shards.visible) {
      shardT += dt; size.setScalar(Math.max(0.001, 1 - shardT / 1.6));
      bits.forEach((b, i) => {
        b.v.y -= 14 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w * dt; b.r.y += b.w * 0.7 * dt;
        shards.setMatrixAt(i, m4.compose(b.p, q.setFromEuler(b.r), size));
      });
      shards.instanceMatrix.needsUpdate = true;
    }
  }
  finish();
  inside.scale.setScalar(0.001);

  return {
    get busy() { return !!now; },
    get owed() { return owed + (sim.gush?.left ?? 0); }, // まだ台に出していない枚数
    get slow() { return slowT > 0 && !calm ? 0.22 : 1; }, // 台の時間の速さ
    // カギがそろった時の演出（treasure.js）と共用する、揺れ、輪、光の柱、暗さ（0〜1）
    quake, ring, jet,
    set veil(v) { veil = v; },
    get kind() { return now?.kind ?? (showering ? 'sapphire' : null); },
    // ビッグジュエルが台から落ちた
    drop(kind, x) {
      erupt(kind, x);
      ctx.audio()?.bigDrop(kind);
      buzz(kind === 'ruby' ? [50, 40, 120] : [30, 50, 60]);
      quake(kind === 'ruby' ? 0.6 : 0.25);
      if (now) return;
      slowT = 0.5;
      begin({ type: 'drop', kind });
    },
    // n: 払い出す枚数 / half: 1/2 JP（ひと回り小さい💰）
    red(n, half = false) { owed = n; begin({ type: 'red', kind: 'ruby', n, half }); },
    blue(n) { owed = n; begin({ type: 'blue', kind: 'sapphire', n }); },
    update(dt, paused) {
      clock += dt; slowT -= dt;
      if (now && !paused) {
        now.t += dt;
        if (now.type === 'drop') updateDrop(); else if (now.type === 'red') updateRed(dt); else updateBlue(dt);
      }
      if (!now) { const k = Math.exp(-dt * 4); dim *= k; power *= k; low *= k; }
      // 流れ星が降る間は、うっすら青い光を残す
      const p = Math.max(power, showering ? 0.35 : 0, veil * 0.55), dark = Math.max(dim, veil * 0.4);
      if (!now && veil > 0.01) { tint.set(LOOK.topaz.light); rays.material.color.set(LOOK.topaz.ray); }
      rays.visible = p > 0.01; rays.material.opacity = p * 0.6; rays.rotation.z = clock * (calm ? 0.05 : 0.22);
      for (const [o, k, v] of lights) o[k] = v * (1 - dark * 0.8);
      ctx.glow.color.copy(home).lerp(tint, p); ctx.glow.intensity = base * (1 + p * 5);
      updateParts(dt);
    },
    // カメラを決めた後に呼ぶ。ジャックポットの間は少し低い所から見上げ、衝撃で揺らす
    pose(target) {
      if (low > 0.001) { camera.position.y -= low * 6; camera.lookAt(target); }
      if (shake > 0.002) { camera.position.x += Math.sin(clock * 71) * shake * 0.35; camera.position.y += Math.sin(clock * 83 + 1) * shake * 0.35; }
      shake *= 0.9;
    },
  };
}
