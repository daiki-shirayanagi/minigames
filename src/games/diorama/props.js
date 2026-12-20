// 岩と池の水面
import * as THREE from 'three/webgpu';
import {
  positionWorld, normalWorld, cameraPosition, vec2, vec3, vec4, float, mix, smoothstep, pow, max, normalize, time, reflect,
  mx_fractal_noise_float as fnoise, mx_noise_float, mx_worley_noise_float as worley, reflector, viewportLinearDepth, linearDepth,
  color, clamp, positionLocal,
} from 'three/tsl';
import { height, POND, WATER } from './layout.js';
import { fbm3, mulberry32 } from './noise.js';
import { screenBump } from './trees.js';

function rockGeometry(seed, sx, sy, sz) {
  const g = new THREE.IcosahedronGeometry(1, 5);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const o = seed * 13.1;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 1 + 0.32 * fbm3(v.x * 1.1 + o, v.y * 1.1, v.z * 1.1 - o, 5) + 0.06 * fbm3(v.x * 5 + o, v.y * 5, v.z * 5, 3);
    v.multiplyScalar(d);
    // 角ばらせる（平らな面を作る）
    const fl = Math.max(-0.55, v.y);
    v.y = fl;
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  g.computeVertexNormals();
  return g;
}

function rockMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const p = positionWorld;
  const n1 = fnoise(p.mul(3.0), 4).mul(0.5).add(0.5);
  const n2 = fnoise(p.mul(18.0), 3).mul(0.5).add(0.5);
  const cr = smoothstep(0.06, 0.0, worley(p.mul(5)).sub(0.12).abs());
  let c = mix(vec3(0.16, 0.155, 0.145), vec3(0.42, 0.4, 0.37), n1.mul(0.6).add(n2.mul(0.4)));
  c = c.mul(mix(float(1), float(0.55), cr));
  // 苔（上向きの面）と地衣類の斑点
  const mossN = fnoise(p.mul(4.0), 3).mul(0.35);
  const moss = smoothstep(0.35, 0.75, normalWorld.y.add(mossN));
  const mossC = mix(vec3(0.07, 0.11, 0.03), vec3(0.2, 0.26, 0.07), n2);
  c = mix(c, mossC, moss);
  const lich = smoothstep(0.7, 0.78, fnoise(p.mul(9), 2).mul(0.5).add(0.5)).mul(float(1).sub(moss));
  c = mix(c, vec3(0.55, 0.55, 0.42), lich.mul(0.6));
  m.colorNode = c;
  m.roughnessNode = mix(float(0.78), float(0.95), moss);
  m.normalNode = screenBump(n1.mul(0.6).add(n2.mul(0.25)).sub(cr.mul(0.35)).add(moss.mul(n2).mul(0.2)), 0.05);
  return m;
}

export function createRocks() {
  const rnd = mulberry32(23);
  const group = new THREE.Group();
  const mat = rockMaterial();
  const list = [
    // x, z, sx, sy, sz, sink
    [-0.05, 0.55, 0.42, 0.3, 0.36, 0.1], // 池の東の大岩
    [0.25, 0.95, 0.2, 0.14, 0.18, 0.05],
    [-2.25, 1.85, 0.3, 0.2, 0.26, 0.07],
    [-1.3, -0.1, 0.16, 0.1, 0.14, 0.04],
    [1.55, -2.4, 0.38, 0.28, 0.3, 0.1],
    [2.55, -1.05, 0.18, 0.12, 0.16, 0.04],
    [-0.35, -1.6, 0.24, 0.16, 0.2, 0.06],
    [3.25, 0.75, 0.22, 0.15, 0.2, 0.06],
    [-3.1, 1.2, 0.14, 0.1, 0.12, 0.03],
    // 飛び石（小道の脇）
    [0.95, 2.05, 0.11, 0.05, 0.1, 0.02],
    [0.2, 1.65, 0.09, 0.04, 0.09, 0.02],
  ];
  const spots = [];
  list.forEach(([x, z, sx, sy, sz, sink], i) => {
    const mesh = new THREE.Mesh(rockGeometry(i + 1, sx, sy, sz), mat);
    mesh.position.set(x, height(x, z) + sy * 0.25 - sink, z);
    mesh.rotation.y = rnd() * Math.PI * 2;
    mesh.rotation.z = (rnd() - 0.5) * 0.2;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'rock';
    group.add(mesh);
    spots.push({ x, z, r: Math.max(sx, sz) * 1.05 });
  });
  return { group, spots };
}

export function createWater({ sun, quality = 'high' } = {}) {
  const group = new THREE.Group();
  const reflection = reflector({ resolutionScale: quality === 'high' ? 0.5 : 0.3 });
  reflection.target.rotateX(-Math.PI / 2);
  reflection.target.position.set(0, WATER, 0);
  group.add(reflection.target);

  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true });
  const p = positionWorld;
  // さざ波の法線
  const wave = (q) => fnoise(vec3(q.x.mul(4.5).add(time.mul(0.12)), q.y.mul(4.5).sub(time.mul(0.08)), time.mul(0.25)), 3).mul(0.6)
    .add(mx_noise_float(vec3(q.x.mul(14).sub(time.mul(0.3)), q.y.mul(14), time.mul(0.6))).mul(0.25));
  const e = 0.01;
  const h0 = wave(p.xz);
  const dx = wave(p.xz.add(vec2(e, 0))).sub(h0).div(e);
  const dz = wave(p.xz.add(vec2(0, e))).sub(h0).div(e);
  const N = normalize(vec3(dx.mul(-0.007), 1, dz.mul(-0.007)));
  reflection.uvNode = reflection.uvNode.add(N.xz.mul(0.035));
  const V = normalize(cameraPosition.sub(p));
  const fres = float(0.02).add(float(0.98).mul(pow(float(1).sub(max(V.dot(N), 0)), 5)));
  // 水深（奥の地面との距離）で色と透明度を変える
  const depthDiff = viewportLinearDepth.sub(linearDepth()).mul(200).max(0); // camera.far 基準 → ワールド単位
  const deepC = vec3(0.012, 0.025, 0.02), shallowC = vec3(0.07, 0.09, 0.05);
  const body = mix(shallowC, deepC, smoothstep(0.0, 0.35, depthDiff));
  const refl = reflection.rgb;
  let c = mix(body, refl, clamp(fres.mul(1.1), 0, 1));
  if (sun) {
    const Rv = reflect(V.negate(), N);
    const glint = pow(max(Rv.dot(sun.dirU), 0), 600).mul(30).add(pow(max(Rv.dot(sun.dirU), 0), 60).mul(0.4));
    c = c.add(sun.colU.mul(glint));
  }
  const dbg = new URLSearchParams(location.search).get('water');
  m.colorNode = dbg === 'refl' ? refl : dbg === 'depth' ? vec3(depthDiff.mul(3)) : c;
  m.opacityNode = dbg ? float(1) : clamp(smoothstep(0.0, 0.12, depthDiff).mul(0.85).add(fres), 0, 1);
  const geo = new THREE.CircleGeometry(POND.r * 1.4, 96).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(POND.x, WATER, POND.z);
  mesh.name = 'water';
  mesh.receiveShadow = false;
  group.add(mesh);
  return { group, mesh, reflection };
}
