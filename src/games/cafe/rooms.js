// 店の背景（壁・床・窓の外・飾り）。5つの店で共有する。店ごとの違いは ROOMS にまとめてある
// 動かない飾りは bake() で1つの形にまとめ、模様は canvas に描いた絵を貼る（スマホの描画の負担を増やさないため）
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grad, toon, mesh, geo, rbox, cyl, tor, grp } from './scene3d.js';
import { seeded } from './people.js';

const WALL_Z = -4.3, FLOOR_Y = -1.1, DADO = 0.85; // 奥の壁 / 床の高さ / 腰壁の上
const FLAT = 1 / Math.sin(Math.PI / 2 - 0.92); // 見下ろすぶん壁の物は縦に縮んで見える。文字はこの倍だけ縦に伸ばす
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
const sph = (r, c) => mesh(geo(THREE.SphereGeometry, r, 11, 7), typeof c === 'number' ? toon(c) : c); // 小さく見える飾り用の、面の少ない球
const slab = (w, h, d, c) => mesh(geo(THREE.BoxGeometry, w, h, d), toon(c)); // 角を丸めない板（本など、数の多い物）
const css = (c) => '#' + c.toString(16).padStart(6, '0');
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

// ---------- 模様 ----------
function tex(w, h, draw, rx = 0, ry = 1) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h, seeded(w * 7 + h));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return t;
}
const box = (c, x, y, w, h, col) => { c.fillStyle = typeof col === 'number' ? css(col) : col; c.fillRect(x, y, w, h); };
// 板: 1枚ごとに色を少し変え、木目を入れる。vertical なら縦張り
function planks(base, { n = 4, vertical = false, vary = 0.1, line = 0.35, joint = true } = {}) {
  return (c, w, h, r) => {
    if (vertical) { c.translate(w, 0); c.rotate(Math.PI / 2); [w, h] = [h, w]; }
    const b = h / n;
    for (let i = 0; i < n; i++) {
      const cut = joint ? w * (0.2 + 0.6 * r()) : w;
      for (const [x, l] of [[0, cut], [cut, w - cut]]) {
        if (l <= 0) continue;
        box(c, x, i * b, l, b, mix(base, r() < 0.5 ? 0x5a3218 : 0xfff0d8, r() * vary));
        c.strokeStyle = css(mix(base, 0x4a2814, 0.35)); c.globalAlpha = 0.22; c.lineWidth = 1.2;
        for (let k = 0; k < 4; k++) { const y = i * b + b * (0.15 + 0.7 * r()); c.beginPath(); c.moveTo(x + 4, y); c.bezierCurveTo(x + l * 0.3, y + 5 * (r() - 0.5), x + l * 0.7, y + 5 * (r() - 0.5), x + l - 4, y); c.stroke(); }
        c.globalAlpha = 1;
      }
      const dark = css(mix(base, 0x3a2010, line)); box(c, 0, i * b, w, 2, dark); if (joint) box(c, cut, i * b, 2, b, dark);
    }
  };
}
const checker = (a, b, joint) => (c, w, h) => { const s = w / 2; for (const [x, y] of [[0, 0], [1, 1], [1, 0], [0, 1]]) { box(c, x * s, y * s, s, s, x === y ? a : b); } c.strokeStyle = css(joint); c.lineWidth = 3; for (const k of [0, s]) { c.strokeRect(k, -5, s, h + 10); c.strokeRect(-5, k, w + 10, s); } };
const bricks = (base, joint, vary) => (c, w, h, r) => {
  box(c, 0, 0, w, h, joint); const rows = 6, cols = 3, bh = h / rows, bw = w / cols;
  for (let j = 0; j < rows; j++) { const cs = Array.from({ length: cols }, () => mix(base, r() < 0.5 ? 0xb07a4f : 0xffffff, r() * vary)); for (let i = -1; i < cols; i++) { c.fillStyle = css(cs[(i + cols) % cols]); c.beginPath(); c.roundRect((i + (j % 2) / 2) * bw + 2, j * bh + 2, bw - 4, bh - 4, 5); c.fill(); if (i === cols - 1 && j % 2) break; } }
};
const stripes = (a, b, motif) => (c, w, h) => { box(c, 0, 0, w, h, a); box(c, w / 4, 0, w / 2, h, b); motif?.(c, w, h); };
const leaf = (c, x, y, l, a) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.35, -l * 0.5, 0, -l); c.quadraticCurveTo(-l * 0.35, -l * 0.5, 0, 0); c.fill(); c.restore(); };
const sprig = (col, s = 1) => (c, w, h) => { c.fillStyle = c.strokeStyle = css(col); c.lineWidth = 2.5; for (const [x, y] of [[w / 2, h * 0.42], [0, h * 0.92], [w, h * 0.92]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 34 * s); c.stroke(); leaf(c, x, y - 30 * s, 20 * s, 0); for (const k of [0, 1]) { leaf(c, x, y - (4 + k * 13) * s, 20 * s, 0.95); leaf(c, x, y - (4 + k * 13) * s, 20 * s, -0.95); } } };
// 腰壁の鏡板（四角い枠の木の板）
const panels = (base) => (c, w, h, r) => { planks(base, { n: 3, vertical: true, vary: 0.05, line: 0.08, joint: false })(c, w, h, r); c.setTransform(1, 0, 0, 1, 0, 0); const m = w * 0.13; c.lineWidth = 7; c.strokeStyle = css(mix(base, 0x2a1408, 0.4)); c.strokeRect(m, h * 0.1, w - m * 2, h * 0.72); c.lineWidth = 3; c.strokeStyle = css(mix(base, 0xffe8c8, 0.35)); c.strokeRect(m + 6, h * 0.1 + 6, w - m * 2 - 12, h * 0.72 - 12); };

const texMat = (map, o = {}) => new THREE.MeshToonMaterial({ map, gradientMap: grad, ...o });
const plane = (w, h, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.receiveShadow = false; return m; };
const noDepth = { transparent: true, depthWrite: false };

