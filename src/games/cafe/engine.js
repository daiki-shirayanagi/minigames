// ほそぼそ珈琲：3D の店内と1日の営業（注文→作る→運ぶ→会計→片付け）
import * as THREE from 'three';
import { MENU, DAY_SEC, OPEN_MIN, CLOSE_MIN, propById } from './data.js';
import * as S from './sim.js';

const CELL = 0.25;
const TRAY = 3; // 一度に運べる数
const OWNER_SPEED = 5.5;
const GUEST_SPEED = 2.3;
const P_SEAT = 8, P_ORDER = 18, P_REG = 12; // 待てる秒数
const foodPatience = (n) => 28 + n * 4;

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- 音（WebAudio の短い効果音） ----------
function createAudio() {
  let ctx = null, muted = false;
  const tone = (f, d, type = 'sine', v = 0.08, f2 = null, at = 0) => {
    if (muted || !ctx) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d + 0.02);
  };
  return {
    unlock() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } ctx?.resume?.(); },
    setMuted(m) { muted = m; },
    tap() { tone(660, 0.06, 'triangle', 0.05); },
    order() { tone(880, 0.08, 'sine', 0.06); tone(1320, 0.1, 'sine', 0.05, null, 0.07); },
    ready() { tone(1568, 0.25, 'sine', 0.05); },
    serve() { tone(740, 0.08, 'triangle', 0.06); tone(988, 0.12, 'triangle', 0.05, null, 0.06); },
    pay() { tone(1760, 0.12, 'square', 0.03); tone(2349, 0.25, 'square', 0.03, null, 0.09); },
    angry() { tone(220, 0.3, 'sawtooth', 0.04, 140); },
    clean() { tone(500, 0.12, 'triangle', 0.04, 900); },
    bell() { tone(1318, 0.5, 'sine', 0.05); tone(1046, 0.6, 'sine', 0.04, null, 0.18); },
  };
}

// ---------- テクスチャ ----------
function canvasTex(w, h, draw, repeat) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const woodFloor = () => canvasTex(256, 256, (g, w, h) => {
  const cols = ['#9a6a43', '#a87449', '#8f6140', '#b07c50'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = cols[i % 4]; g.fillRect(0, i * 32, w, 32);
    const off = (i * 97) % w;
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, i * 32, w, 2); g.fillRect(off, i * 32, 2, 32);
    for (let k = 0; k < 18; k++) { g.fillStyle = `rgba(60,30,10,${Math.random() * 0.12})`; g.fillRect(Math.random() * w, i * 32 + Math.random() * 30, 30 + Math.random() * 40, 1.5); }
  }
});
const boardTex = (name) => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#2f3a33'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8a6a44'; g.lineWidth = 16; g.strokeRect(0, 0, w, h);
  g.fillStyle = '#f3efe2'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center';
  g.fillText(name, w / 2, 70);
  g.font = '26px sans-serif'; g.textAlign = 'left';
  const rows = Object.values(MENU);
  rows.forEach((m, i) => { const y = 112 + i * 28; g.fillText(m.name, 60, y); g.textAlign = 'right'; g.fillText(`${m.price}`, w - 60, y); g.textAlign = 'left'; });
});

// ---------- 店のレイアウト ----------
function buildLayout(prop) {
  const W = prop.w;
  const z0 = 0;
  const backD = 0.6, stripEnd = 1.4, frontEnd = 1.95;
  const tables = [];
  const list = [...Array(prop.tables[1]).fill(4), ...Array(prop.tables[0]).fill(2)];
  const areaX0 = -W / 2 + 0.25, areaX1 = W / 2 - 1.25;
  const colW = 1.95;
  const cols = Math.max(1, Math.floor((areaX1 - areaX0 + 0.35) / colW));
  const span = areaX1 - areaX0;
  let z = frontEnd + 1.05, i = 0, id = 1;
  while (i < list.length) {
    const row = list.slice(i, i + cols);
    const deep = Math.max(...row.map((c) => (c === 4 ? 1.4 : 0.8)));
    row.forEach((cap, c) => {
      const x = row.length === 1 && cols > 1 ? areaX0 + span * 0.25 : areaX0 + span * ((c + 0.5) / cols);
      const tw = cap === 4 ? 0.8 : 0.7, td = cap === 4 ? 1.3 : 0.7;
      const cz = z + deep / 2;
      const seats = cap === 4
        ? [[-0.58, -0.33], [-0.58, 0.33], [0.58, -0.33], [0.58, 0.33]]
        : [[-0.56, 0], [0.56, 0]];
      tables.push({
        id: id++, cap, x, z: cz, w: tw, d: td,
        seats: seats.map(([dx, dz]) => ({ x: x + dx, z: cz + dz, face: dx < 0 ? Math.PI / 2 : -Math.PI / 2 })),
        svc: { x, z: cz + td / 2 + 0.42 },
        party: null, dirty: false, dishes: [],
      });
    });
    z += deep + 0.95;
    i += cols;
  }
  const D = Math.max(z + 0.3, 6);
  const regX = W / 2 - 1.55;
  const L = {
    W, D, z0, backD, stripEnd, frontEnd, tables,
    counterX0: -W / 2 + 0.9, // 正面カウンターの左端（左右の端が出入り口）
    counterX1: W / 2 - 1.0, // 正面カウンターの右端
    door: { x: W / 2 - 0.55, z: D },
    street: { x: W / 2 + 1.6, z: D + 1.3 },
    stations: {
      coffee: { id: 'coffee', name: 'コーヒーマシン', x: -W / 2 + 0.75, slots: 2 },
      espresso: { id: 'espresso', name: 'エスプレッソ', x: -W / 2 + 1.85, slots: 2 },
      toaster: { id: 'toaster', name: 'トースター', x: -W / 2 + 2.9, slots: 2 },
      showcase: { id: 'showcase', name: 'ショーケース', x: -W / 2 + 1.5, front: true, slots: 0 },
    },
    register: { x: regX, svc: { x: regX, z: (backD + stripEnd) / 2 + 0.1 }, line: (k) => ({ x: regX - k * 0.6, z: frontEnd + 0.45 }) },
  };
  for (const st of Object.values(L.stations)) st.svc = { x: st.x, z: (backD + stripEnd) / 2 + 0.05 };
  return L;
}

