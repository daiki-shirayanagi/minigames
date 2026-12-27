// ひだまり通りの 3D。左右6軒ずつの商店街と、12枚の屋根。店が開くと、その店の上の屋根だけが透きとおって、足もとに日だまりができる
import { THREE, mkRenderer, softShadow, gradSoft, toon, loadModel, mesh, geo, rbox, cyl, sph, tor, grp, mkPerson, setMood, FOOT } from './scene3d.js';
import { STREET } from './story.js';
import { CAST, makeLook, seeded } from './people.js';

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
  const floor = mesh(new THREE.PlaneGeometry(14, L + 16), toon(0xb9a88f), 0, 0, mid); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  for (let i = -3; i < 24; i++) for (const x of [-1.2, 0, 1.2]) { const t = mesh(geo(THREE.PlaneGeometry, 1.1, 0.92), toon((i + Math.round(x)) % 2 ? 0xc6b59c : 0xbdab91), x, 0.004, 1.6 - i * 1.0); t.rotation.x = -Math.PI / 2; scene.add(t); }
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
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.69), new THREE.MeshBasicMaterial({ map: t })); m.position.set(0, 3.75, LEN / 2 + 0.12); const b = rbox(3.36, 0.83, 0.1, 0.05, 0x4a2c1a); b.position.set(0, 3.75, LEN / 2 + 0.04); return grp(b, m); })(); scene.add(sign);

  // 12軒
  const soot = new THREE.Color(0x4d453d), glass = new THREE.Color(0xd8f0ff), frostC = new THREE.Color(0xf2f0ea);
  const shops = STREET.map((x, i) => {
    const s = sideOf(i), z = zOf(i), g = new THREE.Group(); g.position.z = z; g.userData.shop = x.id; scene.add(g);
    const wall = rbox(1.2, WALL, LEN - 0.05, 0.04, 0x8d8073); wall.position.set(s * (HALF + 1.55), WALL / 2, 0); g.add(wall);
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
    return { id: x.id, g, s, z, open, shut, mat, beam, pool, lamp, drip, v: null, load() { if (asked) return; asked = true; loadModel('front_' + FRONT[x.id]).then((m) => open.add(fit(m, s, LEN - 0.15, 3.2)), () => { const b = rbox(0.6, 2.6, LEN - 0.4, 0.05, 0xe0a060); b.position.set(s * (HALF + 0.3), 1.3, 0); open.add(b); }); } };
  });

  // 人（立ち姿: 足の裏を地面に合わせる）
  function stand(look) {
    const P = mkPerson(look, true); P.calm = true; P.g.position.y = FOOT; const g = grp(P.g); g.scale.setScalar(0.72); scene.add(g); return { P, g };
  }
  const owners = {}, walkers = [], r = seeded(5);
  for (let i = 0; i < 9; i++) walkers.push({ look: makeLook(r), at: 1.5 + i * 1.3, sp: (i % 2 ? 1 : -1) * (0.35 + r() * 0.25), x: (i % 2 ? 1 : -1) * (0.35 + r() * 0.5), seed: i * 1.7, o: null });

  // 雨・ひだまり市のかざり・脚立
  const rain = (() => { const n = 160, p = new Float32Array(n * 6), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 11, y = 3 + Math.random() * 5, z = 3 - Math.random() * L; p.set([x, y, z, x + 0.03, y - 0.45, z], i * 6); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.6 })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; })();
  const fest = new THREE.Group(); fest.visible = false; scene.add(fest);
  for (let k = 0; k <= 6; k++) for (let i = 0; i < 9; i++) {
    const x = -HALF + 0.35 + i * ((HALF * 2 - 0.7) / 8), y = WALL - 0.12 - Math.sin((i / 8) * Math.PI) * 0.4, z = LEN / 2 - k * LEN, c = [0xff8a5c, 0xffd25c, 0x7fd0b0, 0xf28fb0][(i + k) % 4];
    if (i % 2) { const f = mesh(geo(THREE.ConeGeometry, 0.13, 0.26, 3), toon(c), x, y - 0.1, z); f.rotation.x = Math.PI; fest.add(f); } else { const b = sph(0.12, toon(c, { emissive: c, emissiveIntensity: 0.45 })); b.position.set(x, y - 0.08, z); b.scale.y = 1.2; fest.add(b); }
  }
  const ladder = new THREE.Group(); ladder.visible = false; scene.add(ladder);
  loadModel('ladder').then((m) => { const o = m.clone(true), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); o.scale.setScalar(2.9 / s.y); o.updateMatrixWorld(true); b.setFromObject(o); const c = b.getCenter(new THREE.Vector3()); o.position.set(-c.x, -b.min.y, -c.z); ladder.add(o); }, () => {});

  // ---------- 毎フレーム ----------
  const camP = new THREE.Vector3(0, 1.9, 7), camT = new THREE.Vector3(0, 1.9, 0), wantP = new THREE.Vector3(), wantT = new THREE.Vector3();
  let t = 0, first = true, aspect = 1;
  const amb = { hemi: 1, sun: 1, beam: 1, lamp: 0 }, sky = new THREE.Color(0xbfe0f5), tmp = new THREE.Color();
  // V: { open: Set, roof: Set, frost, tod, rain, fest, focus, ladder, me, wide }
  function sync(V, dt) {
    t += dt;
    const k = first ? 1 : 1 - Math.exp(-dt * 1.6), T = TOD[V.tod === 'day' && V.rain ? 'rain' : V.tod] || TOD.day;
    for (const x of ['hemi', 'sun', 'beam', 'lamp']) amb[x] += (T[x] - amb[x]) * k;
    sky.lerp(tmp.set(T.sky), k); scene.background.copy(sky); scene.fog.color.copy(sky); sun.color.lerp(tmp.set(T.sunC), k);
    const lit = V.roof.size / 12; // 透きとおった屋根がふえるほど、通りぜんたいが明るい
    hemi.intensity = amb.hemi * (0.85 + 0.5 * lit); sun.intensity = amb.sun * (0.55 + 0.55 * lit);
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
      if (owners[s.id]) { owners[s.id].g.visible = show && owners[s.id].g.position.distanceTo(cam.position) > 2.9; if (show) { setMood(owners[s.id].P, V.rain && lit < 0.6 ? 'ok' : 'happy', t, i); owners[s.id].g.position.y = Math.abs(Math.sin(t * 1.6 + i)) * 0.02; } }
    });
    // 通りを歩く人: 屋根が透きとおるほどふえる
    const n = V.tod === 'night' ? Math.floor(V.roof.size / 6) : Math.min(9, Math.floor(V.roof.size * 0.75) + (V.fest ? 3 : 0));
    walkers.forEach((w, i) => {
      if (i < n && !w.o) w.o = stand(w.look);
      if (!w.o) return; w.o.g.visible = i < n; if (i >= n) return;
      w.at = (w.at + w.sp * dt + L + 4) % (L + 4); w.o.g.position.set(w.x, Math.abs(Math.sin(t * 5 + w.seed)) * 0.05, 2 - w.at); w.o.g.rotation.y = w.sp > 0 ? Math.PI : 0; { const near = w.o.g.position.distanceTo(cam.position); if (near < 3.4 || w.o.g.position.z > cam.position.z) w.o.g.visible = false; }
      w.o.P.step = t * 5 + w.seed; setMood(w.o.P, 'ok', t, w.seed);
    });
    rain.visible = !!V.rain; if (V.rain) { const p = rain.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { let y = p.getY(i) - dt * 11; if (y < (Math.abs(p.getX(i)) < HALF ? 4.2 : 0.3)) y += 5; p.setY(i, y); p.setY(i + 1, y - 0.45); } p.needsUpdate = true; }
    fest.visible = !!V.fest; sign.visible = !V.wide && !V.bare;
    // カメラ: 選んでいる店の向かいから、ななめに見る
    const i = V.focus ? STREET.findIndex((x) => x.id === V.focus) : -1, sway = Math.sin(t * 0.35) * 0.12;
    if (i < 0) { wantP.set(sway * 2, 2.0, 7.0); wantT.set(0, V.wide ? 2.6 : 2.2, -4); }
    else { const s = sideOf(i), z = zOf(i); wantP.set(-s * 1.75 + sway, 2.05, z + 4.7); wantT.set(s * 1.55, 1.7, z - 0.1); }
    const ck = first ? 1 : 1 - Math.exp(-dt * 2.6); camP.lerp(wantP, ck); camT.lerp(wantT, ck); cam.position.copy(camP); cam.lookAt(camT);
    ladder.visible = !!V.ladder; if (i >= 0) ladder.position.set(sideOf(i) * 1.3, 0, zOf(i) - 0.5);
    first = false;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let W = 1, H = 1;
  function pick(x, y) { ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2); ray.setFromCamera(ndc, cam); for (const h of ray.intersectObjects(shops.flatMap((s) => [s.open.visible ? s.open : s.shut, s.g.children[0]]), true)) for (let o = h.object; o; o = o.parent) if (o.userData.shop) return o.userData.shop; return null; }
  function resize(w, h, dy = 0) { W = w; H = h; aspect = w / h; renderer.setSize(w, h, false); cam.aspect = aspect; cam.fov = aspect < 0.8 ? 64 : 50; cam.clearViewOffset(); if (dy) cam.setViewOffset(w, h, 0, dy, w, h); cam.updateProjectionMatrix(); }
  return { sync, pick, resize, render: () => renderer.render(scene, cam), info: () => renderer.info.render, destroy: () => { renderer.dispose(); renderer.forceContextLoss?.(); } };
}
