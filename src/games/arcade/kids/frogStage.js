// カエルの台の3D: 池の絵の中を前後に動く皿、「のっけたら○枚」の数字、ピンクのジャンプ台、赤いパッド
import { createStage, model, ball, rod, smooth, clamp, TAU } from '../stage3d.js';
import { FROM, DISH, COIN, WALL, LOAD } from './frog.js';
import { label } from './pusherStage.js';
import { canvasTex } from '../../medal/theme.js';

// 7本の線の数字。上、右上、右下、下、左下、左上、まんなか
const SEG = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
const BAR = [[14, 0, 62, 13], [73, 10, 13, 66], [73, 86, 13, 66], [14, 149, 62, 13], [4, 86, 13, 66], [4, 10, 13, 66], [14, 75, 62, 13]];
function digit(g, x, y, k, n) { BAR.forEach(([a, b, w, h], i) => { const on = n === '-' ? i === 6 : n !== '' && SEG[n][i] === '1'; g.fillStyle = on ? '#ff3a2a' : '#3a0f12'; if (on) { g.shadowColor = '#ff2a1a'; g.shadowBlur = 16; } g.beginPath(); g.roundRect(x + a * k, y + b * k, w * k, h * k, 5); g.fill(); g.shadowBlur = 0; }); }

const leafShape = (g, w, h, fill, edge) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, r = 1 - (i % 2) * 0.09; g.lineTo(w / 2 + Math.cos(a) * w * 0.49 * r, h / 2 + Math.sin(a) * h * 0.49 * r); } g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 8; g.strokeStyle = edge; g.stroke(); };
function drawSign(g, w, h, text) {
  g.clearRect(0, 0, w, h); leafShape(g, w, h, '#1f8a6a', '#7fe0b0');
  g.save(); g.globalAlpha = 0.5; g.fillStyle = '#5cc94f'; for (const [x, y, r] of [[90, 150, 0.6], [410, 480, -0.5], [120, 520, -0.4]]) { g.beginPath(); g.ellipse(x, y, 74, 34, r, 0, 7); g.fill(); } g.restore();
  label(g, 'のっけたら', w / 2, 116, 66, '#ffe83a', '#0c2a1e', 14);
  g.fillStyle = '#1c0608'; g.beginPath(); g.roundRect(96, 166, 270, 220, 12); g.fill(); g.lineWidth = 6; g.strokeStyle = '#0a0203'; g.stroke();
  digit(g, 122, 190, 1.07, text[0]); digit(g, 244, 190, 1.07, text[1]);
  label(g, 'まい', 422, 350, 50, '#ffe83a', '#0c2a1e', 11); label(g, 'でてくるよ！', w / 2, 446, 60, '#ffe83a', '#0c2a1e', 14);
}

