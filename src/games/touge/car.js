// 車: 手続きで作るクーペと、アーケード寄りの運転モデル。
import * as THREE from 'three/webgpu';
import { float, color, uniform, mix, positionLocal, smoothstep, abs } from 'three/tsl';
import { ROAD_W as W, roadHeight, lateral } from './course.js';
import { RAIL_OFF } from './world3d.js';

const G = 9.8, WB = 2.55; // 重力、ホイールベース

// ---------------- 見た目 ----------------
function sideShape() {
  // 横から見た輪郭（x = 前後, y = 高さ）。前が +x
  const s = new THREE.Shape();
  s.moveTo(-2.15, 0.32);
  s.lineTo(-2.2, 0.62);
  s.quadraticCurveTo(-2.18, 0.86, -1.95, 0.9);
  s.lineTo(1.35, 0.86);
  s.quadraticCurveTo(2.05, 0.8, 2.18, 0.62);
  s.quadraticCurveTo(2.22, 0.42, 2.12, 0.3);
  s.lineTo(-2.15, 0.32);
  return s;
}
function cabinShape() {
  const s = new THREE.Shape();
  s.moveTo(-1.85, 0.86);
  s.quadraticCurveTo(-1.55, 1.27, -0.95, 1.31);
  s.lineTo(0.15, 1.31);
  s.quadraticCurveTo(0.55, 1.28, 1.15, 0.86);
  s.lineTo(-1.85, 0.86);
  return s;
}

