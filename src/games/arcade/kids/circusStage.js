// ピエロの台の3D: 回る円盤に立つピエロ、赤いレール、市松模様のキックゲーム
import { model, ball, cone, rod, smooth, clamp, TAU } from '../stage3d.js';
import { createPusherStage, label } from './pusherStage.js';
import { ODDS, DISC, HOLES, ENTER, KICK, SINK } from './circus.js';
import { canvasTex, star } from '../../medal/theme.js';

// キックゲームの絵の中の位置。ランプは、けった所（右下）から数字の箱までの山なりの道に並ぶ
const KX = 800, KY = 262, boxX = (i) => 118 + i * 108, BOX_Y = 322, STEPS = 6;
const ROUTES = ODDS.map((_, i) => Array.from({ length: STEPS }, (_, k) => { if (!k) return [KX - 34, KY - 62]; const u = 0.12 + (0.8 * (k + 0.4)) / STEPS, top = 265 - i * 30; return [KX + (boxX(i) - KX) * u, KY + (BOX_Y - 45 - KY) * u - Math.sin(u * Math.PI) * top * 0.72]; }));

function paintClown(g, x, y, s, kick) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 5; g.strokeStyle = '#2a1626'; g.lineCap = g.lineJoin = 'round';
  const shape = (fill, f) => { g.beginPath(); f(); g.fillStyle = fill; g.fill(); g.stroke(); };
  const leg = (a, x0) => { g.save(); g.translate(x0, 52); g.rotate(a); shape('#3f7bff', () => g.roundRect(-10, 0, 20, 42, 8)); shape('#e0303f', () => g.ellipse(-8, 46, 22, 11, 0, 0, 7)); g.restore(); };
  leg(-0.1, 14); leg(kick, -12);
  shape('#ffcf33', () => g.roundRect(-34, -8, 68, 68, 24)); for (const [dx, dy, c] of [[-14, 12, '#ff4f5e'], [12, 30, '#3f9bff'], [-10, 44, '#45d17a']]) { g.beginPath(); g.arc(dx, dy, 7, 0, 7); g.fillStyle = c; g.fill(); }
  shape('#fff', () => g.ellipse(0, -8, 40, 13, 0, 0, 7));
  for (const dx of [-36, 36]) shape('#ff7a2e', () => g.arc(dx, -42, 17, 0, 7));
  shape('#ffe9d6', () => g.arc(0, -42, 35, 0, 7)); shape('#e0303f', () => g.arc(-6, -36, 10, 0, 7));
  g.fillStyle = '#1c2440'; for (const dx of [-20, 8]) { g.beginPath(); g.ellipse(dx, -54, 5, 8, 0, 0, 7); g.fill(); }
  g.beginPath(); g.arc(-6, -28, 17, 0.3, Math.PI - 0.3); g.stroke();
  shape('#3f6bff', () => { g.moveTo(-27, -70); g.lineTo(4, -122); g.lineTo(27, -70); g.closePath(); }); shape('#fff1c0', () => g.arc(4, -122, 10, 0, 7));
  g.restore();
}
function drawPanel(g, w, h, { ball: at = null, lit = null, blink = false, kick = 0 }) {
  g.fillStyle = '#e8402f'; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.roundRect(28, 62, w - 56, h - 84, 14); g.clip();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 22; x++) { g.fillStyle = (x + y) % 2 ? '#4fae5c' : '#f2f3b4'; g.fillRect(28 + x * 46, 62 + y * 46, 46, 46); }
  g.restore(); g.lineWidth = 8; g.strokeStyle = '#ffd93b'; g.beginPath(); g.roundRect(28, 62, w - 56, h - 84, 14); g.stroke();
  ROUTES.forEach((r, i) => r.forEach(([x, y], k) => { const on = at && at[0] === i && at[1] === k; g.beginPath(); g.arc(x, y, on ? 21 : 15, 0, 7); g.fillStyle = on ? '#fff' : '#5a3a44'; g.fill(); g.lineWidth = on ? 9 : 5; g.strokeStyle = on ? '#ff4f2a' : '#2a1626'; g.stroke(); }));
  ODDS.forEach((n, i) => {
    const on = lit === i || blink, x = boxX(i); g.beginPath(); g.roundRect(x - 48, BOX_Y - 34, 96, 68, 10); g.fillStyle = on ? '#fff3a8' : '#b02a4a'; g.fill(); g.lineWidth = 7; g.strokeStyle = on ? '#ff5a2a' : '#5a1430'; g.stroke();
    label(g, n, x, BOX_Y + 3, 52, on ? '#ff3a1f' : '#fff', on ? '#fff' : '#3a55b0', 9);
  });
  paintClown(g, 876, 246, 0.98, kick);
  label(g, 'キックゲーム', w / 2, 34, 46, '#ffe14a', '#8a1a2e', 12);
}

