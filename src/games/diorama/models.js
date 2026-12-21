// Poly Haven（CC0）の 3D モデルを置く: 苔むした岩、倒木、切り株、シダ、石のかまど（夜は火が灯る）。
// 置き場所は先に決めておき（草がそこを避けられるように）、モデルは届いた順に現れる。
import * as THREE from 'three/webgpu';
import {
  instancedBufferAttribute, time, vec3, float, sin, fract, mix, smoothstep, uv, length, pow, max, uniform,
} from 'three/tsl';
import { height } from './layout.js';
import { mulberry32 } from './noise.js';
import { model } from './assets.js';

// 岩: x, z, 横幅の半分, 縦の潰し, 沈み込み, 使う岩の番号
const ROCKS = [
  [-0.05, 0.55, 0.42, 0.75, 0.1, 0], // 池の東の大岩
  [0.25, 0.95, 0.2, 0.8, 0.04, 1],
  [-2.25, 1.85, 0.3, 0.8, 0.06, 2],
  [-1.3, -0.1, 0.16, 0.8, 0.03, 3],
  [1.55, -2.4, 0.38, 0.8, 0.08, 6],
  [2.55, -1.05, 0.18, 0.8, 0.03, 4],
  [-0.35, -1.6, 0.24, 0.8, 0.05, 5],
  [3.25, 0.75, 0.22, 0.8, 0.05, 1],
  [-3.1, 1.2, 0.14, 0.8, 0.03, 3],
];
const FIRE = { x: 1.85, z: 1.05, r: 0.19 };
const LOG = { x: 0.15, z: -0.75, len: 1.4, rot: 0.5 };
const STUMP = { x: -1.45, z: -0.7, r: 0.16 };
const FERNS = [
  [2.55, -1.15], [1.75, -2.0], [2.5, -1.95], [-2.4, 0.55], [-2.95, -0.2], [-1.95, -1.3], [-2.65, -1.4],
  [-2.6, 1.55], [3.0, 1.75], [2.6, 0.95], [-0.75, -1.75], [0.6, -1.15],
];

export const propSpots = [
  ...ROCKS.map(([x, z, r]) => ({ x, z, r: r * 0.95 })),
  { x: FIRE.x, z: FIRE.z, r: FIRE.r * 1.35 },
  { x: STUMP.x, z: STUMP.z, r: STUMP.r * 1.05 },
  ...FERNS.map(([x, z]) => ({ x, z, r: 0.07 })),
  // 倒木はいくつかの円で覆う
  ...[-0.42, -0.21, 0, 0.21, 0.42].map((t) => ({ x: LOG.x + Math.cos(LOG.rot) * LOG.len * t, z: LOG.z - Math.sin(LOG.rot) * LOG.len * t, r: 0.085 })),
];

function prepare(obj) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const m = o.material;
    if (m) { m.envMapIntensity = 1; if (m.alphaTest === 0 && m.transparent) m.alphaTest = 0.5; }
  });
  return obj;
}

// 物体を (x,z) の地面に置く: 大きさ size（横幅の最大値）にそろえ、底を少し埋める
function place(obj, x, z, size, sink, rotY = 0, squash = 1) {
  const box = new THREE.Box3().setFromObject(obj);
  const sz = box.getSize(new THREE.Vector3());
  const ctr = box.getCenter(new THREE.Vector3());
  const s = size / Math.max(sz.x, sz.z);
  const pivot = new THREE.Group();
  obj.position.x -= ctr.x; obj.position.y -= box.min.y; obj.position.z -= ctr.z;
  pivot.add(obj);
  pivot.scale.set(s, s * squash, s);
  pivot.rotation.y = rotY;
  // 斜面でも浮かないよう、足元のいちばん低い所に合わせる
  const r = size * 0.4;
  let h = height(x, z);
  for (let a = 0; a < 6; a++) h = Math.min(h, height(x + Math.cos(a) * r, z + Math.sin(a) * r));
  pivot.position.set(x, h - sink, z);
  return pivot;
}

