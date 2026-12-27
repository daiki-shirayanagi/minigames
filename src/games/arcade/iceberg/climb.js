// UP の演出。実物の台ではできない動きで、ボールを上の段へ運ぶ。
//   1段目 → 2段目: 空に虹色のオーロラの道がのび、海から生えた氷の柱がそれを支える。ボールは山を1周して登る
//   2段目 → 3段目: 海からオーロラクジラが飛び出し、ボールを背中に乗せて山をこえ、潮で頂上へ吹き上げる
// 進み具合は game.js の G.climb（t と sec）だけで決まるので、早送りしても最後の位置は変わらない。
import * as THREE from 'three';
import { canvasTex } from '../../medal/theme.js';
import { TAU, clamp, smooth } from './parts.js';

const span = (t, a, b) => clamp((t - a) / (b - a));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- オーロラの道 ----------
const ROAD = 180, PILLARS = 16;
function roadMat() {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, head: { value: 0 }, fade: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // q.x は道のり、q.y は 0〜1 が道の幅、1〜2 が道から下がるカーテン
    fragmentShader: `varying vec2 q; uniform float t,head,fade;
      vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); }
      void main(){ if(q.x>head) discard; vec3 c=mix(vec3(.25,1.,.75),hue(q.x*2.2-t*.35),.6); float a;
        if(q.y<=1.){ float e=abs(q.y-.5)*2.; a=.72; c=mix(c,vec3(1.),.75*smoothstep(.72,.9,e)+.4*step(.82,fract(q.x*60.-t*2.))); }
        else { float d=q.y-1.; a=(1.-d)*(1.-d)*(.5+.35*sin(q.x*170.+t*3.)*sin(q.x*61.-t*2.)); }
        c=mix(c,vec3(1.),smoothstep(.025,0.,head-q.x)); gl_FragColor=vec4(c,min(1.,a)*fade); }`,
  });
}

