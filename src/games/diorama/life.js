// 箱庭の生き物たち: 昼は鳥・蝶・落ち葉・散歩する人、夜はホタルとランタンを持った人。
// ほとんどの動きはシェーダー内で時間から計算する（CPU の負担を増やさない）。鳥と人だけ CPU で動かす。
import * as THREE from 'three/webgpu';
import {
  instancedBufferAttribute, positionLocal, time, vec3, vec2, float, sin, cos, abs, mix, smoothstep, uv, length, pow, max,
  instanceIndex, hash, uniform, atan, fract, color,
} from 'three/tsl';
import { height, PATH, POND, R, pondD } from './layout.js';
import { mulberry32 } from './noise.js';
import { wind } from './grass.js';
import { gltf } from './assets.js';

const iattr = (arr, size) => instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(arr), size));

// y 軸まわりの回転
const rotY = (p, a) => vec3(p.x.mul(cos(a)).add(p.z.mul(sin(a))), p.y, p.z.mul(cos(a)).sub(p.x.mul(sin(a))));

// ---- ホタル（夜）: 光る点がふわふわ漂い、ゆっくり明滅する ----
function fireflies(uNight, rnd) {
  const N = 70;
  const base = [];
  for (let i = 0; i < N; i++) {
    // 池のまわりと草むらに多め
    let x, z;
    if (i < N * 0.6) {
      const a = rnd() * Math.PI * 2, r = POND.r * (0.7 + rnd() * 0.8);
      x = POND.x + Math.cos(a) * r; z = POND.z + Math.sin(a) * r;
    } else {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * R * 0.85;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
    }
    base.push(x, Math.max(height(x, z), -0.15) + 0.06 + rnd() * 0.35, z, rnd());
  }
  const b = iattr(base, 4);
  const ph = b.w.mul(6.283);
  const t = time;
  const off = vec3(
    sin(t.mul(0.37).add(ph)).mul(0.22).add(sin(t.mul(0.9).add(ph.mul(3))).mul(0.05)),
    sin(t.mul(0.53).add(ph.mul(2))).mul(0.07),
    cos(t.mul(0.29).add(ph.mul(1.7))).mul(0.22).add(cos(t.mul(1.1).add(ph))).mul(0.05),
  );
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  m.positionNode = b.xyz.add(off);
  m.scaleNode = float(0.07);
  const d = length(uv().sub(0.5)).mul(2);
  const core = pow(max(float(1).sub(d), 0), 6).mul(5);
  const halo = pow(max(float(1).sub(d), 0), 2).mul(0.5);
  const blink = pow(max(sin(t.mul(1.3).add(ph.mul(7))), 0), 3).mul(0.85).add(0.15);
  m.colorNode = vec3(0.75, 1.0, 0.28).mul(core.add(halo)).mul(blink).mul(uNight);
  m.opacityNode = float(1);
  const s = new THREE.Sprite(m);
  s.count = N;
  s.frustumCulled = false;
  s.renderOrder = 10;
  return s;
}

