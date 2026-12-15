// アプリを開いている間は画面を自動ロック（スリープ）させない（Screen Wake Lock API）。
// ・非対応ブラウザでは何もしない
// ・別アプリに切り替える／画面を消すとブラウザが自動で解除するので、前面に戻ったら取り直す
// ・ブラウザによってはタップなどの操作後でないと取れないため、操作のたびにも取り直しを試す
let lock = null;
let pending = false;

async function acquire() {
  if (!('wakeLock' in navigator)) return;
  if (document.visibilityState !== 'visible' || pending || (lock && !lock.released)) return;
  pending = true;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch {
    // 省電力モード・権限ポリシーなどで拒否されることがある。次の操作や前面復帰で再試行
  } finally {
    pending = false;
  }
}

if ('wakeLock' in navigator) {
  acquire();
  document.addEventListener('visibilitychange', acquire);
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, acquire, { passive: true, capture: true });
  }
}
