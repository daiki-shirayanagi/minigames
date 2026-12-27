// ピエロとカラスの台に共通の3D: 2段のプッシャー、その上のメダル、払い出し口、両がわの板、上の抽選パネル
import { createStage, model, ball, rod } from '../stage3d.js';
import { halfAt } from './pusher.js';
import { canvasTex } from '../../medal/theme.js';

export const FONT = '"Hiragino Maru Gothic ProN", "Zen Maru Gothic", system-ui, sans-serif';
// 影つきのふち文字
export function label(g, text, x, y, px, fill, edge, w = px * 0.24) {
  g.font = `900 ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = w; g.strokeStyle = edge; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
}

// o: createStage の色など / side: 左右の板 [地, 模様] / deck: 舞台の床の絵 / wall: 奥の壁の絵 / frame: ふちの色 / back: 奥の壁の z
export function createPusherStage(canvas, S, o) {
  const K = createStage(canvas, { ...o, fit: { y: 3.55, z: 0.9, w: 4.75, h: 8.6, tilt: 0.44, ...o.fit } });
  const { THREE, scene, add, paint } = K, { back = -1.1 } = o, F = S.B.pusher, P = F.P, HOPPER = S.B.hopper;
  const std = (v) => new THREE.MeshStandardMaterial(v), flat = (map) => std({ map, roughness: 0.75 });
  const steel = std({ color: '#c3ccd6', metalness: 0.75, roughness: 0.32 }), dark = std({ color: '#262a3a', metalness: 0.5, roughness: 0.4 });

  // ---------- 下の段。手前へ広がる ----------
  const shape = new THREE.Shape([[-P.half, 0], [-P.half, -P.flare], [-P.wide, -P.edge], [P.wide, -P.edge], [P.half, -P.flare], [P.half, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  add(new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false }).rotateX(-Math.PI / 2), dark, scene, 0, -0.3, 0);
  const table = add(new THREE.BoxGeometry(P.half * 2 - 0.06, P.top, 6), steel);
  const lip = add(new THREE.BoxGeometry(P.half * 2 - 0.06, 0.16, 0.06), std({ color: o.frame, roughness: 0.35 }));
  // 左右の壁と、模様の板
  const board = canvasTex(256, (g, s) => { g.fillStyle = o.side[0]; g.fillRect(0, 0, s, s); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = o.side[(x + y) % 2 ? 1 : 0]; g.beginPath(); g.moveTo(x * 32 + 16, y * 32); g.lineTo(x * 32 + 32, y * 32 + 16); g.lineTo(x * 32 + 16, y * 32 + 32); g.lineTo(x * 32, y * 32 + 16); g.fill(); } }, { repeat: [0.35, 0.35] });
  for (const s of [-1, 1]) {
    const w = 3, h = 0.95, sh = new THREE.Shape([[P.half, 0.4], [P.half, -P.flare], [P.wide, -P.edge - 0.1], [P.wide + w, -P.edge - 0.1], [P.wide + w, 0.4]].map(([x, y]) => new THREE.Vector2(s * x, y)));
    add(new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }).rotateX(-Math.PI / 2), flat(board), scene, 0, h - 0.2, 0);
    const n = 14; // 段と板の間の壁
    for (let i = 0; i < n; i++) { const z0 = (i / n) * P.edge, z1 = ((i + 1) / n) * P.edge, x0 = halfAt(z0, P), x1 = halfAt(z1, P), m = add(new THREE.BoxGeometry(0.08, h + 0.1, Math.hypot(z1 - z0, x1 - x0) + 0.02), steel, scene, s * ((x0 + x1) / 2 + 0.04), (h + 0.1) / 2, (z0 + z1) / 2); m.rotation.y = s * Math.atan2(x1 - x0, z1 - z0); m.castShadow = false; }
  }
  // 手前の口。まんなかが獲得、両はしは戻らない
  const mouth = (x0, x1, draw, w, h) => { const m = add(new THREE.PlaneGeometry(x1 - x0, 1.25), flat(canvasTex(w, draw, { h })), scene, (x0 + x1) / 2, -0.75, P.edge + 0.42); m.rotation.x = -0.95; };
  mouth(-P.mouth, P.mouth, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#ffe66a'); l.addColorStop(1, '#ff9f2a'); g.fillStyle = l; g.fillRect(0, 0, w, h); label(g, '▼ ゲット！ ▼', w / 2, h / 2, h * 0.5, '#fff', '#c22f2f'); }, 512, 170);
  for (const s of [-1, 1]) {
    const a = P.mouth, b = P.wide + 0.05;
    mouth(s > 0 ? a : -b, s > 0 ? b : -a, (g, w, h) => { g.fillStyle = '#1a1c2a'; g.fillRect(0, 0, w, h); label(g, '×', w / 2, h / 2, h * 0.5, '#6a7090', '#0c0d16'); }, 256, 170);
    add(model([[new THREE.BoxGeometry(0.12, 0.34, 0.9), o.frame, 0, 0, 0], [ball(0.13, 14, 10), '#fff6df', 0, 0.2, 0.42]]), paint, scene, s * P.mouth, -0.18, P.edge + 0.42);
  }
  add(new THREE.BoxGeometry(P.wide * 2 + 6.3, 1.6, 0.6), std({ color: o.frame, roughness: 0.4 }), scene, 0, -1.95, P.edge + 1.05);

  // ---------- 舞台の床と奥の壁、上のパネル ----------
  const deck = add(new THREE.BoxGeometry(P.half * 2 + 6, 0.2, 1.1 - back), flat(o.deck), scene, 0, 2.35, (1.1 + back) / 2); deck.receiveShadow = true;
  const wall = add(new THREE.PlaneGeometry(12, 6), flat(o.wall), scene, 0, 5.2, back); wall.castShadow = false;
  add(new THREE.BoxGeometry(P.half * 2 + 0.2, 1.35, 0.12), dark, scene, 0, 1.6, 0.02);
  const pw = 1024, ph = 400, tex = canvasTex(pw, () => {}, { h: ph });
  const panel = add(new THREE.PlaneGeometry(8.4, 8.4 * (ph / pw)), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), scene, 0, 9.0, -0.6); panel.castShadow = false;
  add(new THREE.BoxGeometry(8.75, 8.4 * (ph / pw) + 0.35, 0.3), std({ color: o.frame, roughness: 0.4 }), scene, 0, 9.0, -0.78);

  // ---------- 払い出し口（左の筒） ----------
  add(model([[new THREE.CylinderGeometry(0.85, 0.85, 4.2, 28, 1, true), '#dfe8f5', 0, -2.1, 0], [rod(0.9, 0.9, 0.5, 28), '#b9c3d0', 0, 0.05, 0], [new THREE.BoxGeometry(0.75, 0.62, 0.9), '#8e99a8', 0.5, 0.42, 0, [1, 1, 1], [0, 0, 0.35]]]), std({ vertexColors: true, metalness: 0.5, roughness: 0.3, transparent: true, opacity: 0.82, side: THREE.DoubleSide }), scene, HOPPER.x - 0.35, HOPPER.y, HOPPER.z - 0.5);
  const stock = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 0.13, 20), K.coinSkin, 40), d = new THREE.Object3D();
  for (let i = 0; i < 40; i++) { const a = i * 2.4; d.position.set(HOPPER.x - 0.35 + Math.cos(a) * 0.28, HOPPER.y - 4 + i * 0.09, HOPPER.z - 0.5 + Math.sin(a) * 0.28); d.rotation.set(Math.sin(i * 7) * 0.4, 0, Math.cos(i * 5) * 0.4); d.updateMatrix(); stock.setMatrixAt(i, d.matrix); }
  scene.add(stock);

  // ---------- 台の上のメダル ----------
  const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(P.R, P.R, P.HH * 2, 32), K.coinSkin, P.max);
  coins.castShadow = coins.receiveShadow = true; coins.frustumCulled = false; scene.add(coins);
  // レールの上のメダル
  const rolling = new Map();
  return Object.assign(K, {
    std, flat,
    // パネルを描く。fn(g, 幅, 高さ)
    panel(fn) { fn(tex.image.getContext('2d'), pw, ph); tex.needsUpdate = true; },
    // list のメダルを1枚ずつ動かす。place(c, mesh)
    follow(list, place) {
      for (const c of list) { if (!rolling.has(c)) rolling.set(c, K.coin(P.R)); place(c, rolling.get(c)); }
      for (const [c, m] of rolling) if (!list.includes(c)) { m.removeFromParent(); rolling.delete(c); }
    },
    drawPusher() {
      const z = F.shown; table.position.set(0, P.top / 2, z - 3); lip.position.set(0, P.top - 0.12, z + 0.01);
      let i = 0;
      for (const { b } of F.coins) { d.position.copy(b.translation()); d.quaternion.copy(b.rotation()); d.updateMatrix(); coins.setMatrixAt(i++, d.matrix); }
      coins.count = i; coins.instanceMatrix.needsUpdate = true;
    },
  });
}
