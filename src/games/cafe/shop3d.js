// パン屋・花屋・洋食屋・本屋の 3D 表示。店の決まり（shops/*.js）の view(S) が返す「何を、どこに」を並べるだけで、店ごとの表示コードはない
// 物の形は mkItem(k)。まずコードの形で出し、Meshy のモデル（models/*.glb）が読めたら差しかえる
import { THREE, mkRenderer, softShadow, toon, loadModel, mesh, geo, rbox, cyl, sph, tor, grp, pad, steamFx, mkCup, mkTrash, mkMark, overTrash, besideTrash, mkGuest, setMood } from './scene3d.js';
import { buildRoom } from './rooms.js';
import * as C from './shops/core.js';
import { FLOWERS, TONE, shopTone } from './shops/flowers.js';
import { PAPERS, bowOf } from './shops/custom.js';
import { MIX } from './shops/flower.js';
import { BOOKS, GENRE, MOOD } from './shops/book.js';

const PZ = C.PZ, CZ = -3.15, TILT = 0.92;
const DS = { side: THREE.DoubleSide };
// モデルに差しかえる: old を外して、w（幅）か h（高さ）に合わせて底をそろえる
function skin(g, file, o = {}, old = [...g.children]) {
  loadModel(file).then((src) => {
    const m = src.clone(true); m.rotation.set(o.rotX || 0, o.rotY || 0, 0); m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
    m.scale.setScalar(o.w ? o.w / s.x : o.h / s.y); m.updateMatrixWorld(true); b.setFromObject(m);
    const c = b.getCenter(new THREE.Vector3());
    m.position.set((o.x || 0) - c.x, (o.y || 0) - b.min.y, (o.z || 0) - c.z);
    if (o.tint) m.traverse((x) => { if (x.isMesh) { x.material = x.material.clone(); x.material.color.set(o.tint); } });
    for (const x of old) x.removeFromParent();
    g.add(m); g.userData.onSkin?.(m);
  }, () => {});
  return g;
}
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