// ---------- 動かない飾りを1つの形にまとめる ----------
let bakeMat; // 部屋の色（朝・夕・夜）を一度に変えられるよう、全部で1つを使う
function bake(...all) {
  bakeMat ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, side: THREE.DoubleSide });
  const live = all.filter((o) => o.userData.live), root = grp(...all.filter((o) => !o.userData.live)), // live: あとからモデルに差しかわる物は、まとめない
    geos = [], keep = []; root.updateMatrixWorld(true);
  root.traverse((m) => {
    if (!m.isMesh) return;
    if (m.material.map || m.material.transparent || m.material.emissive?.getHex()) { keep.push(m); return; }
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count, C = m.material.color, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([C.r, C.g, C.b], i * 3);
    g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g.applyMatrix4(m.matrixWorld));
  });
  const out = grp(...live);
  if (geos.length) out.add(new THREE.Mesh(mergeGeometries(geos), bakeMat));
  for (const m of keep) { m.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.castShadow = false; out.add(m); }
  return out;
}

// ---------- ぼかした影・明かり ----------
let softT, beamT;
const softTex = () => (softT ||= tex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#ffffff90'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }));
const shadeMat = new THREE.MeshBasicMaterial({ ...noDepth, color: 0x3a2010, opacity: 0.38 });
const shade = (w, h, x, y, z = WALL_Z + 0.03) => { shadeMat.map ||= softTex(); return at(plane(w, h, shadeMat), x, y, z); };
const floorShade = (w, d, x, z) => rot(shade(w, d, x, FLOOR_Y + 0.02, z), -Math.PI / 2);

// ---------- 飾りの部品 ----------
const WOOD = 0x9a6a42, LEAF = 0x6fa85a, LEAF2 = 0x86b96a;
const shelf = (x, y, w, c = WOOD) => grp(at(rbox(w, 0.06, 0.34, 0.02, c), x, y, -4.1), ...[-1, 1].map((s) => at(rbox(0.05, 0.2, 0.2, 0.015, mix(c, 0x2a1408, 0.3)), x + s * (w / 2 - 0.16), y - 0.11, -4.17)), shade(w * 1.15, 0.6, x, y - 0.12));
const jar = (c, lid = 0xc9a070, h = 0.26) => grp(at(cyl(0.09, 0.09, h, 0xe6eee9, 14), 0, h / 2, 0), at(cyl(0.093, 0.093, h * 0.62, c, 14), 0, h * 0.34, 0), at(cyl(0.075, 0.075, 0.05, lid, 14), 0, h + 0.02, 0));
const can = (c, h = 0.28) => grp(at(cyl(0.1, 0.1, h, c, 16), 0, h / 2, 0), at(cyl(0.103, 0.103, h * 0.4, 0xf6ecd8, 16), 0, h * 0.48, 0), at(cyl(0.085, 0.1, 0.05, mix(c, 0, 0.25), 16), 0, h + 0.02, 0));
const bottle = (c, label = 0xf4e8cc) => grp(at(cyl(0.065, 0.065, 0.26, c, 12), 0, 0.13, 0), at(cyl(0.024, 0.055, 0.08, c, 12), 0, 0.3, 0), at(cyl(0.024, 0.024, 0.12, c, 10), 0, 0.38, 0), at(cyl(0.067, 0.067, 0.12, label, 12), 0, 0.13, 0));
const cup = (c) => grp(at(cyl(0.085, 0.06, 0.13, c, 14), 0, 0.065, 0), at(tor(0.04, 0.012, c), 0.095, 0.07, 0));
const bowls = (c, n = 3) => grp(...Array.from({ length: n }, (_, i) => at(cyl(0.13, 0.08, 0.07, i % 2 ? mix(c, 0xffffff, 0.4) : c, 16), 0, 0.035 + i * 0.05, 0)));
const pot = (c = 0xd9825b, s = 1) => { const g = grp(at(cyl(0.11, 0.08, 0.15, c, 14), 0, 0.075, 0), at(cyl(0.12, 0.12, 0.03, mix(c, 0xffe0c0, 0.25), 14), 0, 0.15, 0)); for (let i = 0; i < 7; i++) { const a = i * 2.4, l = sph(0.065, i % 2 ? LEAF : LEAF2); l.scale.set(0.8, 1.25, 0.8); g.add(at(l, Math.cos(a) * 0.075, 0.23 + (i % 3) * 0.05, Math.sin(a) * 0.05)); } g.scale.setScalar(s); return g; };
const bigPlant = (x, z, c = 0xd9825b, s = 1) => { // 床に置く大きな鉢
  const g = grp(at(cyl(0.25, 0.18, 0.4, c, 18), 0, 0.2, 0), at(cyl(0.27, 0.27, 0.06, mix(c, 0xffe0c0, 0.25), 18), 0, 0.4, 0), at(cyl(0.025, 0.035, 0.5, 0x7a5a3a, 8), 0, 0.6, 0));
  for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.1 + (i % 4) * 0.06, l = sph(0.15, i % 3 ? LEAF : LEAF2); l.scale.set(0.75, 1.3, 0.4); l.rotation.set(0.3, -a, Math.cos(a) * -0.7); g.add(at(l, Math.cos(a) * r, 0.7 + (i % 5) * 0.13, Math.sin(a) * r * 0.6)); }
  g.scale.setScalar(s); return grp(at(g, x, FLOOR_Y, z), floorShade(0.9 * s, 0.6 * s, x, z + 0.05));
};
const hangPlant = (x, y, c = 0xf2e6d0) => {
  const g = grp(at(cyl(0.007, 0.007, 5.15 - y, 0x8a6a4a, 6), 0, (5.15 - y) / 2, 0), at(cyl(0.16, 0.1, 0.17, c, 16), 0, -0.02, 0));
  for (let i = 0; i < 9; i++) { const a = i * 0.7 - 2.8, n = 2 + ((i * 5) % 4); g.add(at(sph(0.08, LEAF), Math.cos(i * 2.4) * 0.09, 0.09, Math.sin(i * 2.4) * 0.07)); for (let k = 0; k < n; k++) { const l = sph(0.045, (i + k) % 2 ? LEAF : LEAF2); l.scale.set(0.8, 1.2, 0.5); g.add(at(l, a * 0.062, -0.02 - k * 0.1, 0.12)); } }
  return at(g, x, y, -3.95);
};
const frame = (x, y, w, h, draw, c = 0x7a4b2c) => grp(at(rbox(w + 0.1, h + 0.12, 0.05, 0.02, c), x, y, -4.22), at(plane(w, h, new THREE.MeshBasicMaterial({ map: tex(Math.round(w * 200), Math.round(h * 200 / FLAT), draw) })), x, y, -4.19), shade(w * 1.35, h * 1.4, x + 0.03, y - 0.08));
const books = (x, y, w, seed, s = 1) => { // 棚の本。ところどころ斜めに立てかける
  const r = seeded(seed), g = new THREE.Group(), cols = [0xa8453e, 0x3f6f9a, 0x4f8a5a, 0xd09a3a, 0x7a5a9a, 0xe0d2b0, 0x2f7a7a, 0x8a5a3a]; let p = -w / 2;
  while (p < w / 2 - 0.05) { const t = 0.045 + r() * 0.045, h = (0.26 + r() * 0.12) * s, c = cols[Math.floor(r() * 8)], b = grp(at(slab(t, h, 0.2, c), 0, h / 2, 0), at(slab(t + 0.002, 0.025, 0.202, 0xf0dcae), 0, h * 0.78, 0)); if (r() < 0.09) { b.rotation.z = 0.22; p += 0.07; } g.add(at(b, p + t / 2, 0, 0)); p += t + 0.004; if (r() < 0.05) p += 0.12; }
  return at(g, x, y, -4.08);
};
const row = (items, x, y, gap) => items.map((o, i) => at(o, x + (i - (items.length - 1) / 2) * gap, y + 0.03, -4.05));
const cushion = (x, c) => rot(at(rbox(0.42, 0.42, 0.13, 0.06, c), x, -0.3, -3.95), -0.25);
const bench = (x, w, seat, wood = WOOD) => grp(at(rbox(w, 0.16, 0.5, 0.06, seat), x, -0.58, -3.88), at(rbox(w, 0.1, 0.46, 0.02, wood), x, -0.7, -3.88), ...[-1, 1].map((s) => at(rbox(0.08, 0.34, 0.4, 0.02, mix(wood, 0, 0.25)), x + s * (w / 2 - 0.1), -0.92, -3.88)), floorShade(w * 1.2, 0.9, x, -3.8));
const pennants = (y, cols) => { const g = new THREE.Group(); for (let i = 0; i < 18; i++) { const x = -3.4 + i * 0.4, d = 0.16 * Math.sin((((x + 3.4) % 2.4) / 2.4) * Math.PI), f = mesh(new THREE.CircleGeometry(0.17, 3), toon(cols[i % cols.length])); f.rotation.z = -Math.PI / 2; f.scale.set(1.2, 1, 1); g.add(at(f, x, y - d, -4.16)); } return g; };