// ---- 蝶（昼）: 花の上を羽ばたきながら飛ぶ ----
function butterflies(uDay, rnd) {
  const N = 7;
  const g = new THREE.BufferGeometry();
  // 左右の羽（x<0 / x>0）。前羽と後羽で 4 枚
  const v = [], u = [];
  const wing = (sx) => {
    const quad = (x0, z0, x1, z1) => {
      v.push(0, 0, z0, sx * x1, 0, z0, sx * x1, 0, z1, 0, 0, z0, sx * x1, 0, z1, 0, 0, z1);
      u.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    };
    quad(0, 0.0, 0.03, 0.028); // 前羽
    quad(0, -0.022, 0.022, 0.0); // 後羽
  };
  wing(1); wing(-1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.computeVertexNormals();
  const base = [];
  const spots = [[0.2, 2.2], [-0.4, 0.0], [2.4, 0.6], [-2.0, 2.5], [1.0, -1.2], [-1.2, -2.2], [2.9, -0.2]];
  for (let i = 0; i < N; i++) { const [x, z] = spots[i]; base.push(x, height(x, z), z, rnd()); }
  const b = iattr(base, 4);
  const ph = b.w.mul(6.283);
  const t = time;
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const p = positionLocal;
  const flap = sin(t.mul(16).add(ph.mul(5))).mul(0.9).add(0.35);
  const ax = abs(p.x);
  const local = vec3(p.x.mul(cos(flap)), ax.mul(sin(flap)), p.z);
  const sp = t.mul(0.35).add(ph), sq = t.mul(0.27).add(ph.mul(2));
  const path = vec3(sin(sp).mul(0.55), float(0.09).add(abs(sin(t.mul(1.7).add(ph))).mul(0.1)), cos(sq).mul(0.55));
  const heading = atan(cos(sp).mul(0.35 * 0.55), sin(sq).mul(-0.27 * 0.55));
  const show = smoothstep(0.35, 0.7, uDay);
  m.positionNode = b.xyz.add(path).add(rotY(local.mul(show), heading));
  // 羽の色（個体ごとに 3 種）と模様
  const kind = hash(instanceIndex.toFloat().add(3.1));
  const wc = mix(mix(color(0xf2c230), color(0xf4f1e6), smoothstep(0.33, 0.34, kind)), color(0x6a8fd8), smoothstep(0.66, 0.67, kind));
  const edge = smoothstep(0.75, 0.95, uv().x);
  m.colorNode = mix(wc, color(0x1c160f), edge.mul(0.85));
  m.roughnessNode = float(0.7);
  const mesh = new THREE.InstancedMesh(g, m, N);
  mesh.frustumCulled = false;
  return mesh;
}

// ---- 落ち葉（紅葉した木から）----
function fallingLeaves(rnd, tree) {
  const N = 16;
  const g = new THREE.PlaneGeometry(0.028, 0.04);
  const base = [];
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2, r = 0.2 + rnd() * 0.45;
    const x = tree.x + Math.cos(a) * r, z = tree.z + Math.sin(a) * r;
    const gy = height(x, z);
    base.push(x, gy, z, rnd());
  }
  const b = iattr(base, 4);
  const ph = b.w.mul(6.283);
  const t = time;
  const f = fract(t.mul(0.045).add(b.w)); // 落ちる進み具合
  const top = float(tree.top);
  const y = mix(top, b.y.add(0.005), f);
  const swirl = vec3(sin(t.mul(1.4).add(ph.mul(3))).mul(0.12), 0, cos(t.mul(1.1).add(ph)).mul(0.12)).mul(f);
  const drift = vec3(wind.dir.x, 0, wind.dir.y).mul(f.mul(0.5));
  // くるくる回る
  const a1 = t.mul(3.1).add(ph.mul(4)), a2 = t.mul(2.3).add(ph);
  const p = positionLocal;
  const r1 = vec3(p.x, p.y.mul(cos(a1)), p.y.mul(sin(a1)));
  const local = rotY(r1, a2).mul(smoothstep(0.0, 0.03, f).mul(smoothstep(1.0, 0.93, f)));
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  m.positionNode = vec3(b.x, y, b.z).add(swirl).add(drift).add(local);
  const k = hash(instanceIndex.toFloat().add(9.7));
  m.colorNode = mix(color(0xb5541c), color(0xd9a02a), k);
  m.roughnessNode = float(0.75);
  const mesh = new THREE.InstancedMesh(g, m, N);
  mesh.frustumCulled = false;
  return mesh;
}