// ---------- パン ----------
const BREAD_C = { shoku: 0xe0a050, anpan: 0xb8652a, croi: 0xd98f3c, melon: 0xd8dc7a, burnt: 0x2e211c };
const BREAD_W = { shoku: 0.34, anpan: 0.27, croi: 0.34, melon: 0.28 };
function bread(k, tint) {
  const s = sph(0.13, BREAD_C[k] || 0xe0a050); s.scale.set(k === 'croi' || k === 'shoku' ? 1.3 : 1, 0.75, 0.9); s.position.y = 0.09;
  const kind = k === 'burnt' ? 'anpan' : k;
  return skin(grp(s), 'bread_' + kind, { w: BREAD_W[kind], rotX: kind === 'croi' || kind === 'anpan' ? -Math.PI / 2 : 0, // この2つは立った形で作られているので寝かせる
    tint: tint || (k === 'burnt' ? 0x3a2a22 : null) });
}
function doughBall(k) {
  const d = sph(0.17, 0xf7e6c4); d.scale.set(1, 0.7, 1); d.position.y = 0.1; const g = grp(d);
  if (k === 'anpan') g.add(at(sph(0.06, 0x4a2430), 0, 0.21, 0));
  if (k === 'croi') { const b = rbox(0.12, 0.05, 0.09, 0.015, 0xffe45c); g.add(at(b, 0, 0.23, 0)); }
  if (k === 'melon') { const c = sph(0.175, 0xe3e48a, 0, Math.PI * 2, 0, Math.PI / 2.4); c.scale.set(1.02, 0.75, 1.02); g.add(at(c, 0, 0.1, 0)); }
  return g;
}
// ---------- 花 ----------
// tone: 花の色（赤・桃…）。書かなければ店頭の色
const dark = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const light = (c, k) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
export function stem(f, h = 0.5, tone) {
  const g = new THREE.Group(), green = f === 'euca' ? 0x7f9a86 : 0x5f9a4a, c = tone ? TONE[tone] : shopTone(f);
  const st = cyl(0.012, 0.012, h, green, 6); st.position.y = h / 2; g.add(st);
  const lf = sph(0.05, green); lf.scale.set(1.3, 0.25, 0.6); lf.position.set(0.05, h * 0.45, 0); lf.rotation.z = 0.5; lf.userData.leaf = 1; g.add(lf);
  const H = new THREE.Group(); H.position.y = h; g.add(H);
  const petals = (n, r, w, l, col, y = 0, tilt = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, p = sph(w, col); p.scale.set(l / w, 0.35, 0.8); p.position.set(Math.cos(a) * r, y, Math.sin(a) * r); p.rotation.set(0, -a, tilt); H.add(p); } };
  if (f === 'rose') { H.add(sph(0.075, c)); petals(5, 0.05, 0.05, 0.06, dark(c, 0.86), -0.01, 0.5); H.add(at(sph(0.035, dark(c, 0.76)), 0, 0.055, 0)); }
  else if (f === 'tulip') { const b = sph(0.07, c); b.scale.set(1, 1.25, 1); H.add(b); for (const a of [0, 2.1, 4.2]) { const t = mesh(geo(THREE.ConeGeometry, 0.035, 0.09, 6), toon(dark(c, 0.92))); t.position.set(Math.cos(a) * 0.035, 0.08, Math.sin(a) * 0.035); H.add(t); } }
  else if (f === 'gerb') { petals(10, 0.075, 0.03, 0.055, c); H.add(at(sph(0.035, 0x8a4a1c), 0, 0.02, 0)); }
  else if (f === 'kasumi') { for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.03 + (i % 4) * 0.028; H.add(at(sph(0.025, 0xffffff), Math.cos(a) * r, 0.02 + ((i * 7) % 5) * 0.016, Math.sin(a) * r)); } }
  else if (f === 'carn') { H.add(at(sph(0.06, c), 0, 0, 0)); petals(7, 0.055, 0.035, 0.04, light(c, 0.15), 0.02, 0.6); petals(5, 0.03, 0.03, 0.035, light(c, 0.35), 0.05, 0.8); }
  else if (f === 'lily') { petals(6, 0.075, 0.032, 0.085, c, 0.02, 0.35); for (const x of [-0.015, 0.015]) H.add(at(sph(0.012, 0xe07a2a), x, 0.06, 0)); }
  else if (f === 'delph') { for (let i = 0; i < 9; i++) { const a = i * 2.2; H.add(at(sph(0.036, i % 2 ? c : 0x7fa8ff), Math.cos(a) * 0.035, 0.09 - i * 0.028, Math.sin(a) * 0.035)); } }
  else if (f === 'lisi') { // トルコキキョウ: ふんわり重なる花びらと、つぼみ
    petals(6, 0.05, 0.05, 0.055, c, 0, 0.55); petals(4, 0.026, 0.036, 0.04, light(c, 0.3), 0.035, 0.8); H.add(at(sph(0.018, 0xd8dc6a), 0, 0.055, 0));
    const b = sph(0.026, light(c, 0.2)); b.scale.y = 1.7; H.add(at(b, 0.1, -0.05, 0.02));
  } else if (f === 'sweet') { // スイートピー: ちょうの形の花が、茎にそって並ぶ
    for (let i = 0; i < 4; i++) { const a = i * 2.3, x = Math.cos(a) * 0.045, z = Math.sin(a) * 0.045, y = 0.08 - i * 0.06; for (const d of [-1, 1]) { const p = sph(0.045, i % 2 ? c : light(c, 0.3)); p.scale.set(1, 0.95, 0.35); p.rotation.set(0, -a + d * 0.5, d * 0.4); H.add(at(p, x + d * 0.03, y, z)); } }
  } else if (f === 'stat') { // スターチス: 枝先に小さな紫の花
    for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 0.03 + (i % 4) * 0.026; H.add(at(rbox(0.036, 0.045, 0.036, 0.01, i % 3 ? c : light(c, 0.45)), Math.cos(a) * q, 0.01 + ((i * 5) % 4) * 0.02, Math.sin(a) * q)); }
  } else if (f === 'euca') { // ユーカリ: 丸い葉が、茎の左右に
    for (let i = 0; i < 9; i++) { const l = sph(0.055, i % 2 ? c : light(c, 0.18)); l.scale.set(1, 0.18, 0.85); l.rotation.set(0.3, i * 1.2, i % 2 ? 0.55 : -0.55); const a = i * 2.2; H.add(at(l, Math.cos(a) * 0.055, 0.1 - i * 0.045, Math.sin(a) * 0.055)); }
  } else { petals(12, 0.085, 0.028, 0.055, c); const m = sph(0.055, 0x6b3b1e); m.scale.y = 0.5; H.add(at(m, 0, 0.015, 0)); }
  if (f === 'euca') for (const m of H.children) m.userData.leaf = 2;
  if (f === 'delph' || f === 'sweet' || f === 'lisi') H.traverse((m) => { if (m.isMesh && m.position.y < 0) m.userData.leaf = 1; }); // 茎の下のほうに付く花とつぼみ
  H.scale.setScalar(1.25); H.rotation.x = 0.35;
  return g;
}
// 束: 茎の根元を寄せ、花の頭どうしが触れるくらいに開く。r 根元の広がり、tilt 開き。5本以上は1本をまん中に
function flowers(list, h, r, tilt) {
  const g = new THREE.Group(), mid = list.length > 4 ? 1 : 0, n = list.length - mid;
  list.forEach((f, i) => {
    const s = stem(f, h); g.add(s);
    if (i < mid || list.length === 1) return;
    const a = ((i - mid) / n) * Math.PI * 2 - Math.PI / 2 + (mid ? Math.PI / 4 : 0), x = Math.cos(a), z = Math.sin(a);
    s.position.set(x * r, 0, z * r); s.rotation.set(z * tilt, 0, -x * tilt);
  });
  return g;
}
// 包み紙の筒: 下の半径 0.055 から口の r まで、高さ h。口のふちは波打ち、前が低く後ろが高い
export const CONE = { r0: 0.055, h: 0.42, shop: 0.25, custom: 0.29, rim: (a) => Math.sin(a * 8) * 0.022 - Math.sin(a) * 0.05 };
// 包むと紙を突きぬける葉や花びらを選ぶ（花屋が下葉を落とすのと同じ）。s: 包んだときの場所に置いた1本 / root: 花束 / r: 口の半径 / k: 紙の倍率
export function tuck(s, root, r, k = 1) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), hit = [];
  s.traverse((m) => {
    if (!m.isMesh || !m.userData.leaf) return;
    M.multiplyMatrices(inv, m.matrixWorld); const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M).divideScalar(k);
      const d = Math.hypot(v.x, v.z), R = CONE.r0 + (r - CONE.r0) * (v.y / CONE.h), top = CONE.h + CONE.rim(Math.atan2(v.z, v.x)) + 0.03;
      if (v.y < top ? d > R - 0.004 : d > R + (m.userData.leaf === 2 ? 0.01 : 0.09)) { hit.push(m); break; } // 口より下は紙の内側だけ。上も、横へ大きくは広げない
    }
  });
  return hit;
}
// 包んだ花束: 桃色の紙を大きく巻き、内側の白い紙をのぞかせ、前に大きなリボン
function wrapping(tone = '桃', R = CONE.shop, col = bowOf(tone)) {
  const pc = PAPERS[tone];
  const paper = (r, h, col, y) => { // ふちを波打たせた紙
    const G = new THREE.CylinderGeometry(r, CONE.r0, h, 40, 1, true), P = G.attributes.position;
    for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { const a = Math.atan2(P.getZ(i), P.getX(i)); P.setY(i, P.getY(i) + CONE.rim(a)); } // 前は低く、後ろは高く
    G.computeVertexNormals(); const m = mesh(G, toon(col, { ...DS, emissive: col, emissiveIntensity: 0.22 })); m.castShadow = true; m.receiveShadow = false; m.position.y = y + h / 2; return m;
  };
  const bow = new THREE.Group();
  for (const x of [-1, 1]) {
    const l = sph(0.075, col); l.scale.set(1.25, 0.8, 0.45); l.rotation.z = x * 0.35; bow.add(at(l, x * 0.085, 0.015, 0));
    const t = rbox(0.045, 0.17, 0.014, 0.006, col); t.rotation.z = x * 0.35; bow.add(at(t, x * 0.045, -0.09, 0));
  }
  bow.add(at(sph(0.036, dark(col, 0.86)), 0, 0, 0.025)); bow.position.set(0, 0.17, 0.15);
  const band = tor(0.115, 0.02, col); band.rotation.x = Math.PI / 2; band.position.y = 0.16;
  return grp(paper(R, CONE.h, 0xfff6e6, 0.02), paper(R + 0.015, 0.4, pc, 0), band, bow);
}
function bouquet(list) {
  const f = flowers(list, 0.4, 0.02, 0.27); f.position.y = 0.1;
  const g = grp(wrapping(), f); for (const s of f.children) for (const m of tuck(s, g, CONE.shop)) m.visible = false;
  g.rotation.x = -0.35;
  return g;
}
// ---------- 料理 ----------
// ハンバーグの [上の面, 下の面] の色。r・m: 返す前 / f・g: 返したあと / d: 焼けた / b: こげた
const PATTY = { r: [0xd97a6a, 0x8a4e2c], m: [0xa8604a, 0x7a4326], f: [0x8a4e2c, 0xd97a6a], g: [0x8a4e2c, 0xa8604a], d: [0x7a4326, 0x8a4e2c], b: [0x231815, 0x231815] };
const PATTY_Y = 0.06;
// 返す動き: フライ返しを差しこみ（〜up）、宙で裏返し（〜down）、着地ではずんで油がはねる（〜end）。秒
const FLIP = { up: 0.16, down: 0.52, end: 0.9 };
function mkFlip() {
  const turner = new THREE.Group(), steel = 0xc9d1d8, drops = new THREE.Group();
  turner.add(at(rbox(0.26, 0.014, 0.22, 0.006, steel), 0, 0, 0)); // 先が原点。柄は左手前へ
  const arm = grp(at(rbox(0.2, 0.016, 0.035, 0.006, steel), -0.1, 0, 0), at(rbox(0.26, 0.035, 0.05, 0.015, 0x8a5a3b), -0.32, 0, 0)); arm.position.x = -0.12; arm.rotation.z = -0.5; turner.add(arm);
  for (let i = 0; i < 7; i++) drops.add(sph(0.014, 0xffd98a));
  const g = grp(turner, drops); g.traverse((m) => (m.castShadow = false)); return Object.assign(g, { userData: { turner, drops } });
}
// q: 返しはじめてからの秒数。inn: 返したあとのハンバーグ（裏返しの向きから始めて、もとの向きで着地する）
function poseFlip(g, inn, q) {
  const { turner, drops } = g.userData, { up, down, end } = FLIP, k = inn.scale.x, [x0, y0, z0] = inn.position.toArray();
  const a = Math.min(1, Math.max(0, (q - up) / (down - up))), b = Math.max(0, (q - down) / (end - down)), c = Math.min(1, q / up);
  const lift = Math.sin(a * Math.PI) * 0.5 + (a > 0 ? 0 : c * 0.03) + Math.sin(Math.min(1, b * 2) * Math.PI) * 0.035, th = -Math.PI * (1 - a * a * (3 - 2 * a));
  const sq = b > 0 ? Math.sin(Math.min(1, b * 1.6) * Math.PI) * 0.16 : 0;
  inn.rotation.z = -th; inn.scale.set(k * (1 + sq), k * (1 - sq), k * (1 + sq));
  const h = PATTY_Y * inn.scale.y; inn.position.set(x0 + Math.sin(-th) * h, y0 + PATTY_Y * k + lift - Math.cos(th) * h, z0); // まん中を軸に回す
  const out = Math.min(1, Math.max(0, (q - up - 0.12) / 0.22)); turner.visible = out < 1;
  turner.position.set(x0 - 0.5 * (1 - c) - 0.45 * out, y0 + 0.03 + Math.min(0.2, lift * 0.6) + 0.1 * (1 - c), z0 + 0.02); turner.rotation.set(0, 0.35, Math.min(1, a * 3) * 0.7);
  drops.visible = b > 0 && b < 0.8;
  drops.children.forEach((d, i) => { const w = i * 0.9 + 0.3, r = 0.14 + b * (0.16 + (i % 3) * 0.05); d.position.set(x0 + Math.cos(w) * r, y0 + 0.06 + Math.sin(Math.min(1, b / 0.8) * Math.PI) * (0.1 + (i % 2) * 0.07), z0 + Math.sin(w) * r); });
}
// ごはん粒の山
function grains(c, r) {
  const g = grp(sph(r, c, 0, Math.PI * 2, 0, Math.PI / 2));
  for (let i = 0; i < 16; i++) { const a = i * 2.4, q = (i / 16) * Math.PI * 0.46, d = sph(0.022, i % 3 ? c : light(c, 0.3)); d.scale.set(1.5, 0.9, 0.9); d.rotation.y = i; g.add(at(d, Math.cos(a) * Math.sin(q) * r, Math.cos(q) * r, Math.sin(a) * Math.sin(q) * r)); }
  return g;
}
// 切った野菜（にんじん・ピーマン・玉ねぎ）
function chopped(b, r, m = 13) {
  const g = new THREE.Group(), C3 = b ? [0x2e211c] : [0xf08a3c, 0x5f9a3a, 0xf6eed2];
  for (let i = 0; i < m; i++) { const a = i * 2.4, q = Math.sqrt(i / m) * r, p = i % 3 ? rbox(0.075, 0.03, 0.035, 0.01, C3[i % C3.length]) : cyl(0.035, 0.035, 0.025, C3[0], 12); p.rotation.y = i * 1.3; g.add(at(p, Math.cos(a) * q, 0.02 + (i % 3) * 0.018, Math.sin(a) * q)); }
  return g;
}
function food(k, st, n = 2) {
  const g = new THREE.Group(), b = st === 'b';
  if (k === 'hamb') { // 上の面と下の面で、焼き色がちがう
    const [up, dn] = PATTY[st] || PATTY.d;
    for (const [c, a] of [[up, 0], [dn, Math.PI / 2]]) { const p = sph(0.17, c, 0, Math.PI * 2, a, Math.PI / 2); p.scale.set(1.15, 0.38, 0.9); g.add(at(p, 0, PATTY_Y, 0)); }
    if (st === 'd' || st === 'f' || st === 'g') for (const x of [-0.06, 0, 0.06]) { const l = rbox(0.02, 0.01, 0.2, 0.004, 0x4a2614); g.add(at(l, x, 0.125, 0)); }
  }
  if (k === 'omu') { // n 0: 焼いている卵 / 2: 焼けた卵
    const c = b ? 0x3a2a18 : st === 'r' ? 0xffe9a0 : st === 'm' ? 0xffdc62 : 0xffc93a;
    if (n < 2) { const e = cyl(0.225, 0.215, 0.025, c); g.add(at(e, 0, 0.02, 0)); if (st === 'r') g.add(at(sph(0.05, 0xffa52e), 0.05, 0.03, 0.03), at(sph(0.05, 0xffa52e), -0.06, 0.03, -0.02)); }
    if (n === 2) { const p = sph(0.19, c); p.scale.set(1.1, 0.42, 0.72); g.add(at(p, 0, 0.06, 0)); }
  }
  if (k === 'napo') { // n 0: 野菜だけ / 1: 麺を足した / 2: まぜた
    if (n > 0) for (let i = 0; i < 7; i++) { const t = tor(0.06 + (i % 3) * 0.035, 0.016, b ? 0x2e1a12 : n < 2 ? 0xf6dc9a : st === 'd' ? 0xe0602a : 0xe8854a); t.rotation.set(Math.PI / 2 + (i % 2 ? 0.25 : -0.2), 0, i); t.position.set(((i * 5) % 7 - 3) * 0.018, 0.03 + i * 0.013, ((i * 3) % 5 - 2) * 0.02); g.add(t); }
    if (n > 0 && !b) for (const [x, z, c] of [[0.07, 0.04, 0x5f9a3a], [-0.06, -0.03, 0xd9685a], [0.0, 0.08, 0x5f9a3a]]) g.add(at(cyl(0.03, 0.03, 0.02, c, 12), x, 0.13, z));
    if (n === 0) g.add(chopped(b, 0.17));
  }
  if (k === 'rice') { const r = grains(b ? 0x2e1a12 : n < 2 ? 0xfff6e6 : 0xf08a4a, 0.17); r.scale.y = 0.6; g.add(at(r, 0, 0.02, 0)); if (!b) for (let i = 0; i < 6; i++) g.add(at(rbox(0.035, 0.03, 0.035, 0.008, i % 2 ? 0xe8b48a : 0x74b04a), Math.cos(i * 2.4) * 0.1, 0.11, Math.sin(i * 2.4) * 0.09)); }
  if (k === 'fry') { g.add(chopped(b, 0.2)); const m = food('beef', 'd'); m.scale.setScalar(0.8); g.add(m); } // 鍋で炒めた牛肉と野菜
  if (k === 'beef') for (const [x, z, r] of [[-0.09, 0.04, 0.3], [0.08, 0.06, -0.4], [0, -0.08, 0.8], [0.13, -0.06, 0.1]]) { const m = rbox(0.12, 0.09, 0.11, 0.025, b ? 0x231815 : st === 'r' ? 0xc9484a : st === 'm' ? 0x9a5040 : 0x6b3a22); m.rotation.y = r; g.add(at(m, x, 0.05, z)); }
  return g;
}
// 材料1つ。raw: 仕込む前
const pattyRaw = () => { const p = sph(0.12, 0xe08474); p.scale.set(1.1, 0.42, 0.9); return p; };
function one(k, raw) {
  if (k === 'patty') return raw ? grp(at(sph(0.15, 0xe89a8a), 0, 0.12, 0), at(sph(0.09, 0xd97a6a), 0.09, 0.09, 0.06), at(sph(0.09, 0xe08474), -0.09, 0.09, 0.05)) : grp(at(pattyRaw(), 0, 0.08, 0));
  if (k === 'veg') return raw ? veggies() : grp(chopped(false, 0.13));
  if (k === 'egg') { if (raw) { const g = new THREE.Group(); for (const x of [-0.07, 0.07]) { const e = sph(0.075, 0xfff0dc); e.scale.y = 1.25; g.add(at(e, x, 0.1, 0)); } return g; } return bowl(0xffc93a, 0.2); }
  if (k === 'rice') return grp(at(grains(raw ? 0xfff6e6 : 0xf08a4a, 0.14), 0, 0.03, 0));
  const g = new THREE.Group(); // 麺
  if (raw) { const p = cyl(0.06, 0.05, 0.5, 0xf6dc9a, 9); p.rotation.z = 1.1; return grp(at(p, 0, 0.18, 0)); }
  for (let i = 0; i < 5; i++) { const t = tor(0.05 + (i % 3) * 0.03, 0.016, 0xf6dc9a); t.rotation.set(Math.PI / 2 + (i % 2 ? 0.25 : -0.2), 0, i); g.add(at(t, 0, 0.03 + i * 0.016, 0)); }
  return g;
}
// 液の入ったボウル
function bowl(c, r) { return grp(at(cyl(r, r * 0.65, r * 0.7, toon(0xc9d1d8, DS), 28, true), 0, r * 0.35, 0), at(cyl(r * 0.66, r * 0.65, 0.015, 0xaeb7bf), 0, 0.01, 0), at(cyl(r * 0.93, r * 0.88, 0.02, c), 0, r * 0.52, 0)); }
function veggies() {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.12, 0.05], [0.02, -0.06]]) g.add(at(sph(0.085, 0x5f9a3a), x, 0.1, z), at(sph(0.06, 0x74b04a), x + 0.05, 0.14, z));
  const c = mesh(geo(THREE.ConeGeometry, 0.06, 0.24, 12), toon(0xf08a3c)); c.rotation.z = 1.9; g.add(at(c, 0.14, 0.09, 0.07)); return g;
}
// まな板の野菜。i: 0 玉ねぎ / 1 にんじん / 2 ブロッコリー、n: タップした回数（むいた皮、分けた房）
function rawVeg(i, n) {
  const g = new THREE.Group(), skin = i ? 0xd9702a : 0xc98a45;
  if (i === 0) for (const [j, x] of [-0.15, 0.15].entries()) { const col = n > j ? 0xfbf6e4 : skin, o = sph(0.14, col), t = mesh(geo(THREE.ConeGeometry, 0.045, 0.1, 10), toon(col)); o.scale.y = 0.85; g.add(at(o, x, 0.11, 0), at(t, x, 0.25, 0)); }
  if (i === 1) for (const [j, z] of [-0.1, 0.1].entries()) { const c = mesh(geo(THREE.ConeGeometry, 0.075, 0.46, 14), toon(n > j ? 0xff9a45 : 0xc8703a)), t = sph(0.05, 0x5f9a3a); c.rotation.z = Math.PI / 2; g.add(at(c, 0, 0.08, z), at(t, 0.25, 0.09, z)); }
  if (i === 2) for (let j = 0; j < 5; j++) { // 中心の株から、1つずつ離れていく
    const r = j < n ? 0.31 : j < 4 ? 0.1 : 0, q = j * Math.PI / 2 + 0.5, b = grp(at(cyl(0.03, 0.035, 0.09, 0xb7cf86), 0, 0.05, 0), at(sph(0.085, 0x4f8f38), 0, 0.13, 0), at(sph(0.05, 0x6aa84a), 0.05, 0.16, 0.03)); g.add(at(b, Math.cos(q) * r, 0, Math.sin(q) * r * 0.65));
  }
  if (i < 2) for (let j = 0; j < n; j++) { const p = rbox(0.13, 0.012, 0.05, 0.005, skin); p.rotation.y = j * 1.7 + 0.4; g.add(at(p, -0.38 + j * 0.03, 0.01, 0.16 - j * 0.3)); }
  return g;
}
const tray = () => at(rbox(0.46, 0.04, 0.36, 0.015, 0x9aa0a8), 0, 0.02, 0);
const usedPlate = (i) => { const p = plate(); p.add(at(cyl(0.12, 0.1, 0.006, [0x9a5a34, 0xe0782a, 0x7a3a20][i % 3], 14), 0.03 - (i % 2) * 0.06, 0.034, 0.02)); return p; };
const plate = () => { const p = cyl(0.27, 0.2, 0.03, 0xffffff); p.position.y = 0.015; const r = tor(0.25, 0.012, 0xe8d4c0); r.rotation.x = Math.PI / 2; r.position.y = 0.032; return grp(p, r); };
function dish(k) {
  const g = plate();
  if (k === 'hamb0') { const f = food('hamb', 'd'); f.position.y = 0.02; g.add(f); }
  if (k === 'omu0' || k === 'omu') { const f = food('rice', 'd'); f.scale.set(1.15, 0.75, 0.9); f.position.y = 0.02; g.add(f); } // ケチャップライス
  if (k === 'hamb' || k === 'omu' || k === 'napo') { const f = food(k, 'd'); f.position.y = k === 'omu' ? 0.08 : 0.02; g.add(f); if (k === 'hamb') for (const [x, c] of [[-0.12, 0x5f9a3a], [0.1, 0xf08a3c]]) g.add(at(sph(0.045, c), x, 0.06, -0.12)); skin(g, 'dish_' + k, { w: 0.56 }); }
  if (k === 'stew') { const bowl = cyl(0.22, 0.13, 0.13, toon(0xf4efe6, DS), 28, true); bowl.position.y = 0.09; const s = cyl(0.205, 0.17, 0.05, 0x6a2f18); s.position.y = 0.11; g.add(bowl, s); for (const [x, z, c] of [[-0.07, 0.02, 0xf08a3c], [0.06, -0.05, 0xf3dc9a], [0.03, 0.08, 0x5a2412]]) { const b = rbox(0.08, 0.05, 0.07, 0.015, c); b.rotation.y = x * 9; g.add(at(b, x, 0.14, z)); } }
  return g;
}
// ---------- 本 ----------
const covers = new Map();
function cover(i) { // 表紙: 色の地に、ジャンルと気分のしるしと題名
  if (covers.has(i)) return covers.get(i);
  const b = BOOKS[i], cv = document.createElement('canvas'); cv.width = 160; cv.height = 220;
  const c = cv.getContext('2d'); c.fillStyle = '#' + b.color.toString(16).padStart(6, '0'); c.fillRect(0, 0, 160, 220);
  c.strokeStyle = '#ffffff88'; c.lineWidth = 4; c.strokeRect(10, 10, 140, 200);
  c.fillStyle = '#fff6e4'; c.fillRect(20, 122, 120, 78);
  c.font = '58px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(GENRE[b.g][0], 80, 68);
  c.fillStyle = '#3b2416'; c.font = 'bold 19px sans-serif';
  const t = b.title, n = t.length > 12 ? 5 : t.length > 6 ? Math.ceil(t.length / 2) : t.length, rows = [];
  for (let k = 0; k < t.length; k += Math.min(6, n)) rows.push(t.slice(k, k + Math.min(6, n)));
  rows.slice(0, 3).forEach((r, k) => c.fillText(r, 80, 161 + (k - (Math.min(3, rows.length) - 1) / 2) * 23));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; covers.set(i, tex); return tex;
}
function bookItem(i) {
  const b = BOOKS[i], th = b.l === 'l' ? 0.16 : 0.07;
  const body = rbox(0.42, 0.58, th, 0.012, b.color), pages = rbox(0.4, 0.55, th * 0.8, 0.005, 0xfff8e8); pages.position.x = 0.018;
  const f = new THREE.Mesh(geo(THREE.PlaneGeometry, 0.4, 0.55), new THREE.MeshBasicMaterial({ map: cover(i) })); f.position.z = th / 2 + 0.003;
  const g = grp(body, pages, f); g.rotation.x = -0.62; g.position.y = 0.2; return grp(g);
}
// 売り切れの見本: うすくする
function ghost(g, o = 0.28) { g.traverse((x) => { if (x.isMesh) { x.material = x.material.clone(); x.material.transparent = true; x.material.opacity = o; x.material.depthWrite = false; x.castShadow = false; } }); return g; }
const LIFT = new Set(['pin', 'scis', 'knife', 'spat', 'whisk', 'sponge', 'dirty']); // 持つと、置いてあった所から消える物
// ---------- 物の一覧 ----------
export function mkItem(key) {
  const [k, a, b, c, d] = key.split(':');
  switch (k) {
    case 'flour': { const s = rbox(0.34, 0.4, 0.28, 0.08, 0xd9b98a); s.position.y = 0.2; return skin(grp(s, at(sph(0.13, 0xffffff), 0, 0.4, 0)), 'flour', { h: 0.62 }); }
    case 'an': { const bw = sph(0.22, toon(0xf4efe6, DS), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); bw.position.y = 0.22; const c = sph(0.19, 0x4a2430); c.scale.y = 0.55; c.position.y = 0.22; return grp(bw, c); }
    case 'butter': { const p = rbox(0.42, 0.04, 0.28, 0.015, 0xffffff), bt = rbox(0.3, 0.14, 0.17, 0.02, 0xffe45c), sl = rbox(0.03, 0.14, 0.17, 0.01, 0xfff09a); return grp(at(p, 0, 0.02, 0), at(bt, -0.02, 0.11, 0), at(sl, 0.17, 0.11, 0)); }
    case 'cookie': { const p = rbox(0.44, 0.04, 0.34, 0.015, 0x9aa0a8); const g = grp(at(p, 0, 0.02, 0)); for (const [x, z] of [[-0.1, 0.05], [0.1, 0.05], [0, -0.07]]) { const c = cyl(0.1, 0.1, 0.03, 0xe3e48a); g.add(at(c, x, 0.055 + (z < 0 ? 0.01 : 0), z)); } return g; }
    case 'kiln': { const d = sph(0.45, 0xb8583c, 0, Math.PI * 2, 0, Math.PI / 2); const bs = rbox(0.95, 0.15, 0.7, 0.03, 0x8a5a3b); return skin(grp(at(d, 0, 0.14, 0), at(bs, 0, 0.07, 0)), 'kiln', { h: 1.0, z: -0.12 }); }
    case 'board': { const w = rbox(1.0, 0.06, 0.72, 0.03, 0xd9b27c); const g = grp(at(w, 0, 0.03, 0)); if (a !== '0') { const d = sph(0.2, 0xf7e6c4); d.scale.set(1, 0.7, 1); d.position.y = 0.17; g.add(d); g.userData.dough = d; if (a === '1') g.add(at(cyl(0.3, 0.3, 0.005, 0xffffff), 0, 0.063, 0)); } return g; }
    case 'pin': { const r = cyl(0.07, 0.07, 0.5, 0xc98a4a); r.rotation.z = Math.PI / 2; r.position.y = 0.08; const g = grp(r); for (const s of [-1, 1]) { const h = cyl(0.03, 0.03, 0.14, 0x8a5a3b); h.rotation.z = Math.PI / 2; g.add(at(h, 0.31 * s, 0.08, 0)); } g.add(pad(0.8, 0.3, 0.32)); return g; }
    case 'basket': { const c = cyl(0.28, 0.22, 0.16, toon(0xd9a866, DS), 28, true); c.position.y = 0.08; const cl = cyl(0.25, 0.2, 0.05, 0xfff3dc); cl.position.y = 0.05; return skin(grp(c, cl), 'basket', { w: 0.66 }); }
    case 'rack': { const t = rbox(0.8, 0.05, 0.62, 0.02, 0xb07a4f); const g = grp(at(t, 0, 0.025, 0)); const n = Math.min(6, +b); for (let i = 0; i < n; i++) { const x = bread(a); x.scale.setScalar(0.92); g.add(at(x, -0.24 + (i % 3) * 0.24, 0.05, 0.14 - Math.floor(i / 3) * 0.26)); } g.userData.squeeze = true; return g; }
    case 'dough': return doughBall('shoku');
    case 'risen': return doughBall(a);
    case 'tray': { const p = rbox(0.5, 0.03, 0.4, 0.012, 0x55585f); const g = grp(at(p, 0, 0.015, 0)); for (const [x, z] of [[-0.12, 0.09], [0.12, 0.09], [-0.12, -0.1], [0.12, -0.1]]) { const c = bread(a); c.scale.setScalar(0.8); g.add(at(c, x, 0.03, z)); } return g; }
    case 'wagon': { // 天板を差しておくワゴン。a: 段ごとのパン（下から）、b: 次に出す段
      const g = new THREE.Group(), steel = 0xb9c1c8;
      for (const x of [-0.36, 0.36]) for (const z of [-0.25, 0.25]) g.add(at(cyl(0.022, 0.022, 0.9, steel, 8), x, 0.53, z), at(sph(0.05, 0x3a3f46), x, 0.05, z));
      for (const x of [-0.36, 0.36]) for (const y of [0.12, 0.97]) g.add(at(rbox(0.035, 0.035, 0.52, 0.01, steel), x, y, 0));
      for (const z of [-0.25, 0.25]) g.add(at(rbox(0.74, 0.035, 0.035, 0.01, steel), 0, 0.97, z));
      a.split('.').forEach((t, i) => {
        const y = 0.19 + i * 0.28;
        for (const x of [-0.33, 0.33]) g.add(at(rbox(0.05, 0.025, 0.5, 0.008, 0x8f989f), x, y, 0));
        if (!t) return;
        const tr = mkItem('tray:' + t); tr.scale.setScalar(1.2); g.add(at(tr, 0, y + 0.015, 0)); if (i === +b) g.userData.next = tr;
      });
      g.add(pad(0.9, 1.05, 0.7)); return g;
    }
    case 'bread': return bread(a);
    // 花屋
    case 'mat': { const m = new THREE.Mesh(geo(THREE.CylinderGeometry, 0.32, 0.32, 0.012, 28), toon(0xd9c09c)); m.position.y = 0.006; m.receiveShadow = true; return grp(m); }
    case 'bucket': { const m = b === undefined ? 5 : Math.min(6, +b); const p = cyl(0.24, 0.18, 0.34, toon(0xaeb7bf, DS), 28, true); p.position.y = 0.17; const bk = grp(p); skin(bk, 'bucket', { h: 0.4 }); const o = grp(bk), f = flowers(Array(m || 3).fill(a), 0.42, 0.05, 0.3); f.position.y = 0.1; if (!m) ghost(f, 0.4); o.add(f); o.add(pad(0.6, 0.85, 0.5)); return o; }
    case 'paper': { const r = cyl(0.07, 0.07, 0.7, 0xfff3dc); r.rotation.z = Math.PI / 2; const g = grp(at(r, -0.1, 0.09, 0)); const r2 = cyl(0.07, 0.07, 0.6, 0xf7c6d4); r2.rotation.z = Math.PI / 2; g.add(at(r2, -0.05, 0.09, 0.15)); const sp = cyl(0.12, 0.12, 0.1, 0xff6f91); g.add(at(sp, 0.42, 0.05, 0.05), at(cyl(0.05, 0.05, 0.11, 0xfff3dc), 0.42, 0.055, 0.05), pad(1.2, 0.35, 0.5)); return g; }
    case 'bshelf': { // ブーケの棚。a: 種類、b: 数
      const g = grp(at(rbox(0.8, 0.05, 0.6, 0.02, 0xd9b27c), 0, 0.025, 0)); const m = Math.min(4, +b || 0);
      if (!m) { const q = bouquet(MIX[a].mix); q.scale.setScalar(0.72); ghost(q); g.add(at(q, 0, 0.05, 0)); } // 空のときは、うすい見本
      for (let i = 0; i < m; i++) { const q = bouquet(MIX[a].mix); q.scale.setScalar(0.72); g.add(at(q, m === 1 ? 0 : -0.24 + (i % 3) * 0.24, 0.05, i > 2 ? 0.14 : 0)); }
      g.add(pad(0.7, 0.6, 0.6)); g.userData.squeeze = true; return g; }
    case 'tub': { const p = cyl(0.3, 0.25, 0.24, toon(0x8fb4c8, DS), 28, true); p.position.y = 0.12; const w = cyl(0.275, 0.275, 0.02, 0xbfe3f2); w.position.y = 0.17; const rim = tor(0.3, 0.016, 0x6f97ac); rim.rotation.x = Math.PI / 2; rim.position.y = 0.24; return grp(p, w, rim); }
    case 'cutb': { const w = rbox(1.0, 0.06, 0.66, 0.03, 0xe3c493); return grp(at(w, 0, 0.03, 0)); }
    case 'lie': case 'lie0': { // 水切り台に寝かせた4本。lie0 は切る前（茎が長い）
      const g = new THREE.Group(), h = k === 'lie' ? 0.46 : 0.62;
      for (let i = 0; i < 4; i++) { const s = stem(a, h); s.rotation.z = -Math.PI / 2; s.rotation.x = 0.2; g.add(at(s, -0.3, 0.05, -0.18 + i * 0.12)); }
      g.add(pad(0.9, 0.25, 0.6)); return g; }
    case 'scis': { const g = new THREE.Group(); for (const d of [-1, 1]) { const bl = rbox(0.045, 0.02, 0.3, 0.008, 0xc9d1d8); bl.rotation.y = d * 0.22; g.add(at(bl, d * 0.03, 0.05, -0.14)); const h = tor(0.075, 0.02, 0xd9455f); h.rotation.x = Math.PI / 2; g.add(at(h, d * 0.085, 0.05, 0.13)); } g.add(pad(0.42, 0.25, 0.6)); return g; }
    case 'bloom': return stem(a, 0.2, b); // 特注の棚の絵
    case 'stem': { const s = stem(a, 0.45, b); s.rotation.z = 0.3; return grp(s); }
    case 'stems': { const f = flowers(a.split('.'), 0.42, 0.025, 0.27); f.rotation.x = -0.25; return grp(f, pad(0.5, 0.6, 0.5)); }
    case 'bouq': return grp(bouquet(a.split('.')), pad(0.5, 0.6, 0.5));
    // 洋食屋
    case 'plates': { const g = grp(pad(0.52, 0.2, 0.5)), m = a === undefined ? 4 : +a; if (!m) { const e = plate(); ghost(e, 0.3); g.add(e); } for (let i = 0; i < m; i++) g.add(at(plate(), 0, i * 0.035, 0)); return g; }
    case 'dirty': { const g = grp(pad(0.6, 0.25, 0.5)); for (let i = 0; i < +a; i++) g.add(at(usedPlate(i), (i % 2) * 0.03, i * 0.045, 0)); return g; }
    case 'one': return one(a, b === 'raw');
    case 'stk': { // 仕込んだ材料の入れ物。a: 材料、b: 数（out は空）
      const m = +b || 0;
      if (a === 'patty') { const g = grp(tray(), pad(0.5, 0.25, 0.4)); if (b === 'out') return g; for (let i = 0; i < m; i++) { const p = pattyRaw(); p.scale.multiplyScalar(0.72); g.add(at(p, -0.13 + (i % 3) * 0.13, 0.075, i < 3 ? 0.08 : -0.08)); } return g; }
      if (a === 'veg') { const g = grp(at(rbox(0.46, 0.1, 0.36, 0.03, 0xb98a5c), 0, 0.05, 0), pad(0.5, 0.3, 0.4)); if (b === 'out') return g; g.add(at(chopped(false, 0.16, 6 + m * 2), 0, 0.09, 0)); return g; }
      if (a === 'egg') return b === 'out' ? bowl(0xb9c3ca, 0.22) : grp(bowl(0xffc93a, 0.22), pad(0.48, 0.3, 0.44));
      const bw = cyl(0.22, 0.15, 0.16, toon(a === 'rice' ? 0xf4efe6 : 0xc9d1d8, DS), 28, true), g = grp(at(bw, 0, 0.08, 0), at(cyl(0.16, 0.15, 0.02, 0xd8d2c6), 0, 0.02, 0), pad(0.48, 0.35, 0.44));
      if (a === 'rice') { const r = grains(m ? 0xf08a4a : 0xfff6e6, 0.18); r.scale.y = m ? 0.45 + m * 0.07 : 0.7; g.add(at(r, 0, 0.09, 0)); }
      else { const p = cyl(0.09, 0.07, 0.44, 0xf6dc9a, 9); p.rotation.z = -0.25; g.add(at(p, 0, 0.26, 0)); }
      return g; }
    case 'beef': { const g = grp(tray(), pad(0.5, 0.25, 0.4)); const f = food('beef', 'r'); g.add(at(f, -0.02, 0.03, 0)); return g; }
    case 'sauce': { // 水とルー
      const j = cyl(0.1, 0.12, 0.3, 0xa9d8ee), h = tor(0.07, 0.015, 0xd3e9f3); return grp(at(j, -0.12, 0.15, 0), at(h, -0.24, 0.17, 0), at(rbox(0.2, 0.09, 0.26, 0.015, 0x6a2f18), 0.12, 0.05, 0.02), at(rbox(0.2, 0.02, 0.02, 0.004, 0x4a1f10), 0.12, 0.1, 0.02), pad(0.55, 0.35, 0.42)); }
    case 'gboard': { // 仕込みの台。a: veg まな板（木） / egg ボウルの台（水色） / patty 肉の台（桃色）、b: 進みぐあい（0 は空 / 1 これから / 2 もう少し）
      const g = grp(at(rbox(1.05, 0.06, 0.62, 0.03, a === 'patty' ? 0xefb3aa : a === 'egg' ? 0xcfe0ea : 0xe3c493), 0, 0.03, 0));
      if (a === 'patty') { const bw = cyl(0.31, 0.2, 0.17, toon(0xc9d1d8, DS), 28, true); g.add(at(bw, 0, 0.15, 0), at(cyl(0.21, 0.2, 0.02, 0xaeb7bf), 0, 0.07, 0)); if (b === '0') return g; if (b === '1') { g.add(at(one('patty', true), 0, 0.06, 0)); for (let i = 0; i < 9; i++) g.add(at(rbox(0.04, 0.03, 0.04, 0.008, 0xfffaf0), Math.cos(i * 2.4) * 0.15, 0.2, Math.sin(i * 2.4) * 0.12)); } else { const n = +c || 0, w = 1 - n * 0.17, m = sph(0.23, 0xdb8474); m.scale.set(w, 0.6 * w, 0.95 * w); g.add(at(m, 0, 0.08 + 0.09 * w, 0)); } // c: 形を作った数。そのぶん、残りが減る
        }
      if (a === 'egg') { // c: 割った数。残りの卵は、ボウルの左右に置いておく
        const n = +c || 0; g.add(at(bowl(b === '0' || !n ? 0xb9c3ca : b === '1' ? 0xfff3d0 : 0xffc93a, 0.29), 0, 0.06, 0));
        if (b === '1') for (const [i, [x, z]] of [[-0.11, 0.03], [0.07, -0.09], [0.09, 0.1]].entries()) { if (i < n) { const y = sph(0.065, 0xff9f2e); y.scale.y = 0.6; g.add(at(y, x, 0.23, z)); } }
        if (b === '1') for (const [i, [x, z]] of [[-0.41, 0.12], [0.41, 0.12], [-0.41, -0.1]].entries()) if (i >= n) { const e = sph(0.085, 0xfff0dc); e.scale.y = 1.25; g.add(at(e, x, 0.15, z)); }
      }
      if (a === 'veg' && b !== '0') { if (b === '1') g.add(at(rawVeg(+c, +d), 0, 0.06, 0)); else { const c = chopped(false, 0.26, 20); g.add(at(c, 0, 0.06, 0)); } }
      return g; }
    case 'knife': { const g = grp(at(rbox(0.34, 0.02, 0.1, 0.008, 0xd3dade), -0.12, 0.05, 0), at(rbox(0.22, 0.04, 0.055, 0.015, 0x4a2e20), 0.16, 0.05, -0.02), pad(0.8, 0.25, 0.32)); return g; }
    case 'spat': { const h = cyl(0.022, 0.022, 0.34, 0xb98050); h.rotation.z = Math.PI / 2; const e = sph(0.085, 0xc98a4a); e.scale.set(1.35, 0.3, 0.85); return grp(at(h, 0.12, 0.05, 0), at(e, -0.13, 0.05, 0), pad(0.8, 0.25, 0.32)); }
    case 'whisk': { const h = cyl(0.026, 0.026, 0.26, 0x8a5a3b); h.rotation.z = Math.PI / 2; const g = grp(at(h, 0.17, 0.07, 0), pad(0.8, 0.25, 0.32)); for (const r of [0, Math.PI / 2, Math.PI / 4]) { const w = tor(0.085, 0.008, 0xb9c1c8); w.scale.x = 1.55; w.rotation.x = r; g.add(at(w, -0.08, 0.07, 0)); } return g; }
    case 'sponge': return grp(at(rbox(0.19, 0.08, 0.28, 0.03, 0xffd23f), 0, 0.09, 0), at(rbox(0.19, 0.03, 0.28, 0.012, 0x4f9a5a), 0, 0.04, 0), pad(0.4, 0.25, 0.6));
    case 'sink': { // 流し。a: 洗い物の数、b: 1 なら食器洗い機
      const g = new THREE.Group(), steel = 0xb9c1c8;
      for (const x of [-0.5, 0.5]) g.add(at(rbox(0.07, 0.16, 0.7, 0.02, steel), x, 0.08, 0));
      for (const z of [-0.32, 0.32]) g.add(at(rbox(1.07, 0.16, 0.07, 0.02, steel), 0, 0.08, z));
      g.add(at(rbox(0.98, 0.05, 0.62, 0.01, 0x8fb9cc), 0, 0.03, 0));
      const f = cyl(0.03, 0.03, 0.32, 0xd3dade); const n = cyl(0.025, 0.025, 0.2, 0xd3dade); n.rotation.x = Math.PI / 2; g.add(at(f, 0.3, 0.3, -0.32), at(n, 0.3, 0.45, -0.24));
      for (let i = 0; i < +a; i++) g.add(at(usedPlate(i), -0.12 + (i % 2) * 0.05, 0.07 + i * 0.045, 0.02));
      if (+a) for (let i = 0; i < 7; i++) g.add(at(sph(0.035 + (i % 3) * 0.012, 0xffffff), -0.38 + i * 0.12, 0.1, 0.2 + (i % 2) * 0.05));
      if (b === '1') g.add(at(rbox(1.07, 0.34, 0.1, 0.03, 0xe9eef2), 0, 0.17, 0.38), at(rbox(0.6, 0.04, 0.03, 0.01, 0x8f989f), 0, 0.27, 0.44), at(sph(0.025, 0x5ccf7a), 0.42, 0.27, 0.43));
      return g; }
    case 'boil': { // ゆで鍋。a: 0 空 / 1 ゆで中 / 2 ゆであがり
      const st = at(rbox(0.86, 0.08, 0.76, 0.03, 0x3c3f46), 0, 0.04, 0), p = cyl(0.31, 0.3, 0.34, toon(0xc3cbd2, DS), 28, true), w = cyl(0.29, 0.29, 0.02, a === '0' ? 0xa9d2e4 : 0xe8e2b8), g = grp(st, at(p, 0, 0.26, 0), at(w, 0, 0.36, 0));
      for (const x of [-1, 1]) g.add(at(rbox(0.1, 0.03, 0.12, 0.01, 0x8f989f), 0.35 * x, 0.36, 0));
      if (a !== '0') for (let i = 0; i < 6; i++) { const t = tor(0.07 + (i % 3) * 0.05, 0.016, 0xf6dc9a); t.rotation.set(Math.PI / 2 + (i % 2 ? 0.2 : -0.15), 0, i); g.add(at(t, ((i * 5) % 7 - 3) * 0.02, 0.38, ((i * 3) % 5 - 2) * 0.02)); }
      if (a === '1') for (let i = 0; i < 6; i++) g.add(at(sph(0.025, 0xffffff), Math.cos(i * 2.4) * 0.2, 0.38, Math.sin(i * 2.4) * 0.2));
      return g; }
    case 'egg': { const bx = rbox(0.42, 0.1, 0.32, 0.03, 0xb9a88c); const g = grp(at(bx, 0, 0.05, 0)); for (const [x, z] of [[-0.11, 0.07], [0.02, 0.07], [-0.05, -0.07], [0.12, -0.05]]) { const e = sph(0.075, 0xfff0dc); e.scale.y = 1.25; g.add(at(e, x, 0.15, z)); } return g; }
    case 'pan': { // コンロ＋フライパン
      const st = rbox(0.86, 0.08, 0.76, 0.03, 0x3c3f46), ring = tor(0.2, 0.018, 0x25272c); ring.rotation.x = Math.PI / 2;
      const p = cyl(0.3, 0.24, 0.07, toon(0x2f3238, DS), 28, true), bt = cyl(0.25, 0.24, 0.015, 0x44484f), hd = rbox(0.34, 0.035, 0.07, 0.015, 0x8a5a3b);
      return grp(at(st, 0, 0.04, 0), at(ring, 0, 0.09, 0), at(p, 0, 0.17, 0), at(bt, 0, 0.15, 0), at(hd, 0.44, 0.2, -0.06)); }
    case 'knob': { const hi = a === '2', c = cyl(0.1, 0.1, 0.06, hi ? 0xe74c3c : a === '0' ? 0x8a8078 : 0x4aa8ff); c.rotation.x = Math.PI / 2.6; const m = rbox(0.025, 0.12, 0.03, 0.008, 0xffffff); m.rotation.set(-0.35, 0, hi ? -0.9 : 0.9); return grp(at(c, 0, 0.07, 0), at(m, 0, 0.1, 0.035), b ? pad(0.44, 0.3, 0.56) : pad(0.75, 0.3, 0.34)); }
    case 'pot': case 'potE': { const c = cyl(0.32, 0.3, 0.32, 0xc0392b); c.position.y = 0.24; const s = cyl(0.29, 0.29, 0.02, k === 'pot' ? 0x6a2f18 : 0x8a8f97); s.position.y = 0.4; const st = rbox(0.8, 0.07, 0.7, 0.03, 0x3c3f46); st.position.y = 0.035; const inner = grp(c, s); if (k === 'pot') { inner.children.forEach((x) => (x.position.y -= 0.08)); inner.position.y = 0.08; skin(inner, 'stewpot', { w: 0.84, y: 0 }); } else for (const x of [-1, 1]) { const h = tor(0.07, 0.02, 0xc0392b); h.position.set(0.36 * x, 0.3, 0); h.rotation.x = 1.2; inner.add(h); } return grp(st, inner); }
    case 'food': return food(a, b, c === undefined ? 2 : +c);
    case 'dish': return a === 'plate' ? plate() : dish(a);
    case 'ladle': { const bw = sph(0.1, toon(0xaeb7bf, DS), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); const s = cyl(0.09, 0.09, 0.01, 0x6a2f18); const h = cyl(0.018, 0.018, 0.4, 0x8a5a3b); h.rotation.z = -0.4; return grp(at(bw, 0, 0.1, 0), at(s, 0, 0.09, 0), at(h, 0.17, 0.27, 0)); }
    case 'book': return bookItem(+a);
  }
  return new THREE.Group();
}

