// ほそぼそ珈琲：キッチンカーの3D。日の区切りはなく、ずっと営業が続く
// 流れは直列：注文と会計 → 作る → 渡す。注文の列と受け取り待ちは別の列
import * as THREE from 'three';
import { DRINKS, pickDrink } from './truckSim.js';
import { createSound } from './sound.js';

const OWNER_SPEED = 4.0;
const PERSON_SCALE = 1.3;
const OWNER_Z = 0.1; // 店主が立つ奥行き（奥の作業台と窓のあいだ）
const ORDER_TIME = 1.6; // 注文・会計にかかる秒数
const GUEST_SPEED = 2.4;
const LINE_MAX = 7; // これ以上並んでいたら見て帰る
const P_LINE = 24; // 列に並んで待てる秒数
// 店員側（車の中）から見るので、画面の左から 注文 → ホット → アイス → ラテ → 渡す の順に見えるよう x を逆向きに並べる
const STATIONS = { order: 1.55, hot: 0.75, iced: 0.0, espresso: -0.8, hand: -1.6, park: 0.75 };
const SLOTS = { hot: 2, iced: 2, espresso: 2 }; // espresso はショップで3に増える
const MAKERS = ['hot', 'iced', 'espresso'];
const HAND_BREW = ['hot', 'iced']; // 淹れ終わるまで店主が動けない

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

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

