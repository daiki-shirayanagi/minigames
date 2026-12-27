// 景品の描画（three.js）: 一覧の画像、交換所の回る見本、家の棚
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTex, starTile, star as starPath, archBoard } from '../theme.js';
import { mergeStatic } from '../merge.js';
import { makePrize } from './models.js';
import { COLS, ROWS, SLOTS } from './prizes.js';

const std = (color, roughness = 0.6, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function base(canvas, alpha) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const free = () => { pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss(); };
  return { renderer, scene, free };
}

// 景品を1つだけ映す舞台
function booth(canvas) {
  const b = base(canvas, true);
  b.scene.environmentIntensity = 0.42;
  b.scene.add(new THREE.HemisphereLight('#dcd4ff', '#6a3a4a', 0.75));
  const key = new THREE.DirectionalLight('#fff2dc', 2.1);
  key.position.set(-1.6, 3, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.4, bottom: -1, near: 0.5, far: 8 }); key.shadow.normalBias = 0.01; key.shadow.bias = -0.0005;
  const rim = new THREE.DirectionalLight('#ff9ad0', 1.4); rim.position.set(2.5, 1.6, -2);
  b.scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  camera.position.set(0, 1.05, 2.95); camera.lookAt(0, 0.52, 0);
  return { ...b, camera };
}

// 一覧に出す画像。1度作ったものは使い回す
const pics = {};
export function thumbnails(ids, onpic) {
  let dead = false, raf = 0, b = null;
  const rest = ids.filter((id) => (pics[id] ? (onpic(id, pics[id]), false) : true));
  function next() {
    const id = rest.shift();
    if (dead || !id) { b?.free(); b = null; return; }
    if (!b) { b = booth(document.createElement('canvas')); b.renderer.setSize(256, 256, false); }
    const p = makePrize(id);
    p.userData.update?.(0.8);
    p.rotation.y = -0.28;
    b.scene.add(p);
    b.renderer.render(b.scene, b.camera);
    onpic(id, (pics[id] = b.renderer.domElement.toDataURL()));
    b.scene.remove(p);
    raf = requestAnimationFrame(next);
  }
  if (rest.length) raf = requestAnimationFrame(next);
  return () => { dead = true; cancelAnimationFrame(raf); b?.free(); b = null; };
}

// 台の上でゆっくり回る見本
export function createShowcase(canvas) {
  const { renderer, scene, camera, free } = booth(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.08, 64), std('#5a1c6e', 0.35)); stand.position.y = -0.045; stand.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.018, 12, 80), std('#f0be4a', 0.28, 0.9)); ring.rotation.x = Math.PI / 2; ring.position.y = -0.01;
  scene.add(stand, ring);
  camera.position.set(0, 1.2, 3.5); camera.lookAt(0, 0.52, 0);
  let prize = null, t = 0, last = 0, raf = 0, jump = 0, size = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const w = canvas.clientWidth;
    if (!prize || !w) return;
    if (w !== size) { size = w; renderer.setSize(w, w, false); }
    t += dt; jump = Math.max(0, jump - dt);
    prize.userData.update?.(t);
    if (!calm()) {
      prize.rotation.y = -0.28 + Math.sin(t * 0.6) * 0.8 + (jump ** 2) * Math.PI * 4;
      prize.position.y = Math.abs(Math.sin(jump * Math.PI * 2)) * 0.22 * jump;
    }
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  return {
    show(id) { if (prize) scene.remove(prize); prize = id ? makePrize(id) : null; t = jump = 0; if (prize) { prize.rotation.y = -0.28; scene.add(prize); } },
    cheer() { jump = 1; },
    dispose() { cancelAnimationFrame(raf); free(); },
  };
}

// ---------- 家の棚 ----------
const CW = 1.3, CH = 1.42, BOARD = 0.09, DEPTH = 1.1, FOOT = 0.34;
const W = COLS * CW + BOARD, H = ROWS * CH + BOARD;
const slotAt = (i) => new THREE.Vector3(((i % COLS) - (COLS - 1) / 2) * CW, FOOT + (ROWS - 1 - Math.floor(i / COLS)) * CH + BOARD, 0.06);