export function createCircusStage(canvas, S) {
  const deck = canvasTex(512, (g, s) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#fff1d6' : '#ff9a33'; g.fillRect((i * s) / 16, 0, s / 16 + 1, s); } });
  const wall = canvasTex(1024, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#b01f2a'); l.addColorStop(1, '#f0592f'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(w / 2, h, w * 0.3, h * 0.55, 0, 0, 7); g.fill();
    for (const s of [0, 1]) { g.save(); if (s) { g.translate(w, 0); g.scale(-1, 1); } g.fillStyle = '#e58ad0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(230, 0); g.quadraticCurveTo(210, h * 0.6, 90, h); g.lineTo(0, h); g.fill(); g.fillStyle = '#fff3fb'; for (const [x, y] of [[60, 90], [130, 200], [50, 300], [150, 60], [70, 420]]) { star(g, x, y, 20, 9); g.fill(); } g.restore(); }
  }, { h: 512 });
  const K = createPusherStage(canvas, S, {
    sky: ['#ffcf3f', '#ffb02f', '#e8702f'], fog: '#ffb02f', sun: '#fff4e0', hemi: ['#fff1e0', '#a86a4a'], side: ['#ffb93f', '#ffcf6a'], frame: '#e23a3f', deck, wall,
    vendor: { trim: '#ffe07a', ruby: '#ff4f5e', dome: '#3f9bff', carpet: ['#a81f3a', '#e0485a', '#7a1430', '#ffe0b0'], wall: ['#7a1430', '#c22f4a', '#ffe0b0'] },
  });
  const { THREE, scene, add, paint, std } = K, v3 = (...a) => new THREE.Vector3(...a);

  // ---------- 円盤とピエロ。いっしょに回る ----------
  add(model([[rod(1.35, 1.1, 0.8, 48), '#1f6a4a', 0, -0.55, 0], [rod(DISC.r + 0.08, DISC.r - 0.05, 0.16, 56), '#2f8a5f', 0, -0.13, 0]]), paint, scene, DISC.x, DISC.y, DISC.z);
  const disc = new THREE.Group(); disc.position.set(DISC.x, DISC.y, DISC.z); scene.add(disc);
  const top = add(new THREE.CircleGeometry(DISC.r, 64), std({ roughness: 0.4, map: canvasTex(512, (g, s) => {
    const c = s / 2; g.fillStyle = '#ff9a2f'; g.fillRect(0, 0, s, s); g.translate(c, c); g.lineWidth = 12; g.strokeStyle = '#ffd27a'; g.beginPath(); g.arc(0, 0, c - 10, 0, 7); g.stroke();
    // 穴。canvas の y は下向きで、上から見た z も手前向きなので、角度はそのまま合う
    for (let i = 0; i < HOLES; i++) { g.save(); g.rotate((i / HOLES) * TAU); g.translate((DISC.ring / DISC.r) * c, 0); g.fillStyle = '#ffe9a8'; g.beginPath(); g.ellipse(0, 0, 43, 82, 0, 0, 7); g.fill(); g.fillStyle = '#1a0c10'; g.beginPath(); g.ellipse(0, 0, 32, 71, 0, 0, 7); g.fill(); g.restore(); }
  }) }), disc); top.rotation.x = -Math.PI / 2; top.castShadow = false;
  const clown = new THREE.Group(); clown.scale.setScalar(0.88); clown.rotation.y = -0.3; disc.add(clown);
  add(model([
    [rod(0.62, 0.72, 0.2, 32), '#3f3f9f', 0, 0.1, 0], ...[-1, 1].map((s) => [ball(0.27), '#ffd23f', s * 0.3, 0.2, 0.42, [1, 0.6, 1.3]]),
    [rod(0.5, 0.62, 1.3, 32), '#e0303f', 0, 0.85, 0], ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; return [rod(0.055, 0.065, 1.28, 8), '#fff6df', Math.sin(a) * 0.555, 0.85, Math.cos(a) * 0.555]; }),
    [ball(0.09, 12, 8), '#ffd23f', 0, 1.1, 0.6], [ball(0.09, 12, 8), '#ffd23f', 0, 0.75, 0.64],
    ...[-1, 1].flatMap((s) => [[new THREE.CapsuleGeometry(0.16, 0.45, 6, 14), s > 0 ? '#3fa85a' : '#ffcf33', s * 0.6, 1.1, 0.15, [1, 1, 1], [-0.5, 0, s * 0.45]], [ball(0.17), '#ffffff', s * 0.66, 0.85, 0.42]]),
    ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return [ball(0.2, 12, 8), '#ffffff', Math.cos(a) * 0.42, 1.55, Math.sin(a) * 0.4, [1, 0.6, 1]]; }),
  ]), paint, clown);
  const head = new THREE.Group(); head.position.y = 2.08; clown.add(head);
  add(model([
    [ball(0.6), '#ffe2c4', 0, 0, 0], [ball(0.19), '#ff2f3f', 0, -0.03, 0.62],
    ...[-1, 1].flatMap((s) => [[ball(0.09, 14, 10), '#1c2440', s * 0.2, 0.17, 0.54, [0.8, 1.3, 0.6]], [ball(0.12, 12, 8), '#ff9f9f', s * 0.36, -0.13, 0.45, [1, 0.8, 0.5]], [ball(0.24), '#ff7a2e', s * 0.6, 0.05, -0.05], [ball(0.2), '#ff7a2e', s * 0.56, 0.28, -0.05]]),
    [new THREE.TorusGeometry(0.26, 0.045, 10, 24, Math.PI), '#c0202f', 0, -0.16, 0.5, [1, 1, 1], [0.25, 0, Math.PI]],
    [new THREE.TorusGeometry(0.5, 0.13, 12, 32), '#ffcf33', 0, 0.36, 0, [1, 1, 1], [Math.PI / 2, 0, 0]], [rod(0.27, 0.5, 0.62, 28), '#e0303f', 0, 0.7, 0], [ball(0.28), '#e0303f', 0, 1.0, 0], [ball(0.2), '#ffe14a', 0, 1.36, 0],
  ]), paint, head);

  // ---------- レール ----------
  const ex = DISC.x + Math.cos(ENTER) * DISC.ring, ez = DISC.z + Math.sin(ENTER) * DISC.ring;
  const path = new THREE.CatmullRomCurve3([v3(3.9, 6.5, 0), v3(1.8, 6.65, -0.35), v3(-0.6, 6.05, -0.4), v3(-2.5, 5.0, -0.3), v3(-3.15, 4.25, 0.25), v3(-2.5, 3.85, 0.85), v3(ex, DISC.y + 0.3, ez)]);
  for (const dx of [-0.17, 0.17]) { const pts = Array.from({ length: 22 }, (_, i) => path.getPoint(0.42 + 0.55 * (i / 21)).add(v3(dx * 0.7, -0.42 + 0.3 * (i / 21), dx))); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 50, 0.06, 10), std({ color: '#d8342f', roughness: 0.3 })); }
  add(model([[new THREE.BoxGeometry(0.9, 0.12, 0.8), '#c3ccd6', 0, -0.35, 0, [1, 1, 1], [0, 0, -0.12]], [new THREE.BoxGeometry(0.9, 0.9, 0.1), '#ff8fc0', 0.1, 0, -0.42], [new THREE.BoxGeometry(0.12, 1.1, 0.9), '#ff8fc0', 0.5, 0, 0]]), paint, scene, 4.0, 6.4, 0);

  // ---------- パネル ----------
  let shown = '', cheer = 0, flash = 0;
  function show(time) {
    const q = S.B.draw; let st;
    if (q) {
      const u = (q.t - 0.45) / (KICK - 0.9), k = Math.floor(u * STEPS);
      st = u < 0 ? { kick: Math.min(0.9, q.t * 2) } : k < STEPS ? { ball: [q.i, k], kick: u < 0.3 ? -0.9 : 0 } : { lit: Math.floor(time * 12) % 2 ? q.i : null };
    } else st = { lit: S.B.last };
    if (flash > 0) st.blink = Math.floor(time * 10) % 2 === 0;
    const key = JSON.stringify({ ...st, kick: Math.round((st.kick ?? 0) * 8) });
    if (key !== shown) { shown = key; K.panel((g, w, h) => drawPanel(g, w, h, st)); }
  }
  const on = {
    fit() { cheer = 1.2; K.burst(ex, DISC.y + 0.5, ez, 40, '#ffd23f', 4, 4); },
    odds({ n }) { flash = n >= 50 ? 3 : 0.8; cheer = 2; if (n >= 50) { K.confetti(0, 7, 3, 150, 4); K.shake(0.35); } },
  };
  return Object.assign(K, {
    on,
    tick(dt, time) {
      cheer = Math.max(0, cheer - dt); flash = Math.max(0, flash - dt);
      disc.rotation.y = -S.angle; head.rotation.z = Math.sin(time * 2) * 0.05; clown.position.y = cheer ? Math.abs(Math.sin(time * 10)) * 0.25 : 0;
      K.follow(S.coins, (c, m) => {
        if (c.state === 'roll') { const u = clamp(c.t / c.arrive); m.position.copy(path.getPoint(u)); m.rotation.set(-Math.PI / 2 * smooth((u - 0.8) / 0.2), 0, 0); m.rotation.z = u * 22; }
        else if (c.state === 'sink') { const a = c.a + S.angle, k = c.t / SINK; m.position.set(DISC.x + Math.cos(a) * DISC.ring, DISC.y + 0.12 - k * 0.5, DISC.z + Math.sin(a) * DISC.ring); m.rotation.set(-Math.PI / 2, 0, 0); m.scale.setScalar(1 - k * 0.55); }
        else { const p = S.place(c); m.position.set(p.x, p.y, p.z); m.rotation.set(-Math.PI / 2 + c.t, 0, c.t * 5); }
      });
      show(time); K.drawPusher(); K.update(dt);
    },
  });
}