// ---------- 窓: 空 → 向かいの店なみ → 夜の明かり → 桟 ----------
const viewArt = (seed, lit) => (c, w, h) => {
  const r = seeded(seed), n = 3, bw = w / n, cols = [0xe6cfae, 0xcfd8cf, 0xe8c9b8, 0xd9d0e0, 0xf0e2c0], aw = [0xd9705a, 0x5a9a86, 0xe0a848, 0x6a8fc0];
  if (!lit) { c.fillStyle = '#ffffffc0'; for (const [x, y, s] of [[w * 0.22, h * 0.16, 1], [w * 0.72, h * 0.1, 0.8]]) for (const [a, b, q] of [[-26, 4, 15], [-6, -4, 21], [18, 3, 16]]) { c.beginPath(); c.ellipse(x + a * s, y + b * s, q * 1.5 * s, q * s, 0, 0, 7); c.fill(); } }
  for (let i = 0; i < n; i++) {
    const x = i * bw, top = h * (0.3 + r() * 0.14), col = cols[Math.floor(r() * 5)], a = aw[(i + Math.floor(r() * 4)) % 4], up = [x + bw * 0.16, x + bw * 0.58];
    if (lit) { c.fillStyle = '#ffd98a'; c.fillRect(x + bw * 0.1, h * 0.72, bw * 0.48, h * 0.17); if (r() < 0.7) c.fillRect(up[i % 2], top + h * 0.09, bw * 0.24, h * 0.12); continue; }
    box(c, x, top, bw, h, col); box(c, x - 2, top - 7, bw + 4, 10, mix(col, 0x5a3a2a, 0.55));
    for (const u of up) { box(c, u - 3, top + h * 0.09 - 3, bw * 0.24 + 6, h * 0.12 + 6, 0xfff8ea); box(c, u, top + h * 0.09, bw * 0.24, h * 0.12, 0x9fb8c4); }
    box(c, x + bw * 0.1, h * 0.72, bw * 0.48, h * 0.17, 0xb4cbd2); box(c, x + bw * 0.66, h * 0.7, bw * 0.24, h * 0.24, 0x8a6246); r();
    for (let k = 0; k < 8; k++) { c.fillStyle = css(k % 2 ? 0xfff4e2 : a); c.beginPath(); c.moveTo(x + bw * (0.07 + k * 0.108), h * 0.59); c.lineTo(x + bw * (0.07 + (k + 1) * 0.108), h * 0.59); c.lineTo(x + bw * (0.04 + (k + 1) * 0.115), h * 0.69); c.lineTo(x + bw * (0.04 + k * 0.115), h * 0.69); c.fill(); }
    box(c, x, h * 0.93, bw, h * 0.07, 0xd2c2a6);
    c.fillStyle = css(LEAF); for (const k of [0, 11, 21]) { c.beginPath(); c.arc(x + bw * 0.62 + k - 8, h * 0.89 - (k === 11 ? 6 : 0), 9, 0, 7); c.fill(); }
  }
};
function makeWindows() {
  const sky = new THREE.MeshBasicMaterial({ color: 0x9fd4ff }), views = [], lits = [];
  const add = (x, y, w, h, { seed = 1, frame: fc = 0xe2c9a6, cross = 1, grid = false } = {}) => {
    const px = [Math.round(w * 220), Math.round(h * 220 / FLAT * 1.25)];
    const view = new THREE.MeshBasicMaterial({ ...noDepth, map: tex(...px, viewArt(seed, false)) }), lit = new THREE.MeshBasicMaterial({ ...noDepth, map: tex(...px, viewArt(seed, true)), opacity: 0 });
    views.push(view); lits.push(lit);
    const g = grp(at(plane(w, h, sky), x, y, -4.215), at(plane(w, h, view), x, y, -4.212), at(plane(w, h, lit), x, y, -4.209));
    g.children.forEach((m, i) => (m.renderOrder = i));
    const fr = [];
    for (const s of [-1, 1]) { fr.push(at(rbox(0.12, h + 0.24, 0.12, 0.03, fc), x + s * (w / 2 + 0.05), y, -4.2), at(rbox(w + 0.2, 0.12, 0.12, 0.03, fc), x, y + s * (h / 2 + 0.05), -4.2)); }
    for (let i = 1; i <= cross; i++) fr.push(at(rbox(0.05, h, 0.05, 0.015, fc), x - w / 2 + (w * i) / (cross + 1), y, -4.18));
    if (grid) fr.push(at(rbox(w, 0.05, 0.05, 0.015, fc), x, y + h * 0.2, -4.18));
    fr.push(at(rbox(w + 0.44, 0.07, 0.3, 0.025, mix(fc, 0xffe0b0, 0.3)), x, y - h / 2 - 0.13, -4.13)); // 窓台
    g.add(bake(...fr), shade(w * 1.35, 0.6, x, y - h / 2 - 0.2)); return g;
  };
  return { sky, views, lits, add };
}
// 窓からさしこむ日だまり: 床へのびる光の帯
function sunbeam(x, w, y) {
  beamT ||= tex(128, 128, (c) => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#ffffff90'); g.addColorStop(1, '#ffffff10'); c.fillStyle = g; for (const a of [0, 1]) { c.beginPath(); c.moveTo(26 + a * 42, 0); c.lineTo(64 + a * 40, 0); c.lineTo(58 + a * 60, 128); c.lineTo(6 + a * 60, 128); c.fill(); } });
  const h = y - FLOOR_Y, m = plane(w * 1.35, Math.hypot(h, 0.6), new THREE.MeshBasicMaterial({ ...noDepth, map: beamT, color: 0xffe2a0, blending: THREE.AdditiveBlending, opacity: 0 }));
  m.position.set(x + w * 0.1, y - h / 2, -3.85); m.rotation.x = -Math.atan2(0.6, h); return m;
}
function lamp(x, y, c, g) { // 天井のはりから下げる明かり。g: 夕方からの光のにじみ
  const shadeM = cyl(0.08, 0.25, 0.2, c, 24, true), bulb = sph(0.065, toon(0xfff2c4, { emissive: 0xffd27a, emissiveIntensity: 0.8 }));
  const glow = at(plane(1.9, 2.3, g), x, y - 0.25, -3.72);
  return grp(bake(at(cyl(0.01, 0.01, 5.25 - y, 0x3a3330, 6), x, (5.25 + y) / 2, -3.8), at(shadeM, x, y, -3.8), at(cyl(0.05, 0.08, 0.05, 0x3a3330, 12), x, y + 0.12, -3.8)), at(bulb, x, y - 0.09, -3.8), glow);
}

// ---------- 店ごとの部屋 ----------
// 返すのは [必要な内装レベル, ...物]。レベル0は最初からある物。W: 窓を作る / F: 花・パンなど、店の商品の形
const gingham = (a) => (c, w, h) => { box(c, 0, 0, w, h, 0xfff6e8); c.globalAlpha = 0.5; const s = w / 8; for (let i = 0; i < 8; i += 2) { box(c, i * s, 0, s, h, a); } for (let y = 0; y < h; y += s * 1.6) box(c, 0, y, w, s * 0.8, a); };
const chalk = (title, lines) => (c, w, h) => { box(c, 0, 0, w, h, 0x34503f); c.fillStyle = '#f4f1e6'; c.textAlign = 'center'; c.font = `bold ${w * 0.15}px sans-serif`; c.fillText(title, w / 2, h * 0.24); c.font = `${w * 0.11}px sans-serif`; lines.forEach((l, i) => c.fillText(l, w / 2, h * (0.46 + i * 0.2))); };
const ROOMS = {
  cafe: {
    wall: [128, 192, stripes(0xf8ead2, 0xf4e2c6), 14 / 0.8], dado: [192, 256, planks(0xe6cba4, { n: 4, vertical: true, vary: 0.04, line: 0.14, joint: false }), 14 / 1.4], rail: 0xc79c6c,
    floor: [512, 256, planks(0xc2925f, { n: 4 }), 14 / 3, 14 / 1.3], beam: 0x9a6a42,
    build: () => [
      [0, bench(0, 2.6, 0x8fa57c), cushion(-0.95, 0xf0c27a), cushion(0.98, 0xe79a80), bigPlant(-2.02, -3.8), bigPlant(2.02, -3.8),
        shelf(0, 4.02, 4.3), ...row([can(0x8a4a3a), can(0x4f7a6a), jar(0x5a3420), jar(0x7a4a2a), cup(0xf6efe2), cup(0xe79a80), pot(0xf2e6d0), bowls(0x7fa0a8), jar(0xd8a860), cup(0x8fb7a0), cup(0xf6efe2), can(0xd09a3a), can(0x6a5a8a)], 0, 4.02, 0.33)],
    ],
  },
  bakery: {
    wall: [288, 288, bricks(0xf4e4c8, 0xe6d0ae, 0.16), 14 / 1.5, 7.2 / 1.8], dado: [192, 192, bricks(0xeeb878, 0xf8e6c8, 0.22), 14 / 1.1, 1.95 / 1.3], rail: 0xa9713f,
    floor: [256, 256, checker(0xc98a62, 0xdba980, 0xb07a55), 14 / 1.3, 14 / 1.3], beam: 0x8a5a36, win: { seed: 5, frame: 0xb57f4c },
    build: (F) => {
      const awn = new THREE.Group(); for (let i = 0; i < 9; i++) { const s = rot(rbox(0.245, 0.5, 0.03, 0.01, i % 2 ? 0xfff2dc : 0xe08a3c), -0.75); awn.add(at(s, -0.98 + i * 0.245, 2.68, -3.98), at(rot(cyl(0.122, 0.122, 0.03, i % 2 ? 0xfff2dc : 0xe08a3c, 16), Math.PI / 2), -0.98 + i * 0.245, 2.49, -3.8)); }
      const baguette = (x, y, z, a) => { const b = sph(0.1, 0xd9994c); b.scale.set(0.75, 4.2, 0.75); const g = grp(b, ...[-0.2, -0.05, 0.1, 0.25].map((k) => rot(at(rbox(0.11, 0.03, 0.03, 0.01, 0xf6dcaa), 0, k, 0.07), 0, 0, 0.5))); g.rotation.z = a; return at(g, x, y, z); };
      const basket = (x) => grp(at(cyl(0.3, 0.23, 0.5, 0xb98a52, 18), x, -0.85, -3.8), ...[0, 1, 2].map((i) => at(rot(tor(0.262 + i * 0.022, 0.018, 0x966a3a), Math.PI / 2), x, -1.0 + i * 0.16, -3.8)), ...[-0.15, -0.03, 0.1, 0.18].map((k, i) => baguette(x + k, -0.35 + (i % 2) * 0.08, -3.85 + (i % 2) * 0.12, -k * 1.2)), floorShade(0.95, 0.7, x, -3.75));
      const sack = (x, z, s) => { const b = sph(0.27, 0xeadbb8); b.scale.set(1, 1.15, 0.75); return at(grp(b, at(cyl(0.12, 0.08, 0.1, 0xdcc99f, 12), 0, 0.32, 0), at(rbox(0.2, 0.16, 0.02, 0.01, 0xd98a3a), 0, 0.02, 0.2)), x, FLOOR_Y + 0.27 * s, z); };
      const peel = (x, a) => rot(at(grp(at(rbox(0.05, 0.75, 0.04, 0.015, 0xb98350), 0, 0.35, 0), at(rbox(0.32, 0.42, 0.035, 0.08, 0xcf9c64), 0, -0.2, 0)), x, 3.3, -4.2), 0, 0, a);
      return [
        [0, awn, basket(1.95), sack(-2.05, -3.9, 1), sack(-1.6, -3.75, 1), sack(-1.85, -3.55, 0.8), floorShade(1.3, 0.8, -1.85, -3.7), peel(-1.95, 0.12), peel(-1.45, -0.1), frame(1.68, 3.18, 0.8, 0.85, chalk('本日のパン', ['しょくパン', 'あんパン', 'クロワッサン'])),
          shelf(0, 4.05, 4.3), ...row([jar(0xf3e6c8), jar(0xc98a4a), jar(0x5a2a34), bowls(0xe6b070), can(0xd98a3a), jar(0xf3e6c8), jar(0xe8c860), can(0x8a5a3a), bowls(0xf0dcc0), jar(0x9a5a34), jar(0xf6f0e0), can(0xc0603a)], 0, 4.05, 0.35)],
        ...sides((x, y, i) => row([0, 1, 2, 3].map((k) => { const b = F.bread(['shoku', 'croi', 'anpan', 'melon'][(k + i) % 4]); b.userData.live = true; return b; }), x, y, 0.33)),
        [5, pennants(3.86, [0xe08a3c, 0xfff2dc, 0xc0603a]), bigPlant(1.4, -3.95, 0xf2e6d0, 0.8)],
      ];
    },
  },
  flower: {
    wall: [256, 256, planks(0xeef0e2, { n: 5, vertical: true, vary: 0.05, line: 0.13, joint: false }), 14 / 1.6], dado: [256, 256, planks(0xa9c4a4, { n: 6, vertical: true, vary: 0.07, line: 0.2, joint: false }), 14 / 1.5], rail: 0xf6f3e6,
    floor: [256, 256, checker(0xcfc6b4, 0xc3b9a6, 0xaba08c), 14 / 1.5, 14 / 1.5], beam: 0xb9966a, win: { seed: 11, frame: 0xf8f4e8, cross: 3, grid: true },
    build: (F) => {
      const bucket = (x, y, z, f, n = 4) => { const g = grp(at(cyl(0.17, 0.12, 0.28, 0xa9b4b8, 16), 0, 0.14, 0), at(rot(tor(0.17, 0.014, 0x8a969c), Math.PI / 2), 0, 0.28, 0)); for (let i = 0; i < n; i++) { const s = F.stem(f, 0.42 + (i % 2) * 0.08); s.rotation.z = (i - (n - 1) / 2) * -0.17; g.add(at(s, (i - (n - 1) / 2) * 0.055, 0.14, (i % 2) * 0.06 - 0.03)); } return at(g, x, y, z); };
      const stand = (x, a, b) => grp(at(rbox(0.95, 0.4, 0.3, 0.02, 0xc9a878), x, -0.9, -4.0), bucket(x - 0.23, -0.7, -4.0, a), bucket(x + 0.23, -0.7, -4.0, b), floorShade(1.4, 1, x, -3.75));
      const dry = (x, c) => { const g = grp(at(cyl(0.008, 0.008, 0.2, 0xb59a6a, 5), 0, 0.3, 0), at(rbox(0.12, 0.06, 0.08, 0.02, 0xc98a6a), 0, 0.14, 0)); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.13; g.add(rot(at(cyl(0.008, 0.008, 0.4, 0x9aa070, 5), a * 0.6, -0.03, 0), 0, 0, a), at(sph(0.055, i % 2 ? c : mix(c, 0xffffff, 0.35)), a * 1.3, -0.25 - (i % 2) * 0.07, 0.03)); } return at(g, x, 3.62, -4.15); };
      const ivy = new THREE.Group(); for (let i = 0; i < 46; i++) { const u = i / 45, s = u < 0.5 ? -1 : 1, v = Math.abs(u - 0.5) * 2, x = s * (v < 0.55 ? v * 2 : 1.1 + Math.sin(i * 1.7) * 0.05), y = v < 0.55 ? 2.72 : 2.72 - (v - 0.55) * 2.6, l = sph(0.075, i % 3 ? LEAF : LEAF2); l.scale.set(1, 0.8, 0.45); l.rotation.z = i; ivy.add(at(l, x, y + Math.sin(i * 2.3) * 0.05, -4.08)); if (i % 7 === 3) ivy.add(at(sph(0.05, 0xf6b8c8), x + 0.05, y, -4.02)); }
      return [
        [0, ivy, stand(-1.85, 'tulip', 'gerb'), stand(1.85, 'lily', 'rose'), at(rbox(4.6, 0.05, 0.06, 0.02, 0xa9835a), 0, 3.98, -4.18), ...[-2.1, -1.5, 1.5, 2.1].map((x, i) => dry(x, [0xd98aa0, 0xd8b060, 0xb79ad0, 0xe0a080][i])),
          shelf(0, 4.25, 4.3, 0xd9bd92), ...row([pot(0xd9825b), pot(0xf2e6d0), can(0x9fb4b8, 0.24), pot(0x8fb7c9), jar(0xb8d8c8), pot(0xe8b0b8), pot(0xd9825b), can(0xc8d0b8, 0.24), pot(0xf2e6d0), pot(0x8fb7c9)], 0, 4.25, 0.42)],
        ...sides((x, y, i) => row([0, 1, 2, 3].map((k) => grp(at(cyl(0.1, 0.075, 0.16, [0xd9825b, 0xf2e6d0, 0x8fb7c9][(k + i) % 3], 14), 0, 0.08, 0), at(F.stem(['tulip', 'gerb', 'lily', 'delph', 'rose'][(k + i * 2) % 5], 0.26), 0, 0.12, 0))), x, y, 0.33), 0xd9bd92),
        [5, hangPlant(-2.15, 3.3), hangPlant(2.15, 3.3, 0xe8b0b8)],
      ];
    },
  },
  grill: {
    wall: [160, 224, stripes(0xead0a4, 0xe4c694, sprig(0xd0a566, 1)), 14 / 1, 7.2 / 1.6], dado: [224, 384, panels(0x8f5536), 14 / 1.12], rail: 0x6a3a22,
    floor: [256, 256, checker(0xa35a46, 0xe2c7a2, 0x8a5040), 14 / 1.2, 14 / 1.2], beam: 0x6a3f26, win: { seed: 3, frame: 0x7a4a2c },
    build: () => {
      const plate = (x, y, c, s = 0.26) => grp(at(rot(cyl(s, s * 0.8, 0.04, 0xfffaf0, 24), Math.PI / 2), x, y, -4.2), at(rot(tor(s * 0.82, 0.018, c)), x, y, -4.17), at(rot(cyl(s * 0.3, s * 0.3, 0.02, c, 16), Math.PI / 2), x, y, -4.18), shade(s * 2.8, s * 2.8, x + 0.03, y - 0.06));
      const pan = (x, s, c = 0xc87848) => at(grp(at(rot(cyl(0.2 * s, 0.17 * s, 0.07, c, 20), Math.PI / 2), 0, -0.42, 0), at(rot(cyl(0.165 * s, 0.165 * s, 0.02, mix(c, 0x2a1408, 0.35), 20), Math.PI / 2), 0, -0.42, 0.035), at(rbox(0.045, 0.3, 0.03, 0.012, 0x5a3a28), 0, -0.13, 0)), x, 3.93, -4.12);
      const half = (s) => at(plane(0.46, 1.16, texMat(tex(96, 160, gingham(0xc8483a)), { side: THREE.DoubleSide })), s * 0.62, 1.95, -4.13);
      return [
        [0, half(-1), half(1), at(rot(cyl(0.018, 0.018, 2.1, 0xc9a24a, 8), 0, 0, Math.PI / 2), 0, 2.57, -4.12),
          bench(-1.7, 1.3, 0xb5443a, 0x6a3a22), bench(1.7, 1.3, 0xb5443a, 0x6a3a22), at(rbox(1.3, 0.62, 0.14, 0.06, 0xb5443a), -1.7, -0.24, -4.15), at(rbox(1.3, 0.62, 0.14, 0.06, 0xb5443a), 1.7, -0.24, -4.15), ...[-2.0, -1.4, 1.4, 2.0].map((x) => at(sph(0.028, 0xe0a848), x, -0.2, -4.07)),
          at(rot(cyl(0.022, 0.022, 4.5, 0xc9a24a, 8), 0, 0, Math.PI / 2), 0, 3.95, -4.12), pan(-2.05, 1.1), pan(-1.55, 0.9), pan(-1.12, 0.75), pan(1.12, 0.75), pan(1.55, 0.9), pan(2.05, 1.1),
          shelf(0, 4.2, 4.3, 0x7a4a2c), ...row([bottle(0x4a6a3a), bottle(0x6a2430), bottle(0x4a6a3a), bowls(0xf6efe2), jar(0xc0483a), jar(0xe0b050), bottle(0x3a4a5a), bowls(0xe8b890), bottle(0x6a2430), bottle(0x4a6a3a), bottle(0xb98a3a)], 0, 4.2, 0.38)],
        ...[[0, -1.7, 1.55], [1, 1.7, 1.55], [2, -1.7, 2.35], [3, 1.7, 2.35]].map(([l, x, y]) => (l === 1 || l === 2
          ? [l, shelf(x, y - 0.12, 1.32, 0x7a4a2c), ...row([bottle(0x6a2430), bottle(0x4a6a3a), bottle(0xb98a3a), bottle(0x6a2430), bottle(0x3a4a5a)], x, y - 0.12, 0.25)]
          : [l, plate(x - 0.34, y, 0xc0483a), plate(x + 0.34, y, 0x4f7a8a), plate(x, y + 0.24, 0xd8a040, 0.17)])),
        [5, bigPlant(-0.72, -3.85, 0x8a4a34, 0.85), bigPlant(0.72, -3.85, 0x8a4a34, 0.85), pennants(3.52, [0xc0483a, 0xfff2dc, 0x4f7a5a])],
      ];
    },
  },
  book: {
    wall: [160, 224, stripes(0x8fa88a, 0x89a284, sprig(0xa9bd98, 1)), 14 / 1, 7.2 / 1.6], dado: [224, 384, panels(0x9a6a42), 14 / 1.12], rail: 0x7a5030,
    floor: [512, 256, planks(0xa87648, { n: 4, vary: 0.16 }), 14 / 2.6, 14 / 1.1], beam: 0x7a5030, win: { seed: 8, frame: 0x8a5a38, w: 1.5, grid: true },
    build: () => {
      // 作り付けの本棚: 枠と空の段は最初からあり、内装のレベルで本が増える
      const X = 1.7, bw = 1.42, ys = [0.98, 1.48, 1.98, 2.48, 2.98], C = 0x8a5a38, D = 0x5f3c26;
      const cases = [-X, X].flatMap((x) => [at(rbox(bw, 2.72, 0.04, 0.01, D), x, 2.25, -4.27), ...[-1, 1].map((s) => at(rbox(0.07, 2.72, 0.36, 0.015, C), x + s * bw / 2, 2.25, -4.1)), ...ys.map((y) => at(rbox(bw, 0.05, 0.34, 0.012, C), x, y, -4.1)), at(rbox(bw + 0.2, 0.1, 0.44, 0.03, mix(C, 0xffd090, 0.15)), x, 3.62, -4.08), shade(bw * 1.3, 0.7, x, 0.75)]);
      const fill = (x, i, seed) => books(x, ys[i] + 0.025, bw - 0.12, seed);
      const ladder = grp(...[-1, 1].map((s) => at(rbox(0.05, 3.2, 0.05, 0.015, 0xc99a5c), s * 0.17, 1.6, 0)), ...Array.from({ length: 9 }, (_, i) => at(rbox(0.34, 0.04, 0.05, 0.012, 0xc99a5c), 0, 0.3 + i * 0.34, 0))); ladder.rotation.x = -0.16; at(ladder, 1.12, FLOOR_Y, -3.35);
      const chair = (x) => grp(at(rbox(0.8, 0.22, 0.5, 0.09, 0xb8694a), x, -0.68, -3.8), at(rbox(0.8, 0.72, 0.2, 0.09, 0xb8694a), x, -0.38, -4.05), ...[-1, 1].map((s) => at(rbox(0.17, 0.42, 0.52, 0.07, 0xa55a3e), x + s * 0.4, -0.62, -3.8)), at(rbox(0.36, 0.3, 0.1, 0.05, 0xf0d8a0), x + 0.05, -0.38, -3.9), floorShade(1.3, 0.9, x, -3.7));
      const pile = (x, z, n) => grp(...Array.from({ length: n }, (_, i) => rot(at(rbox(0.3, 0.075, 0.22, 0.01, [0xa8453e, 0x3f6f9a, 0xd09a3a, 0x4f8a5a, 0xe0d2b0][i % 5]), x + ((i * 7) % 3) * 0.02, FLOOR_Y + 0.04 + i * 0.078, z), 0, i * 0.5, 0)));
      const globe = grp(at(cyl(0.09, 0.11, 0.03, 0x7a5030, 16), 0, 0.015, 0), at(cyl(0.012, 0.012, 0.1, 0xc9a24a, 6), 0, 0.07, 0), at(sph(0.14, 0x7fb0c8), 0, 0.25, 0), at(sph(0.07, 0x8fb070), 0.05, 0.29, 0.085), at(sph(0.05, 0x8fb070), -0.07, 0.2, 0.1), rot(at(tor(0.155, 0.01, 0xc9a24a), 0, 0.25, 0), 0, 0, 0));
      return [
        [0, ...cases, fill(-X, 0, 3), fill(-X, 1, 9), fill(X, 0, 5), at(pot(0xd9825b), X - 0.4, ys[2] + 0.03, -4.05), at(pot(0xf2e6d0), -X + 0.35, ys[3] + 0.03, -4.05), chair(-1.55), pile(-0.85, -3.75, 4), pile(1.75, -3.8, 6), pile(2.1, -3.65, 3), floorShade(0.9, 0.7, 1.9, -3.7), at(globe, 0, 3.67, -4.05),
          ...[-X, X].map((x, i) => at(books(0, 0, 0.8, 40 + i, 0.8), x + 0.05, 3.67, -4.08))],
        [1, fill(X, 1, 12), fill(X, 2, 14)], [2, fill(-X, 2, 21), fill(-X, 3, 23)], [3, fill(X, 3, 31), fill(X, 4, 33), fill(-X, 4, 35)],
        [4, ladder], [5, bigPlant(0.55, -3.9, 0x5f7f8a, 0.85), frame(0, 4.28, 1.5, 0.62, (c, w, h) => { box(c, 0, 0, w, h, 0xf4e8cc); c.fillStyle = '#6a4326'; c.font = `bold ${h * 0.3}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('一冊、ひと休み。', w / 2, h / 2); })],
      ];
    },
  },
};
// 窓の両わきの棚: 内装のレベル0〜3で1段ずつ増える
function sides(items, wood) { return [[0, -1.68, 1.42], [1, 1.68, 1.42], [2, -1.68, 2.15], [3, 1.68, 2.15]].map(([l, x, y], i) => [l, shelf(x, y, 1.38, wood), ...items(x, y, i)]); }

const TIDE = [ // 時間帯: [1日の進み, 空, 窓の外の色, 部屋の色, 日だまり, 明かり]
  [0, 0xffd9a8, 0xffe6cc, 0xfff6ea, 0.3, 0.1], [0.15, 0x9fd4ff, 0xffffff, 0xffffff, 0.34, 0], [0.62, 0x9fd4ff, 0xffffff, 0xffffff, 0.32, 0], [0.78, 0xff9e6b, 0xffc8a0, 0xffeeda, 0.32, 0.35], [0.92, 0x4a4a8a, 0x6a6aa0, 0xf0dcd0, 0, 0.8], [1, 0x34346e, 0x55558c, 0xecd6cc, 0, 0.9],
];

// 看板。text は絵文字つきの店の名前
export function signBoard(text, y) {
  const t = tex(512, 118, (c, w, h) => { planks(0x4a2c1a, { n: 3, vary: 0.06, joint: false })(c, w, h, seeded(4)); c.strokeStyle = '#c99a5c'; c.lineWidth = 4; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = '#ffe2a8'; c.font = 'bold 54px "Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 3, w - 40); });
  const g = grp(at(rbox(1.86, 0.74, 0.08, 0.04, 0x8a5a3b), 0, y, -4.12), at(plane(1.76, 0.66, new THREE.MeshBasicMaterial({ map: t })), 0, y, -4.07), shade(2.3, 1, 0, y - 0.1)); g.traverse((m) => (m.castShadow = false)); return g;
}
// scene に部屋を作る。F: 店の商品の形を作る関数 / sign: 看板の文字
export function buildRoom(scene, id, F = {}, sign = null) {
  const R = ROOMS[id], W = makeWindows(), decos = [], glow = new THREE.MeshBasicMaterial({ ...noDepth, map: softTex(), color: 0xffc070, blending: THREE.AdditiveBlending, opacity: 0 });
  const [ww, wh, wd, wr, wry = 1] = R.wall, wallM = texMat(tex(ww, wh, wd, wr, wry)), dadoM = texMat(tex(R.dado[0], R.dado[1], R.dado[2], R.dado[3], R.dado[4] || 1)), floorM = texMat(tex(...R.floor));
  const floor = rot(at(mesh(new THREE.PlaneGeometry(14, 14), floorM), 0, FLOOR_Y, 0), -Math.PI / 2);
  scene.add(floor, at(plane(14, 7.2, wallM), 0, FLOOR_Y + 3.6, WALL_Z), at(plane(14, DADO - FLOOR_Y, dadoM), 0, (DADO + FLOOR_Y) / 2, WALL_Z + 0.02));
  scene.add(bake(at(rbox(14, 0.09, 0.12, 0.03, R.rail), 0, DADO, WALL_Z + 0.05), at(rbox(14, 0.17, 0.08, 0.02, R.rail), 0, FLOOR_Y + 0.08, WALL_Z + 0.05), at(rbox(14, 0.3, 0.34, 0.04, R.beam), 0, 5.05, WALL_Z + 0.17)), at(plane(14, 0.5, new THREE.MeshBasicMaterial({ ...noDepth, color: 0x3a2010, opacity: 0.12 })), 0, 4.68, WALL_Z + 0.02));
  const beams = [];
  if (id === 'cafe') for (const x of [-1.5, 1.5]) { scene.add(W.add(x, 1.9, 2.05, 1.25, { seed: x < 0 ? 2 : 6 })); beams.push(sunbeam(x, 2.05, 1.2)); }
  else { const w = R.win.w || 1.66; scene.add(W.add(0, 1.95, w, 1.2, R.win)); beams.push(sunbeam(0, w, 1.3)); }
  scene.add(...beams);
  for (const [lv, ...o] of R.build(F)) { const g = bake(...o); g.visible = lv === 0; g.traverse((m) => (m.castShadow = false)); scene.add(g); decos.push([lv, g]); }
  if (id !== 'cafe') {
    const l = grp(lamp(-1.05, 3.2, parseInt(F.color.slice(1), 16), glow), lamp(1.05, 3.2, parseInt(F.color.slice(1), 16), glow)); l.visible = false; l.traverse((m) => (m.castShadow = false)); scene.add(l); decos.push([4, l]);
  }
  if (sign) scene.add(signBoard(sign, 3.2));
  // 台の天板の木目
  const topM = texMat(tex(512, 512, planks(0xb27c50, { n: 6, vary: 0.05, line: 0.16 }))), a = new THREE.Color(), b = new THREE.Color();
  const lerp = (m, k, i) => m.color.copy(a.set(TIDE[i][k]).lerp(b.set(TIDE[i + 1][k]), f));
  let f = 0;
  return {
    top: (w, d, z) => { const m = rot(at(plane(w, d, topM), 0, 0.003, z), -Math.PI / 2); m.receiveShadow = true; scene.add(m); },
    level(n) { for (const [lv, g] of decos) g.visible = n >= lv; },
    // p: 1日の進み（0〜1）/ eve: 最後の1日の夕日
    tick(p, eve = false) {
      p = eve ? 0.74 : Math.min(0.999, Math.max(0, p)); let i = 0; while (TIDE[i + 1][0] <= p) i++; f = (p - TIDE[i][0]) / (TIDE[i + 1][0] - TIDE[i][0]);
      lerp(W.sky, 1, i); for (const v of W.views) lerp(v, 2, i); for (const m of [wallM, dadoM, floorM, bakeMat]) lerp(m, 3, i);
      const v = (k) => TIDE[i][k] + (TIDE[i + 1][k] - TIDE[i][k]) * f; for (const m of beams) m.material.opacity = v(4); glow.opacity = v(5) * 0.55; for (const m of W.lits) m.opacity = v(5);
    },
  };
}