export function createFrogStage(canvas, S) {
  const K = createStage(canvas, {
    sky: ['#1f5fd0', '#3f9fe8', '#8fd8f2'], fog: '#5fb0e8', sun: '#fff8e8', hemi: ['#e8f4ff', '#4a6a9a'],
    fit: { y: 2.25, z: 0.6, w: 3.95, h: 6.1, tilt: 0.6 },
    vendor: { trim: '#ffe07a', ruby: '#ff5f7e', dome: '#5cc94f', carpet: ['#1f7a5a', '#3fae74', '#17604a', '#d8f2a0'], wall: ['#17604a', '#2f8f62', '#d8f2a0'] },
  });
  const { THREE, scene, add, paint } = K, std = (o) => new THREE.MeshStandardMaterial(o), pic = (map, o = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...o });
  const HALF = 4.1;
  // ---------- 箱の中: 市松模様の床、池の絵、黄色い台 ----------
  add(new THREE.PlaneGeometry(HALF * 2, 9.4).rotateX(-Math.PI / 2), std({ roughness: 0.35, map: canvasTex(512, (g, s) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#3f6fd8' : '#7f86e0'; g.fillRect(x * 64, y * 64, 64, 64); } }) }), scene, 0, 0, WALL + 4.7);
  const back = add(new THREE.PlaneGeometry(HALF * 2, 5.6), pic(canvasTex(1024, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#4fc0f5'); l.addColorStop(1, '#1a55c8'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = '#1f6fd8'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo((i * 271) % w, 120 + i * 66); g.bezierCurveTo(((i * 271) % w) + 90, 100 + i * 66, ((i * 271) % w) + 170, 146 + i * 66, ((i * 271) % w) + 290, 118 + i * 66); g.stroke(); }
    // はすの葉から、皿をめがけてとぶカエル
    g.fillStyle = '#2f9f4a'; g.beginPath(); g.ellipse(560, 330, 250, 66, -0.05, 0, 7); g.fill(); g.lineWidth = 7; g.strokeStyle = '#17603a'; g.stroke();
    g.fillStyle = '#ffd23f'; g.beginPath(); for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, r = i % 2 ? 46 : 96; g.lineTo(560 + Math.cos(a) * r * 1.5, 320 + Math.sin(a) * r * 0.5); } g.fill();
    g.strokeStyle = '#17402a'; g.lineWidth = 8;
    const oval = (c, x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fillStyle = c; g.fill(); g.stroke(); };
    const limb = (...p) => { g.lineWidth = 40; g.strokeStyle = '#17402a'; const go = () => { g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); }; go(); g.lineWidth = 27; g.strokeStyle = '#5fd04a'; go(); g.lineWidth = 8; g.strokeStyle = '#17402a'; };
    limb(690, 250, 800, 260, 770, 340); limb(650, 260, 640, 330, 700, 350); limb(640, 180, 560, 190, 520, 120);
    oval('#5fd04a', 690, 200, 76, 88, 0.3); oval('#fff6c8', 676, 214, 46, 62, 0.3); oval('#5fd04a', 700, 104, 84, 62, 0.1); oval('#fff', 668, 52, 28, 32); oval('#fff', 734, 56, 28, 32);
    g.fillStyle = '#17202e'; for (const x of [662, 728]) { g.beginPath(); g.ellipse(x, 56, 11, 14, 0, 0, 7); g.fill(); } g.beginPath(); g.moveTo(632, 104); g.quadraticCurveTo(700, 168, 770, 108); g.closePath(); g.fillStyle = '#e8485a'; g.fill(); g.stroke();
    // 青いおたまじゃくし
    g.strokeStyle = '#0f1f50'; oval('#2f55d0', 320, 470, 48, 46); g.beginPath(); g.moveTo(296, 508); g.quadraticCurveTo(350, 580, 300, 610); g.lineWidth = 20; g.stroke(); g.lineWidth = 6; oval('#fff', 304, 452, 17, 20); oval('#fff', 342, 452, 17, 20); g.fillStyle = '#0f1430'; for (const x of [307, 339]) { g.beginPath(); g.arc(x, 455, 7, 0, 7); g.fill(); }
    g.strokeStyle = '#dff4ff'; g.lineWidth = 8; g.beginPath(); g.ellipse(310, 620, 110, 24, 0, 0, 7); g.stroke();
  }, { h: 700 })), scene, 0, 2.8, WALL); back.castShadow = false;
  const side = std({ color: '#ffb42e', roughness: 0.4 });
  for (const s of [-1, 1]) { const m = add(new THREE.PlaneGeometry(9.4, 4.4), std({ color: '#2f6fd8', roughness: 0.6 }), scene, s * HALF, 2.2, WALL + 4.7); m.rotation.y = -s * Math.PI / 2; m.castShadow = false; add(new THREE.BoxGeometry(0.3, 0.3, 12.6), side, scene, s * (HALF + 0.12), 0.35, 1.1); add(new THREE.BoxGeometry(0.32, 6.1, 0.32), side, scene, s * (HALF + 0.14), 2.9, WALL); }
  add(new THREE.BoxGeometry(HALF * 2 + 0.5, 0.36, 0.4), side, scene, 0, 5.75, WALL);
  add(new THREE.BoxGeometry(HALF * 2 + 0.5, 0.5, 3.3), std({ color: '#ffcf2e', roughness: 0.4 }), scene, 0, 0.0, 5.75);
  // 上の赤いランプ。あたりで回る
  const lampMat = std({ color: '#ff3a3a', roughness: 0.2, emissive: '#ff1a1a', emissiveIntensity: 0.25 });
  add(rod(0.3, 0.36, 0.7, 24), lampMat, scene, 0, 6.2, WALL); add(ball(0.3), lampMat, scene, 0, 6.55, WALL);
  const lamp = new THREE.PointLight('#ff4a3a', 0, 14, 1.2); lamp.position.set(0, 5.4, WALL + 1.4); scene.add(lamp);

  // ---------- 皿。左からのびる黒い腕の先で前後に動く ----------
  const dish = new THREE.Group(); scene.add(dish);
  add(new THREE.CylinderGeometry(DISH.r, DISH.r * 0.94, 0.09, 56), std({ color: '#2fc0a8', roughness: 0.3 }), dish, 0, -0.045, 0);
  const face = add(new THREE.CircleGeometry(DISH.r * 0.97, 56).rotateX(-Math.PI / 2), std({ roughness: 0.45, map: canvasTex(384, (g, s) => {
    g.fillStyle = '#4fd8bc'; g.fillRect(0, 0, s, s); g.lineWidth = 14; g.strokeStyle = '#e8fff4'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.45, 0, 7); g.stroke();
    label(g, 'ここに', s / 2, 100, 56, '#fff', '#0f5a55', 12); label(g, 'のせてね', s / 2, 166, 56, '#fff', '#0f5a55', 12); label(g, 'OK!', s / 2, 272, 104, '#ffe83a', '#0f5a55', 20);
  }) }), dish, 0, 0.004, 0); face.castShadow = false;
  add(model([[new THREE.BoxGeometry(3.6, 0.13, 0.24), '#1c2030', -2.2, -0.17, 0], [rod(0.3, 0.3, 0.12, 24), '#1c2030', 0, -0.14, 0]]), paint, dish);
  add(new THREE.BoxGeometry(0.14, 0.16, 7.4), std({ color: '#1c2030' }), scene, -HALF + 0.3, DISH.y - 0.2, -0.75);

  // ---------- 数字の札（左）と、葉の上のカエル（右） ----------
  const signTex = canvasTex(512, () => {}, { h: 560 });
  const sign = add(new THREE.PlaneGeometry(2.75, 3.0), pic(signTex, { transparent: true }), scene, -2.65, 3.35, -2.4); sign.rotation.x = -0.25; sign.castShadow = false;
  const pal = new THREE.Group(); pal.position.set(2.75, 0.1, -1.9); pal.rotation.y = -0.35; scene.add(pal);
  const pink = '#ff6f9f', deep = '#e8487f';
  add(new THREE.CylinderGeometry(1.15, 1.1, 0.16, 36, 1, false, 0.7, TAU - 0.5), std({ color: '#3fae4a', roughness: 0.6 }), pal);
  const frog = new THREE.Group(); pal.add(frog);
  add(model([
    [ball(0.68), pink, 0, 0.62, 0, [1.1, 0.95, 0.95]], [ball(0.55), '#ffe3ec', 0, 0.56, 0.28, [1, 0.95, 0.75]], [ball(0.66), pink, 0, 1.28, 0.1, [1.2, 0.72, 0.95]],
    ...[-1, 1].flatMap((s) => [[ball(0.34), deep, s * 0.66, 0.3, 0.05, [0.8, 0.75, 1.15]], [ball(0.22), pink, s * 0.62, 0.12, 0.6, [1.15, 0.35, 1.4]], [rod(0.09, 0.12, 0.6, 14), pink, s * 0.36, 0.36, 0.55], [ball(0.24), pink, s * 0.38, 1.66, 0.22], [ball(0.21), '#ffffff', s * 0.38, 1.7, 0.31], [ball(0.1, 14, 10), '#17202e', s * 0.35, 1.7, 0.47]]),
    [new THREE.TorusGeometry(0.42, 0.035, 8, 28, Math.PI * 0.8), '#8a1f45', 0, 1.42, 0.55, [1, 0.6, 1], [0.3, 0, Math.PI * 1.1]],
  ]), paint, frog);

  // ---------- ジャンプ台と、メダルがすべってくるピンクの腕、赤いパッド ----------
  add(model([[new THREE.BoxGeometry(1.5, 0.12, 1.5), '#f0528f', 0, 0.29, FROM.z], [new THREE.BoxGeometry(1.0, 0.1, 1.0), '#2a2436', 0, 0.32, FROM.z], [new THREE.BoxGeometry(2.9, 0.12, 0.72), '#ff6fa8', 2.15, 1.15, FROM.z - 0.1, [1, 1, 1], [0, 0, 0.42]], [new THREE.BoxGeometry(2.9, 0.34, 0.08), '#ff8fc0', 2.15, 1.3, FROM.z - 0.44, [1, 1, 1], [0, 0, 0.42]], [new THREE.BoxGeometry(2.9, 0.34, 0.08), '#ff8fc0', 2.15, 1.3, FROM.z + 0.24, [1, 1, 1], [0, 0, 0.42]], [rod(0.12, 0.16, 1.4, 16), '#e8487f', 3.1, 0.8, FROM.z - 0.1]]), paint);
  const plate = add(new THREE.BoxGeometry(0.92, 0.08, 0.92), std({ color: '#e8eef5', metalness: 0.7, roughness: 0.25 }), scene, 0, 0.4, FROM.z);
  add(rod(0.92, 0.98, 0.16, 40), std({ color: '#2a2436' }), scene, 0, 0.28, 6.45);
  const pad = add(new THREE.SphereGeometry(0.86, 40, 20, 0, TAU, 0, Math.PI / 2).scale(1, 0.62, 1), std({ color: '#e8202f', roughness: 0.28 }), scene, 0, 0.36, 6.45);
  const loaded = Array.from({ length: LOAD }, (_, i) => { const m = K.coin(COIN); m.rotation.set(-Math.PI / 2, 0, i * 1.3); return { m, t: i < S.loaded ? 1 : 0 }; });

  const flying = new Map(); let hit = 0, joy = 0, sad = 0, text = '';
  const on = {
    insert() { loaded[S.loaded - 1].t = 0; },
    hit() { hit = 1; },
    shoot() { K.burst(0, 0.6, FROM.z, 12, '#fff', 3, 2); },
    tap(c) { K.burst(c.x, c.y, c.z, 6, '#fff6c0', 1.5, 1.5); },
    win({ n }) { joy = S.won; K.burst(0, DISH.y + 0.3, S.dishZ, 50, '#ffd23f', 4, 4); K.confetti(0, 4.5, S.dishZ + 1, Math.min(150, 40 + n * 3), 3); if (n >= 20) K.shake(0.3); },
    miss() { sad = 0.8; },
  };
  return Object.assign(K, {
    on,
    tick(dt, time) {
      hit = Math.max(0, hit - dt * 4); joy = Math.max(0, joy - dt); sad = Math.max(0, sad - dt);
      dish.position.set(DISH.x, DISH.y, S.dishZ);
      const p = S.power; pad.scale.y = S.charge !== null ? 0.92 - p * 0.32 : 1 - Math.sin(hit * Math.PI) * 0.5;
      plate.position.y = 0.4 + (S.charge !== null ? -p * 0.05 : Math.sin(hit * Math.PI) * 0.3);
      loaded.forEach((l, i) => {
        l.m.visible = i < S.loaded; l.t = Math.min(1, l.t + dt * 2.2); const k = smooth(l.t);
        l.m.position.set((i - 1) * 0.13 + (1 - k) * 3.2, plate.position.y + 0.1 + i * 0.1 + (1 - k) * 1.5, FROM.z + (i % 2) * 0.1 - 0.05);
      });
      for (const c of S.coins) { if (!flying.has(c)) flying.set(c, K.coin(COIN)); const m = flying.get(c); m.position.set(c.x, c.y, c.z); m.rotation.set(-Math.PI / 2 - (c.on ? 0 : c.spin), 0, 0); }
      for (const [c, m] of flying) if (!S.coins.includes(c)) { m.removeFromParent(); flying.delete(c); }
      const odds = String(S.odds).padStart(2, ' '), t = S.won ? (Math.floor(time * 8) % 2 ? odds : '  ') : odds;
      if (t !== text) { text = t; drawSign(signTex.image.getContext('2d'), 512, 560, [...t].map((c) => c.trim())); signTex.needsUpdate = true; }
      frog.position.y = 0.08 + (joy ? Math.abs(Math.sin(time * 9)) * 0.7 : Math.sin(time * 2) * 0.02); frog.rotation.z = sad ? Math.sin(time * 16) * 0.12 * clamp(sad) : 0;
      lamp.intensity = joy ? 30 + Math.sin(time * 14) * 28 : 0; lampMat.emissiveIntensity = joy ? 1.4 + Math.sin(time * 14) : 0.25;
      K.update(dt);
    },
  });
}
