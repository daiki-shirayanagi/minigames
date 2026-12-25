// アラビアの宮殿をテーマにした見た目の部品（テクスチャと形）。すべて canvas / three で生成する。
import * as THREE from 'three';
import { FACES } from './story.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = {
  night: '#0b0a2a', gold: '#f0be4a', goldLight: '#ffe9a3', goldDark: '#a26a14',
  lapis: '#3d1a94', lapisDark: '#210c5a',                   // 筐体
  teal: '#0c7c86', crimson: '#8c1230', inner: '#5c0a26',    // 台のじゅうたん
  pusher: ['#0b4f8a', '#12a3a8', '#0b6f8f'],                // 押し台の上面
  sign: '#a8125f',                                          // 看板と扉
  sky: ['#0a0a34', '#2a1a70', '#8a2f7c', '#f08a4b'], far: '#7c2f66', // ピン盤の空と砂丘
  bg: ['#080724', '#1c1450', '#43205c', '#2a1238'],         // 筐体のうしろ
};
// 今の台の色（physics.js の C と同じく、1度に1台だけ）
export const PAL = { ...BASE };
export function usePalette(pal) { Object.assign(PAL, BASE, pal); }

export function canvasTex(w, draw, { h = w, repeat = null, color = true } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// 星形のパス（n = とがりの数）
export function star(g, cx, cy, r1, r2, n = 5, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = rot + (i * Math.PI) / n;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}
// 三日月のパス。右上が開く
function crescent(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, -0.35, -1.25, false);
  g.arc(x + r * 0.33, y - r * 0.24, r * 0.72, -1.55, 0.05, true);
  g.closePath();
}

// 八芒星と十字を組み合わせたイスラム幾何学タイル（継ぎ目なし）
export function starTile({ bg, fill, inner, line, lw = 7, size = 256 }) {
  return canvasTex(size, (g, s) => {
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const k = Math.SQRT2 / (1 + Math.SQRT2); // 45°ずらした2つの正方形の交点の半径比
    const R = s / 2, r = R * k * 1.307;
    g.lineJoin = 'round';
    const one = (x, y) => {
      star(g, x, y, R, r, 8); g.fillStyle = fill; g.fill();
      g.lineWidth = lw; g.strokeStyle = line; g.stroke();
      star(g, x, y, R * 0.6, r * 0.6, 8); g.fillStyle = inner; g.fill();
      g.lineWidth = lw * 0.5; g.stroke();
      star(g, x, y, R * 0.26, R * 0.12, 8, 0); g.fillStyle = line; g.fill();
    };
    one(s / 2, s / 2);
    // 十字の真ん中の飾り
    for (const [x, y] of [[0, 0], [s, 0], [0, s], [s, s]]) {
      g.fillStyle = line; star(g, x, y, s * 0.12, s * 0.05, 4, 0); g.fill();
    }
  }, { repeat: [1, 1] });
}

// メダルの絵柄: 三日月と星、ふちに粒
export function coinFace(bump) {
  return canvasTex(256, (g, s) => {
    const c = s / 2;
    if (bump) { g.fillStyle = '#777'; } else {
      const grd = g.createRadialGradient(c * 0.8, c * 0.7, 10, c, c, c);
      grd.addColorStop(0, '#fff1b0'); grd.addColorStop(0.55, '#f2c14e'); grd.addColorStop(1, '#b9831d');
      g.fillStyle = grd;
    }
    g.fillRect(0, 0, s, s);
    g.strokeStyle = bump ? '#fff' : '#ffe8a0'; g.lineWidth = 12; g.beginPath(); g.arc(c, c, s * 0.45, 0, 7); g.stroke();
    g.fillStyle = bump ? '#ddd' : '#a5711a';
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      g.beginPath(); g.arc(c + Math.cos(a) * s * 0.375, c + Math.sin(a) * s * 0.375, 5, 0, 7); g.fill();
    }
    g.fillStyle = bump ? '#eee' : '#ffe48a'; g.strokeStyle = bump ? '#333' : '#a06a14'; g.lineWidth = 4;
    crescent(g, c - 8, c + 6, s * 0.25); g.fill(); g.stroke();
    star(g, c + 26, c - 16, s * 0.095, s * 0.04); g.fill(); g.stroke();
  }, { color: !bump });
}

