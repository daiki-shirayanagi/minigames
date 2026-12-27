// ひだまり通りの 3D。左右6軒ずつの商店街と、12枚の屋根。店が開くと、その店の上の屋根だけが透きとおって、足もとに日だまりができる
import { THREE, mkRenderer, softShadow, grad, gradSoft, toon, loadModel, mesh, geo, rbox, cyl, sph, tor, grp, mkPerson, setMood, FOOT } from './scene3d.js';
import { STREET, SHOP_OF } from './story.js';
import { CAST, makeLook, seeded } from './people.js';
import { createStroll } from './stroll3d.js';

const LEN = 3.3, HALF = 2.5, WALL = 3.35, RIDGE = 5.1; // 1軒の幅 / 店先まで / 柱の高さ / 屋根のてっぺん
const zOf = (i) => -Math.floor(i / 2) * LEN, sideOf = (i) => (i % 2 ? 1 : -1);
const FRONT = { cafe: 'cafe', milk: 'milk', bakery: 'bakery', grocer: 'grocer', flower: 'flower', clock: 'clock', bike: 'bike', grill: 'grill', photo: 'photo', book: 'book', bath: 'bath', glass: 'glass' };
const OWNER = { cafe: 'sota', milk: 'milk', bakery: 'koharu', grocer: 'yao', flower: 'midori', clock: 'clock', bike: 'bike', grill: 'goro', photo: 'photo', book: 'shiori', bath: 'bath', glass: 'kaicho' };
const TOD = { // 時間帯: 空, 環境光, 日ざし, 日だまりの濃さ, 店の明かり
  day: { sky: 0xbfe0f5, hemi: 1.15, sun: 1.0, sunC: 0xfff0d0, beam: 1, lamp: 0 },
  rain: { sky: 0x93a3b0, hemi: 1.0, sun: 0.45, sunC: 0xdfe8f0, beam: 0.35, lamp: 0.5 },
  eve: { sky: 0xf0a870, hemi: 0.95, sun: 0.9, sunC: 0xffb070, beam: 0.8, lamp: 0.7 },
  night: { sky: 0x1c2444, hemi: 0.6, sun: 0.22, sunC: 0x9fb4ff, beam: 0.16, lamp: 1 },
};

const frontMats = new Map(); // 店の正面は、影の境目をやわらかく
const frontMat = (m) => { let f = frontMats.get(m); if (!f) { f = m.clone(); f.gradientMap = gradSoft; frontMats.set(m, f); } return f; };
function fit(src, side, w, h) { // 店の正面を通りに向けて、店先の線にそろえる
  const m = src.clone(true); m.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; m.updateMatrixWorld(true);
  m.traverse((o) => { if (o.isMesh) o.material = frontMat(o.material); });
  const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
  m.scale.setScalar(Math.min(w / s.z, h / s.y)); m.updateMatrixWorld(true); b.setFromObject(m);
  const c = b.getCenter(new THREE.Vector3());
  m.position.set(side < 0 ? -HALF - b.max.x : HALF - b.min.x, -b.min.y, -c.z);
  return m;
}
const beamGeo = (() => { // 屋根から床へ落ちる光
  let g; return () => (g ||= new THREE.CylinderGeometry(0.95, 1.3, 4.4, 32, 1, true));
})();
// 光の筒: ふちほど、下ほど、うすく消える
const beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(0xffe2a0) }, a: { value: 0 } },
  vertexShader: 'varying float vF; varying float vY; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-p.xyz))); vY = uv.y; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform vec3 c; uniform float a; varying float vF; varying float vY; void main(){ gl_FragColor = vec4(c, a * vF * vF * (0.25 + 0.75 * vY)); }' });
const glowTex = (() => { let t; return () => { if (t) return t; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), r = c.createRadialGradient(64, 64, 20, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(0.7, '#ffffffc0'); r.addColorStop(1, '#ffffff00'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); return (t = new THREE.CanvasTexture(cv)); }; })();


