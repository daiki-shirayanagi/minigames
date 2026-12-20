// 木と低木：枝は手続き生成のチューブ、葉は「葉の房」を描いたカードを大量に重ねる。
import * as THREE from 'three/webgpu';
import {
  attribute, uv, positionWorld, positionView, normalView, cameraPosition, vec2, vec3, float, mix, smoothstep, pow, max,
  normalize, texture, mx_fractal_noise_float as fnoise, time, sin, positionLocal, mx_noise_float, uniform,
} from 'three/tsl';
import { height } from './layout.js';
import { mulberry32 } from './noise.js';
import { wind } from './grass.js';

// 画面空間の微分で凹凸を付ける（手続きテクスチャ用）
export function screenBump(h, scale) {
  const n = normalView;
  const dpx = positionView.dFdx(), dpy = positionView.dFdy();
  const dhx = h.dFdx().mul(scale), dhy = h.dFdy().mul(scale);
  const r1 = dpy.cross(n), r2 = n.cross(dpx);
  const det = dpx.dot(r1);
  const grad = det.sign().mul(dhx.mul(r1).add(dhy.mul(r2)));
  return det.abs().mul(n).sub(grad).normalize();
}

// 葉の房テクスチャ（Canvas で描く）
function leafTexture(seed, palette) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed);
  g.clearRect(0, 0, S, S);
  const leaves = 70;
  for (let i = 0; i < leaves; i++) {
    // 房の中心ほど密に
    const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.7) * S * 0.38;
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
    const len = S * (0.07 + rnd() * 0.05), wid = len * (0.42 + rnd() * 0.15);
    const rot = a + Math.PI / 2 + (rnd() - 0.5) * 1.6;
    const c = palette[Math.floor(rnd() * palette.length)];
    const l = 0.75 + rnd() * 0.5;
    g.save();
    g.translate(x, y); g.rotate(rot);
    g.beginPath();
    g.moveTo(-len, 0);
    g.quadraticCurveTo(-len * 0.2, -wid, len, 0);
    g.quadraticCurveTo(-len * 0.2, wid, -len, 0);
    g.closePath();
    g.fillStyle = `rgb(${Math.min(255, c[0] * l)},${Math.min(255, c[1] * l)},${Math.min(255, c[2] * l)})`;
    g.fill();
    // 葉脈とふちの陰影
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.2; g.stroke();
    g.beginPath(); g.moveTo(-len * 0.95, 0); g.lineTo(len * 0.8, 0);
    g.strokeStyle = 'rgba(255,255,220,0.22)'; g.lineWidth = 1.5; g.stroke();
    // 小枝
    g.beginPath(); g.moveTo(-len, 0); g.lineTo(-len * 1.35, 0);
    g.strokeStyle = 'rgba(70,50,30,0.8)'; g.lineWidth = 2; g.stroke();
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// 1 本の枝（曲がったテーパーチューブ）を追加
function addBranch(B, pts, r0, r1, radial) {
  const n = pts.length;
  const base = B.pos.length / 3;
  let vAcc = 0;
  const up = new THREE.Vector3(0, 1, 0);
  const T = new THREE.Vector3(), N = new THREE.Vector3(), Bi = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const pPrev = pts[Math.max(0, i - 1)], pNext = pts[Math.min(n - 1, i + 1)];
    T.subVectors(pNext, pPrev).normalize();
    N.crossVectors(T, Math.abs(T.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up).normalize();
    Bi.crossVectors(T, N).normalize();
    const k = i / (n - 1);
    const r = THREE.MathUtils.lerp(r0, r1, k) * (i === 0 ? 1.25 : 1);
    if (i > 0) vAcc += p.distanceTo(pts[i - 1]);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const dx = Math.cos(a), dy = Math.sin(a);
      const nx = N.x * dx + Bi.x * dy, ny = N.y * dx + Bi.y * dy, nz = N.z * dx + Bi.z * dy;
      B.pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
      B.nor.push(nx, ny, nz);
      B.uv.push((j / radial) * Math.max(r0, 0.02) * Math.PI * 2, vAcc);
    }
  }
  const W = radial + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = base + i * W + j, b = a + 1, c = a + W, d = c + 1;
      B.idx.push(a, c, b, b, c, d);
    }
  }
}