export function createCarModel({ paint = 0xc41e1e, ghost = false } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // サスペンションで揺れる部分
  root.add(body);
  const paintMat = ghost
    ? new THREE.MeshStandardNodeMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.35, depthWrite: false, roughness: 0.3 })
    : new THREE.MeshPhysicalNodeMaterial({ color: paint, metalness: 0.45, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 });
  const glass = ghost ? paintMat : new THREE.MeshPhysicalNodeMaterial({ color: 0x0b0e12, metalness: 0.2, roughness: 0.05, clearcoat: 1 });
  const dark = ghost ? paintMat : new THREE.MeshStandardNodeMaterial({ color: 0x15171a, roughness: 0.7 });
  const W2 = 1.76;
  const bodyG = new THREE.ExtrudeGeometry(sideShape(), { depth: W2 - 0.24, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 4, curveSegments: 10 });
  bodyG.translate(0, 0, -(W2 - 0.24) / 2);
  const bodyM = new THREE.Mesh(bodyG, paintMat);
  const cabG = new THREE.ExtrudeGeometry(cabinShape(), { depth: W2 - 0.56, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 3, curveSegments: 8 });
  cabG.translate(0, -0.02, -(W2 - 0.56) / 2);
  // 屋根は塗装、窓はガラス: 高さで塗り分ける代わりに、窓を少し内側にずらした2枚で表現
  const cab = new THREE.Mesh(cabG, glass);
  const roofG = new THREE.ExtrudeGeometry((() => {
    const s = new THREE.Shape();
    s.moveTo(-1.0, 1.26); s.lineTo(0.1, 1.26); s.quadraticCurveTo(0.2, 1.33, 0.1, 1.34); s.lineTo(-1.0, 1.34); s.quadraticCurveTo(-1.1, 1.33, -1.0, 1.26);
    return s;
  })(), { depth: W2 - 0.6, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.03, bevelSegments: 2 });
  roofG.translate(0, 0.0, -(W2 - 0.6) / 2);
  const roof = new THREE.Mesh(roofG, paintMat);
  body.add(bodyM, cab, roof);
  // 下まわりの黒い部分（バンパー下・サイドシル）
  const sill = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, W2 + 0.02), dark);
  sill.position.set(0, 0.3, 0);
  body.add(sill);
  // ライト
  const headMat = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: ghost ? 0.3 : 2.2, roughness: 0.1 });
  const uBrake = uniform(0);
  const tailMat = new THREE.MeshStandardNodeMaterial({ color: 0x400000, roughness: 0.2 });
  tailMat.emissiveNode = color(0xff1a10).mul(uBrake.mul(5).add(0.6));
  const tailLamps = [];
  for (const z of [-0.62, 0.62]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.38), headMat);
    h.position.set(2.2, 0.66, z);
    h.rotation.y = z > 0 ? -0.35 : 0.35;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.42), tailMat);
    t.position.set(-2.27, 0.72, z);
    body.add(h, t);
    tailLamps.push(t);
  }
  // ナンバー
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.34), new THREE.MeshStandardNodeMaterial({ color: 0xe8e8e0, roughness: 0.6 }));
  plate.position.set(-2.3, 0.5, 0);
  body.add(plate);
  if (ghost) body.traverse((o) => { if (o.isMesh) o.material = paintMat; });

  // 車輪
  const tireG = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 24);
  tireG.rotateX(Math.PI / 2);
  const rimG = new THREE.CylinderGeometry(0.22, 0.22, 0.25, 10);
  rimG.rotateX(Math.PI / 2);
  const tireM = ghost ? paintMat : new THREE.MeshStandardNodeMaterial({ color: 0x18181a, roughness: 0.92 });
  const rimM = ghost ? paintMat : new THREE.MeshStandardNodeMaterial({ metalness: 0.9, roughness: 0.3 });
  if (!ghost) {
    // スポーク風の模様（回転が見えるように）
    const a = positionLocal.xy;
    const ang = a.y.atan(a.x).mul(5).sin();
    rimM.colorNode = mix(color(0x222326), color(0xc9ccd0), smoothstep(-0.2, 0.3, ang).mul(smoothstep(0.215, 0.12, a.length())));
  }
  const wheels = [];
  for (const [x, z] of [[1.3, 0.75], [1.3, -0.75], [-1.25, 0.75], [-1.25, -0.75]]) {
    const pivot = new THREE.Group(); // 操舵
    pivot.position.set(x, 0.33, z);
    const spin = new THREE.Group();
    spin.add(new THREE.Mesh(tireG, tireM));
    const rim = new THREE.Mesh(rimG, rimM);
    rim.position.z = z > 0 ? 0.01 : -0.01;
    spin.add(rim);
    pivot.add(spin);
    root.add(pivot);
    wheels.push({ pivot, spin, front: x > 0 });
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = !ghost; o.receiveShadow = !ghost; } });
  // Meshy の車に差し替える（読み込めなければ手続きの車のまま）
  function useMeshy(scene, { front = 1 } = {}) {
    const keep = new Set();
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const s = 4.1 / Math.max(size.x, size.z);
    const holder = new THREE.Group();
    holder.add(scene);
    // 長い方の軸を +x（前）へ
    if (size.z > size.x) holder.rotation.y = front > 0 ? Math.PI / 2 : -Math.PI / 2;
    holder.scale.setScalar(s);
    holder.position.y = -box.min.y * s;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const m0 = o.material;
      const m = new THREE.MeshPhysicalNodeMaterial({
        map: m0.map, normalMap: m0.normalMap, roughnessMap: m0.roughnessMap, metalnessMap: m0.metalnessMap,
        roughness: 1, metalness: 1, clearcoat: 0.8, clearcoatRoughness: 0.08, side: THREE.FrontSide,
      });
      o.material = m;
      o.castShadow = true; o.receiveShadow = true;
      keep.add(o);
    });
    // 手続きの車体と車輪は隠す（ブレーキランプだけ残す）
    for (const c of [...body.children]) if (!tailLamps.includes(c)) c.visible = false;
    for (const w of wheels) w.pivot.visible = false;
    body.add(holder);
    // ブレーキを踏んだ時だけ、Meshy の車のテールランプの上に光を重ねる
    for (const t of tailLamps) {
      t.position.set(-2.03, 0.78, Math.sign(t.position.z) * 0.5);
      t.scale.set(0.6, 0.8, 0.75);
      const lm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
      lm.colorNode = color(0xff2a18).mul(3);
      lm.opacityNode = uBrake.mul(0.85);
      t.material = lm;
      t.castShadow = false;
    }
    return holder;
  }
  // 車の向き: モデルは +x が前。物理の前方向 (sin h, cos h) に合わせて回す
  return { root, body, wheels, uBrake, useMeshy, tailLamps };
}