function buildRoom(scene) {
  const room = new THREE.Group(); scene.add(room);
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; room.add(m); return m; };
  const box = (w, h, d, r = 0.025) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  const grain = (a, b, c) => canvasTex(512, (g, s) => {
    g.fillStyle = a; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const y = (i * 5.9) % s; g.strokeStyle = i % 3 ? b : c; g.globalAlpha = 0.25; g.lineWidth = 1 + (i % 4);
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + Math.sin(i) * 12, 340, y + Math.cos(i * 2) * 12, s, y); g.stroke();
    }
    g.globalAlpha = 1;
  }, { repeat: [1, 1] });
  const wood = std('#fff', 0.5, 0, { map: grain('#7b4526', '#4a2412', '#a8683c') }), gold = std('#f0be4a', 0.28, 0.9);
  const back = -DEPTH / 2;

  // 壁と床
  const paper = starTile({ bg: '#2d5f6b', fill: '#28545f', inner: '#2d5f6b', line: '#3c7480', lw: 4 }); paper.repeat.set(20, 9);
  add(new THREE.PlaneGeometry(26, 11.7), std('#fff', 0.95, 0, { map: paper }), 0, 5.85, back - 0.12).castShadow = false;
  const floorMap = grain('#8a5a34', '#5b361c', '#b98352'); floorMap.repeat.set(5, 2);
  add(new THREE.PlaneGeometry(26, 9), std('#fff', 0.55, 0, { map: floorMap }), 0, 0, back + 4.3).rotation.x = -Math.PI / 2;
  add(box(26, 0.32, 0.08), std('#f1e3cc', 0.6), 0, 0.16, back - 0.08);
  const rugMap = canvasTex(1024, (g, w) => {
    const h = 384;
    [['#7a1233', 0], ['#e9b04a', 14], ['#143a6e', 22], ['#e9b04a', 62], ['#9c1838', 68]].forEach(([c, i]) => { g.fillStyle = c; g.fillRect(i, i, w - i * 2, h - i * 2); });
    for (let x = 42; x < w; x += 47) for (const y of [42, h - 42]) { starPath(g, x, y, 14, 6, 4); g.fillStyle = '#ffe3a0'; g.fill(); }
    for (const x of [210, 512, 814]) [[104, '#e9b04a'], [94, '#0f6f78'], [58, '#ffe3a0'], [48, '#7a1233']].forEach(([r, c]) => { starPath(g, x, h / 2, r, r * 0.72, 8); g.fillStyle = c; g.fill(); });
  }, { h: 384 });
  add(new THREE.BoxGeometry(6.6, 0.04, 2.3), [std('#7a1233'), std('#7a1233'), std('#fff', 0.95, 0, { map: rugMap }), std('#7a1233'), std('#7a1233'), std('#7a1233')], 0, 0.02, 1.75);

  // 棚。奥の板に、段ごとの照明の明るさを描いておく
  const panel = canvasTex(512, (g, s) => {
    const h = 512, cw = s / COLS, ch = h / ROWS;
    g.fillStyle = '#4b2a5e'; g.fillRect(0, 0, s, h);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = (c + 0.5) * cw, y = r * ch, l = g.createRadialGradient(x, y, 4, x, y + 8, ch * 1.1);
      l.addColorStop(0, '#ffd9a0'); l.addColorStop(0.35, '#b86f78'); l.addColorStop(1, '#4b2a5e');
      g.save(); g.beginPath(); g.rect(c * cw, y, cw, ch); g.clip(); g.fillStyle = l; g.fillRect(c * cw, y, cw, ch); g.restore();
    }
  });
  const backBoard = add(new THREE.PlaneGeometry(W, H), std('#888', 0.8, 0, { map: panel, emissive: '#fff', emissiveMap: panel, emissiveIntensity: 0.5 }), 0, FOOT + H / 2, back + 0.02); backBoard.castShadow = false;
  const strip = std('#000', 1, 0, { emissive: '#ffd9a0', emissiveIntensity: 1.6 });
  for (let r = 0; r <= ROWS; r++) {
    const y = FOOT + r * CH + BOARD / 2;
    add(box(W, BOARD, DEPTH), wood, 0, y, 0); add(box(W + 0.02, 0.03, 0.03, 0.012), gold, 0, y, DEPTH / 2);
    if (r) add(box(W - 0.3, 0.018, 0.03, 0.005), strip, 0, y - BOARD / 2 - 0.008, DEPTH / 2 - 0.12).castShadow = false;
  }
  for (let c = 0; c <= COLS; c++) {
    const edge = c === 0 || c === COLS;
    add(box(edge ? 0.12 : 0.05, H, edge ? DEPTH + 0.04 : DEPTH - 0.05), wood, (c - COLS / 2) * CW, FOOT + H / 2, 0);
  }
  for (const s of [-1, 1]) for (const z of [-0.4, 0.4]) { const l = add(new THREE.CylinderGeometry(0.09, 0.055, FOOT, 24), gold, s * (W / 2 - 0.2), FOOT / 2, z); l.receiveShadow = false; }
  add(archBoard(W + 0.24, 0.12, 0.3, 0.14), wood, 0, FOOT + H, DEPTH / 2 - 0.1);
  const crest = add(new THREE.SphereGeometry(0.09, 28, 18), std('#c2224a', 0.15, 0.4, { emissive: '#7a0a24' }), 0, FOOT + H + 0.2, DEPTH / 2 + 0.05); crest.scale.z = 0.6;
  add(new THREE.TorusGeometry(0.1, 0.02, 12, 40), gold, 0, FOOT + H + 0.2, DEPTH / 2 + 0.05);

  // 横長の画面で見える、左の窓と右の植木、明かり
  const wx = -5.3, arch = (w, h, hole) => {
    const s = new (hole ? THREE.Path : THREE.Shape)(), x = w / 2;
    s.moveTo(-x, 0); s.lineTo(x, 0); s.lineTo(x, h * 0.66); s.bezierCurveTo(x, h * 0.84, x * 0.4, h * 0.92, 0, h); s.bezierCurveTo(-x * 0.4, h * 0.92, -x, h * 0.84, -x, h * 0.66); s.closePath();
    return s;
  };
  const sky = canvasTex(256, (g, w) => {
    const h = 512, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a0a34'); gr.addColorStop(0.6, '#3b2a80'); gr.addColorStop(1, '#d9785a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + (i % 5) * 0.12})`; g.beginPath(); g.arc((i * 83) % w, (i * 47) % 330, i % 7 ? 1.1 : 2.2, 0, 7); g.fill(); }
    g.fillStyle = '#ffeec0'; g.beginPath(); g.arc(170, 150, 34, 0, 7); g.fill(); g.fillStyle = '#17123f'; g.beginPath(); g.arc(156, 140, 30, 0, 7); g.fill();
    g.fillStyle = '#3a1d50'; g.beginPath(); g.moveTo(0, 440); g.bezierCurveTo(80, 380, 150, 470, w, 410); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  }, { h: 512 });
  add(new THREE.PlaneGeometry(2, 3.6), std('#000', 1, 0, { emissive: '#fff', emissiveMap: sky, emissiveIntensity: 0.85 }), wx, 3.7, back - 0.1).castShadow = false;
  const frame = arch(2.3, 3.9); frame.holes.push(arch(1.9, 3.5, true));
  add(new THREE.ExtrudeGeometry(frame, { depth: 0.14, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3, curveSegments: 30 }), std('#f1e3cc', 0.6), wx, 1.9, back - 0.1);
  add(box(0.06, 3.3, 0.06), std('#f1e3cc', 0.6), wx, 3.6, back - 0.03); add(box(1.9, 0.06, 0.06), std('#f1e3cc', 0.6), wx, 3.5, back - 0.03);
  add(box(2.6, 0.12, 0.4), std('#f1e3cc', 0.6), wx, 1.85, back + 0.08);
  // 壁紙が窓の外側の角に残るよう、窓の絵の角は壁の色の板で隠す
  {
    const mask = new THREE.Shape(); mask.moveTo(-1.15, 0); mask.lineTo(1.15, 0); mask.lineTo(1.15, 3.95); mask.lineTo(-1.15, 3.95); mask.closePath(); mask.holes.push(arch(2.1, 3.7, true));
    const geo = new THREE.ShapeGeometry(mask, 30), uv = geo.attributes.uv, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + wx + 13) / 26, (p.getY(i) + 1.9) / 11.7);
    add(geo, std('#fff', 0.95, 0, { map: paper }), wx, 1.9, back - 0.09).castShadow = false;
  }
  const px = 4.5, leaf = std('#2f8a55', 0.6, 0, { side: THREE.DoubleSide });
  add(new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.5, 0.45], [0.46, 0.8], [0.52, 0.86], [0.44, 0.88], [0, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 48), std('#1b6f8f', 0.3, 0.1), px, 0, 0.3);
  add(new THREE.TorusGeometry(0.5, 0.03, 10, 48), gold, px, 0.84, 0.3).rotation.x = Math.PI / 2;
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, lean = 0.25 + (i % 5) * 0.16, len = 2.1 - (i % 5) * 0.2, geo = new THREE.PlaneGeometry(0.34, len, 6, 20), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const u = p.getY(k) / len + 0.5, w = Math.max(0, Math.sin(Math.min(1, u * 1.02) * Math.PI)) ** 0.7, x = p.getX(k) * w;
      p.setXYZ(k, x, u * len * Math.cos(lean * u), Math.abs(x) * 0.35 + u * len * Math.sin(lean * u * 1.6));
    }
    geo.computeVertexNormals();
    add(geo, leaf, px, 0.8, 0.3).rotation.y = a;
  }
  mergeStatic(room);
}

