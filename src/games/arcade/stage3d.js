// 子供向けの台の3Dの土台: 描画、光、空、カメラ、粒の光、メダル、コイン購入の販売機。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, coinFace } from '../medal/theme.js';
import { createVendor } from './vendor.js';

export const TAU = Math.PI * 2;
export const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v) => Math.max(0, Math.min(1, v));
export const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };

// 形を組み合わせて、色を頂点に焼きこんだ1つの形にする。[形, 色, x, y, z, 拡大 [x,y,z], 回転 [x,y,z]]
export function model(parts) {
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), c = new THREE.Color();
  return mergeGeometries(parts.map(([geo, color, x = 0, y = 0, z = 0, s = [1, 1, 1], r = [0, 0, 0]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(...r)), new THREE.Vector3(...s)));
    c.set(color);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
    return g;
  }));
}
export const ball = (r, w = 28, h = 20) => new THREE.SphereGeometry(r, w, h);
export const cone = (r, h, n = 24) => new THREE.ConeGeometry(r, h, n);
export const rod = (r0, r1, h, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n);

// o: { sky: [上, 中, 下], fog, sun, hemi: [空, 地], fit: { x, y, z, w 横に収める半分の幅, h 縦に収める半分の高さ, tilt 見下ろす角度 }, vendor: vendor.js の colors }
export function createStage(canvas, o) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const maxPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(maxPR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(o.fog, 45, 130);
  scene.background = canvasTex(16, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); o.sky.forEach((c, i) => l.addColorStop(i / (o.sky.length - 1), c)); g.fillStyle = l; g.fillRect(0, 0, w, h); }, { h: 512 });
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  scene.add(new THREE.HemisphereLight(o.hemi[0], o.hemi[1], 1.15));
  const sun = new THREE.DirectionalLight(o.sun, 2.1);
  sun.position.set(-8, 20, 12); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 16, bottom: -14, near: 2, far: 60 });
  scene.add(sun, sun.target);

  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const add = (geo, mat = paint, parent = scene, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  // ---------- メダル ----------
  const gold = new THREE.MeshStandardMaterial({ color: '#f0be4a', metalness: 0.85, roughness: 0.28 });
  const face = new THREE.MeshStandardMaterial({ map: coinFace(false), bumpMap: coinFace(true), bumpScale: 1.4, metalness: 0.75, roughness: 0.32 });
  const coinGeos = new Map();
  // 正面（+z）を向いて立っているメダル
  function coin(r, parent = scene) {
    if (!coinGeos.has(r)) coinGeos.set(r, new THREE.CylinderGeometry(r, r, r * 0.24, 36).rotateX(Math.PI / 2));
    return add(coinGeos.get(r), [gold, face, face], parent);
  }

  // ---------- 粒 ----------
  const spark = canvasTex(64, (g, s) => { const c = s / 2, l = g.createRadialGradient(c, c, 0, c, c, c); l.addColorStop(0, '#fff'); l.addColorStop(0.35, 'rgba(255,255,255,.75)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, s, s); });
  const PN = 500, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), pv = new Float32Array(PN * 3), pb = new Float32Array(PN * 3), pl = new Float32Array(PN);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const dots = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.45, map: spark, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  dots.frustumCulled = false; scene.add(dots);
  // 紙ふぶき
  const CN = 160, bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.17), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CN), bit = Array.from({ length: CN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() }));
  const d = new THREE.Object3D(), tint = new THREE.Color();
  bits.frustumCulled = false; bits.castShadow = false; scene.add(bits);
  for (let i = 0; i < CN; i++) { bits.setColorAt(i, tint.setHSL((i * 0.137) % 1, 0.85, 0.6)); bits.setMatrixAt(i, d.matrix.makeScale(0, 0, 0)); }
  let pn = 0, bn = 0, bitsOn = false;
  function burst(x, y, z, n, color, speed = 4, up = 3) {
    tint.set(color);
    for (let k = 0; k < n; k++) {
      const i = (pn = (pn + 1) % PN), a = Math.random() * TAU, b = Math.random() * speed;
      pp.set([x, y, z], i * 3); pv.set([Math.cos(a) * b, Math.random() * speed * 0.7 + up, Math.sin(a) * b], i * 3); pb.set([tint.r, tint.g, tint.b], i * 3); pl[i] = rnd(0.5, 1.1);
    }
  }
  function confetti(x, y, z, n, wide = 2) {
    bitsOn = true;
    for (let k = 0; k < n; k++) { const b = bit[(bn = (bn + 1) % CN)]; b.life = rnd(1.6, 3); b.p.set(x + rnd(-wide, wide), y + rnd(-0.5, 0.5), z + rnd(-1, 1)); b.v.set(rnd(-3, 3), rnd(4, 9), rnd(-2, 3)); b.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); }
  }

  // ---------- カメラ ----------
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 300), target = new THREE.Vector3(), view = { ...o.fit };
  let aspect = 1, shake = 0;
  function pose() {
    const half = Math.tan((camera.fov * Math.PI) / 360), dist = Math.max(view.w / (half * aspect), view.h / half);
    target.set(view.x ?? 0, view.y, view.z);
    camera.position.set(target.x, view.y + Math.sin(view.tilt) * dist, view.z + Math.cos(view.tilt) * dist);
    camera.lookAt(target); camera.updateMatrixWorld();
  }

  let vw = 1, vh = 1, shop = null, level = 0;
  const render = () => renderer.render(scene, camera);
  function resize(w, h) { vw = w; vh = h; aspect = w / Math.max(1, h); renderer.setSize(w, h, false); camera.aspect = aspect; camera.updateProjectionMatrix(); pose(); shop?.resize(w, h); }

  return {
    THREE, scene, camera, paint, add, coin, coinSkin: [gold, face, face], burst, confetti, render, resize,
    shake(v) { shake = Math.max(shake, v); },
    async makeShop(opt) { return (shop = await createVendor({ ...opt, renderer, scene, camera, target, pose, render, burst, colors: o.vendor, size: [vw, vh] })); },
    update(dt) {
      for (let i = 0; i < PN; i++) {
        const j = i * 3;
        if (pl[i] <= 0) { pc[j] = pc[j + 1] = pc[j + 2] = 0; continue; }
        pl[i] -= dt; pv[j + 1] -= 9 * dt;
        const k = clamp(pl[i] * 1.8);
        for (let q = 0; q < 3; q++) { pp[j + q] += pv[j + q] * dt; pc[j + q] = pb[j + q] * k; }
      }
      pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
      if (bitsOn) {
        bitsOn = false;
        bit.forEach((b, i) => {
          if (b.life > 0) { bitsOn = true; b.life -= dt; b.v.multiplyScalar(1 - dt * 1.4); b.v.y -= 6 * dt; b.p.addScaledVector(b.v, dt); b.r.x += dt * 7; b.r.y += dt * 5; }
          d.position.copy(b.p); d.rotation.copy(b.r); d.scale.setScalar(b.life > 0 ? Math.min(1, b.life * 2) : 0); d.updateMatrix(); bits.setMatrixAt(i, d.matrix);
        });
        bits.instanceMatrix.needsUpdate = true;
      }
      pose();
      if (shake > 0) { shake = Math.max(0, shake - dt); camera.position.x += rnd(-1, 1) * shake * 0.3; camera.position.y += rnd(-1, 1) * shake * 0.3; }
    },
    // 重い端末では、影、細かさの順に落とす
    lighter() {
      if (level > 2) return;
      if (++level === 1) { renderer.shadowMap.enabled = false; scene.traverse((m) => { if (m.material) [].concat(m.material).forEach((x) => (x.needsUpdate = true)); }); }
      else { renderer.setPixelRatio(Math.min(maxPR, level === 2 ? 1.5 : 1.1)); resize(vw, vh); }
    },
    dispose() { shop?.end(); scene.traverse((m) => m.geometry?.dispose()); renderer.dispose(); renderer.forceContextLoss(); pmrem.dispose(); },
  };
}