// ---- かまどの火: 炎（ゆらめく光の粒）＋火の粉＋明滅する光 ----
function fire(uFire, base) {
  const K = FIRE.r / 0.12;
  const g = new THREE.Group();
  const rnd = mulberry32(5);
  const mk = (N, fn) => {
    const a = [];
    for (let i = 0; i < N; i++) a.push(rnd(), rnd(), rnd(), rnd());
    const b = instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    fn(m, b);
    const s = new THREE.Sprite(m);
    s.count = N; s.frustumCulled = false; s.renderOrder = 11;
    s.position.copy(base);
    g.add(s);
  };
  // 炎: 下から湧いて上で消える
  mk(26, (m, b) => {
    const life = fract(time.mul(b.z.mul(0.8).add(1.1)).add(b.w));
    const ang = b.x.mul(6.283);
    const r0 = b.y.sqrt().mul(0.028 * K).mul(float(1).sub(life.mul(0.8)));
    m.positionNode = vec3(ang.cos().mul(r0).add(sin(time.mul(7).add(b.w.mul(20))).mul(0.004 * K)), life.mul(0.085 * K), ang.sin().mul(r0));
    m.scaleNode = mix(float(0.045 * K), float(0.012 * K), life);
    const d = length(uv().sub(0.5)).mul(2);
    const shape = pow(max(float(1).sub(d), 0), 2.2);
    const col = mix(vec3(1.0, 0.55, 0.12), vec3(1.0, 0.18, 0.02), life).mul(mix(float(3.2), float(0.6), life));
    m.colorNode = col.mul(shape).mul(smoothstep(0.0, 0.12, life)).mul(uFire);
    m.opacityNode = float(1);
  });
  // 火の粉: ふわっと高く舞い上がる
  mk(14, (m, b) => {
    const life = fract(time.mul(b.z.mul(0.25).add(0.18)).add(b.w));
    const ang = b.x.mul(6.283).add(life.mul(3));
    m.positionNode = vec3(ang.cos().mul(life.mul(0.05 * K).add(0.01 * K)), life.mul(0.45 * K), ang.sin().mul(life.mul(0.05 * K).add(0.01 * K)));
    m.scaleNode = float(0.012 * K);
    const d = length(uv().sub(0.5)).mul(2);
    const blink = sin(time.mul(13).add(b.y.mul(40))).mul(0.4).add(0.6);
    m.colorNode = vec3(1.0, 0.45, 0.1).mul(pow(max(float(1).sub(d), 0), 3).mul(4)).mul(float(1).sub(life)).mul(blink).mul(uFire);
    m.opacityNode = float(1);
  });
  const light = new THREE.PointLight(0xff8a3a, 0, 3.0, 1.6);
  light.position.copy(base).add(new THREE.Vector3(0, 0.07 * K, 0));
  g.add(light);
  return { group: g, light };
}

export function createProps({ uNight, lowQuality = false, onChange } = {}) {
  const group = new THREE.Group();
  const rnd = mulberry32(77);
  const uFire = uniform(0);
  const loads = [];
  const add = (p) => { group.add(p); onChange?.(); };

  // 岩（苔の岩セット6個＋大きめの岩1個から選ぶ）
  loads.push(Promise.all([model('rock_moss_set_01'), model('rock_07')]).then(([set, big]) => {
    const pieces = [];
    for (const root of [set, big]) {
      root.updateMatrixWorld(true);
      root.traverse((m) => {
        if (!m.isMesh) return;
        const c = new THREE.Mesh(m.geometry, m.material);
        c.applyMatrix4(m.matrixWorld);
        pieces.push(c);
      });
    }
    for (const [x, z, r, squash, sink, k] of ROCKS) {
      const o = prepare(pieces[k % pieces.length].clone());
      add(place(o, x, z, r * 2, sink, rnd() * Math.PI * 2, squash));
    }
  }));
  // 倒木
  loads.push(model('dead_tree_trunk').then((o) => {
    add(place(prepare(o), LOG.x, LOG.z, LOG.len, 0.02, LOG.rot));
  }));
  // 切り株
  loads.push(model('tree_stump_01').then((o) => {
    add(place(prepare(o), STUMP.x, STUMP.z, STUMP.r * 2, 0.01, 1.3));
  }));
  // シダ（木の根もとや日陰に）
  loads.push(model('fern_02').then((o) => {
    prepare(o);
    for (const [x, z] of FERNS) {
      const s = 0.55 + rnd() * 0.3;
      add(place(o.clone(), x, z, s, 0.005, rnd() * Math.PI * 2, 0.8 + rnd() * 0.3));
    }
  }));
  // 石のかまど（夜は火が灯る）
  let fireFx = null;
  loads.push(model('stone_fire_pit').then((o) => {
    const p = place(prepare(o), FIRE.x, FIRE.z, FIRE.r * 2, 0.01, 0.4);
    add(p);
    fireFx = fire(uFire, new THREE.Vector3(FIRE.x, p.position.y + 0.02 * FIRE.r / 0.12, FIRE.z));
    fireFx.light.castShadow = !lowQuality;
    fireFx.light.shadow.mapSize.set(256, 256);
    group.add(fireFx.group);
  }));

  return {
    group,
    ready: Promise.all(loads),
    update(t) {
      // 夕方から火を入れる
      const k = Math.min(1, Math.max(0, (uNight.value - 0.05) / 0.45));
      const on = k * k * (3 - 2 * k);
      uFire.value = on;
      if (fireFx) {
        const fl = 0.75 + 0.15 * Math.sin(t * 11.3) + 0.1 * Math.sin(t * 23.7 + 1.3) + 0.08 * Math.sin(t * 5.1);
        fireFx.light.intensity = on * fl * 1.6;
        fireFx.light.visible = on > 0.01;
      }
    },
  };
}