export function createRoom(canvas) {
  const { renderer, scene, free } = base(canvas, false);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.autoUpdate = false;
  scene.background = new THREE.Color('#1d3c46');
  scene.environmentIntensity = 0.4;
  scene.add(new THREE.HemisphereLight('#ffe6cc', '#5a3040', 1));
  const key = new THREE.DirectionalLight('#ffe9cf', 1.9);
  key.position.set(-3.5, 9, 9); key.target.position.set(0, 3, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 2, far: 22 }); key.shadow.normalBias = 0.02; key.shadow.bias = -0.0006;
  const warm = new THREE.PointLight('#ffb26a', 14, 12, 1.6); warm.position.set(0, 4.2, 3.4);
  scene.add(key, key.target, warm);
  buildRoom(scene);

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 60), look = new THREE.Vector3(0, FOOT + H / 2 + 0.05, 0);
  const items = Array(SLOTS).fill(null); // { id, obj, t }
  let held = null, t = 0, last = 0, raf = 0, shadowT = 0;

  // 棚全体が入る距離まで引く。棚の場所を画面の割合（%）で返す
  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), d = Math.max((H + 1.05) / 2 / tan, (W + 0.4) / 2 / tan / camera.aspect);
    camera.position.set(0, look.y + 0.5, d + DEPTH / 2); camera.lookAt(look); camera.updateMatrixWorld();
    return items.map((_, i) => {
      const p = slotAt(i), a = p.clone().add(new THREE.Vector3(-CW / 2, CH - BOARD, 0.45)).project(camera), b = p.clone().add(new THREE.Vector3(CW / 2, 0, 0.45)).project(camera);
      return { left: (a.x + 1) * 50, top: (1 - a.y) * 50, width: (b.x - a.x) * 50, height: (a.y - b.y) * 50 };
    });
  }
  function set(shelf, hand) {
    held = hand;
    shelf.forEach((id, i) => {
      if (items[i]?.id === id || (!id && !items[i])) return;
      if (items[i]) scene.remove(items[i].obj);
      items[i] = null;
      if (!id) return;
      const obj = makePrize(id);
      obj.position.copy(slotAt(i)); obj.rotation.y = -obj.position.x * 0.07;
      scene.add(obj);
      items[i] = { id, obj, drop: start ? 0 : 0.35 };
    });
    start = false; shadowT = 0.6;
  }
  let start = true; // 最初から棚にある物は、置く動きを見せない
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 24) return; // 30fps ほどで足りる
    const dt = Math.min(0.06, (now - last) / 1000); last = now; t += dt;
    items.forEach((it, i) => {
      if (!it) return;
      it.obj.userData.update?.(t + i);
      it.drop = Math.max(0, it.drop - dt);
      const up = calm() ? 0 : it.drop * 0.9, lift = held === i ? 0.09 + (calm() ? 0 : Math.sin(t * 5) * 0.03) : 0;
      it.obj.position.y = slotAt(i).y + up + lift;
      it.obj.position.z = slotAt(i).z + (held === i ? 0.3 : 0);
    });
    shadowT -= dt;
    if (shadowT > 0 || held !== null) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  return { resize, set, dispose() { cancelAnimationFrame(raf); free(); } };
}