// 玉ねぎ形ドームの輪郭（幅 w = 半径、高さ h）を2Dで描く
function domePath(g, x, y, w, h) {
  g.moveTo(x - w * 0.8, y);
  g.bezierCurveTo(x - w * 1.35, y - h * 0.42, x - w * 0.55, y - h * 0.62, x, y - h);
  g.bezierCurveTo(x + w * 0.55, y - h * 0.62, x + w * 1.35, y - h * 0.42, x + w * 0.8, y);
}
function sky(g, w, h, horizon) {
  const grd = g.createLinearGradient(0, 0, 0, h * horizon);
  [0, 0.45, 0.78, 1].forEach((at, i) => grd.addColorStop(at, PAL.sky[i]));
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 170; i++) {
    g.fillStyle = `rgba(255,246,214,${Math.random() * 0.8})`;
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h * horizon * 0.7, 0.5 + Math.random() * 1.8, 0, 7); g.fill();
  }
}
function palace(g, cx, base, u, color, lit) {
  g.fillStyle = color;
  const tower = (x, w, h) => {
    g.fillRect(x - w / 2, base - h, w, h);
    g.fillRect(x - w * 0.8, base - h, w * 1.6, u * 0.1);
    g.beginPath(); domePath(g, x, base - h, w * 0.72, w * 1.7); g.fill();
    g.fillRect(x - u * 0.02, base - h - w * 2.1, u * 0.04, w * 0.5);
  };
  g.fillRect(cx - u * 2.6, base - u * 0.9, u * 5.2, u * 0.9);
  g.fillRect(cx - u * 1.1, base - u * 1.5, u * 2.2, u * 1.5);
  g.beginPath(); domePath(g, cx, base - u * 1.5, u * 0.95, u * 1.7); g.fill();
  g.fillRect(cx - u * 0.025, base - u * 3.6, u * 0.05, u * 0.5);
  for (const s of [-1, 1]) {
    g.beginPath(); domePath(g, cx + s * u * 1.7, base - u * 0.9, u * 0.45, u * 0.85); g.fill();
    tower(cx + s * u * 2.6, u * 0.36, u * 2.3);
    tower(cx + s * u * 1.2, u * 0.24, u * 1.9);
  }
  g.fillStyle = lit;
  const win = (x, y, w, h) => { g.beginPath(); g.moveTo(x - w, y); g.lineTo(x - w, y - h * 0.6); g.quadraticCurveTo(x - w, y - h * 0.85, x, y - h); g.quadraticCurveTo(x + w, y - h * 0.85, x + w, y - h * 0.6); g.lineTo(x + w, y); g.fill(); };
  // 中央の入口（gatePath）の左右に窓を並べる
  for (const i of [-5, -4, -3, 3, 4, 5]) win(cx + i * u * 0.42, base - u * 0.2, u * 0.09, u * 0.42);
  for (const i of [-1, 0, 1]) win(cx + i * u * 0.6, base - u * 1.28, u * 0.06, u * 0.18);
}
function dunes(g, w, h, y, amp, color, seed) {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / w * 5 + seed) * amp + Math.sin(x / w * 11 + seed * 2) * amp * 0.35);
  g.lineTo(w, h); g.fill();
}

// 城の入口の輪郭。x は中心から、y は敷居からの高さ
export function gatePath(s, half, h, k = 1) {
  const x = half * k;
  s.moveTo(-x, 0); s.lineTo(-x, h * 0.55);
  s.bezierCurveTo(-x, h * 0.82, -x * 0.35, h * 0.88, 0, h * k);
  s.bezierCurveTo(x * 0.35, h * 0.88, x, h * 0.82, x, h * 0.55);
  s.lineTo(x, 0);
}
// 両開きの扉の片側（s = -1 左 / 1 右）。原点は蝶番
export function gateLeaf(s, half, h) {
  const p = new THREE.Shape();
  p.moveTo(0, 0); p.lineTo(-s * half, 0); p.lineTo(-s * half, h);
  p.bezierCurveTo(-s * half * 0.65, h * 0.88, 0, h * 0.82, 0, h * 0.55);
  p.closePath();
  return new THREE.ShapeGeometry(p, 12);
}

