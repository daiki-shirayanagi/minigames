// 車両: 諸元（VEHICLES）と、ローポリモデル（createGarage）
import * as THREE from 'three';
import { V3, flat, box, ext, clipZ, beam, lamp, cyl, wheel, bake } from './kit.js';

// フォークリフトのツメ: pivot はマストの根元、gap は左右のツメの中心まで、z0 は根元からツメの付け根まで
export const FORK = { pivot: [0, 0.3, 1.0], z0: 0.12, gap: 0.245, len: 1.07, t: 0.04, min: 0.04, max: 3.2, shift: 0.12, tiltF: 0.1, tiltB: 0.17, mu: 0.35 }; // mu: ツメと荷物の摩擦
// クレーン: z は旋回の中心、y はブームの付け根、min〜max はブームの長さ
export const CRANE = { z: 0.78, y: 3.06, min: 3.3, max: 9.3, luff: 1.36, ropeMin: 0.7, ropeMax: 14, boom: 300, leg: { down: 1.04, k: 5.5e5, d: 5e4 } }; // boom 自重kg / leg アウトリガーの伸び・ばね・減衰
export const KINGPIN = -0.6; // トラクターの後輪の真上
// 荷台（セミトレーラー）の諸元。原点はキングピンの真下、len は荷台の長さ
export const trailerPhys = (len) => {
  const z1 = 0.94, z0 = 1.0 - len;
  return { mass: 250 * len, shapes: [{ h: [1.2, 0.1, len / 2], p: [0, 1.2, 1.0 - len / 2] }, { h: [1.2, 0.5, 0.05], p: [0, 1.8, 0.98] }], com: [0, 0.8, 0.6 - len / 2], radius: 0.5, rest: 0.36, stiff: 34, rollH: 1.0, grip: 2.4, steerIdx: [], driveIdx: [], deck: { y: 1.3, x: 1.2, z0, z1 } };
};

// 諸元（m, m/s, kg）。max 最高速 / rev 後退の最高速 / acc 加速 / brake 減速 / steer 切れ角 / fall 速いほど切れ角を減らす度合い
// lock ハンドルをいっぱいまで切ったときの角度（度） / hold 手を離しても真っすぐに戻らない
// phys.shapes 当たり判定の箱 { h: 半分の大きさ, p: 中心 } / deck 荷台 { y, x, z0, z1 }
export const VEHICLES = {
  car: {
    name: '乗用車', icon: '🚗', gears: ['P', 'R', 'N', 'D'], lock: 900,
    spec: { max: 17, acc: 6.5, brake: 9, steer: 0.74, fall: 14, eye: [-0.37, 1.22, -0.5], dist: 9 },
    phys: { mass: 1100, shapes: [{ h: [0.85, 0.33, 2.2], p: [0, 0.85, 0] }], com: [0, 0.45, 0], radius: 0.33, rest: 0.3, stiff: 24, rollH: 0.6, steerIdx: [0, 1], driveIdx: [0, 1] },
  },
  bike: {
    name: 'バイク', icon: '🏍️', gears: ['N', 'D'], lock: 70, bike: true,
    spec: { max: 21, acc: 8.5, brake: 9, steer: 0.9, fall: 10, eye: [0, 1.56, -0.3], dist: 6.5 },
    phys: { mass: 230, shapes: [{ h: [0.3, 0.4, 1.0], p: [0, 1.0, 0] }], com: [0, 0.35, 0], radius: 0.33, rest: 0.25, stiff: 34, steerIdx: [0, 1], driveIdx: [2, 3],
      wheels: [[-0.28, 0.72], [0.28, 0.72], [-0.28, -0.72], [0.28, -0.72]], visual: [0, 2] },
  },
  truck: {
    name: 'トラック', icon: '🚚', gears: ['P', 'R', 'N', 'D'], lock: 900,
    spec: { max: 13, acc: 3.6, brake: 7, steer: 0.75, fall: 12, eye: [-0.6, 2.5, 2.35], dist: 14 },
    phys: { mass: 3500, shapes: [{ h: [1.15, 0.85, 4.0], p: [0, 1.8, -0.4] }], com: [0, 0.8, 0], radius: 0.5, rest: 0.36, stiff: 26, rollH: 1.0, steerIdx: [0, 1], driveIdx: [2, 3] },
  },
  suv: {
    name: '四駆', icon: '🚙', gears: ['P', 'R', 'N', 'D'], lock: 900,
    spec: { max: 27, acc: 6.2, brake: 9, steer: 0.72, fall: 15, eye: [-0.37, 1.6, -0.5], dist: 9, rough: 0.35 },
    phys: { mass: 1300, shapes: [{ h: [0.85, 0.45, 2.0], p: [0, 1.2, 0] }], com: [0, 0.45, 0], radius: 0.39, rest: 0.34, stiff: 21, rollH: 0.72, grip: 2.6, steerIdx: [0, 1], driveIdx: [0, 1, 2, 3] },
  },
  dirt: {
    name: 'オフロード', icon: '🏍️', gears: ['N', 'D'], lock: 70, bike: true,
    spec: { max: 29, acc: 8.5, brake: 9, steer: 0.85, fall: 12, eye: [0, 1.56, -0.3], dist: 6.5, rough: 0.3 },
    phys: { mass: 200, shapes: [{ h: [0.3, 0.4, 1.0], p: [0, 1.0, 0] }], com: [0, 0.3, 0], radius: 0.33, rest: 0.3, stiff: 32, grip: 2.6, steerIdx: [0, 1], driveIdx: [2, 3],
      wheels: [[-0.28, 0.72], [0.28, 0.72], [-0.28, -0.72], [0.28, -0.72]], visual: [0, 2] },
  },
  roadster: {
    name: 'オープンカー', short: 'オープン', icon: '🏎️', gears: ['P', 'R', 'N', 'D'], lock: 900,
    spec: { max: 34, acc: 8, brake: 11, steer: 0.72, fall: 17, eye: [-0.37, 1.1, -0.5], dist: 8.5 },
    phys: { mass: 1000, shapes: [{ h: [0.84, 0.28, 1.95], p: [0, 0.7, 0] }], com: [0, 0.35, 0], radius: 0.31, rest: 0.26, stiff: 30, rollH: 0.48, grip: 3, steerIdx: [0, 1], driveIdx: [2, 3] },
  },
  forklift: {
    name: 'フォークリフト', short: 'フォーク', icon: '🚜', gears: ['F', 'N', 'R'], lock: 720, fork: true,
    spec: { max: 3.6, rev: 3.6, acc: 1.8, brake: 5, steer: -1.15, fall: 7, eye: [0, 1.72, -0.3], dist: 6, hold: true },
    phys: { mass: 3300, shapes: [{ h: [0.52, 0.32, 1.1], p: [0, 0.68, -0.12] }, { h: [0.42, 0.6, 0.06], p: [0, 1.4, -0.7] }, { h: [0.42, 0.9, 0.06], p: [0, 1.2, 1.0] }], com: [0, 0.35, -0.36], radius: 0.3, rest: 0.12, stiff: 160, grip: 2, steerIdx: [2, 3], driveIdx: [0, 1] },
  },
  tractor: {
    name: 'トレーラー', icon: '🚛', gears: ['P', 'R', 'N', 'D'], lock: 900,
    spec: { max: 11, acc: 3.4, brake: 6, steer: 0.8, fall: 12, eye: [-0.6, 2.5, 2.35], dist: 19 },
    phys: { mass: 5200, shapes: [{ h: [1.15, 1.05, 0.9], p: [0, 1.85, 2.72] }, { h: [0.45, 0.14, 2.4], p: [0, 0.76, 0.9] }], com: [0, 0.7, 0.9], radius: 0.5, rest: 0.36, stiff: 30, rollH: 0.9, grip: 2.4, steerIdx: [0, 1], driveIdx: [2, 3] },
    tow: true,
  },
  crane: {
    name: 'クレーン車', icon: '🏗️', gears: ['P', 'R', 'N', 'D'], lock: 900, crane: true,
    spec: { max: 12, acc: 3.4, brake: 6.5, steer: 0.75, fall: 12, eye: [-0.6, 2.5, 2.35], dist: 14 },
    phys: { mass: 5000, shapes: [{ h: [1.15, 1.05, 0.9], p: [0, 1.85, 2.72] }, { h: [1.15, 0.2, 2.35], p: [0, 0.95, -2.05] }, { h: [0.6, 0.9, 0.3], p: [0, 1.7, 0.78] }], com: [0, 0.75, 0], radius: 0.5, rest: 0.36, stiff: 30, rollH: 0.9, grip: 2.4, steerIdx: [0, 1], driveIdx: [2, 3],
      deck: { y: 1.15, x: 1.15, z0: -4.4, z1: 0.22 } },
  },
};

