// 岩と池の水面
import * as THREE from 'three/webgpu';
import {
  positionWorld, normalWorld, cameraPosition, vec2, vec3, vec4, float, mix, smoothstep, pow, max, normalize, time, reflect,
  mx_fractal_noise_float as fnoise, mx_noise_float, mx_worley_noise_float as worley, reflector, viewportLinearDepth, linearDepth,
  color, clamp, positionLocal, hash, sin,
} from 'three/tsl';
import { height, POND, WATER } from './layout.js';
import { fbm3, mulberry32 } from './noise.js';
import { screenBump } from './bump.js';
import { N2, N3 } from './noisetex.js';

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
  const A = N3(p.mul(0.75)), B = N3(p.mul(1.15));
  const n1 = A.r, n2 = B.a;
  const cr = smoothstep(0.06, 0.0, A.b.sub(0.12).abs());
  let c = mix(vec3(0.16, 0.155, 0.145), vec3(0.42, 0.4, 0.37), n1.mul(0.6).add(n2.mul(0.4)));
  c = c.mul(mix(float(1), float(0.55), cr));
  // 苔（上向きの面）と地衣類の斑点
  const mossN = A.g.sub(0.5).mul(0.7);
  const moss = smoothstep(0.35, 0.75, normalWorld.y.add(mossN));
  const mossC = mix(vec3(0.07, 0.11, 0.03), vec3(0.2, 0.26, 0.07), n2);
  c = mix(c, mossC, moss);
  const lich = smoothstep(0.7, 0.78, B.g).mul(float(1).sub(moss));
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

export function createWater({ sun, reflScale = 0.5, skyRefl = null, lightU = null } = {}) {
  const group = new THREE.Group();
  // 鏡面反射は重いので、軽量モードでは空の色だけを映す
  const reflection = reflScale > 0 ? reflector({ resolutionScale: reflScale }) : null;
  if (reflection) {
    reflection.target.rotateX(-Math.PI / 2);
    reflection.target.position.set(0, WATER, 0);
    group.add(reflection.target);
  }

  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true });
  const p = positionWorld;
  // さざ波の法線
  // 波紋: 魚やカエルが時々つくる輪（3 か所が時間をずらして現れては消える）
  const ripple = (q) => {
    let h = float(0);
    for (let k = 0; k < 3; k++) {
      const tt = time.add(k * 1.9).div(5.5);
      const cell = tt.floor();
      const tau = tt.fract().mul(5.5);
      const c = vec2(hash(cell.add(k * 13.1)), hash(cell.add(k * 7.7 + 3.3))).sub(0.5).mul(POND.r * 1.1).add(vec2(POND.x, POND.z));
      const d = q.sub(c).length();
      const front = tau.mul(0.22);
      const env = smoothstep(0.12, 0.0, d.sub(front).abs()).mul(float(1).sub(tau.div(5.5))).mul(smoothstep(0.0, 0.3, tau));
      h = h.add(sin(d.mul(70).sub(tau.mul(14))).mul(env).mul(0.5));
    }
    return h;
  };
  const wave = (q) => N2(q.mul(1.1).add(vec2(time.mul(0.012), time.mul(-0.008)))).r.mul(0.6)
    .add(N2(q.mul(0.9).add(vec2(time.mul(-0.02), time.mul(0.015)))).a.mul(0.25))
    .add(ripple(q));
  const e = 0.02;
  const h0 = wave(p.xz);
  const dx = wave(p.xz.add(vec2(e, 0))).sub(h0).div(e);
  const dz = wave(p.xz.add(vec2(0, e))).sub(h0).div(e);
  const N = normalize(vec3(dx.mul(-0.007), 1, dz.mul(-0.007)));
  if (reflection) reflection.uvNode = reflection.uvNode.add(N.xz.mul(0.035));
  const V = normalize(cameraPosition.sub(p));
  const fres = float(0.02).add(float(0.98).mul(pow(float(1).sub(max(V.dot(N), 0)), 5)));
  // 水深（奥の地面との距離）で色と透明度を変える
  const depthDiff = viewportLinearDepth.sub(linearDepth()).mul(200).max(0); // camera.far 基準 → ワールド単位
  const deepC = vec3(0.012, 0.025, 0.02), shallowC = vec3(0.07, 0.09, 0.05);
  // 水そのものの色は周りの明るさに合わせる（夜に光って見えないように）
  const body = mix(shallowC, deepC, smoothstep(0.0, 0.35, depthDiff)).mul(lightU ?? float(1));
  const refl = reflection ? reflection.rgb : skyRefl.mul(0.8);
  let c = mix(body, refl, clamp(fres.mul(1.1), 0, 1));
  if (sun) {
    const Rv = reflect(V.negate(), N);
    const glint = pow(max(Rv.dot(sun.dirU), 0), 600).mul(30).add(pow(max(Rv.dot(sun.dirU), 0), 60).mul(0.4));
    c = c.add(sun.colU.mul(glint));
  }
  const dbg = new URLSearchParams(location.search).get('water');
  m.colorNode = dbg === 'body' ? body : dbg === 'fres' ? vec3(fres) : dbg === 'refl' ? refl : dbg === 'depth' ? vec3(depthDiff.mul(3)) : c;
  m.opacityNode = dbg ? float(1) : clamp(smoothstep(0.0, 0.12, depthDiff).mul(0.85).add(fres), 0, 1);
  const geo = new THREE.CircleGeometry(POND.r * 1.4, 96).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(POND.x, WATER, POND.z);
  mesh.name = 'water';
  mesh.receiveShadow = false;
  group.add(mesh);
  return { group, mesh, reflection };
}