// ---------------- 運転モデル ----------------
export function createCar(C, rail) {
  const st = {
    x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0,
    steer: 0, n: 0, side: 0, speed: 0, vf: 0, vl: 0,
    slip: 0, offroad: 0, hit: 0, latAcc: 0, lonAcc: 0, wheelRot: 0, yaw: 0,
  };
  function reset(n = 6) {
    st.n = n;
    st.x = C.x[n]; st.z = C.z[n];
    st.h = Math.atan2(C.tx[n], C.tz[n]);
    st.vx = st.vz = 0; st.steer = 0; st.side = 0; st.y = C.y[n];
    st.hit = 0; st.slip = 0; st.yaw = 0;
  }
  reset();

  // 近くの中心線の点を、前回の位置から探す
  function track() {
    let best = st.n, bd = Infinity;
    for (let k = Math.max(0, st.n - 25); k <= Math.min(C.N - 1, st.n + 25); k++) {
      const dx = C.x[k] - st.x, dz = C.z[k] - st.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = k; }
    }
    st.n = best;
    const { side, along } = lateral(C, best, st.x, st.z);
    st.side = side;
    return along;
  }

  // input: { steer: -1..1（右が正）, brake: 0..1, throttle: 0..1 }
  function step(dt, input) {
    // ハンドル: 速いほど切れ角を小さく、ゆっくり戻す
    const want = Math.max(-1, Math.min(1, input.steer));
    const rate = want === 0 ? 4.5 : 3.2;
    st.steer += Math.max(-rate * dt, Math.min(rate * dt, want - st.steer));
    const fx = Math.sin(st.h), fz = Math.cos(st.h);
    const rx = -fz, rz = fx; // 右（進行方向に対して）
    let vf = st.vx * fx + st.vz * fz;
    let vl = st.vx * rx + st.vz * rz;
    const sp = Math.hypot(st.vx, st.vz);
    const off = Math.abs(st.side) > W + 0.35 ? 1 : 0;
    const mu = off ? 0.62 : 1.08;
    // 縦方向
    const throttle = input.brake > 0 ? 0 : input.throttle;
    let a = throttle * 11 * Math.max(0, 1 - vf / 58) - 0.0032 * vf * Math.abs(vf) - 0.18 * Math.sign(vf);
    if (input.brake > 0) a -= Math.sign(vf) * Math.min(Math.abs(vf) / dt, 15 * input.brake);
    if (off) a -= Math.sign(vf) * 3.2;
    // 坂（道の勾配を進行方向で）
    const n0 = Math.max(0, st.n - 2), n1 = Math.min(C.N - 1, st.n + 2);
    const grade = (C.y[n1] - C.y[n0]) / ((n1 - n0) || 1) * (fx * C.tx[st.n] + fz * C.tz[st.n]);
    a -= G * grade;
    vf += a * dt;
    if (input.brake > 0 && Math.abs(vf) < 0.3) vf = 0;
    if (vf < -3) vf = -3;
    // 曲がる: 切れ角 → ヨーレート。グリップ限界を少し超えると横に流れる
    const maxSteer = 0.6 / (1 + Math.abs(vf) / 11);
    const delta = -st.steer * maxSteer; // 右（steer>0）へ切ると h は減る
    let yaw = vf * Math.tan(delta) / WB;
    const cap = (mu * G * 1.25) / Math.max(4, Math.abs(vf));
    yaw = Math.max(-cap, Math.min(cap, yaw));
    st.yaw += (yaw - st.yaw) * Math.min(1, dt * 12);
    // 横滑り中は少しカウンター方向へ戻す力（自然に収束させる）
    st.h += st.yaw * dt;
    // 向きが変わった分、速度は慣性で残る → 横速度になる
    const nfx = Math.sin(st.h), nfz = Math.cos(st.h), nrx = -nfz, nrz = nfx;
    const vx = fx * vf + rx * vl, vz = fz * vf + rz * vl;
    vf = vx * nfx + vz * nfz;
    vl = vx * nrx + vz * nrz;
    // タイヤの横グリップ
    const grip = mu * G * dt * 1.15;
    const before = Math.abs(vl);
    vl -= Math.sign(vl) * Math.min(before, grip);
    st.slip = Math.max(0, before - grip) / dt; // 限界を超えた分（スキール音・タイヤ跡）
    // 滑ると少し減速
    if (st.slip > 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), st.slip * 0.02 * dt);
    st.vx = nfx * vf + nrx * vl;
    st.vz = nfz * vf + nrz * vl;
    st.latAcc = st.yaw * vf;
    st.lonAcc = a;
    st.x += st.vx * dt; st.z += st.vz * dt;
    const along = track();
    // 壁（ガードレール / 法面）
    const sg = st.side > 0 ? 1 : -1;
    const hasRail = sg > 0 ? rail.L[st.n] : rail.R[st.n];
    const lim = hasRail ? RAIL_OFF - 1.0 : W + 1.6;
    st.hit = Math.max(0, st.hit - dt * 2);
    if (Math.abs(st.side) > lim) {
      const lx = C.tz[st.n], lz = -C.tx[st.n];
      const push = (Math.abs(st.side) - lim) * sg;
      st.x -= lx * push; st.z -= lz * push;
      st.side = sg * lim;
      const vout = (st.vx * lx + st.vz * lz) * sg; // 壁に向かう速さ
      if (vout > 0) {
        st.vx -= lx * sg * vout * 1.25; st.vz -= lz * sg * vout * 1.25;
        const loss = Math.min(0.5, 0.04 + vout * 0.05);
        st.vx *= 1 - loss; st.vz *= 1 - loss;
        st.hit = Math.min(1, st.hit + vout * 0.12);
        // 車の向きを壁に沿わせる
        const ta = Math.atan2(C.tx[st.n], C.tz[st.n]);
        let d = ta - st.h;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        if (Math.abs(d) < Math.PI / 2) st.h += d * Math.min(1, vout * 0.08);
        st.yaw *= 0.5;
      }
    }
    // コースの端（スタートより後ろ、ゴールより先）
    if ((st.n === 0 && along < 0) || (st.n === C.N - 1 && along > 0)) {
      const tx = C.tx[st.n], tz = C.tz[st.n];
      st.x -= tx * along; st.z -= tz * along;
      const vt = st.vx * tx + st.vz * tz;
      st.vx -= tx * vt; st.vz -= tz * vt;
    }
    st.offroad = Math.abs(st.side) > W + 0.35 ? 1 : 0;
    st.y = roadHeight(C, st.n, Math.max(-W - 0.6, Math.min(W + 0.6, st.side))) - Math.max(0, Math.abs(st.side) - W - 0.6) * 0.1;
    st.vf = vf; st.vl = vl;
    st.speed = Math.hypot(st.vx, st.vz);
    st.wheelRot += vf * dt / 0.33;
  }

  return { st, step, reset };
}