export function createGarage() {
  // メーター（速度・ギア・ウィンカー・パーキングブレーキ）: 全車で共有するテクスチャ
  const meterCanvas = document.createElement('canvas'); meterCanvas.width = 256; meterCanvas.height = 112;
  const meterTex = new THREE.CanvasTexture(meterCanvas); meterTex.colorSpace = THREE.SRGBColorSpace;
  const meterMat = new THREE.MeshBasicMaterial({ map: meterTex });
  function drawMeter(st) {
    const g = meterCanvas.getContext('2d');
    g.fillStyle = '#0d0f14'; g.fillRect(0, 0, 256, 112);
    // 速度計
    const cx = 74, cy = 70, R = 48, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
    g.strokeStyle = '#3a4150'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
    g.strokeStyle = '#cfd6e4'; g.lineWidth = 2;
    for (let k = 0; k <= 12; k++) { const a = a0 + (a1 - a0) * k / 12, r1 = k % 2 ? R - 6 : R - 10; g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); }
    const sa = a0 + (a1 - a0) * Math.min(1, st.kmh / 120);
    g.strokeStyle = '#ff6a3d'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(sa) * (R - 4), cy + Math.sin(sa) * (R - 4)); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(String(st.kmh), cx, cy + 30);
    g.font = '9px sans-serif'; g.fillStyle = '#8b93a5'; g.fillText('km/h', cx, cy + 41);
    // ギア
    const gears = st.gears;
    g.font = 'bold 18px sans-serif';
    gears.forEach((n, i) => { g.fillStyle = n === st.gear ? '#ffd23f' : '#4a5160'; g.fillText(n, 160 + i * 22, 70); });
    // ウィンカー
    g.fillStyle = '#2bff6a';
    const arrow = (x, dir) => { g.beginPath(); g.moveTo(x, 22); g.lineTo(x - 14 * dir, 12); g.lineTo(x - 14 * dir, 32); g.closePath(); g.fill(); };
    if (st.blink && (st.winker === 'L' || st.winker === 'H')) arrow(150, -1);
    if (st.blink && (st.winker === 'R' || st.winker === 'H')) arrow(226, 1);
    // パーキングブレーキ
    if (st.pbrake) { g.strokeStyle = '#ff3b3b'; g.lineWidth = 2.5; g.beginPath(); g.arc(193, 96, 11, 0, 7); g.stroke(); g.fillStyle = '#ff3b3b'; g.font = 'bold 13px sans-serif'; g.fillText('P', 193, 101); }
    meterTex.needsUpdate = true;
  }
  const meter = (w, h, pos, eye, parent) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), meterMat); m.position.set(...pos); m.lookAt(new V3(...eye)); parent.add(m); return m; };
  const signTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 48; const g = c.getContext('2d');
    g.fillStyle = '#1f9d5b'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText('教習車', 64, 35);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();

  const WHITE = 0xf2f3f5, GREEN = 0x1f9d5b, INTERIOR = 0x2b2d33;
  function mkLamps() { return { wl: [], wr: [], brake: [], rev: [] }; }

  // 鏡: 後ろ向きのカメラを鏡の位置に置き、写した絵を左右反転して貼る（描くのは運転席視点のときだけ）
  const MIRROR_OFF = flat(0x9fb7cc);
  const mirrorAt = (list, w, h, x, y, z, parent, { yaw = 0, pitch = 0, fov }) => {
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const mesh = new THREE.Mesh(geo, MIRROR_OFF); mesh.position.set(x, y, z); mesh.rotation.y = Math.PI; parent.add(mesh);
    const cam = new THREE.PerspectiveCamera(fov, w / h, 0.03, 300);
    cam.position.set(x, y, z - 0.01); cam.rotation.set(pitch, yaw, 0, 'YXZ'); parent.add(cam);
    list.push({ mesh, cam, w, h });
  };

  // 乗用車の車内（右ハンドル）。dy / dz で車体に合わせてずらす
  function cabin(parent, mirrors, { dy = 0, dz = 0, roof = true, rear = true, trim = WHITE } = {}) {
    const cockpit = new THREE.Group(); cockpit.position.set(0, dy, dz); parent.add(cockpit);
    const EYE = [-0.37, 1.22, -0.5];
    cockpit.add(ext([[1.0, 0.95], [0.52, 0.98], [0.4, 0.88], [0.46, 0.62], [1.0, 0.62]], 1.56, INTERIOR, 0.02));
    box(0.46, 0.03, 0.2, 0x1d1f24, -0.37, 1.005, 0.51, cockpit);           // メーターフード
    box(0.44, 0.12, 0.04, 0x1d1f24, -0.37, 0.94, 0.5, cockpit);
    meter(0.33, 0.14, [-0.37, 0.92, 0.36], EYE, cockpit);
    box(0.28, 0.16, 0.02, 0x10151d, 0.05, 0.9, 0.46, cockpit);            // ナビ画面
    box(0.26, 0.34, 0.62, INTERIOR, 0, 0.6, 0.12, cockpit);               // センターコンソール
    box(0.05, 0.12, 0.05, 0xb8bcc4, 0, 0.82, -0.05, cockpit);             // シフトレバー
    for (const s of [1, -1]) {
      box(0.05, 0.42, 1.7, 0x4a4d55, s * 0.74, 0.72, -0.3, cockpit);      // ドア内張り
      box(0.08, 0.05, 0.5, 0x5a5e66, s * 0.71, 0.86, -0.2, cockpit);
      // シート
      box(0.5, 0.14, 0.52, 0x3a3e48, s * 0.37, 0.52, -0.5, cockpit);
      const back = box(0.5, 0.68, 0.12, 0x3a3e48, s * 0.37, 0.9, -0.8, cockpit); back.rotation.x = -0.18;
      box(0.26, 0.2, 0.1, 0x3a3e48, s * 0.37, 1.32, -0.86, cockpit);
      // サンバイザー
      if (!roof) continue;
      const v = box(0.42, 0.02, 0.2, 0xcfc8bb, s * 0.38, 1.39, 0.2, cockpit); v.rotation.x = 0.2;
    }
    if (rear) box(1.4, 0.36, 0.5, 0x3a3e48, 0, 0.55, -1.3, cockpit);      // 後席
    if (roof) box(1.4, 0.03, 1.4, new THREE.MeshBasicMaterial({ color: 0x8f8b84 }), 0, 1.44, -0.45, cockpit);               // 天井
    if (roof) box(1.36, 0.08, 0.1, trim, 0, 1.42, 0.13, cockpit);
    const room = new THREE.Group(); cockpit.add(room);                    // ルームミラー
    if (roof) beam([0, 1.42, 0.2], [0, 1.34, 0.26], 0.03, 0x222222, room);
    box(0.3, 0.09, 0.03, 0x222222, 0, 1.34, 0.26, room);
    mirrorAt(mirrors, 0.28, 0.07, 0, 1.34, 0.244, room, { pitch: -0.05, fov: 15 });
    // ハンドル
    const tilt = new THREE.Group(); tilt.position.set(-0.37, 0.76, 0.12); tilt.rotation.x = 0.55;
    const sw = new THREE.Group(); tilt.add(sw);
    sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 6, 20), flat(0x16171b)));
    box(0.1, 0.08, 0.05, 0x2a2c31, 0, -0.02, 0, sw);
    box(0.17, 0.035, 0.02, 0x2a2c31, 0.1, 0, 0, sw); box(0.17, 0.035, 0.02, 0x2a2c31, -0.1, 0, 0, sw); box(0.035, 0.17, 0.02, 0x2a2c31, 0, -0.1, 0, sw);
    beam([-0.37, 0.74, 0.18], [-0.37, 0.7, 0.45], 0.06, 0x1d1f24, cockpit);
    cockpit.add(tilt);
    return { sw, room };
  }

  function buildCar() {
    const mirrors = [];
    const root = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(body, cockpit);
    const arch = (c) => { const p = []; for (let i = 0; i <= 6; i++) { const a = Math.PI - (i * Math.PI) / 6; p.push([c + 0.42 * Math.cos(a), 0.34 + 0.42 * Math.sin(a)]); } return p; };
    const lower = [[-2.2, 0.3], ...arch(-1.35), ...arch(1.35), [2.15, 0.3], [2.27, 0.42], [2.27, 0.62], [2.12, 0.79], [1.0, 0.95], [-1.62, 0.97], [-2.15, 0.94], [-2.27, 0.74], [-2.27, 0.42]];
    // ボンネット・トランクは全幅、客室の部分はドアだけ（中が見える）
    body.add(ext(clipZ(lower, 1.0, 3), 1.72, WHITE), ext(clipZ(lower, -3, -1.62), 1.72, WHITE));
    for (const s of [1, -1]) { const d = ext(clipZ(lower, -1.62, 1.0), 0.14, WHITE, 0.02); d.position.x = s * 0.79; body.add(d); }
    box(1.5, 0.1, 2.62, 0x1c1d22, 0, 0.36, -0.31, body);
    // 教習車の緑ライン・ドアの継ぎ目
    for (const s of [1, -1]) {
      box(0.02, 0.07, 4.3, GREEN, s * 0.865, 0.83, 0, body);
      box(0.015, 0.5, 0.02, 0xa9aeb5, s * 0.866, 0.62, -0.45, body); box(0.015, 0.5, 0.02, 0xa9aeb5, s * 0.866, 0.62, 0.98, body);
      box(0.02, 0.04, 0.16, 0xa9aeb5, s * 0.87, 0.78, 0.55, body); box(0.02, 0.04, 0.16, 0xa9aeb5, s * 0.87, 0.78, -0.85, body);
    }
    // キャビン（外から見るガラスと屋根）
    const glass = ext([[1.0, 0.95], [0.12, 1.42], [-1.0, 1.45], [-1.6, 0.97]], 1.5, 0x26394f, 0.03);
    const roof = ext([[0.16, 1.41], [0.1, 1.47], [-1.02, 1.5], [-1.08, 1.44]], 1.46, WHITE, 0.02);
    const sign = new THREE.Group();
    box(0.7, 0.24, 0.3, GREEN, 0, 0, 0, sign);
    for (const r of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.22), new THREE.MeshBasicMaterial({ map: signTex })); p.position.z = r ? -0.152 : 0.152; p.rotation.y = r; sign.add(p); }
    sign.position.set(0, 1.64, -0.45);
    body.add(glass, roof, sign); hide.push(glass, roof, sign);
    // ピラー（外から見ても中から見ても同じもの）
    for (const s of [1, -1]) {
      beam([s * 0.72, 0.95, 1.0], [s * 0.67, 1.43, 0.12], 0.07, WHITE, body, 0.1);
      beam([s * 0.75, 0.97, -0.45], [s * 0.71, 1.46, -0.45], 0.08, WHITE, body, 0.12);
      beam([s * 0.74, 0.97, -1.6], [s * 0.69, 1.46, -1.0], 0.08, WHITE, body, 0.22);
      // ドアミラー
      beam([s * 0.78, 0.98, 0.82], [s * 0.93, 1.02, 0.86], 0.05, WHITE, body);
      box(0.24, 0.16, 0.09, WHITE, s * 1.01, 1.05, 0.86, body);
      mirrorAt(mirrors, 0.215, 0.135, s * 1.01, 1.05, 0.812, body, { yaw: -s * 0.24, pitch: -0.04, fov: 26 });
    }
    // 前
    box(1.0, 0.16, 0.05, 0x24262c, 0, 0.57, 2.27, body);
    for (let i = 0; i < 3; i++) box(0.96, 0.015, 0.06, 0x9aa0a8, 0, 0.52 + i * 0.05, 2.275, body);
    box(1.74, 0.14, 0.12, 0xd9dbdf, 0, 0.36, 2.22, body);
    box(0.42, 0.13, 0.02, 0xffffff, 0, 0.42, 2.29, body);
    for (const s of [1, -1]) { box(0.38, 0.12, 0.04, 0xe9f0f8, s * 0.58, 0.67, 2.25, body); L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.14, 0.1, 0.05, s * 0.8, 0.66, 2.22, body), lamp(0x8a5a1a, 0.02, 0.04, 0.1, s * 0.868, 0.72, 1.65, body)); }
    // 後ろ
    box(1.74, 0.14, 0.12, 0xd9dbdf, 0, 0.38, -2.22, body);
    box(0.42, 0.13, 0.02, 0xffffff, 0, 0.55, -2.29, body);
    for (const s of [1, -1]) {
      L.brake.push(lamp(0x6a1616, 0.32, 0.14, 0.04, s * 0.58, 0.78, -2.27, body));
      L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.12, 0.14, 0.04, s * 0.82, 0.78, -2.25, body));
      L.rev.push(lamp(0x9a9a9a, 0.1, 0.08, 0.04, s * 0.32, 0.78, -2.27, body));
    }
    for (const [x, z] of [[-0.78, 1.35], [0.78, 1.35], [-0.78, -1.35], [0.78, -1.35]]) wheels.push(wheel(0.33, 0.22, body, x, 0.33, z, { front: z > 0 }));
    const { sw, room } = cabin(cockpit, mirrors);
    return { root, body, cockpit, hide, wheels, sw, L, mirrors, room };
  }

  // トラックのキャブ（外側と車内）。トラック・クレーン付き・トラクターで共通
  function truckCab(CAB, LINE, { body, cockpit, hide, mirrors, L }) {
    // キャブ（下半分＝床まで）
    body.add(ext([[1.85, 0.8], [3.55, 0.8], [3.64, 1.12], [3.6, 1.78], [1.85, 1.78]], 2.32, CAB));
    box(0.02, 0.1, 1.7, LINE, 1.17, 1.5, 2.7, body); box(0.02, 0.1, 1.7, LINE, -1.17, 1.5, 2.7, body);
    const glass = ext([[1.85, 1.78], [3.6, 1.78], [3.46, 2.76], [1.95, 2.84]], 2.24, 0x26394f, 0.02);
    const roof = box(2.3, 0.14, 1.72, CAB, 0, 2.88, 2.68, body);
    body.add(glass); hide.push(glass, roof);
    for (const s of [1, -1]) {
      beam([s * 1.11, 1.78, 3.58], [s * 1.08, 2.8, 3.44], 0.1, CAB, body, 0.14);   // Aピラー
      beam([s * 1.12, 1.78, 2.45], [s * 1.12, 2.84, 2.45], 0.08, CAB, body, 0.1); // ドア後端
      beam([s * 1.12, 1.78, 1.9], [s * 1.12, 2.86, 1.9], 0.1, CAB, body, 0.14);
      // 大きなミラー
      beam([s * 1.12, 2.35, 3.42], [s * 1.42, 2.4, 3.62], 0.04, 0x30333a, body);
      box(0.28, 0.48, 0.1, 0x24262c, s * 1.47, 2.22, 3.62, body);
      mirrorAt(mirrors, 0.25, 0.45, s * 1.47, 2.22, 3.565, body, { yaw: -s * 0.14, pitch: -0.1, fov: 42 });
      box(0.5, 0.06, 0.25, 0x5a5e66, s * 0.8, 0.7, 2.0, body);             // ステップ
    }
    // 前面
    box(1.5, 0.42, 0.04, 0x24262c, 0, 1.22, 3.63, body);
    for (let i = 0; i < 4; i++) box(1.46, 0.03, 0.05, 0x9aa0a8, 0, 1.06 + i * 0.1, 3.64, body);
    box(2.34, 0.22, 0.18, 0x5a5e66, 0, 0.74, 3.58, body);
    for (const s of [1, -1]) { box(0.34, 0.16, 0.04, 0xe9f0f8, s * 0.88, 0.98, 3.62, body); L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.14, 0.14, 0.05, s * 1.06, 0.98, 3.6, body), lamp(0x8a5a1a, 0.02, 0.08, 0.14, s * 1.17, 1.1, 3.2, body)); }
    for (const s of [1, -1]) box(0.46, 0.05, 1.1, 0x24262c, s * 1.0, 1.1, 2.75, body);
    // ---- 車内 ----
    const EYE = [-0.6, 2.5, 2.35];
    cockpit.add(ext([[3.52, 1.78], [3.52, 2.02], [3.22, 2.05], [3.1, 1.92], [3.12, 1.78]], 2.16, INTERIOR, 0.02));
    box(0.55, 0.06, 0.26, 0x1d1f24, -0.6, 2.2, 3.22, cockpit);
    meter(0.42, 0.18, [-0.6, 2.1, 3.12], EYE, cockpit);
    for (const s of [1, -1]) {
      box(0.05, 0.5, 1.6, 0x4a4d55, s * 1.08, 2.05, 2.7, cockpit);
      box(0.55, 0.14, 0.5, 0x3a3e48, s * 0.6, 2.0, 2.3, cockpit);
      box(0.55, 0.72, 0.12, 0x3a3e48, s * 0.6, 2.4, 2.0, cockpit);
    }
    box(2.2, 1.0, 0.05, 0x3a3e48, 0, 2.3, 1.93, cockpit);
    box(2.2, 0.03, 1.6, new THREE.MeshBasicMaterial({ color: 0x8f8b84 }), 0, 2.84, 2.7, cockpit);
    box(2.2, 0.1, 0.12, CAB, 0, 2.78, 3.44, cockpit);
    const tilt = new THREE.Group(); tilt.position.set(-0.6, 2.02, 2.92); tilt.rotation.x = 1.1;
    const sw = new THREE.Group(); tilt.add(sw);
    sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.026, 6, 22), flat(0x16171b)));
    box(0.12, 0.1, 0.06, 0x2a2c31, 0, 0, 0, sw);
    for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) { const sp = box(0.22, 0.035, 0.02, 0x2a2c31, Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0, sw); sp.rotation.z = a; }
    beam([-0.6, 2.1, 3.02], [-0.6, 1.85, 3.3], 0.07, 0x1d1f24, cockpit);
    cockpit.add(tilt);
    return sw;
  }

  function buildTruck() {
    const mirrors = [];
    const root = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(body, cockpit);
    box(0.95, 0.24, 8.0, 0x24262c, 0, 0.78, -0.45, body);                 // シャシーフレーム
    const sw = truckCab(0xf2f3f5, GREEN, { body, cockpit, hide, mirrors, L });
    // 荷台（平ボディ＋鳥居）
    box(2.3, 0.14, 5.7, 0x8a8f99, 0, 1.08, -1.55, body);
    for (const s of [1, -1]) box(0.05, 0.42, 5.7, 0xc9ced6, s * 1.13, 1.36, -1.55, body);
    box(2.3, 0.42, 0.05, 0xc9ced6, 0, 1.36, -4.4, body);
    box(2.3, 0.08, 0.1, 0x8a8f99, 0, 2.55, 1.25, body);
    for (const s of [1, -1]) box(0.1, 1.4, 0.1, 0x8a8f99, s * 1.1, 1.85, 1.25, body);
    for (let i = 0; i < 4; i++) box(0.04, 1.3, 0.04, 0x8a8f99, -0.75 + i * 0.5, 1.85, 1.25, body);
    box(2.1, 0.12, 0.1, 0x5a5e66, 0, 0.55, -4.35, body);                  // 突入防止
    for (const s of [1, -1]) {
      L.brake.push(lamp(0x6a1616, 0.22, 0.14, 0.05, s * 0.75, 0.88, -4.43, body));
      L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.14, 0.14, 0.05, s * 1.0, 0.88, -4.43, body));
      L.rev.push(lamp(0x9a9a9a, 0.1, 0.1, 0.05, s * 0.48, 0.88, -4.43, body));
      box(0.5, 0.06, 1.3, 0x24262c, s * 0.95, 1.08, -2.4, body);           // 後輪フェンダー
    }
    for (const [x, z, front] of [[-1.0, 2.75, true], [1.0, 2.75, true], [-0.92, -2.4, false], [0.92, -2.4, false]]) wheels.push(wheel(0.5, 0.28, body, x, 0.5, z, { front, dual: !front }));
    return { root, body, cockpit, hide, wheels, sw, L, mirrors };
  }

  function buildBike({ dirt = false } = {}) {
    const mirrors = [];
    const root = new THREE.Group(), lean = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(lean); lean.add(body, cockpit);
    const FR = 0x2a2c31, CH = 0xb8bcc4, TANK = dirt ? 0x2f7de0 : 0xf2f3f5;
    wheels.push(wheel(0.33, 0.12, body, 0, 0.33, 0.72, { front: true, spokes: true }));
    wheels.push(wheel(0.33, 0.15, body, 0, 0.33, -0.72, { spokes: true }));
    // フレーム・エンジン
    beam([0, 1.02, 0.46], [0, 0.98, -0.3], 0.07, FR, body);
    beam([0, 0.98, -0.3], [0, 0.55, -0.15], 0.07, FR, body);
    beam([0, 1.02, 0.46], [0, 0.55, 0.3], 0.07, FR, body);
    for (const s of [1, -1]) beam([s * 0.08, 0.55, -0.15], [s * 0.08, 0.33, -0.72], 0.05, FR, body);
    box(0.36, 0.34, 0.46, 0x6b7078, 0, 0.6, 0.05, body);
    for (let i = 0; i < 4; i++) box(0.4, 0.02, 0.4, 0x8a8f99, 0, 0.72 + i * 0.05, 0.12, body);
    box(0.3, 0.18, 0.3, 0x50555c, 0, 0.42, -0.05, body);
    // エンジンガード（教習車）
    if (!dirt) for (const s of [1, -1]) {
      beam([s * 0.2, 0.92, 0.38], [s * 0.36, 0.7, 0.36], 0.035, CH, body);
      beam([s * 0.36, 0.7, 0.36], [s * 0.34, 0.42, 0.25], 0.035, CH, body);
      beam([s * 0.34, 0.42, 0.25], [s * 0.18, 0.32, 0.05], 0.035, CH, body);
      beam([s * 0.18, 0.85, -0.5], [s * 0.34, 0.7, -0.62], 0.035, CH, body);
      beam([s * 0.34, 0.7, -0.62], [s * 0.3, 0.5, -0.58], 0.035, CH, body);
    }
    // タンク・シート・カウル
    body.add(ext([[0.45, 0.96], [0.36, 1.16], [0.0, 1.2], [-0.2, 1.12], [-0.3, 0.98]], 0.44, TANK, 0.05));
    if (!dirt) for (const s of [1, -1]) box(0.01, 0.06, 0.5, GREEN, s * 0.225, 1.06, 0.1, body);
    if (dirt) { // 高いフェンダーとシュラウド
      for (const s of [1, -1]) beam([s * 0.2, 1.08, 0.42], [s * 0.24, 0.8, 0.22], 0.05, TANK, body, 0.22);
      body.add(ext([[-0.9, 1.0], [-0.9, 1.06], [-1.45, 1.2], [-1.45, 1.16]], 0.2, TANK, 0.02));
    }
    body.add(ext([[-0.26, 1.0], [-0.32, 1.07], [-0.95, 1.1], [-1.02, 1.02]], 0.3, 0x1d1e22, 0.03));
    body.add(ext([[-0.3, 0.88], [-0.3, 1.0], [-1.1, 1.06], [-1.15, 0.94]], 0.26, TANK, 0.02));
    box(0.22, 0.08, 0.4, FR, 0, 0.85, -1.1, body);
    L.brake.push(lamp(0x6a1616, 0.16, 0.07, 0.04, 0, 0.98, -1.17, body));
    for (const s of [1, -1]) L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.08, 0.05, 0.05, s * 0.2, 0.92, -1.12, body));
    // マフラー
    beam([0.12, 0.45, 0.2], [0.2, 0.42, -0.3], 0.07, CH, body);
    const muf = cyl(0.075, 0.6, CH, 'z', 0.2, 0.52, -0.65, body, 8); muf.rotation.x = Math.PI / 2 - 0.15;
    // ハンドル周り（ハンドルと一緒に回る）
    const steer = new THREE.Group(); steer.position.set(0, 1.02, 0.46); steer.rotation.x = -0.45; body.add(steer);
    const hb = new THREE.Group(); hb.rotation.x = 0.45; steer.add(hb);
    for (const s of [1, -1]) beam([s * 0.1, -0.69, 0.3], [s * 0.1, 0.05, -0.02], 0.045, CH, hb);
    box(0.2, 0.04, 0.32, TANK, 0, -0.27 + 0.0, 0.3, hb).position.set(0, dirt ? -0.14 : -0.3, dirt ? 0.36 : 0.29);
    beam([-0.36, 0.17, -0.07], [0.36, 0.17, -0.07], 0.035, 0x1b1c20, hb);
    for (const s of [1, -1]) {
      cyl(0.03, 0.12, 0x1b1c20, 'x', s * 0.33, 0.17, -0.07, hb, 6);
      beam([s * 0.2, 0.17, -0.07], [s * 0.3, 0.38, -0.1], 0.02, 0x1b1c20, hb);
      box(0.13, 0.08, 0.02, 0x1b1c20, s * 0.3, 0.41, -0.1, hb); 
      mirrorAt(mirrors, 0.12, 0.07, s * 0.3, 0.41, -0.112, hb, { yaw: -s * 0.12, fov: 24 });
      L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.08, 0.05, 0.06, s * 0.2, -0.05, 0.12, hb));
    }
    cyl(0.11, 0.1, 0x24262c, 'z', 0, -0.05, 0.16, hb, 12);
    lamp(0xe9f0f8, 0.15, 0.12, 0.01, 0, -0.05, 0.215, hb);
    box(0.3, 0.12, 0.08, 0x1d1f24, 0, 0.12, 0.02, hb);
    meter(0.26, 0.11, [0, 0.13, -0.02], [0, 0.55, -0.85], hb);
    // ライダー
    const rider = new THREE.Group(); body.add(rider); hide.push(rider);
    const SUIT = dirt ? 0xe8622c : 0x2f5fa8;
    const torso = box(0.42, 0.6, 0.28, SUIT, 0, 1.45, -0.42, rider); torso.rotation.x = 0.35;
    const helmet = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), flat(0xf2f3f5)); helmet.position.set(0, 1.86, -0.25); rider.add(helmet);
    box(0.22, 0.08, 0.05, 0x26394f, 0, 1.86, -0.09, rider);
    for (const s of [1, -1]) {
      beam([s * 0.22, 1.66, -0.32], [s * 0.3, 1.32, 0.0], 0.09, SUIT, rider);
      beam([s * 0.3, 1.32, 0.0], [s * 0.33, 1.2, 0.3], 0.08, SUIT, rider);
      beam([s * 0.14, 1.12, -0.5], [s * 0.2, 1.02, 0.02], 0.13, 0x2a2c35, rider);
      beam([s * 0.2, 1.02, 0.02], [s * 0.2, 0.52, -0.12], 0.11, 0x2a2c35, rider);
      box(0.1, 0.09, 0.24, 0x1b1c20, s * 0.2, 0.47, -0.08, rider);
    }
    return { root, lean, body, cockpit, hide, wheels, sw: null, bar: steer, L, mirrors };
  }

  // 四駆（山道）: 角ばった背の高い車体
  function buildSuv() {
    const mirrors = [], PAINT = 0x5b7a4a, BLK = 0x24262c;
    const root = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(body, cockpit);
    const arch = (c) => { const p = []; for (let i = 0; i <= 6; i++) { const a = Math.PI - (i * Math.PI) / 6; p.push([c + 0.47 * Math.cos(a), 0.55 + 0.4 * Math.sin(a)]); } return p; };
    const lower = [[-1.95, 0.55], ...arch(-1.3), ...arch(1.3), [1.98, 0.55], [2.0, 1.16], [1.9, 1.27], [1.0, 1.31], [-1.95, 1.31]];
    body.add(ext(clipZ(lower, 1.0, 3), 1.66, PAINT), ext(clipZ(lower, -3, -1.62), 1.66, PAINT));
    for (const s of [1, -1]) { const d = ext(clipZ(lower, -1.62, 1.0), 0.12, PAINT, 0.02); d.position.x = s * 0.78; body.add(d); }
    box(1.5, 0.1, 2.62, 0x1c1d22, 0, 0.7, -0.31, body);
    const glass = ext([[0.95, 1.31], [0.62, 1.8], [-1.9, 1.82], [-1.93, 1.31]], 1.56, 0x26394f, 0.02);
    const roof = box(1.6, 0.08, 2.6, PAINT, 0, 1.86, -0.65, body);
    body.add(glass); hide.push(glass, roof);
    for (const s of [1, -1]) {
      beam([s * 0.76, 1.31, 0.97], [s * 0.74, 1.82, 0.6], 0.07, PAINT, body, 0.1);
      beam([s * 0.77, 1.31, -0.5], [s * 0.76, 1.84, -0.5], 0.08, PAINT, body, 0.12);
      beam([s * 0.77, 1.31, -1.85], [s * 0.76, 1.84, -1.85], 0.1, PAINT, body, 0.18);
      box(0.06, 0.05, 2.2, BLK, s * 0.66, 1.94, -0.65, body);                 // ルーフレール
      box(0.12, 0.08, 1.7, BLK, s * 0.86, 0.6, 0, body);                      // サイドステップ
      for (const z of [1.3, -1.3]) box(0.1, 0.07, 1.0, BLK, s * 0.87, 0.98, z, body); // オーバーフェンダー
      beam([s * 0.78, 1.36, 0.82], [s * 0.93, 1.4, 0.86], 0.05, BLK, body);
      box(0.24, 0.2, 0.09, BLK, s * 1.01, 1.43, 0.86, body);
      mirrorAt(mirrors, 0.21, 0.17, s * 1.01, 1.43, 0.812, body, { yaw: -s * 0.22, pitch: -0.05, fov: 32 });
      cyl(0.13, 0.04, 0xe9f0f8, 'z', s * 0.6, 1.02, 2.01, body, 12);
      L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.12, 0.1, 0.05, s * 0.76, 1.02, 1.99, body), lamp(0x8a5a1a, 0.12, 0.12, 0.04, s * 0.72, 0.72, -2.02, body));
      L.brake.push(lamp(0x6a1616, 0.2, 0.12, 0.04, s * 0.54, 0.72, -2.02, body)); L.rev.push(lamp(0x9a9a9a, 0.1, 0.1, 0.04, s * 0.37, 0.72, -2.02, body));
    }
    for (let i = 0; i < 5; i++) box(0.05, 0.24, 0.05, BLK, -0.3 + i * 0.15, 1.02, 2.0, body);
    box(1.74, 0.2, 0.2, BLK, 0, 0.64, 2.05, body); box(1.74, 0.2, 0.18, BLK, 0, 0.62, -2.02, body);
    box(0.42, 0.13, 0.02, 0xffffff, 0, 0.66, 2.16, body);
    cyl(0.36, 0.2, 0x1b1c20, 'z', 0.1, 1.1, -2.08, body, 14); cyl(0.2, 0.22, PAINT, 'z', 0.1, 1.1, -2.09, body, 10); // 背面スペアタイヤ
    for (const [x, z] of [[-0.74, 1.3], [0.74, 1.3], [-0.74, -1.3], [0.74, -1.3]]) wheels.push(wheel(0.39, 0.25, body, x, 0.39, z, { front: z > 0 }));
    const { sw, room } = cabin(cockpit, mirrors, { dy: 0.36, trim: PAINT });
    return { root, body, cockpit, hide, wheels, sw, L, mirrors, room };
  }

  // オープンカー（山道）
  function buildRoadster() {
    const mirrors = [], PAINT = 0xc8262f, BLK = 0x24262c;
    const root = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(body, cockpit);
    const arch = (c) => { const p = []; for (let i = 0; i <= 6; i++) { const a = Math.PI - (i * Math.PI) / 6; p.push([c + 0.39 * Math.cos(a), 0.3 + 0.37 * Math.sin(a)]); } return p; };
    const lower = [[-1.95, 0.28], ...arch(-1.2), ...arch(1.25), [1.9, 0.26], [2.05, 0.38], [2.05, 0.52], [1.85, 0.68], [0.95, 0.85], [-1.1, 0.88], [-1.75, 0.87], [-1.98, 0.78], [-1.98, 0.42]];
    body.add(ext(clipZ(lower, 0.95, 3), 1.68, PAINT), ext(clipZ(lower, -3, -1.1), 1.68, PAINT));
    for (const s of [1, -1]) {
      const d = ext(clipZ(lower, -1.1, 0.95), 0.12, PAINT, 0.02); d.position.x = s * 0.78; body.add(d);
      beam([s * 0.72, 0.85, 0.92], [s * 0.64, 1.25, 0.42], 0.05, BLK, body, 0.07);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 5, 10, Math.PI), flat(0xc9ced6)); hoop.position.set(s * 0.37, 0.95, -0.98); body.add(hoop);
      beam([s * 0.78, 0.9, 0.7], [s * 0.93, 0.95, 0.74], 0.04, PAINT, body);
      box(0.22, 0.13, 0.09, PAINT, s * 1.0, 0.98, 0.74, body);
      mirrorAt(mirrors, 0.195, 0.11, s * 1.0, 0.98, 0.692, body, { yaw: -s * 0.24, pitch: -0.03, fov: 26 });
      box(0.3, 0.09, 0.1, 0xe9f0f8, s * 0.6, 0.6, 1.92, body);
      L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.18, 0.05, 0.05, s * 0.6, 0.46, 2.06, body), lamp(0x8a5a1a, 0.1, 0.1, 0.04, s * 0.76, 0.68, -1.99, body));
      L.brake.push(lamp(0x6a1616, 0.24, 0.1, 0.04, s * 0.56, 0.68, -2.0, body)); L.rev.push(lamp(0x9a9a9a, 0.08, 0.06, 0.04, s * 0.38, 0.68, -2.0, body));
    }
    beam([-0.64, 1.25, 0.42], [0.64, 1.25, 0.42], 0.05, BLK, body);           // 窓枠の上
    box(1.5, 0.08, 2.1, 0x1c1d22, 0, 0.3, -0.1, body);
    box(0.9, 0.13, 0.05, BLK, 0, 0.38, 2.06, body); box(0.42, 0.12, 0.02, 0xffffff, 0, 0.5, -2.0, body);
    for (const [x, z] of [[-0.75, 1.25], [0.75, 1.25], [-0.75, -1.2], [0.75, -1.2]]) wheels.push(wheel(0.31, 0.22, body, x, 0.31, z, { front: z > 0 }));
    const { sw, room } = cabin(cockpit, mirrors, { dy: -0.12, roof: false, rear: false });
    return { root, body, cockpit, hide, wheels, sw, L, mirrors, room };
  }

  // カウンターフォークリフト。mast はティルト、inner は中段のレール、fork はツメと荷台枠
  function buildForklift() {
    const PAINT = 0xf08a24, BLK = 0x24262c, STEEL = 0x565c66;
    const root = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(body, cockpit);
    box(1.02, 0.42, 1.5, PAINT, 0, 0.52, -0.02, body);
    body.add(ext([[-0.5, 0.25], [-0.5, 1.0], [-0.9, 1.0], [-1.18, 0.85], [-1.22, 0.4], [-1.1, 0.25]], 1.06, 0x3a3e48, 0.04)); // カウンターウェイト
    box(0.62, 0.3, 0.62, PAINT, 0, 0.86, -0.45, body);                        // エンジンフード
    box(1.0, 0.28, 0.12, PAINT, 0, 0.84, 0.66, body);                         // ダッシュ
    for (const s of [1, -1]) {
      beam([s * 0.46, 0.95, 0.68], [s * 0.42, 2.12, 0.42], 0.06, BLK, body); beam([s * 0.46, 0.98, -0.85], [s * 0.42, 2.12, -0.62], 0.06, BLK, body);
      box(0.06, 0.06, 1.1, BLK, s * 0.42, 2.12, -0.1, body);
      cyl(0.07, 0.05, 0xe9f0f8, 'z', s * 0.42, 2.02, 0.5, body, 8);
      L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.08, 0.08, 0.05, s * 0.44, 1.38, 0.62, body), lamp(0x8a5a1a, 0.1, 0.08, 0.05, s * 0.4, 1.7, -0.78, body));
      L.brake.push(lamp(0x6a1616, 0.1, 0.08, 0.05, s * 0.4, 1.6, -0.79, body)); L.rev.push(lamp(0x9a9a9a, 0.1, 0.06, 0.05, s * 0.4, 1.52, -0.8, body));
      box(0.3, 0.05, 0.5, BLK, s * 0.4, 0.4, 0.18, body);                     // ステップ
    }
    for (let i = 0; i < 6; i++) box(0.84, 0.03, 0.04, BLK, 0, 2.13, 0.35 - i * 0.18, body); // ヘッドガード
    const mast = new THREE.Group(), inner = new THREE.Group(), fork = new THREE.Group();
    mast.position.set(...FORK.pivot); body.add(mast); mast.add(inner, fork);
    for (const s of [1, -1]) {
      box(0.07, 1.95, 0.1, BLK, s * 0.36, 0.78, 0, mast); box(0.06, 1.95, 0.08, STEEL, s * 0.28, 0.78, 0.02, inner);
      box(0.1, FORK.t, FORK.len, 0x3c4048, s * FORK.gap, FORK.t / 2, 0.035 + FORK.len / 2, fork);
      box(0.1, 0.5, 0.05, 0x3c4048, s * FORK.gap, 0.25, 0.01, fork);
      cyl(0.03, 1.5, 0xb8bcc4, 'y', s * 0.2, 0.55, -0.03, mast, 6);
    }
    box(0.8, 0.08, 0.08, BLK, 0, 1.72, 0, mast); box(0.7, 0.06, 0.06, STEEL, 0, 1.72, 0.02, inner);
    box(0.9, 0.08, 0.05, BLK, 0, 0.1, -0.02, fork); box(0.9, 0.08, 0.05, BLK, 0, 0.44, -0.02, fork);
    for (let i = 0; i < 5; i++) box(0.03, 0.6, 0.03, BLK, -0.42 + i * 0.21, 0.76, -0.02, fork);
    box(0.9, 0.04, 0.03, BLK, 0, 1.06, -0.02, fork);
    // 運転する人（外からの視点だけ）
    const man = new THREE.Group(); body.add(man); hide.push(man);
    box(0.4, 0.55, 0.24, 0x3f6fae, 0, 1.38, -0.4, man); box(0.36, 0.16, 0.5, 0x2a2c35, 0, 1.08, -0.2, man);
    const face = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), flat(0xf0c8a0)); face.position.set(0, 1.78, -0.36); man.add(face);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 4, 0, 7, 0, 1.6), flat(0xffd23f)); helm.position.set(0, 1.82, -0.36); man.add(helm);
    for (const s of [1, -1]) beam([s * 0.22, 1.55, -0.36], [s * 0.16, 1.22, 0.2], 0.08, 0x3f6fae, man);
    // シート・ハンドル・荷役レバー
    box(0.46, 0.1, 0.46, 0x1d1f24, 0, 1.03, -0.42, body); box(0.46, 0.45, 0.1, 0x1d1f24, 0, 1.3, -0.68, body);
    meter(0.24, 0.105, [-0.26, 1.04, 0.56], [0, 1.72, -0.3], cockpit);
    const tilt = new THREE.Group(); tilt.position.set(0.1, 1.12, 0.36); tilt.rotation.x = 1.0; body.add(tilt);
    const sw = new THREE.Group(); tilt.add(sw);
    sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 6, 18), flat(0x16171b)));
    box(0.28, 0.03, 0.02, 0x2a2c31, 0, 0, 0, sw); box(0.03, 0.14, 0.02, 0x2a2c31, 0, -0.07, 0, sw);
    cyl(0.022, 0.07, 0x16171b, 'z', 0.1, 0.1, -0.04, sw, 6);                  // ノブ（左手で回す）
    beam([0.1, 1.1, 0.38], [0.1, 0.9, 0.6], 0.05, BLK, body);
    const levers = [0, 1, 2].map((i) => { const g = new THREE.Group(); g.position.set(-0.2 - i * 0.09, 0.98, 0.5); box(0.02, 0.22, 0.02, 0xb8bcc4, 0, 0.11, 0, g); box(0.04, 0.05, 0.04, 0x16171b, 0, 0.23, 0, g); body.add(g); return g; });
    for (const [x, z] of [[-0.46, 0.65], [0.46, 0.65], [-0.44, -0.75], [0.44, -0.75]]) wheels.push(wheel(0.3, 0.2, body, x, 0.3, z, { front: z < 0 }));
    return { root, body, cockpit, hide, wheels, sw, L, mirrors: [], mast, inner, fork, levers };
  }

  // クレーン付きトラック（積載形トラッククレーン）
  function buildCrane() {
    const mirrors = [], PAINT = 0x2f6fb5, BLK = 0x24262c, YEL = 0xf2b632;
    const root = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(body, cockpit);
    box(0.95, 0.24, 8.0, BLK, 0, 0.78, -0.45, body);
    const sw = truckCab(PAINT, 0xf2f3f5, { body, cockpit, hide, mirrors, L });
    box(2.3, 0.14, 4.7, 0x8a6a48, 0, 1.08, -2.05, body);                      // 荷台（あおりは開けてある）
    for (const s of [1, -1]) box(0.05, 0.4, 4.6, 0xc9ced6, s * 1.18, 0.82, -2.05, body);
    box(2.3, 0.7, 0.08, 0xc9ced6, 0, 1.5, 0.28, body); box(2.3, 0.4, 0.05, 0xc9ced6, 0, 0.82, -4.44, body);
    rearLamps(body, L, -4.5, 0.62);
    // クレーン: 台座 → 旋回する柱 → ブーム4段
    box(1.3, 0.3, 0.7, YEL, 0, 1.05, CRANE.z, body);
    const slew = new THREE.Group(), boom = new THREE.Group(), secs = [];
    slew.position.set(0, 0, CRANE.z); body.add(slew);
    box(0.44, CRANE.y - 1.1, 0.4, YEL, 0, (CRANE.y + 1.2) / 2, 0, slew); box(0.3, 0.3, 0.5, BLK, 0, 1.6, -0.35, slew);
    boom.position.set(0, CRANE.y, 0); slew.add(boom);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(), w = 0.3 - i * 0.05; boom.add(g); secs.push(g);
      box(w, w * 1.1, CRANE.min, i % 2 ? 0xfaf3df : YEL, 0, 0, CRANE.min / 2 - (i ? 0 : 0.1), g);
      if (i === 3) { box(0.22, 0.24, 0.18, BLK, 0, -0.04, CRANE.min - 0.05, g); }
    }
    // 起伏シリンダー: 根元は支柱、先はブームの下。drawCrane で向きと長さを合わせる
    const ram = new THREE.Group(), rod = new THREE.Group(); ram.position.set(0, 2.0, 0.25); slew.add(ram); ram.add(rod);
    cyl(0.085, 0.98, 0x3c4048, 'z', 0, 0, 0.49, ram, 10); cyl(0.05, 1.05, 0xd5d9df, 'z', 0, 0, -0.525, rod, 10); // rod の原点がブーム側の先端
    box(0.22, 0.2, 0.2, YEL, 0, 2.0, 0.22, slew); box(0.16, 0.16, 0.16, YEL, 0, -0.18, 0.95, boom);
    const rigs = [];
    for (const s of [1, -1]) { // アウトリガー
      const g = new THREE.Group(); body.add(g); box(1.0, 0.16, 0.18, YEL, s * 0.62, 0.95, CRANE.z, g);
      const j = new THREE.Group(); j.position.set(s * 1.08, 0.95, CRANE.z); g.add(j);
      box(0.14, 0.5, 0.14, YEL, 0, 0, 0, j);
      const f = new THREE.Group(); j.add(f); box(0.09, 0.6, 0.09, 0xb8bcc4, 0, 0, 0, f); box(0.34, 0.05, 0.34, BLK, 0, -0.3, 0, f);
      rigs.push({ g, f, s });
    }
    for (const [x, z, front] of [[-1.0, 2.75, true], [1.0, 2.75, true], [-0.92, -2.4, false], [0.92, -2.4, false]]) wheels.push(wheel(0.5, 0.28, body, x, 0.5, z, { front, dual: !front }));
    return { root, body, cockpit, hide, wheels, sw, L, mirrors, slew, boom, secs, rigs, ram, rod };
  }
  function rearLamps(body, L, z, y) {
    for (const s of [1, -1]) {
      L.brake.push(lamp(0x6a1616, 0.22, 0.14, 0.05, s * 0.75, y, z, body));
      L[s > 0 ? 'wl' : 'wr'].push(lamp(0x8a5a1a, 0.14, 0.14, 0.05, s * 1.0, y, z, body));
      L.rev.push(lamp(0x9a9a9a, 0.1, 0.1, 0.05, s * 0.48, y, z, body));
    }
  }

  // トレーラー（トラクター + 平床のセミトレーラー）
  function buildTractor() {
    const mirrors = [];
    const root = new THREE.Group(), body = new THREE.Group(), cockpit = new THREE.Group(), hide = [], wheels = [], L = mkLamps();
    root.add(body, cockpit);
    box(0.95, 0.24, 4.9, 0x24262c, 0, 0.78, 0.95, body);
    const sw = truckCab(0xb8342c, 0xf2f3f5, { body, cockpit, hide, mirrors, L });
    cyl(0.5, 0.1, 0x50555c, 'y', 0, 1.0, KINGPIN, body, 14);                  // カプラー（第五輪）
    for (const s of [1, -1]) { cyl(0.28, 1.0, 0xb8bcc4, 'z', s * 0.85, 0.72, 0.9, body, 10); box(0.5, 0.05, 1.2, 0x24262c, s * 0.95, 1.06, KINGPIN, body); }
    rearLamps(body, L, -1.52, 0.78);
    for (const [x, z, front] of [[-1.0, 2.75, true], [1.0, 2.75, true], [-0.92, KINGPIN, false], [0.92, KINGPIN, false]]) wheels.push(wheel(0.5, 0.28, body, x, 0.5, z, { front, dual: !front }));
    return { root, body, cockpit, hide, wheels, sw, L, mirrors };
  }
  // 原点はキングピンの真下
  function buildTrailer({ len, color }) {
    const r = 1 - len, mid = 1 - len / 2; // r: 荷台の後ろの端
    const root = new THREE.Group(), body = new THREE.Group(), wheels = [], L = mkLamps(), legs = new THREE.Group(); root.add(body); body.add(legs);
    box(2.4, 0.12, len, 0x8a6a48, 0, 1.24, mid, body);
    for (const s of [1, -1]) { box(0.14, 0.3, len - 0.8, 0x3a3e48, s * 0.45, 1.05, mid - 0.3, body); box(0.06, 0.16, len, color, s * 1.22, 1.22, mid, body); box(0.15, 0.5, 0.15, 0x3a3e48, s * 0.75, 0.95, -2.2, body); box(0.1, 0.75, 0.1, 0xc9ced6, s * 0.75, 0.42, -2.2, legs); box(0.3, 0.05, 0.3, 0x24262c, s * 0.75, 0.03, -2.2, legs); }
    box(2.4, 1.0, 0.08, color, 0, 1.75, 0.98, body);                       // 鳥居
    box(2.3, 0.12, 0.1, 0x5a5e66, 0, 0.6, r + 0.05, body); rearLamps(body, L, r - 0.02, 0.85);
    for (const z of [r + 2.4, r + 1.2]) for (const s of [1, -1]) wheels.push(wheel(0.5, 0.28, body, s * 0.92, 0.5, z, { dual: true }));
    bake(root); return { root, body, wheels, L, legs };
  }

  const builders = { car: buildCar, bike: buildBike, truck: buildTruck, suv: buildSuv, dirt: () => buildBike({ dirt: true }), roadster: buildRoadster, forklift: buildForklift, crane: buildCrane, tractor: buildTractor };
  return {
    MIRROR_OFF, drawMeter, buildTrailer,
    build(id) {
      const m = builders[id]();
      const keep = new Set([...m.hide, ...m.mirrors.map((k) => k.mesh)]);
      m.root.traverse((o) => o.userData.keep && keep.add(o));
      bake(m.root, keep);
      return m;
    },
  };
}