function addLeafCard(L, center, size, rnd, clusterCenter) {
  // ランダムな向きの四角形。法線は木の中心からの放射方向（ふんわりした陰影）
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI));
  const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(size / 2);
  const ay = new THREE.Vector3(0, 1, 0).applyQuaternion(q).multiplyScalar(size / 2);
  const nrm = center.clone().sub(clusterCenter).normalize().add(new THREE.Vector3(0, 0.35, 0)).normalize();
  const base = L.pos.length / 3;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const rr = rnd();
  for (const [u, v] of corners) {
    L.pos.push(center.x + ax.x * u + ay.x * v, center.y + ax.y * u + ay.y * v, center.z + ax.z * u + ay.z * v);
    L.nor.push(nrm.x, nrm.y, nrm.z);
    L.uv.push((u + 1) / 2, (v + 1) / 2);
    L.rnd.push(rr, center.y);
  }
  L.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function growTree(B, L, rnd, opt) {
  const { x, z, trunkH, trunkR, depth, spread, leafSize, leafDensity, lean } = opt;
  const y0 = height(x, z) - 0.05;
  const crownCenter = new THREE.Vector3(x + lean[0] * trunkH * 0.5, y0 + trunkH * 0.95, z + lean[1] * trunkH * 0.5);
  const grow = (start, dir, len, r, level) => {
    const segs = Math.max(3, Math.round(len * 10));
    const pts = [start.clone()];
    const d = dir.clone();
    const p = start.clone();
    for (let i = 1; i <= segs; i++) {
      d.x += (rnd() - 0.5) * 0.25; d.z += (rnd() - 0.5) * 0.25; d.y += level === 0 ? 0.02 : 0.05 - level * 0.02;
      d.normalize();
      p.addScaledVector(d, len / segs);
      pts.push(p.clone());
    }
    const rEnd = r * (level === 0 ? 0.55 : 0.4);
    addBranch(B, pts, r, rEnd, level === 0 ? 10 : level === 1 ? 7 : 5);
    if (level >= depth) {
      // 枝先に葉
      const nLeaves = Math.round(leafDensity * (3 + rnd() * 3));
      for (let i = 0; i < nLeaves; i++) {
        const t = 0.4 + rnd() * 0.6;
        const idx = Math.min(pts.length - 1, Math.floor(t * (pts.length - 1)));
        const c = pts[idx].clone().add(new THREE.Vector3((rnd() - 0.5) * leafSize, (rnd() - 0.3) * leafSize * 0.8, (rnd() - 0.5) * leafSize));
        addLeafCard(L, c, leafSize * (0.7 + rnd() * 0.6), rnd, crownCenter);
      }
      return;
    }
    const kids = level === 0 ? 5 + Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 2);
    for (let i = 0; i < kids; i++) {
      const t = level === 0 ? 0.45 + (i / kids) * 0.55 : 0.3 + rnd() * 0.7;
      const idx = Math.min(pts.length - 1, Math.floor(t * (pts.length - 1)));
      const az = (i / kids) * Math.PI * 2 + rnd() * 1.2;
      const up = level === 0 ? 0.45 + rnd() * 0.5 : 0.2 + rnd() * 0.6;
      const nd = new THREE.Vector3(Math.cos(az) * spread, up, Math.sin(az) * spread).normalize().lerp(d, 0.25).normalize();
      const rr = THREE.MathUtils.lerp(r, rEnd, t) * (level === 0 ? 0.62 : 0.65);
      grow(pts[idx], nd, len * (level === 0 ? 0.58 : 0.62) * (0.8 + rnd() * 0.4) * (1.1 - t * 0.35), rr, level + 1);
    }
    // 幹の先端も伸ばす
    if (level === 0) grow(pts[pts.length - 1], d.clone().lerp(new THREE.Vector3(0, 1, 0), 0.5).normalize(), len * 0.45, rEnd, level + 1);
  };
  grow(new THREE.Vector3(x, y0, z), new THREE.Vector3(lean[0], 1, lean[1]).normalize(), trunkH, trunkR, 0);
  return { x, z, r: trunkR * 2.5 };
}

function geo(B, extra) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
  if (extra) g.setAttribute('lrnd', new THREE.Float32BufferAttribute(extra, 2));
  g.setIndex(B.idx);
  g.computeBoundingSphere();
  return g;
}

function barkMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const u = uv();
  const ridge = fnoise(vec2(u.x.mul(18), u.y.mul(2.2)), 4).mul(0.5).add(0.5).clamp(0, 1);
  const fine = fnoise(vec2(u.x.mul(70), u.y.mul(12)), 2).mul(0.5).add(0.5);
  const lichen = smoothstep(0.62, 0.75, fnoise(vec2(u.x.mul(6), u.y.mul(3)), 3).mul(0.5).add(0.5));
  let c = mix(vec3(0.045, 0.035, 0.028), vec3(0.17, 0.14, 0.11), pow(ridge, 1.3).mul(0.8).add(fine.mul(0.2)));
  c = mix(c, vec3(0.32, 0.36, 0.22), lichen.mul(0.6));
  m.colorNode = c;
  m.roughnessNode = float(0.9);
  m.normalNode = screenBump(ridge.mul(0.9).add(fine.mul(0.15)), 0.012);
  return m;
}

