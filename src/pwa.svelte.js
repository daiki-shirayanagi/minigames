import { registerSW } from 'virtual:pwa-register';

// Service Worker の登録と更新チェック（アプリ起動時に一度だけ実行）
// needRefresh: 新しい版がダウンロード済みで、切り替え待ち（承諾されるまで今の版のまま遊べる）
// atGameTitle: ゲームのタイトル画面（極寒キャンプの「つづきから」など）を表示中。ここでも確認を出してよい
export const pwa = $state({ offlineReady: false, needRefresh: false, atGameTitle: false });

const HOUR = 60 * 60 * 1000;
// ゲーム中に更新→リロードで進行が途切れないよう、一覧画面かゲームのタイトル画面にいるときだけ確認する
export const canPrompt = (hash = location.hash) => !/^#\/./.test(hash) || pwa.atGameTitle;

const updateSW = registerSW({
  onOfflineReady: () => (pwa.offlineReady = true),
  // オフラインでは確認しない（そもそも更新の取得もできない）
  onNeedRefresh: () => { if (navigator.onLine) pwa.needRefresh = true; },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    let last = 0;
    const check = () => {
      if (!navigator.onLine) return; // 確認の表示は canPrompt() の画面でだけ（UpdatePrompt.svelte）
      if (Date.now() - last < 60 * 1000) return; // 連続チェックを抑制
      last = Date.now();
      reg.update().catch(() => {});
    };
    check(); // 起動時にも確実に確認する（ブラウザ任せだと間引かれることがある）
    setInterval(check, HOUR); // 開きっぱなしでも定期的に確認
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check()); // 前面に戻ったとき
    window.addEventListener('hashchange', check); // 画面を切り替えたとき
  },
});

// 「アップデートしますか？」で承諾: 待機中の新しい版に切り替えてリロード。
// localStorage（セーブデータ）は Service Worker の切り替えでは消えない。
export function acceptUpdate() {
  pwa.needRefresh = false;
  updateSW(true);
}
// 「あとで」: 今の版のまま遊ぶ。このセッション中はもう聞かない
// （アプリを完全に閉じると、次回起動時に新しい版が使われる）
export function dismissUpdate() {
  pwa.needRefresh = false;
}

// 強制更新: Service Worker とキャッシュを捨てて、ネットワークから取り直す。
// セーブデータ（localStorage）は消さない。オフラインで消すと遊べなくなるので、オンライン時のみ。
export async function forceUpdate() {
  if (!navigator.onLine) return false;
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = (await globalThis.caches?.keys?.()) ?? [];
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {}
  // HTTP キャッシュの古い index.html を避けるためクエリを付けて読み直す
  location.replace(`${location.pathname}?v=${Date.now()}${location.hash}`);
  return true;
}
