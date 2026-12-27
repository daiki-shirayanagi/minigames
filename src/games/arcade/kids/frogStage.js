// ぱっくんガエルの3D: 池のはすの葉に並ぶ3匹のカエルと、メダルを飛ばすスプーン
import { createStage, model, ball, cone, rod, clamp, smooth, rnd, TAU } from '../stage3d.js';
import { FROGS, FROM, FULL, reach } from './frog.js';
import { canvasTex } from '../../medal/theme.js';

const SKIN = [['#5cc94f', '#c9f2a0'], ['#35b8b0', '#c6f5e6'], ['#8f6fe0', '#e6d8ff']]; // からだ、おなか

export function createFrogStage(canvas, S) {
  const K = createStage(canvas, {
    sky: ['#4aa3d8', '#8fd0e8', '#cfeee0'], fog: '#8fd0d8', sun: '#fff2d0', hemi: ['#d8f2ff', '#2f7a5a'],
    fit: { y: 0.4, z: 0.35, w: 5.5, h: 10.9, tilt: 0.86 },
    vendor: { trim: '#ffe07a', ruby: '#ff5f7e', dome: '#5cc94f', carpet: ['#1f7a5a', '#3fae74', '#17604a', '#d8f2a0'], wall: ['#17604a', '#2f8f62', '#d8f2a0'] },
  });
  const { THREE, scene, add, paint } = K;
  // 池
  const water = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.1, map: canvasTex(512, (g, s) => {
    g.fillStyle = '#1f86a0'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(190,240,240,${rnd(0.04, 0.16)})`; g.lineWidth = rnd(1, 4); g.beginPath(); g.ellipse(rnd(0, s), rnd(0, s), rnd(14, 60), rnd(4, 14), 0, 0, 7); g.stroke(); }
  }, { repeat: [7, 7] }) });
  const pond = add(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), water); pond.castShadow = false;
  // はすの葉。切れこみのある円
  const pad = (x, z, r, a, color = '#3f9f4a') => add(new THREE.CylinderGeometry(r, r * 0.96, 0.14, 40, 1, false, a, TAU - 0.5), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), scene, x, 0.09, z);
  const petal = ball(0.3, 14, 10), flower = model([
    ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU; return [petal, '#ff9ecb', Math.cos(a) * 0.36, 0.26, Math.sin(a) * 0.36, [0.55, 1.15, 0.3], [Math.sin(a) * 0.6, Math.PI / 2 - a, -Math.cos(a) * 0.6]]; }),
    ...Array.from({ length: 5 }, (_, i) => { const a = ((i + 0.5) / 5) * TAU; return [petal, '#ffd3e6', Math.cos(a) * 0.17, 0.36, Math.sin(a) * 0.17, [0.5, 1.1, 0.3], [Math.sin(a) * 0.3, Math.PI / 2 - a, -Math.cos(a) * 0.3]]; }),
    [ball(0.14), '#ffd23f', 0, 0.34, 0],
  ]);
  for (const [x, z, r, f] of [[-4.6, 4.6, 1.3, 1], [4.7, 1.2, 1.5, 0], [-4.4, -1.2, 1.2, 0], [4.3, -5.4, 1.4, 1], [-4.9, -7.2, 1.7, 1], [4.9, 6.3, 1.1, 0], [-2.7, -12.6, 1.4, 0], [3.4, -12.8, 1.6, 1]]) { pad(x, z, r, rnd(0, 6), '#368f4c'); if (f) add(flower, paint, scene, x, 0.14, z).scale.setScalar(rnd(1.1, 1.5)); }
  // 岸の草とがま
  const reed = model([[rod(0.05, 0.07, 4.6, 8), '#4f8f3a', 0, 2.3, 0], [rod(0.17, 0.17, 1.0, 14), '#7a4a22', 0, 4.2, 0], [cone(0.05, 0.6, 8), '#c9a35a', 0, 5, 0]]);
  for (let i = 0; i < 30; i++) { const side = i % 2 ? 1 : -1, m = add(reed, paint, scene, side * rnd(6.2, 11), -0.2, rnd(-15, 5)); m.scale.setScalar(rnd(0.6, 1)); m.rotation.z = rnd(-0.09, 0.09); }
  for (let i = 0; i < 26; i++) add(ball(rnd(1.6, 3.4), 18, 12), new THREE.MeshStandardMaterial({ color: ['#3f9f5a', '#56b568', '#2f8a58'][i % 3], roughness: 0.9 }), scene, (i - 13) * 2.2 + rnd(-0.6, 0.6), -0.4, -19 + rnd(-1.5, 1.5));

  // ---------- カエル。口は上を向いて開く「おわん」 ----------
  const inside = new THREE.MeshStandardMaterial({ color: '#d8425a', roughness: 0.7, side: THREE.DoubleSide });
  const frogs = FROGS.map((f, i) => {
    const [skin, belly] = SKIN[i], R = f.r * 1.22, g = new THREE.Group(); g.position.set(0, 0.16, f.z); scene.add(g);
    pad(0, f.z, R * 1.75, 0.6, '#4bb055');
    const body = new THREE.Group(); g.add(body);
    const H = f.y - 0.16; // 口の高さ
    add(model([
      [ball(R), skin, 0, H * 0.42, 0, [1.12, 0.62, 1.05]], [ball(R * 0.86), belly, 0, H * 0.36, R * 0.34, [1, 0.58, 0.86]],
      ...[-1, 1].flatMap((s) => [
        [ball(R * 0.5), skin, s * R * 0.98, 0.26, -R * 0.12, [0.8, 0.75, 1.15]], [ball(R * 0.3), skin, s * R * 1.12, 0.08, R * 0.6, [1, 0.32, 1.3]],
        [ball(R * 0.22), skin, s * R * 0.5, 0.06, R * 1.12, [1.1, 0.35, 1.2]], [rod(R * 0.13, R * 0.17, H * 0.6, 14), skin, s * R * 0.5, H * 0.28, R * 0.98],
        [ball(R * 0.16), '#ff9f9f', s * R * 0.92, H * 0.66, R * 0.62, [0.7, 0.55, 0.4]],
      ]),
    ]), paint, body);
    // 下のくちびると、口の中
    add(new THREE.TorusGeometry(R * 0.98, R * 0.13, 14, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: skin, roughness: 0.45 }), body, 0, H, 0);
    add(new THREE.SphereGeometry(R * 0.96, 32, 14, 0, TAU, Math.PI / 2, Math.PI / 2).scale(1, 0.62, 1), inside, body, 0, H, 0);
    const tongue = add(ball(R * 0.5, 20, 12).scale(1, 0.3, 1.25), new THREE.MeshStandardMaterial({ color: '#ff8fa0', roughness: 0.5 }), body, 0, H - R * 0.38, R * 0.15);
    // 上あご。奥のちょうつがいで開く
    const jaw = new THREE.Group(); jaw.position.set(0, H + 0.05, -R * 0.95); body.add(jaw);
    const eye = (s) => [[ball(R * 0.34), skin, s * R * 0.5, R * 0.5, R * 0.55], [ball(R * 0.27), '#ffffff', s * R * 0.5, R * 0.58, R * 0.68], [ball(R * 0.15), '#17202e', s * R * 0.48, R * 0.6, R * 0.86], [ball(R * 0.055, 10, 8), '#ffffff', s * R * 0.42, R * 0.68, R * 0.97]];
    const crown = i === 2 ? [[rod(R * 0.38, R * 0.34, R * 0.22), '#ffcf33', 0, R * 0.72, R * 0.72], ...Array.from({ length: 5 }, (_, k) => { const a = (k / 5) * TAU; return [cone(R * 0.12, R * 0.3, 10), '#ffcf33', Math.cos(a) * R * 0.3, R * 0.95, R * 0.72 + Math.sin(a) * R * 0.3]; }), [ball(R * 0.08), '#ff4f6e', 0, R * 0.74, R * 1.1]] : [];
    add(model([[new THREE.SphereGeometry(R * 1.06, 36, 14, 0, TAU, 0, Math.PI / 2), skin, 0, 0, R * 0.95, [1, 0.5, 1]], ...eye(-1), ...eye(1), ...crown, [ball(R * 0.05, 8, 6), '#2c5a2a', -R * 0.12, R * 0.3, R * 1.83], [ball(R * 0.05, 8, 6), '#2c5a2a', R * 0.12, R * 0.3, R * 1.83]]), paint, jaw);
    add(new THREE.CircleGeometry(R, 36).rotateX(Math.PI / 2), inside, jaw, 0, -0.01, R * 0.95);
    // 食べた数の札
    const sign = add(new THREE.PlaneGeometry(R * 1.9, R * 0.5), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(256, () => {}, { h: 68 }) }), g, 0, 0.42, R * 1.62); sign.rotation.x = -0.6; sign.castShadow = false;
    const draw = (n) => {
      const t = sign.material.map, c = t.image.getContext('2d'); c.clearRect(0, 0, 256, 68); c.fillStyle = 'rgba(16,48,40,.82)'; c.beginPath(); c.roundRect(2, 6, 252, 56, 28); c.fill();
      for (let k = 0; k < FULL; k++) { c.beginPath(); c.arc(34 + k * 47, 34, 17, 0, 7); c.fillStyle = k < n ? '#ffd23f' : '#3a6a5c'; c.fill(); if (k < n) { c.lineWidth = 4; c.strokeStyle = '#a5711a'; c.stroke(); } }
      t.needsUpdate = true;
    };
    draw(S.frogs[i].ate);
    return { g, body, jaw, tongue, draw, gulp: 0, hop: 0, R, H };
  });

  // ---------- メダルを飛ばすスプーン ----------
  const base = new THREE.Group(); base.position.set(0, 0, FROM.z + 0.9); scene.add(base);
  add(model([[rod(1.5, 1.7, 0.35, 40), '#b9793f', 0, 0.2, 0], [rod(1.5, 1.5, 0.05, 40), '#e0b070', 0, 0.4, 0], [rod(0.16, 0.16, 1.5, 18), '#ff5f7e', 0, 0.8, 0, [1, 1, 1], [0, 0, Math.PI / 2]], ...[-1, 1].map((s) => [rod(0.2, 0.28, 0.8, 16), '#7a4a22', s * 0.65, 0.65, 0])]), paint, base);
  const arm = new THREE.Group(); arm.position.set(0, 0.85, 0); base.add(arm);
  add(model([[rod(0.12, 0.15, 1.7, 16), '#ffd23f', 0, 0, 0.75, [1, 1, 1], [Math.PI / 2, 0, 0]], [new THREE.SphereGeometry(0.62, 28, 12, 0, TAU, Math.PI / 2, Math.PI / 2), '#ff5f7e', 0, 0.34, 1.75, [1, 0.6, 1]], [new THREE.TorusGeometry(0.62, 0.07, 10, 32), '#ffe7ec', 0, 0.34, 1.75, [1, 1, 1], [Math.PI / 2, 0, 0]]]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide }), arm);
  const loaded = K.coin(0.46, arm); loaded.position.set(0, 0.3, 1.75); loaded.rotation.x = -Math.PI / 2;
  // ねらっている所の水の輪
  const mark = add(new THREE.RingGeometry(0.62, 0.86, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: 0.9, depthTest: false }), scene, 0, 0.2, 0); mark.castShadow = false; mark.renderOrder = 5; mark.visible = false;

  const flying = new Map(), rings = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: '#dff8ff', transparent: true, depthWrite: false });
  let snap = 0;
  const on = {
    shoot(c) { const m = K.coin(0.46); flying.set(c, m); snap = 1; },
    eat({ i, full }) {
      const f = frogs[i]; f.gulp = 0.7; f.draw(full ? FULL : S.frogs[i].ate);
      K.burst(0, FROGS[i].y + 0.4, FROGS[i].z, 36, '#ffd23f', 4, 4);
      if (full) { f.burp = 1.8; K.confetti(0, 4, FROGS[i].z + 1, 110, 2.5); K.shake(0.35); }
    },
    bonk({ i }) { frogs[i].hop = 0.3; K.burst(0, FROGS[i].y + 0.8, FROGS[i].z, 10, '#fff', 3, 2); },
    splash(c) { K.burst(c.x, 0.2, c.z, 26, '#9fe8ff', 2.4, 4); const m = add(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), ringMat.clone(), scene, c.x, 0.05, c.z); m.castShadow = false; rings.push({ m, t: 0 }); },
  };
  return Object.assign(K, {
    on,
    tick(dt, time) {
      water.map.offset.set(time * 0.006, Math.sin(time * 0.3) * 0.01);
      frogs.forEach((f, i) => {
        const a = S.frogs[i];
        f.gulp = Math.max(0, f.gulp - dt); f.hop = Math.max(0, f.hop - dt);
        if (f.burp) { f.burp = Math.max(0, f.burp - dt); if (!f.burp) f.draw(a.ate); }
        const shut = f.gulp > 0.12 || f.burp ? 0 : a.open; // 食べた直後は口を閉じて、もぐもぐ
        f.now = (f.now ?? 1) + (shut - (f.now ?? 1)) * Math.min(1, dt * 16);
        f.jaw.rotation.x = -f.now * 1.25;
        const q = f.burp ? 1.18 + Math.sin(time * 26) * 0.05 : 1 + Math.sin(time * 2.2 + i) * 0.015 + Math.sin(f.gulp * 26) * f.gulp * 0.12;
        f.body.scale.set(q, 2 - q + (f.burp ? 0.14 : 0), q); f.g.position.y = 0.16 + Math.sin(time * 1.3 + i * 2) * 0.03 + Math.sin(f.hop / 0.3 * Math.PI) * 0.3;
        f.tongue.position.z = f.R * (0.15 + Math.sin(time * 3 + i) * 0.05);
      });
      snap = Math.max(0, snap - dt * 3.2);
      arm.rotation.x = S.charge !== null ? 0.12 + S.power * 0.5 : snap > 0 ? -Math.sin(smooth(snap) * Math.PI * 0.5) * 1.5 : 0.12;
      loaded.visible = snap < 0.05;
      mark.visible = S.charge !== null;
      if (mark.visible) mark.position.z = FROM.z - reach(S.power);
      for (const [c, m] of flying) {
        m.position.set(c.x, c.y, c.z); m.rotation.x = c.spin;
        if (!S.coins.includes(c)) { m.removeFromParent(); flying.delete(c); }
      }
      for (const r of [...rings]) { r.t += dt; r.m.scale.setScalar(0.4 + r.t * 2.4); r.m.material.opacity = clamp(1 - r.t) * 0.7; if (r.t > 1) { r.m.removeFromParent(); r.m.geometry.dispose(); rings.splice(rings.indexOf(r), 1); } }
      K.update(dt);
    },
  });
}