// ---------- 経路探索（格子の A*） ----------
function buildGrid(L) {
  const x0 = -L.W / 2, x1 = L.W / 2 + 2.6, z0 = L.z0, z1 = L.D + 2.2;
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL);
  const block = new Uint8Array(nx * nz);
  const rect = (ax, az, bx, bz) => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = x0 + (i + 0.5) * CELL, cz = z0 + (j + 0.5) * CELL;
      if (cx > ax && cx < bx && cz > az && cz < bz) block[j * nx + i] = 1;
    }
  };
  rect(-99, -99, 99, L.backD + 0.05); // 奥のカウンター
  rect(L.counterX0, L.stripEnd - 0.05, L.counterX1, L.frontEnd + 0.05); // 正面カウンター
  for (const t of L.tables) rect(t.x - t.w / 2 - 0.05, t.z - t.d / 2 - 0.05, t.x + t.w / 2 + 0.05, t.z + t.d / 2 + 0.05);
  rect(L.W / 2, -99, 99, L.D - 0.1); // 右の壁の外
  rect(-99, L.D - 0.12, L.door.x - 0.45, L.D + 0.12); // 正面の壁（扉以外）
  rect(L.door.x + 0.45, L.D - 0.12, L.W / 2 + 0.01, L.D + 0.12);
  const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz) ? 1 : block[j * nx + i];
  const cellOf = (x, z) => [Math.floor((x - x0) / CELL), Math.floor((z - z0) / CELL)];
  const center = (i, j) => ({ x: x0 + (i + 0.5) * CELL, z: z0 + (j + 0.5) * CELL });
  function nearestFree(i, j) {
    if (!at(i, j)) return [i, j];
    for (let r = 1; r < 8; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) === r && !at(i + di, j + dj)) return [i + di, j + dj];
    }
    return [i, j];
  }
  function los(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, n = Math.ceil(Math.hypot(dx, dz) / 0.08);
    for (let k = 1; k < n; k++) {
      const x = a.x + (dx * k) / n, z = a.z + (dz * k) / n;
      for (const [ox, oz] of [[0.09, 0.09], [-0.09, 0.09], [0.09, -0.09], [-0.09, -0.09]]) {
        const [i, j] = cellOf(x + ox, z + oz);
        if (at(i, j)) return false;
      }
    }
    return true;
  }
  function path(from, to) {
    const [si, sj] = nearestFree(...cellOf(from.x, from.z));
    const [ti, tj] = nearestFree(...cellOf(to.x, to.z));
    const N = nx * nz, g = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = [];
    const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const s = sj * nx + si;
    g[s] = 0; open.push([h(si, sj), s]);
    let found = false;
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, c] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (closed[c]) continue;
      closed[c] = 1;
      const ci = c % nx, cj = (c - ci) / nx;
      if (ci === ti && cj === tj) { found = true; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (at(ni, nj)) continue;
        if (di && dj && (at(ci + di, cj) || at(ci, cj + dj))) continue;
        const n = nj * nx + ni, ng = g[c] + (di && dj ? 1.414 : 1);
        if (ng < g[n]) { g[n] = ng; prev[n] = c; open.push([ng + h(ni, nj), n]); }
      }
    }
    if (!found) return [{ ...to }];
    const cells = [];
    for (let c = tj * nx + ti; c !== -1; c = prev[c]) cells.push(center(c % nx, Math.floor(c / nx)));
    cells.reverse();
    cells[cells.length - 1] = { ...to };
    // 見通しのきく点は飛ばして直線に
    const out = [];
    let a = { ...from }, k = 0;
    while (k < cells.length) {
      let far = k;
      for (let m = cells.length - 1; m > k; m--) if (los(a, cells[m])) { far = m; break; }
      out.push(cells[far]); a = cells[far]; k = far + 1;
    }
    return out;
  }
  return { path };
}

