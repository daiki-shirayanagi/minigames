// ひだまりカフェの 3D 表示（three.js）。形はコードで作り、道具の見た目は Meshy で作ったモデル（models/*.glb）に差しかえる
// ゲームの中身は engine.js。ここは S を見て形・中身・動きを合わせ、ドラッグの「つかむ物」「置く場所」を当たり判定するだけ。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skinClone } from 'three/addons/utils/SkeletonUtils.js';
import * as G from './engine.js';
import { buildRoom, signBoard } from './rooms.js';

// ---------- 材質（トゥーン調） ----------
// 影の段は3つ。段の境目だけ少しぼかして、ギザギザに見えないようにする
const grad = (() => {
  const N = 256, d = new Uint8Array(N * 4), lv = [90, 175, 255], sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < N; i++) { const u = (i + 0.5) / N, w = 0.012, v = lv[0] + (lv[1] - lv[0]) * sm(1 / 3 - w, 1 / 3 + w, u) + (lv[2] - lv[1]) * sm(2 / 3 - w, 2 / 3 + w, u); d.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
// 人と店の正面（Meshy の形）用: 影は1段で、境目を広くぼかす。形のでこぼこが、かくかくした影にならない
const gradSoft = (() => {
  const N = 256, d = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { const u = (i + 0.5) / N, t = Math.min(1, Math.max(0, (u - 0.3) / 0.34)), v = 158 + (255 - 158) * t * t * (3 - 2 * t); d.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
const softMats = new Map();
const soft = (color) => { let m = softMats.get(color); if (!m) softMats.set(color, (m = new THREE.MeshToonMaterial({ color, gradientMap: gradSoft }))); return m; };
// ---------- 描画の細かさ ----------
// 画面の細かさ（3倍まで）にそろえて描き、輪郭はアンチエイリアスでなめらかにする。
// 3倍で描いてコマ落ちが続く端末では、2倍まで少しずつ下げる
const DPR_MAX = 3, DPR_FLOOR = 2;
function mkRenderer(canvas, o = {}) {
  const full = Math.min(DPR_MAX, devicePixelRatio || 1);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power', ...o });
  r.setPixelRatio(full);
  if (full > DPR_FLOOR) {
    let raf, last = 0, n = 0, slow = 0, bad = 0, skip = 90; // はじめの読み込みのあいだは数えない
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      const dt = t - last; last = t;
      if (dt > 250 || skip-- > 0) return; // 裏に回っていたあと・はじめは数えない
      n++; if (dt > 24) slow++;
      if (n < 60) return;
      bad = slow > n * 0.5 ? bad + 1 : 0; n = slow = 0;
      if (bad >= 2) { // 2回つづけて、半分より多いコマが遅い
        const now = r.getPixelRatio(), next = Math.max(DPR_FLOOR, now - 0.5);
        if (next < now) r.setPixelRatio(next); else cancelAnimationFrame(raf);
        bad = 0; skip = 30;
      }
    };
    raf = requestAnimationFrame(tick);
    const dispose = r.dispose.bind(r); r.dispose = () => { cancelAnimationFrame(raf); dispose(); };
  }
  return r;
}
// 影: 細かく、ふちをやわらかく
function softShadow(renderer, sun) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 2.5;
}
const mats = new Map();
function toon(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o }));
  return mats.get(key);
}
// ---------- Meshy のモデル ----------
// 読み込めたら、コードの形（hide で選んだ部品）と同じ大きさ・位置に合わせて差しかえる。
// 粉・炎・液体・カップなど、ゲームで動く部品はコードの形のまま残す。材質はトゥーン調にそろえる
const gltfLoader = new GLTFLoader(); gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const gltfCache = new Map();
const loadModel = (name) => {
  if (!gltfCache.has(name)) gltfCache.set(name, gltfLoader.loadAsync(new URL(`./models/${name}.glb`, import.meta.url).href).then((g) => {
    g.scene.traverse((m) => {
      if (!m.isMesh) return;
      const map = m.material.map; if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
      m.material = new THREE.MeshToonMaterial({ map, gradientMap: grad });
      m.castShadow = m.receiveShadow = true;
    });
    return g.scene;
  }));
  return gltfCache.get(name);
};
// o: B の1つ / opt: { hide(o) 外すコードの部品, parent 付ける先, w|h|d 合わせる寸法（どれか1つ）, at [x, y, z] 底の中心, rotY, after(o, model) }
function applySkin(o, src, opt) {
  const m = src.clone(true); m.rotation.y = opt.rotY || 0; m.updateMatrixWorld(true);
  const mb = new THREE.Box3().setFromObject(m), ms = mb.getSize(new THREE.Vector3());
  const k = opt.w ? opt.w / ms.x : opt.d ? opt.d / ms.z : (opt.h || 0.5) / ms.y;
  if (opt.w && opt.h) m.scale.set(opt.w / ms.x, opt.h / ms.y, opt.d ? opt.d / ms.z : opt.h / ms.y); // 横長に引き伸ばす（業務用の台下機など）
  else m.scale.setScalar(k); m.updateMatrixWorld(true); mb.setFromObject(m);
  const [x, y, z] = opt.at || [0, 0, 0], mc = mb.getCenter(new THREE.Vector3());
  m.position.set(x - mc.x, y - mb.min.y, z - mc.z);
  for (const p of opt.hide(o)) p.removeFromParent();
  (opt.parent ? opt.parent(o) : o.g).add(m);
  m.updateMatrixWorld(true);
  o.skin = m; o.top = new THREE.Box3().setFromObject(m).max.y - o.g.position.y; // 上面の高さ（g の中で）
  opt.after?.(o, m);
}
// ---------- ゴミ箱（ここで離せば捨てられる、という所まで持ってくると蓋が開く） ----------
// モデルは箱と蓋が1つのメッシュなので、ふちのすぐ上の面で三角形を2つに分ける
let trashGeo = null;
function splitTrash(m) {
  let me = null; m.traverse((x) => { if (x.isMesh) me ??= x; });
  if (!trashGeo) {
    const g = me.geometry, P = g.attributes.position, ix = g.index, body = [], lid = [];
    for (let i = 0; i < ix.count; i += 3) {
      const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
      const y = (P.getY(t[0]) + P.getY(t[1]) + P.getY(t[2])) / 3, z = (P.getZ(t[0]) + P.getZ(t[1]) + P.getZ(t[2])) / 3;
      (y > 0.695 + z * 0.09 ? lid : body).push(...t); // 蓋は手前が少し浮いた形なので、面も手前を高くする
    }
    const part = (idx) => { const n = new THREE.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setIndex(idx); return n; };
    trashGeo = [part(body), part(lid)];
  }
  const hinge = new THREE.Group(), lid = new THREE.Mesh(trashGeo[1], me.material);
  lid.castShadow = lid.receiveShadow = true;
  hinge.position.set(0, 0.67, -0.56); lid.position.copy(hinge.position).negate(); hinge.add(lid);
  const under = new THREE.Mesh(geo(THREE.CircleGeometry, 0.53, 28), toon(0xb9ada0)); under.rotation.x = Math.PI / 2 - 0.09; under.position.set(0, 0.03, 0.56); hinge.add(under); // 蓋の裏（モデルの裏は模様が乱れているので隠す）
  const hole = new THREE.Mesh(geo(THREE.CircleGeometry, 0.54, 28), toon(0x2f3338)); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.6;
  me.geometry = trashGeo[0]; me.add(hinge, hole);
  return hinge;
}
// 置ける所の丸: 物を持つと黄色、離せば置ける所まで来ると緑。ふちどりを付けて、台の色にまぎれないようにする
export function mkMark() {
  const mat = (opacity) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false });
  const m = new THREE.Mesh(geo(THREE.CircleGeometry, 0.5, 40), mat(0.4)), rim = new THREE.Mesh(geo(THREE.RingGeometry, 0.455, 0.5, 40), mat(0.9));
  m.rotation.x = -Math.PI / 2; rim.position.z = 0.002; m.add(rim); m.visible = false;
  m.userData.glow = (over, t) => {
    m.material.color.set(over ? 0x7fe0b8 : 0xffe08a); m.material.opacity = (over ? 0.6 : 0.4) + Math.sin(t * 6) * 0.1;
    rim.material.color.set(over ? 0x2fbf8a : 0xffc93a);
  };
  return m;
}
export const overTrash = (d, can) => d.over === 'trash' && (d.dumped || can(d.src, 'trash')); // dumped: ドリッパーの中身を捨てた直後
export const besideTrash = (p, a) => p.lerp(new THREE.Vector3(a.x - 0.55, 0.75, a.z - 0.05), 0.8); // 持っている物はゴミ箱の左上へよけて、開いた蓋を隠さない
export function mkTrash() {
  const b = cyl(0.2, 0.16, 0.42, 0x6e7680); b.position.y = 0.21;
  const l = cyl(0.22, 0.22, 0.05, 0x8a929c); l.position.set(0, 0.02, 0.2); const k = rbox(0.1, 0.04, 0.04, 0.015, 0x8a929c); k.position.set(0, 0.06, 0.2);
  const o = { g: grp(b), hinge: grp(l, k), a: 0, wait: 0 };
  o.hinge.position.set(0, 0.42, -0.2); o.g.add(o.hinge);
  o.onSkin = (m) => { o.hinge = splitTrash(m); };
  // DR: 持っている物 / can(src, id): 置けるか
  o.tick = (DR, can, dt) => {
    const on = DR.some((d) => overTrash(d, can));
    if (on) o.wait = 0.25; else o.wait = DR.length ? 0 : o.wait - dt; // 離したときは、入るのを見せてから閉じる
    o.a += ((on || o.wait > 0 ? 1 : 0) - o.a) * Math.min(1, dt * 16);
    o.hinge.rotation.x = -1.75 * o.a;
    o.g.scale.setScalar(1 + 0.4 * o.a); // 小さくて指に隠れやすいので、開いている間は大きくする
  };
  return o;
}
const allBut = (o, ...keep) => o.g.children.filter((c) => !keep.includes(c));
const glassMat = () => new THREE.MeshToonMaterial({ color: 0xdff1ff, gradientMap: grad, transparent: true, opacity: 0.32, depthWrite: false });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
// 形は同じ寸法なら使い回す（カップやお客さんを作り直すたびに増えて、スマホのメモリを食わないように）
const geos = new Map();
const geo = (C, ...a) => { const k = C.name + a.join(','); let g = geos.get(k); if (!g) geos.set(k, (g = new C(...a))); return g; };
const rbox = (w, h, d, r, c) => mesh(geo(RoundedBoxGeometry, w, h, d, 2, r), typeof c === 'number' ? toon(c) : c);
const cyl = (rt, rb, h, c, seg = 28, open = false) => mesh(geo(THREE.CylinderGeometry, rt, rb, h, seg, 1, open), typeof c === 'number' ? toon(c) : c);
const sph = (r, c, ...a) => mesh(geo(THREE.SphereGeometry, r, 18, 12, ...a), typeof c === 'number' ? toon(c) : c);
const tor = (r, t, c, arc = Math.PI * 2) => mesh(geo(THREE.TorusGeometry, r, t, 8, 22, arc), typeof c === 'number' ? toon(c) : c);
const grp = (...ch) => { const g = new THREE.Group(); for (const c of ch) if (c) g.add(c); return g; };
const hex = (s) => parseInt(s.slice(1), 16);
// 小さい物をつかみやすくする、見えない当たり判定の箱（描画はされるが透明）
const padMat = new THREE.MeshBasicMaterial({ visible: false }); // 描かない（当たり判定だけ）
const pad = (w, h, d, y = h / 2) => { const m = new THREE.Mesh(geo(THREE.BoxGeometry, w, h, d), padMat); m.position.y = y; return m; };