// ピン盤の背景: 夜空と宮殿を、金のアーチごしに見る。入口は透明に抜く
//   gate = { half, h, sill } はいずれもテクスチャの px（sill は敷居の y）
export function palaceTex(gate) {
  return canvasTex(1024, (g, w, h) => {
    sky(g, w, h, 0.86);
    const mg = g.createRadialGradient(700, 330, 20, 700, 330, 230);
    mg.addColorStop(0, 'rgba(255,236,180,.55)'); mg.addColorStop(1, 'rgba(255,236,180,0)');
    g.fillStyle = mg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffeebb'; crescent(g, 700, 330, 74); g.fill();
    dunes(g, w, h, 860, 22, PAL.far, 1);
    palace(g, w / 2, gate.sill, 165, '#1b1250', '#ffc65a');
    // アーチの外側（スパンドレル）
    const arch = () => {
      g.moveTo(70, h); g.lineTo(70, 480);
      g.bezierCurveTo(70, 260, 330, 230, w / 2, 70);
      g.bezierCurveTo(w - 330, 230, w - 70, 260, w - 70, 480);
      g.lineTo(w - 70, h);
    };
    g.save();
    g.beginPath(); g.rect(0, 0, w, h); arch(); g.closePath(); g.clip('evenodd');
    g.fillStyle = PAL.lapis; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(240,190,74,.75)'; g.lineWidth = 3;
    for (let y = 0; y <= h; y += 70) for (let x = 0; x <= w; x += 70) {
      star(g, x, y, 35, 25, 8); g.stroke();
      g.fillStyle = 'rgba(240,190,74,.6)'; star(g, x, y, 11, 5, 8); g.fill();
      star(g, x + 35, y + 35, 9, 3.5, 4); g.fill();
    }
    g.restore();
    g.lineJoin = 'round';
    for (const [lw, c] of [[26, PAL.goldDark], [18, PAL.gold], [5, PAL.goldLight]]) { g.beginPath(); arch(); g.lineWidth = lw; g.strokeStyle = c; g.stroke(); }
    // 入口: 金の縁を描いてから中を抜く
    g.translate(w / 2, gate.sill); g.scale(1, -1);
    for (const [lw, c] of [[34, PAL.goldDark], [24, PAL.gold], [8, PAL.goldLight]]) { g.beginPath(); gatePath(g, gate.half, gate.h); g.lineWidth = lw; g.strokeStyle = c; g.stroke(); }
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); gatePath(g, gate.half, gate.h); g.fill(); g.fillRect(-gate.half, -h, gate.half * 2, h + 1);
  });
}

// 筐体のうしろに広がる砂漠の夜（ぼんやり暗め）
export function desertTex() {
  return canvasTex(512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    [0, 0.5, 0.8, 1].forEach((at, i) => grd.addColorStop(at, PAL.bg[i]));
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(255,240,200,${Math.random() * 0.65})`;
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h * 0.75, 0.3 + Math.random() * 0.8, 0, 7); g.fill();
    }
    dunes(g, w, h, 420, 16, '#24103a', 0.5);
    dunes(g, w, h, 462, 14, '#170a2a', 2.4);
  }, { h: 512 });
}

// 金文字の看板（横長）
export function signTex(text, w, h, px) {
  return canvasTex(w, (g) => {
    g.clearRect(0, 0, w, h);
    g.font = `900 ${px}px Georgia, "Times New Roman", serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    try { g.letterSpacing = `${px * 0.06}px`; } catch {}
    const maxW = w * 0.8, tw = g.measureText(text).width, k = Math.min(1, maxW / tw);
    g.translate(w / 2, h / 2); g.scale(k, 1);
    const grd = g.createLinearGradient(0, -px / 2, 0, px / 2);
    grd.addColorStop(0, '#fffbe0'); grd.addColorStop(0.5, '#ffd65a'); grd.addColorStop(1, '#d98f1e');
    g.lineJoin = 'round'; g.lineWidth = px * 0.16; g.strokeStyle = '#4a0d1e'; g.shadowColor = '#ffb52e'; g.shadowBlur = px * 0.3;
    g.strokeText(text, 0, 0); g.shadowBlur = 0; g.fillStyle = grd; g.fillText(text, 0, 0);
    const d = (Math.min(tw, maxW / k) / 2) + px * 0.65;
    for (const s of [-1, 1]) { star(g, s * d, 0, px * 0.32, px * 0.17, 8); g.fill(); }
  }, { h });
}

// ---------- 形 ----------
// 上面のタイルが途切れず続くよう、x / z 座標から UV を作り直す
export function planarUV(mesh, scale) {
  mesh.updateMatrixWorld();
  const p = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    uv.setXY(i, v.x / scale + 0.5, -v.z / scale);
  }
  return mesh;
}
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(28).map((p) => p.set(Math.max(0, p.x), p.y)), seg);

// 玉ねぎ形のドーム（高さ約 1.9、上に飾り玉）
export function onionDome(domeMat, goldMat) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(lathe([[0.42, 0], [0.62, 0.28], [0.6, 0.62], [0.32, 1.0], [0.1, 1.25], [0, 1.5]]), domeMat));
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.14, 48), goldMat);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), goldMat); ball.position.y = 1.52;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.34, 8), goldMat); tip.position.y = 1.76;
  g.add(base, ball, tip);
  return g;
}

