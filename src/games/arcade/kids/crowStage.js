// カラスの台の3D: 上から下りてくる大きなくちばしのカラス、Uの字のレール、「チャンス」の箱、ルーレット
import { model, ball, cone, rod, smooth, clamp } from '../stage3d.js';
import { createPusherStage, label } from './pusherStage.js';
import { ODDS, EXIT, INBOX } from './crow.js';
import { canvasTex, star } from '../../medal/theme.js';

const BOX = { x: -0.45, y: 3.02, z: 1.6 };      // 箱を通るメダルの中心
const TINT = ['#ffb52e', '#ff7fc0', '#ffb52e', '#ff7fa8', '#ffb52e'];
function bird(g, x, y, s, i) {
  g.save(); g.translate(x, y); g.scale(s * (i % 2 ? -1 : 1), s); g.rotate([-0.12, 0.1, 0, -0.08, 0.14][i]);
  const oval = (c, x0, y0, a, b, r = 0) => { g.beginPath(); g.ellipse(x0, y0, a, b, r, 0, 7); g.fillStyle = c; g.fill(); };
  g.strokeStyle = '#e8912a'; g.lineWidth = 7; for (const d of [-10, 12]) { g.beginPath(); g.moveTo(d, 30); g.lineTo(d - 4, 56); g.lineTo(d - 16, 58); g.stroke(); }
  oval('#23243c', 4, 14, 34, 30); oval('#23243c', 0, -26, 31, 28); oval('#23243c', 36, 14, 15, 26, -0.6); oval('#fff', -14, -34, 11, 14); oval('#fff', 8, -34, 11, 14); oval('#23243c', -15, -31, 5, 6); oval('#23243c', 6, -31, 5, 6);
  g.beginPath(); g.moveTo(-34, -22); g.quadraticCurveTo(0, -30, 18, -16); g.quadraticCurveTo(0, 16, -26, 14); g.quadraticCurveTo(-44, 0, -34, -22); g.fillStyle = TINT[i]; g.fill(); g.lineWidth = 3; g.strokeStyle = '#8a4a10'; g.stroke(); g.beginPath(); g.moveTo(-34, -4); g.quadraticCurveTo(-8, 4, 12, -12); g.stroke();
  g.restore();
}
function drawPanel(g, w, h, { lit, blink }) {
  g.fillStyle = '#e8342f'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff9a2f'; g.fillRect(18, 66, w - 36, h - 84);
  label(g, 'カーくんルーレット', w / 2, 36, 46, '#ffe14a', '#6a1a5a', 12); g.fillStyle = '#ffe14a'; for (const x of [90, 160, w - 160, w - 90]) { star(g, x, 36, 20, 9); g.fill(); }
  ODDS.forEach((n, i) => {
    const on = lit === i || blink, x = 118 + i * 197, l = g.createRadialGradient(x, 220, 20, x, 220, 190); l.addColorStop(0, on ? '#fff' : '#ffe26a'); l.addColorStop(1, on ? '#fff3a0' : '#e8a32a');
    g.beginPath(); g.roundRect(x - 88, 82, 176, h - 116, 18); g.fillStyle = l; g.fill(); g.lineWidth = on ? 12 : 6; g.strokeStyle = on ? '#ff3a1f' : '#a8541a'; g.stroke();
    label(g, n, x, 138, 86, on ? '#ff2f1f' : '#2a2c4a', '#fff', 14); bird(g, x + 2, 275, 1.3, i);
  });
}