// ---------- カップ（受け渡し台・持ち運び） ----------
const LIQ = { hot: 0x5a3420, latte: 0xc9a077, mocha: 0x7a472b, shotChoco: 0x4a2614, shot: 0x6b3b1e };
export function mkCup(k) {
  const g = new THREE.Group();
  if (k === 'cake') {
    const plate = cyl(0.17, 0.15, 0.02, 0xffffff); plate.position.y = 0.01; g.add(plate);
    const w = mesh(geo(THREE.CylinderGeometry, 0.17, 0.17, 0.12, 16, 1, false, 0, Math.PI / 3), toon(0xf6d9a6), 0, 0.08, 0); w.rotation.y = -Math.PI / 6 + Math.PI / 2; w.position.x = -0.08;
    const cr = mesh(geo(THREE.CylinderGeometry, 0.17, 0.17, 0.03, 16, 1, false, 0, Math.PI / 3), toon(0xffffff), 0, 0.155, 0); cr.rotation.y = w.rotation.y; cr.position.x = w.position.x;
    g.add(w, cr, sph(0.035, 0xff4d5e)); g.children[3].position.set(0, 0.2, 0);
    return g;
  }
  if (k === 'toast' || k === 'breadP' || k === 'sand') { // お皿の上のパン・トースト・サンドイッチ
    g.add(cyl(0.17, 0.15, 0.02, 0xffffff).translateY(0.01));
    const slice = (y, crust, crumb) => { const a = rbox(0.24, 0.05, 0.2, 0.02, crust); a.position.y = y; const b = rbox(0.2, 0.02, 0.16, 0.008, crumb); b.position.y = y + 0.02; g.add(a, b); };
    if (k === 'toast') { slice(0.05, 0xb8702c, 0xe8a850); const bt = rbox(0.07, 0.03, 0.07, 0.01, 0xffe45c); bt.position.set(0.01, 0.095, 0); bt.rotation.y = 0.4; g.add(bt); }
    if (k === 'breadP') slice(0.05, 0xc98a4a, 0xfff3dc);
    if (k === 'sand') {
      for (const [x, z] of [[-0.055, 0.02], [0.065, -0.02]]) {
        const h = new THREE.Group(), tri = (y, h1, c, sc = 1) => { const t = cyl(0.12 * sc, 0.12 * sc, h1, c, 3); t.position.y = y; h.add(t); };
        tri(0.04, 0.03, 0xfff3dc); tri(0.062, 0.016, 0x7ec850, 1.12); tri(0.08, 0.02, 0xe8483a, 1.02); tri(0.098, 0.016, 0xffd75a, 1.08); tri(0.12, 0.03, 0xfff3dc);
        h.position.set(x, 0, z); h.rotation.y = x > 0 ? Math.PI : 0; g.add(h);
      }
    }
    return g;
  }
  if (['shotIce', 'milkIce', 'chocoIce', 'shotChocoIce', 'milkChocoIce'].includes(k)) {
    // 氷のグラス（空のグラスと同じ見た目）の底から、チョコ・エスプレッソ・泡ミルクが重なっている
    const eg = mkEmptyCup('glassIce'); eg.userData.setFill = null;
    let y = 0.005;
    const layer = (h, c, op = 0.92) => { const m = cyl(0.098, 0.098, h, toon(c, { transparent: true, opacity: op }), 24); m.position.y = y + h / 2; m.castShadow = false; eg.add(m); y += h; };
    if (/choco/i.test(k)) layer(0.035, 0x2e140a, 0.95);
    if (k.startsWith('shot')) { layer(0.06, 0x3a1d0e); const crema = cyl(0.099, 0.099, 0.006, 0xb97838, 24); crema.position.y = y; eg.add(crema); }
    if (k.startsWith('milk')) { layer(0.11, k.includes('Choco') ? 0xd9c2a8 : 0xf6efe4, 0.9); const foam = cyl(0.104, 0.104, 0.04, 0xfffbf4, 24); foam.position.y = y + 0.015; eg.add(foam); }
    return eg;
  }
  if (k === 'iced' || k === 'ilatte' || k === 'imocha') {
    const gl = cyl(0.12, 0.1, 0.28, glassMat(), 24, true); gl.position.y = 0.14; gl.castShadow = false;
    const half = k === 'shotIce' || k === 'milkIce'; // 途中（エスプレッソかミルクだけ）
    const fill = k === 'shotIce' ? 0.08 : k === 'milkIce' ? 0.15 : 0.24;
    if (k === 'ilatte' || k === 'imocha') {
      const mo = k === 'imocha';
      if (mo) g.add(cyl(0.1, 0.095, 0.03, 0x2e140a).translateY(0.02)); // 底にチョコ
      g.add(cyl(0.105, 0.095, mo ? 0.14 : 0.17, mo ? 0xc79a76 : 0xefe1cc).translateY(mo ? 0.105 : 0.09));
      g.add(cyl(0.11, 0.105, 0.06, mo ? 0x5a2e15 : 0x8a5330).translateY(0.21));
    } else g.add(cyl(0.1, 0.095, fill, k === 'milkIce' ? 0xf4ede2 : 0x4a2716).translateY(fill / 2 + 0.005));
    const ice = toon(0xffffff, { transparent: true, opacity: 0.75 });
    for (const [x, y, z] of [[-0.03, 0.16, 0.03], [0.04, 0.2, -0.02], [0, 0.24, 0.04]]) { const c = rbox(0.07, 0.07, 0.07, 0.015, ice); c.position.set(x, half ? y - 0.04 : y, z); c.rotation.set(x * 9, y * 5, 0.3); g.add(c); }
    if (!half) { const st = cyl(0.012, 0.012, 0.34, 0xff7a59, 8); st.position.set(0.04, 0.3, 0); st.rotation.z = -0.25; g.add(st); }
    g.add(gl);
    return g;
  }
  if (k === 'shot') { // デミタス（口が開いていて、上からクレマが見える）
    g.add(cyl(0.13, 0.12, 0.015, 0xf2ece4).translateY(0.008));
    g.add(cyl(0.08, 0.06, 0.09, toon(0xffffff, { side: THREE.DoubleSide }), 24, true).translateY(0.06));
    g.add(cyl(0.074, 0.062, 0.07, LIQ.shot).translateY(0.05));
    g.add(cyl(0.075, 0.075, 0.006, 0xc4864a).translateY(0.088));
    const h = tor(0.025, 0.008, 0xffffff); h.position.set(0.085, 0.065, 0); g.add(h);
    return g;
  }
  if (k === 'cup' || k === 'glass' || k === 'glassIce') return mkEmptyCup(k);
  // マグ（口が開いていて、縁の少し下までコーヒーが入っている）
  g.add(cyl(0.13, 0.11, 0.2, toon(0xffffff, { side: THREE.DoubleSide }), 28, true).translateY(0.1));
  g.add(cyl(0.11, 0.11, 0.02, 0xf1ebe2).translateY(0.01));
  const rim = tor(0.13, 0.008, 0xffffff); rim.rotation.x = Math.PI / 2; rim.position.y = 0.2; g.add(rim);
  const h = tor(0.05, 0.015, 0xffffff); h.position.set(0.13, 0.1, 0); g.add(h);
  if (k === 'capBase') { g.add(cyl(0.116, 0.11, 0.08, 0x3a1d0e).translateY(0.06)); g.add(cyl(0.117, 0.117, 0.005, 0xb97838).translateY(0.101)); return g; } // カプチーノの途中: エスプレッソ
  if (k === 'cupChoco' || k === 'mochaBase') { // モカの途中: 底にチョコ / その上にエスプレッソ
    g.add(cyl(0.111, 0.11, 0.04, 0x2e140a).translateY(0.04));
    if (k === 'mochaBase') { g.add(cyl(0.118, 0.111, 0.07, 0x3a1d0e).translateY(0.095)); g.add(cyl(0.119, 0.119, 0.005, 0xb97838).translateY(0.131)); }
    return g;
  }
  g.add(cyl(0.125, 0.11, 0.16, LIQ[k] || LIQ.hot).translateY(0.1)); // 中身（上面が 0.18）
  g.add(cyl(0.124, 0.124, 0.004, k === 'hot' ? 0x8a5530 : LIQ[k]).translateY(0.181)); // 表面
  if (k === 'latte' || k === 'mocha') {
    g.add(cyl(0.1, 0.1, 0.008, 0xfbf3e6).translateY(0.186));
    const hc = k === 'mocha' ? 0x7a472b : 0xc9a077;
    for (const x of [-0.018, 0.018]) { const b = sph(0.025, hc); b.position.set(x, 0.19, -0.005); b.scale.set(1, 0.2, 1); g.add(b); }
    const tip = sph(0.025, hc); tip.position.set(0, 0.19, 0.025); tip.scale.set(0.8, 0.2, 1); g.add(tip);
  }
  return g;
}