// ---------- 特注の花束（Bouquet.svelte） ----------
// 選んだ花 [[花, 色, 本数]] を1本ずつに分けて、束の中の場所（a 向き / tilt 開き / h 高さ）を決める。gift3d.js も同じ形に組む
const ORD = { main: 0, sub: 1, fill: 2, green: 3 };
export function arrange(items) {
  const l = items.flatMap(([f, c, n]) => Array.from({ length: n }, (_, i) => ({ id: f + c + i, f, c }))).sort((a, b) => ORD[FLOWERS[a.f].role] - ORD[FLOWERS[b.f].role]);
  return l.map((x, i) => {
    const q = Math.sqrt((i + (l.length > 1 ? 0.35 : 0)) / Math.max(l.length, 5)), role = FLOWERS[x.f].role;
    return { ...x, to: { a: i * 2.4, tilt: (0.06 + q * 0.5) * (role === 'green' ? 0.85 : 1), h: role === 'main' ? 0 : role === 'sub' ? 0.02 : role === 'fill' ? 0.06 : 0.1 } };
  });
}
// 花束を大きく見せる小さな舞台。花は、らせん状に組まれて開く。主役はまん中で低く、小花とグリーンは外で高く
const WRAP_K = 1.25; // 特注の紙の倍率
export function tuckAt(s, to) { // 花 s が、束の中の場所 to にあるときに、落とす葉
  const root = new THREE.Group(), g = new THREE.Group(), par = s.parent, p = s.position.clone(), q = s.rotation.clone(); root.add(g); g.add(s);
  g.rotation.y = -to.a; s.position.set(0.02, 0.06 + to.h, 0); s.rotation.set(0, 0, -to.tilt);
  const hit = tuck(s, root, CONE.custom, WRAP_K); s.position.copy(p); s.rotation.copy(q); if (par) par.add(s); return hit;
}
export function createBouquetView(canvas) {
  const r = mkRenderer(canvas, { alpha: true }); r.setClearColor(0, 0);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20), spin = new THREE.Group(); sc.add(spin);
  sc.add(new THREE.HemisphereLight(0xfff4e0, 0x9a7a60, 1.8)); const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-2, 5, 4); sc.add(sun);
  cam.position.set(0, 1.85, 2.3); cam.lookAt(0, 0.42, 0);
  const live = new Map(); let wrap = null, wk = null, wt = 0, t = 0;
  function set(items, paper, bow) {
    const l = arrange(items);
    const ids = new Set(l.map((x) => x.id));
    for (const [id, o] of live) if (!ids.has(id)) { spin.remove(o.g); live.delete(id); }
    l.forEach((x) => {
      let o = live.get(x.id); if (!o) { o = { g: new THREE.Group(), age: 0, a: 0, tilt: 0 }; o.s = stem(x.f, 0.62, x.c); o.g.add(o.s); spin.add(o.g); live.set(x.id, o); }
      o.to = x.to;
    });
    if (paper) for (const o of live.values()) if (o.for !== o.to) { o.for = o.to; for (const m of o.cut || []) m.visible = true; o.cut = tuckAt(o.s, o.to); }
    for (const o of live.values()) for (const m of o.cut || []) m.visible = !paper;
    if (wk !== paper) { if (wrap) spin.remove(wrap); wrap = paper ? wrapping(paper, CONE.custom, bow) : null; if (wrap) { wrap.scale.setScalar(1.25); spin.add(wrap); wt = 0.4; } wk = paper; }
  }
  function render(dt) {
    t += dt; spin.rotation.y = Math.sin(t * 0.5) * 0.7;
    for (const o of live.values()) {
      o.age += dt; const k = Math.min(1, dt * 7), a = Math.min(1, o.age / 0.45), e = 1 - (1 - a) ** 3; if (o.age <= dt) { o.a = o.to.a - 1.6; o.tilt = o.to.tilt; }
      o.a += (o.to.a - o.a) * k; o.tilt += (o.to.tilt - o.tilt) * k;
      o.g.rotation.set(0, -o.a, 0); o.s.rotation.z = -o.tilt; o.s.position.set(0.02, 0.06 + o.to.h + (1 - e) * 0.6, 0); o.g.scale.setScalar(0.4 + 0.6 * e);
    }
    if (wrap && wt > 0) { wt = Math.max(0, wt - dt); wrap.scale.setScalar(1.25 * (1 + Math.sin((wt / 0.4) * Math.PI) * 0.15)); }
    r.render(sc, cam);
  }
  const resize = (w, h) => { if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  return { set, render, resize, destroy: () => { r.dispose(); r.forceContextLoss?.(); } };
}

