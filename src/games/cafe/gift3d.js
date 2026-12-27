// 特注の見せ場: 選んだ花が集まって、紙とリボンで包まれ、お客さんの手にわたる（Bouquet.svelte）
// 時間 T だけで絵が決まる。言葉と背景は Bouquet.svelte が、on(場面) を聞いて出す
import { THREE, mkRenderer, toon, mesh, rbox, sph, grp, mkPerson, setMood } from './scene3d.js';
import { stem, arrange, tuckAt, CONE } from './shop3d.js';
import { TONE } from './shops/flowers.js';
import { PAPERS } from './shops/custom.js';

const clamp = (x) => Math.max(0, Math.min(1, x)), mix = (a, b, k) => a + (b - a) * k;
const io = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, out = (x) => 1 - (1 - clamp(x)) ** 3;
const pop = (x) => { x = clamp(x); return x === 0 ? 0 : x === 1 ? 1 : 1 + 2 ** (-9 * x) * Math.sin((x * 9 - 0.75) * 2.1) ; }; // ぽんと出て、少しゆれて止まる
// 場面のはじまり（秒）
export const AT = { gather: 0, paper: 2.6, bow: 4, done: 4.9, give: 7, look: 8.1, react: 9.1 };
const STEPS = Object.keys(AT);