// ---------- 通りの絵（キャンバスで描いて貼る） ----------
const canvasTex = (w, h, draw, rep) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
};
const rnd = (seed) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
// 石だたみ: 目地のある敷石。1枚ごとに少し色がちがう
function paveTex(cols, rows, tones, grout, rep, seed = 1) {
  return canvasTex(512, 512, (c, W, H) => {
    const r = rnd(seed), w = W / cols, h = H / rows, g = 5;
    c.fillStyle = grout; c.fillRect(0, 0, W, H);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const off = j % 2 ? w / 2 : 0;
      for (const x of [i * w + off, i * w + off - W]) {
        c.fillStyle = tones[Math.floor(r() * tones.length)]; c.beginPath(); c.roundRect(x + g / 2, j * h + g / 2, w - g, h - g, 6); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x + g / 2 + 4, j * h + g / 2 + 2, w - g - 8, 3); // 上のふちの明るい線
        c.fillStyle = 'rgba(60,40,20,0.10)'; c.fillRect(x + g / 2 + 4, (j + 1) * h - g / 2 - 5, w - g - 8, 3);
      }
    }
  }, rep);
}
// 店の後ろの建物（2階）: しっくいの壁・窓・ひさし
const WALLS = [['#eadfc8', '#8a5a3c'], ['#d6e0d2', '#4f6b62'], ['#ecd6c2', '#9a5a44'], ['#d4dce2', '#4f5f7a'], ['#e8dcae', '#7a5a34'], ['#e2d0d2', '#7a4a52']];
const wallTexs = new Map();
function wallTex(v) {
  if (wallTexs.has(v)) return wallTexs.get(v);
  const [base, trim] = WALLS[v % WALLS.length];
  const t = canvasTex(512, 512, (c, W, H) => {
    c.fillStyle = base; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(90,60,30,0.09)'; c.lineWidth = 2; // 下見板の線
    for (let y = 20; y < H; y += 26) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.fillStyle = trim; c.fillRect(0, 0, W, 30); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 30, W, 7); // 軒
    c.fillStyle = 'rgba(255,255,255,0.22)'; for (let x = 10; x < W; x += 36) c.fillRect(x, 8, 20, 12);
    c.fillStyle = trim; c.fillRect(0, 0, 16, H); c.fillRect(W - 16, 0, 16, H); // 柱
    c.fillStyle = 'rgba(60,40,20,0.22)'; c.fillRect(0, H - 46, W, 46); // 腰壁
    const win = (x, w) => { // 2階の窓
      const y = 62, h = 108;
      c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(x - 5, y + 4, w + 14, h + 12);
      c.fillStyle = '#fbf6ea'; c.beginPath(); c.roundRect(x - 8, y - 8, w + 16, h + 16, 6); c.fill();
      const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#bfe0ee'); g.addColorStop(0.5, '#8fc0d8'); g.addColorStop(1, '#6fa6c4'); c.fillStyle = g; c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.moveTo(x + w * 0.15, y); c.lineTo(x + w * 0.4, y); c.lineTo(x + w * 0.1, y + h); c.lineTo(x, y + h); c.lineTo(x, y + h * 0.5); c.fill();
      c.fillStyle = '#fbf6ea'; c.fillRect(x + w / 2 - 3, y, 6, h); c.fillRect(x, y + h * 0.45, w, 6);
      c.fillStyle = trim; c.beginPath(); c.roundRect(x - 14, y + h + 8, w + 28, 12, 4); c.fill();
      if (v % 2 === 0) { c.fillStyle = '#5f9a5a'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + 6 + (k * (w - 12)) / 4, y + h + 6, 11, Math.PI, 0); c.fill(); } c.fillStyle = ['#f08a8a', '#f6d05a', '#f2a0c0'][v % 3]; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(x + 14 + (k * (w - 28)) / 3, y + h - 2, 5, 0, 7); c.fill(); } }
    };
    win(86, 100); win(326, 100);
  });
  wallTexs.set(v, t); return t;
}
const wallMats = new Map();
const wallMat = (v) => { let m = wallMats.get(v); if (!m) wallMats.set(v, (m = new THREE.MeshToonMaterial({ map: wallTex(v), gradientMap: gradSoft }))); return m; };
// そで看板: 建物から通りへ突き出た、たて書きの看板
const SIGN_C = { cafe: '#c0703a', milk: '#5b8bd9', bakery: '#d98a2f', grocer: '#4f8a3a', flower: '#d9708a', clock: '#3d405b', bike: '#2f9a95', grill: '#b8433a', photo: '#8a3a4a', book: '#2f6a52', bath: '#3f6fa8', glass: '#5a8aa0' };
function signBoard(id, side) {
  const x = SHOP_OF[id], name = [...x.name.replace(/\s/g, '')].slice(0, 7);
  const t = canvasTex(128, 384, (c, W, H) => {
    c.fillStyle = '#fff8e8'; c.beginPath(); c.roundRect(0, 0, W, H, 18); c.fill();
    c.fillStyle = SIGN_C[id] || '#7a4b2c'; c.beginPath(); c.roundRect(7, 7, W - 14, H - 14, 13); c.fill();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '56px sans-serif'; c.fillText(x.icon, W / 2, 52);
    const fam = getComputedStyle(document.body).fontFamily || 'sans-serif', step = Math.min(42, (H - 110) / name.length);
    c.fillStyle = '#fff8e8'; c.font = `bold ${Math.round(step * 0.92)}px ${fam}`;
    name.forEach((ch, k) => c.fillText(ch, W / 2, 104 + step * (k + 0.5)));
  });
  const mat = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
  const g = new THREE.Group(), b = new THREE.Mesh(geo(THREE.PlaneGeometry, 0.33, 0.99), mat); b.position.y = -0.56; g.add(b);
  const arm = rbox(1.6, 0.035, 0.035, 0.012, 0x3f574f); arm.position.set(side * 0.6, 0, 0); // 後ろの建物の壁から出た腕 arm.castShadow = false; g.add(arm);
  for (const dx of [-0.11, 0.11]) { const h = cyl(0.008, 0.008, 0.08, 0x3f574f, 6); h.position.set(dx, -0.04, 0); h.castShadow = false; g.add(h); }
  return g;
}