export function createTruck({ canvas, overlay, hooks }) {
  const audio = createSound();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bfe0ee');
  scene.fog = new THREE.Fog('#bfe0ee', 18, 40);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 80);
  const hemi = new THREE.HemisphereLight('#ffffff', '#8a7a66', 1.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.2);
  sun.position.set(-5, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const inner = new THREE.PointLight('#ffe2b0', 6, 5, 1.5);
  inner.position.set(0, 2.4, -0.2);
  scene.add(inner);

  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
  const M = {
    body: mat('#86cbbd', { roughness: 0.45 }), cream: mat('#f6efdf', { roughness: 0.5 }), trim: mat('#5b3d2b'),
    dark: mat('#2b2a2e', { roughness: 0.5 }), metal: mat('#cfd3d8', { metalness: 0.8, roughness: 0.3 }),
    tire: mat('#222', { roughness: 0.9 }), glass: new THREE.MeshStandardMaterial({ color: '#cfeaff', transparent: true, opacity: 0.35, roughness: 0.05 }),
    wood: mat('#9a6a43'), leaf: mat('#5f9e57'), trunk: mat('#7a5634'),
    white: mat('#ffffff', { roughness: 0.35 }), ice: mat('#d9eef7', { roughness: 0.3 }), coffee: mat('#3a2216'), latte: mat('#c79a6a'),
    paving: new THREE.MeshStandardMaterial({
      map: canvasTex(256, 256, (g, w) => {
        g.fillStyle = '#d9cdb8'; g.fillRect(0, 0, w, w);
        g.strokeStyle = '#bfb19a'; g.lineWidth = 3;
        for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
        for (let j = 0; j < 4; j++) for (let i = 0; i <= 4; i++) { const x = i * 64 + (j % 2) * 32; g.beginPath(); g.moveTo(x, j * 64); g.lineTo(x, j * 64 + 64); g.stroke(); }
      }, [10, 10]), roughness: 0.9,
    }),
    awning: new THREE.MeshStandardMaterial({
      map: canvasTex(256, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f6efdf' : '#c0563f'; g.fillRect(i * 32, 0, 32, h); } }), roughness: 0.8, side: THREE.DoubleSide,
    }),
    sign: new THREE.MeshStandardMaterial({
      map: canvasTex(256, 320, (g, w, h) => {
        g.fillStyle = '#2f3a33'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f3efe2'; g.textAlign = 'center'; g.font = 'bold 34px sans-serif'; g.fillText('MENU', w / 2, 50);
        g.font = '26px sans-serif'; g.textAlign = 'left';
        Object.values(DRINKS).forEach((d, i) => { const y = 110 + i * 60; g.fillText(d.name, 18, y); g.textAlign = 'right'; g.fillText(`¥${d.price}`, w - 18, y + 28); g.textAlign = 'left'; });
      }),
    }),
    skin: [mat('#f2d0b0'), mat('#e0b48e'), mat('#c48d65'), mat('#8d5a3b')],
    hair: [mat('#2a1d16'), mat('#4a3020'), mat('#7a5634'), mat('#bfa078'), mat('#1a1a1a'), mat('#8f8f8f')],
    clothes: ['#c75c5c', '#5c86c7', '#6fae6a', '#d6a84a', '#8a6fc7', '#4ab0b0', '#e0e0e0', '#555a66', '#c78a5c', '#d77fa1'].map((c) => mat(c)),
    pants: [mat('#2f3646'), mat('#3d3a35'), mat('#5a4a3a'), mat('#24282f')],
    apron: mat('#3d5a45'), shirt: mat('#f4f1ea'),
  };
  const box = (w, h, d, m, x, y, z, parent = scene, shadow = true) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o;
  };
  const cyl = (rt, rb, h, m, x, y, z, seg = 16) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; scene.add(o); return o;
  };

  // ---------- 広場とキッチンカー ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), M.paving);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const TY = 0.55; // 車の床の高さ
  // 荷台（窓のある箱）
  const L = 4.4, H = 2.3, D = 2.0, x0 = -2.2, wy0 = 1.45, wy1 = 2.3, wx = 1.95;
  box(L, 0.12, D, M.cream, 0, TY - 0.06, 0); // 床
  // 店員側から見下ろすので、ドールハウスのように壁を窓の下の高さで切る（屋根・奥の壁・窓より上は置かない）
  const WH = wy0 - TY;
  box(0.08, WH, D, M.body, x0, TY + WH / 2, 0); // 左の壁
  box(0.08, WH, D, M.body, -x0, TY + WH / 2, 0);
  box(L, WH, 0.08, M.body, 0, TY + WH / 2, D / 2); // 窓の下
  box(L, WH, 0.08, M.body, 0, TY + WH / 2, -D / 2); // 奥の壁
  box(L + 0.02, 0.12, 0.1, M.cream, 0, TY + 0.5, D / 2 + 0.01); // ライン
  box(wx * 2 + 0.1, 0.06, 0.4, M.wood, 0, wy0, D / 2 + 0.16); // 受け渡しの台
  // 運転席
  box(1.4, 1.6, D, M.body, -x0 + 0.72, TY + 0.8, 0);
  box(0.06, 0.7, D - 0.3, M.glass, -x0 + 1.42, TY + 1.15, 0, scene, false);
  box(1.0, 0.6, 0.06, M.glass, -x0 + 0.72, TY + 1.15, D / 2 + 0.01, scene, false);
  for (const [x, z] of [[-1.4, 1], [1.2, 1], [-1.4, -1], [1.2, -1], [2.85, 1], [2.85, -1]]) {
    const w = cyl(0.36, 0.36, 0.25, M.tire, x, 0.36, z * (D / 2 - 0.05), 18); w.rotation.x = Math.PI / 2;
  }
  // 中の作業台と機械
  box(L - 0.2, 0.9, 0.55, M.cream, 0, TY + 0.45, -D / 2 + 0.35);
  const top = TY + 0.9;
  box(0.36, 0.22, 0.28, M.dark, STATIONS.order, wy0 + 0.14, D / 2 - 0.02); // レジ（お客さん側のカウンター）
  box(0.55, 0.5, 0.4, M.dark, STATIONS.hot, top + 0.25, -D / 2 + 0.38); // ホット用のコーヒーマシン
  const iceSet = new THREE.Group(); scene.add(iceSet); // アイス用（解放するまでは置かない）
  box(0.5, 0.3, 0.4, M.ice, STATIONS.iced, top + 0.15, -D / 2 + 0.38, iceSet); // 製氷機
  box(0.18, 0.32, 0.18, M.dark, STATIONS.iced + 0.12, top + 0.46, -D / 2 + 0.32, iceSet); // 水出しポット
  box(0.12, 0.2, 0.12, M.glass, STATIONS.iced - 0.12, top + 0.4, -D / 2 + 0.42, iceSet, false);
  iceSet.visible = false;
  const espresso = new THREE.Group(); scene.add(espresso); // エスプレッソ（買うまでは置かない）
  box(0.6, 0.4, 0.42, M.metal, STATIONS.espresso, top + 0.2, -D / 2 + 0.38, espresso);
  box(0.5, 0.05, 0.3, M.dark, STATIONS.espresso, top + 0.43, -D / 2 + 0.38, espresso);
  espresso.visible = false;
  // 看板・木・ベンチ
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.04), M.sign);
  sign.position.set(-2.9, 0.55, 2.3); sign.rotation.set(-0.15, 0.35, 0); sign.castShadow = true; scene.add(sign);
  for (const [x, z, s] of [[-5.2, -1.5, 1.2], [5.4, -2.2, 1], [-6.5, 3.5, 0.9], [6.8, 3.0, 1.1]]) {
    cyl(0.12, 0.15, 1.4 * s, M.trunk, x, 0.7 * s, z, 8);
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 * s, 0), M.leaf); c.position.set(x, 1.8 * s, z); c.castShadow = true; scene.add(c);
  }
  for (const x of [-4.4, 4.6]) { box(1.4, 0.06, 0.4, M.wood, x, 0.45, 3.6); box(0.06, 0.45, 0.35, M.trim, x - 0.6, 0.22, 3.6); box(0.06, 0.45, 0.35, M.trim, x + 0.6, 0.22, 3.6); }
  // のぼり旗（ショップで買うと立つ）
  const flagSet = new THREE.Group(); scene.add(flagSet);
  M.flag = new THREE.MeshStandardMaterial({
    map: canvasTex(64, 256, (g, w, h) => {
      g.fillStyle = '#c0563f'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fffaf0'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center';
      ['珈', '琲'].forEach((c, i) => g.fillText(c, w / 2, 70 + i * 70));
      g.font = 'bold 26px sans-serif'; g.fillText('☕', w / 2, 220);
    }), roughness: 0.8, side: THREE.DoubleSide,
  });
  for (const [x, z] of [[2.7, 1.3], [-2.75, 1.3]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 6), M.metal); pole.position.set(x, 1.3, z); pole.castShadow = true; flagSet.add(pole);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.7), M.flag); cloth.position.set(x + 0.23 * Math.sign(x), 1.55, z); cloth.rotation.y = Math.PI; cloth.castShadow = true; flagSet.add(cloth);
  }
  flagSet.visible = false;
  // テラス席（パラソルとテーブル）
  const terraceSet = new THREE.Group(); scene.add(terraceSet);
  for (const [x, z, col] of [[-3.6, 3.2, '#e2b23d'], [-5.3, 2.4, '#5f9e57'], [-5.0, 4.4, '#c0563f']]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 16), M.white); t.position.set(x, 0.72, z); t.castShadow = true; terraceSet.add(t);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), M.metal); leg.position.set(x, 0.36, z); terraceSet.add(leg);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), M.metal); pole.position.set(x, 1.1, z); terraceSet.add(pole);
    const um = new THREE.Mesh(new THREE.ConeGeometry(1.0, 0.45, 8, 1, true), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8, side: THREE.DoubleSide }));
    um.position.set(x, 2.1, z); um.castShadow = true; terraceSet.add(um);
    for (const a of [0, Math.PI * 0.66, Math.PI * 1.33]) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.32), M.wood); ch.position.set(x + Math.cos(a) * 0.62, 0.22, z + Math.sin(a) * 0.62); ch.castShadow = true; terraceSet.add(ch);
    }
  }
  terraceSet.visible = false;

  // ---------- 人 ----------
  const G = {
    body: new THREE.CylinderGeometry(0.15, 0.21, 0.6, 10), legs: new THREE.BoxGeometry(0.3, 0.42, 0.18),
    head: new THREE.SphereGeometry(0.15, 14, 10), hair: new THREE.SphereGeometry(0.158, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    apron: new THREE.BoxGeometry(0.3, 0.5, 0.04),
    cup: new THREE.CylinderGeometry(0.055, 0.042, 0.13, 12), lid: new THREE.CylinderGeometry(0.058, 0.058, 0.02, 12),
  };
  // owner: false=お客さん / true=店主 / 'staff'=アルバイト
  function makePerson(owner = false) {
    const g = new THREE.Group(); const inn = new THREE.Group(); g.add(inn);
    const add = (geo, m, y, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); o.castShadow = true; inn.add(o); return o; };
    const staff = owner === 'staff';
    add(G.legs, owner ? M.pants[staff ? 0 : 3] : pick(M.pants), 0.21);
    add(G.body, staff ? M.clothes[1] : owner ? M.shirt : pick(M.clothes), 0.72);
    if (owner) add(G.apron, M.apron, 0.62, 0.17);
    add(G.head, staff ? M.skin[0] : pick(M.skin), 1.17);
    add(G.hair, staff ? M.hair[2] : owner ? M.hair[0] : pick(M.hair), 1.19);
    inn.scale.setScalar(PERSON_SCALE); // キッチンカーに対して大人の背丈（約1.7m）にする
    g.userData.inner = inn;
    scene.add(g);
    return g;
  }
  function makeCup(id) {
    const g = new THREE.Group();
    const c = new THREE.Mesh(G.cup, id === 'iced' ? M.glass : M.white); c.position.y = 0.065; c.castShadow = true; g.add(c);
    if (id === 'iced') { const l = new THREE.Mesh(G.cup, M.coffee); l.scale.set(0.85, 0.7, 0.85); l.position.y = 0.05; g.add(l); }
    const lid = new THREE.Mesh(G.lid, id === 'latte' ? M.latte : M.white); lid.position.y = 0.135; g.add(lid);
    scene.add(g);
    return g;
  }

  // ---------- ラベル ----------
  const labels = [];
  function mkLabel(cls) {
    const el = document.createElement('div');
    el.className = `cafe-lbl ${cls}`;
    overlay.appendChild(el);
    const l = { el, html: null, pos: new THREE.Vector3(), set(h) { if (h !== this.html) { this.html = h; el.innerHTML = h; el.style.display = h ? '' : 'none'; } }, remove() { el.remove(); labels.splice(labels.indexOf(this), 1); } };
    l.set('');
    labels.push(l);
    return l;
  }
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

  // ---------- 状態 ----------
  const owner = { mesh: makePerson(true), x: STATIONS.order, target: 0, task: null, after: null, busy: 0, busyMax: 1, face: 0 };
  owner.mesh.position.set(0, TY, OWNER_Z);
  const ownerLabel = mkLabel('own');
  // アルバイト：雇うとレジに立ち、注文と会計を引き受ける
  // 手が空いたら受け渡しや淹れるのも手伝う（店主より少し窓側を歩く）
  const STAFF_Z = OWNER_Z + 0.4;
  const staff = { mesh: makePerson('staff'), on: false, hired: false, busy: 0, busyMax: 1, after: null, label: mkLabel('own'), x: STATIONS.order, face: 0, brew: null };
  staff.mesh.position.set(STATIONS.order, TY, STAFF_Z); staff.mesh.visible = false;
  staff.label.pos.set(STATIONS.order, TY + 2.05, STAFF_Z);
  let queue = [];
  const batch = { hot: 1, iced: 1 }; // 一度に淹れられる杯数
  let orderF = 1; // キャッシュレス端末があると会計が速い
  let patienceF = 1; // テラス席があると並んで待てる時間が長い
  let rate = 6; // 1分あたりに来るお客さん
  let day = null, paused = false, auto = false;

  const lineSpot = (k) => ({ x: 1.45 + k * 0.5, z: 1.75 + k * 0.48 });
  const pickSpot = (k) => ({ x: -0.95 - (k % 3) * 0.7, z: 1.8 + Math.floor(k / 3) * 0.7 + (k % 3) * 0.14 });

  // 営業を始める（続きからでも同じ）。menu は出せる飲み物
  function start({ menu, hints = false }) {
    clearDay();
    day = {
      t: 0, spawnT: 1.5, hints, no: 0, menu,
      line: [], waiting: [], cust: [], tickets: [], jobs: { hot: [], iced: [], espresso: [] }, ready: [], brewed: [],
      hudT: 0,
    };
    queue = []; owner.task = null; owner.busy = 0; owner.after = null;
    staff.busy = 0; staff.after = null; staff.x = STATIONS.order; staff.brew = null; staff.label.set('');
    staff.on = staff.hired; staff.mesh.visible = staff.on;
    owner.x = staff.on ? STATIONS.park : STATIONS.order; owner.mesh.position.x = owner.x; owner.mesh.rotation.y = 0;
    audio.bell();
    audio.ambient(true);
  }
  function clearDay() {
    if (!day) return;
    for (const c of day.cust) { scene.remove(c.mesh); c.label.remove(); }
    for (const t of day.tickets) if (t.cup) scene.remove(t.cup);
    staff.label.set('');
    day = null;
  }

  function spawn() {
    const D_ = day;
    const side = Math.random() < 0.5 ? -1 : 1;
    const c = { mesh: makePerson(), x: side * 9, z: rnd(5.5, 7), path: [], state: 'come', t: 0, waitLine: 0, waitCup: 0, bob: rnd(0, 6), label: mkLabel('cu'), ticket: null };
    c.mesh.position.set(c.x, 0, c.z);
    D_.cust.push(c);
    if (D_.line.length >= LINE_MAX) {
      // 長い行列を見て帰る
      hooks.lost?.();
      c.state = 'pass';
      c.path = [{ x: -side * 9, z: c.z }];
      return;
    }
    D_.line.push(c);
    c.path = [{ ...lineSpot(D_.line.length - 1) }];
  }
  function relayoutLine() { day.line.forEach((c, k) => { c.path = [{ ...lineSpot(k) }]; }); }
  function relayoutWait() { day.waiting.forEach((c, k) => { c.path = [{ ...pickSpot(k) }]; }); }
  function leave(c) {
    c.state = 'leave';
    const side = c.x < 0 ? -1 : 1;
    c.path = [{ x: c.x + side * 0.5, z: 4.5 }, { x: side * 9.5, z: rnd(5.5, 7) }];
  }
  // お客さんの満足度（0〜100）。待たされるほど下がる
  function score(c, extra = 0) {
    let v = 80 - extra;
    v -= Math.max(0, c.waitLine - 9) * 2.2;
    v -= Math.max(0, c.waitCup - 8) * 3;
    return Math.max(0, Math.min(100, Math.round(v)));
  }

  // ---------- 作業 ----------
  // 予約はなし。作業中は受け付けず、歩いている途中なら行き先を変える
  function act(kind) {
    if (!day || paused) return false;
    audio.unlock();
    if (owner.busy > 0) { audio.noop(); return false; }
    if (kind === 'order' && staff.on) { audio.noop(); return false; } // レジはアルバイトにまかせる
    owner.task = kind;
    queue = [];
    audio.tap();
    return true;
  }
  // 注文・会計。w は店主かアルバイト。かかる秒数を返す（受けられなければ0）
  function takeOrder(w, lbl, time) {
    const D_ = day;
    const c = D_.line[0];
    if (!c || c.state !== 'line' || c.path.length) return 0;
    // 注文を聞いてお金を受け取るあいだ、お客さんはカウンターの前で待つ。済んだら受け取り待ちへ
    c.state = 'ordering';
    w.after = () => {
      if (!day || day !== D_) return;
      D_.line = D_.line.filter((x) => x !== c); relayoutLine();
      const id = pickDrink(D_.menu);
      const price = hooks.sale?.(id) ?? DRINKS[id].price;
      const t = { no: ++D_.no, id, st: 'pending', c, cup: null };
      c.ticket = t; D_.tickets.push(t);
      c.state = 'wait'; c.t = 0;
      D_.waiting.push(c); relayoutWait();
      floatText(`+¥${price}`, lbl.pos, 'money');
      audio.pay();
    };
    return time;
  }
  // できあがった杯を1つ、受け取り待ちのお客さんへ
  function handOver() {
    const D_ = day;
    const t = D_.ready.shift();
    if (!t) return;
    t.st = 'done';
    scene.remove(t.cup); t.cup = null;
    const c = t.c;
    D_.waiting = D_.waiting.filter((x) => x !== c); relayoutWait();
    hooks.served?.(score(c));
    leave(c);
    layoutCups();
    audio.hand();
  }
  // ホット・アイスを淹れはじめる（その台が空いていて、注文があれば）。
  // 大きいドリッパー・ピッチャーを手に入れると2杯まとめて淹れられる（少しだけ長くかかる）
  function brewOne(kind) {
    const D_ = day, js = D_.jobs[kind];
    if (js.length) return false;
    const ts = D_.tickets.filter((x) => x.st === 'pending' && DRINKS[x.id].station === kind).slice(0, batch[kind] || 1);
    if (!ts.length) return false;
    const dur = DRINKS[ts[0].id].make * (ts.length > 1 ? 1.2 : 1);
    for (const t of ts) { t.st = 'making'; js.push({ t, p: 0, dur }); }
    const sec = (dur + 0.05) / (api.timeScale || 1);
    if (kind === 'hot') audio.brewHot(sec); else audio.brewIced(sec);
    return true;
  }
  function perform(kind) {
    const D_ = day;
    let busy = 0;
    if (kind === 'order') {
      busy = takeOrder(owner, ownerLabel, ORDER_TIME * orderF);
    } else if (kind === 'park') {
      busy = 0.01; // アルバイトにレジをゆずって、となりへよけるだけ
    } else if (MAKERS.includes(kind)) {
      const js = D_.jobs[kind];
      let t;
      if (HAND_BREW.includes(kind)) {
        // ホット・アイスは1杯ずつ。淹れ終わるまで店主はその場で待つ
        if (brewOne(kind)) busy = DRINKS[js[0].t.id].make + 0.05;
      } else {
        // ラテ：できあがってマシンに置いてある杯を受け渡し台へ運び、空いた口で次を淹れはじめる
        const got = D_.brewed.filter((t) => DRINKS[t.id].station === kind);
        if (got.length) {
          D_.brewed = D_.brewed.filter((t) => !got.includes(t));
          for (const t of got) { t.st = 'ready'; D_.ready.push(t); }
          layoutCups(); audio.ready();
          busy += 0.25 * got.length;
        }
        let started = 0;
        while (js.length + D_.brewed.filter((t) => DRINKS[t.id].station === kind).length < SLOTS[kind] && (t = D_.tickets.find((x) => x.st === 'pending' && DRINKS[x.id].station === kind))) {
          t.st = 'making'; js.push({ t, p: 0, dur: DRINKS[t.id].make }); busy += 0.3; started++;
        }
        if (started) audio.brewEspresso();
      }
    } else if (kind === 'hand') {
      if (D_.ready.length) { handOver(); busy = 0.4; }
    }
    if (!busy) { floatText('…', ownerLabel.pos, 'noop'); audio.noop(); busy = 0.2; }
    owner.busy = owner.busyMax = busy;
  }
  function layoutBrewed() {
    day.brewed.forEach((t, i) => t.cup.position.set(STATIONS[DRINKS[t.id].station] - 0.12 + i * 0.24, top + 0.02, -D / 2 + 0.66));
  }
  function layoutCups() {
    day.ready.forEach((t, i) => t.cup.position.set(STATIONS.hand - 0.35 + i * 0.18, wy0 + 0.03, D / 2 + 0.16 + (i % 2) * 0.08));
  }

  function autoPick() {
    const D_ = day;
    if (D_.ready.length) return 'hand';
    if (D_.brewed.length) return DRINKS[D_.brewed[0].id].station;
    for (const k of MAKERS) if (D_.jobs[k].length < (HAND_BREW.includes(k) ? 1 : SLOTS[k]) && D_.tickets.some((t) => t.st === 'pending' && DRINKS[t.id].station === k)) return k;
    if (!staff.on && D_.line.length && D_.line[0].state === 'line' && !D_.line[0].path.length) return 'order';
    return null;
  }

  // ---------- 更新 ----------
  function stepTo(o, speed, dt) {
    let d = speed * dt;
    while (d > 0 && o.path.length) {
      const p = o.path[0], dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz);
      if (l > 1e-4) o.face = Math.atan2(dx, dz);
      if (l <= d) { o.x = p.x; o.z = p.z; o.path.shift(); d -= l; } else { o.x += (dx / l) * d; o.z += (dz / l) * d; d = 0; }
    }
  }
  const turn = (mesh, target, k) => { let a = target - mesh.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); mesh.rotation.y += a * Math.min(1, k); };

  function update(dt) {
    const D_ = day;
    D_.t += dt;
    // お客さんは、1分あたり rate 人のペースでばらばらに来る
    D_.spawnT -= dt;
    if (D_.spawnT <= 0) { spawn(); D_.spawnT = -Math.log(1 - Math.random() * 0.98) * 60 / Math.max(0.5, rate); }
    // 機械
    for (const k of MAKERS) {
      const js = D_.jobs[k];
      for (const j of js) j.p += dt;
      const done = js.filter((j) => j.p >= j.dur);
      if (done.length) {
        D_.jobs[k] = js.filter((j) => j.p < j.dur);
        if (HAND_BREW.includes(k)) {
          for (const j of done) { j.t.st = 'ready'; j.t.cup = makeCup(j.t.id); D_.ready.push(j.t); }
          layoutCups();
        } else {
          // マシンの上に置いたまま。店主が取りに行くまで受け渡し台には出ない
          for (const j of done) { j.t.st = 'brewed'; j.t.cup = makeCup(j.t.id); D_.brewed.push(j.t); }
          layoutBrewed();
        }
        audio.ready();
      }
    }
    // 客
    for (const c of D_.cust) {
      c.t += dt;
      const moving = c.path.length > 0;
      stepTo(c, GUEST_SPEED, dt);
      c.mesh.position.set(c.x, 0, c.z);
      if (moving) { c.bob += dt * 11; c.mesh.userData.inner.position.y = Math.abs(Math.sin(c.bob)) * 0.04; turn(c.mesh, c.face, dt * 12); }
      else { c.mesh.userData.inner.position.y = 0; if (c.state !== 'leave' && c.state !== 'pass') turn(c.mesh, Math.PI, dt * 8); }
      if (c.state === 'come' && !moving) { c.state = 'line'; }
      // 待ち時間は列に着いてから数える（歩いてくる間は数えない）
      if (c.state === 'line') {
        c.waitLine += dt;
        if (c.waitLine > P_LINE * patienceF) {
          D_.line = D_.line.filter((x) => x !== c); relayoutLine();
          hooks.angry?.(score(c, 70));
          audio.angry();
          leave(c);
        }
      } else if (c.state === 'wait') c.waitCup += dt;
      if ((c.state === 'leave' || c.state === 'pass') && !c.path.length) c.gone = true;
    }
    for (const c of D_.cust) if (c.gone) { scene.remove(c.mesh); c.label.remove(); }
    D_.cust = D_.cust.filter((c) => !c.gone);
    // 店主
    if (auto && !queue.length && !owner.task && owner.busy <= 0) { const k = autoPick(); if (k) queue.push(k); }
    // アルバイト
    {
      if (staff.on) {
        // 店主がレジの前で手が空いたら、となりへよける
        if (!owner.task && owner.busy <= 0 && Math.abs(owner.x - STATIONS.order) < 0.3) owner.task = 'park';
        if (staff.busy > 0) { staff.busy -= dt; if (staff.busy <= 0 && staff.after) { const f = staff.after; staff.after = null; f(); } }
        let walking = false;
        if (staff.busy <= 0) {
          const atReg = Math.abs(staff.x - STATIONS.order) < 0.01, atHand = Math.abs(staff.x - STATIONS.hand) < 0.01;
          const f = D_.line[0], waitingOrder = f && f.state === 'line' && !f.path.length;
          let goal = STATIONS.order;
          if (atReg && waitingOrder) { const b = takeOrder(staff, staff.label, ORDER_TIME * 1.15 * orderF); if (b) staff.busy = staff.busyMax = b; }
          else if (atHand && D_.ready.length) { handOver(); staff.busy = staff.busyMax = 0.45; }
          else if (staff.brew && Math.abs(staff.x - STATIONS[staff.brew]) < 0.01 && brewOne(staff.brew)) { staff.busy = staff.busyMax = DRINKS[D_.jobs[staff.brew][0].t.id].make + 0.05; staff.brew = null; }
          else {
            staff.brew = null;
            // 優先順：注文 → できあがった杯を渡す → 店主が手を付けていない飲み物を淹れる
            const ownerAt = (k) => owner.task === k || Math.abs(owner.x - STATIONS[k]) < 0.01;
            if (!waitingOrder) {
              if (D_.ready.length && !ownerAt('hand')) goal = STATIONS.hand;
              else {
                const k = HAND_BREW.find((k) => !D_.jobs[k].length && !ownerAt(k) && D_.tickets.some((t) => t.st === 'pending' && DRINKS[t.id].station === k));
                if (k) { goal = STATIONS[k]; staff.brew = k; }
              }
            }
            if (atHand && D_.ready.length) goal = STATIONS.hand;
            const dx = goal - staff.x, step = OWNER_SPEED * 0.9 * dt;
            if (Math.abs(dx) > 0.01) { walking = true; staff.x += Math.sign(dx) * Math.min(step, Math.abs(dx)); staff.face = Math.sign(dx) * Math.PI / 2; } else staff.x = goal;
          }
        }
        staff.mesh.position.x = staff.x;
        staff.label.pos.x = staff.x;
        turn(staff.mesh, walking ? staff.face : 0, dt * 14);
        staff.mesh.userData.inner.position.y = walking ? Math.abs(Math.sin(D_.t * 12)) * 0.05 : 0;
      }
    }
    // 注文の所で手が空いていたら、来たお客さんの注文を自動で受ける（アルバイトがいる間はまかせる）
    if (!staff.on && !owner.task && !queue.length && owner.busy <= 0 && Math.abs(owner.x - STATIONS.order) < 0.01) {
      const f = D_.line[0];
      if (f && f.state === 'line' && !f.path.length) owner.task = 'order';
    }
    // 渡す所で手が空いていて、できあがった杯が残っていたら続けて渡す
    if (!owner.task && !queue.length && owner.busy <= 0 && Math.abs(owner.x - STATIONS.hand) < 0.01 && D_.ready.length) owner.task = 'hand';
    if (owner.busy > 0) { owner.busy -= dt; if (owner.busy <= 0 && owner.after) { const f = owner.after; owner.after = null; f(); } }
    else if (owner.task && Math.abs(owner.x - STATIONS[owner.task]) < 0.01) { const k = owner.task; owner.task = null; perform(k); }
    else if (!owner.task && queue.length) owner.task = queue.shift();
    let walking = false;
    if (owner.task) {
      const tx = STATIONS[owner.task], dx = tx - owner.x, step = OWNER_SPEED * dt;
      if (Math.abs(dx) > 0.01) { walking = true; owner.x += Math.sign(dx) * Math.min(step, Math.abs(dx)); owner.face = Math.sign(dx) * Math.PI / 2; }
    }
    owner.mesh.position.x = owner.x;
    const brewing = owner.busy > 0 && MAKERS.some((k) => Math.abs(owner.x - STATIONS[k]) < 0.01);
    turn(owner.mesh, walking ? owner.face : brewing ? Math.PI : 0, dt * 14);
    owner.mesh.userData.inner.position.y = walking ? Math.abs(Math.sin(D_.t * 13)) * 0.05 : 0;
    D_.hudT -= dt;
    if (D_.hudT <= 0) { D_.hudT = 0.1; hooks.hud?.(hud()); }
  }

  function hud() {
    const D_ = day;
    const front = D_.line[0];
    const station = (k) => ({
      jobs: D_.jobs[k].map((j) => ({ icon: DRINKS[j.t.id].icon, p: j.p / j.dur, no: j.t.no })),
      pend: D_.tickets.filter((t) => t.st === 'pending' && DRINKS[t.id].station === k).map((t) => ({ icon: DRINKS[t.id].icon, no: t.no })),
      free: SLOTS[k] - D_.jobs[k].length,
      done: D_.brewed.filter((t) => DRINKS[t.id].station === k).map((t) => ({ icon: DRINKS[t.id].icon })),
    });
    const planned = [owner.task, ...queue].filter(Boolean);
    let hint = '';
    if (D_.hints) {
      if (D_.ready.length) hint = 'できあがり！「渡す」で受け取り待ちのお客さんへ';
      else if (D_.brewed.length) hint = 'ラテができた！もう一度「ラテ」を押してマシンから取ってこよう';
      else if (D_.tickets.some((t) => t.st === 'pending')) hint = '注文が入った。頼まれた飲み物（' + D_.menu.map((id) => DRINKS[id].icon + DRINKS[id].short).join('・') + '）のボタンで作ろう';
      else if (!staff.on && front && front.state === 'line' && !front.path.length) hint = 'お客さんが来た！「注文・会計」をタップ';
      else if (D_.t < 5) hint = 'ボタンを押すと店主が動きます。作業中はボタンが押せません';
    }
    return {
      line: D_.line.filter((c) => c.state === 'line' && !c.path.length).length, front: front && front.state === 'line' && !front.path.length ? 1 - front.waitLine / (P_LINE * patienceF) : null,
      hot: station('hot'), iced: station('iced'), espresso: station('espresso'),
      ready: D_.ready.map((t) => ({ icon: DRINKS[t.id].icon, no: t.no })),
      waiting: D_.waiting.length,
      planned, hint, busy: owner.busy > 0, staff: staff.on,
    };
  }

  // ---------- 表示 ----------
  function updateLabels() {
    ownerLabel.pos.set(owner.x, TY + 2.05, OWNER_Z);
    if (!day) { ownerLabel.set(''); return; }
    staff.label.set(staff.on && staff.busy > 0 ? `<span class="busy" style="--p:${(1 - staff.busy / staff.busyMax).toFixed(2)}"></span>` : '');
    ownerLabel.set(owner.busy > 0 ? `<span class="busy" style="--p:${(1 - owner.busy / owner.busyMax).toFixed(2)}"></span>` : '');
    if (!day) return;
    for (const c of day.cust) {
      c.label.pos.set(c.x, 2.0, c.z);
      if (c.state === 'wait' && c.ticket) {
        const t = c.ticket;
        c.label.set(ring(1 - Math.max(0, c.waitCup - 8) / 20, DRINKS[t.id].icon));
      } else if ((c.state === 'line' || c.state === 'come') && c === day.line[0] && !c.path.length) {
        c.label.set(ring(1 - c.waitLine / (P_LINE * patienceF), '?'));
      } else if (c.state === 'line' && c.waitLine > P_LINE * patienceF * 0.5) {
        c.label.set('<div class="bub calm small"><span>💢</span></div>');
      } else c.label.set('');
    }
  }
  const v3 = new THREE.Vector3();
  let vw = 1, vh = 1;
  function placeLabels(dt) {
    const put = (el, pos) => {
      v3.copy(pos).project(camera);
      el.style.transform = `translate(${((v3.x + 1) / 2) * vw}px, ${((1 - v3.y) / 2) * vh}px) translate(-50%, -100%)`;
    };
    for (const l of labels) if (l.html) put(l.el, l.pos);
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.t += dt; f.pos.y += dt * 0.6;
      put(f.el, f.pos);
      f.el.style.opacity = String(Math.max(0, 1 - f.t / 1.1));
      if (f.t > 1.1) { f.el.remove(); floats.splice(i, 1); }
    }
  }

  function fitCamera() {
    camera.aspect = vw / vh;
    camera.clearViewOffset();
    const portrait = vw < vh;
    // 店員の背中ごしに、窓の外のお客さんを見る
    const pitch = THREE.MathUtils.degToRad(portrait ? 40 : 34), yaw = 0;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const pts = [];
    const xs = portrait ? [-2.25, 2.25] : [-3.0, 3.0];
    for (const x of xs) for (const z of [-0.9, portrait ? 3.0 : 3.8]) for (const y of [1.3, 2.4]) pts.push(new THREE.Vector3(x, y, z));
    const look = new THREE.Vector3(0, 1.5, 1.0);
    const ext = () => {
      let a = 9, b = -9, c = 9, d = -9;
      for (const p of pts) { const q = p.clone().project(camera); a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.y); d = Math.max(d, q.y); }
      return { x0: a, x1: b, y0: c, y1: d };
    };
    const place = (d) => { camera.position.copy(look).addScaledVector(dir, d); camera.lookAt(look); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
    let lo = 2, hi = 60;
    for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; place(mid); const e = ext(); if (e.x1 - e.x0 < 1.96 && e.y1 - e.y0 < 1.9) hi = mid; else lo = mid; }
    place(hi);
    const e = ext();
    camera.setViewOffset(vw, vh, ((e.x0 + e.x1) / 2) * vw / 2, -((e.y0 + e.y1) / 2) * vh / 2, vw, vh);
    camera.updateProjectionMatrix();
  }
  function resize(w, h) { vw = Math.max(1, w); vh = Math.max(1, h); renderer.setSize(vw, vh, false); fitCamera(); }

  let last = performance.now(), raf = 0, frames = 0, slow = 0, disposed = false;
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
    for (let k = 0; k < api.timeScale && day && !paused; k++) update(dt);
    updateLabels();
    placeLabels(dt);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  const api = {
    audio, start, act, resize, timeScale: 1,
    get debugDay() { return day; },
    stop() { audio.ambient(false); clearDay(); },
    setPaused(v) { paused = v; audio.setPaused(v); },
    setAuto(v) { auto = v; },
    setHints(v) { if (day) day.hints = v; },
    setRate(r) { rate = r; },
    // 持っているものを見た目と動きに反映する（買ったらすぐ呼ぶ）
    setOwned(o, menu) {
      espresso.visible = !!o?.espresso; iceSet.visible = !!o?.iced;
      flagSet.visible = !!o?.flag; terraceSet.visible = !!o?.terrace;
      batch.hot = o?.hot3 ? 3 : o?.hot2 ? 2 : 1; batch.iced = o?.iced3 ? 3 : o?.iced2 ? 2 : 1;
      SLOTS.espresso = o?.esp3 ? 3 : 2;
      orderF = o?.cashless ? 0.6 : 1;
      patienceF = o?.terrace ? 1.3 : 1;
      if (menu && day) day.menu = menu;
      if (o?.staff && !staff.hired) {
        staff.hired = true;
        if (day) {
          staff.on = true; staff.mesh.visible = true; staff.x = STATIONS.order; staff.busy = 0;
          floatText('バイトさん、よろしく！', staff.label.pos, 'noop');
          if (owner.task === 'order') owner.task = null;
          queue = queue.filter((k) => k !== 'order');
        }
      }
    },
    setMuted(m) { audio.setMuted(m); },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      audio.dispose();
      for (const l of [...labels]) l.remove();
      for (const f of floats) f.el.remove();
      renderer.dispose();
    },
  };
  return api;
}