// 受け渡し台に置いた空のカップ。中が見えるマグで、注いでいる間はコーヒーが底から溜まる
// グラス（glass）に氷を入れると glassIce。そこへ熱いコーヒーを注ぐとアイスコーヒー
function mkEmptyCup(kind = 'cup') {
  const g = new THREE.Group();
  const isGlass = kind === 'glass' || kind === 'glassIce', hasIce = kind === 'glassIce';
  const white = toon(0xffffff, { side: THREE.DoubleSide });
  const mug = new THREE.Group();
  mug.add(cyl(0.13, 0.11, 0.2, white, 28, true).translateY(0.1));
  mug.add(cyl(0.11, 0.11, 0.02, 0xf1ebe2).translateY(0.01));
  const hd = tor(0.05, 0.015, 0xffffff); hd.position.set(0.13, 0.1, 0); mug.add(hd);
  const rim = tor(0.13, 0.008, 0xffffff); rim.rotation.x = Math.PI / 2; rim.position.y = 0.2; mug.add(rim);
  const glass = new THREE.Group(); glass.visible = isGlass; mug.visible = !isGlass;
  const gl = cyl(0.12, 0.1, 0.28, glassMat(), 24, true); gl.position.y = 0.14; gl.castShadow = false;
  const im = toon(0xffffff, { transparent: true, opacity: 0.8 });
  const ice = new THREE.Group(); ice.visible = hasIce;
  for (const [x, y, z] of [[-0.03, 0.05, 0.03], [0.04, 0.09, -0.02], [0, 0.14, 0.04], [-0.04, 0.19, -0.03]]) { const c = rbox(0.07, 0.07, 0.07, 0.015, im); c.position.set(x, y, z); c.rotation.set(x * 9, y * 5, 0.3); ice.add(c); }
  const gb = cyl(0.1, 0.1, 0.012, toon(0xcfe9f5, { transparent: true, opacity: 0.6 })); gb.position.y = 0.006;
  const grim = tor(0.12, 0.007, toon(0xe8f6ff, { transparent: true, opacity: 0.9 })); grim.rotation.x = Math.PI / 2; grim.position.y = 0.28;
  gl.material = toon(0xdff1ff, { transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  glass.add(ice, gb, gl, grim);
  // 溜まっていくコーヒー（高さ 1 の円柱を縦に縮めて使う）
  const fill = cyl(1, 1, 1, LIQ.hot, 24); fill.castShadow = false; fill.visible = false;
  const top = cyl(1, 1, 0.004, 0x8a5530, 24); top.visible = false; // 表面の泡の明るい輪
  g.add(mug, glass, fill, top);
  g.userData.setFill = (r, kind) => {
    const iced = kind === 'iced';
    mug.visible = !isGlass; glass.visible = isGlass; ice.visible = hasIce;
    fill.visible = top.visible = r > 0.01;
    if (!fill.visible) return;
    const H = iced ? 0.25 : 0.17, y0 = iced ? 0.005 : 0.02, h = Math.max(0.004, H * r);
    const rad = iced ? 0.1 + 0.018 * (h / 0.28) : 0.11 + 0.018 * (h / 0.2) - 0.004;
    fill.scale.set(rad, h, rad); fill.position.y = y0 + h / 2;
    top.scale.set(rad * 0.98, 1, rad * 0.98); top.position.y = y0 + h + 0.002;
    fill.material = toon(iced ? 0x3b2012 : 0x5a3420, iced ? { transparent: true, opacity: 0.85 } : {});
    top.material = toon(iced ? 0x5a3420 : 0x9a6238);
  };
  return g;
}

// 氷をすくうスコップ（full: 氷を3つのせる）
function mkIceScoop(full) {
  const g = new THREE.Group();
  const bowl = sph(0.1, toon(0xf4f7f9, { side: THREE.DoubleSide }), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); bowl.scale.set(1.3, 0.8, 1); bowl.position.y = 0.08; g.add(bowl);
  const h = rbox(0.26, 0.04, 0.06, 0.02, 0xf4f7f9); h.position.set(0.24, 0.1, 0); h.rotation.z = 0.2; g.add(h);
  const hole = tor(0.016, 0.006, 0xc9d2d8); hole.rotation.x = Math.PI / 2; hole.position.set(0.31, 0.125, 0); g.add(hole);
  if (full) {
    const im = toon(0xb8e6ff, { transparent: true, opacity: 0.92 });
    for (const [i, [x, y, z]] of [[-0.03, 0.1, 0.02], [0.05, 0.1, -0.03], [0.01, 0.17, 0.0]].entries()) { const c = rbox(0.09, 0.09, 0.09, 0.02, im); c.position.set(x, y, z); c.rotation.set(i, i * 1.7, 0.3); g.add(c); }
  }
  return g;
}

// 豆をすくう計量スプーン（full: 豆を山盛りに）
function mkScoop(full) {
  const g = new THREE.Group();
  const bowl = sph(0.13, toon(0xc9cdd2, { side: THREE.DoubleSide }), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); bowl.position.y = 0.13; g.add(bowl);
  const rim = tor(0.13, 0.012, 0xb4b9bf); rim.rotation.x = Math.PI / 2; rim.position.y = 0.13; g.add(rim);
  const h = rbox(0.3, 0.035, 0.06, 0.015, 0xb4b9bf); h.position.set(0.27, 0.16, 0); h.rotation.z = 0.25; g.add(h);
  if (full) {
    const heap = sph(0.12, 0x4a2816); heap.scale.y = 0.5; heap.position.y = 0.13; g.add(heap);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.03 + (i % 3) * 0.03;
      const b = sph(0.032, i % 2 ? 0x5a3218 : 0x6b3b1e); b.scale.set(1, 0.6, 0.75);
      b.position.set(Math.cos(a) * r, 0.17 + (0.09 - r) * 0.5, Math.sin(a) * r); b.rotation.set(a, a * 0.7, 0); g.add(b);
    }
  }
  return g;
}

// ---------- 人（ちびキャラ） ----------
// 髪・服・小物は Meshy のパーツ（灰色で作って、人ごとの色をかける）。読み込むまでは手作りの形
// 置き方: w|h で大きさ、x/y/z と ay（'min' | 'max' | 'c'）・az（'max' | 'c'）で位置、rx/rz で傾き、sy で縦だけ縮める
const HAIR_PART = {
  short: { w: 0.86, y: 0.46, ay: 'max', z: -0.03 },
  bob: { w: 0.87, y: 0.45, sy: 0.9, ay: 'max', z: -0.02 },
  long: { w: 0.94, y: 0.45, ay: 'max', z: -0.02 },
};
const ACC_PART = {
  glasses: { w: 0.54, y: -0.065, ay: 'c', z: 0.4, az: 'max' },
  beret: { w: 0.94, y: 0.13, ay: 'min', x: -0.03, z: -0.03, rz: 0.17 },
  cap: { w: 0.9, y: -0.03, sy: 0.85, ay: 'min', z: 0.17, rx: -0.06 },
  ribbon: { w: 0.3, y: 0.32, ay: 'c', x: 0.2, z: 0.08, rz: -0.35, fixed: true },
  toque: { w: 0.84, y: 0.31, sy: 0.3, ay: 'min', fixed: true },
};
const partCache = new Map();
const getPart = (name) => {
  let e = partCache.get(name);
  if (!e) { e = { src: null }; e.p = loadModel(name).then((s) => (e.src = s), () => null); partCache.set(name, e); }
  return e;
};
// 小物: 灰色の所にだけ色をのせる
const tintCache = new Map();
function tintMat(map, color) {
  const k = `${map?.uuid}|${color}`;
  let m = tintCache.get(k);
  if (!m) {
    m = new THREE.MeshToonMaterial({ map, gradientMap: gradSoft });
    const tint = new THREE.Color(color);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTint = { value: tint };
      sh.fragmentShader = 'uniform vec3 uTint;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 t = diffuseColor.rgb; float mx = max(t.r, max(t.g, t.b)), mn = min(t.r, min(t.g, t.b));
          float w = smoothstep(0.16, 0.05, mx - mn);
          diffuseColor.rgb = mix(t, min(t / max(0.42, mx) * 0.95, vec3(1.2)) * uTint, w); }`);
    };
    m.customProgramCacheKey = () => 'tint';
    tintCache.set(k, m);
  }
  return m;
}
// メガネ: レンズ（明るい所）は抜いて、目が見えるように
let rim = null;
function rimMat(map) {
  if (!rim) { rim = new THREE.MeshToonMaterial({ map, gradientMap: grad, side: THREE.DoubleSide }); rim.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) > 0.14) discard;'); }; rim.customProgramCacheKey = () => 'rim'; }
  return rim;
}
// 体と髪: 画像の緑は肌の色、赤紫は服（髪）の色に置きかえる。明るさはそのまま残る
function dyeMat(map, color, skin) {
  if (!map) return toon(hex(color), { side: THREE.DoubleSide });
  const k = `dye|${map.uuid}|${color}|${skin}`;
  let m = tintCache.get(k);
  if (!m) {
    m = new THREE.MeshToonMaterial({ map, gradientMap: gradSoft, side: THREE.DoubleSide });
    const uC = { value: new THREE.Color(color) }, uS = { value: new THREE.Color(skin || color) };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uC, uS });
      sh.fragmentShader = 'uniform vec3 uC, uS;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 t = diffuseColor.rgb; float s = max(0.0, t.g - max(t.r, t.b)), c = max(0.0, min(t.r, t.b) - t.g);
          // 画像のむら（すじ・ざらつき）は消して、色をそろえる。ふちだけは元のなめらかさを残す
          ${skin ? `float ws = smoothstep(0.08, 0.3, s), wc = smoothstep(0.08, 0.3, c);
          vec3 rest = (t - vec3(c, s, c)) * (1.0 - 0.8 * max(ws, wc));
          diffuseColor.rgb = rest + mix(s, 1.0, ws) * uS + mix(c, mix(c, 0.84, 0.8), wc) * 1.25 * uC;` : 'diffuseColor.rgb = mix(max(t.r, t.b), 0.8, 0.55) * 1.25 * uC;'} }`);
    };
    m.customProgramCacheKey = () => (skin ? 'dye2' : 'dyeHair2');
    tintCache.set(k, m);
  }
  return m;
}
function onPart(name, f) { const e = getPart(name); if (e.src) f(e.src); else e.p.then((s) => s && f(s)); }
function wear(parent, old, name, o, mat) {
  onPart(name, (src) => {
    const m = src.clone(true);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
    const k = o.w ? o.w / s.x : o.h / s.y;
    m.scale.set(k, k * (o.sy || 1), k); m.updateMatrixWorld(true); b.setFromObject(m);
    const c = b.getCenter(new THREE.Vector3());
    const y = o.ay === 'c' ? c.y : o.ay === 'min' ? b.min.y : b.max.y;
    const z = o.az === 'max' ? b.max.z : c.z;
    m.position.set((o.x || 0) - c.x, (o.y ?? 0) - y, (o.z || 0) - z);
    m.traverse((c) => { if (!c.isMesh) return; c.castShadow = c.receiveShadow = false; if (!o.fixed) c.material = mat(c.material.map); });
    for (const p of old) p.removeFromParent();
    parent.add(m);
  });
}
// 頭に沿って作る髪（くせ毛・ツンツン）。モデルだと前髪がおでこに埋まるので、生えぎわより上にだけ並べる。
// hat: かぶり物の下になる高さ（それより上の毛は出さない） / phones: ヘッドホンのバンドが通る所の毛をよける
const hairGeos = new Map();
function hairGeo(style, hat, phones) {
  const k = style + hat + phones;
  if (hairGeos.has(k)) return hairGeos.get(k);
  const curly = style === 'curly', N = curly ? 76 : 58, parts = [], up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, q = Math.sqrt(1 - y * y), a = i * 2.39996;
    const n = new THREE.Vector3(q * Math.cos(a), y, q * Math.sin(a));
    const line = n.z > 0 ? 0.12 + 0.4 * THREE.MathUtils.smoothstep(n.z, 0.3, 0.85) : Math.max(-0.62, 0.12 + n.z * 1.9); // 生えぎわ: 前は高く、耳の上を通って、後ろは首まで
    if (n.x < 0 || n.y < line || n.y * 0.38 > (curly ? hat : hat - 0.13) || (phones && !curly && Math.abs(n.z) < 0.19)) continue;
    const at = n.clone().multiply(new THREE.Vector3(0.355, 0.385, 0.36)), v = 0.5 + 0.5 * Math.sin(i * 12.9);
    let g;
    if (curly) { g = new THREE.SphereGeometry(0.098 + 0.024 * v, 10, 8); g.translate(at.x, at.y, at.z); } else {
      const h = (n.y < 0 ? 0.2 : 0.23) + 0.09 * v, dir = n.clone().multiplyScalar(n.y < 0 ? 0.6 : 0.8).add(new THREE.Vector3(0, n.y < 0 ? -0.45 : 0.45, 0)).normalize();
      g = new THREE.ConeGeometry(0.14, h, 8, 1); g.translate(0, h * 0.2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)); g.translate(at.x, at.y, at.z);
    }
    parts.push(g);
  }
  for (const p of [...parts]) { // 右半分を左へ写して、左右対称に
    const m = p.clone().scale(-1, 1, 1), ix = m.index.array; for (let j = 0; j < ix.length; j += 3) [ix[j], ix[j + 1]] = [ix[j + 1], ix[j]]; parts.push(m);
  }
  const g = mergeGeometries(parts); hairGeos.set(k, g);
  return g;
}
const BAND = { spiky: 0.45, curly: 0.53 }; // ヘッドホンのバンドの高さ（髪の上に乗るように）
function mkPhones(style) {
  const g = new THREE.Group(), top = BAND[style] || 0.485, x = style === 'curly' ? 0.43 : 0.405;
  const band = tor(1, 0.06, 0x5b606b, Math.PI); band.scale.set(x, top + 0.04, 0.9); band.position.y = -0.04; g.add(band);
  for (const s of [-1, 1]) {
    const cup = sph(0.15, 0xe0892f); cup.scale.set(0.5, 1.05, 0.9); cup.position.set(s * (x + 0.012), -0.085, 0);
    const padd = sph(0.14, 0x3a3d45); padd.scale.set(0.45, 1, 0.86); padd.position.set(s * (x - 0.04), -0.085, 0); g.add(cup, padd);
  }
  return g;
}
// 人物。体（服ごとに1つのモデル。首から足先までつながっていて、肩と脚の付け根で動く）＋頭＋髪＋小物。
// g の原点は胸のあたりで、足の裏は y = -FOOT。頭の中は、頭の幅を 0.7 とした大きさで組み、HEAD 倍して体にのせる
export const FOOT = 0.92;
// 店の中のお客さん: 上から見下ろすカメラだと縦に縮んで太って見えるので、体ごとカメラのほうへ倒して、ほぼ正面から見せる
export function mkGuest(look) { const P = mkPerson(look); P.tilt = 0.06; P.size = 1.02; P.g.rotation.x = -0.76; P.g.traverse((m) => (m.castShadow = false)); return P; }
const BODY = 1.28, HEAD = 0.55;
const HEAD_K = 0.467, HEAD_Y = 0.12; // 頭のモデルの倍率と、中心の高さ
export function mkPerson(L, shadow = false) { // shadow: 地面に影を落とす（通り） / L.plain: 髪を1色で塗る（後ろから近くで見ると、画像のつなぎ目が見えるので）
  const g = new THREE.Group(), skin = soft(hex(L.skin)), hair = soft(hex(L.hair));
  const P = { g, bones: null, step: null };
  // 体（読み込めるまでは、簡単な形で立っている）
  const torso = new THREE.Group(); torso.position.y = -FOOT; torso.scale.setScalar(BODY * (L.kid ? 0.86 : 1)); g.add(torso);
  const stub = mesh(geo(THREE.CapsuleGeometry, 0.17, 0.55, 6, 16), toon(hex(L.top === 'chef' ? '#fbfbf8' : L.color)), 0, 0.5, 0); torso.add(stub);
  onPart('body_' + L.top, (src) => {
    const m = skinClone(src);
    P.bones = {};
    m.traverse((o) => { if (o.isBone) { P.bones[o.name] = o; } if (o.isMesh) { o.material = dyeMat(o.material.map, L.color, L.skin); o.castShadow = shadow; o.receiveShadow = false; o.frustumCulled = false; } });
    stub.removeFromParent(); torso.add(m);
  });
  const head = new THREE.Group(); head.position.y = 1.135; head.scale.setScalar(HEAD * (L.kid ? 1.1 : 1)); torso.add(head);
  const face = sph(0.36, skin); head.add(face);
  onPart('head', (src) => { const m = src.clone(true); m.scale.setScalar(HEAD_K); m.position.y = -HEAD_Y * HEAD_K; m.traverse((o) => { if (o.isMesh) { o.material = skin; o.castShadow = shadow; o.receiveShadow = false; } }); face.removeFromParent(); head.add(m); });
  // 髪
  if (L.style === 'bald') {
    for (const s of [-1, 1]) for (const [y, z, r] of [[0.1, 0.02, 0.085], [0.02, -0.08, 0.1], [0.12, -0.1, 0.1], [-0.05, -0.18, 0.1], [0.08, -0.2, 0.09]]) { const t = sph(r, hair); t.position.set((0.345 + z * 0.1) * s, y, z); t.scale.set(0.8, 1.1, 1.1); head.add(t); }
  } else {
    const cap = sph(0.375, hair, 0, Math.PI * 2, 0, Math.PI * 0.5); cap.rotation.x = -0.5; cap.scale.set(1.02, 1.08, 1.03); head.add(cap); // 髪のすき間から地肌が見えないよう、下に残しておく
    const hat = { cap: 0.1, beret: 0.2, toque: 0.3 }[L.acc] ?? 9;
    if (L.style === 'curly' || L.style === 'spiky') { const m = mesh(hairGeo(L.style, hat, L.acc === 'phones'), hair); m.castShadow = m.receiveShadow = false; head.add(m); }
    else {
      const st = L.style === 'pony' || L.style === 'bun' ? 'short' : L.style; wear(head, [], 'hair_' + st, HAIR_PART[st], (map) => (L.plain ? toon(hex(L.hair), { side: THREE.DoubleSide }) : dyeMat(map, L.hair)));
      // 髪のモデルが届かない所を、頭に沿った髪でうめる
      const fill = (...a) => { const n = sph(0.4, hair, ...a); n.castShadow = n.receiveShadow = false; head.add(n); return n; };
      if (st === 'short') fill(Math.PI * 1.5 - 1.45, 2.9, 0.5, 1.55).scale.set(1.09, 1.02, 1.15); // えり足: 後ろ頭が、へこんだ板のように見えない
      if (st === 'long') fill(Math.PI / 2 + 0.82, Math.PI * 2 - 1.64, 0.95, 1.45).scale.set(1.1, 1.2, 1.04); // 横の毛束のすき間から、ほおや耳がすじになって見えない
      if (st === 'long') fill(Math.PI / 2 - 0.9, 1.8, 0.5, 0.82).scale.set(0.97, 1, 0.955); // 前髪: モデルのふちががたつくので、まっすぐ切りそろえた形でおおう
    }
    if (L.style === 'bun' && hat > 1) { // 上でまとめたおだんご
      const b = sph(0.15, hair); b.position.set(0, 0.55, -0.06); b.scale.y = 0.92; const tie = tor(0.1, 0.022, hair); tie.rotation.x = Math.PI / 2; tie.position.set(0, 0.455, -0.05); head.add(b, tie);
    }
    if (L.style === 'pony') { // 横うしろで結んだ髪（正面からも見えるように）
      const tie = tor(0.06, 0.025, 0xd95d5d); tie.position.set(0, 0.1, -0.42); const tail = new THREE.Group(); tail.rotation.y = -0.85; head.add(tail); tail.add(tie);
      for (const [y, z, q] of [[0.1, -0.48, 0.09], [0.04, -0.56, 0.115], [-0.07, -0.6, 0.12], [-0.18, -0.59, 0.1], [-0.27, -0.56, 0.07]]) { const b = sph(q, hair); b.position.set(0, y, z); b.scale.y = 1.2; tail.add(b); }
    }
  }
  if (L.beard) for (const [x, y, z, sx, sy, r] of [[0, -0.34, 0.2, 1.5, 0.9, 0.12], [-0.17, -0.28, 0.17, 0.9, 1.2, 0.1], [0.17, -0.28, 0.17, 0.9, 1.2, 0.1], [-0.055, -0.19, 0.335, 1.6, 0.7, 0.042], [0.055, -0.19, 0.335, 1.6, 0.7, 0.042]]) { const b = sph(r, hair); b.position.set(x, y, z); b.scale.set(sx, sy, 1); b.rotation.z = r < 0.05 ? -Math.sign(x) * 0.35 : 0; head.add(b); }
  // 顔（頭のモデルは目と口のない形。表情はここで動かす）
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = sph(0.043, 0x2b1d16); e.position.set(0.135 * s, -0.065, 0.32); e.scale.set(1, 1.3, 0.5); head.add(e); eyes.push(e);
    const hl = sph(0.014, 0xffffff); hl.position.set(0.135 * s + 0.014, -0.043, 0.343); head.add(hl); e.userData.hl = hl;
  }
  const blush = [];
  for (const s of [-1, 1]) { const b = mesh(geo(THREE.CircleGeometry, 0.052, 16), toon(0xff7b7b, { transparent: true, opacity: 0.4 })); b.position.set(0.225 * s, -0.16, 0.305); b.rotation.y = 0.6 * s; head.add(b); blush.push(b); }
  const mouth = tor(0.04, 0.011, 0x7a3a2c, Math.PI); mouth.position.set(0, MOUTH_Y, 0.335); mouth.rotation.z = Math.PI; head.add(mouth);
  const brows = [];
  for (const s of [-1, 1]) { const b = rbox(0.09, 0.02, 0.02, 0.008, 0x2b1d16); b.position.set(0.135 * s, 0.04, 0.34); head.add(b); brows.push(b); }
  const sweat = sph(0.04, 0x7cc4ff); sweat.scale.set(0.8, 1.2, 0.8); sweat.position.set(0.36, 0.14, 0.2); head.add(sweat);
  if (L.acc === 'phones') head.add(mkPhones(L.style));
  if (ACC_PART[L.acc]) wear(head, [], 'acc_' + L.acc, ACC_PART[L.acc], (map) => L.acc === 'glasses' ? rimMat(map) : tintMat(map, L.acc === 'beret' ? L.beretColor || '#3d405b' : L.capColor || L.color));
  return Object.assign(P, { head, eyes, mouth, brows, sweat, blush });
}
const MOUTH_Y = -0.225;
// 手足: 立っているとき・歩くとき（step は歩きの位相）。よろこぶと両手を上げる
function pose(P, mood, t, seed) {
  const b = P.bones; if (!b) return;
  const w = P.step, up = mood === 'happy' ? 1 : 0; P.up = (P.up ?? up) + (up - (P.up ?? up)) * 0.12;
  const sw = w == null ? 0 : Math.sin(w) * 0.55, br = Math.sin(t * 1.8 + seed) * 0.03, wave = P.up * (P.calm ? 0.25 : 1);
  for (const [k, s] of [['armL', 1], ['armR', -1]]) { b[k].rotation.z = s * (-0.45 + br + wave * (0.95 + Math.sin(t * 7 + seed) * 0.12)); b[k].rotation.x = -sw * s - wave * 0.5 - (mood === 'angry' ? 0.5 : 0); }
  b.legL.rotation.x = sw; b.legR.rotation.x = -sw;
}
export function setMood(P, mood, t, seed) {
  const blink = (t * 0.9 + seed) % 4.2 < 0.12;
  const happy = mood === 'happy';
  for (const e of P.eyes) { e.scale.y = happy ? 0.35 : blink ? 0.15 : 1.3; e.userData.hl.visible = !happy && !blink; }
  P.mouth.rotation.z = happy || mood === 'ok' ? Math.PI : 0;
  P.mouth.scale.set(happy ? 1.5 : mood === 'meh' ? 0.8 : 1, happy ? 1.4 : mood === 'meh' ? 0.2 : 1, 1);
  P.mouth.position.y = MOUTH_Y - (mood === 'bad' || mood === 'angry' ? 0.03 : 0);
  for (const [i, b] of P.brows.entries()) { b.visible = mood === 'angry' || mood === 'bad'; b.rotation.z = (mood === 'angry' ? 0.45 : -0.3) * (i ? -1 : 1); }
  P.sweat.visible = mood === 'bad';
  if (P.sweat.visible) P.sweat.position.y = 0.14 - ((t * 0.8) % 1) * 0.12;
  for (const b of P.blush) b.material = toon(mood === 'angry' ? 0xff3b3b : 0xff7b7b, { transparent: true, opacity: happy || mood === 'angry' ? 0.75 : 0.4 });
  P.head.rotation.x = -(P.tilt || 0);
  P.head.rotation.z = mood === 'angry' ? Math.sin(t * 40) * 0.06 : mood === 'bad' ? Math.sin(t * 9) * 0.04 : Math.sin(t * 1.3 + seed) * 0.03;
  pose(P, mood, t, seed);
}

