// 草：株（ひとかたまり）ごとに葉を生やし、1つのメッシュにまとめる。風で揺れる。
import * as THREE from 'three/webgpu';
import {
  attribute, positionLocal, positionWorld, cameraPosition, vec3, float, mix, smoothstep, time, sin, max, pow,
  uniform, normalize, vec2,
} from 'three/tsl';
import { R, rim, height, surface, pondD, pathDist, WATER } from './layout.js';
import { groundNormal } from './terrain.js';
import { mulberry32, fbm2, smoothstep as ss } from './noise.js';
import { N2v } from './noisetex.js';

export const wind = { dir: uniform(new THREE.Vector2(0.8, 0.6).normalize()), strength: uniform(1) };

export function createGrass({ density = 1, sun, avoid = [] } = {}) {
  const rnd = mulberry32(7);
  const SEG = 4;
  const pos = [], nor = [], col = [], gd = [], idx = [];
  const tufts = Math.round(16000 * density);
  const tmpN = new THREE.Vector3();
  let blades = 0;
  const blocked = (x, z) => avoid.some((a) => (x - a.x) ** 2 + (z - a.z) ** 2 < a.r * a.r);

  for (let t = 0; t < tufts; t++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * rim(a) * 0.985;
    const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    const h0 = height(cx, cz);
    if (h0 < WATER + 0.005) continue;
    const n0 = groundNormal(cx, cz);
    const [grassW, pathW] = surface(cx, cz, 1 - n0.y);
    if (rnd() > grassW * 1.15 || blocked(cx, cz)) continue;
    const pd = pondD(cx, cz);
    const reed = ss(1.25, 1.02, pd) * (h0 < WATER + 0.12 ? 1 : 0.3);
    const lush = 0.5 + 0.5 * ss(-0.3, 0.5, fbm2(cx * 0.7 - 4, cz * 0.7 + 2, 3));
    const nearPath = ss(0.15, 0.55, pathDist(cx, cz));
    const baseH = (0.06 + 0.12 * lush) * (0.55 + 0.45 * nearPath) * (1 + reed * 1.8);
    const count = 7 + Math.floor(rnd() * 9);
    // 株の色味（緑〜黄緑、ところどころ枯れ草）
    const dry = rnd() < 0.08 + 0.12 * (1 - lush) ? 1 : 0;
    const hue = rnd();
    for (let b = 0; b < count; b++) {
      const ba = rnd() * Math.PI * 2;
      const br = Math.sqrt(rnd()) * (0.035 + reed * 0.02);
      const x = cx + Math.cos(ba) * br, z = cz + Math.sin(ba) * br;
      const y = height(x, z) - 0.004;
      const hgt = baseH * (0.55 + rnd() * 0.75);
      const wid = (0.0065 + rnd() * 0.005) * (1 + reed * 0.5);
      // 外側へ傾ける
      const lean = 0.15 + rnd() * 0.45;
      const lx = Math.cos(ba) * lean, lz = Math.sin(ba) * lean;
      const face = rnd() * Math.PI;
      const fx = Math.cos(face), fz = Math.sin(face); // 葉の幅方向
      const curl = (rnd() - 0.5) * 0.6;
      // 色
      const g0 = new THREE.Color().setHSL(0.2 + hue * 0.07 + (rnd() - 0.5) * 0.03, 0.5 + rnd() * 0.25, 0.2 + rnd() * 0.1);
      if (dry) g0.setHSL(0.11 + rnd() * 0.03, 0.35 + rnd() * 0.15, 0.38 + rnd() * 0.12);
      if (reed > 0.5) g0.setHSL(0.18 + rnd() * 0.04, 0.4, 0.22 + rnd() * 0.06);
      const base = pos.length / 3;
      const rand = rnd();
      for (let s = 0; s <= SEG; s++) {
        const k = s / SEG;
        const bend = k * k;
        const px = x + (lx + fx * curl) * bend * hgt;
        const pz = z + (lz + fz * curl) * bend * hgt;
        const py = y + hgt * (k - 0.25 * bend * lean);
        const w = wid * (1 - Math.pow(k, 1.6) * 0.92) * (s === 0 ? 0.8 : 1);
        // 法線: 葉の面を上向きに寄せる（柔らかく見える）
        tmpN.set(-fz, 0, fx).multiplyScalar(0.55).add(new THREE.Vector3(0, 1, 0)).normalize();
        if (s < SEG) {
          pos.push(px - fx * w, py, pz - fz * w, px + fx * w, py, pz + fz * w);
          nor.push(tmpN.x, tmpN.y, tmpN.z, tmpN.x, tmpN.y, tmpN.z);
          col.push(g0.r, g0.g, g0.b, g0.r, g0.g, g0.b);
          gd.push(k, rand, x, z, k, rand, x, z);
        } else {
          pos.push(px, py, pz);
          nor.push(tmpN.x, tmpN.y, tmpN.z);
          col.push(g0.r, g0.g, g0.b);
          gd.push(1, rand, x, z);
        }
      }
      for (let s = 0; s < SEG - 1; s++) {
        const a0 = base + s * 2;
        idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
      }
      const last = base + (SEG - 1) * 2;
      idx.push(last, last + 1, last + 2);
      blades++;
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('gdata', new THREE.Float32BufferAttribute(gd, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();

  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const gdA = attribute('gdata', 'vec4');
  const k = gdA.x, rand = gdA.y, root = gdA.zw;
  const gust = N2v(vec2(root.x.mul(0.04).sub(time.mul(0.035)), root.y.mul(0.04).add(time.mul(0.008)))).r;
  const flutter = sin(time.mul(3.1).add(rand.mul(40)).add(root.x.mul(3))).mul(0.25);
  const amt = k.mul(k).mul(gust.mul(0.9).add(0.15).add(flutter.mul(0.3))).mul(wind.strength).mul(0.045);
  m.positionNode = positionLocal.add(vec3(wind.dir.x.mul(amt), amt.mul(amt).mul(-6), wind.dir.y.mul(amt)));
  const c = attribute('color', 'vec3');
  const tip = mix(c, c.mul(vec3(1.3, 1.25, 0.85)).add(0.015), pow(k, 1.5));
  m.colorNode = mix(c.mul(0.3), tip, smoothstep(0.0, 0.6, k));
  m.roughnessNode = float(0.8);
  m.metalnessNode = float(0);
  // 逆光で葉が透ける
  if (sun) {
    const V = normalize(positionWorld.sub(cameraPosition));
    const back = pow(max(V.dot(sun.dirU), 0), 4);
    m.emissiveNode = tip.mul(sun.colU).mul(back.mul(k).mul(0.35));
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'grass';
  mesh.userData.blades = blades;
  return mesh;
}
