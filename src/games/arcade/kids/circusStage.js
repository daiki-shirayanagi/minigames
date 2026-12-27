// くるくるサーカスの3D: テントの中の回る台と、まんなかで玉に乗るピエロ
import { createStage, model, ball, cone, rod, clamp, smooth, rnd, TAU } from '../stage3d.js';
import { COLORS, SLOTS, R, COIN, DROP, colorAt } from './circus.js';
import { canvasTex, star } from '../../medal/theme.js';

const TOP = 1.5; // 台の上面の高さ
const SEAT = TOP + COIN * 0.72; // 差し込まれたメダルの中心

export function createCircusStage(canvas, S) {
  const K = createStage(canvas, {
    sky: ['#3a1230', '#6a1f3f', '#8a2f45'], fog: '#5a1a38', sun: '#fff0d8', hemi: ['#ffe3e8', '#6a2a4a'],
    fit: { y: 2.3, z: 0.4, w: 5.9, h: 6.6, tilt: 0.56 },
    vendor: { trim: '#ffe07a', ruby: '#ff4f5e', dome: '#3f9bff', carpet: ['#a81f3a', '#e0485a', '#7a1430', '#ffe0b0'], wall: ['#7a1430', '#c22f4a', '#ffe0b0'] },
  });
  const { THREE, scene, add, paint } = K;
  // テントの幕と天井の旗
  const stripes = canvasTex(1024, (g, w, h) => { for (let i = 0; i < 32; i++) { const l = g.createLinearGradient((i * w) / 32, 0, ((i + 1) * w) / 32, 0), c = i % 2 ? ['#c9b48f', '#f2e2c0', '#c9b48f'] : ['#8a1a2e', '#c02a40', '#8a1a2e']; c.forEach((v, k) => l.addColorStop(k / 2, v)); g.fillStyle = l; g.fillRect((i * w) / 32, 0, w / 32 + 1, h); } }, { h: 64 });
  const cloth = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.95, side: THREE.BackSide });
  const wall = add(new THREE.CylinderGeometry(15, 15, 20, 64, 1, true), cloth, scene, 0, 4, 0); wall.castShadow = false;
  add(new THREE.CircleGeometry(15, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasTex(512, (g, s) => {
    const c = s / 2; g.fillStyle = '#c98a52'; g.fillRect(0, 0, s, s); g.fillStyle = '#b4713f'; for (let i = 0; i < 700; i++) g.fillRect(rnd(0, s), rnd(0, s), 3, 2);
    g.lineWidth = 16; g.strokeStyle = '#ffe0a0'; g.beginPath(); g.arc(c, c, s * 0.42, 0, 7); g.stroke(); g.fillStyle = '#a81f3a'; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; star(g, c + Math.cos(a) * s * 0.36, c + Math.sin(a) * s * 0.36, 13, 5.5); g.fill(); }
  }) }), scene, 0, -0.9, 0);
  const bulbs = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 15; i++) {
    const k = i / 14, x = -8 + k * 16, y = 8.4 + j * 1.7 - Math.sin(k * Math.PI) * 1.5, z = -8 - j * 2;
    if (i % 2) { const f = add(new THREE.ConeGeometry(0.42, 0.95, 3, 1).scale(1, 1, 0.1).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: COLORS[(i >> 1) % 4].hex, roughness: 0.7 }), scene, x, y - 0.4, z); f.castShadow = false; }
    else { const m = add(ball(0.17, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff3c0', emissive: '#ffcf5a', emissiveIntensity: 1 }), scene, x, y, z); m.castShadow = false; bulbs.push(m.material); }
  }

  // ---------- 回る台 ----------
  const table = new THREE.Group(); scene.add(table);
  const n = 512, topTex = canvasTex(n * 2, (g, s) => {
    const c = s / 2; g.translate(c, c);
    for (let i = 0; i < SLOTS; i++) { const a = ((i - 0.5) / SLOTS) * TAU; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, c, a, a + TAU / SLOTS); g.fillStyle = COLORS[colorAt(i)].hex; g.fill(); g.lineWidth = 9; g.strokeStyle = '#fff6df'; g.stroke(); }
    g.beginPath(); g.arc(0, 0, c * 0.52, 0, 7); g.fillStyle = '#fff1d0'; g.fill(); g.fillStyle = '#e0485a'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; star(g, Math.cos(a) * c * 0.42, Math.sin(a) * c * 0.42, 30, 13); g.fill(); }
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R + 1.0, 72), new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.5 }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = TOP; disc.receiveShadow = true; table.add(disc);
  // canvas の y は下向き、上から見た z も手前向きなので、向きはそのまま合う
  add(model([[rod(R + 1.0, R + 0.7, 0.55, 72), '#fff1d0', 0, TOP - 0.29, 0], [new THREE.TorusGeometry(R + 1.0, 0.14, 12, 90), '#ffcf33', 0, TOP - 0.02, 0, [1, 1, 1], [Math.PI / 2, 0, 0]], [rod(2.2, 3.4, 1.7, 48), '#c22f4a', 0, 0.1, 0], [rod(3.6, 3.9, 0.4, 48), '#ffcf33', 0, -0.7, 0]]), paint, table);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, m = add(ball(0.12, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff3c0', emissive: '#ffcf5a', emissiveIntensity: 1 }), table, Math.cos(a) * (R + 0.92), TOP - 0.32, Math.sin(a) * (R + 0.92)); m.castShadow = false; bulbs.push(m.material); }
  // すき間。メダルの面が外を向く
  const slots = Array.from({ length: SLOTS }, (_, i) => {
    const a = (i / SLOTS) * TAU, g = new THREE.Group(), hex = COLORS[colorAt(i)].hex; g.position.set(Math.cos(a) * R, TOP, Math.sin(a) * R); g.rotation.y = Math.PI / 2 - a; table.add(g);
    const W = COIN * 2 + 0.34, mat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.12, roughness: 0.35 });
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(W + 0.24, 0.42, 0.13), mat, g, 0, 0.2, s * 0.17);
    for (const s of [-1, 1]) add(new THREE.CapsuleGeometry(0.12, 0.42, 6, 14), mat, g, s * (W / 2 + 0.06), 0.24, 0);
    const c = K.coin(COIN, g); c.position.y = SEAT - TOP; c.visible = S.filled[i];
    return { g, mat, c, flash: 0, pop: 0 };
  });

  // ---------- ピエロ ----------
  const beach = new THREE.Group(); beach.position.y = TOP + 1.0; table.add(beach);
  const beachMat = new THREE.MeshStandardMaterial({ roughness: 0.35, map: canvasTex(256, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = ['#3f9bff', '#fff6df', '#ff4f5e', '#ffcf33'][i % 4]; g.fillRect((i * w) / 8, 0, w / 8 + 1, h); } }) });
  const roller = add(ball(1.0, 40, 28), beachMat, beach);
  const clown = new THREE.Group(); clown.position.y = TOP + 2.0; scene.add(clown);
  const suit = '#ffcf33', dot = (x, y, z, c) => [ball(0.13, 12, 8), c, x, y, z, [1, 1, 0.4]];
  add(model([
    [ball(0.78), suit, 0, 0.85, 0, [1, 1.1, 0.9]], dot(0, 1.05, 0.68, '#ff4f5e'), dot(0, 0.65, 0.7, '#3f9bff'),
    ...[-1, 1].flatMap((s) => [[rod(0.26, 0.3, 0.7, 18), '#3f9bff', s * 0.34, 0.2, 0.05], [ball(0.32), '#e0303f', s * 0.36, -0.03, 0.22, [0.9, 0.55, 1.5]]]),
    ...Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return [ball(0.2, 12, 8), i % 2 ? '#ffffff' : '#ff8fb4', Math.cos(a) * 0.52, 1.66, Math.sin(a) * 0.5, [1, 0.5, 1]]; }),
  ]), paint, clown);
  const head = new THREE.Group(); head.position.y = 2.2; clown.add(head);
  add(model([
    [ball(0.62), '#ffe9d6', 0, 0, 0], [ball(0.17), '#ff3344', 0, -0.02, 0.63],
    ...[-1, 1].flatMap((s) => [
      [ball(0.17), '#ffffff', s * 0.23, 0.17, 0.5, [0.85, 1.25, 0.5]], [ball(0.085, 14, 10), '#1c2440', s * 0.21, 0.16, 0.59], [ball(0.1, 12, 8), '#ff9fb0', s * 0.36, -0.12, 0.47, [1, 0.8, 0.5]],
      [ball(0.33), '#ff7a2e', s * 0.66, 0.12, -0.06], [ball(0.26), '#ff7a2e', s * 0.6, 0.42, -0.06], [ball(0.26), '#ff7a2e', s * 0.6, -0.17, -0.08],
    ]),
    [new THREE.TorusGeometry(0.27, 0.055, 10, 24, Math.PI), '#e0303f', 0, -0.17, 0.52, [1, 1, 1], [0.25, 0, Math.PI]],
    [cone(0.42, 0.95, 32), '#3f6bff', 0, 0.95, 0], [ball(0.15), '#fff1c0', 0, 1.45, 0], [new THREE.TorusGeometry(0.41, 0.09, 10, 32), '#ffffff', 0, 0.5, 0, [1, 1, 1], [Math.PI / 2, 0, 0]], [ball(0.09, 10, 8), '#ffcf33', 0, 0.85, 0.24],
  ]), paint, head);
  const arms = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 0.66, 1.3, 0); clown.add(g); add(model([[new THREE.CapsuleGeometry(0.17, 0.62, 6, 14), suit, s * 0.4, 0, 0, [1, 1, 1], [0, 0, Math.PI / 2]], [ball(0.23), '#ffffff', s * 0.88, 0, 0]]), paint, g); return g; });

  // ---------- メダルを落とす口 ----------
  const chute = new THREE.Group(); chute.position.set(0, SEAT + DROP, R); scene.add(chute);
  add(model([[new THREE.BoxGeometry(0.16, 1.5, 0.5), '#ffcf33', -0.74, 0.35, 0], [new THREE.BoxGeometry(0.16, 1.5, 0.5), '#ffcf33', 0.74, 0.35, 0], [new THREE.BoxGeometry(1.6, 1.4, 0.1), '#c22f4a', 0, 0.35, -0.24], [cone(0.24, 0.4, 3), '#ffffff', 0, -0.75, 0, [1, 1, 0.3], [Math.PI, 0, 0]], [ball(0.2), '#ff4f5e', -0.74, 1.2, 0], [ball(0.2), '#ff4f5e', 0.74, 1.2, 0]]), paint, chute);
  const next = K.coin(COIN, chute);

  const falling = new Map();
  let cheer = 0, sad = 0, parade = 0, push = 0;
  const pos = new THREE.Vector3();
  const on = {
    drop(c) { falling.set(c, K.coin(COIN)); push = 1; },
    fit({ i, k, set, parade: big }) {
      const s = slots[i]; s.c.visible = true; s.flash = 1; s.g.getWorldPosition(pos);
      K.burst(pos.x, SEAT + 0.4, pos.z, 34, COLORS[k].hex, 4, 4); cheer = Math.max(cheer, big ? 3.4 : set ? 1.6 : 0.7);
      if (set) slots.forEach((o, j) => { if (colorAt(j) === k) o.flash = 1.6; });
      if (set) K.confetti(0, 5, 3, big ? 150 : 60, big ? 5 : 3);
      if (big) { parade = 3.4; K.shake(0.4); }
    },
    clear({ slots: list }) { for (const j of list) slots[j].pop = 0.5; },
    miss() { sad = 0.9; pos.set(0, TOP + 0.6, R); K.burst(pos.x, pos.y, pos.z, 8, '#fff', 3, 2); },
    turn() {},
  };
  return Object.assign(K, {
    on,
    tick(dt, time) {
      table.rotation.y = -S.angle;
      for (const [i, s] of slots.entries()) {
        s.flash = Math.max(0, s.flash - dt); s.mat.emissiveIntensity = 0.12 + (s.flash ? (0.5 + 0.5 * Math.sin(time * 22)) * 1.1 : 0);
        if (s.pop) { s.pop = Math.max(0, s.pop - dt); s.c.position.y = SEAT - TOP + (0.5 - s.pop) * 9; s.c.rotation.y += dt * 18; if (!s.pop) { s.c.visible = S.filled[i]; s.c.position.y = SEAT - TOP; s.c.rotation.y = 0; } }
      }
      push = Math.max(0, push - dt * 2.4); next.visible = push < 0.55; next.position.y = Math.max(0, (push / 0.55)) * 1.1;
      for (const [c, m] of falling) {
        m.position.set(c.x, SEAT + c.y, c.z); m.rotation.x = c.miss ? c.spin : 0;
        if (!S.coins.includes(c)) { m.removeFromParent(); falling.delete(c); }
      }
      cheer = Math.max(0, cheer - dt); sad = Math.max(0, sad - dt); parade = Math.max(0, parade - dt);
      roller.rotation.x = Math.sin(time * 1.7) * 0.3; roller.rotation.z = Math.sin(time * 1.1) * 0.25;
      const sway = Math.sin(time * 1.7) * 0.07;
      clown.position.y = TOP + 2.0 + (cheer ? Math.abs(Math.sin(time * 9)) * 0.55 : 0);
      clown.rotation.set(0, parade ? time * 6 : Math.sin(time * 0.8) * 0.25, sway);
      head.rotation.set(sad ? 0.35 : 0, 0, -sway * 1.6 + (sad ? Math.sin(time * 13) * 0.12 : 0));
      arms.forEach((a, k) => { const s = k ? 1 : -1, up = cheer ? 1.15 + Math.sin(time * 16) * 0.25 : sad ? -0.9 : 0.12 + Math.sin(time * 1.7 + k * 2) * 0.35; a.rotation.z += (s * up - a.rotation.z) * Math.min(1, dt * 14); });
      bulbs.forEach((b, i) => { b.emissiveIntensity = 0.55 + (Math.floor(time * (cheer ? 9 : 2.5)) % 3 === i % 3 ? 1.1 : 0); });
      K.update(dt);
    },
  });
}
