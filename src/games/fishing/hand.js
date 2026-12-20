// 前面カメラの映像から手（21点のランドマーク）を認識する。MediaPipe Hand Landmarker を使う。
// wasm（約14MB）と学習済みモデル（約8MB）は大きいのでビルドに同梱せず CDN から読み込み、
// Service Worker の実行時キャッシュ（vite.config.js の runtimeCaching）で2回目以降はオフラインでも動く。
// カメラ映像は端末内で処理するだけで、どこにも送信しない。
const VER = '1.5.0'; // package.json の @mediapipe/tasks-vision と揃える
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export async function createHandTracker(video, onStatus) {
  onStatus('カメラを起動中…');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();

  try {
    onStatus('手の認識モデルを読み込み中…（初回だけ約20MB）');
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(WASM);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 2, // 左手で竿・右手でリール
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    let lm;
    try { lm = await HandLandmarker.createFromOptions(fileset, opts('GPU')); }
    catch { lm = await HandLandmarker.createFromOptions(fileset, opts('CPU')); }

    let lastVideoTime = -1, lastTs = 0;
    return {
      // 新しいフレームが無ければ null。あれば { hands: [21点, ...] }（0〜2本）
      detect(now) {
        if (video.readyState < 2 || video.currentTime === lastVideoTime) return null;
        lastVideoTime = video.currentTime;
        const ts = Math.max(now, lastTs + 1); // タイムスタンプは単調増加が必要
        lastTs = ts;
        const r = lm.detectForVideo(video, ts);
        return { hands: r.landmarks || [] };
      },
      stop() {
        stream.getTracks().forEach((t) => t.stop());
        lm.close();
      },
    };
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
}

// 手のひらの中心（画像の正規化座標）と手の大きさ（カメラに近いほど大きい）
export function palm(lms, vw, vh) {
  const ids = [0, 5, 9, 13, 17];
  let x = 0, y = 0;
  for (const i of ids) { x += lms[i].x; y += lms[i].y; }
  const m = Math.max(vw, vh);
  const size = Math.hypot((lms[0].x - lms[9].x) * vw, (lms[0].y - lms[9].y) * vh) / m;
  return { x: x / ids.length, y: y / ids.length, size };
}

export const HAND_LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
