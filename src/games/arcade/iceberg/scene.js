// オーロラ氷山の3D。進行（game.js）の知らせを受けて、ボール、光、カメラを動かす。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, coinFace, starTile, star } from '../../medal/theme.js';
import { SHAPES, BALL } from './table.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const Y = { t1: 0, t2: 2.1, t3: 4.3, rush: 12 };       // 皿の高さ
const IN = { t1: 0.5, t2: 0.75, t3: 0.25, rush: 0.5 }; // ボールが出てくる向き（game.js の START と同じ。× π）
const SEA = -4.4, CUP = 0.42;                          // 海面 / 穴の深さ
const RING_TILT = 1.0;                                // ラッシュの輪を手前に傾ける角度
// 穴の色 [ふちと光, 底]
const COLOR = { up: ['#ff5fae', '#d3156f'], out: ['#5f7896', '#22344c'], gem: ['#7df0ff', '#0b7f9e'], torch: ['#ffb347', '#a84a08'], pay: ['#6fa8ff', '#1b4fc0'], hold: ['#ffe066', '#a87a00'], q: ['#c58cff', '#6a25c4'], rush: ['#7dffc8', '#04926a'], end: ['#ff6b6b', '#a3142b'] };
const colorOf = (h) => COLOR[h.hold ? 'hold' : h.t];
// 皿の断面の高さ
function heightAt(S, r) {
  const o = S.P + S.hole + 0.25, i = S.P - S.hole - 0.25;
  return r > o ? (r - o) * 0.3 : r < i ? (i - r) * 0.35 : 0;
}

function labelTex(h) {
  const [rim, base] = colorOf(h);
  return canvasTex(160, (g, s) => {
    const c = s / 2, grd = g.createRadialGradient(c, c, 4, c, c, c);
    grd.addColorStop(0, rim); grd.addColorStop(0.75, base); grd.addColorStop(1, base);
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const text = (t, size, y) => {
      g.font = `900 ${size}px "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", system-ui, sans-serif`;
      g.lineWidth = size * 0.2; g.strokeStyle = 'rgba(6,14,40,.85)'; g.strokeText(t, c, y); g.fillStyle = '#fff'; g.fillText(t, c, y);
    };
    if (h.t === 'rush') { g.fillStyle = '#fff'; star(g, c, c, 58, 25); g.lineWidth = 12; g.strokeStyle = 'rgba(6,14,40,.7)'; g.stroke(); g.fill(); }
    else if (h.hold) { text(h.label, 70, c - 14); text('HOLD', 34, c + 38); }
    else if (h.t === 'end') { text('END', 50, c - 20); text(`×${h.x}`, 50, c + 32); }
    else text(h.label, h.t === 'out' ? 52 : h.t === 'gem' || h.t === 'torch' ? 78 : h.t === 'up' ? 84 : 74, c + 4);
  });
}