export function createCrowStage(canvas, S) {
  const deck = canvasTex(1024, (g, w, h) => {
    g.fillStyle = '#ff7f9f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd3dc'; g.lineWidth = 9; g.lineCap = 'round';
    for (const [x, y] of [[140, 70], [880, 60], [650, 190], [300, 200]]) { g.beginPath(); for (let a = 0; a < 13; a += 0.3) g.lineTo(x + Math.cos(a) * a * 3.4, y + Math.sin(a) * a * 3.4); g.stroke(); }
    g.fillStyle = '#e8485f'; for (const [x, y] of [[480, 60], [60, 210], [960, 210]]) { star(g, x, y, 44, 20, 8); g.fill(); }
  }, { h: 256 });
  const wall = canvasTex(1024, (g, w, h) => {
    g.fillStyle = '#2f6a34'; g.fillRect(0, 0, w, h); g.fillStyle = '#a8c23f'; g.beginPath(); for (let i = 0; i <= 14; i++) g.lineTo(140 + i * 53, i % 2 ? 250 : 90 + (i % 4) * 26); g.lineTo(880, h); g.lineTo(140, h); g.fill();
    g.fillStyle = '#8f6a34'; g.beginPath(); for (let i = 0; i <= 10; i++) g.lineTo(230 + i * 57, i % 2 ? 360 : 230); g.lineTo(800, h); g.lineTo(230, h); g.fill();
    for (const s of [0, 1]) for (let i = 0; i < 6; i++) { g.save(); g.translate(s * w, 120 + i * 60); g.rotate((s ? Math.PI : 0) + (i - 2.5) * 0.3 * (s ? -1 : 1)); g.beginPath(); g.ellipse(80, 0, 130, 24, 0, 0, 7); g.fillStyle = i % 2 ? '#1f7a4a' : '#3f9f4f'; g.fill(); g.restore(); }
  }, { h: 512 });
  const K = createPusherStage(canvas, S, {
    sky: ['#ffe14a', '#c8d84a', '#5aa84a'], fog: '#c8d84a', sun: '#fff6e0', hemi: ['#f6ffe8', '#5a7a4a'], side: ['#2f9f5a', '#4fc27a'], frame: '#ff5f8f', deck, wall,
    vendor: { trim: '#ffe07a', ruby: '#ff5f8f', dome: '#3fae6a', carpet: ['#2f7a3f', '#5fb85a', '#1f5a34', '#ffe0a0'], wall: ['#1f5a34', '#3f9f5a', '#ffcf8a'] },
  });
  const { THREE, scene, add, paint, std } = K, v3 = (...a) => new THREE.Vector3(...a);

  // ---------- レールと箱 ----------
  const path = new THREE.CatmullRomCurve3([v3(4.0, 5.0, -0.35), v3(1.5, 4.6, -0.4), v3(-1.4, 4.15, -0.35), v3(-2.75, 3.85, 0.1), v3(-3.0, 3.6, 0.8), v3(-2.45, 3.4, 1.4), v3(BOX.x - 0.75, BOX.y + 0.12, BOX.z)]);
  const rail = std({ color: '#2f9f6a', roughness: 0.3, transparent: true, opacity: 0.9 });
  const tube = (pts, r) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r, 10), rail);
  const line = (dz, dy) => Array.from({ length: 30 }, (_, i) => { const u = i / 29, p = path.getPoint(u), t = path.getTangent(u); return p.add(v3(-t.z * dz, dy, t.x * dz)); });
  tube(line(0.3, -0.5), 0.07); tube(line(-0.3, -0.5), 0.07); tube(line(0.34, -0.12), 0.05);
  const out = [v3(BOX.x - 0.7, BOX.y - 0.42, BOX.z), v3(BOX.x + 0.7, BOX.y - 0.55, BOX.z + 0.05), v3(EXIT.x - 0.1, EXIT.y - 0.42, EXIT.z)];
  for (const dz of [-0.28, 0.28]) tube(out.map((p) => p.clone().add(v3(0, 0, dz))), 0.07);
  add(model([[new THREE.BoxGeometry(1.7, 0.75, 0.12), '#4a2f7a', 0, -0.32, 0.5], [new THREE.BoxGeometry(1.7, 1.0, 0.12), '#5a3f8f', 0, -0.2, -0.5], [new THREE.BoxGeometry(1.76, 0.08, 1.12), '#ffd23f', 0, -0.72, 0]]), paint, scene, BOX.x, BOX.y, BOX.z);
  const sign = add(new THREE.PlaneGeometry(1.62, 0.62), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(384, (g, w, h) => { g.fillStyle = '#ff8f2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe14a'; star(g, w / 2, h / 2, w * 0.5, 56, 14); g.fill(); label(g, 'チャンス', w / 2, h / 2 + 3, 76, '#fff', '#c2203f', 18); }, { h: 147 }) }), scene, BOX.x, BOX.y - 0.32, BOX.z + 0.57); sign.castShadow = false;

  // ---------- カラス。上の軸から腕でつり下がり、弧をえがいて下りてくる ----------
  const pivot = new THREE.Group(); pivot.position.set(BOX.x, 6.75, -0.5); scene.add(pivot);
  const crow = new THREE.Group(); pivot.add(crow);
  const LEN = Math.hypot(6.75 - BOX.y - 0.18, BOX.z + 0.5), LOW = -Math.atan2(BOX.z + 0.5, 6.75 - BOX.y - 0.18);
  const ink = '#1f2136', wingC = '#3a3e66';
  // くちばしの先が、軸から真下に LEN の所
  add(model([
    [rod(0.07, 0.07, 1.5, 10), '#c3ccd6', -0.22, -0.7, -0.1], [rod(0.07, 0.07, 1.5, 10), '#c3ccd6', 0.22, -0.7, -0.1],
    [ball(0.78), ink, 0, -LEN + 2.55, -0.3, [1, 1.05, 0.85]], ...[-1, 1].flatMap((s) => [[ball(0.55), wingC, s * 0.82, -LEN + 2.6, -0.35, [0.5, 1, 0.45], [0, 0, s * 0.55]], [ball(0.17), '#f2a03a', s * 0.3, -LEN + 3.3, -0.4, [1, 0.5, 1.5]]]),
    [ball(0.7), ink, 0, -LEN + 1.65, 0.05, [1.05, 0.95, 0.95]], [cone(0.1, 0.4, 10), ink, -0.18, -LEN + 2.4, 0.2, [1, 1, 1], [0, 0, 0.4]], [cone(0.1, 0.4, 10), ink, 0.2, -LEN + 2.4, 0.2, [1, 1, 1], [0, 0, -0.4]],
    ...[-1, 1].flatMap((s) => [[ball(0.32), '#ffffff', s * 0.3, -LEN + 1.95, 0.58, [0.95, 1.1, 0.7]], [ball(0.14, 14, 10), '#14162a', s * 0.24, -LEN + 1.9, 0.8, [1, 1.1, 0.6]]]),
  ]), paint, crow);
  // 上下のくちばし。根もとで開く
  const beak = [1, -1].map((s) => { const g = new THREE.Group(); g.position.set(0, -LEN + 1.5, 0.25 + s * 0.1); crow.add(g); add(model([[new THREE.SphereGeometry(0.5, 28, 20), s > 0 ? '#ffc02e' : '#f09a24', 0, -0.62, s * 0.1, [0.95, 1.65, s > 0 ? 0.62 : 0.45]], [cone(0.26, 0.55, 20), s > 0 ? '#ffc02e' : '#f09a24', 0, -1.25, s * 0.08, [1, 1, 0.65], [Math.PI, 0, 0]]]), paint, g); return g; });
  const held = [0, 1].map((i) => { const m = K.coin(0.5, crow); m.position.set(i * 0.35 - 0.05, -LEN - 0.12, 0.25); m.visible = false; return m; });

  let shown = '', gape = 0.2, flash = 0, spin = 0, joy = 0;
  function show(dt, time) {
    const q = S.B.draw; let lit = S.B.last;
    if (q) {
      // だんだん遅くなって、決まった所で止まる
      const u = clamp(q.t / 2.1), total = ODDS.length * 4 + q.i, k = Math.floor(total * (1 - (1 - u) ** 2.2) + 1e-6);
      if (u < 1) { lit = k % ODDS.length; if (k !== spin) { spin = k; on.tick?.(); } } else lit = Math.floor(time * 12) % 2 ? q.i : null;
    }
    const st = { lit, blink: flash > 0 && Math.floor(time * 10) % 2 === 0 }, key = JSON.stringify(st);
    if (key !== shown) { shown = key; K.panel((g, w, h) => drawPanel(g, w, h, st)); }
  }
  const on = {
    catch() { joy = 1; K.burst(BOX.x, BOX.y + 0.3, BOX.z, 40, '#fff2a0', 4, 4); },
    odds({ n }) { flash = n >= 50 ? 3 : 0.8; if (n >= 50) { K.confetti(0, 7, 3, 150, 4); K.shake(0.35); } },
  };
  return Object.assign(K, {
    on,
    tick(dt, time) {
      flash = Math.max(0, flash - dt); joy = Math.max(0, joy - dt);
      const low = S.low; pivot.rotation.x = LOW + (1 - low) * -1.15; pivot.position.y = 6.75 + (1 - low) * 0.25;
      // 下りてくる時に口を開け、パクッと閉じる。もう一度下りるまでは、くわえたまま
      const before = S.biteIn, want = before > 0 && low > 0.35 ? 1 : before > -0.5 && before <= 0 ? 0 : S.held ? 0.1 : 0.12 + (joy ? 0.3 : 0);
      gape += (want - gape) * Math.min(1, dt * (before <= 0 ? 30 : 8)); beak[0].rotation.x = -gape * 0.42; beak[1].rotation.x = gape * 0.36;
      crow.rotation.z = joy ? Math.sin(time * 22) * 0.05 : Math.sin(time * 1.8) * 0.015;
      held.forEach((m, i) => (m.visible = i < S.held));
      K.follow(S.coins, (c, m) => {
        const u = c.t / c.arrive;
        if (u < 1) { m.position.copy(path.getPoint(u)); m.rotation.set(0, Math.sin(smooth((u - 0.35) / 0.45) * Math.PI) * 0.9, u * 20); }
        else { const k = clamp((c.t - c.arrive) / INBOX); m.position.set(BOX.x - 0.75 + (EXIT.x - BOX.x + 0.75) * k, BOX.y + 0.12 + (EXIT.y - BOX.y) * k, BOX.z + (EXIT.z - BOX.z) * k); m.rotation.set(0, 0, 20 - k * 5); }
      });
      show(dt, time); K.drawPusher(); K.update(dt);
    },
  });
}