// ---- 鳥（昼）: 島のまわりを群れで旋回。ときどき滑空 ----
function birds() {
  const N = 6;
  const g = new THREE.BufferGeometry();
  // 胴（細長い菱形）と左右の翼
  const v = [
    0, 0, 0.05, 0.008, 0, 0, 0, 0.006, -0.04, 0, 0, 0.05, 0, 0.006, -0.04, -0.008, 0, 0,
    0.004, 0, 0.012, 0.07, 0, -0.005, 0.004, 0, -0.012, -0.004, 0, 0.012, -0.004, 0, -0.012, -0.07, 0, -0.005,
    0, 0, -0.035, 0.018, 0, -0.06, -0.018, 0, -0.06,
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const p = positionLocal;
  const id = instanceIndex.toFloat();
  const glide = smoothstep(-0.2, 0.3, sin(time.mul(0.45).add(id.mul(1.7))));
  const flap = sin(time.mul(11).add(id.mul(2.3))).mul(mix(float(0.25), float(1), glide));
  const ax = abs(p.x);
  m.positionNode = vec3(p.x, p.y.add(ax.mul(flap).mul(0.9)), p.z.sub(ax.mul(ax).mul(2)));
  m.colorNode = color(0x2b2622);
  m.roughnessNode = float(0.8);
  const mesh = new THREE.InstancedMesh(g, m, N);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const prev = [];
  mesh.userData.update = (t, day) => {
    const show = THREE.MathUtils.smoothstep(day, 0.35, 0.7);
    for (let i = 0; i < N; i++) {
      const w = 0.16 + 0.01 * i;
      const th = t * w + i * 0.35 + Math.sin(t * 0.13 + i) * 0.2;
      const r = 5.6 + Math.sin(t * 0.21 + i * 1.3) * 0.9 + i * 0.12;
      const y = 1.9 + Math.sin(t * 0.33 + i * 0.8) * 0.45 + (i % 3) * 0.15;
      dummy.position.set(Math.cos(th) * r, y, Math.sin(th) * r);
      // 進行方向を向き、旋回で少し傾ける
      const tx = -Math.sin(th), tz = Math.cos(th);
      dummy.rotation.set(0, Math.atan2(tx, tz), 0);
      dummy.rotateZ(-0.35);
      dummy.scale.setScalar(Math.max(0.0001, show) * 1.4);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      prev[i] = th;
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}

// ---- 散歩する人（麦わら帽子）。夜はランタンを提げる ----
function walker(lowQuality) {
  const H = 0.34; // 身長（島全体を見た時にも人だと分かる大きさ。実寸よりやや大きめ）
  const root = new THREE.Group();
  const mat = (c, r = 0.8) => { const m = new THREE.MeshStandardNodeMaterial({ color: c }); m.roughness = r; return m; };
  const skin = mat(0xd9a77f, 0.6), shirt = mat(0xe9e3d3), pants = mat(0x34405a), shoe = mat(0x3a2a20), straw = mat(0xd8b46a, 0.9), band = mat(0x7a2a22);
  const cap = (r, len, m) => {
    const g = new THREE.CapsuleGeometry(r, len, 4, 10);
    g.translate(0, -len / 2 - r, 0); // 上端を原点（関節）に
    return new THREE.Mesh(g, m);
  };
  const body = new THREE.Group();
  root.add(body);
  const legs = [], arms = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.045 * H / 0.2, 0.5 * H, 0);
    const leg = cap(0.022 * H / 0.2 * 1, 0.42 * H, pants);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.035 * H / 0.2, 0.02 * H / 0.2, 0.07 * H / 0.2), shoe);
    foot.position.set(0, -0.49 * H, 0.012 * H / 0.2);
    hip.add(leg, foot);
    body.add(hip);
    legs.push(hip);
    const sh = new THREE.Group();
    sh.position.set(sx * 0.115 * H, 0.8 * H, 0);
    const arm = cap(0.018 * H / 0.2, 0.3 * H, shirt);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.02 * H / 0.2, 8, 6), skin);
    hand.position.y = -0.37 * H;
    sh.add(arm, hand);
    body.add(sh);
    arms.push(sh);
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.075 * H, 0.17 * H, 4, 12), shirt);
  torso.scale.set(1, 1, 0.65);
  torso.position.y = 0.68 * H;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.065 * H, 14, 10), skin);
  head.position.y = 0.93 * H;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * H, 0.16 * H, 0.008 * H, 24), straw);
  brim.position.y = 0.99 * H;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * H, 0.07 * H, 0.06 * H, 16), straw);
  crown.position.y = 1.03 * H;
  const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.071 * H, 0.071 * H, 0.015 * H, 16), band);
  rib.position.y = 1.01 * H;
  body.add(torso, head, brim, crown, rib);

  // ランタン（右手）
  const lantern = new THREE.Group();
  const lm = new THREE.MeshStandardNodeMaterial({ color: 0x222018 });
  const glass = new THREE.MeshBasicNodeMaterial();
  const uGlow = uniform(0);
  glass.colorNode = vec3(1.0, 0.62, 0.22).mul(uGlow.mul(2.6).add(0.15));
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.03 * H / 0.2, 0.04 * H / 0.2, 0.03 * H / 0.2), glass);
  const lid = new THREE.Mesh(new THREE.ConeGeometry(0.024 * H / 0.2, 0.015 * H / 0.2, 4), lm);
  lid.position.y = 0.027 * H / 0.2;
  lid.rotation.y = Math.PI / 4;
  lantern.add(box, lid);
  lantern.position.set(0, -0.43 * H, 0.01);
  arms[1].add(lantern);
  const light = new THREE.PointLight(0xffa850, 0, 2.2, 2);
  light.position.copy(lantern.position);
  arms[1].add(light);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = !lowQuality; o.receiveShadow = true; } });
  box.castShadow = false;

  // Meshy で作った人（骨と歩きのアニメ付き）が届いたら、カプセルの人形と差し替える
  let mixer = null, walkAct = null, hand = null;
  const tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), yawQ = new THREE.Quaternion(), tmpP = new THREE.Vector3();
  gltf('walker').then((g) => {
    const m = g.scene;
    m.updateMatrixWorld(true);
    const box3 = new THREE.Box3().setFromObject(m);
    const size = box3.getSize(new THREE.Vector3());
    const k = (H * 1.05) / size.y; // 帽子込みで少し背が高い
    const holder = new THREE.Group();
    holder.scale.setScalar(k);
    holder.position.y = -box3.min.y * k;
    holder.add(m);
    m.traverse((o) => {
      if (o.isMesh) { o.castShadow = !lowQuality; o.receiveShadow = true; o.frustumCulled = false; }
      if (o.isBone && /RightHand$/.test(o.name)) hand = o;
    });
    // 歩きは「その場歩き」にする（腰の前後移動を消す。進むのはこちらで動かす）
    const clip = g.animations[0];
    for (const tr of clip.tracks) {
      if (/Hips\.position$/.test(tr.name)) {
        const v = tr.values, x0 = v[0], z0 = v[2];
        for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
      }
    }
    mixer = new THREE.AnimationMixer(m);
    walkAct = mixer.clipAction(clip);
    walkAct.play();
    // 足の運びと進む速さを合わせる（1周期 ≒ 2歩 ≒ 身長の 0.8 倍）
    walkAct.timeScale = (speed * clip.duration) / (0.8 * H);
    body.visible = false;
    root.add(holder);
    if (hand) {
      hand.add(lantern, light);
      lantern.position.set(0, 0, 0);
      light.position.set(0, 0, 0);
    }
  }).catch((e) => console.warn('walker model', e));

  // 小道に沿って往復（島の内側だけ）
  const pts = PATH.map(([x, z]) => new THREE.Vector2(x, z));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const L = cum[cum.length - 1];
  const at = (s) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const k = (s - cum[i - 1]) / (cum[i] - cum[i - 1]);
    return new THREE.Vector2().lerpVectors(pts[i - 1], pts[i], Math.min(1, Math.max(0, k)));
  };
  let s0 = 0;
  while (s0 < L && at(s0).length() > R * 0.9) s0 += 0.02;
  const s1 = L - 0.05;
  let s = s0 + 0.6, dir = 1, pause = 0, phase = 0, yaw = 0;
  const speed = 0.075 * H / 0.2;

  root.userData.update = (t, dt, night) => {
    if (pause > 0) {
      pause -= dt;
      if (pause <= 0) dir *= -1;
    } else {
      s += dir * speed * dt;
      if (s > s1 || s < s0) { s = Math.min(s1, Math.max(s0, s)); pause = 2.5 + Math.random() * 3; }
      phase += dt * 7.5;
    }
    const p = at(s);
    const ahead = at(Math.min(s1, Math.max(s0, s + dir * 0.08)));
    const want = Math.atan2(ahead.x - p.x, ahead.y - p.y);
    let dy = want - yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    if (Math.abs(ahead.x - p.x) + Math.abs(ahead.y - p.y) > 1e-4) yaw += dy * Math.min(1, dt * 4);
    root.position.set(p.x, height(p.x, p.y) - 0.004, p.y);
    root.rotation.y = yaw;
    const walking = pause > 0 ? 0 : 1;
    const sw = Math.sin(phase) * walking;
    legs[0].rotation.x = sw * 0.5; legs[1].rotation.x = -sw * 0.5;
    arms[0].rotation.x = -sw * 0.4;
    // ランタンを持つ右手は夜はあまり振らない
    arms[1].rotation.x = sw * 0.4 * (1 - night * 0.8) - night * 0.25;
    body.position.y = Math.abs(Math.cos(phase)) * 0.006 * walking;
    lantern.visible = night > 0.05;
    if (mixer && hand) {
      walkAct.paused = walking === 0;
      mixer.update(dt);
      // 手の骨に付けたランタンは、拡大率を打ち消して鉛直にぶら下げる
      root.updateMatrixWorld(true);
      hand.getWorldQuaternion(tmpQ); hand.getWorldScale(tmpS);
      yawQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      lantern.quaternion.copy(tmpQ.invert().multiply(yawQ));
      lantern.scale.setScalar(0.6 / tmpS.x);
      hand.getWorldPosition(tmpP); tmpP.y -= 0.08 * H;
      lantern.position.copy(hand.worldToLocal(tmpP));
      light.position.copy(lantern.position);
    } else if (mixer) mixer.update(dt);
    else lantern.rotation.x = -arms[1].rotation.x; // ぶら下がって鉛直を保つ
    uGlow.value = night;
    light.intensity = night * 0.5 * (0.92 + 0.08 * Math.sin(t * 9) * Math.sin(t * 5.3));
  };
  return root;
}

export function createLife({ uDay, uNight, lowQuality, autumnTree }) {
  const rnd = mulberry32(31);
  const group = new THREE.Group();
  const ff = fireflies(uNight, rnd);
  const bf = butterflies(uDay, rnd);
  const lv = fallingLeaves(rnd, autumnTree);
  const bd = birds();
  const wk = walker(lowQuality);
  group.add(ff, bf, lv, bd, wk);
  let last = performance.now() / 1000;
  return {
    group,
    walker: wk,
    update(t) {
      const dt = Math.min(0.1, t - last);
      last = t;
      bd.userData.update(t, uDay.value);
      wk.userData.update(t, dt, uNight.value);
      ff.visible = uNight.value > 0.01;
      bf.visible = lv.visible = uDay.value > 0.05;
      bd.visible = uDay.value > 0.05;
    },
  };
}