// ごつごつした氷の壁。上ほど白く、下ほど青い
function iceWall(r0, r1, y0, y1, rows, seg, rough) {
  const pos = [], col = [], a = new THREE.Color('#a6def5'), b = new THREE.Color('#0f62ad'), c = new THREE.Color();
  const grid = [];
  for (let j = 0; j <= rows; j++) {
    const k = j / rows, y = y0 + (y1 - y0) * k, edge = j === rows ? 0 : 1;
    grid.push(Array.from({ length: seg }, (_, i) => {
      const t = ((i + (j % 2) / 2) / seg) * TAU, r = r0 + (r1 - r0) * k + edge * rnd(-0.2, 1) * rough;
      return [Math.cos(t) * r, y + edge * rnd(-0.3, 0.3) * rough, Math.sin(t) * r];
    }));
  }
  const tri = (...p) => { const w = Math.random() * 0.14; for (const v of p) { pos.push(...v); c.copy(b).lerp(a, clamp((v[1] - y0) / (y1 - y0) + w)); col.push(c.r, c.g, c.b); } };
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const n = (i + 1) % seg, A = grid[j], B = grid[j + 1];
    if (j % 2) { tri(A[i], B[n], A[n]); tri(A[i], B[i], B[n]); } else { tri(A[i], B[i], A[n]); tri(A[n], B[i], B[n]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function penguin() {
  const part = (geo, color, x, y, z, sx = 1, sy = 1, sz = 1, rz = 0) => {
    geo.rotateZ(rz); geo.scale(sx, sy, sz); geo.translate(x, y, z);
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv');
    return geo;
  };
  const ball = (r) => new THREE.SphereGeometry(r, 20, 14), ink = '#1d2b4f';
  return mergeGeometries([
    part(ball(0.5), ink, 0, 0.62, 0, 1, 1.25, 0.95), part(ball(0.42), '#f7fbff', 0, 0.56, 0.17, 0.95, 1.2, 0.85),
    part(ball(0.36), ink, 0, 1.35, 0), part(ball(0.17), '#f7fbff', -0.13, 1.36, 0.24), part(ball(0.17), '#f7fbff', 0.13, 1.36, 0.24),
    part(ball(0.055), '#0a0f22', -0.12, 1.4, 0.39), part(ball(0.055), '#0a0f22', 0.12, 1.4, 0.39),
    part(new THREE.ConeGeometry(0.1, 0.26, 12).rotateX(Math.PI / 2), '#ff9d2e', 0, 1.29, 0.48),
    part(ball(0.18), '#ff9d2e', -0.2, 0.05, 0.2, 1, 0.4, 1.4), part(ball(0.18), '#ff9d2e', 0.2, 0.05, 0.2, 1, 0.4, 1.4),
    part(ball(0.3), ink, -0.52, 0.7, 0, 0.32, 1.15, 0.7, -0.25), part(ball(0.3), ink, 0.52, 0.7, 0, 0.32, 1.15, 0.7, 0.25),
  ]);
}

// 空のオーロラと、それを映す海
const AURORA = `
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.99,78.23)),dot(i+vec2(1,0),vec2(12.99,78.23)),dot(i+vec2(0,1),vec2(12.99,78.23)),dot(i+vec2(1,1),vec2(12.99,78.23))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
  vec3 aurora(vec2 p,float t,float k){
    vec3 c=vec3(0.);
    for(int i=0;i<3;i++){ float fi=float(i); float w=n2(vec2(p.x*1.6+fi*7.3+t*.12,t*.09+fi))*.5+n2(vec2(p.x*4.+t*.2,fi*3.1))*.16; float d=p.y-(fi*.13+w*.34);
      float b=smoothstep(-.03,.03,d)*exp(-max(d,0.)*(5.5-k*1.6)); float ray=.6+.4*n2(vec2(p.x*26.+fi*9.,t*.7));
      c+=mix(vec3(.12,1.,.62),mix(vec3(.35,.45,1.),vec3(1.,.3,.75),fi*.5),clamp(d*2.4+fi*.22,0.,1.))*b*ray; }
    return c*(.5+k*.12);
  }`;
function skyMat() {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform float t,k; ${AURORA}
      void main(){ vec3 v=normalize(d); float a=atan(v.x,-v.z); vec3 c=mix(vec3(.02,.07,.17),vec3(.012,.018,.07),clamp(v.y*1.6,0.,1.));
        vec2 g=vec2(a*46.,v.y*60.); vec2 i=floor(g); float h=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453); vec2 o=fract(g)-.5; c+=step(.965,h)*smoothstep(.16,.0,length(o))*(.5+.5*sin(t*2.+h*90.));
        c+=aurora(vec2(a*.9,v.y*1.1),t,k); gl_FragColor=vec4(c,1.); }`,
  });
}
function seaMat() {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 } }, fog: false,
    vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; uniform float t,k; ${AURORA}
      void main(){ float r=length(p); float w=n2(p*.55+vec2(t*.25,-t*.2))+.5*n2(p*1.3-vec2(t*.3,t*.1));
        vec3 c=mix(vec3(.03,.2,.36),vec3(.012,.05,.14),smoothstep(9.,30.,r)); c+=vec3(.25,.7,.85)*smoothstep(1.02,1.2,w)*.22;
        c+=vec3(.35,.85,1.)*(1.-smoothstep(10.,15.,r+w*1.6))*.32;
        vec2 q=vec2(p.x*.045+w*.05,(-p.y+16.)*.022); c+=aurora(q,t,k)*.34*smoothstep(8.,18.,r); gl_FragColor=vec4(c,1.); }`,
  });
}