// ---------- 道具 ----------
function steamFx() {
  const g = new THREE.Group();
  const m = toon(0xffffff, { transparent: true, opacity: 0.6, depthWrite: false });
  for (let i = 0; i < 3; i++) { const s = sph(0.05, m); s.castShadow = false; s.userData.o = i / 3; g.add(s); }
  g.userData.tick = (t) => { for (const s of g.children) { const p = (t * 0.6 + s.userData.o) % 1; s.position.set(Math.sin(p * 8 + s.userData.o * 6) * 0.04, p * 0.4, 0); s.scale.setScalar(0.6 + p); s.material.opacity = 0.6 * (1 - p); } };
  return g;
}
const B = {}; // 作った道具（id → { g, ...部品 }）
function build(scene) {
  // 棚の物
  B.beans = (() => { const s = sph(0.26, 0xc9a26b); s.scale.set(1, 1.15, 0.9); s.position.y = 0.28; const tie = tor(0.13, 0.035, 0x8a5a36); tie.rotation.x = Math.PI / 2; tie.position.y = 0.52; const g = grp(s, tie);
    for (const [x, z] of [[-0.06, 0], [0.05, 0.03], [0, -0.05], [0.07, -0.04]]) { const b = sph(0.045, 0x5a3218); b.scale.set(1, 0.6, 0.75); b.position.set(x, 0.58, z); g.add(b); }
    const lab = rbox(0.24, 0.13, 0.02, 0.01, 0xf4e2c3); lab.position.set(0, 0.28, 0.23); g.add(lab);
    const sp = mkScoop(false); sp.position.set(0.08, 0.56, 0.02); sp.rotation.set(0.2, 0.4, 0.9); g.add(sp); return { g }; })();
  B.paper = (() => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const c = cyl(0.2, 0.09, 0.2, 0xfffdf8, 24, true); c.material = toon(0xfffdf8, { side: THREE.DoubleSide }); c.position.y = 0.1 + i * 0.05; g.add(c); } return { g }; })();
  B.glasses = (() => { const g = new THREE.Group(); for (const [x, z, y] of [[-0.12, 0.05, 0], [0.12, 0.05, 0], [0, -0.07, 0]]) { const c = mkCup('glass'); c.position.set(x, y, z); g.add(c); } return { g }; })();
  B.cups = (() => { const g = new THREE.Group(); for (const [x, z, y] of [[-0.12, 0.05, 0], [0.12, 0.05, 0], [0, -0.06, 0.2]]) { const c = mkCup('cup'); c.position.set(x, y, z); g.add(c); } return { g }; })();
  B.ice = (() => { // アイスペール（読み込むまではただのバケツ）
    const b = cyl(0.27, 0.2, 0.32, 0xc9cdd2); b.position.y = 0.16; const ice = cyl(0.25, 0.25, 0.04, 0xb8e6ff); ice.position.y = 0.32; return { g: grp(b, ice) }; })();
  B.milk = (() => { const b = rbox(0.24, 0.36, 0.24, 0.02, 0xffffff); b.position.y = 0.18; const band = rbox(0.25, 0.1, 0.25, 0.01, 0x5b8bd9); band.position.y = 0.2;
    const roof = mesh(geo(THREE.CylinderGeometry, 0.01, 0.17, 0.12, 4), toon(0xe8eef3), 0, 0.42, 0); roof.rotation.y = Math.PI / 4; return { g: grp(b, band, roof) }; })();
  // 持っているときのミルク（パック）
  carton = (() => { const b = rbox(0.24, 0.36, 0.24, 0.02, 0xffffff); b.position.y = 0.18; const band = rbox(0.25, 0.1, 0.25, 0.01, 0x5b8bd9); band.position.y = 0.2;
    const roof = mesh(geo(THREE.CylinderGeometry, 0.01, 0.17, 0.12, 4), toon(0xe8eef3), 0, 0.42, 0); roof.rotation.y = Math.PI / 4; return { g: grp(b, band, roof) }; })();
  B.choco = (() => { const b = cyl(0.1, 0.11, 0.34, 0x5a2e15); b.position.y = 0.17; const n = cyl(0.04, 0.08, 0.1, 0x5a2e15); n.position.y = 0.39; const c = cyl(0.045, 0.045, 0.05, 0xdd3333); c.position.y = 0.46;
    const l = cyl(0.111, 0.111, 0.12, 0xf2d7b0); l.position.y = 0.18; return { g: grp(b, l, n, c) }; })();
  B.dough = (() => { const b = sph(0.24, 0xe9eef2, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); b.position.y = 0.24; const d = sph(0.18, 0xf6d9a6); d.scale.y = 0.6; d.position.y = 0.25; return { g: grp(b, d) }; })();
  B.bread = (() => { const b = rbox(0.5, 0.28, 0.32, 0.1, 0xd9984e); b.position.y = 0.16; return { g: grp(b) }; })(); // パン屋から届く食パン
  B.veg = (() => { // 八百屋から届く野菜のかご
    const box = rbox(0.52, 0.18, 0.4, 0.03, 0xb98a5c); box.position.y = 0.09; const g = grp(box);
    for (const [x, z] of [[-0.13, 0.05], [-0.02, -0.08]]) { const t = sph(0.1, 0xe8483a); t.position.set(x, 0.22, z); const st = sph(0.03, 0x4f8a3a); st.position.set(x, 0.31, z); g.add(t, st); }
    for (const [x, z, s] of [[0.13, 0.03, 0.13], [0.04, 0.1, 0.09]]) { const l = sph(s, 0x86cc56); l.position.set(x, 0.23, z); l.scale.y = 0.8; g.add(l); }
    return { g }; })();
  B.toaster = (() => { const b = rbox(0.5, 0.34, 0.3, 0.09, 0xf3e3c4); b.position.y = 0.17;
    const slices = [-0.09, 0.09, -0.09, 0.09].map((x) => { const s = rbox(0.14, 0.2, 0.05, 0.02, 0xc98038); s.position.set(x, 0.4, 0); return s; }); // 3・4枚目は4枚焼きだけ
    const p = pad(0.5, 0.62, 0.34); const g = grp(b, ...slices, p); g.userData.src = 'toaster'; return { g, slices, pad: p }; })();
  // グラインダー
  B.grinder = (() => { // 木の台＋白いホッパー＋真ちゅうのハンドル（Meshy で作った案に合わせた形）
    const wood = 0xe7a654, woodD = 0xd08f3e;
    const foot = rbox(0.44, 0.05, 0.42, 0.02, woodD); foot.position.y = 0.025;
    const box = rbox(0.38, 0.34, 0.36, 0.05, wood); box.position.y = 0.22;
    const lid = rbox(0.4, 0.04, 0.38, 0.02, woodD); lid.position.y = 0.41;
    const panel = rbox(0.26, 0.12, 0.02, 0.03, 0xf0b765); panel.position.set(0, 0.28, 0.18);
    const drawer = rbox(0.26, 0.09, 0.04, 0.02, 0xf0b765); drawer.position.set(0, 0.12, 0.18);
    const knob = sph(0.03, 0xc0392b); knob.position.set(0, 0.12, 0.215);
    const neck = cyl(0.07, 0.08, 0.08, 0xf3e3b0); neck.position.y = 0.47;
    const collar = cyl(0.1, 0.1, 0.025, 0xe6c35c); collar.position.y = 0.44;
    const hop = cyl(0.21, 0.09, 0.26, 0xf7f3ee); hop.position.y = 0.64;
    const rim = tor(0.21, 0.025, 0x6b2f22); rim.rotation.x = Math.PI / 2; rim.position.y = 0.77;
    const beansIn = new THREE.Group();
    for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 0.05 + (i % 3) * 0.04; const bn = sph(0.035, i % 2 ? 0x5a3218 : 0x6b3b1e); bn.scale.set(1, 0.6, 0.75); bn.position.set(Math.cos(a) * r, 0.78, Math.sin(a) * r); beansIn.add(bn); }
    const crank = new THREE.Group(); crank.position.y = 0.78;
    const post = cyl(0.025, 0.025, 0.12, 0xe6c35c); post.position.y = 0.06;
    const cap = sph(0.035, 0xe6c35c); cap.position.y = 0.13;
    const arm = rbox(0.34, 0.025, 0.04, 0.01, 0xe6c35c); arm.position.set(0.17, 0.1, 0);
    const grip = sph(0.055, 0xf08a3c); grip.scale.y = 1.15; grip.position.set(0.34, 0.17, 0);
    const gstem = cyl(0.015, 0.015, 0.06, 0x8a5a36); gstem.position.set(0.34, 0.12, 0);
    crank.add(post, cap, arm, gstem, grip);
    const mkDose = () => {
      const d = grp(cyl(0.12, 0.1, 0.08, 0xb9c1c9).translateY(0.04), (() => { const m = sph(0.1, 0x6b3b1e); m.scale.y = 0.45; m.position.y = 0.09; return m; })());
      d.scale.setScalar(1.35); d.add(pad(0.34, 0.3, 0.34));
      d.position.set(0.42, 0, 0.18); d.userData.src = 'dose';
      return d;
    };
    const dose = mkDose(), dose2 = mkDose(); // 2つ挽けるようになったら2つ並べる
    return { g: grp(foot, box, lid, panel, drawer, knob, collar, neck, hop, rim, beansIn, crank, dose, dose2), crank, beansIn, dose, dose2 };
  })();
  B.stand = (() => { const t = tor(0.16, 0.03, 0xa06a42); t.rotation.x = Math.PI / 2; t.position.y = 0.42; const g = grp(t, cyl(0.25, 0.25, 0.04, 0x8a5a3b).translateY(0.02));
    for (const s of [-1, 1]) g.add(cyl(0.025, 0.025, 0.4, 0xa06a42).translateX(0.17 * s).translateY(0.22)); return { g }; })();
  B.dripper = (() => {
    const cone = cyl(0.22, 0.09, 0.22, 0xf1e5d1, 28, true); cone.material = toon(0xf1e5d1, { side: THREE.DoubleSide }); cone.position.y = 0.13;
    const rim = tor(0.22, 0.02, 0xe6d6bb); rim.rotation.x = Math.PI / 2; rim.position.y = 0.24;
    const foot = cyl(0.13, 0.13, 0.02, 0xe6d6bb); foot.position.y = 0.01;
    const paper = cyl(0.205, 0.085, 0.2, 0xfffdf8, 28, true); paper.material = toon(0xfffdf8, { side: THREE.DoubleSide }); paper.position.y = 0.14;
    const grounds = cyl(0.15, 0.09, 0.1, 0x6b3b1e); grounds.position.y = 0.09;
    const bloom = sph(0.15, 0x8a5530, 0, Math.PI * 2, 0, Math.PI / 2); bloom.position.y = 0.14; bloom.scale.y = 0.4;
    const drops = [sph(0.025, 0x4a2716), sph(0.02, 0x4a2716)];
    const g = grp(cone, rim, foot, paper, grounds, bloom, ...drops);
    g.userData.src = 'dripper';
    return { g, paper, grounds, bloom, drops };
  })();
  const mkServer = (id) => {
    const gl = cyl(0.22, 0.2, 0.42, glassMat(), 28, true); gl.position.y = 0.21; gl.castShadow = false;
    const bottom = cyl(0.2, 0.2, 0.01, glassMat()); bottom.position.y = 0.005;
    const liquid = cyl(0.19, 0.185, 1, 0x5a3420); liquid.position.y = 0.01;
    const ice = new THREE.Group(); const im = toon(0xffffff, { transparent: true, opacity: 0.8 });
    for (const [x, y, z] of [[-0.07, 0.07, 0.03], [0.07, 0.08, -0.02], [0, 0.17, 0.05], [0.05, 0.2, -0.06]]) { const c = rbox(0.1, 0.1, 0.1, 0.02, im); c.position.set(x, y, z); c.rotation.set(x * 9, y * 6, 0.4); ice.add(c); }
    const lid = cyl(0.23, 0.23, 0.04, 0x3a3a3a); lid.position.y = 0.43;
    const h = tor(0.09, 0.022, 0x3a3a3a, Math.PI); h.position.set(0.24, 0.22, 0); h.rotation.z = -Math.PI / 2;
    const steam = steamFx(); steam.position.y = 0.48;
    const g = grp(bottom, liquid, ice, gl, lid, h, steam); g.userData.src = id;
    return { g, liquid, ice, lid, steam };
  };
  for (const id of ['server', 'server2', 'server3', 'server4']) B[id] = mkServer(id);
  // サーバー置き（コーヒーマシンのとなり）: 木のトレーに丸い敷物
  B.rack = (() => {
    const tray = rbox(0.98, 0.05, 0.5, 0.025, 0xb07a4f); tray.position.y = 0.025;
    const rings = [0, 1, 2, 3].map(() => { const r = tor(0.17, 0.02, 0x8a5a3b); r.rotation.x = Math.PI / 2; return r; });
    return { g: grp(tray, ...rings), tray, rings };
  })();
  B.stove = (() => { const b = rbox(0.6, 0.08, 0.5, 0.03, 0x3c3f46); b.position.y = 0.04; const r = tor(0.15, 0.02, 0x25272c); r.rotation.x = Math.PI / 2; r.position.y = 0.09;
    const flame = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const f = mesh(new THREE.ConeGeometry(0.03, 0.08, 8), toon(0x4aa8ff, { emissive: 0x1a5aff })); f.position.set(Math.cos(a) * 0.14, 0.12, Math.sin(a) * 0.14); flame.add(f); }
    const knob = cyl(0.04, 0.04, 0.04, 0xe0892f); knob.rotation.x = Math.PI / 2; knob.position.set(0.22, 0.05, 0.26);
    return { g: grp(b, r, flame, knob), flame }; })();
  B.kettle = (() => {
    const body = new THREE.Group();
    const pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10; pts.push(new THREE.Vector2(0.18 + Math.sin(a * Math.PI) * 0.04 - a * 0.05, a * 0.3)); }
    const b = mesh(new THREE.LatheGeometry(pts, 28), toon(0xd8dee4)); body.add(b);
    body.add(cyl(0.12, 0.12, 0.02, 0xc2c9cf).translateY(0.3), sph(0.03, 0x3b3b3b).translateY(0.33));
    const spout = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.17, 0.06, 0), new THREE.Vector3(0.3, 0.1, 0), new THREE.Vector3(0.36, 0.3, 0), new THREE.Vector3(0.44, 0.38, 0)]), 16, 0.018, 8), toon(0xb9c1c9));
    const handle = tor(0.1, 0.022, 0x3b3b3b, Math.PI * 1.2); handle.position.set(-0.2, 0.17, 0); handle.rotation.z = Math.PI / 2;
    body.add(spout, handle);
    const stream = cyl(0.012, 0.012, 1, toon(0xc9e6ff, { transparent: true, opacity: 0.8 }), 8); stream.visible = false;
    const steam = steamFx(); steam.position.set(0.44, 0.42, 0);
    const g = grp(body, stream, steam); g.userData.src = 'kettle';
    return { g, body, stream, steam, tip: new THREE.Vector3(0.44, 0.38, 0) };
  })();
  // コーヒーマシン: 手前の台にサーバーをセットする（上の注ぎ口から落ちる）
  const mkMachine = () => {
    const base = rbox(0.62, 0.05, 0.6, 0.02, 0x2a2c31); base.position.set(0, 0.025, 0.05);
    const plate = cyl(0.2, 0.2, 0.012, 0x55585f); plate.position.set(0, 0.056, 0.14);
    const col = rbox(0.62, 0.66, 0.28, 0.06, 0x33353c); col.position.set(0, 0.33, -0.15);
    const head = rbox(0.62, 0.16, 0.56, 0.05, 0x3d4047); head.position.set(0, 0.6, 0);
    const scr = rbox(0.26, 0.07, 0.02, 0.01, toon(0x7fe0b8, { emissive: 0x2a7a5a })); scr.position.set(-0.1, 0.61, 0.285);
    const light = sph(0.035, 0x666666); light.position.set(0.18, 0.61, 0.285);
    const noz = cyl(0.06, 0.035, 0.05, 0x222222); noz.position.set(0, 0.505, 0.14);
    const drops = [sph(0.02, 0x4a2716), sph(0.016, 0x4a2716)];
    return { g: grp(base, plate, col, head, scr, light, noz, ...drops), light, scr, drops };
  };
  B.machine = mkMachine(); B.machine2 = mkMachine();
  B.espresso = (() => { const body = rbox(0.7, 0.36, 0.5, 0.08, 0xc9cdd2); body.position.y = 0.5; const top = rbox(0.72, 0.06, 0.52, 0.02, 0xaab0b7); top.position.y = 0.7;
    const head = cyl(0.08, 0.08, 0.06, 0x8d939a); head.position.set(0, 0.29, 0.14); const pf = rbox(0.24, 0.04, 0.06, 0.015, 0x2a2a2a); pf.position.set(0.12, 0.25, 0.16);
    // 粉をセットしたときだけ出るポルタフィルター（2つのグループに黒い持ち手）
    const dosed = new THREE.Group();
    for (const sx of [-1, 1]) {
      const pfg = new THREE.Group(); pfg.position.set(0.155 * sx, 0.255, 0.07);
      const bk = cyl(0.062, 0.05, 0.05, 0xb9c1c9); const puck = cyl(0.052, 0.052, 0.012, 0x6b3b1e); puck.position.y = 0.026;
      const arm = rbox(0.045, 0.045, 0.27, 0.018, 0x1f1f22); arm.position.set(0.07 * sx, -0.01, 0.15); arm.rotation.y = 0.45 * sx;
      pfg.add(bk, puck, arm); dosed.add(pfg);
    }
    const tray = rbox(0.6, 0.04, 0.36, 0.015, 0x8d939a); tray.position.set(0, 0.02, 0.08);
    const legs = rbox(0.7, 0.3, 0.2, 0.04, 0xb4b9bf); legs.position.set(0, 0.17, -0.15);
    const light = sph(0.035, 0x555555); light.position.set(0.25, 0.58, 0.26);
    const cups = [0, 1, 2, 3].map(() => { const c = mkCup('shot'); c.scale.setScalar(1.45); c.position.set(0, 0.04, 0.2); c.children[0].visible = c.children[2].visible = c.children[3].visible = false; return c; }); // マシンにはデミタスだけ（ソーサーなし）
    // できたカップ（中身はエスプレッソか、泡ミルクを注いだラテ。setKind で入れかえ）
    const mkOut = (src) => {
      const o = new THREE.Group(); o.add(pad(0.32, 0.26, 0.3)); o.position.set(0, 0.04, 0.2); o.userData.src = src;
      o.userData.setKind = (k) => { if (o.userData.k === k) return; if (o.userData.c) o.remove(o.userData.c); o.userData.c = mkCup(k); if (k !== 'shot') o.userData.c.scale.setScalar(0.72); else o.userData.c.children[0].visible = false; o.add(o.userData.c); o.userData.k = k; }; // マグは小さめに
      o.userData.setKind('shot');
      return o;
    };
    const outs = [0, 1, 2, 3].map((i) => mkOut(G.outSrc(i)));
    const drops = [sph(0.015, 0x6b3b1e), sph(0.015, 0x6b3b1e)];
    return { g: grp(body, top, legs, head, pf, dosed, tray, light, ...cups, ...outs, ...drops), light, dosed, cups, outs, drops }; })();
  const mkWand = (src) => { const pole = cyl(0.025, 0.025, 0.7, 0x9aa0a8); pole.position.set(0.18, 0.35, -0.05); const bend = tor(0.06, 0.025, 0x9aa0a8, Math.PI / 2); bend.position.set(0.12, 0.7, -0.05);
    const base = rbox(0.5, 0.04, 0.36, 0.015, 0x8d939a); base.position.y = 0.02;
    const pitcher = new THREE.Group(); const pb = cyl(0.13, 0.15, 0.26, 0xd3d9de); pb.position.y = 0.13; const foam = sph(0.13, 0xfffaf0, 0, Math.PI * 2, 0, Math.PI / 2); foam.scale.y = 0.6; foam.position.y = 0.25;
    const ph = tor(0.07, 0.02, 0xaeb7bf, Math.PI); ph.position.set(-0.16, 0.14, 0); ph.rotation.z = Math.PI / 2; pitcher.add(pb, foam, ph, pad(0.42, 0.42, 0.4)); pitcher.scale.setScalar(1.25); pitcher.position.set(-0.06, 0.04, 0.06); pitcher.userData.src = src;
    const steam = steamFx(); steam.position.set(-0.06, 0.36, 0.02);
    return { g: grp(base, pole, bend, pitcher, steam), pitcher, foam, steam }; };
  B.wand = mkWand('pitcher'); B.wand2 = mkWand('pitcher2');
  B.oven = (() => { const body = rbox(0.66, 0.5, 0.5, 0.06, 0x3a3330); body.position.y = 0.25; const win = rbox(0.4, 0.28, 0.02, 0.02, toon(0x1e1a18)); win.position.set(-0.06, 0.26, 0.25);
    const knobs = [0.36, 0.2].map((y) => cyl(0.035, 0.035, 0.04, 0xbbbbbb).rotateX(Math.PI / 2).translateY(0.26).translateZ(-y)); knobs.forEach((k) => (k.position.x = 0.24));
    return { g: grp(body, win, ...knobs), win }; })();
  B.case = (() => { const base = rbox(0.74, 0.06, 0.5, 0.02, 0x8a5a3b); base.position.y = 0.03; const glass = rbox(0.72, 0.4, 0.48, 0.04, glassMat()); glass.position.y = 0.26; glass.castShadow = false;
    const cakes = []; for (let i = 0; i < 8; i++) { const c = mkCup('cake'); c.scale.setScalar(0.7); c.position.set(-0.24 + (i % 4) * 0.16, 0.06 + (i < 4 ? 0 : 0.0), i < 4 ? 0.1 : -0.1); cakes.push(c); }
    const g = grp(base, ...cakes, glass); g.userData.src = 'case'; return { g, cakes }; })();
  B.trash = mkTrash();
  for (const id of ['beans', 'paper', 'cups', 'glasses', 'ice', 'milk', 'choco', 'dough', 'bread', 'veg']) B[id].g.userData.src = id;
  for (const k of Object.keys(B)) scene.add(B[k].g);
  skinAll(B);
}
// 焼いている間のガラスの光。ガラスの模様が透けて見えるように半透明
const ovenGlow = new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, depthWrite: false });
function ovenGlass(w, h, r) { // 角の丸い四角（w, h は半分の大きさ）
  const s = new THREE.Shape(); s.moveTo(-w + r, -h);
  for (const [cx, cy, a] of [[w - r, -h + r, -0.5], [w - r, h - r, 0], [-w + r, h - r, 0.5], [-w + r, -h + r, 1]]) s.absarc(cx, cy, r, a * Math.PI, (a + 0.5) * Math.PI);
  return s;
}
let carton = null; // 持っているときのミルク
// どの道具を、どのモデルに、どう差しかえるか
const SKINS = {
  beans: { file: 'beans', h: 0.55 }, cups: { file: 'cups', w: 0.52 }, choco: { file: 'choco', h: 0.5 }, dough: { file: 'dough', w: 0.5 },
  stand: { file: 'stand', h: 0.42 }, trash: { file: 'trash', h: 0.5, after: (o, m) => o.onSkin(m) },
  ice: { file: 'icepail', h: 0.5 }, milk: { file: 'milk', h: 0.44 },
  grinder: { file: 'grinder', h: 0.95, hide: (o) => allBut(o, o.dose, o.dose2), after: (o) => { o.beansIn = new THREE.Group(); } },
  stove: { file: 'stove', w: 0.6, hide: (o) => allBut(o, o.flame), after: (o) => { o.flame.position.y = o.top - 0.04; } },
  kettle: { file: 'kettle', w: 0.62, rotY: Math.PI, at: [0.06, 0, 0], hide: (o) => [...o.body.children], parent: (o) => o.body, after: (o, m) => { // 注ぎ口の先（いちばん右の点）からお湯を出す
    let best = null; const v = new THREE.Vector3();
    m.traverse((x) => { if (!x.isMesh) return; const a = x.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(x.matrix).applyMatrix4(m.matrix); if (!best || v.x > best.x) best = v.clone(); } });
    if (best) o.tip.copy(best); } },
  machine: { file: 'machine', h: 0.8, at: [0, 0, 0.02], hide: (o) => allBut(o, ...o.drops) },
  machine2: { file: 'machine', h: 0.8, at: [0, 0, 0.02], hide: (o) => allBut(o, ...o.drops) },
  espresso: { file: 'espresso', w: 0.74, at: [0, 0, -0.05], hide: (o) => allBut(o, o.dosed, ...o.cups, ...o.outs, ...o.drops) },
  bread: { file: 'bread_shoku', w: 0.52 },
  toaster: { file: 'toaster', w: 0.56, hide: (o) => allBut(o, ...o.slices, o.pad), after: (o) => o.slices.forEach((s) => (s.position.y = o.top - 0.02)) },
  oven: { file: 'oven', w: 0.66, at: [-0.03, 0, 0], rotY: -Math.PI / 2, hide: (o) => allBut(o, o.win), after: (o) => { // 光る窓を、モデルのガラスにぴったり重ねる
    o.win.geometry = new THREE.ShapeGeometry(ovenGlass(0.168, 0.118, 0.045)); o.win.position.set(0.03, 0.318, 0.206); o.win.castShadow = false; } },
};
function skinAll(B) {
  for (const [id, sp] of Object.entries(SKINS)) {
    loadModel(sp.file).then((src) => applySkin(B[id], src, { hide: (o) => [...o.g.children], ...sp }), () => {}); // 読めなければコードの形のまま
  }
  loadModel('milk').then((src) => applySkin(carton, src, { h: 0.42, hide: (o) => [...o.g.children] }), () => {});
}