// ---------- 注文の吹き出しの絵 ----------
export async function shopIcons(keys, px = 128) {
  const made = Object.entries(keys).map(([id, k]) => [id, mkItem(k)]);
  await new Promise((r) => setTimeout(r, 50)); // 読みこみ済みのモデルに差しかわるのを待つ
  const cv = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(px, px, false); r.setClearColor(0, 0);
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6a50, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-3, 8, 5); sc.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50), out = {};
  for (const [id, g] of made) {
    sc.add(g);
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), A = 0.62;
    cam.position.copy(c).add(new THREE.Vector3(0, Math.sin(A), Math.cos(A)).multiplyScalar(10)); cam.lookAt(c);
    const h = Math.max(s.x, s.y * Math.cos(A) + s.z * Math.sin(A)) * 0.54;
    Object.assign(cam, { left: -h, right: h, top: h, bottom: -h }); cam.updateProjectionMatrix();
    r.render(sc, cam); out[id] = cv.toDataURL('image/png'); sc.remove(g);
  }
  r.dispose(); r.forceContextLoss?.();
  return out;
}
export const loadFiles = (files) => Promise.all(files.map((f) => loadModel(f).catch(() => null)));

// ---------- シーン ----------
export function createShopScene(canvas, D) {
  const renderer = mkRenderer(canvas, { alpha: false });
  const scene = new THREE.Scene(); scene.background = new THREE.Color(D.wall);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60), T0 = new THREE.Vector3(0, 0, -0.3);
  cam.position.copy(T0).add(new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT)).multiplyScalar(20)); cam.lookAt(T0);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6a50, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-3, 8, 5); sun.castShadow = true;
  softShadow(renderer, sun); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 }); sun.shadow.bias = -0.0015; scene.add(sun);

  const room = buildRoom(scene, D.id, { bread, stem, color: D.color }, `${D.icon} ${D.sign}`); // 壁・床・窓・飾り（rooms.js）
  const counter = rbox(5, 1.1, 5.4, 0.08, 0x7a4f33), top = rbox(5.1, 0.08, 5.5, 0.04, 0xb07a4f), pass = rbox(5.1, 0.05, 0.85, 0.025, 0xe9d3b4);
  scene.add(at(counter, 0, -0.57, 0.12), at(top, 0, -0.04, 0.12), at(pass, 0, 0, PZ)); room.top(5.06, 5.46, 0.12);
  const bin = mkTrash(), trash = bin.g; trash.userData.onSkin = bin.onSkin; skin(trash, 'trash', { h: 0.5 }); trash.position.set(2.1, 0, PZ); scene.add(trash);
  if (D.id === 'book') trash.visible = false;

  // ---------- 毎フレーム ----------
  const items = new Map(), people = new Map(), flying = new Map(), zones = new Map(), anchors = {}, carries = new Map(), staff = new Map();
  function zone(id, x, y, z, w, h, d) {
    let Z = zones.get(id);
    if (!Z) { const box = new THREE.Mesh(geo(THREE.BoxGeometry, 1, 1, 1), new THREE.MeshBasicMaterial({ visible: false })); box.userData.drop = id; const mark = mkMark(); scene.add(box, mark); zones.set(id, (Z = { box, mark })); }
    Z.used = true; Z.box.position.set(x, y + h / 2, z); Z.box.scale.set(w, h, d); Z.mark.position.set(x, 0.035, z); Z.mark.scale.set(Math.min(w, d * 1.3), Math.min(d, w * 1.3), 1);
  }
  const fx = { steam: () => steamFx(), flame: () => { const g = new THREE.Group(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(at(mesh(geo(THREE.ConeGeometry, 0.035, 0.1, 8), toon(0x4aa8ff, { emissive: 0x1a5aff })), Math.cos(a) * 0.24, 0.12, Math.sin(a) * 0.24)); } return g; },
    flip: mkFlip,
    fire: () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) g.add(at(mesh(geo(THREE.ConeGeometry, 0.07, 0.2, 8), toon(i === 1 ? 0xffd23f : 0xff7a2a, { emissive: 0xff5a00, emissiveIntensity: 0.7 })), -0.09 + i * 0.09, 0.32, 0.36)); return g; } };
  const giveFx = (it, k, on) => { if (on && !it.fx[k]) { it.fx[k] = fx[k === 'smoke' ? 'steam' : k](); it.g.add(it.fx[k]); } if (it.fx[k]) it.fx[k].visible = !!on; return on ? it.fx[k] : null; };
  let t = 0, lastDeco = -1;
  function sync(S, V, dt) {
    t += dt;
    const dl = C.lv(S, 'deco'); if (dl !== lastDeco) { lastDeco = dl; room.level(dl); }
    const DR = V.drags || [], held = new Set(DR.map((d) => d.src));
    for (const z of zones.values()) z.used = false;
    const live = new Set();
    for (const v of D.view(S)) {
      live.add(v.id);
      let it = items.get(v.id);
      if (!it) { it = { g: new THREE.Group(), body: null, inn: null, fx: {}, pop: 0 }; scene.add(it.g); items.set(v.id, it); }
      it.g.position.set(v.x, 0.02, v.z); it.g.userData.src = v.src || v.tap ? v.id : null;
      if (it.k !== v.k) { if (it.body) { it.g.remove(it.body); if (it.k !== undefined && !v.k.startsWith('knob')) it.pop = 0.25; } it.body = mkItem(v.k); it.k = v.k; it.g.add(it.body); }
      const s = (v.s || 1) * (it.pop > 0 ? 1 + Math.sin((1 - it.pop / 0.25) * Math.PI) * 0.08 : 1); if (it.pop > 0) it.pop -= dt;
      const hid = held.has(v.id) && !v.rest, inside = (held.has(v.id) && v.rest) || v.in || null; // rest: 一部だけを持ったとき、台に残る物
      // 中身がある物は中身だけを持つ（皿・かご・フライパンは残る）
      const own = !inside && !['kiln', 'board'].includes(v.k.split(':')[0]);
      it.body.visible = !(hid && own && (v.k.startsWith('slot') || LIFT.has(v.k.split(':')[0])));
      it.g.scale.setScalar(s);
      if (it.ik !== inside) { if (it.inn) it.g.remove(it.inn); it.inn = inside ? mkItem(inside) : null; it.wrapT = inside?.startsWith('bouq') && it.ik?.startsWith('stems') ? 0.4 : 0; it.ik = inside; if (it.inn) it.g.add(it.inn); }
      if (it.inn) { const [x, y, z] = v.inAt || [0, 0.08, 0]; it.inn.position.set(x, y, z); const f = D.id === 'flower' || D.id === 'grill' ? (v.k === 'mat' ? 1.25 : 1.1) : 1; if (it.wrapT > 0) it.wrapT = Math.max(0, it.wrapT - dt); it.inn.scale.setScalar((v.inS || 1) * f * (1 + Math.sin((it.wrapT / 0.4) * Math.PI) * 0.22)); /* 包んだ瞬間にふくらむ */ it.inn.visible = !hid; }
      const dough = it.body.userData.dough; if (dough) { dough.visible = !hid; const q = v.squash || 0, w = q < 1 && held.has('pin') ? Math.sin(t * 14) * 0.12 : 0; dough.scale.set(1 + w, 0.7 - q * 0.05 - w * 0.6, 1.05); dough.material = toon(q < 1 ? 0xf3e2c0 : 0xf9ebcd); }
      if (it.body.userData.next) it.body.userData.next.visible = !hid; // ワゴンは、持った天板だけを消す
      const st = giveFx(it, 'steam', v.steam); if (st) { st.position.y = v.id === 'wagon' ? 0.9 : 0.45; st.userData.tick(t); }
      const sm = giveFx(it, 'smoke', v.smoke); if (sm) { sm.position.y = 0.35; sm.userData.tick(t * 1.6); }
      const fl = giveFx(it, 'flame', v.flame); if (fl) fl.children.forEach((c, i) => (c.scale.y = (v.flame > 1 ? 1.5 : 0.6) + Math.sin(t * 20 + i) * 0.25));
      const fr = giveFx(it, 'fire', v.fire); if (fr) fr.children.forEach((c, i) => (c.scale.y = 1 + Math.sin(t * 16 + i * 2) * 0.35));
      if (v.k === 'pan' && it.inn) it.inn.position.x = v.flame ? Math.sin(t * 22) * 0.004 : 0;
      if (v.flipped && it.flipped === false && !hid) it.flipT = 0; // 返した瞬間（途中から読みこんだときは動かさない）
      it.flipped = v.flipped;
      if (it.flipT != null) {
        it.flipT += dt; const on = v.flipped && it.inn && !hid && it.flipT < FLIP.end, fp = giveFx(it, 'flip', on);
        if (fp) poseFlip(fp, it.inn, it.flipT); else { it.flipT = null; if (it.inn) it.inn.rotation.z = 0; }
      }
      if (v.drop) {
        zone(v.id, v.x, 0, v.z, ...v.drop); const mk = zones.get(v.id).mark, kind = v.k.split(':')[0];
        if (kind === 'rack' || kind === 'board' || kind === 'gboard' || kind === 'sink') mk.position.y = 0.1; // 平たい台は、丸が隠れないよう台の上に
        if (kind === 'pan' || kind === 'boil' || kind === 'pot' || kind === 'potE') { mk.scale.x *= 1.12; mk.scale.y *= 1.2; } // コンロからはみ出す大きさに
      }
      const h = v.k === 'kiln' || v.id === 'wagon' ? 0.5 : v.k.startsWith('bucket') ? 0.45 : 0.22;
      anchors['src:' + v.id] = new THREE.Vector3(v.x, h, v.z); anchors['drop:' + v.id] = anchors['src:' + v.id];
      anchors['lab:' + v.id] = new THREE.Vector3(v.x, 0, v.z + (v.lz ?? 0.36));
      anchors['tag:' + v.id] = v.k.startsWith('bucket') ? new THREE.Vector3(v.x, 0.02, v.z + 0.2) : D.id === 'flower' && (v.k === 'mat' || v.k === 'tub') ? new THREE.Vector3(v.x, 0, v.z + 0.42) : new THREE.Vector3(v.x, v.k === 'kiln' ? 1.2 : 0.55, v.z); // 花の台は、花を隠さないよう手前に
    }
    for (const [id, it] of items) if (!live.has(id)) { scene.remove(it.g); items.delete(id); }
    if (trash.visible) { zone('trash', 2.1, 0, PZ, 0.6, 0.7, 0.75); anchors['drop:trash'] = new THREE.Vector3(2.1, 0.3, PZ); }

    // お客さん
    const n = D.seats(S), alive = new Set();
    for (const c of S.cust) {
      alive.add(c.id);
      let p = people.get(c.id);
      if (!p) { p = { P: mkGuest(c.look), born: t, seed: (c.id * 1.37) % 4 }; p.P.g.userData.src = 'cust:' + c.id; people.set(c.id, p); scene.add(p.P.g); }
      const x = C.seatX(n, c.slot), age = t - p.born; let y = 0.05, s = 1;
      if (age < 0.5) { const a = age / 0.5; y = -0.9 * (1 - a) ** 2 + 0.05; s = 0.8 + 0.2 * a; }
      const r = c.pat / c.patMax, mood = c.mood === 'angry' ? 'angry' : c.mood === 'meh' ? 'meh' : c.mood ? 'happy' : r > 0.5 ? 'ok' : r > 0.25 ? 'meh' : 'bad';
      if (c.leave) { const a = 1 - c.leave / 1.4; y -= Math.max(0, a - 0.4) * 2.2; if (mood === 'happy') y += Math.abs(Math.sin(a * Math.PI * 3)) * 0.12 * (1 - a); } else y += Math.abs(Math.sin(t * 2 + p.seed)) * 0.015;
      p.P.g.position.set(x, y, CZ); p.P.g.scale.setScalar(s * p.P.size); setMood(p.P, mood, t, p.seed);
      if (!c.leave) zone('cust:' + c.id, x, -0.2, CZ + 0.1, 1.0, 1.7, 0.95);
      anchors['cust:' + c.id] = new THREE.Vector3(x, y + 1.5, CZ); anchors['drop:cust:' + c.id] = anchors['src:cust:' + c.id] = new THREE.Vector3(x, y + 0.45, CZ);
    }
    for (const [id, p] of people) if (!alive.has(id)) { scene.remove(p.P.g); people.delete(id); }
    // スタッフが運んでいる物
    const fly = new Set();
    for (const f of S.fly) {
      const c = S.cust.find((x) => x.id === f.cid); if (!c) continue; fly.add(f.id);
      let g = flying.get(f.id); if (!g) { g = mkItem(f.k); g.traverse((m) => (m.castShadow = false)); flying.set(f.id, g); scene.add(g); }
      const a = Math.min(1, f.t / 0.9), e = a * a * (3 - 2 * a), x1 = C.seatX(n, c.slot);
      g.position.set(f.x + (x1 - f.x) * e, 0.05 + 0.45 * e + Math.sin(a * Math.PI) * 0.45, f.z + (CZ + 0.45 - f.z) * e);
    }
    for (const [id, g] of flying) if (!fly.has(id)) { scene.remove(g); flying.delete(id); }

    for (const [id, Z] of zones) {
      if (!Z.used) { Z.box.position.y = -99; Z.mark.visible = false; continue; }
      const on = DR.some((d) => V.can(d.src, id)); Z.mark.visible = on;
      if (on) Z.mark.userData.glow(DR.some((d) => d.over === id), t);
    }
    if (trash.visible) bin.tick(DR, V.can, dt);
    // 持っている物
    const ids = new Set(DR.map((d) => d.id));
    for (const [id, c] of carries) if (!ids.has(id)) { if (c.g) scene.remove(c.g); carries.delete(id); }
    for (const d of DR) {
      const k = D.canDrag(S, d.src) ? D.carry(S, d.src, d.over) : null; let c = carries.get(d.id); if (!c) carries.set(d.id, (c = { g: null, k: null, p: null }));
      if (k && c.k !== k) { if (c.g) scene.remove(c.g); c.g = mkItem(k); c.g.scale.setScalar(D.id === 'flower' || k.startsWith('food') || k.startsWith('dish') ? 1.4 : k.startsWith('book') ? 1.25 : 1.15); scene.add(c.g); c.k = k; }
      if (!c.g) continue;
      setRay(d.x, d.y); const p = new THREE.Vector3(); ray.ray.intersectPlane(plane, p);
      if (overTrash(d, V.can)) besideTrash(p, trash.position);
      else if (d.over && V.can(d.src, d.over) && anchors['drop:' + d.over]) { const a = anchors['drop:' + d.over]; p.lerp(new THREE.Vector3(a.x, Math.max(0.5, a.y + 0.25), a.z), d.holding ? 0.85 : 0.5); }
      if (!c.p) c.p = p.clone(); else c.p.lerp(p, 0.45);
      c.g.position.copy(c.p);
      if (d.holding) { c.g.position.x += Math.sin(t * 9) * 0.02; c.g.position.z += Math.sin(t * 9) * 0.16; c.g.position.y = 0.32; c.g.rotation.set(0, 0, 0); } else c.g.rotation.set(Math.sin(t * 4) * 0.05, 0, Math.sin(t * 3) * 0.05);
    }
    room.tick(C.dayProgress(S));
  }
  // ---------- 当たり判定 ----------
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.65), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();
  let W = 1, H = 1;
  function setRay(x, y) { ndc.set((x / W) * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, cam); }
  const vis = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  function pickAt(x, y) {
    setRay(x, y);
    for (const h of ray.intersectObjects([...items.values()].map((i) => i.g).concat([...people.values()].map((p) => p.P.g)), true)) { if (!vis(h.object)) continue; for (let o = h.object; o; o = o.parent) if (o.userData.src) return o.userData.src; }
    return null;
  }
  function pick(x, y) {
    const hit = pickAt(x, y); if (hit) return hit;
    for (const r of [12, 24]) for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, h = pickAt(x + Math.cos(a) * r, y + Math.sin(a) * r); if (h) return h; }
    return null;
  }
  function zoneAt(x, y, src) {
    setRay(x, y); const out = [];
    const bs = [...zones.values()].filter((z) => z.used).map((z) => z.box); for (const b of bs) b.material.visible = true;
    for (const h of ray.intersectObjects(bs, false)) { const id = h.object.userData.drop; if (id !== src && !out.includes(id)) out.push(id); }
    for (const b of bs) b.material.visible = false;
    return out;
  }
  function project(name) { const a = anchors[name]; if (!a) return null; v3.copy(a).project(cam); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; }
  function resize(w, h) {
    W = w; H = h; renderer.setSize(w, h, false);
    const as = w / h; let hw = 2.42, hh = hw / as; if (hh < 3.7) { hh = 3.7; hw = hh * as; }
    const b = -2.62; Object.assign(cam, { left: -hw, right: hw, bottom: b, top: b + hh * 2 }); cam.updateProjectionMatrix();
  }
  return { sync, pick, zoneAt, project, resize, render: () => renderer.render(scene, cam), destroy: () => { renderer.dispose(); renderer.forceContextLoss?.(); } };
}