// 見た目を状態に合わせる
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function poseCar(model, C, st, dt) {
  const r = model.root;
  r.position.set(st.x, st.y, st.z);
  // 道の勾配とバンク
  const n0 = Math.max(0, st.n - 2), n1 = Math.min(C.N - 1, st.n + 2);
  const fx = Math.sin(st.h), fz = Math.cos(st.h);
  const along = fx * C.tx[st.n] + fz * C.tz[st.n];
  const grade = (C.y[n1] - C.y[n0]) / ((n1 - n0) || 1) * along;
  const bank = C.bank[st.n] * along; // 左（side>0）が高い分だけ右へ傾ける
  // モデルの +x を前 (sin h, cos h) に向ける: y 回転 = h - 90°
  _e.set(0, st.h - Math.PI / 2, 0, 'YXZ');
  r.quaternion.setFromEuler(_e);
  r.rotateZ(Math.atan(grade));
  r.rotateX(bank);
  // 車体のロールとピッチ（なめらかに）
  const b = model.body;
  const roll = Math.max(-0.07, Math.min(0.07, st.latAcc * 0.0065));
  const pitch = Math.max(-0.05, Math.min(0.05, st.lonAcc * 0.004));
  const k = Math.min(1, dt * 8);
  b.rotation.x += (roll - b.rotation.x) * k;
  b.rotation.z += (pitch - b.rotation.z) * k;
  for (const w of model.wheels) {
    w.spin.rotation.z = -st.wheelRot;
    if (w.front) w.pivot.rotation.y = -st.steer * 0.45;
  }
}