// 魔法のランプ
export function magicLamp(goldMat, gemMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0.42, 0], [0.3, 0.1], [0.2, 0.22], [0.72, 0.42], [0.86, 0.62], [0.55, 0.84], [0.28, 0.92]]), goldMat);
  body.scale.x = 1.25;
  const lid = new THREE.Mesh(lathe([[0.36, 0.9], [0.3, 1.02], [0.12, 1.16], [0, 1.22]]), goldMat);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), gemMat); knob.position.y = 1.32;
  const spoutPath = new THREE.CatmullRomCurve3([[-0.75, 0.56], [-1.25, 0.62], [-1.6, 0.86], [-1.95, 1.08]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const spout = new THREE.TubeGeometry(spoutPath, 40, 0.2, 20);
  // 先へ行くほど細くする
  {
    const p = spout.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const u = Math.floor(i / 21) / 40;
      spoutPath.getPointAt(u, c); v.fromBufferAttribute(p, i).sub(c).multiplyScalar(1.25 - u * 0.75).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    spout.computeVertexNormals();
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.07, 14, 48), goldMat); handle.position.set(1.25, 0.72, 0);
  g.add(body, lid, knob, new THREE.Mesh(spout, goldMat), handle);
  g.traverse((o) => { o.castShadow = true; });
  g.userData.tip = new THREE.Vector3(-1.95, 1.12, 0);
  return g;
}

// 上が尖ったアーチ形の看板の板
export function archBoard(w, h, peak, depth) {
  const s = new THREE.Shape(), x = w / 2;
  s.moveTo(-x, 0); s.lineTo(x, 0); s.lineTo(x, h);
  s.bezierCurveTo(x * 0.6, h, x * 0.28, h + peak * 0.25, 0, h + peak);
  s.bezierCurveTo(-x * 0.28, h + peak * 0.25, -x * 0.6, h, -x, h);
  s.closePath();
  const b = 0.05;
  return toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: depth - b, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 48 }), 0.6);
}

// カットした宝石。面ごとに平らに光らせる
export function gemGeometry(r, big) {
  return new THREE.IcosahedronGeometry(r * 1.05, big ? 2 : 1);
}
export function gemMaterial(color, big) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color).multiplyScalar(0.55), emissive: color, emissiveIntensity: big ? 0.3 : 0.24, metalness: 0.55, roughness: 0.12,
    clearcoat: 0.6, clearcoatRoughness: 0.05, envMapIntensity: 1.1, flatShading: true,
  });
}

// 円盤抽選機の盤面: 穴ごとに色分けし、内側に賞の名前を書く。穴は別に黒く抜く
export function discTex(prizes, ring, R, holeR) {
  return canvasTex(1024, (g, w) => {
    const c = w / 2, k = c / R, n = prizes.length, st = (Math.PI * 2) / n;
    g.translate(c, c);
    prizes.forEach((p, i) => {
      // three の上面は z が画面の下向き。角度 i*st がそのまま穴の位置
      g.save(); g.rotate(i * st);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, c, -st / 2, st / 2); g.closePath();
      g.fillStyle = p.c; g.fill(); g.lineWidth = 8; g.strokeStyle = PAL.goldLight; g.stroke();
      g.beginPath(); g.arc(ring * k, 0, (holeR + 0.04) * k, 0, 7); g.fillStyle = PAL.gold; g.fill();
      g.translate((ring - holeR) * 0.7 * k, 0); g.rotate(-Math.PI / 2);
      const t = p.label.replace(/[+枚]/g, '').replace(' JP', '');
      g.font = `900 ${Math.round((t.length < 3 ? 0.34 : /[0-9]/.test(t) ? 0.27 : 0.2) * k)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = 'rgba(20,5,40,.8)'; g.strokeText(t, 0, 0); g.fillStyle = '#fff'; g.fillText(t, 0, 0);
      g.restore();
    });
  });
}
// 輪郭 [x, z] を高さ h の板にする（上面が y = 0）
export function slab(outline, h) {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const b = 0.05; // ふちの丸み
  const g = new THREE.ExtrudeGeometry(s, { depth: h - b * 2, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, b - h, 0);
  return toCreasedNormals(g, 0.6);
}

// チャッカーの目印のさいころ。すごろくの目（story.js の FACES）と同じ数字の面を、箱の6面の順に返す
export const dieMaterials = () => FACES.map((n) => new THREE.MeshStandardMaterial({
  roughness: 0.35,
  map: canvasTex(128, (g, s) => {
    g.fillStyle = '#fff4d8'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#a8125f'; g.font = '900 96px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, s / 2, s / 2 + 6);
  }),
}));