const PZ = -2.0, CZ = -3.15; // 受け渡し台・お客さんの奥行き
let KZ = 2.45; // 作業台（ホール係がいるとき）の奥行き: いちばん手前
// ---------- 商品の絵（注文の吹き出しなどに、3Dの見た目そのままの絵を出す） ----------
// 小さな描画で一度だけ作って、画像（data URL）にしておく
export function makeIcons(kinds, px = 128) {
  const cv = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(px, px, false); r.setClearColor(0x000000, 0);
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6a50, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-3, 8, 5); sc.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const out = {};
  for (const k of kinds) {
    const g = mkCup(k); sc.add(g);
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const T = 0.55; // 少し上から
    cam.position.copy(c).add(new THREE.Vector3(0, Math.sin(T), Math.cos(T)).multiplyScalar(10)); cam.lookAt(c);
    const h = Math.max(sz.x, sz.y * Math.cos(T) + sz.z * Math.sin(T), sz.z) * 0.58;
    Object.assign(cam, { left: -h, right: h, top: h, bottom: -h }); cam.updateProjectionMatrix();
    r.render(sc, cam);
    out[k] = cv.toDataURL('image/png');
    sc.remove(g);
  }
  r.dispose(); r.forceContextLoss?.();
  return out;
}

// shop3d.js / street3d.js と共有する部品
export { THREE, mkRenderer, softShadow, grad, gradSoft, toon, loadModel, applySkin, glassMat, mesh, geo, rbox, cyl, sph, tor, grp, hex, pad, steamFx, padMat };

