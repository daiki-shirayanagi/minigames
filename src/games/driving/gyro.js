// 端末の傾き（ジャイロ）を視点の向きに変える。「正面」にした姿勢からのずれを yaw（左が +）/ pitch（上が +）で返す
import * as THREE from 'three';

const RAD = Math.PI / 180;
const YAW_GAIN = 1.5; // 画面が見える範囲の動きでミラーや真横まで見えるよう、左右は実際より大きく動かす
const BACK = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // 端末の背面の向きをカメラの向きにする
const Z = new THREE.Vector3(0, 0, 1);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const gyroSupported = () => 'DeviceOrientationEvent' in window && matchMedia('(any-pointer: coarse)').matches;

export function createGyro() {
  const e = new THREE.Euler(), q = new THREE.Quaternion(), roll = new THREE.Quaternion(), up = new THREE.Vector3();
  const base = new THREE.Quaternion(); // 正面にした姿勢の逆
  let basePitch = 0, centered = false, yaw = 0, pitch = 0, heard = null, on = false, timer;

  const listen = (ev) => {
    if (ev.beta == null || ev.gamma == null) return; // センサーのない端末は null を1回送ってくる
    const turn = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD; // 画面の縦横
    q.setFromEuler(e.set(ev.beta * RAD, (ev.alpha || 0) * RAD, -ev.gamma * RAD, 'YXZ')).multiply(BACK).multiply(roll.setFromAxisAngle(Z, -turn));
    // 上下: 端末から見た重力の向きで決めるので、ずれがたまらない
    up.set(0, 1, 0).applyQuaternion(roll.copy(q).invert());
    const tilt = -Math.atan2(up.z, up.y);
    if (!centered) { centered = true; base.copy(q).invert(); basePitch = tilt; yaw = pitch = 0; api.yaw = api.pitch = 0; }
    // 左右: 正面からの回転のうち、鉛直な軸まわりの分だけを取り出す（端末を寝かせて持っていても乱れない）
    roll.copy(q).multiply(base);
    yaw += wrap(2 * Math.atan2(roll.y, roll.w) - yaw); // 真後ろを越えても飛ばないよう、つなげて数える
    pitch = wrap(tilt - basePitch);
    heard?.(true); heard = null;
  };
  const api = {
    yaw: 0, pitch: 0,
    // iPhone は許可が要る。必ずタップ（click）の中から呼ぶ。'ok' / 'denied' / 'none'（センサーなし）/ 'off'（待つ間に切られた）
    async start() {
      const ask = window.DeviceOrientationEvent?.requestPermission;
      if (ask) { try { if ((await ask.call(window.DeviceOrientationEvent)) !== 'granted') return 'denied'; } catch { return 'denied'; } }
      api.stop(); on = true; addEventListener('deviceorientation', listen);
      const got = await new Promise((r) => { heard = r; timer = setTimeout(() => r(false), 1500); });
      clearTimeout(timer);
      if (got === null) return 'off';
      if (!got) { api.stop(); return 'none'; }
      return 'ok';
    },
    stop() { on = centered = false; yaw = pitch = api.yaw = api.pitch = 0; removeEventListener('deviceorientation', listen); clearTimeout(timer); heard?.(null); heard = null; },
    center() { centered = false; yaw = pitch = api.yaw = api.pitch = 0; }, // 次に届いた姿勢を正面にする
    update(dt) { // 手の細かいふるえをならす
      if (!on) return;
      const k = 1 - Math.exp(-dt * 18);
      api.yaw += (yaw * YAW_GAIN - api.yaw) * k; api.pitch += (pitch - api.pitch) * k;
    },
  };
  return api;
}