function leafMaterial(tex, sun) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
  const lr = attribute('lrnd', 'vec2');
  const t = texture(tex, uv());
  // 房ごとに色味と明るさを少し変える
  const tint = mix(vec3(0.85, 0.95, 0.8), vec3(1.15, 1.05, 0.75), lr.x);
  m.colorNode = t.rgb.mul(tint);
  m.opacityNode = t.a;
  m.roughnessNode = float(0.62);
  // 風でそよぐ（高い所ほど大きく）
  const sway = mx_noise_float(vec3(positionLocal.x.mul(0.8).sub(time.mul(0.5)), positionLocal.z.mul(0.8), time.mul(0.3)))
    .add(sin(time.mul(2.3).add(lr.x.mul(30))).mul(0.25));
  const amp = sway.mul(0.018).mul(wind.strength).mul(lr.y.add(0.5).clamp(0, 3));
  m.positionNode = positionLocal.add(vec3(wind.dir.x.mul(amp), amp.mul(0.3), wind.dir.y.mul(amp)));
  if (sun) {
    const V = normalize(positionWorld.sub(cameraPosition));
    const back = pow(max(V.dot(sun.dirU), 0), 3);
    m.emissiveNode = t.rgb.mul(vec3(1.1, 1.25, 0.6)).mul(sun.colU).mul(back.mul(0.3));
  }
  return m;
}

export function createTrees({ sun } = {}) {
  const rnd = mulberry32(11);
  const B = { pos: [], nor: [], uv: [], idx: [] };
  const Lsets = [
    { L: { pos: [], nor: [], uv: [], idx: [], rnd: [] }, pal: [[58, 92, 30], [74, 110, 36], [92, 124, 44], [48, 78, 26], [110, 132, 52]] },
    { L: { pos: [], nor: [], uv: [], idx: [], rnd: [] }, pal: [[150, 120, 40], [170, 98, 36], [120, 118, 40], [96, 112, 38], [182, 140, 52]] },
  ];
  const spots = [];
  // 大きな木（奥の丘）
  spots.push(growTree(B, Lsets[0].L, rnd, { x: 2.15, z: -1.55, trunkH: 1.55, trunkR: 0.085, depth: 3, spread: 1.25, leafSize: 0.36, leafDensity: 1.25, lean: [-0.08, 0.05] }));
  // 中くらい（左奥・色づき始め）
  spots.push(growTree(B, Lsets[1].L, rnd, { x: -2.25, z: -1.75, trunkH: 1.1, trunkR: 0.06, depth: 3, spread: 1.1, leafSize: 0.3, leafDensity: 1.0, lean: [0.1, 0.05] }));
  // 池のそばの若木
  spots.push(growTree(B, Lsets[0].L, rnd, { x: -2.7, z: 0.15, trunkH: 0.8, trunkR: 0.04, depth: 2, spread: 1.0, leafSize: 0.26, leafDensity: 1.4, lean: [0.18, 0.1] }));
  spots.push(growTree(B, Lsets[0].L, rnd, { x: 2.9, z: 1.3, trunkH: 0.7, trunkR: 0.035, depth: 2, spread: 1.15, leafSize: 0.24, leafDensity: 1.5, lean: [-0.1, 0.12] }));
  // 低木（幹ほぼなし）
  const bushes = [[-0.2, -2.5], [0.5, -3.1], [3.3, -0.4], [-3.4, -0.9], [-0.1, 3.4], [2.6, 2.6], [-1.6, -2.8]];
  for (const [bx, bz] of bushes) {
    spots.push(growTree(B, Lsets[rnd() < 0.25 ? 1 : 0].L, rnd, { x: bx, z: bz, trunkH: 0.22 + rnd() * 0.12, trunkR: 0.018, depth: 2, spread: 1.8, leafSize: 0.2, leafDensity: 1.6, lean: [(rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4] }));
  }

  const group = new THREE.Group();
  const bark = new THREE.Mesh(geo(B), barkMaterial());
  bark.castShadow = bark.receiveShadow = true;
  bark.name = 'bark';
  group.add(bark);
  const leaves = [];
  Lsets.forEach((s, i) => {
    if (!s.L.pos.length) return;
    const lm = new THREE.Mesh(geo(s.L, s.L.rnd), leafMaterial(leafTexture(100 + i, s.pal), sun));
    lm.castShadow = lm.receiveShadow = true;
    lm.name = 'leaves';
    group.add(lm);
    leaves.push(lm);
  });
  return { group, bark, leaves, spots };
}