// 平らな紙が、花のうしろから丸まって包む。roll 0 平ら → 1 筒。形の決まりは shop3d.js の wrapping と同じ
function sheet(r1, h, col) {
  const NU = 48, NV = 6, G = new THREE.PlaneGeometry(1, 1, NU, NV), P = G.attributes.position;
  const m = mesh(G, toon(col, { side: THREE.DoubleSide, emissive: col, emissiveIntensity: 0.22 })); m.castShadow = m.receiveShadow = false; m.frustumCulled = false;
  m.userData.roll = (k) => {
    k = Math.max(0.02, k);
    for (let i = 0, j = 0; j <= NV; j++) for (let n = 0; n <= NU; n++, i++) {
      const v = 1 - j / NV, u = (n / NU) * 2 - 1, R = mix(CONE.r0, r1, v), a = u * Math.PI * k, full = u * Math.PI;
      const y = v * h + v * (CONE.rim(full - Math.PI / 2));
      P.setXYZ(i, (Math.sin(a) * R) / k, y, -R + ((1 - Math.cos(a)) * R) / k);
    }
    P.needsUpdate = true; G.computeVertexNormals();
  };
  return m;
}
function ribbon(col) {
  const dk = new THREE.Color(col).multiplyScalar(0.86).getHex(), bow = new THREE.Group(), side = [];
  for (const x of [-1, 1]) {
    const l = sph(0.075, col), L = grp(l), t = rbox(0.045, 0.17, 0.014, 0.006, col), Q = grp(t);
    l.position.x = 0.085; l.scale.set(1.25, 0.8, 0.45); L.rotation.z = x > 0 ? 0.2 : Math.PI - 0.2; t.position.y = -0.09; Q.rotation.z = x * 0.35;
    bow.add(L, Q); side.push({ L, Q, x });
  }
  const knot = sph(0.036, dk); knot.position.z = 0.025; bow.add(knot); bow.position.set(0, 0.17, 0.15);
  const BG = new THREE.TorusGeometry(0.115, 0.02, 10, 60), band = mesh(BG, toon(col)); band.rotation.set(Math.PI / 2, 0, -Math.PI / 2); band.position.y = 0.16;
  // 帯は見える割合だけ描く。並びが断面ごとなので、並べかえて根元から順に伸びるようにする
  const src = Array.from(BG.index.array), per = 6, order = [];
  for (let i = 0; i < 60; i++) for (let j = 0; j < 10; j++) for (let k = 0; k < per; k++) order.push(src[(j * 60 + i) * per + k]);
  BG.setIndex(order);
  return { g: grp(band, bow), set(k, t) {
    BG.setDrawRange(0, Math.floor(60 * io(k / 0.45)) * 60); band.visible = k > 0;
    const p = pop((k - 0.4) / 0.6); bow.visible = k > 0.4;
    knot.scale.setScalar(Math.max(0.01, p)); for (const { L, Q, x } of side) { L.scale.setScalar(Math.max(0.01, p)); Q.scale.set(1, Math.max(0.01, p), 1); Q.rotation.z = x * (0.35 + Math.sin(t * 2.4) * 0.05); }
  } };
}
// 舞うもの: 花びら・きらめき・ハート。それぞれ同じ形をまとめて描く
export function flock(sc, geo, mat, n, cols) {
  const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), c = new THREE.Color(); m.frustumCulled = false; sc.add(m);
  for (let i = 0; i < n; i++) m.setColorAt(i, c.set(cols[i % cols.length]));
  return (f) => { m.visible = !!f; if (!f) return; for (let i = 0; i < n; i++) { o.scale.setScalar(0); f(o, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; };
}
const rnd = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
export const petalGeo = () => { const g = new THREE.SphereGeometry(0.034, 8, 6); g.scale(1, 0.18, 0.7); return g; };
const starGeo = () => { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.009 : 0.036; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(s); };
const heartGeo = () => { const s = new THREE.Shape(), k = 0.05; s.moveTo(0, -k); s.bezierCurveTo(-1.9 * k, 0.15 * k, -0.9 * k, 1.35 * k, 0, 0.5 * k); s.bezierCurveTo(0.9 * k, 1.35 * k, 1.9 * k, 0.15 * k, 0, -k); return new THREE.ShapeGeometry(s, 10); };

// 花束の持ち方: 場所 y z、前へのかたむき rx、大きさ s。手は、紙の根元から高さ gy・軸から gx の所をにぎる（花束の中の長さ）。体格と花束を変えて、顔・手・花がぶつからない所を探して決めた
const HOLD = { y: -0.26, z: 0.38, rx: 0.42, s: 0.6, gy: 0.04, gx: 0.24, gz: -0.06 };
// 腕は肩の骨1本だけ。肩から手のまん中への向きと長さを、体のモデルから測る（服ごとに腕の長さと角度がちがう）
function armOf(g, bone) {
  const at = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Vector3(), l = []; let far = 0;
  g.updateMatrixWorld(true); bone.getWorldPosition(at);
  g.traverse((m) => {
    if (!m.isSkinnedMesh) return; const id = m.skeleton.bones.indexOf(bone), { skinIndex: I, skinWeight: W, position: P } = m.geometry.attributes; if (id < 0) return;
    for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === id) w += W.getComponent(i, k); if (w < 0.8) continue; m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); const d = v.distanceTo(at); far = Math.max(far, d); l.push([d, v.clone()]); }
  });
  const hand = l.filter(([d]) => d > far * 0.82); if (!hand.length) return null;
  for (const [, p] of hand) c.add(p); c.divideScalar(hand.length);
  return { len: c.distanceTo(at), dir: bone.worldToLocal(c).normalize() };
}
// joy: 4 満点 〜 0 / quiet: お供え。はしゃがず、しずかに受け取る / danger: 猫のいる家にユリ
export function createGift(canvas, { items, paper, look, joy, quiet, danger, calm, on }) {
  const r = mkRenderer(canvas, { alpha: true }); r.setClearColor(0, 0);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  sc.add(new THREE.HemisphereLight(0xfff4e0, 0x9a7a60, 1.8)); const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-2, 5, 4); sc.add(sun);
  // 花束
  const list = arrange(items), N = list.length, hold = new THREE.Group(), spin = new THREE.Group(); hold.add(spin); sc.add(hold);
  const fl = list.map((x, i) => { const g = new THREE.Group(), s = stem(x.f, 0.62, x.c); s.traverse((m) => (m.castShadow = false)); g.add(s); spin.add(g); const cut = tuckAt(s, x.to).map((m) => [m, m.scale.clone()]); return { ...x, g, s, cut, t0: 0.35 + (i / Math.max(1, N - 1)) * 1.05 }; });
  const wrap = new THREE.Group(); wrap.scale.setScalar(1.25); spin.add(wrap);
  const inner = sheet(CONE.custom, CONE.h, 0xfff6e6), outer = sheet(CONE.custom + 0.015, 0.4, PAPERS[paper]); inner.position.y = 0.02;
  const bow = ribbon(paper === '桃' || paper === '白' ? 0xe8476f : 0xfff3dc); wrap.add(inner, outer, bow.g);
  // お客さん。はじめから作っておき、モデルを読みこませる
  const P = mkPerson(look); P.calm = true; P.g.visible = false; sc.add(P.g); const kid = look.kid ? 0.14 : 0;
  // 舞うもの
  const tones = [...new Set(items.filter(([f]) => f !== 'euca').map(([, c]) => TONE[c]))], cols = tones.length ? tones : [TONE.緑];
  const flat = (o) => new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, ...o });
  const petals = flock(sc, petalGeo(), flat(), 90, cols), stars = flock(sc, starGeo(), flat({ depthWrite: false }), 46, [0xffd34d, 0xffffff, 0xffe9a0]), hearts = flock(sc, heartGeo(), flat(), 14, [0xff5d8a, 0xff8fb0]);
  let T = calm ? AT.give : 0, t = 0, at = -1, aspect = 1, moodAt = 0;

  function bouquet() {
    for (const [i, o] of fl.entries()) { // まわりに浮かんだ花が、らせんを描いてまん中へ
      const k = io((T - o.t0) / 1.15), show = out((T - i * 0.04) / 0.5), a0 = (i / N) * Math.PI * 2 + 0.6, tight = 1 - 0.3 * Math.sin(clamp((T - 2.2) / 1.2) * Math.PI);
      const R = (1 - k) * Math.min(0.62, aspect * 0.72), a = a0 + T * 0.5 * (1 - k) + k * 3.2;
      o.g.position.set(Math.cos(a) * R, (1 - k) * (rnd(i) * 0.62 - 0.12 + Math.sin(T * 2 + i) * 0.03) + Math.sin(k * Math.PI) * 0.22, Math.sin(a) * R * 0.7);
      o.g.rotation.set(0, mix(-o.to.a - 5, -o.to.a, k), 0); o.s.rotation.z = mix(-0.5 + rnd(i, 2), -o.to.tilt * tight, k); o.s.position.set(0.02 * k, (0.06 + o.to.h) * k, 0);
      o.g.scale.setScalar(Math.max(0.01, show * mix(0.72, 1, k))); for (const [m, z] of o.cut) m.scale.copy(z).multiplyScalar(Math.max(0.01, 1 - io((T - AT.paper) / 0.7))); // 紙を突きぬける葉は、包む前に落とす
    }
    const p = T - AT.paper; wrap.visible = p > 0;
    if (wrap.visible) for (const [m, d] of [[inner, 0], [outer, 0.3]]) { const q = p - d; m.visible = q > 0; m.userData.roll(io((q - 0.3) / 0.75)); m.position.z = -0.35 * (1 - out(q / 0.4)); m.position.y = (m === inner ? 0.02 : 0) - 0.55 * (1 - out(q / 0.4)); m.scale.setScalar(Math.max(0.01, out(q / 0.35))); }
    bow.set(clamp((T - AT.bow) / 0.85), t);
    const d = T - AT.done; // できあがり: 1回まわって見せる
    spin.rotation.y = mix(-0.9, 0, io(T / 2.6)) + (d > 0 ? io(d / 1.7) * Math.PI * 2 : 0);
    const b = d > 0 && d < 0.4 ? Math.sin((d / 0.4) * Math.PI) * 0.09 : 0; spin.scale.set(1 + b * 0.6, 1 + b, 1 + b * 0.6);
  }
  // 両手を、紙の根元へのばす。k 0〜1
  const arms = {}, V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
  function reach(k) {
    for (const [n, x] of [['armL', 1], ['armR', -1]]) {
      const b = P.bones[n], A = (arms[n] ??= armOf(P.g, b)); b.scale.setScalar(1); if (!A || k <= 0) continue;
      hold.updateMatrixWorld(true); P.g.updateMatrixWorld(true);
      hold.localToWorld(V.set(x * HOLD.gx, HOLD.gy, HOLD.gz)); b.getWorldPosition(W); V.sub(W); const d = V.length();
      b.parent.getWorldQuaternion(Q).invert(); V.applyQuaternion(Q).normalize(); b.quaternion.slerp(Q2.setFromUnitVectors(A.dir, V), k); b.scale.setScalar(mix(1, d / A.len, k)); // 長さの足りない分・余る分は、腕の大きさで合わせる
    }
  }
  function person(dt) {
    const g = T - AT.give, k = io(g / 0.9), L = T - AT.look, re = T - AT.react; P.g.visible = g > 0;
    const big = joy >= 3 && !quiet, hop = re > 0 && big && re < (joy === 4 ? 2.6 : 1.3) ? Math.abs(Math.sin(re * 6.2)) * (joy === 4 ? 0.11 : 0.06) : 0, y = hop - kid;
    const sad = re > 0 && joy === 0 ? io(re / 0.8) : 0, nod = re > 0 && (joy === 1 || quiet) ? Math.sin(clamp(re / 1.1) * Math.PI) : 0;
    // 花束は、手前からお客さんの胸の前へ
    // 先に手前へ出してから、あとから来たお客さんの手へ下ろす（同じ場所を通ると、体が花を突きぬける）
    const f = io((g + 0.35) / 0.5), e = io((g - 0.3) / 0.8), S = mix(1, HOLD.s, e), lift = re > 0 && joy >= 3 ? io(re / 0.5) * 0.02 : 0, sway = re > 0 && joy >= 2 ? Math.sin(re * 3) * 0.03 : 0;
    hold.position.set(0, mix(-0.18 * f, HOLD.y, e) + y * e + lift - sad * 0.03, mix(1.1 * f, HOLD.z, e));
    hold.scale.setScalar(S); hold.rotation.set(mix(0, HOLD.rx, e) + sad * 0.08, 0, sway);
    if (!P.g.visible) return;
    P.g.position.set((1 - out(g / 0.7)) * 1.5, y, 0); P.g.rotation.y = (1 - out(g / 0.7)) * -0.9; P.step = g < 0.6 ? t * 11 : null;
    const mood = re <= 0 ? 'ok' : joy >= 2 || (quiet && joy) ? 'happy' : joy === 1 ? 'ok' : danger ? 'bad' : 'meh';
    if (mood !== P.was) { P.was = mood; moodAt = t; } setMood(P, mood, t, 1.3);
    // 花束を見下ろし、よろこぶと顔を上げる
    const down = io(L / 0.35) * (1 - io(re / 0.35)); P.head.rotation.x += down * 0.26 + sad * 0.18 + nod * 0.2; P.head.rotation.z += sway * 1.4;
    if (P.head.scale) { const q = Math.min(1, (t - moodAt) / 0.3); P.head.scale.y = P.head.scale.x * (1 + Math.sin(q * Math.PI) * 0.05); }
    if (P.bones) reach(io((g - 0.55) / 0.55));
  }
  function air() {
    const d = T - AT.done, re = T - AT.react, mid = 0.5;
    const big = re > 0 && joy >= 3 && !quiet, few = re > 0 && (joy === 2 || (quiet && joy >= 2)), drop = re > 0 && joy === 0;
    petals((o, i) => {
      if (re <= 0) { // 集まる花のあとを追い、できあがりで外へ舞う
        if (d > 0) { const q = d - rnd(i, 3) * 0.12, a = rnd(i) * Math.PI * 2, v = 0.5 + rnd(i, 1) * 0.75, l = clamp(q / 1.9); if (q <= 0 || l >= 1 || i > 60) return; const g = out(l * 1.2); o.position.set(Math.cos(a) * v * g, mid + 0.1 + (rnd(i, 2) - 0.15) * 0.8 * g - l * l * 0.6, Math.sin(a) * v * g * 0.6); o.rotation.set(q * 5 + i, q * 3, i); o.scale.setScalar(1.1 * (1 - l ** 3)); }
        else if (T < 2.7) { const l = (T * 0.7 + rnd(i)) % 1, a = rnd(i, 1) * 6.28 + l * 4 + T * 0.4, R = (1 - l) * 0.85; if (i > 30) return; o.position.set(Math.cos(a) * R, 0.15 + rnd(i, 2) * 0.6 + l * 0.15, Math.sin(a) * R * 0.7); o.rotation.set(T * 3 + i, T * 2 + i, 0); o.scale.setScalar(Math.sin(l * Math.PI) * 0.7 * clamp(T * 2) * clamp((2.7 - T) * 3)); }
        return;
      }
      if (big || few) { const n = joy === 4 && !quiet ? 90 : big ? 50 : 16; if (i >= n) return; const l = (re * (0.2 + rnd(i) * 0.12) + rnd(i, 1)) % 1, age = re * 0.26 + 0.05; if (l > age && re < 4) return; o.position.set((rnd(i, 2) - 0.5) * 1.9 + Math.sin(re * 1.5 + i) * 0.08, 1.25 - l * 2, (rnd(i, 3) - 0.5) * 1.1 - 0.1); o.rotation.set(re * 2.4 + i, re * 1.7, i); o.scale.setScalar(1.25); }
      else if (drop && i < 3) { const l = clamp((re - 0.3 - i * 0.7) / 1.9); if (l <= 0 || l >= 1) return; o.position.set(0.06 + (i - 1) * 0.13 + Math.sin(l * 9) * 0.07, 0.3 - l * 1.1, 0.72); o.rotation.set(l * 5, i, l * 3); o.scale.setScalar(1.3 * (1 - l ** 4)); }
    });
    stars((o, i) => {
      const b = T - AT.bow - 0.35, src = re > 0 ? (big || few ? re : -1) : b; if (src <= 0) return;
      const n = re > 0 ? (joy === 4 && !quiet ? 46 : big ? 26 : 10) : 30; if (i >= n) return;
      const l = (src * 0.75 + rnd(i, 5)) % 1, a = rnd(i, 6 + Math.floor(src * 0.75 + rnd(i, 5))) * 6.28, R = 0.3 + rnd(i, 7) * 0.4;
      if (re > 0) o.position.set((i % 2 ? 1 : -1) * (0.4 + Math.abs(Math.cos(a)) * R * 0.6), 0.2 + Math.sin(a) * (R + 0.15), 0.3); else o.position.set(Math.cos(a) * R, 0.5 + Math.sin(a) * R * 0.95, 0.3);
      o.rotation.z = src + i; o.scale.setScalar(Math.sin(l * Math.PI) * (0.6 + rnd(i, 8) * 0.9) * (re > 0 ? 1 : clamp((AT.give + 0.3 - T) * 3)));
    });
    hearts(re > 0 && joy >= 3 && !quiet ? (o, i) => { if (i >= (joy === 4 ? 14 : 7)) return; const q = re - i * 0.16; if (q <= 0) return; const l = (q * 0.42) % 1; o.position.set((i % 2 ? 1 : -1) * (0.3 + rnd(i) * 0.2) + Math.sin(q * 3 + i) * 0.04, 0.1 + l * 0.95, 0.35); o.rotation.z = Math.sin(q * 3 + i) * 0.25; o.scale.setScalar(pop(l * 5) * (1 - l ** 4) * (0.45 + rnd(i, 1) * 0.45)); } : null);
  }
  function look3() { // 花束を見下ろす所から、お客さんの正面へ
    const k = io((T - AT.give + 0.2) / 1.1), near = io((T - AT.paper) / 2), w = 1 / Math.tan((cam.fov * Math.PI) / 360);
    const y0 = mix(0.42, 0.46, near), H0 = Math.max(1.3, 1.24 / aspect), H1 = Math.max(1.85, 1.16 / aspect), H = mix(H0, H1, k) * (T > AT.react && joy >= 2 ? 1 - 0.05 * out((T - AT.react) / 0.6) : 1), d = (H / 2) * w;
    const el = mix(mix(0.62, 0.42, near), 0.1, k), y = mix(y0, 0.34, k); cam.position.set(0, y + Math.sin(el) * d, Math.cos(el) * d); cam.lookAt(0, y, 0);
  }
  function render(dt) {
    t += dt; T += dt; const s = STEPS.findLastIndex((x) => T >= AT[x]); if (s !== at) { at = s; on?.(STEPS[s]); }
    bouquet(); person(dt); air(); look3(); r.render(sc, cam);
  }
  return {
    parts: { P, hold, wrap, fl, HOLD }, // 自動テスト用（花束と人がぶつかっていないかを調べる）
    render, skip() { T = Math.max(T, T < AT.done ? AT.done : AT.react); }, // 急ぐ人は、つぎの山場へ
    resize(w, h) { if (!w || !h) return; r.setSize(w, h, false); aspect = w / h; cam.aspect = aspect; cam.updateProjectionMatrix(); },
    destroy() { for (const m of [inner, outer]) m.geometry.dispose(); r.dispose(); r.forceContextLoss?.(); },
  };
}