export function createStreet(canvas) {
  const renderer = mkRenderer(canvas);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xbfe0f5); scene.fog = new THREE.Fog(0xbfe0f5, 10, 34);
  const cam = new THREE.PerspectiveCamera(56, 1, 0.1, 60);
  const hemi = new THREE.HemisphereLight(0xfff4e4, 0x8a7460, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(sun, sun.target);
  { // 影: 通りぜんたいに、人と店と柱の影を落とす
    const z = -LEN * 2.5; sun.target.position.set(0, 0, z); sun.position.set(-3 * 2.2, 9 * 2.2, z + 6 * 2.2); sun.castShadow = true; softShadow(renderer, sun);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 13, bottom: -13, near: 1, far: 50 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03;
  }

  // 床・柱・はり
  const L = LEN * 6, mid = -L / 2 + LEN / 2;
  const flat = (w, d, map, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map, gradientMap: grad })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
  flat(14, L + 16, paveTex(4, 8, ['#b9a88f', '#b3a187', '#bfae96', '#b6a48b'], '#9c8a72', [14 / 2, (L + 16) / 2], 3), 0, 0, mid); // 店先の石だたみ
  flat(3.6, L + 16, paveTex(2, 2, ['#cdbda3', '#c6b59c', '#d2c3aa', '#c2b096'], '#a8967c', [3.6 / 2.4, (L + 16) / 2], 7), 0, 0.004, mid); // まん中の道
  for (const sx of [-1, 1]) { const e = rbox(0.09, 0.012, L + 16, 0.004, 0x9a8468); e.position.set(sx * 1.84, 0.006, mid); e.castShadow = false; scene.add(e); } // 道のふち
  const post = 0x4f6b62;
  for (let k = 0; k <= 6; k++) {
    const z = LEN / 2 - k * LEN;
    for (const s of [-1, 1]) {
      const p = cyl(0.07, 0.09, WALL, post, 12); p.position.set(s * (HALF - 0.08), WALL / 2, z); scene.add(p);
      const r = rbox(Math.hypot(HALF + 0.5, RIDGE - WALL), 0.09, 0.09, 0.03, post); r.position.set(s * (HALF + 0.5) / 2, (WALL + RIDGE) / 2, z); r.rotation.z = -s * Math.atan2(RIDGE - WALL, HALF + 0.5); scene.add(r);
    }
    const tie = rbox(HALF * 2, 0.06, 0.06, 0.02, post); tie.position.set(0, WALL, z); scene.add(tie);
  }
  const ridge = rbox(0.1, 0.1, L, 0.03, post); ridge.position.set(0, RIDGE, mid); scene.add(ridge);
  const sign = (() => { // 入口の看板
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 110; const c = cv.getContext('2d'); c.fillStyle = '#7a4b2c'; c.fillRect(0, 0, 512, 110); c.fillStyle = '#ffe9c0'; c.font = 'bold 62px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ひだまり通り', 256, 58);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.69), new THREE.MeshBasicMaterial({ map: t })); m.position.set(0, 3.75, LEN / 2 + 0.12); const b = rbox(3.36, 0.83, 0.1, 0.05, 0x4a2c1a); b.position.set(0, 3.75, LEN / 2 + 0.04); const back = m.clone(); back.rotation.y = Math.PI; back.position.z = LEN / 2 - 0.03; return grp(b, m, back); })(); scene.add(sign);

  // はりから下がる明かり（夕方から灯る）
  const bulb = new THREE.MeshToonMaterial({ color: 0xfff1c8, emissive: 0xffc860, emissiveIntensity: 0.25, gradientMap: grad });
  for (let k = 0; k <= 6; k++) {
    const z = LEN / 2 - k * LEN, cord = cyl(0.008, 0.008, 0.42, 0x3f574f, 6), shade = mesh(geo(THREE.ConeGeometry, 0.17, 0.13, 20, 1, true), toon(0x3f574f, { side: THREE.DoubleSide })), b = mesh(geo(THREE.SphereGeometry, 0.07, 14, 10), bulb);
    cord.position.set(0, WALL - 0.24, z); shade.position.set(0, WALL - 0.5, z); b.position.set(0, WALL - 0.56, z);
    for (const m of [cord, shade, b]) { m.castShadow = false; scene.add(m); }
  }
  // 通りの奥: 向こうの町なみと木
  const town = () => {
    const g = new THREE.Group(), z0 = LEN / 2 - 6 * LEN;
    [[-8.4, 4.4], [-5.0, 3.6], [-1.7, 4.9], [1.7, 3.9], [5.0, 4.6], [8.4, 3.5]].forEach(([x, h], j) => {
      const b = rbox(3.2, h, 2, 0.05, [0xcbbfa8, 0xb9c4b6, 0xd2bfae, 0xb8c0c8][j % 4]); b.position.set(x, h / 2, z0 - 7); b.castShadow = false; g.add(b);
      const f = new THREE.Mesh(geo(THREE.PlaneGeometry, 3.2, 3.3), wallMat(j + 1)); f.position.set(x, h - 1.65, z0 - 5.99); g.add(f);
      const cap = rbox(3.4, 0.16, 2.2, 0.05, 0x6b5546); cap.position.set(x, h + 0.05, z0 - 7); cap.castShadow = false; g.add(cap);
    });
    for (const [x, z, k] of [[-3.4, -2.6, 1], [3.5, -3.2, 1.15], [-6.6, -4.2, 1.3], [6.8, -3.8, 1.1]]) {
      const tr = cyl(0.07, 0.1, 1.1 * k, 0x7a5a3c, 8), top = sph(0.62 * k, 0x7fae6a), top2 = sph(0.42 * k, 0x8fbe78);
      tr.position.set(x, 0.55 * k, z0 + z); top.position.set(x, 1.45 * k, z0 + z); top.scale.y = 0.9; top2.position.set(x + 0.28 * k, 1.85 * k, z0 + z + 0.1); g.add(tr, top, top2);
    }
    scene.add(g); return g;
  };
  town();
  const gate = town(); gate.rotation.y = Math.PI; gate.position.z = mid * 2; gate.visible = false; // 入口の外の町なみ（ふり返れる徘徊モードだけ）

  // 12軒
  const soot = new THREE.Color(0x4d453d), glass = new THREE.Color(0xd8f0ff), frostC = new THREE.Color(0xf2f0ea);
  const shops = STREET.map((x, i) => {
    const s = sideOf(i), z = zOf(i), g = new THREE.Group(); g.position.z = z; g.userData.shop = x.id; scene.add(g);
    const wall = rbox(1.2, WALL, LEN - 0.05, 0.04, 0x8d8073); wall.position.set(s * (HALF + 1.55), WALL / 2, 0); g.add(wall);
    { // 後ろの建物の壁（2階の窓）と、屋根のふち
      const f = new THREE.Mesh(geo(THREE.PlaneGeometry, LEN - 0.05, WALL), wallMat(i * 5 + (s > 0 ? 2 : 0))); f.rotation.y = -s * Math.PI / 2; f.position.set(s * (HALF + 0.945), WALL / 2, 0); f.receiveShadow = true; g.add(f);
      const cap = rbox(1.34, 0.13, LEN - 0.02, 0.04, 0x6b5546); cap.position.set(s * (HALF + 1.52), WALL + 0.04, 0); g.add(cap);
    }
    const open = new THREE.Group(), shut = new THREE.Group(); g.add(open, shut);
    { const b = rbox(0.5, 2.5, LEN - 0.5, 0.04, 0xa39a8e); b.position.set(s * (HALF + 0.3), 1.25, 0); shut.add(b); }
    loadModel('front_closed').then((m) => { shut.clear(); shut.add(fit(m, s, LEN - 0.25, 3)); }, () => {});
    let asked = false;
    // 屋根の1枚
    const w = Math.hypot(HALF + 0.5, RIDGE - WALL), mat = new THREE.MeshBasicMaterial({ color: soot.clone(), transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
    const roof = new THREE.Mesh(geo(THREE.PlaneGeometry, w, LEN - 0.08), mat); roof.rotation.set(-Math.PI / 2, 0, 0); const rg = new THREE.Group(); rg.add(roof); rg.rotation.z = -s * Math.atan2(RIDGE - WALL, HALF + 0.5); rg.position.set(s * (HALF + 0.5) / 2, (WALL + RIDGE) / 2, 0); g.add(rg);
    const beam = new THREE.Mesh(beamGeo(), beamMat()); beam.position.set(s * 1.25, 2.15, 0); beam.rotation.z = s * 0.08; g.add(beam);
    const pool = new THREE.Mesh(geo(THREE.PlaneGeometry, 3, 3), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffdf90, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(s * 1.2, 0.012, 0); g.add(pool);
    const lamp = new THREE.Mesh(geo(THREE.PlaneGeometry, 2.6, 2.6), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffa850, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); lamp.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2; lamp.position.set(s * (HALF - 0.12), 1.3, 0); g.add(lamp);
    const drip = grp(...[0, 1, 2].map((k) => { const d = sph(0.035, 0x9fc8ee); d.scale.y = 2; d.userData.o = k * 0.37 + i * 0.13; d.position.set(s * (0.8 + k * 0.5), 3, (k - 1) * 0.7); return d; })); g.add(drip);
    return { id: x.id, g, s, z, open, shut, mat, beam, pool, lamp, drip, v: null, load() { if (asked) return; asked = true; { const sg = signBoard(x.id, s); sg.position.set(s * (HALF - 0.36), 3.02, -LEN * 0.24); open.add(sg); } loadModel('front_' + FRONT[x.id]).then((m) => open.add(fit(m, s, LEN - 0.15, 3.2)), () => { const b = rbox(0.6, 2.6, LEN - 0.4, 0.05, 0xe0a060); b.position.set(s * (HALF + 0.3), 1.3, 0); open.add(b); }); } };
  });

  // 人（立ち姿: 足の裏を地面に合わせる）
  let t = 0;
  function stand(look) {
    const P = mkPerson(look, true); P.calm = true; P.g.position.y = FOOT; const g = grp(P.g); g.scale.setScalar(0.72); scene.add(g); return { P, g, born: t };
  }
  const owners = {}, walkers = [], r = seeded(5);
  for (let i = 0; i < 9; i++) walkers.push({ look: makeLook(r), at: 1.5 + i * 1.3, sp: (i % 2 ? 1 : -1) * (0.35 + r() * 0.25), x: (i % 2 ? 1 : -1) * (0.35 + r() * 0.5), seed: i * 1.7, o: null });

  // 徘徊モードで通りにいる人（店を持たない人）。z の範囲を行き来する。sp 0 は立ったまま
  const extras = [['kaicho', -0.5, 0.35, 0.6, -7], ['kid', 0.75, 1.15, 0, -9], ['nagi', -1.75, 0, 0.95, 0.95], ['master', 1.0, 0, -16.2, -16.2]].map(([id, x, sp, hi, lo], i) => ({ id, look: CAST[id].look, x, sp, hi, lo, z: hi === lo ? hi : (hi + lo) / 2, seed: 20 + i * 1.3, o: null }));
  const FAR = -LEN * 5.4, NEAR = LEN / 2 + 0.7;
  const stroll = createStroll({ cam, stand, near: NEAR, far: FAR, shopAt: (id) => { const i = STREET.findIndex((x) => x.id === id); return { x: sideOf(i) * HALF, z: zOf(i), s: sideOf(i) }; } });
  const folk = []; // いま通りにいる人 [{ id, o }]
  const faceMe = (o, base, dt, id) => { // 店長が近くに来たら、そちらを向く
    const q = o.g.position, dx = stroll.p.x - q.x, dz = stroll.p.z - q.z, want = stroll.on && (stroll.chat === id || Math.hypot(dx, dz) < 2.6) ? Math.atan2(dx, dz) : base;
    o.g.rotation.y += Math.atan2(Math.sin(want - o.g.rotation.y), Math.cos(want - o.g.rotation.y)) * (1 - Math.exp(-dt * 6));
  };

  // 雨・ひだまり市のかざり・脚立
  const rain = (() => { const n = 160, p = new Float32Array(n * 6), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 11, y = 3 + Math.random() * 5, z = 3 - Math.random() * L; p.set([x, y, z, x + 0.03, y - 0.45, z], i * 6); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.6 })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; })();
  const fest = new THREE.Group(); fest.visible = false; scene.add(fest);
  for (let k = 0; k <= 6; k++) for (let i = 0; i < 9; i++) {
    const x = -HALF + 0.35 + i * ((HALF * 2 - 0.7) / 8), y = WALL - 0.12 - Math.sin((i / 8) * Math.PI) * 0.4, z = LEN / 2 - k * LEN, c = [0xff8a5c, 0xffd25c, 0x7fd0b0, 0xf28fb0][(i + k) % 4];
    if (i % 2) { const f = mesh(geo(THREE.ConeGeometry, 0.13, 0.26, 3), toon(c), x, y - 0.1, z); f.rotation.x = Math.PI; fest.add(f); } else { const b = sph(0.12, toon(c, { emissive: c, emissiveIntensity: 0.45 })); b.position.set(x, y - 0.08, z); b.scale.y = 1.2; fest.add(b); }
  }
  const ladder = new THREE.Group(); ladder.visible = false; scene.add(ladder);
  loadModel('ladder').then((m) => { const o = m.clone(true), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); o.scale.setScalar(2.9 / s.y); o.updateMatrixWorld(true); b.setFromObject(o); const c = b.getCenter(new THREE.Vector3()); o.position.set(-c.x, -b.min.y, -c.z); ladder.add(o); }, () => {});

  // 徘徊モードの歩く人: 端で折り返し、店長がすぐそばに来たら少し足を止める
  function pace(w, id, z, lo, hi, dt, put) {
    const g = w.o.g, d = Math.hypot(stroll.p.x - g.position.x, stroll.p.z - z), base = !w.sp ? 0 : w.sp > 0 ? Math.PI : 0;
    w.rest = d < 1.5 ? (w.rest || 0) + dt : 0;
    const stop = !w.sp || stroll.holds(id) || (w.rest > 0 && w.rest < 6);
    if (!stop) { z -= w.sp * dt; if ((z < lo && w.sp > 0) || (z > hi && w.sp < 0)) w.sp = -w.sp; put(z); }
    const f = t * (3 + Math.abs(w.sp) * 5) + w.seed;
    g.position.set(w.x, stop ? 0 : Math.abs(Math.sin(f)) * 0.05, z); w.o.P.step = stop ? null : f;
    if (stop) faceMe(w.o, base, dt, id); else g.rotation.y += Math.atan2(Math.sin(base - g.rotation.y), Math.cos(base - g.rotation.y)) * (1 - Math.exp(-dt * 6));
    setMood(w.o.P, stroll.chat === id ? stroll.mood : 'ok', t, w.seed);
  }

  // ---------- 毎フレーム ----------
  const camP = new THREE.Vector3(0, 1.9, 7), camT = new THREE.Vector3(0, 1.9, 0), wantP = new THREE.Vector3(), wantT = new THREE.Vector3();
  // 見渡す（朝の画面を左右になぞる）: いつものカメラから回した角度。大きく回すほど、通りのまん中へ寄る
  let pan = 0, panTo = 0, panOf = null; const panK = () => THREE.MathUtils.smoothstep(Math.abs(Math.atan2(Math.sin(pan), Math.cos(pan))), 0, 1.5), UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  let cuts = 0, view = 'off'; // 場面の切りかえの数 / いまのカメラ
  let first = true, aspect = 1;
  const amb = { hemi: 1, sun: 1, beam: 1, lamp: 0 }, sky = new THREE.Color(0xbfe0f5), tmp = new THREE.Color();
  // V: { open: Set, roof: Set, frost, tod, rain, fest, focus, ladder, me, wide }
  function sync(V, dt) {
    t += dt;
    if (stroll.on && !V.stroll) stroll.end();
    stroll.step(dt, folk.slice(), t); folk.length = 0;
    let back = false; // 見渡すのをやめて、いつものカメラへもどった
    if (!V.pan || panOf !== V.focus) { back = Math.abs(pan) > 0.05; pan = panTo = 0; panOf = V.focus; }
    pan += (panTo - pan) * (1 - Math.exp(-dt * 16));
    const wide = panK() > 0.02; // 見渡し中は、近くや後ろの人も見せる
    const k = first ? 1 : 1 - Math.exp(-dt * 1.6), T = TOD[V.tod === 'day' && V.rain ? 'rain' : V.tod] || TOD.day;
    for (const x of ['hemi', 'sun', 'beam', 'lamp']) amb[x] += (T[x] - amb[x]) * k;
    sky.lerp(tmp.set(T.sky), k); scene.background.copy(sky); scene.fog.color.copy(sky); sun.color.lerp(tmp.set(T.sunC), k);
    const lit = V.roof.size / 12; // 透きとおった屋根がふえるほど、通りぜんたいが明るい
    hemi.intensity = amb.hemi * (0.85 + 0.5 * lit); sun.intensity = amb.sun * (0.55 + 0.55 * lit);
    bulb.emissiveIntensity = 0.2 + amb.lamp * 1.6;
    shops.forEach((s, i) => {
      const op = V.open.has(s.id); if (op) s.load();
      s.open.visible = op; s.shut.visible = !op;
      const clear = V.roof.has(s.id) ? 1 : 0, fr = s.id === 'book' && V.frost ? 1 : 0;
      if (s.v === null) s.v = clear; else s.v += Math.sign(clear - s.v) * Math.min(Math.abs(clear - s.v), dt / 2.6);
      const v = s.v * s.v * (3 - 2 * s.v);
      s.mat.color.copy(soot).multiplyScalar(0.35 + 0.65 * Math.min(1, amb.hemi)).lerp(tmp.copy(fr ? frostC : glass).lerp(sky, 0.35), v); s.mat.opacity = 1 - v * (fr ? 0.25 : 0.72);
      const f = v * amb.beam * (fr ? 0.45 : 1); s.beam.material.uniforms.a.value = f * 0.3; s.pool.material.opacity = f * 0.34; s.beam.visible = s.pool.visible = f > 0.01;
      s.lamp.material.opacity = op ? amb.lamp * 0.55 : 0; s.lamp.visible = s.lamp.material.opacity > 0.01;
      s.drip.visible = !!V.rain && v < 0.5;
      if (s.drip.visible) for (const d of s.drip.children) { const a = (t * 0.7 + d.userData.o) % 1; d.position.y = 3.6 * (1 - a * a); }
      // 店の人
      const who = OWNER[s.id], show = op && !V.cast?.has(who) && V.tod !== 'night' && !(s.id === 'cafe' && !V.sota) && !(s.id === 'book' && V.frost && !V.roof.has('book'));
      if (show && !owners[s.id]) { const o = stand(CAST[who].look); o.g.position.set(s.s * 1.95, 0, s.z - 1.15); o.g.rotation.y = -s.s * 0.45; owners[s.id] = o; }
      if (owners[s.id]) { owners[s.id].g.visible = show && owners[s.id].g.position.distanceTo(cam.position) > (wide ? 1.4 : 2.9); if (show) { folk.push({ id: who, o: owners[s.id] }); faceMe(owners[s.id], -s.s * 0.45, dt, who); setMood(owners[s.id].P, stroll.chat === who ? stroll.mood : V.rain && lit < 0.6 ? 'ok' : 'happy', t, i); owners[s.id].g.position.y = Math.abs(Math.sin(t * 1.6 + i)) * 0.02; } }
    });
    // 通りを歩く人: 屋根が透きとおるほどふえる
    const n = V.tod === 'night' ? Math.floor(V.roof.size / 6) : Math.min(9, Math.floor(V.roof.size * 0.75) + (V.fest ? 3 : 0)), nn = stroll.on ? Math.max(2, n) : n;
    walkers.forEach((w, i) => {
      if (i < nn && !w.o) w.o = stand(w.look);
      if (!w.o) return; w.o.g.visible = i < nn; if (i >= nn) return;
      folk.push({ id: 'w' + i, o: w.o });
      if (stroll.on) { pace(w, 'w' + i, 2 - w.at, FAR, NEAR, dt, (z) => (w.at = 2 - z)); return; }
      w.at = (w.at + w.sp * dt + L + 4) % (L + 4); w.o.g.position.set(w.x, Math.abs(Math.sin(t * 5 + w.seed)) * 0.05, 2 - w.at); w.o.g.rotation.y = w.sp > 0 ? Math.PI : 0; { const near = w.o.g.position.distanceTo(cam.position); if (wide ? near < 1.6 : near < 3.4 || w.o.g.position.z > cam.position.z) w.o.g.visible = false; }
      w.o.P.step = t * 5 + w.seed; setMood(w.o.P, 'ok', t, w.seed);
    });
    for (const e of extras) {
      const here = stroll.on && !!V.folk?.has(e.id);
      if (here && !e.o) e.o = stand(e.look);
      if (!e.o) continue; e.o.g.visible = here; if (!here) continue;
      folk.push({ id: e.id, o: e.o }); pace(e, e.id, e.z, e.lo, e.hi, dt, (z) => (e.z = z));
    }
    stroll.lips();
    rain.visible = !!V.rain; if (V.rain) { const p = rain.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { let y = p.getY(i) - dt * 11; if (y < (Math.abs(p.getX(i)) < HALF ? 4.2 : 0.3)) y += 5; p.setY(i, y); p.setY(i + 1, y - 0.45); } p.needsUpdate = true; }
    fest.visible = !!V.fest; sign.visible = !V.wide && !V.bare;
    // カメラ: 選んでいる店の向かいから、ななめに見る
    const i = V.focus ? STREET.findIndex((x) => x.id === V.focus) : -1, sway = Math.sin(t * 0.35) * 0.12;
    if (i < 0) { wantP.set(sway * 2, 2.0, 7.0); wantT.set(0, V.wide ? 2.6 : 2.2, -4); }
    else { const s = sideOf(i), z = zOf(i); wantP.set(-s * 1.75 + sway, 2.05, z + 4.7); wantT.set(s * 1.55, 1.7, z - 0.1); }
    if (stroll.on) { const [a, b] = stroll.camera(); wantP.copy(a); wantT.copy(b); }
    gate.visible = stroll.on || wide;
    // 徘徊モードのカメラは、遅れずに付いていく。入る・出る・話す所は、カメラを流さずに切りかえる
    const now = !stroll.on ? 'off' : stroll.chat || (stroll.back ? 'back' : 'walk'), jump = now !== view || back; if (jump) { view = now; cuts++; }
    const ck = first || jump || stroll.on ? 1 : 1 - Math.exp(-dt * 2.6); camP.lerp(wantP, ck); camT.lerp(wantT, ck); cam.position.copy(camP);
    if (pan) { const k = panK(); dir.copy(camT).sub(camP).applyAxisAngle(UP, pan); cam.position.x *= 1 - k; cam.position.z += (Math.min(camP.z, 0.9) - camP.z) * k; cam.lookAt(dir.add(cam.position)); } else cam.lookAt(camT);
    stroll.hide();
    ladder.visible = !!V.ladder; if (i >= 0) ladder.position.set(sideOf(i) * 1.3, 0, zOf(i) - 0.5);
    first = false;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let W = 1, H = 1;
  const look = (rad) => { panTo += rad; };
  // 徘徊モードに入る。見渡していたら、その場所・その向き（奥か入口の近いほう）から
  function enter(id) { cam.getWorldDirection(dir); stroll.begin(id, Math.abs(pan) > 0.05 ? { z: cam.position.z, back: dir.z > 0 } : null); }
  // 画面のどこをタップしたか: 人 { who } → 店 { shop } → 地面 { x, z }（空なら、その向きの先）
  const v3 = new THREE.Vector3();
  function hit(x, y) {
    let who = null, best = 1e9;
    for (const { id, o } of folk) {
      if (!o.g.visible) continue;
      const p = o.g.position, d = p.distanceTo(cam.position); v3.copy(p).setY(1.5).project(cam); if (v3.z > 1 || d > best) continue;
      const hx = ((v3.x + 1) / 2) * W, y0 = ((1 - v3.y) / 2) * H; v3.copy(p).setY(0).project(cam); const y1 = ((1 - v3.y) / 2) * H;
      if (Math.abs(x - hx) < Math.max(20, (y1 - y0) * 0.24) && y > y0 - 6 && y < y1 + 6) { who = id; best = d; }
    }
    if (who) return { who };
    ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2); ray.setFromCamera(ndc, cam);
    const { origin: o, direction: d } = ray.ray, k = d.y < -0.01 ? -o.y / d.y : Infinity;
    if (k < Infinity && Math.abs(o.x + d.x * k) < HALF - 0.1) return { x: o.x + d.x * k, z: o.z + d.z * k };
    for (const h of ray.intersectObjects(shops.flatMap((s) => [s.open.visible ? s.open : s.shut, s.g.children[0]]), true)) for (let q = h.object; q; q = q.parent) if (q.userData.shop) return { shop: q.userData.shop };
    return { x: o.x + d.x * 8, z: o.z + d.z * 8 };
  }
  function resize(w, h, dy = 0) { W = w; H = h; aspect = w / h; renderer.setSize(w, h, false); cam.aspect = aspect; cam.fov = aspect < 0.8 ? 64 : 50; cam.clearViewOffset(); if (dy) cam.setViewOffset(w, h, 0, dy, w, h); cam.updateProjectionMatrix(); }
  return { sync, hit, look, enter, stroll, caller: () => stroll.caller(W, H), cuts: () => cuts, resize, render: () => renderer.render(scene, cam), info: () => renderer.info.render, destroy: () => { renderer.dispose(); renderer.forceContextLoss?.(); } };
}