// ---------- クジラ ----------
const LEN = 9.4, RINGS = 30, SIDES = 18;
const girth = (l) => { const u = l / LEN; return 1.75 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94) ** 0.62), 0.8) * (1 - u * 0.35) + 0.12; };
const whaleTex = () => canvasTex(1024, (g, w, h) => {
  // 横が頭から尾、縦がぐるり1周。まん中が背中、上下の端が腹
  const l = g.createLinearGradient(0, 0, 0, h);
  for (const [k, c] of [[0, '#f2fdff'], [0.17, '#d5f6ff'], [0.21, '#2b7fd0'], [0.5, '#123a8c'], [0.79, '#2b7fd0'], [0.83, '#d5f6ff'], [1, '#f2fdff']]) l.addColorStop(k, c);
  g.fillStyle = l; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8fd0ea'; g.lineWidth = 4;
  for (let i = 0; i < 6; i++) for (const y of [i * 13 + 6, h - i * 13 - 6]) { g.beginPath(); g.moveTo(70, y); g.lineTo(430, y); g.stroke(); }
  for (let i = 0; i < 130; i++) { const x = 130 + Math.random() * 850, y = h * (0.27 + Math.random() * 0.46), r = 1.5 + Math.random() ** 3 * 9; g.fillStyle = ['#fff', '#7dffd8', '#ff9be0', '#a9d4ff'][i % 4]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  for (const s of [-1, 1]) {
    const y = h / 2 + s * h * 0.235;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(205, y, 26, 20, 0, 0, 7); g.fill();
    g.fillStyle = '#0a1030'; g.beginPath(); g.ellipse(200, y, 17, 15, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(194, y - 5, 6, 0, 7); g.fill();
    g.strokeStyle = '#0a2050'; g.lineWidth = 7; g.beginPath(); g.moveTo(20, h / 2 + s * h * 0.29); g.quadraticCurveTo(130, h / 2 + s * h * 0.31, 175, h / 2 + s * h * 0.275); g.stroke();
  }
}, { h: 512 });
function whale() {
  // 形は「頭からの距離、横、上」で持ち、毎フレーム、飛ぶ道すじに沿わせて曲げる
  const at = [], uv = [], idx = [];
  for (let i = 0; i <= RINGS; i++) { const l = (i / RINGS) * LEN, r = girth(l); for (let j = 0; j <= SIDES; j++) { const a = (j / SIDES) * TAU - Math.PI / 2; at.push([l, Math.cos(a) * r, Math.sin(a) * r * 0.92]); uv.push(i / RINGS, j / SIDES); } }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  // ひれと尾びれ。薄い板なので、両面を描く
  const fin = (pts, u) => { const o = at.length; for (const p of pts) { at.push(p); uv.push(u, 0.5); } for (let k = 1; k < pts.length - 1; k++) idx.push(o, o + k, o + k + 1); };
  for (const s of [-1, 1]) {
    fin([[2.9, s * 1.35, -0.55], [3.5, s * 2.5, -1.0], [4.6, s * 3.3, -1.35], [4.9, s * 3.1, -1.3], [4.4, s * 1.9, -0.8], [4.1, s * 1.3, -0.55]], 0.5);
    fin([[8.7, 0, 0], [9.3, s * 1.0, 0.05], [10.4, s * 2.3, 0.15], [10.5, s * 1.9, 0.12], [10.0, s * 0.9, 0.05], [9.9, 0, 0]], 0.9);
  }
  fin([[5.6, 0, girth(5.6) * 0.85], [6.6, 0, girth(6.6) + 0.75], [6.8, 0, girth(6.8) * 0.85]], 0.5);
  const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(at.length * 3), 3);
  g.setAttribute('position', pos); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const tex = whaleTex();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#bff4ff', emissiveIntensity: 0.55, roughness: 0.3, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.castShadow = true; m.visible = false;
  return { m, at, pos };
}

export function createClimb({ scene, burst, shakeBy, inlet, sea }) {
  const halos = Array.from({ length: 4 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, (g, w) => { const l = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); l.addColorStop(0, 'rgba(255,255,255,1)'); l.addColorStop(0.35, 'rgba(150,255,225,.55)'); l.addColorStop(1, 'rgba(120,200,255,0)'); g.fillStyle = l; g.fillRect(0, 0, w, w); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; s.scale.setScalar(3.2); scene.add(s); return s; });
  const roadG = new THREE.BufferGeometry(), rp = new THREE.BufferAttribute(new Float32Array((ROAD + 1) * 4 * 3), 3), ru = [], ri = [];
  for (let i = 0; i <= ROAD; i++) { ru.push(i / ROAD, 0, i / ROAD, 1, i / ROAD, 1.001, i / ROAD, 2); if (i < ROAD) for (const o of [0, 2]) { const a = i * 4 + o; ri.push(a, a + 1, a + 4, a + 4, a + 1, a + 5); } }
  roadG.setAttribute('position', rp); roadG.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); roadG.setIndex(ri);
  const road = new THREE.Mesh(roadG, roadMat()); road.frustumCulled = false; road.visible = false; scene.add(road);
  const pillars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.85, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#bdf0ff', emissive: '#36c9ff', emissiveIntensity: 0.5, roughness: 0.12, flatShading: true }), PILLARS);
  pillars.frustumCulled = false; pillars.visible = false; scene.add(pillars);
  const W = whale(); scene.add(W.m);

  let S = null; // 今の演出 { c, balls, from, path, ... }
  const p = V(), q = V(), T = V(), U = V(), side = V(), eye = V(), look = V(), m4 = new THREE.Matrix4(), UP = V(0, 1, 0);
  const once = (k, fn) => { if (!S.did[k]) { S.did[k] = true; fn(); } };

  function start(c, balls) {
    stop();
    S = { c, balls, did: {}, from: balls.map((b) => { scene.attach(b.m); b.mode = 'climb'; return b.m.position.clone(); }) };
    if (c.from === 't1') {
      const a = S.from[0], z = inlet('t2'), a0 = Math.atan2(a.x, a.z), a1 = Math.atan2(z.x, z.z) + TAU; // 手前から右、裏、左へ
      const pts = [a.clone(), V(Math.sin(a0) * 8.4, 1.1, Math.cos(a0) * 8.4)];
      for (let i = 1; i <= 11; i++) { const k = i / 12, w = a0 + 0.12 + (a1 - a0 - 0.4) * k, r = 8.6 + Math.sin(k * Math.PI) * 2.4 - k * 1.2, y = 1.3 + 6.4 * smooth(k * 1.15); pts.push(V(Math.sin(w) * r, y, Math.cos(w) * r)); }
      pts.push(V(z.x - 0.6, z.y + 1.5, z.z - 0.2), z.clone());
      S.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); S.path.arcLengthDivisions = 400;
      for (let i = 0; i <= ROAD; i++) {
        S.path.getPointAt(i / ROAD, p); S.path.getTangentAt(i / ROAD, T); side.crossVectors(T, UP).normalize();
        const w = 0.85 * smooth(i / 8) * smooth((ROAD - i) / 14), y = p.y - 0.42, o = i * 4;
        rp.setXYZ(o, p.x + side.x * w, y, p.z + side.z * w); rp.setXYZ(o + 1, p.x - side.x * w, y, p.z - side.z * w);
        rp.setXYZ(o + 2, p.x + side.x * w, y, p.z + side.z * w); rp.setXYZ(o + 3, p.x + side.x * w * 1.1, y - 2.2 * smooth(i / 20) * smooth((ROAD - i) / 20), p.z + side.z * w * 1.1);
      }
      rp.needsUpdate = true; road.visible = pillars.visible = true; road.material.uniforms.head.value = 0;
    } else {
      // 手前の左の海から、頂上の上を通って、奥の右の海へ
      S.path = new THREE.CatmullRomCurve3([V(-10.5, sea - 7, 7), V(-8.2, sea + 1.5, 6), V(-5, 7.6, 3.2), V(0, 12.2, -1.6), V(5.2, 8.4, -4.5), V(8.6, sea + 1, -6.5), V(11, sea - 8, -8)], false, 'centripetal');
      S.path.arcLengthDivisions = 300; S.long = S.path.getLength(); W.m.visible = true;
    }
  }
  function stop() { S = null; road.visible = pillars.visible = W.m.visible = false; for (const h of halos) h.visible = false; }

  // クジラの体の上の場所を、世界の座標にする
  const frames = new Map();
  function spine(l) {
    const s = S.head - l, k = clamp(s / S.long);
    S.path.getPointAt(k, p); S.path.getTangentAt(k, T);
    if (s < 0) p.addScaledVector(T, s); else if (s > S.long) p.addScaledVector(T, s - S.long);
    side.set(-T.z, 0, T.x).normalize(); U.crossVectors(side, T).normalize();
  }
  const onBack = (l, s, u, out) => { spine(l); return out.copy(p).addScaledVector(side, s).addScaledVector(U, u); };
  function swim(time) {
    frames.clear();
    W.at.forEach(([l, s, u], i) => {
      const key = Math.round(l * 100); let f = frames.get(key);
      if (!f) { spine(l); p.addScaledVector(U, Math.sin(time * 5 - l * 0.55) * 0.05 * Math.max(0, l - 3)); frames.set(key, (f = [p.clone(), side.clone(), U.clone()])); }
      q.copy(f[0]).addScaledVector(f[1], s).addScaledVector(f[2], u); W.pos.setXYZ(i, q.x, q.y, q.z);
    });
    W.pos.needsUpdate = true; W.m.geometry.computeVertexNormals();
  }

  // カメラの行き先 { eye, look, k 0〜1 } を返す。演出がない時は null
  const shot = { eye, look, k: 0 };
  function update(dt, time, aspect, calm) {
    if (!S) return null;
    const { c, balls } = S, t = c.t, wide = 1 / Math.min(1, aspect) ** 0.75;
    if (c.t >= c.sec) { stop(); return null; }
    if (c.from === 't1') {
      const k = smooth(span(t, 0.5, 3.55)), head = clamp(k * 1.02 + span(t, 0.15, 0.6) * 0.08), b = balls[0];
      once('go', () => { const f = S.from[0]; burst(f.x, f.y + 0.4, f.z + 0.4, 90, '#ff9bd0', 6, 5); shakeBy(0.3); });
      S.path.getPointAt(k, p); p.y += t < 0.5 ? Math.sin(t * 30) * 0.03 : 0;
      b.m.position.copy(p); b.m.rotation.x -= dt * 12;
      const u = road.material.uniforms; u.t.value = time; u.head.value = head; u.fade.value = smooth(t / 0.4) * (1 - smooth(span(t, 3.4, 4)));
      if (Math.random() < dt * 90) burst(p.x, p.y, p.z, 1, ['#7dffd8', '#ff9be0', '#ffe27a', '#8fc7ff'][Math.floor(Math.random() * 4)], 1.4, 0.5);
      for (let i = 0; i < PILLARS; i++) {
        const at = 0.1 + (i / PILLARS) * 0.74, up = clamp((head - at) * 14) * (1 - smooth(span(t, 3.3, 3.95))), pop = up < 1 ? up * (1 + Math.sin(up * Math.PI) * 0.25) : 1;
        S.path.getPointAt(at, q);
        m4.makeRotationY(i * 1.7).scale(eye.set(1, Math.max(0.001, (q.y - 0.7 - sea) * pop), 1)).setPosition(q.x, sea - 0.1, q.z); pillars.setMatrixAt(i, m4);
        if (up > 0.5 && t < 3) once(`p${i}`, () => burst(q.x, sea + 0.4, q.z, 14, '#d8fbff', 3, 4));
      }
      pillars.instanceMatrix.needsUpdate = true;
      if (k >= 0.985) once('land', () => { burst(p.x, p.y, p.z, 80, '#a8ffe0', 5, 4); shakeBy(0.2); });
      // ボールを追って、カメラも山をまわる
      const a = Math.atan2(p.x, p.z), r = Math.hypot(p.x, p.z);
      eye.set(Math.sin(a) * (r + 13 * wide), p.y + 5.5, Math.cos(a) * (r + 13 * wide)); look.set(p.x * 0.6, p.y - 0.3, p.z * 0.6);
      shot.k = calm ? 0 : smooth(span(t, 0.3, 0.9)) * (1 - smooth(span(t, 3.25, 4)));
    } else {
      S.head = ((S.long / 2 + 3.2) / 2.2) * (t - 0.8); // 潮をふく穴が、ちょうど 3 秒で頂上の上に来る速さ
      swim(time);
      onBack(0, 0, 0, q);
      if (q.y > sea) once('out', () => { burst(q.x, sea + 0.6, q.z, 170, '#dffaff', 7, 11); shakeBy(0.45); });
      if (S.head > S.long * 0.7 && q.y < sea) once('in', () => { burst(q.x, sea + 0.6, q.z, 150, '#dffaff', 7, 10); shakeBy(0.35); });
      const spout = 3.0, home = inlet('t3');
      onBack(3.2, 0, girth(3.2), q); // 潮をふく穴
      const hx = q.x, hy = q.y, hz = q.z;
      if (t > spout - 0.1 && t < spout + 0.75) burst(hx, hy, hz, Math.ceil(dt * 260), '#c9f6ff', 1.6, 11);
      if (t > spout) once('spout', () => { burst(hx, hy, hz, 120, '#ffe27a', 5, 9); shakeBy(0.25); });
      balls.forEach((b, i) => {
        const f = S.from[i], n = i - (balls.length - 1) / 2;
        // 浮かび上がる → 背中に乗る → 吹き上げられて頂上へ
        p.set(f.x * 0.7 + Math.sin(time * 4 + i * 1.6) * 0.5, f.y + 2.3 * smooth(t / 0.9), f.z + 0.6 + Math.cos(time * 4 + i * 1.6) * 0.5).lerp(f, 1 - smooth(t / 0.7));
        const get = smooth(span(t, 1.35, 2.2));
        if (get > 0) { onBack(3.2 + n * 1.0, 0, girth(3.2 + n) * 0.92 + 0.4, q); p.y += Math.sin(get * Math.PI) * 1.5; b.m.position.copy(p); p.copy(b.m.position).lerp(q, get); }
        if (t > spout) {
          S.up ??= []; S.up[i] ??= p.clone();
          const k = span(t, spout + i * 0.1, spout + 1.5 + i * 0.12);
          p.lerpVectors(S.up[i], q.set(home.x - i * 0.55, home.y + 0.05, home.z - i * 0.3), smooth(k)); p.y += Math.sin(k * Math.PI) * 4.2;
          if (k >= 1) once(`h${i}`, () => burst(p.x, p.y, p.z, 40, '#7dffc8', 4, 3));
        }
        b.m.position.copy(p); b.m.rotation.y += dt * 6;
        if (Math.random() < dt * 40) burst(p.x, p.y, p.z, 1, i % 2 ? '#ff9be0' : '#7dffd8', 0.8, 0.3);
      });
      const sway = Math.sin(span(t, 0.4, 4.6) * Math.PI) * 5;
      eye.set(-sway, 7, 12 + 17 * wide); look.set(0, 6.6, 0);
      shot.k = calm ? 0.0001 : smooth(span(t, 0.2, 1.1)) * (1 - smooth(span(t, 4.1, 5.2)));
    }
    halos.forEach((h, i) => { h.visible = i < balls.length; if (h.visible) { h.position.copy(balls[i].m.position); h.material.opacity = 0.4 * smooth(t / 0.4) * (1 - smooth(span(t, c.sec - 0.4, c.sec))); } });
    return shot;
  }
  return { start, update, stop };
}
