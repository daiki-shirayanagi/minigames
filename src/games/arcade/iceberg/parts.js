// オーロラ氷山の3Dの部品: 氷の壁、城のゲート、レール、流氷、看板、ペンギン、空と海
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, star } from '../../medal/theme.js';
import { GATE, railHeight } from './gate.js';
import { FLOE } from './floe.js';

export const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
// 穴の色 [ふちと光, 底]
export const COLOR = { up: ['#ff5fae', '#d3156f'], gem: ['#7df0ff', '#0b7f9e'], torch: ['#5fa4dc', '#16406e'], pay: ['#6fa8ff', '#1b4fc0'], hold: ['#ffe066', '#a87a00'], q: ['#c58cff', '#6a25c4'], rush: ['#7dffc8', '#04926a'], end: ['#ff6b6b', '#a3142b'] };
export const colorOf = (h) => COLOR[h.hold ? 'hold' : h.t];

export function labelTex(h) {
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
    else text(h.label, h.t === 'gem' ? 78 : h.t === 'up' ? 84 : 74, c + 4);
  });
}

// ごつごつした氷の壁。上ほど白く、下ほど青い
export function iceWall(r0, r1, y0, y1, rows, seg, rough) {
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

export function penguin() {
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
export const AURORA = `
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.99,78.23)),dot(i+vec2(1,0),vec2(12.99,78.23)),dot(i+vec2(0,1),vec2(12.99,78.23)),dot(i+vec2(1,1),vec2(12.99,78.23))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
  vec3 aurora(vec2 p,float t,float k){
    vec3 c=vec3(0.);
    for(int i=0;i<3;i++){ float fi=float(i); float w=n2(vec2(p.x*1.6+fi*7.3+t*.12,t*.09+fi))*.5+n2(vec2(p.x*4.+t*.2,fi*3.1))*.16; float d=p.y-(fi*.13+w*.34);
      float b=smoothstep(-.03,.03,d)*exp(-max(d,0.)*(5.5-k*1.6)); float ray=.6+.4*n2(vec2(p.x*26.+fi*9.,t*.7));
      c+=mix(vec3(.12,1.,.62),mix(vec3(.35,.45,1.),vec3(1.,.3,.75),fi*.5),clamp(d*2.4+fi*.22,0.,1.))*b*ray; }
    return c*(.5+k*.12);
  }`;
export function skyMat() {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform float t,k; ${AURORA}
      void main(){ vec3 v=normalize(d); float a=atan(v.x,-v.z); vec3 c=mix(vec3(.02,.07,.17),vec3(.012,.018,.07),clamp(v.y*1.6,0.,1.));
        vec2 g=vec2(a*46.,v.y*60.); vec2 i=floor(g); float h=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453); vec2 o=fract(g)-.5; c+=step(.965,h)*smoothstep(.16,.0,length(o))*(.5+.5*sin(t*2.+h*90.));
        c+=aurora(vec2(a*.9,v.y*1.1),t,k); gl_FragColor=vec4(c,1.); }`,
  });
}
export function seaMat() {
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

// ---------- 1段目 ----------
// 色つきの部品をまとめて1つの形にする
const tinted = (geo, color) => {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g;
};
const box = (w, h, d, x, y, z, color) => tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
// 城のゲート。口は +z を向き、原点は口のまん中の床。UP は銀色で背が高く、塔が立つ
export function castle(up) {
  const pitch = (TAU / 18) * GATE.Rf, w = pitch * 0.97, [main, dark, light] = up ? ['#dbe7f2', '#8fa6bd', '#ffffff'] : ['#3f86cf', '#1c4f94', '#8cc6f2'];
  const top = up ? 1.75 : 1.45, arch = new THREE.Shape(), g = GATE.gap, spring = 0.7;
  arch.moveTo(-w / 2, 0); arch.lineTo(-g, 0); arch.lineTo(-g, spring); arch.absarc(0, spring, g, Math.PI, 0, true); arch.lineTo(g, 0); arch.lineTo(w / 2, 0); arch.lineTo(w / 2, top); arch.lineTo(-w / 2, top); arch.closePath();
  const parts = [tinted(new THREE.ExtrudeGeometry(arch, { depth: 0.75, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -0.75), main)];
  // 石づみの目地と、のこぎり形の胸壁
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) parts.push(box(0.5, 0.05, 0.04, s * (g + 0.27), 0.28 + i * 0.3, 0.01, dark));
  for (let i = 0; i < 6; i++) parts.push(box(w / 9, 0.24, 0.32, ((i - 2.5) * w) / 6.2, top + 0.12, -0.16, light));
  if (up) for (const s of [-1, 1]) {
    parts.push(tinted(new THREE.CylinderGeometry(0.27, 0.3, top + 0.75, 10).translate(s * (w / 2 - 0.27), (top + 0.75) / 2, -0.1), main));
    parts.push(tinted(new THREE.ConeGeometry(0.36, 0.6, 10).translate(s * (w / 2 - 0.27), top + 1.05, -0.1), '#ff5fae'));
  }
  return mergeGeometries(parts);
}
export function gateSign(h) {
  const up = h.t === 'up';
  return canvasTex(256, (g, w) => {
    const H = 112, l = g.createLinearGradient(0, 0, 0, H);
    if (up) { l.addColorStop(0, '#ff9bd0'); l.addColorStop(1, '#d3156f'); } else { l.addColorStop(0, '#1d5ea8'); l.addColorStop(1, '#0b2c5e'); }
    g.fillStyle = l; g.fillRect(0, 0, w, H); g.lineWidth = 8; g.strokeStyle = up ? '#fff' : '#9fdcff'; g.strokeRect(4, 4, w - 8, H - 8);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const text = (t, size, x, y, c = '#fff') => { g.font = `900 ${size}px "Arial Rounded MT Bold", system-ui, sans-serif`; g.lineWidth = size * 0.2; g.strokeStyle = up ? '#6b0637' : '#04142e'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
    if (up) text('▲UP▲', 74, w / 2, H / 2 + 4); else { text('OUT', 66, 92, H / 2 + 4, '#d6efff'); text(h.t === 'gem' ? '💎' : '🔥', 62, 206, H / 2 + 4); }
  }, { h: 112 });
}

// 弓なりのレール。両端が高い
const RAIL = [[7.72, -0.75], [7.72, -0.06], [7.9, 0], [8.75, 0], [9.02, 0.1], [9.16, 0.26], [9.4, 0.26], [9.46, 0.14], [9.46, -0.75]];
export function railGeometry() {
  const pos = [], idx = [], n = 60, m = RAIL.length, end = GATE.end + 0.05;
  for (let i = 0; i <= n; i++) {
    const off = -end + (i / n) * end * 2, y0 = railHeight(off);
    for (const [r, y] of RAIL) pos.push(Math.sin(off) * r, y < -0.5 ? y : y + y0, Math.cos(off) * r);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  for (const i of [0, n]) for (let j = 1; j < m - 1; j++) { const a = i * m; idx.push(...(i ? [a, a + j, a + j + 1] : [a, a + j + 1, a + j])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  return flat;
}

// ---------- 2段目 ----------
// 舟の形の流氷。手前と奥の2枚に分かれ、間が溝になる。front が true なら手前の板
export function floeHalf(front, spots) {
  const s = new THREE.Shape(), e = FLOE.half + 0.75;
  // 形は上から見た図。Shape の y は奥（-z）
  if (front) { s.moveTo(-e, -0.02); s.lineTo(e, -0.02); s.quadraticCurveTo(e - 0.6, -2.0, 2.4, -2.75); s.quadraticCurveTo(0, -3.15, -2.4, -2.75); s.quadraticCurveTo(-e + 0.6, -2.0, -e, -0.02); }
  else { s.moveTo(e, 0.02); s.lineTo(-e, 0.02); s.lineTo(-e + 0.5, 1.25); s.lineTo(-3.4, 2.2); s.lineTo(-1.4, 2.6); s.lineTo(1.4, 2.6); s.lineTo(3.4, 2.2); s.lineTo(e - 0.5, 1.25); s.closePath(); }
  for (const h of spots) if (h.side > 0 === front) { const p = new THREE.Path(); p.absarc(h.x, -h.y, FLOE.hole, 0, TAU, true); s.holes.push(p); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, -0.5, 0);
}
export function plateTex(h) {
  const [rim, base] = colorOf(h), up = h.t === 'up', H = up ? 200 : 128;
  return canvasTex(200, (g, w) => {
    const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, base); l.addColorStop(1, '#06162f');
    g.fillStyle = l; g.fillRect(0, 0, w, H); g.lineWidth = 9; g.strokeStyle = rim; g.strokeRect(4, 4, w - 8, H - 8);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const text = (t, size, y) => { g.font = `900 ${size}px "Arial Rounded MT Bold", system-ui, sans-serif`; g.lineWidth = size * 0.2; g.strokeStyle = '#04102a'; g.strokeText(t, w / 2, y); g.fillStyle = '#fff'; g.fillText(t, w / 2, y); };
    if (up) { text('▲', 78, 62); text('UP', 100, 140); }
    else if (h.hold) { text(h.label, 70, 46); text('HOLD', 42, 98); }
    else text(h.label, 84, 68);
  }, { h: H });
}