// ---------- シーン ----------
export function createScene(canvas) {
  const renderer = mkRenderer(canvas, { alpha: false });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3e1c6);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const TILT = 0.92; // 見下ろす角度
  const TARGET = new THREE.Vector3(0, 0, -0.3);
  cam.position.copy(TARGET).add(new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT)).multiplyScalar(20));
  cam.lookAt(TARGET);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6a50, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-3, 8, 5); sun.castShadow = true;
  softShadow(renderer, sun);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  sun.shadow.bias = -0.0015;
  scene.add(sun);
  const hemi = scene.children.find((x) => x.isHemisphereLight); let dusk = false;

  const room = buildRoom(scene, 'cafe'); // 壁・床・窓・はじめからある飾り（rooms.js）
  // ---------- 内装（レベルが上がるほど、奥の壁がにぎやかに） ----------
  const decos = []; // [必要なレベル, グループ]
  const D = (lv, ...objs) => { const g = grp(...objs); g.visible = false; g.traverse((m) => (m.castShadow = false)); scene.add(g); decos.push([lv, g]); return g; };
  const WZ = -4.2;
  { // 1: 窓のあいだの棚と小さな鉢
    const shelf = rbox(0.62, 0.05, 0.22, 0.02, 0xb07a4f); shelf.position.set(0, 1.08, WZ);
    const items = [];
    [[-0.17, 0xd9825b], [0.17, 0xf2e6d0]].forEach(([x, c]) => { const pt = cyl(0.07, 0.055, 0.12, c); pt.position.set(x, 1.17, WZ); const lf = sph(0.09, 0x6fae5a); lf.position.set(x, 1.29, WZ); lf.scale.set(1, 1.15, 1); items.push(pt, lf); });
    D(1, shelf, ...items);
  }
  { // 2: 黒板のメニュー
    const fr = rbox(0.62, 0.9, 0.05, 0.02, 0xa06a42); fr.position.set(0, 1.95, WZ);
    const bd = rbox(0.54, 0.82, 0.02, 0.01, 0x2f4a3c); bd.position.set(0, 1.95, WZ + 0.03);
    const lines = [0.25, 0.1, -0.05, -0.2].map((y, i) => { const l = rbox(i ? 0.34 : 0.4, 0.025, 0.01, 0.005, 0xf4f1e6); l.position.set(i ? -0.04 : 0, 1.95 + y, WZ + 0.05); return l; });
    const cup = cyl(0.05, 0.04, 0.07, 0xf4f1e6); cup.position.set(0.15, 1.67, WZ + 0.05); cup.rotation.x = Math.PI / 2;
    D(2, fr, bd, ...lines, cup);
  }
  { // 3: 窓のカーテン
    const parts = [];
    for (const wx of [-1.5, 1.5]) {
      const cx = wx + Math.sign(wx) * 0.95; // 外側にだけ寄せる（まん中は黒板）
      const c = rbox(0.36, 1.55, 0.06, 0.03, 0xf3b9a0); c.position.set(cx, 1.85, WZ + 0.08); parts.push(c);
      const tie = tor(0.08, 0.016, 0xd98a6c); tie.position.set(cx, 1.55, WZ + 0.12); parts.push(tie);
      const val = rbox(2.5, 0.2, 0.08, 0.04, 0xe9a28a); val.position.set(wx, 2.7, WZ + 0.1); parts.push(val);
    }
    D(3, ...parts);
  }
  const lamps = [];
  { // 4: ペンダントライト
    const parts = [];
    for (const x of [-1.5, 1.5]) {
      const cord = cyl(0.008, 0.008, 2.4, 0x3a3330); cord.position.set(x, 4.1, -3.7);
      const shade = cyl(0.08, 0.22, 0.18, 0xe8a23a, 28, true); shade.material = toon(0xe8a23a, { side: THREE.DoubleSide }); shade.position.set(x, 2.85, -3.7);
      const bulb = sph(0.06, toon(0xfff2c4, { emissive: 0xffd27a, emissiveIntensity: 0.8 })); bulb.position.set(x, 2.78, -3.7);
      parts.push(cord, shade, bulb); lamps.push(bulb);
    }
    D(4, ...parts);
  }
  { // 5: 腰壁（木の板張り）
    const panel = rbox(14, 1.5, 0.05, 0.02, 0xd2a77a); panel.position.set(0, 0.13, -4.24);
    const trim = rbox(14, 0.11, 0.17, 0.03, 0xa06a42); trim.position.set(0, 0.87, -4.24);
    const boards = []; for (let x = -6.5; x <= 6.5; x += 0.5) { const b = rbox(0.02, 1.45, 0.02, 0.005, 0xb98a5c); b.position.set(x, 0.13, -4.21); boards.push(b); }
    D(5, panel, trim, ...boards);
  }
  const bulbs = [];
  { // 6: ガーランドライト
    const parts = [], cols = [0xffd27a, 0xff9e8a, 0x9fe0c8, 0xffe9a8];
    for (let i = 0; i <= 24; i++) {
      const x = -3.2 + i * (6.4 / 24), y = 3.2 - 0.28 * Math.sin((i / 24) * Math.PI * 2) ** 2;
      const b = sph(0.04, toon(cols[i % 4], { emissive: cols[i % 4], emissiveIntensity: 0.6 })); b.position.set(x, y, WZ + 0.05); parts.push(b); bulbs.push(b);
    }
    D(6, ...parts);
  }
  { // 7: 窓辺のフラワーボックス
    const parts = [], fl = [0xff8aa8, 0xffd27a, 0xffffff, 0xc9a0ff];
    for (const wx of [-1.5, 1.5]) {
      const box = rbox(1.3, 0.16, 0.2, 0.03, 0x8a5a3b); box.position.set(wx - Math.sign(wx) * 0.15, 1.2, WZ + 0.1); parts.push(box);
      for (let i = 0; i < 7; i++) {
        const x = wx - Math.sign(wx) * 0.15 - 0.54 + i * 0.18;
        const lf = sph(0.07, 0x6fae5a); lf.position.set(x, 1.31, WZ + 0.1); parts.push(lf);
        const f = sph(0.045, fl[i % 4]); f.position.set(x + 0.03, 1.39 + (i % 2) * 0.04, WZ + 0.13); parts.push(f);
      }
    }
    D(7, ...parts).position.y = 0.06; // 窓台の上
  }
  { // 8: 吊るした植物
    const parts = [];
    for (const x of [-2.2, 2.2]) {
      const cord = cyl(0.006, 0.006, 2.3, 0x8a6a4a); cord.position.set(x, 3.95, -3.9);
      const pot = cyl(0.13, 0.09, 0.14, 0xf2e6d0); pot.position.set(x, 2.75, -3.9);
      const top = sph(0.16, 0x6fae5a); top.position.set(x, 2.85, -3.9); top.scale.y = 0.6;
      parts.push(cord, pot, top);
      for (let i = 0; i < 5; i++) { const v = sph(0.055, 0x7fbf68); v.position.set(x - 0.12 + i * 0.06, 2.6 - (i % 2) * 0.12 - Math.abs(i - 2) * 0.05, -3.85); parts.push(v); }
    }
    D(8, ...parts);
  }
  const hands = {};
  { // 9: 壁かけ時計（ゲームの時刻を指す）
    const rim = cyl(0.2, 0.2, 0.05, 0xa06a42); rim.rotation.x = Math.PI / 2; rim.position.set(0, 2.72, WZ);
    const face = cyl(0.17, 0.17, 0.02, 0xfffaf0); face.rotation.x = Math.PI / 2; face.position.set(0, 2.72, WZ + 0.03);
    const mk = (len, w) => { const g = new THREE.Group(); const h = rbox(w, len, 0.01, 0.004, 0x3a3330); h.position.y = len / 2; g.add(h); g.position.set(0, 2.72, WZ + 0.05); return g; };
    hands.h = mk(0.09, 0.022); hands.m = mk(0.14, 0.014);
    D(9, rim, face, hands.h, hands.m);
  }
  D(10, signBoard('☕ ひだまりカフェ', 3.42)); // 10: お店の看板
  let decoLv = -1;
  const counter = rbox(5, 1.1, 5.0, 0.08, 0x8a5a3b); counter.position.set(0, -0.57, -0.05); scene.add(counter);
  const top = rbox(5.1, 0.08, 5.1, 0.04, 0xb07a4f); top.position.set(0, -0.04, -0.05); scene.add(top); room.top(5.06, 5.06, -0.05);
  const pass = rbox(5.1, 0.05, 0.75, 0.025, 0xe9d3b4); pass.position.set(0, 0.0, PZ); scene.add(pass); // 受け渡し台
  build(scene);

  // 置き場所の当たり判定（見えない箱）とハイライト
  const zones = new Map(); // drop id → { box, mark }
  const zoneRoot = new THREE.Group(); scene.add(zoneRoot);
  function zone(id) {
    if (!zones.has(id)) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); box.visible = false; box.userData.drop = id;
      const mark = mkMark();
      zoneRoot.add(box, mark); zones.set(id, { box, mark, used: true });
    }
    const z = zones.get(id); z.used = true; return z;
  }
  const setZone = (id, x, y, z, w, h, d) => { const Z = zone(id); Z.box.position.set(x, y + h / 2, z); Z.box.scale.set(w, h, d); Z.mark.position.set(x, 0.02, z); Z.mark.scale.setScalar(Math.min(w, d) * 0.95); return Z; };

  // 受け渡し台のカップ・お客さん
  const slotCups = []; // { k, g }
  const people = new Map(); // cust id → { P, x, born }
  const flying = new Map(); // ホール係が運んでいる物: fly id → group
  const anchors = {}; // 画面に重ねる表示の位置（名前 → Vector3）
  const carries = new Map(); // 指（pointer id）→ { obj, key, pos, stream }
  let pos = {}; // id → Vector3（道具の置き場所）

  function layoutOf(S) {
    const L = G.layout(S);
    const rows = [L.row1, ...(L.row2.length ? [L.row2] : [])];
    // 奥（受け渡し台のすぐ手前）が棚、手前が道具の段
    // 作業台（ホール係がいるとき）は道具の段のさらに手前。そのぶん画面を下へ広げる
    const wk = G.hasWork(S);
    KZ = rows.length === 2 ? 2.8 : 1.55;
    const FZ = rows.length === 2 ? 3.15 : 1.95; // いちばん手前の段の奥行き
    setCamDown(wk ? Math.max(0, KZ + 0.3 - 2.1) * Math.sin(TILT) : L.front.length ? Math.max(0, FZ + 0.35 - 2.1) * Math.sin(TILT) : 0);
    const zs = rows.length === 2 ? [1.6, 0.15] : [0.5]; // 2段のときは、エスプレッソ・オーブンの段が奥、コーヒーの段が手前
    const shelfZ = rows.length === 2 ? -1.15 : -1.05;
    const P = {};
    // 段の中の幅（コーヒーマシンのころは、粉を置くグラインダーを広めに、サーバー置きはサーバーの数で）
    const nPad = G.padCount(S);
    const wOf = (id) => (!L.srv.length ? 1 : id === 'grinder' ? 1.2 : id === 'rack' ? (nPad > 1 ? 1 : 0.7) : 1);
    rows.forEach((r, ri) => {
      const tot = r.reduce((a, id) => a + wOf(id), 0); let x = -1.85;
      for (const id of r) { const w = (wOf(id) / tot) * 3.7; P[id] = new THREE.Vector3(x + w / 2, 0, zs[ri]); x += w; }
    });
    L.shelf.forEach((id, i) => { P[id] = new THREE.Vector3(-1.95 + (i + 0.5) * (3.9 / L.shelf.length), 0, shelfZ); });
    // いちばん手前の段（製氷機・冷蔵庫）は左から
    for (const id of L.front) P[id] = new THREE.Vector3(id === 'ice' ? -1.3 : -0.2, 0, FZ);
    // コーヒーマシンのころは、グラインダーを枠の左に寄せて、右の粉がマシンと重ならないように
    if (L.srv.length && P.grinder) P.grinder.x -= 0.2;
    // コーヒーマシンのころのサーバー: マシンの上か、サーバー置きのそれぞれの場所
    const pads = [];
    if (L.srv.length) {
      const r = P.rack;
      const offs = nPad === 1 ? [[0, 0]] : nPad === 2 ? [[-0.24, 0], [0.24, 0]] : [[-0.24, 0.26], [0.24, 0.26], [0, -0.26]];
      for (const [x, z] of offs) pads.push(r.clone().add(new THREE.Vector3(x, 0.06, z)));
      let k = 0; // マシンに乗っていないサーバーを、置き場の手前から順に
      L.srv.forEach((id) => { const m = G.srvAt(S, id); P[id] = m ? P[m].clone().add(new THREE.Vector3(0, 0.075, 0.17)) : pads[Math.min(k++, pads.length - 1)]; });
    }
    return { L, P, pads };
  }

  // ---------- 毎フレーム ----------
  const clock = { t: 0 };
  function sync(S, V, dt) {
    clock.t += dt; const t = clock.t;
    const st = S.st;
    // 内装
    const dl = G.lv(S, 'deco');
    if (dl !== decoLv) { decoLv = dl; for (const [lv, g] of decos) g.visible = dl >= lv; }
    if (dl >= 9) { const m = S.clock % 720; hands.m.rotation.z = -(m % 60) / 60 * Math.PI * 2; hands.h.rotation.z = -m / 720 * Math.PI * 2; }
    if (dl >= 6) bulbs.forEach((b, i) => (b.material.emissiveIntensity = 0.45 + 0.3 * Math.sin(t * 2 + i)));
    if (!!S.finale !== dusk) { dusk = !!S.finale; sun.color.set(dusk ? 0xffc080 : 0xffffff); sun.position.set(...(dusk ? [-6, 5, 5] : [-3, 8, 5])); hemi.color.set(dusk ? 0xffdcb4 : 0xfff4e0); hemi.intensity = dusk ? 1.3 : 1.6; }
    const { L, P, pads } = layoutOf(S); pos = P;
    for (const z of zones.values()) z.used = false;
    const shown = new Set([...L.shelf, ...L.row1, ...L.row2, ...L.front, ...L.srv]);
    const DR = V.drags || []; // 持っている物（指ごと）
    const held = new Set(DR.map((d) => d.src));
    // 置き場所
    for (const id of Object.keys(B)) {
      const o = B[id];
      if (['dripper', 'kettle', 'trash'].includes(id)) continue;
      o.g.visible = shown.has(id);
      if (o.g.visible) o.g.position.copy(P[id]);
      o.g.userData.base = L.shelf.includes(id) ? 1.15 : L.front.includes(id) ? 1 : 1.22;
    }
    // ラベルは道具の手前。2段のときの奥の段は、手前の段に重ならないよう道具の上に
    const back = new Set(L.row2.length ? L.row2 : []);
    for (const id of [...L.row1, ...L.row2]) { const p = P[id]; const Z = setZone(id, p.x, p.y, p.z, 0.92, 1.1, 0.95); if (['espresso', 'stove', 'oven', 'case'].includes(id)) Z.mark.scale.multiplyScalar(1.15); anchors['lab:' + id] = p.clone().add(back.has(id) ? new THREE.Vector3(0, 0.95, 0.15) : new THREE.Vector3(0, 0, 0.45)); }
    for (const id of L.shelf) anchors['lab:' + id] = P[id].clone().add(new THREE.Vector3(0, 0, 0.3));
    // ゴミ箱は受け渡し台の右端
    B.trash.g.position.set(2.1, 0, PZ); setZone('trash', 2.1, 0, PZ, 0.6, 0.7, 0.7).mark.position.y = 0.04; // 受け渡し台の板より上に

    // グラインダー
    const gr = B.grinder;
    if (st.grinder.busy) { gr.crank.rotation.y += dt * 6; gr.g.rotation.z = Math.sin(t * 40) * 0.01; } else gr.g.rotation.z = 0;
    gr.beansIn.visible = st.grinder.busy > 0;
    const nDose = Math.max(0, st.grinder.dose - (held.has('dose') ? 1 : 0));
    gr.dose.visible = nDose > 0; gr.dose2.visible = nDose > 1;
    // 2つのときは手前と奥に並べる（横に出すとマシンと重なるので）
    gr.dose.position.z = nDose > 1 ? 0.04 : 0.18; gr.dose2.position.z = 0.36;
    gr.dose.scale.setScalar(nDose > 1 ? 1.15 : 1.35); gr.dose2.scale.setScalar(1.15);
    // ドリッパー
    const d = st.dripper, D = B.dripper;
    D.g.visible = !G.has(S, 'machine') && !held.has('dripper');
    const dp = d.at === 'server' ? P.server.clone().add(new THREE.Vector3(0, 0.55, 0)) : P.stand ? P.stand.clone().add(new THREE.Vector3(0, 0.51, 0)) : new THREE.Vector3(0, -5, 0);
    D.g.position.copy(dp); D.g.userData.base = 1.22;
    D.paper.visible = d.paper; D.paper.material = toon(d.step === 'used' ? 0xd8c3a8 : 0xfffdf8, { side: THREE.DoubleSide });
    D.grounds.visible = d.grounds;
    D.grounds.material = toon(d.step === 'used' ? 0x7a5a40 : d.water > 0 ? 0x3f2212 : 0x6b3b1e);
    D.grounds.scale.y = 1 + Math.min(1, d.water) * 0.9;
    D.bloom.visible = d.step === 'bloom';
    D.bloom.scale.set(1, 0.4 + Math.sin(t * 3) * 0.12 + (1 - d.t / G.T.bloom) * 0.4, 1);
    D.drops.forEach((m, i) => { m.visible = d.step === 'drip' || d.step === 'bloom'; m.position.y = -((t * 1.2 + i * 0.5) % 1) * 0.28; });
    if (P.stand && !G.has(S, 'machine')) {
      const dz = setZone('dripper', dp.x, dp.y - 0.05, dp.z, 0.6, 0.45, 0.6);
      dz.mark.position.y = dp.y + 0.02; dz.mark.scale.setScalar(0.5);
      anchors['src:dripper'] = dp.clone().add(new THREE.Vector3(0, 0.15, 0));
    }
    // サーバー（ドリップ・マシン抽出中は、できあがる分が少しずつ溜まっていく）
    const mach = G.has(S, 'machine'), scap = G.srvCap(S);
    for (const c of carries.values()) c.stream.visible = false;
    for (const id of ['server', 'server2', 'server3', 'server4']) {
      const SV = B[id];
      if (!SV.g.visible) continue;
      const sv = G.srvOf(S, id), m = mach ? G.srvAt(S, id) : null;
      const coming = !mach && d.at === 'server' && d.step === 'drip' ? G.T.dripYield * (1 - d.t / G.T.drip)
        : !mach && d.at === 'server' && d.step === 'bloom' ? 0.12 * (1 - d.t / G.T.bloom)
        : m && st[m].busy > 0 ? Math.max(0, scap - sv.n) * (1 - st[m].busy / G.T.machine) : 0;
      const amount = sv.n + coming, kindNow = 'hot';
      const lv = Math.min(1, amount / (mach ? scap : 4));
      SV.liquid.visible = amount > 0.02; SV.liquid.scale.y = Math.max(0.01, lv * 0.38); SV.liquid.position.y = 0.01 + lv * 0.19;
      SV.liquid.material = toon(kindNow === 'iced' ? 0x3b2012 : 0x5a3420);
      SV.ice.visible = false; // サーバーはいつも熱いコーヒー（氷はグラスへ）
      SV.lid.visible = !mach && d.at !== 'server'; // マシンのころは中身（氷・コーヒー）が見えるようにふたなし
      SV.steam.visible = sv.n > 0 && sv.kind === 'hot' && G.srvR(sv) > 0; SV.steam.userData.tick(t);
      SV.g.visible = !held.has(id);
      if (!held.has(id)) SV.g.rotation.set(0, 0, 0);
      if (mach) {
        SV.g.userData.base = G.has(S, 'srvBig') ? 1.1 : 0.92;
        setZone(id, P[id].x, 0, P[id].z, 0.42, 0.8, 0.42);
        anchors['src:' + id] = P[id].clone().add(new THREE.Vector3(0, 0.3, 0));
        anchors['lab:' + id] = P[id].clone().add(new THREE.Vector3(0, 0.62, 0));
      }
    }
    if (mach) { // 空いている場所の敷物
      const R = B.rack;
      R.tray.scale.z = pads.length > 2 ? 1.75 : 1; R.tray.scale.x = pads.length > 1 ? 1 : 0.55;
      R.rings.forEach((r, i) => { r.visible = i < pads.length; if (r.visible) r.position.copy(pads[i]).sub(P.rack).divideScalar(R.g.userData.base || 1.22).setY(0.06); });
      setZone('rack', P.rack.x, 0, P.rack.z, pads.length > 1 ? 1.0 : 0.6, 0.8, pads.length > 2 ? 1.1 : 0.6).mark.position.y = 0.1; // 台の板より上に
    }
    // ケトル
    const K = B.kettle, ks = st.kettle;
    K.g.visible = !G.has(S, 'machine') && !held.has('kettle');
    if (P.stove) { K.g.position.copy(P.stove).add(new THREE.Vector3(-0.05, (B.stove.top || 0.1) * 1.22 + 0.01, 0)); K.g.userData.base = 1.22; K.g.rotation.set(0, -0.5, 0); K.body.rotation.z = 0; K.stream.visible = false; anchors['src:kettle'] = K.g.position.clone().add(new THREE.Vector3(0, 0.2, 0)); }
    K.steam.visible = ks.w >= 50 || ks.heat > 0; K.steam.userData.tick(t);
    B.stove.flame.visible = ks.heat > 0;
    B.stove.flame.children.forEach((f, i) => (f.scale.y = 0.8 + Math.sin(t * 20 + i) * 0.3));
    // コーヒーマシン
    for (const m of ['machine', 'machine2']) {
      const M = B[m], busy = st[m].busy > 0;
      M.light.material = toon(busy ? 0xff8a3a : 0x666666, busy ? { emissive: 0xff5a00 } : {});
      M.drops.forEach((o, i) => { o.visible = busy; o.position.set(i ? 0.02 : -0.02, 0.47 - ((t * 1.4 + i * 0.5) % 1) * 0.3, 0.14); });
    }
    // エスプレッソ
    const E = B.espresso, e = st.espresso;
    E.dosed.visible = e.dose || e.busy > 0;
    // 連数ぶん、カップもできたエスプレッソも横に並べる（1つずつ取れる）
    const nE = G.espN(S), gapOf = (n) => (n > 2 ? 0.17 : 0.3), csOf = (n) => (n > 2 ? 0.95 : n > 1 ? 1.25 : 1.45);
    const xOf = (i, n) => (i - (n - 1) / 2) * gapOf(n);
    const brewing = (e.cup || e.busy > 0) && !e.out;
    E.cups.forEach((c, i) => { c.visible = brewing && i < nE; c.position.x = xOf(i, nE); c.scale.setScalar(csOf(nE)); });
    // 左から1つ目、2つ目…（取ったら残りは左へ詰める）
    E.outs.forEach((o, i) => {
      o.visible = i < e.out && !held.has(G.outSrc(i));
      if (i < e.out) o.userData.setKind(e.kinds[i] || 'shot');
      o.position.x = xOf(i, e.out); o.scale.setScalar(csOf(e.out));
    });
    const two = nE > 1;
    E.light.material = toon(e.busy ? 0xff8a3a : 0x555555, e.busy ? { emissive: 0xff5a00 } : {});
    E.drops.forEach((m, i) => { m.visible = e.busy > 0; m.position.set((i ? 1 : -1) * (two ? 0.06 : 0.03), 0.22 - ((t * 1.5 + i * 0.5) % 1) * 0.12, 0.14); });
    if (P.espresso) {
      for (let i = 0; i < 4; i++) anchors['src:' + G.outSrc(i)] = P.espresso.clone().add(new THREE.Vector3(xOf(i, Math.max(1, e.out)) * 1.22, 0.2, 0.26));
      // カップごとに置き場所（泡ミルクを注ぐカップを選べる）。マシン全体より高くして先に当たるように
      if (e.out > 0) E.outs.forEach((o, i) => {
        if (i >= e.out) return;
        o.updateWorldMatrix(true, false); const w = o.getWorldPosition(new THREE.Vector3());
        setZone(G.outSrc(i), w.x, 0, w.z + 0.15, e.out > 2 ? 0.2 : e.out > 1 ? 0.3 : 0.45, 1.3, 0.75);
        anchors['drop:' + G.outSrc(i)] = w.clone().add(new THREE.Vector3(0, 0.2, 0));
      });
    }
    // スチーム
    for (const [w, pid] of [['wand', 'pitcher'], ['wand2', 'pitcher2']]) {
      const W = B[w], pt = st[pid];
      W.pitcher.visible = !held.has(pid);
      W.foam.visible = pt.foam;
      W.steam.visible = pt.busy > 0; W.steam.userData.tick(t * 2);
      if (P[w]) anchors['src:' + pid] = P[w].clone().add(new THREE.Vector3(-0.07, 0.3, 0.07));
    }
    // トースター・届いたパンと野菜
    const ts = st.toaster;
    const raw = ts.busy > 0 ? ts.k || 1 : 0, four = G.toastN(S) > 2; // 焼いている枚数だけパンが沈み、残りの口に焼けたトーストが見える
    B.toaster.slices.forEach((m, i) => {
      const on = i < raw;
      m.visible = i < Math.min(raw + ts.n, four ? 4 : 2);
      m.position.y = (B.toaster.top || 0.34) - (on ? 0.08 : four && i < 2 ? 0.04 : -0.03); m.position.z = four ? (i < 2 ? 0.09 : -0.09) : 0; // 4枚のときは手前を低くして、奥の2枚も見せる
      m.material = toon(on ? 0xffe2b4 : four && i > 1 ? 0xb87030 : 0xc98038);
    });
    B.bread.g.visible &&= st.basket.bread > 0; B.veg.g.visible &&= st.basket.veg > 0;
    // オーブン・ショーケース
    B.oven.win.visible = !B.oven.skin || st.oven.busy > 0; // モデルの窓の上に、焼いている間だけ光る窓
    B.oven.win.material = st.oven.busy ? ovenGlow : toon(0x1e1a18);
    ovenGlow.opacity = 0.62 + Math.sin(t * 4) * 0.12;
    B.case.cakes.forEach((c, i) => (c.visible = i < st.case.n - (held.has('case')&& i === st.case.n - 1 ? 1 : 0)));
    // ぴょこん（仕上がり）
    for (const id of Object.keys(V.pop || {})) {
      const o = B[id]; if (!o) continue;
      const k = V.pop[id]; if (o.g.userData.popK !== k) { o.g.userData.popK = k; o.g.userData.popT = 0.35; }
    }
    for (const o of Object.values(B)) { const u = o.g.userData; if (u.popT > 0) { u.popT -= dt; const s = 1 + Math.sin((1 - u.popT / 0.35) * Math.PI) * 0.12; const b = u.base || 1; o.g.scale.set(s * b, s * b, s * b); } else o.g.scale.setScalar(u.base || 1); }
    for (const id of L.front) { anchors['src:' + id] = P[id].clone().add(new THREE.Vector3(0, 0.45, 0)); anchors['lab:' + id] = P[id].clone().add(new THREE.Vector3(0, 0, 0.4)); }
    for (const id of [...L.shelf, ...L.row1, ...L.row2]) if (!anchors['src:' + id] || ['grinder', 'stand', 'stove', 'machine', 'espresso', 'wand', 'wand2', 'oven', 'toaster'].includes(id) || L.shelf.includes(id) || id === 'server' || id === 'case' || id === 'rack' || id === 'machine2') anchors['src:' + id] = P[id].clone().add(new THREE.Vector3(0, 0.25, 0));
    if (P.grinder) anchors['src:dose'] = P.grinder.clone().add(new THREE.Vector3(0.51, 0.12, 0.22));

    // 受け渡し台
    const cap = G.slotCap(S);
    const gap = Math.min(0.95, 3.65 / cap), slotX = (i) => -1.95 + gap / 2 + i * gap;
    const wk = G.hasWork(S);
    const zOf = (i) => (G.isWorkI(i) ? KZ : PZ), sOf = (i) => (G.isWorkI(i) ? 1.25 : 1.45);
    for (const i of [0, 1, 2, 3, 4, 5, ...[0, 1, 2, 3, 4, 5].map((j) => G.WO + j)]) {
      const j = i % G.WO, on = j < cap && (!G.isWorkI(i) || wk);
      const k = on ? S.slots[i] : null;
      if (!slotCups[i]) slotCups[i] = { k: null, g: null };
      const sc = slotCups[i];
      if (sc.k !== k) { if (sc.g) scene.remove(sc.g); sc.g = k ? mkCup(k) : null; sc.k = k; if (sc.g) { sc.g.scale.setScalar(sOf(i)); sc.g.userData.src = 'slot:' + i; scene.add(sc.g); sc.g.userData.popT = 0.3; } }
      if (sc.g) {
        sc.g.position.set(slotX(j), 0.03, zOf(i));
        sc.g.visible = !held.has('slot:' + i);
        const stale = G.isStale(S, i);
        if (sc.g.userData.stale !== stale) { // 時間切れはくすんだ色に
          sc.g.userData.stale = stale;
          sc.g.traverse((m) => { if (m.isMesh) { if (!m.userData.mat0) m.userData.mat0 = m.material; m.material = stale ? toon(m.userData.mat0.color.clone().lerp(new THREE.Color(0x8a8580), 0.55).getHex(), { transparent: m.userData.mat0.transparent, opacity: m.userData.mat0.opacity }) : m.userData.mat0; } });
        }
        const f = sc.g.userData.setFill;
        if (f) { // サーバーから注いでいる途中の量
          const pd = DR.find((d) => G.isSrv(d.src) && d.over === 'slot:' + i);
          const sv = pd ? G.srvOf(S, pd.src) : null;
          f(sv ? Math.min(1, sv.cupT / G.T.cupPour) : 0, k === 'glassIce' ? 'iced' : 'hot');
        }
        const u = sc.g.userData; if (u.popT > 0) { u.popT -= dt; sc.g.scale.setScalar(sOf(i) * (1 + Math.sin((1 - u.popT / 0.3) * Math.PI) * 0.15)); } else sc.g.scale.setScalar(sOf(i));
      }
      if (on) {
        const wz = G.isWorkI(i);
        setZone('slot:' + i, slotX(j), 0, zOf(i) + (wz ? 0.05 : 0), gap - 0.02, 0.6, wz ? 0.5 : 0.7).mark.position.y = 0.04; // 台の板より上に
        anchors['src:slot:' + i] = new THREE.Vector3(slotX(j), 0.25, zOf(i)); anchors['drop:slot:' + i] = anchors['src:slot:' + i];
      }
    }
    if (wk) anchors['drop:counter'] = anchors['drop:slot:' + Math.max(0, G.freeSpot(S, true))];
    // 受け渡し台・作業台の枠（空き）
    slotMarks.forEach((m, i) => { m.visible = i < cap; m.position.set(slotX(i), 0.03, PZ); m.scale.x = (gap - 0.12) / 0.75; });
    workMarks.forEach((m, i) => { m.visible = wk && i < cap; m.position.set(slotX(i), 0.015, KZ); m.scale.x = (gap - 0.12) / 0.75; });
    workBoard.visible = wk; workBoard.position.z = KZ;

    // お客さん
    const n = G.seats(S);
    const seatX = (i) => -2.0 + (i + 0.5) * (4.0 / n);
    anchors['drop:seat'] = new THREE.Vector3(seatX(0), 0.6, CZ); // 作り方の指: お客さんの席
    const alive = new Set();
    for (const c of S.cust) {
      alive.add(c.id);
      let p = people.get(c.id);
      if (!p) { p = { P: mkGuest(c.look), born: t, seed: (c.id * 1.37) % 4 }; people.set(c.id, p); scene.add(p.P.g); }
      const x = seatX(c.slot);
      const age = t - p.born;
      let y = 0.05, s = 1;
      if (age < 0.5) { const a = age / 0.5; y = -0.9 * (1 - a) ** 2 + 0.05; s = 0.8 + 0.2 * a; }
      const mood = c.mood === 'angry' ? 'angry' : c.mood ? 'happy' : c.pat / c.patMax > 0.5 ? 'ok' : c.pat / c.patMax > 0.25 ? 'meh' : 'bad';
      if (c.leave) { const a = 1 - c.leave / 1.4; y -= Math.max(0, a - 0.4) * 2.2; if (mood === 'happy') y += Math.abs(Math.sin(a * Math.PI * 3)) * 0.12 * (1 - a); }
      else y += Math.abs(Math.sin(t * 2 + p.seed)) * 0.015;
      p.P.g.position.set(x, y, CZ); p.P.g.scale.setScalar(s * p.P.size);
      setMood(p.P, mood, t, p.seed);
      if (!c.leave) setZone('cust:' + c.id, x, -0.2, CZ + 0.1, 1.0, 1.7, 0.9).mark.position.set(x, 0.03, CZ + 0.5);
      anchors['cust:' + c.id] = new THREE.Vector3(x, y + 1.5, CZ);
      anchors['drop:cust:' + c.id] = new THREE.Vector3(x, y + 0.45, CZ);
    }
    for (const [id, p] of people) if (!alive.has(id)) { scene.remove(p.P.g); people.delete(id); }

    // ホール係が運んでいる物: 受け渡し台からお客さんへ、ふわっと弧を描いて動く
    const flyNow = new Set();
    for (const f of S.fly || []) {
      const c = S.cust.find((x) => x.id === f.cid);
      if (!c) continue;
      flyNow.add(f.id);
      let g = flying.get(f.id);
      if (!g) { g = mkCup(f.k); g.traverse((m) => (m.castShadow = false)); flying.set(f.id, g); scene.add(g); }
      const a = Math.min(1, f.t / G.T.hallFly), e = a * a * (3 - 2 * a);
      const x0 = slotX(Math.min(f.i, cap - 1)), x1 = seatX(c.slot);
      g.position.set(x0 + (x1 - x0) * e, 0.03 + (0.5 - 0.03) * e + Math.sin(a * Math.PI) * 0.45, PZ + (CZ + 0.45 - PZ) * e);
      g.scale.setScalar(1.45 * (1 - 0.25 * e));
      g.rotation.z = Math.sin(a * Math.PI * 2) * 0.12;
    }
    for (const [id, g] of flying) if (!flyNow.has(id)) { scene.remove(g); flying.delete(id); }

    // 置ける所の光
    for (const [id, Z] of zones) {
      if (!Z.used) { Z.box.position.y = -99; Z.mark.visible = false; continue; }
      const on = DR.some((d) => V.can(d.src, id));
      Z.mark.visible = on;
      if (on) Z.mark.userData.glow(DR.some((d) => d.over === id), t);
      if (Z.box.position.y !== -99) anchors['drop:' + id] ??= Z.box.position.clone();
      if (!id.startsWith('cust:') && !id.startsWith('slot:')) anchors['drop:' + id] = Z.box.position.clone();
    }

    B.trash.tick(DR, V.can, dt);
    // 持ち運び中の物
    updateCarry(S, V, t);
    room.tick(G.dayProgress(S), !!S.finale); // 窓の外と部屋の明るさ
  }
  const slotMarks = [0, 1, 2, 3, 4, 5].map(() => { const m = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.01, 0.6, 2, 0.005), new THREE.MeshBasicMaterial({ color: 0xd9c09c })); scene.add(m); return m; });
  const workBoard = rbox(4.0, 0.03, 0.5, 0.015, 0xc9b294); workBoard.position.set(-0.05, 0.0, KZ); scene.add(workBoard); // 作業台
  const workMarks = [0, 1, 2, 3, 4, 5].map(() => { const m = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.01, 0.42, 2, 0.005), new THREE.MeshBasicMaterial({ color: 0xb59c7c })); scene.add(m); return m; });

  // ---------- 持ち運び ----------
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.75);
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let W = 1, H = 1;
  function setRay(x, y) { ndc.set((x / W) * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, cam); }
  function makeCarry(S, src) {
    if (src === 'kettle') return B.kettle.g;
    if (src === 'dripper') return B.dripper.g;
    if (G.isSrv(src)) return B[src].g;
    const item = G.itemOf(S, src);
    if (item) { const c = mkCup(item); c.scale.setScalar(1.7); if (item === 'shot' && G.outIdx(src) >= 0) c.children[0].visible = false; return c; } // マシンから取ったデミタスはソーサーなし
    if (src === 'bread') { const c = mkCup('breadP'); c.scale.setScalar(1.7); return c; }
    const map = { veg: 'veg', beans: 'beans', paper: 'paper', cups: 'cups', glasses: 'glasses', ice: 'ice', milk: 'milk', choco: 'choco', dough: 'dough' };
    if (src === 'beans') { const c = mkScoop(true); c.scale.setScalar(1.5); return c; }
    if (src === 'ice') { const c = mkIceScoop(true); c.scale.setScalar(1.5); return c; }
    if (src === 'milk') { const c = carton.g.clone(); c.scale.setScalar(1.1); return c; }
    if (map[src]) { const c = B[src].g.clone(); c.scale.setScalar(0.85); return c; }
    if (src === 'dose') return B.grinder.dose.clone();
    if (src === 'pitcher') return B.wand.pitcher.clone();
    if (src === 'pitcher2') return B.wand2.pitcher.clone();
    return null;
  }
  const isShared = (o) => Object.values(B).some((x) => x.g === o); // ケトル・ドリッパー・サーバーは置き場所の物をそのまま持つ
  function updateCarry(S, V, t) {
    const DR = V.drags || [];
    const live = new Set(DR.map((d) => d.id));
    for (const [id, c] of carries) if (!live.has(id)) { if (c.obj && c.obj.parent === scene && !isShared(c.obj)) scene.remove(c.obj); scene.remove(c.stream); carries.delete(id); }
    for (const dg of DR) {
      const key = dg.src + ':' + (G.itemOf(S, dg.src) || '');
      let c = carries.get(dg.id);
      if (!c) { c = { obj: null, key: '', pos: new THREE.Vector3(NaN, 0, 0), stream: cyl(0.025, 0.02, 1, 0x5a3420, 8) }; c.stream.visible = false; scene.add(c.stream); carries.set(dg.id, c); }
      if (c.key !== key) {
        if (c.obj && c.obj.parent === scene && !isShared(c.obj)) scene.remove(c.obj);
        c.obj = makeCarry(S, dg.src); c.key = key;
        if (c.obj) { if (!c.obj.parent) scene.add(c.obj); c.obj.visible = true; c.pos.set(NaN, 0, 0); }
      }
      if (c.obj) carryOne(S, V, t, dg, c);
    }
  }
  function carryOne(S, V, t, dg, c) {
    const carry = c.obj, carryPos = c.pos, srvStream = c.stream;
    carry.visible = true;
    setRay(dg.x, dg.y);
    const p = new THREE.Vector3();
    ray.ray.intersectPlane(plane, p);
    let goal = p, tilt = 0;
    const isK = dg.src === 'kettle';
    const canHere = dg.over && V.can(dg.src, dg.over);
    if (isK && (dg.over === 'dripper' || dg.over === 'server') && pos.server) {
      // 注ぐ姿勢: 注ぎ口がドリッパーの真上に来るように
      const dp = B.dripper.g.position;
      tilt = dg.pouring ? 0.7 : 0.25;
      goal = new THREE.Vector3(dp.x - 0.56, dp.y + 0.5, dp.z);
    } else if (G.isSrv(dg.src) && dg.over?.startsWith('slot:') && canHere) {
      // カップの右上で傾ける
      const a = anchors['drop:' + dg.over];
      tilt = dg.pouring ? 1.15 : 0.35;
      if (a) goal = new THREE.Vector3(a.x + 0.62, 0.95, a.z + 0.15);
    } else if (overTrash(dg, V.can)) {
      goal = besideTrash(p.clone(), B.trash.g.position);
    } else if (canHere) {
      const a = anchors['drop:' + dg.over];
      if (a) goal = p.clone().lerp(new THREE.Vector3(a.x, Math.max(0.6, a.y + 0.3), a.z), 0.5);
    }
    if (isNaN(carryPos.x)) carryPos.copy(goal); else carryPos.lerp(goal, 0.45);
    carry.position.copy(carryPos);
    if (isK) {
      carry.rotation.set(0, 0, 0);
      const K = B.kettle; K.body.rotation.z += (-tilt - K.body.rotation.z) * 0.3;
      K.stream.visible = !!dg.pouring;
      if (dg.pouring) {
        const tip = K.tip.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), K.body.rotation.z);
        const bottom = (B.dripper.g.position.y + 0.25 - carry.position.y) / carry.scale.y;
        const len = Math.max(0.05, tip.y - bottom);
        K.stream.position.set(tip.x, tip.y - len / 2, tip.z); K.stream.scale.y = len;
      }
    } else if (G.isSrv(dg.src)) {
      carry.rotation.z += (tilt - carry.rotation.z) * 0.3; carry.rotation.x = 0;
      srvStream.visible = !!dg.pouring;
      if (dg.pouring) {
        const lip = carry.localToWorld(new THREE.Vector3(-0.22, 0.42, 0));
        const bot = 0.33, len = Math.max(0.05, lip.y - bot);
        srvStream.position.set(lip.x, bot + len / 2, lip.z); srvStream.scale.set(1, len, 1);
      }
    } else carry.rotation.set(Math.sin(t * 4) * 0.05, 0, Math.sin(t * 3) * 0.05);
  }

  // ---------- 当たり判定 ----------
  const visibleChain = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  function pickAt(x, y) {
    setRay(x, y);
    const hits = ray.intersectObjects(scene.children, true);
    for (const h of hits) {
      if (!visibleChain(h.object) || h.object.userData.drop) continue;
      for (let o = h.object; o; o = o.parent) if (o.userData.src) return o.userData.src;
    }
    return null;
  }
  // 指の真下になければ、まわり（少しずつ広げて）でいちばん近い物をつかむ
  function pick(x, y) {
    const hit = pickAt(x, y);
    if (hit) return hit;
    for (const r of [12, 22]) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, h = pickAt(x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (h) return h;
    }
    return null;
  }
  function zoneAt(x, y, src) {
    setRay(x, y);
    const boxes = [...zones.values()].filter((z) => z.used && z.box.position.y > -50).map((z) => z.box);
    const out = [];
    for (const h of ray.intersectObjects(boxes, false)) { const id = h.object.userData.drop; if (id !== src && !out.includes(id)) out.push(id); }
    return out;
  }
  // 画面に重ねる表示の位置（canvas 内の px）
  const v3 = new THREE.Vector3();
  function project(name) {
    const a = anchors[name];
    if (!a) return null;
    v3.copy(a).project(cam);
    return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H };
  }
  let camDown = 0;
  function setCamDown(v) { if (Math.abs(v - camDown) < 1e-3) return; camDown = v; if (W > 1) resize(W, H); }
  function resize(w, h) {
    W = w; H = h;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    let halfW = 2.42, halfH = halfW / aspect;
    if (halfH < 3.1) { halfH = 3.1; halfW = halfH * aspect; }
    // 手前の棚を画面の下端に合わせ、余った分は上（壁・窓）に
    const bottomV = -2.55 - camDown;
    cam.left = -halfW; cam.right = halfW; cam.bottom = bottomV; cam.top = bottomV + halfH * 2;
    cam.updateProjectionMatrix();
  }
  return {
    sync, pick, zoneAt, project, resize,
    render: () => renderer.render(scene, cam),
    info: () => { let n = 0, tri = 0; scene.traverseVisible((o) => { if (o.isMesh) { n++; tri += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return { ...renderer.info.render, meshes: n, tris: Math.round(tri), geos: renderer.info.memory.geometries, px: renderer.getPixelRatio() }; }, // 自動テスト用
    destroy: () => { renderer.dispose(); },
  };
}