// ---------- 本体 ----------
export function createCafe({ canvas, overlay, hooks }) {
  const audio = createAudio();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c1630');
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 120);
  const hemi = new THREE.HemisphereLight('#fff1dc', '#4a3a2c', 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffe7c4', 2.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: woodFloor(), roughness: 0.7 }),
    wall: mat('#efe4d0', { roughness: 0.95 }),
    wainscot: mat('#6b4a33'),
    counter: mat('#5a3d2a', { roughness: 0.55 }),
    counterTop: mat('#d8cbb6', { roughness: 0.4 }),
    table: mat('#7a5236', { roughness: 0.5 }),
    chair: mat('#4b3526'),
    metal: mat('#c9ccd2', { metalness: 0.8, roughness: 0.3 }),
    dark: mat('#2b2a2e', { roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false }),
    white: mat('#f7f4ee', { roughness: 0.35 }),
    cake: mat('#f6d7a7'), cream: mat('#fffaf0'), berry: mat('#d6334b'),
    toast: mat('#d79a4f'), coffee: mat('#3a2216'), latte: mat('#c79a6a'),
    street: mat('#8d8a86', { roughness: 0.95 }), road: mat('#4c4b4f', { roughness: 0.95 }),
    plant: mat('#4f8a4b'), pot: mat('#b5643c'),
    lamp: new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffcc77', emissiveIntensity: 1.2 }),
    hit: new THREE.MeshBasicMaterial({ visible: false }),
    skin: [mat('#f2d0b0'), mat('#e0b48e'), mat('#c48d65'), mat('#8d5a3b')],
    hair: [mat('#2a1d16'), mat('#4a3020'), mat('#7a5634'), mat('#bfa078'), mat('#1a1a1a'), mat('#8f8f8f')],
    clothes: ['#c75c5c', '#5c86c7', '#6fae6a', '#d6a84a', '#8a6fc7', '#4ab0b0', '#e0e0e0', '#555a66', '#c78a5c', '#d77fa1'].map((c) => mat(c)),
    pants: [mat('#2f3646'), mat('#3d3a35'), mat('#5a4a3a'), mat('#24282f')],
    apron: mat('#3d5a45'), shirt: mat('#f4f1ea'),
  };
  const box = (w, h, d, m, x = 0, y = 0, z = 0, parent = scene) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
    parent.add(o); return o;
  };
  const cyl = (rt, rb, h, m, x = 0, y = 0, z = 0, parent = scene, seg = 14) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
    parent.add(o); return o;
  };

  // 人の形（共有ジオメトリ）
  const G = {
    body: new THREE.CylinderGeometry(0.15, 0.21, 0.6, 10),
    legs: new THREE.BoxGeometry(0.3, 0.42, 0.18),
    head: new THREE.SphereGeometry(0.15, 14, 10),
    hair: new THREE.SphereGeometry(0.158, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    apron: new THREE.BoxGeometry(0.3, 0.5, 0.04),
    cup: new THREE.CylinderGeometry(0.045, 0.035, 0.08, 10),
    saucer: new THREE.CylinderGeometry(0.075, 0.075, 0.012, 14),
    liquid: new THREE.CylinderGeometry(0.04, 0.04, 0.005, 10),
    glassCup: new THREE.CylinderGeometry(0.045, 0.04, 0.13, 10),
    plate: new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16),
    cake: new THREE.CylinderGeometry(0.06, 0.06, 0.07, 3),
    toast: new THREE.BoxGeometry(0.13, 0.03, 0.12),
  };
  function makePerson(owner = false) {
    const g = new THREE.Group();
    const inner = new THREE.Group(); g.add(inner);
    const add = (geo, m, y, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); o.castShadow = true; inner.add(o); return o; };
    add(G.legs, owner ? M.pants[3] : pick(M.pants), 0.21);
    add(G.body, owner ? M.shirt : pick(M.clothes), 0.72);
    if (owner) add(G.apron, M.apron, 0.62, 0.17);
    const skin = pick(M.skin);
    add(G.head, skin, 1.17);
    add(G.hair, owner ? M.hair[0] : pick(M.hair), 1.19);
    g.userData.inner = inner;
    scene.add(g);
    return g;
  }

  let L = null, grid = null, storeRoot = null, hits = [], showcaseCakes = [];
  const labels = [];
  function mkLabel(cls) {
    const el = document.createElement('div');
    el.className = `cafe-lbl ${cls}`;
    overlay.appendChild(el);
    const l = { el, html: null, pos: new THREE.Vector3(), set(h) { if (h !== this.html) { this.html = h; el.innerHTML = h; el.style.display = h ? '' : 'none'; } } };
    l.set('');
    labels.push(l);
    return l;
  }
  function clearLabels() { for (const l of labels) l.el.remove(); labels.length = 0; }

  function buildStore(prop, name) {
    if (storeRoot) {
      scene.remove(storeRoot);
      storeRoot.traverse((o) => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); });
    }
    clearLabels();
    L = buildLayout(prop);
    grid = buildGrid(L);
    const R = storeRoot = new THREE.Group();
    scene.add(R);
    hits = [];
    const { W, D } = L;
    // 床・外
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.floor);
    floor.material.map.repeat.set(W / 2, D / 2);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, D / 2); floor.receiveShadow = true; R.add(floor);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(W + 8, 2.4), M.street);
    walk.rotation.x = -Math.PI / 2; walk.position.set(1, -0.01, D + 1.2); walk.receiveShadow = true; R.add(walk);
    const side = new THREE.Mesh(new THREE.PlaneGeometry(4, D + 0.2), M.street);
    side.rotation.x = -Math.PI / 2; side.position.set(W / 2 + 2, -0.012, D / 2); side.receiveShadow = true; R.add(side);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, 6), M.road);
    road.rotation.x = -Math.PI / 2; road.position.set(0, -0.02, D + 5.4); R.add(road);
    // 壁（奥と左だけ。手前と右は見せるために低い腰壁）
    box(W + 0.2, 2.6, 0.12, M.wall, 0, 1.3, -0.06, R);
    box(0.12, 2.6, D, M.wall, -W / 2 - 0.06, 1.3, D / 2, R);
    box(W + 0.2, 0.8, 0.13, M.wainscot, 0, 0.4, -0.0, R);
    box(0.13, 0.8, D, M.wainscot, -W / 2 - 0.0, 0.4, D / 2, R);
    box(L.door.x - 0.45 + W / 2, 0.45, 0.1, M.wainscot, (-W / 2 + L.door.x - 0.45) / 2, 0.225, D, R);
    box(W / 2 - L.door.x - 0.45, 0.45, 0.1, M.wainscot, (L.door.x + 0.45 + W / 2) / 2, 0.225, D, R);
    box(0.1, 0.45, D, M.wainscot, W / 2, 0.225, D / 2, R);
    // 窓（左の壁）
    for (let z = 2.5; z < D - 1; z += 2.4) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1), new THREE.MeshBasicMaterial({ color: '#bfe3ff' }));
      win.rotation.y = Math.PI / 2; win.position.set(-W / 2 + 0.01, 1.55, z); R.add(win);
      win.userData.window = true;
      box(0.06, 0.08, 1.5, M.wainscot, -W / 2 + 0.03, 0.98, z, R);
    }
    // メニュー黒板
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshStandardMaterial({ map: boardTex(name) }));
    board.position.set(W / 2 - 1.3, 1.85, 0.01); R.add(board);
    // 奥のカウンター
    box(W, 0.9, L.backD, M.counter, 0, 0.45, L.backD / 2, R);
    box(W, 0.05, L.backD + 0.04, M.counterTop, 0, 0.92, L.backD / 2, R);
    // 正面カウンター
    const fw = L.counterX1 - L.counterX0, fz = (L.stripEnd + L.frontEnd) / 2, fd = L.frontEnd - L.stripEnd;
    box(fw, 1.0, fd, M.counter, L.counterX0 + fw / 2, 0.5, fz, R);
    box(fw + 0.04, 0.05, fd + 0.08, M.counterTop, L.counterX0 + fw / 2, 1.02, fz, R);
    // 機械
    const st = L.stations;
    const hitBox = (w, h, d, x, y, z, target) => { const o = box(w, h, d, M.hit, x, y, z, R); o.castShadow = o.receiveShadow = false; o.userData.target = target; hits.push(o); };
    { const s = st.coffee; box(0.5, 0.55, 0.4, M.dark, s.x, 1.22, 0.3, R); box(0.16, 0.18, 0.16, M.glass, s.x - 0.1, 1.04, 0.42, R); box(0.16, 0.18, 0.16, M.glass, s.x + 0.12, 1.04, 0.42, R); }
    { const s = st.espresso; box(0.6, 0.42, 0.42, M.metal, s.x, 1.16, 0.3, R); box(0.5, 0.06, 0.3, M.dark, s.x, 1.4, 0.3, R); cyl(0.08, 0.08, 0.28, M.dark, s.x + 0.42, 1.09, 0.3, R); }
    { const s = st.toaster; box(0.5, 0.3, 0.4, M.metal, s.x, 1.1, 0.3, R); box(0.36, 0.14, 0.02, M.dark, s.x, 1.1, 0.51, R); }
    { const s = st.showcase; box(0.9, 0.36, 0.45, M.glass, s.x, 1.23, fz, R); box(0.9, 0.04, 0.45, M.white, s.x, 1.06, fz, R); }
    showcaseCakes = [];
    for (let k = 0; k < 6; k++) {
      const c = new THREE.Mesh(G.cake, M.cake); c.position.set(st.showcase.x - 0.3 + (k % 3) * 0.3, 1.13, fz + (k < 3 ? -0.08 : 0.1)); c.rotation.y = k; R.add(c); showcaseCakes.push(c);
    }
    for (const s of Object.values(st)) {
      const z = s.front ? fz : 0.3;
      hitBox(0.95, 1.2, s.front ? 1.0 : 1.2, s.x, 0.9, s.front ? fz : 0.6, { kind: 'station', id: s.id });
      s.label = mkLabel('st'); s.label.pos.set(s.x, s.front ? 1.6 : 1.75, z);
      s.jobs = []; s.ready = [];
    }
    // レジ
    { const r = L.register; box(0.36, 0.2, 0.3, M.dark, r.x, 1.15, fz, R); box(0.3, 0.2, 0.03, M.dark, r.x, 1.32, fz - 0.08, R).rotation.x = -0.4;
      hitBox(0.9, 1.4, 1.6, r.x, 0.7, fz + 0.3, { kind: 'register' });
      r.label = mkLabel('reg'); r.label.pos.set(r.x, 1.75, fz); }
    // テーブル
    for (const t of L.tables) {
      box(t.w, 0.04, t.d, M.table, t.x, 0.72, t.z, R);
      cyl(0.04, 0.04, 0.7, M.chair, t.x, 0.35, t.z, R, 8);
      cyl(0.22, 0.22, 0.02, M.chair, t.x, 0.01, t.z, R);
      for (const s of t.seats) {
        const dx = Math.sign(s.x - t.x);
        box(0.4, 0.05, 0.4, M.chair, s.x, 0.45, s.z, R);
        box(0.05, 0.5, 0.4, M.chair, s.x + dx * 0.18, 0.72, s.z, R);
        for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) box(0.04, 0.44, 0.04, M.chair, s.x + lx, 0.22, s.z + lz, R);
      }
      hitBox(t.w + 1.2, 1.6, t.d + 0.7, t.x, 0.8, t.z + 0.1, { kind: 'table', id: t.id });
      t.label = mkLabel('tb'); t.label.pos.set(t.x, 1.75, t.z);
    }
    // 照明・観葉植物
    for (const t of L.tables) { cyl(0.005, 0.005, 0.9, M.dark, t.x, 2.15, t.z, R, 4); cyl(0.06, 0.16, 0.14, M.lamp, t.x, 1.65, t.z, R, 12).castShadow = false; }
    cyl(0.18, 0.14, 0.32, M.pot, -W / 2 + 0.3, 0.16, D - 0.3, R);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), M.plant); leaf.position.set(-W / 2 + 0.3, 0.62, D - 0.3); leaf.castShadow = true; R.add(leaf);
    L.doorLabel = mkLabel('door'); L.doorLabel.pos.set(L.door.x, 1.9, D + 0.3);
    // 影の範囲
    Object.assign(sun.shadow.camera, { left: -D, right: D, top: D, bottom: -D, near: 1, far: 60 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(0, 0, D / 2);
    sun.position.set(-W * 0.6 - 4, 12, D / 2 - 5);
    // 店主
    if (!owner.mesh) owner.mesh = makePerson(true);
    owner.label = mkLabel('own');
    resetOwner();
    fitCamera();
  }

  // ---------- 状態 ----------
  const owner = { mesh: null, label: null, x: 0, z: 1, path: [], task: null, busy: 0, busyMax: 1, tray: [], face: 0 };
  let queue = []; // [{kind, id}]
  let day = null; // 営業中の1日
  let paused = false;
  let speedT = 0;

  function resetOwner() {
    owner.x = 0; owner.z = (L.backD + L.stripEnd) / 2; owner.path = []; owner.task = null; owner.busy = 0; owner.tray = [];
    owner.mesh.position.set(owner.x, 0, owner.z);
    owner.mesh.rotation.y = 0;
    queue = [];
  }

  // ---------- 1日の営業 ----------
  let pid = 0;
  function startDay(ds, { hints = false } = {}) {
    const { arrivals } = S.openDay(ds);
    day = {
      ds, arrivals, next: 0, t: 0, ended: false, hints,
      parties: [], items: [], regLine: [], doorLine: [],
      stats: { sales: 0, customers: 0, parties: 0, angry: 0, lost: 0, scores: [] },
      hudT: 0,
    };
    for (const t of L.tables) { t.party = null; t.dirty = false; clearDishes(t); }
    for (const s of Object.values(L.stations)) { s.jobs = []; s.ready = []; }
    resetOwner();
    paused = false;
    updateShowcase();
    audio.bell();
    return day;
  }

  function clearDishes(t) { for (const d of t.dishes) { storeRoot.remove(d); } t.dishes = []; }
  function addDish(t, seatIdx, id) {
    const s = t.seats[seatIdx % t.seats.length];
    const g = new THREE.Group();
    const k = t.dishes.filter((d) => d.userData.seat === seatIdx).length;
    const px = t.x + (s.x - t.x) * 0.42, pz = s.z + (k ? 0.13 : -0.05) * (t.cap === 4 ? 0.6 : 1);
    const m = MENU[id];
    if (m.kind === 'drink') {
      if (id === 'iced') { const c = new THREE.Mesh(G.glassCup, M.glass); c.position.y = 0.065; g.add(c); const l = new THREE.Mesh(G.glassCup, M.coffee); l.scale.set(0.85, 0.75, 0.85); l.position.y = 0.05; g.add(l); }
      else { g.add(new THREE.Mesh(G.saucer, M.white)); const c = new THREE.Mesh(G.cup, M.white); c.position.y = 0.045; g.add(c); const l = new THREE.Mesh(G.liquid, id === 'latte' ? M.latte : M.coffee); l.position.y = 0.086; g.add(l); }
    } else {
      g.add(new THREE.Mesh(G.plate, M.white));
      const f = new THREE.Mesh(id === 'cake' ? G.cake : G.toast, id === 'cake' ? M.cake : M.toast);
      f.position.y = id === 'cake' ? 0.04 : 0.022; g.add(f);
    }
    g.position.set(px, 0.745, pz);
    g.userData.seat = seatIdx;
    storeRoot.add(g);
    t.dishes.push(g);
  }
  function updateShowcase() {
    const n = day ? Math.min(6, S.stockOf(day.ds, 'cake')) : 3;
    showcaseCakes.forEach((c, i) => (c.visible = i < n));
  }

  function spawnParty(a) {
    const p = {
      id: ++pid, size: a.size, state: 'entering', t: 0, table: null, items: [], members: [],
      waits: { seat: 0, order: 0, food: 0, reg: 0 }, penalty: 0, reasons: [], foodN: 0,
    };
    for (let k = 0; k < a.size; k++) {
      const mesh = makePerson();
      const x = L.street.x + rnd(-0.2, 0.6) + k * 0.4, z = L.street.z + rnd(-0.2, 0.2);
      mesh.position.set(x, 0, z);
      p.members.push({ mesh, x, z, path: [], seat: k, sit: false, bob: rnd(0, 6) });
    }
    walkMembers(p, () => ({ x: L.door.x - 0.1 + rnd(-0.2, 0.2), z: L.D - 0.5 }), GUEST_SPEED);
    day.parties.push(p);
    day.stats.parties++;
  }
  function walkMembers(p, targetFn) {
    p.members.forEach((m, k) => { m.sit = false; m.path = grid.path(m, targetFn(k)); });
  }
  const membersArrived = (p) => p.members.every((m) => !m.path.length);

  function seatParty(p) {
    const free = L.tables.filter((t) => !t.party && !t.dirty && t.cap >= p.size).sort((a, b) => a.cap - b.cap);
    if (!free.length) return false;
    const t = free[0];
    t.party = p; p.table = t; p.state = 'seating';
    p.members.forEach((m, k) => { m.path = grid.path(m, t.seats[k]); m.seatIdx = k; });
    day.doorLine = day.doorLine.filter((q) => q !== p);
    return true;
  }

  function takeOrder(p) {
    p.state = 'waitFood'; p.t = 0;
    p.members.forEach((m, k) => {
      const o = S.pickOrder(day.ds);
      p.penalty += o.penalty; p.reasons.push(...o.reasons);
      for (const id of o.items) {
        const it = { id, party: p, seat: k, state: 'pending', t: performance.now() };
        p.items.push(it); day.items.push(it);
      }
    });
    updateShowcase();
    if (!p.items.length) { leave(p, 'nodrink'); return; }
    p.foodN = p.items.length;
    audio.order();
  }

  // 満足度（0〜100）
  function scoreOf(p) {
    let s = 78 - p.penalty;
    const w = p.waits, reasons = [...p.reasons.map((r) => [r, 15])];
    const add = (key, v) => { if (v > 0) { s -= v; reasons.push([key, v]); } };
    add('slowOrder', Math.max(0, w.order - 7) * 3);
    add('slowFood', Math.max(0, w.food - (12 + 3 * p.foodN)) * 2.5);
    add('slowPay', Math.max(0, w.reg - 4) * 4);
    reasons.sort((a, b) => b[1] - a[1]);
    return { score: Math.max(0, Math.min(100, Math.round(s))), reasons: reasons.map((r) => r[0]) };
  }

  function dropItems(p) {
    day.items = day.items.filter((it) => it.party !== p);
    for (const s of Object.values(L.stations)) { s.jobs = s.jobs.filter((j) => j.item.party !== p); s.ready = s.ready.filter((it) => it.party !== p); }
    owner.tray = owner.tray.filter((it) => it.party !== p);
  }

  function leave(p, why) {
    const t = p.table;
    if (t) { t.party = null; if (t.dishes.length) t.dirty = true; }
    day.doorLine = day.doorLine.filter((q) => q !== p);
    dropItems(p);
    p.state = 'leaving';
    if (why === 'full') { day.stats.lost++; }
    else {
      day.stats.angry++;
      day.stats.scores.push({ score: why === 'ignored' ? 5 : why === 'nodrink' ? 15 : 10, reasons: [why] });
      audio.angry();
    }
    walkMembers(p, (k) => ({ x: L.street.x + 1.5 + k * 0.4, z: L.street.z + 0.3 }));
  }

  function toRegister(p) {
    const t = p.table;
    t.party = null; t.dirty = true; p.table = null;
    p.state = 'toReg'; p.t = 0;
    day.regLine.push(p);
    layoutRegLine();
  }
  function layoutRegLine() {
    day.regLine.forEach((p, i) => {
      const spot = L.register.line(i);
      p.members.forEach((m, k) => { m.path = grid.path(m, { x: spot.x - k * 0.18, z: spot.z + k * 0.35 }); m.sit = false; });
    });
  }
  function checkout(p) {
    const served = p.items.filter((it) => it.state === 'served').map((it) => it.id);
    const amount = served.reduce((a, id) => a + MENU[id].price, 0);
    S.sell(day.ds, amount, served);
    day.stats.sales += amount;
    day.stats.customers += p.size;
    day.stats.scores.push(scoreOf(p));
    day.regLine = day.regLine.filter((q) => q !== p);
    p.state = 'leaving';
    walkMembers(p, (k) => ({ x: L.street.x + 1.5 + k * 0.4, z: L.street.z + 0.3 }));
    layoutRegLine();
    floatText(`+¥${amount.toLocaleString()}`, L.register.label.pos, 'money');
    audio.pay();
  }

  // ---------- 店主の作業 ----------
  function targetPos(tg) {
    if (tg.kind === 'table') return L.tables.find((t) => t.id === tg.id).svc;
    if (tg.kind === 'station') return L.stations[tg.id].svc;
    return L.register.svc;
  }
  function perform(tg) {
    let busy = 0;
    if (tg.kind === 'table') {
      const t = L.tables.find((x) => x.id === tg.id);
      const p = t.party;
      if (p && p.state === 'waitOrder') { takeOrder(p); busy = 0.45; }
      else if (p && (p.state === 'waitFood' || p.state === 'eating')) {
        const mine = owner.tray.filter((it) => it.party === p);
        for (const it of mine) { it.state = 'served'; addDish(t, it.seat, it.id); busy += 0.15; }
        owner.tray = owner.tray.filter((it) => it.party !== p);
        if (mine.length) audio.serve();
        if (p.state === 'waitFood' && p.items.every((it) => it.state === 'served')) { p.state = 'eating'; p.t = 0; p.eat = rnd(3.5, 5.5); }
      } else if (!p && t.dirty) { clearDishes(t); t.dirty = false; busy = 0.55; audio.clean(); }
    } else if (tg.kind === 'station') {
      const s = L.stations[tg.id];
      while (s.ready.length && owner.tray.length < TRAY) { const it = s.ready.shift(); it.state = 'carried'; owner.tray.push(it); busy += 0.12; }
      const pend = () => day.items.find((it) => it.state === 'pending' && MENU[it.id].station === s.id);
      if (s.id === 'showcase') {
        let it;
        while (owner.tray.length < TRAY && (it = pend())) { it.state = 'carried'; owner.tray.push(it); busy += 0.3; }
      } else {
        let it;
        while (s.jobs.length < s.slots && (it = pend())) { it.state = 'making'; s.jobs.push({ item: it, t: 0, dur: MENU[it.id].make }); busy += 0.25; }
      }
    } else if (tg.kind === 'register') {
      const waiting = day.regLine.filter((p) => p.state === 'atReg');
      for (const p of waiting) { checkout(p); busy += 0.5; }
    }
    if (!busy) { floatText('…', owner.label.pos, 'noop'); busy = 0.15; }
    owner.busy = owner.busyMax = busy;
  }

  // ---------- 入力 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt = null;
  function onDown(e) { audio.unlock(); downAt = { x: e.clientX, y: e.clientY }; }
  function onUp(e) {
    if (!downAt || !day || day.ended || paused) return;
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 14) return;
    downAt = null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hits, false)[0];
    if (!hit) return;
    if (queue.length >= 6) { floatText('いっぱい', owner.label.pos, 'noop'); return; }
    queue.push({ ...hit.object.userData.target });
    audio.tap();
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  // ---------- 表示（ラベル） ----------
  const floats = [];
  function floatText(text, pos, cls) {
    const el = document.createElement('div');
    el.className = `cafe-float ${cls}`;
    el.textContent = text;
    overlay.appendChild(el);
    floats.push({ el, pos: pos.clone(), t: 0 });
  }
  const ring = (p, inner) => {
    p = Math.max(0, Math.min(1, p));
    const c = p > 0.5 ? '#5ec27a' : p > 0.25 ? '#f2b33d' : '#e5484d';
    return `<div class="bub" style="--p:${p.toFixed(2)};--c:${c}"><span>${inner}</span></div>`;
  };
  const qBadge = (match) => {
    const n = []; if (owner.task && match(owner.task)) n.push('▶');
    queue.forEach((q, i) => { if (match(q)) n.push(i + 1); });
    return n.length ? `<span class="qn">${n.join('·')}</span>` : '';
  };
  function updateLabels() {
    if (!L) return;
    for (const t of L.tables) {
      const p = t.party;
      let inner = '';
      if (day && p) {
        if (p.state === 'waitOrder') inner = ring(1 - p.t / P_ORDER, '📝');
        else if (p.state === 'waitFood') {
          const left = p.items.filter((it) => it.state !== 'served').map((it) => MENU[it.id].icon).join('');
          inner = ring(1 - p.t / foodPatience(p.foodN), `<small>${left}</small>`);
        } else if (p.state === 'eating') inner = '<div class="bub calm"><span>😋</span></div>';
      } else if (t.dirty) inner = '<div class="bub calm"><span>🧽</span></div>';
      t.label.set(day ? `<span class="no">${t.id}</span>${inner}${qBadge((q) => q.kind === 'table' && q.id === t.id)}` : `<span class="no">${t.id}</span>`);
    }
    for (const s of Object.values(L.stations)) {
      if (!day) { s.label.set(''); continue; }
      const jobs = s.jobs.map((j) => `<span class="job" style="--p:${(j.t / j.dur).toFixed(2)}">${MENU[j.item.id].icon}</span>`).join('');
      const ready = s.ready.map((it) => `<span class="rdy">${MENU[it.id].icon}<i>${it.party.table?.id ?? ''}</i></span>`).join('');
      const pend = day.items.filter((it) => it.state === 'pending' && MENU[it.id].station === s.id).length;
      const p = pend ? `<span class="pend">あと${pend}</span>` : '';
      s.label.set(jobs || ready || p ? `<div class="row">${ready}${jobs}${p}</div>${qBadge((q) => q.kind === 'station' && q.id === s.id)}` : qBadge((q) => q.kind === 'station' && q.id === s.id));
    }
    {
      const w = day ? day.regLine.filter((p) => p.state === 'atReg') : [];
      const worst = w.reduce((a, p) => Math.max(a, p.t), 0);
      L.register.label.set(day ? `${w.length ? ring(1 - worst / P_REG, `💴${w.length > 1 ? `<small>×${w.length}</small>` : ''}`) : ''}${qBadge((q) => q.kind === 'register')}` : '');
    }
    {
      const w = day ? day.doorLine : [];
      const worst = w.reduce((a, p) => Math.max(a, p.t), 0);
      L.doorLabel.set(w.length ? ring(1 - worst / P_SEAT, `<small>満席…${w.length > 1 ? `×${w.length}` : ''}</small>`) : '');
    }
    owner.label.pos.set(owner.x, 1.65, owner.z);
    const tray = owner.tray.map((it) => `<span>${MENU[it.id].icon}<i>${it.party.table?.id ?? ''}</i></span>`).join('');
    const busy = owner.busy > 0 ? `<span class="busy" style="--p:${(1 - owner.busy / owner.busyMax).toFixed(2)}"></span>` : '';
    owner.label.set(day ? `${tray ? `<div class="tray">${tray}</div>` : ''}${busy}` : '');
  }
  const v3 = new THREE.Vector3();
  function placeLabels(dt) {
    const w = vw, h = vh;
    const put = (el, pos) => {
      v3.copy(pos).project(camera);
      el.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -100%)`;
    };
    for (const l of labels) if (l.html) put(l.el, l.pos);
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.t += dt; f.pos.y += dt * 0.5;
      put(f.el, f.pos);
      f.el.style.opacity = String(Math.max(0, 1 - f.t / 1.2));
      if (f.t > 1.2) { f.el.remove(); floats.splice(i, 1); }
    }
  }

  // ---------- 移動 ----------
  function stepAlong(o, path, speed, dt) {
    let d = speed * dt;
    while (d > 0 && path.length) {
      const p = path[0], dx = p.x - o.x, dz = p.z - o.z, L2 = Math.hypot(dx, dz);
      if (L2 > 1e-4) o.face = Math.atan2(dx, dz);
      if (L2 <= d) { o.x = p.x; o.z = p.z; path.shift(); d -= L2; }
      else { o.x += (dx / L2) * d; o.z += (dz / L2) * d; d = 0; }
    }
  }
  const turn = (mesh, target, dt) => {
    let a = target - mesh.rotation.y;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    mesh.rotation.y += a * Math.min(1, dt * 12);
  };

  function updateDay(dt) {
    const D = day;
    const S_ = D.stats;
    D.t += dt;
    // 来店
    while (D.next < D.arrivals.length && D.arrivals[D.next].t * DAY_SEC <= D.t) spawnParty(D.arrivals[D.next++]);
    // 機械
    for (const s of Object.values(L.stations)) {
      for (const j of s.jobs) j.t += dt;
      const done = s.jobs.filter((j) => j.t >= j.dur);
      if (done.length) {
        s.jobs = s.jobs.filter((j) => j.t < j.dur);
        for (const j of done) { j.item.state = 'ready'; s.ready.push(j.item); }
        audio.ready();
      }
    }
    // 客
    for (const p of D.parties) {
      p.t += dt;
      for (const m of p.members) {
        const moving = m.path.length > 0;
        stepAlong(m, m.path, GUEST_SPEED, dt);
        m.mesh.position.set(m.x, 0, m.z);
        if (moving) { m.bob += dt * 11; m.mesh.userData.inner.position.y = Math.abs(Math.sin(m.bob)) * 0.04; turn(m.mesh, m.face, dt); }
      }
      switch (p.state) {
        case 'entering':
          if (membersArrived(p)) { p.state = 'waitSeat'; p.t = 0; if (!seatParty(p)) day.doorLine.push(p); }
          break;
        case 'waitSeat':
          p.waits.seat = p.t;
          if (seatParty(p)) break;
          if (p.t > P_SEAT) leave(p, 'full');
          break;
        case 'seating':
          if (membersArrived(p)) {
            p.state = 'waitOrder'; p.t = 0;
            p.members.forEach((m, k) => { m.sit = true; m.mesh.rotation.y = p.table.seats[k].face; m.mesh.userData.inner.position.y = 0.2; });
          }
          break;
        case 'waitOrder':
          p.waits.order = p.t;
          if (p.t > P_ORDER) leave(p, 'ignored');
          break;
        case 'waitFood':
          p.waits.food = p.t;
          if (p.t > foodPatience(p.foodN)) leave(p, 'nofood');
          break;
        case 'eating':
          if (p.t > p.eat) toRegister(p);
          break;
        case 'toReg':
          if (membersArrived(p)) { p.state = 'atReg'; p.t = 0; const r = L.register; p.members.forEach((m) => turn(m.mesh, Math.atan2(r.x - m.x, r.svc.z - m.z), 1)); }
          break;
        case 'atReg':
          p.waits.reg = p.t;
          if (p.t > P_REG) { p.penalty += 10; checkout(p); }
          break;
        case 'leaving':
          if (membersArrived(p)) p.gone = true;
          break;
      }
    }
    for (const p of D.parties) if (p.gone) for (const m of p.members) scene.remove(m.mesh);
    D.parties = D.parties.filter((p) => !p.gone);
    if (auto && !queue.length && !owner.task && owner.busy <= 0) { const tg = autoPick(); if (tg) queue.push(tg); }
    // 店主
    if (owner.busy > 0) owner.busy -= dt;
    else if (owner.task && !owner.path.length) { perform(owner.task); owner.task = null; }
    else if (!owner.task && queue.length) { owner.task = queue.shift(); owner.path = grid.path(owner, targetPos(owner.task)); }
    const moving = owner.path.length > 0;
    stepAlong(owner, owner.path, OWNER_SPEED, dt);
    owner.mesh.position.set(owner.x, 0, owner.z);
    if (moving) { speedT += dt * 13; owner.mesh.userData.inner.position.y = Math.abs(Math.sin(speedT)) * 0.05; turn(owner.mesh, owner.face, dt); }
    else owner.mesh.userData.inner.position.y = 0;
    // 閉店
    if (D.t >= DAY_SEC && D.next >= D.arrivals.length && !D.parties.length && !D.ended) {
      D.ended = true;
      queue = []; owner.task = null;
      hooks.dayEnd?.({ ...S_ });
    }
    D.hudT -= dt;
    if (D.hudT <= 0) { D.hudT = 0.15; hooks.hud?.(hud()); }
  }

  // デバッグ用の自動操作（?debug で window.__cafe.engine.setAuto(true)）
  let auto = false;
  function autoPick() {
    const D = day;
    if (D.regLine.some((p) => p.state === 'atReg')) return { kind: 'register' };
    if (owner.tray.length < TRAY) for (const s of Object.values(L.stations)) if (s.ready.length) return { kind: 'station', id: s.id };
    if (owner.tray.length) { const it = owner.tray[0]; if (it.party.table) return { kind: 'table', id: it.party.table.id }; }
    const w = D.parties.find((p) => p.state === 'waitOrder');
    if (w) return { kind: 'table', id: w.table.id };
    for (const s of Object.values(L.stations)) {
      const pend = D.items.some((it) => it.state === 'pending' && MENU[it.id].station === s.id);
      if (pend && (s.id === 'showcase' || s.jobs.length < s.slots)) return { kind: 'station', id: s.id };
    }
    const t = L.tables.find((x) => x.dirty && !x.party);
    if (t) return { kind: 'table', id: t.id };
    return null;
  }

  function hud() {
    const D = day;
    const min = Math.min(CLOSE_MIN, OPEN_MIN + (D.t / DAY_SEC) * (CLOSE_MIN - OPEN_MIN));
    const clock = D.t >= DAY_SEC ? '閉店' : `${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
    const tickets = D.parties.filter((p) => p.table && (p.state === 'waitFood' || p.state === 'eating') && p.items.some((it) => it.state !== 'served'))
      .map((p) => ({ table: p.table.id, items: p.items.map((it) => ({ icon: MENU[it.id].icon, st: it.state })) }));
    let hint = '';
    if (D.hints) {
      if (D.regLine.some((p) => p.state === 'atReg')) hint = 'レジで会計待ち。レジをタップ';
      else if (owner.tray.length) hint = 'トレーの品を、番号の席へ運ぼう（テーブルをタップ）';
      else if (Object.values(L.stations).some((s) => s.ready.length)) hint = 'できあがり。機械をタップして受け取ろう';
      else if (D.items.some((it) => it.state === 'pending')) hint = '注文の品を作ろう。カウンターの機械やショーケースをタップ';
      else if (D.parties.some((p) => p.state === 'waitOrder')) hint = '📝 の席をタップして注文を取ろう';
      else if (L.tables.some((t) => t.dirty)) hint = '🧽 のテーブルをタップして片付けよう（片付けないと次の客が座れない）';
      else if (queue.length === 0 && D.t < 3) hint = 'お客さんを待とう。タップした順に店主が動きます（6つまで予約できる）';
    }
    return { clock, progress: Math.min(1, D.t / DAY_SEC), sales: D.stats.sales, cash: D.ds.cash, customers: D.stats.customers, tickets, hint, queue: queue.length + (owner.task ? 1 : 0) };
  }

  // ---------- カメラ ----------
  let vw = 1, vh = 1;
  function fitCamera() {
    if (!L) return;
    camera.aspect = vw / vh;
    camera.clearViewOffset();
    const portrait = vw < vh;
    const pitch = THREE.MathUtils.degToRad(portrait ? 60 : 50), yaw = THREE.MathUtils.degToRad(portrait ? 10 : 14);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const pts = [];
    for (const x of [-L.W / 2, L.W / 2 + 0.4]) for (const z of [0.3, L.D + 0.7]) for (const y of [0, 1.4]) pts.push(new THREE.Vector3(x, y, z));
    const look = new THREE.Vector3(0.2, 0.5, L.D / 2 + 0.3);
    const ext = () => {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { const q = p.clone().project(camera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      return { x0, x1, y0, y1 };
    };
    const place = (d) => { camera.position.copy(look).addScaledVector(dir, d); camera.lookAt(look); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
    let lo = 2, hi = 80;
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      place(mid);
      const e = ext();
      // 上はラベル、下は伝票の分だけ余白を残す
      if (e.x1 - e.x0 < 1.94 && e.y1 - e.y0 < 1.66) hi = mid; else lo = mid;
    }
    place(hi);
    const e = ext();
    const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2 + 0.02;
    camera.setViewOffset(vw, vh, (cx * vw) / 2, (-cy * vh) / 2, vw, vh);
    camera.updateProjectionMatrix();
  }
  function resize(w, h) { vw = Math.max(1, w); vh = Math.max(1, h); renderer.setSize(vw, vh, false); fitCamera(); }

  // 時刻で窓の光を変える
  const cMorning = new THREE.Color('#ffe2b8'), cNoon = new THREE.Color('#fff6ea'), cEve = new THREE.Color('#ffb070'), cNight = new THREE.Color('#7f8fc0');
  const tmpC = new THREE.Color();
  function light(f) {
    if (f < 0.4) tmpC.copy(cMorning).lerp(cNoon, f / 0.4);
    else if (f < 0.85) tmpC.copy(cNoon).lerp(cEve, (f - 0.4) / 0.45);
    else tmpC.copy(cEve).lerp(cNight, Math.min(1, (f - 0.85) / 0.25));
    sun.color.copy(tmpC);
    sun.intensity = f > 1 ? 0.9 : 2.0 - Math.max(0, f - 0.7) * 2.5;
    storeRoot?.traverse((o) => { if (o.userData.window) o.material.color.copy(tmpC).multiplyScalar(0.95); });
  }

  // ---------- ループ ----------
  let last = performance.now(), raf = 0, frames = 0, slow = 0, disposed = false, lightT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frames++; if (dt > 0.03) slow++;
    if (frames === 120) {
      if (slow > 50 && renderer.shadowMap.enabled) {
        renderer.shadowMap.enabled = false; pixelRatio = Math.min(pixelRatio, 1.25); renderer.setPixelRatio(pixelRatio); resize(vw, vh);
        scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
      }
      frames = slow = 0;
    }
    for (let k = 0; k < api.timeScale && day && !day.ended && !paused; k++) updateDay(dt);
    lightT -= dt;
    if (lightT <= 0) { lightT = 0.5; light(day ? day.t / DAY_SEC : 1.1); }
    updateLabels();
    placeLabels(dt);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function endDayVisual() {
    if (!day) return;
    for (const p of day.parties) for (const m of p.members) scene.remove(m.mesh);
    day = null;
    if (L) for (const t of L.tables) { t.party = null; t.dirty = false; clearDishes(t); }
    resetOwner();
  }

  const api = {
    audio,
    loadStore(propId, name) { endDayVisual(); buildStore(propById(propId), name); },
    startDay,
    endDayVisual,
    setPaused(v) { paused = v; },
    setAuto(v) { auto = v; },
    debugState() {
      if (!day) return null;
      return {
        t: day.t.toFixed(1), owner: { x: owner.x.toFixed(2), z: owner.z.toFixed(2), task: owner.task, q: queue.length, busy: owner.busy.toFixed(2), path: owner.path.length, tray: owner.tray.map((i) => i.id) },
        parties: day.parties.map((p) => ({ id: p.id, st: p.state, t: p.t.toFixed(1), table: p.table?.id, items: p.items.map((i) => i.id + ':' + i.state).join(','), mem: p.members.map((m) => m.path.length).join('') })),
        tables: L.tables.map((t) => `${t.id}${t.party ? 'P' : ''}${t.dirty ? 'D' : ''}`).join(' '),
        stations: Object.values(L.stations).map((s) => `${s.id}:j${s.jobs.length}r${s.ready.length}`).join(' '),
        stats: day.stats,
      };
    },
    timeScale: 1,
    clearQueue() { queue = []; },
    resize,
    setMuted(m) { audio.setMuted(m); },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      clearLabels();
      for (const f of floats) f.el.remove();
      renderer.dispose();
    },
  };
  return api;
}