export function createScene(canvas, G) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const maxPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(maxPR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#0a1c3c', 60, 170);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400), target = new THREE.Vector3();

  scene.add(new THREE.HemisphereLight('#bfe3ff', '#16406e', 0.8));
  const moon = new THREE.DirectionalLight('#eaf4ff', 1.7);
  moon.position.set(-11, 26, 10); moon.castShadow = true;
  moon.shadow.mapSize.set(1536, 1536); moon.shadow.normalBias = 0.04;
  Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 4, far: 60 });
  const glow = new THREE.PointLight('#4dffc0', 0, 40, 1.4);
  glow.position.set(0, 12, 4);
  scene.add(moon, glow);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), skyMat());
  const sea = new THREE.Mesh(new THREE.CircleGeometry(190, 64).rotateX(-Math.PI / 2), seaMat());
  sea.position.y = SEA;
  scene.add(sky, sea);

  // ---------- 氷山 ----------
  const ice = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.22, metalness: 0.05, emissive: '#0c3f74', emissiveIntensity: 0.35 });
  const snow = new THREE.MeshStandardMaterial({ color: '#9ccdec', roughness: 0.28, emissive: '#0d3f7a', emissiveIntensity: 0.22, side: THREE.DoubleSide });
  const rail = new THREE.MeshStandardMaterial({ color: '#d8f3ff', roughness: 0.15, emissive: '#58b8f0', emissiveIntensity: 0.35 });
  const shaded = (geo, mat, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  shaded(iceWall(12.6, 9.75, SEA - 0.6, 0.45, 4, 34, 0.9), ice);
  // まわりの流氷
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, TAU), d = rnd(16, 58), s = rnd(0.7, 2.6), m = shaded(iceWall(s * 1.15, s * 0.95, 0, 0.55, 1, 9, 0.25), ice);
    const top = shaded(new THREE.CircleGeometry(s * 0.95, 9).rotateX(-Math.PI / 2), snow, m); top.position.y = 0.55;
    m.position.set(Math.cos(a) * d, SEA - 0.1, Math.sin(a) * d); m.castShadow = false;
  }

  const tiers = {};
  function tier(id) {
    const S = SHAPES[id], holes = G.HOLES[id], n = holes.length, g = new THREE.Group(), ro = S.P + S.hole + 0.25, ri = S.P - S.hole - 0.25;
    g.position.y = Y[id];
    const lathe = (pts) => shaded(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 96), snow, g);
    lathe([[ro, 0], [S.R, heightAt(S, S.R)], [S.R + 0.02, heightAt(S, S.R) + 0.5]]);
    lathe([[S.in - 0.02, heightAt(S, S.in) + 0.5], [S.in, heightAt(S, S.in)], [ri, 0]]);
    const rim = shaded(new THREE.TorusGeometry(S.R + 0.16, 0.17, 12, 96).rotateX(Math.PI / 2), rail, g); rim.position.y = heightAt(S, S.R) + 0.5;
    // 回る皿。穴は本当に抜いてある
    const disc = new THREE.Group(); g.add(disc);
    const shape = new THREE.Shape(); shape.absarc(0, 0, ro, 0, TAU);
    const cut = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, TAU, true); shape.holes.push(p); };
    cut(0, 0, ri);
    const at = (i) => { const a = (i / n) * TAU; return [Math.cos(a) * S.P, Math.sin(a) * S.P]; };
    holes.forEach((_, i) => { const [x, z] = at(i); cut(x, -z, S.hole); });
    shaded(new THREE.ShapeGeometry(shape, 24).rotateX(-Math.PI / 2), id === 'rush' ? own(snow, '#8fd6d8') : snow, disc);
    // 穴の間の仕切り。色で大きな当たりの位置がわかるよう、穴の外側に光の弧も付ける
    const spike = new THREE.ConeGeometry(0.15, 0.62, 6).translate(0, 0.3, 0);
    const posts = new THREE.InstancedMesh(spike, rail, n), m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; posts.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * S.P, 0, Math.sin(a) * S.P)); }
    posts.castShadow = true; disc.add(posts);
    const cups = holes.map((h, i) => {
      const [x, z] = at(i), [c] = colorOf(h), o = new THREE.Group();
      o.position.set(x, 0, z); disc.add(o);
      const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, roughness: 0.3 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(S.hole, 0.09, 10, 36).rotateX(Math.PI / 2), mat); ring.position.y = 0.02;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(S.hole, S.hole * 0.94, CUP, 32, 1, true).translate(0, -CUP / 2, 0), new THREE.MeshStandardMaterial({ color: colorOf(h)[1], side: THREE.BackSide, roughness: 0.6 }));
      const tex = labelTex(h);
      const face = new THREE.Mesh(new THREE.CircleGeometry(S.hole * 0.95, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.6 }));
      face.position.y = -CUP;
      o.add(ring, wall, face);
      return { o, mat, face, flash: 0, x, z };
    });
    scene.add(g);
    return (tiers[id] = { S, g, disc, cups, holes });
  }
  function own(m, color) { const c = m.clone(); c.color.set(color); return c; }
  for (const id of ['t1', 't2', 't3', 'rush']) tier(id);
  shaded(iceWall(6.9, 6.35, 0.1, Y.t2 + 0.45, 3, 30, 0.22), ice);
  shaded(iceWall(4.1, 3.62, Y.t2 + 0.1, Y.t3 + 0.35, 3, 22, 0.2), ice);
  // 頂上の水晶
  const crystal = new THREE.MeshStandardMaterial({ color: '#9ff5e0', emissive: '#2fe0a8', emissiveIntensity: 0.6, roughness: 0.1, flatShading: true });
  const crown = new THREE.Group(); crown.position.y = Y.t3;
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * TAU, mid = i === 6, h = mid ? 2.0 : rnd(0.9, 1.3), m = shaded(new THREE.CylinderGeometry(0, mid ? 0.5 : 0.3, h, 6).translate(0, h / 2, 0), crystal, crown);
    if (!mid) { m.position.set(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68); m.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); }
  }
  scene.add(crown);
  const ring = tiers.rush.g; ring.visible = false;
  // 輪の下側と、まわりの光
  shaded(new THREE.CylinderGeometry(4.45, 2.6, 1.1, 48, 1, true).translate(0, -0.55, 0), own(snow, '#3f9fa8'), ring);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.08, 10, 90).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8dffd6' }));
  halo.position.y = 0.6; ring.add(halo);

  // ---------- ペンギン ----------
  const pengMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), pengGeo = penguin();
  const pengs = [[-2.6, -10.9, 1.5], [0, -11.2, 1.7], [2.7, -10.9, 1.5], [-8.6, 8.4, 1.5], [8.7, 8.3, 1.4]].map(([x, z, s], i) => {
    const m = shaded(pengGeo, pengMat); m.position.set(x, 0, z); m.scale.setScalar(s);
    const back = z < 0, floe = shaded(iceWall(2.1, 1.7, -0.9, 0, 1, 9, 0.3), ice, scene); floe.position.set(x, back ? 0 : -1.6, z);
    const top = shaded(new THREE.CircleGeometry(1.7, 9).rotateX(-Math.PI / 2), snow, floe);
    top.receiveShadow = true;
    return { m, y: floe.position.y, i, hop: 0 };
  });

  // ---------- ボール ----------
  const ballGeo = new THREE.SphereGeometry(BALL * 1.12, 28, 20), ballTex = canvasTex(128, (g, w, h) => {
    g.fillStyle = '#ff7a2e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff4df'; g.fillRect(0, h * 0.4, w, h * 0.2);
    g.fillStyle = '#ffd0a0'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((i + 0.5) * w / 6, h * 0.22, 7, 0, 7); g.arc((i + 0.5) * w / 6, h * 0.78, 7, 0, 7); g.fill(); }
  });
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.18, metalness: 0.1, emissive: '#ff5a14', emissiveIntensity: 0.4 });
  // mode: table 転がる / cup 穴の中 / fly 段の間を飛ぶ / wait 打ち出し待ち
  let balls = [];
  function newBall() { const m = shaded(ballGeo, ballMat); const e = { m, mode: 'wait', t: 0 }; balls.push(e); return e; }
  function drop(e) { e.m.removeFromParent(); balls = balls.filter((b) => b !== e); }
  const inlet = (id, out = new THREE.Vector3()) => { const S = SHAPES[id], a = IN[id] * Math.PI, r = S.R - BALL; return out.set(Math.cos(a) * r, Y[id] + heightAt(S, r) + BALL, Math.sin(a) * r); };
  function fly(e, id, delay = 0) { scene.attach(e.m); Object.assign(e, { mode: 'fly', t: -delay, from: e.m.position.clone(), to: inlet(id), id, sec: 0.75 }); }
  const cupBall = (e, id, hole) => { tiers[id].cups[hole].o.attach(e.m); Object.assign(e, { mode: 'cup', id, hole, t: 0, from: e.m.position.clone() }); };
  for (const i of G.held.keys()) { const e = newBall(); tiers.t2.cups[i].o.add(e.m); e.m.position.set(0, BALL - CUP, 0); cupBall(e, 't2', i); }

  // ---------- 粒の光と雪 ----------
  const spark = canvasTex(64, (g, s) => { const c = s / 2, grd = g.createRadialGradient(c, c, 0, c, c, c); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, s, s); });
  const PN = 700, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), pv = new Float32Array(PN * 3), pb = new Float32Array(PN * 3), pl = new Float32Array(PN);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.5, map: spark, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  points.frustumCulled = false; scene.add(points);
  let pn = 0;
  const tint = new THREE.Color();
  function burst(x, y, z, n, color, speed = 4, upv = 3) {
    tint.set(color);
    for (let k = 0; k < n; k++) {
      const i = (pn = (pn + 1) % PN), a = Math.random() * TAU, b = Math.random() * speed;
      pp.set([x, y, z], i * 3); pv.set([Math.cos(a) * b, Math.random() * speed * 0.7 + upv, Math.sin(a) * b], i * 3);
      pb.set([tint.r, tint.g, tint.b], i * 3); pl[i] = rnd(0.6, 1.2);
    }
  }
  const SN = 260, sp = new Float32Array(SN * 3).map((_, i) => (i % 3 === 1 ? rnd(SEA, 22) : rnd(-20, 20)));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const flakes = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.17, map: spark, color: '#e6f7ff', transparent: true, opacity: 0.75, depthWrite: false }));
  flakes.frustumCulled = false; scene.add(flakes);
  // UP と AURORA の光の柱
  const beamMat = new THREE.MeshBasicMaterial({ map: canvasTex(64, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.62, 9, 28, 1, true).translate(0, 4.5, 0), beamMat); scene.add(beam);
  const p3 = new THREE.Vector3();
  const holePos = (id, i) => tiers[id].cups[i].o.getWorldPosition(p3);

  // ---------- カメラ ----------
  // [見る高さ, 見る z, 収める半径, 見下ろす角度]
  const VIEW = { t1: [0.9, 0.35, 10.2, 1.13], t2: [Y.t2 + 0.2, 0.2, 7.2, 1.12], t3: [Y.t3, 0.1, 4.7, 1.1], rush: [Y.rush + 0.5, 0, 5.9, -0.03] };
  const cam = { y: 0.9, z: 0.35, r: 11, a: 1.13 };
  let view = 't1', aspect = 1, shake = 0;
  // 台の画面でのふだんの位置（コイン購入の「台へ歩く」演出の行き先にもなる）
  function pose() {
    const half = Math.tan((camera.fov * Math.PI) / 360), d = Math.max(cam.r / (half * aspect), (cam.r * 1.02) / half);
    target.set(0, cam.y, cam.z);
    camera.position.set(0, cam.y + Math.sin(cam.a) * d, cam.z + Math.cos(cam.a) * d);
    camera.up.set(0, 1, 0); camera.lookAt(target); camera.updateMatrixWorld();
  }
  function moveCamera(dt) {
    const v = VIEW[view], k = 1 - Math.exp(-dt * 3.4);
    cam.y += (v[0] - cam.y) * k; cam.z += (v[1] - cam.z) * k; cam.r += (v[2] - cam.r) * k; cam.a += (v[3] - cam.a) * k;
    pose();
    if (shake > 0) { shake = Math.max(0, shake - dt); camera.position.x += rnd(-1, 1) * shake * 0.3; camera.position.y += rnd(-1, 1) * shake * 0.3; }
  }

  // ---------- 進行の知らせ ----------
  let hot = 0, ringT = 0;
  const cheer = (n) => pengs.forEach((p) => { if (Math.random() < n) p.hop = Math.max(p.hop, 0.9 + Math.random() * 0.6); });
  const flash = (id, i) => { tiers[id].cups[i].flash = 1; };
  const on = {
    launch({ id, ball }) {
      const e = balls.find((b) => b.id === id && (b.mode === 'fly' || b.mode === 'wait')) ?? newBall();
      const p = id === 'rush' ? ring : scene;
      p.add(e.m); Object.assign(e, { mode: 'table', id, ball });
    },
    fall({ id, ball, i, hole, back }) {
      const e = balls.find((b) => b.ball === ball); if (!e) return;
      cupBall(e, id, i); flash(id, i);
      const p = holePos(id, i), good = !back && !['out', 'gem', 'torch'].includes(hole.t);
      if (good || (back && hole.hold)) burst(p.x, p.y + 0.3, p.z, 40, colorOf(hole)[0]);
      if (hole.t === 'up' && !back) { beam.position.copy(p); beamMat.color.set('#ff7cc0'); beamMat.opacity = 0.9; cheer(0.8); if (id === 't1') fly(e, 't2', 0.35); }
      if (hole.t === 'rush') { beam.position.copy(p); beamMat.color.set('#7dffc8'); beamMat.opacity = 1; cheer(1); shake = 0.5; hot = 1; burst(p.x, p.y + 0.5, p.z, 160, '#7dffc8', 7, 6); }
    },
    climb() { let i = 0; for (const e of balls) if (e.mode === 'cup' && e.id === 't2') fly(e, 't3', 0.4 + i++ * 0.18); view = 't3'; },
    stage({ stage }) {
      if (stage === 't2' || stage === 't3' || stage === 'rush') view = stage;
      else view = stage === 'back' ? 't2' : 't1';
      if (stage === 'rush') { ringT = Math.max(ringT, 0.001); ring.visible = true; }
      hot = stage === 'rush' ? 1 : 0;
      if (stage === 'back') { let i = 0; for (const e of [...balls]) if (e.id === 't3') fly(e, 't2', i++ * 0.2); else if (e.id === 'rush') drop(e); }
      if (!stage) for (const e of [...balls]) if (e.mode === 'cup' && !(e.id === 't2' && G.held.has(e.hole))) e.leave = 1;
    },
    rush() { for (const e of [...balls]) if (e.id === 'rush') drop(e); },
    win({ n, bet, x }) {
      const e = [...balls].reverse().find((b) => b.mode === 'cup'), big = bet && x >= 5;
      if (e) { e.m.getWorldPosition(p3); burst(p3.x, p3.y + 0.4, p3.z, big ? 130 : 46, '#ffd23f', big ? 7 : 4, big ? 6 : 4); }
      cheer(big ? 1 : 0.5); if (n && big) shake = Math.max(shake, 0.25);
    },
  };
  const off = new THREE.Vector3();

  function update(dt, time) {
    for (const id in tiers) {
      const t = tiers[id], a = G.T[id].angle;
      t.disc.rotation.y = -a;
      for (const c of t.cups) {
        c.face.rotation.y = a; // 文字はいつも正面を向ける
        c.flash = Math.max(0, c.flash - dt * 0.8);
        c.mat.emissiveIntensity = 0.75 + (c.flash ? (0.5 + 0.5 * Math.sin(time * 24)) * 3 * c.flash : 0);
      }
    }
    for (const e of [...balls]) {
      e.t += dt;
      if (e.leave) { e.leave -= dt * 3; e.m.scale.setScalar(Math.max(0.001, e.leave)); if (e.leave <= 0) { drop(e); continue; } }
      if (e.mode === 'table') {
        const b = e.ball, S = SHAPES[e.id], r = Math.hypot(b.x, b.y), base = e.id === 'rush' ? 0 : Y[e.id];
        off.set(b.x, base + heightAt(S, r) + BALL, b.y).sub(e.m.position);
        const move = Math.hypot(off.x, off.z);
        if (move > 1e-4 && move < 2) e.m.rotateOnWorldAxis(p3.set(off.z / move, 0, -off.x / move), move / BALL);
        e.m.position.add(off);
      } else if (e.mode === 'cup') {
        const k = smooth(e.t / 0.22);
        e.m.position.set(e.from.x * (1 - k), e.from.y + (BALL - CUP - e.from.y) * k + Math.abs(Math.sin(clamp((e.t - 0.22) / 0.3) * Math.PI)) * 0.2, e.from.z * (1 - k));
      } else if (e.mode === 'fly' && e.t > 0) {
        const k = smooth(e.t / e.sec);
        e.m.position.lerpVectors(e.from, e.to, k); e.m.position.y += Math.sin(k * Math.PI) * 3;
        if (Math.random() < dt * 40 && k < 1) burst(e.m.position.x, e.m.position.y, e.m.position.z, 1, '#ffd9f0', 0.6, 0);
      }
    }
    beamMat.opacity = Math.max(0, beamMat.opacity - dt * 0.75);
    // ラッシュの輪は空から降りてきて、終わると帰っていく
    if (ring.visible) {
      ringT += (G.stage === 'rush' ? dt : -dt) / 2.2; ringT = Math.min(1, ringT);
      if (ringT <= 0) ring.visible = false;
      const k = smooth(ringT); ring.position.y = Y.rush + (1 - k) * 16; ring.rotation.x = RING_TILT + (1 - k) * 0.6;
      halo.material.color.setHSL(0.42 + Math.sin(time * 1.4) * 0.12, 1, 0.72);
    }
    glow.intensity += (hot * 60 - glow.intensity) * Math.min(1, dt * 3);
    crystal.emissiveIntensity = 0.55 + Math.sin(time * 2) * 0.12 + hot * 1.2;
    for (const m of [sky, sea]) { const u = m.material.uniforms; u.t.value = time; u.k.value += (hot - u.k.value) * Math.min(1, dt * 2); }
    for (const p of pengs) {
      p.hop = Math.max(0, p.hop - dt);
      const j = p.hop ? Math.abs(Math.sin(p.hop * 9)) * 0.9 : 0;
      p.m.position.y = p.y + j; p.m.rotation.set(0, Math.sin(time * 0.7 + p.i) * 0.3 + (p.hop ? Math.sin(time * 9) * 0.5 : 0), Math.sin(time * 1.3 + p.i * 2) * 0.05);
    }
    for (let i = 0; i < PN; i++) {
      const j = i * 3;
      if (pl[i] <= 0) { pc[j] = pc[j + 1] = pc[j + 2] = 0; continue; }
      pl[i] -= dt; pv[j + 1] -= 9 * dt; for (let q = 0; q < 3; q++) pp[j + q] += pv[j + q] * dt;
      const k = clamp(pl[i] * 1.6); for (let q = 0; q < 3; q++) pc[j + q] = pb[j + q] * k;
    }
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
    for (let i = 0; i < SN; i++) { const j = i * 3; sp[j + 1] -= dt * (0.8 + (i % 5) * 0.2); sp[j] += Math.sin(time + i) * dt * 0.3; if (sp[j + 1] < SEA) sp[j + 1] = 22; }
    sg.attributes.position.needsUpdate = true;
    moveCamera(dt);
  }

  let vw = 1, vh = 1, shop = null, level = 0;
  function resize(w, h) {
    vw = w; vh = h; aspect = w / Math.max(1, h);
    renderer.setSize(w, h, false); camera.aspect = aspect; camera.updateProjectionMatrix(); pose();
    shop?.resize(w, h);
  }
  const render = () => renderer.render(scene, camera);

  // コイン購入の演出は、メダルプッシャーの販売機をそのまま使う。初めて買う時にだけ読み込む
  async function makeShop({ audio, onPhase, onArrive }) {
    const [{ createShop }, { loadPhysics }, { C }] = await Promise.all([import('../../medal/shop3d.js'), import('../../medal/rapier.js'), import('../../medal/physics.js')]);
    const RAPIER = await loadPhysics();
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const M = {
      gold: std({ color: '#f0be4a', metalness: 0.9, roughness: 0.28 }), face: std({ map: coinFace(false), bumpMap: coinFace(true), bumpScale: 1.4, metalness: 0.85, roughness: 0.3 }),
      trim: std({ color: '#d8f2ff', metalness: 0.9, roughness: 0.2 }), dark: std({ color: '#0c0a24', roughness: 0.8 }),
      ruby: std({ color: '#ff5fae', metalness: 0.4, roughness: 0.15, emissive: '#7a0a44' }), turquoise: std({ color: '#5fd8ff', metalness: 0.45, roughness: 0.25, emissive: '#04344f' }),
      carpet: std({ map: starTile({ bg: '#0b5a8a', fill: '#1f8fc4', inner: '#0a3d6c', line: '#cfefff' }), roughness: 0.85 }),
      lattice: std({ map: starTile({ bg: '#0c2a5a', fill: '#17498c', inner: '#0c2a5a', line: '#9fdcff', lw: 9 }), metalness: 0.3, roughness: 0.45, envMapIntensity: 0.5 }),
    };
    shop = createShop({
      RAPIER, renderer, M, coinGeo: new THREE.CylinderGeometry(C.coinR, C.coinR, C.coinHH * 2, 32, 1), environment: scene.environment, burst, audio, onPhase, onArrive,
      main: { scene, camera, target, pose, render },
    });
    shop.resize(vw, vh);
    return shop;
  }

  return {
    on, update, render, resize, makeShop, burst,
    // 重い端末では、影、細かさの順に落とす
    lighter() {
      if (level > 2) return;
      if (++level === 1) { renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
      else { renderer.setPixelRatio(Math.min(maxPR, level === 2 ? 1.5 : 1.1)); resize(vw, vh); }
    },
    dispose() {
      shop?.end();
      scene.traverse((o) => { o.geometry?.dispose(); });
      renderer.dispose(); renderer.forceContextLoss(); pmrem.dispose();
    },
  };
}
