import { registerSW } from 'virtual:pwa-register';

// Service Worker の登録と更新チェック（アプリ起動時に一度だけ実行）
// needRefresh: 新しい版がダウンロード済みで、切り替え待ち（承諾されるまで今の版のまま遊べる）
// atGameTitle: ゲームのタイトル画面（極寒キャンプの「つづきから」など）を表示中。ここでも確認を出してよい
// dl: 新しい Service Worker がファイルを保存している最中の進み具合 { done, total, update }（していなければ null）
//     update=true は新しいバージョンの裏ダウンロード、false は初回／「最新版に更新」後のオフライン用保存
export const pwa = $state({ offlineReady: false, needRefresh: false, atGameTitle: false, dl: null });

const HOUR = 60 * 60 * 1000;
// ゲーム中に更新→リロードで進行が途切れないよう、一覧画面かゲームのタイトル画面にいるときだけ確認する
export const canPrompt = (hash = location.hash) => !/^#\/./.test(hash) || pwa.atGameTitle;

const updateSW = registerSW({
  onOfflineReady: () => (pwa.offlineReady = true),
  // オフラインでは確認しない（そもそも更新の取得もできない）
  onNeedRefresh: () => { if (navigator.onLine) pwa.needRefresh = true; },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    trackDownload(reg, reg.installing);
    reg.addEventListener('updatefound', () => trackDownload(reg, reg.installing));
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

// ダウンロードの進捗: Service Worker のインストール中に、保存し終えたファイル数を数える。
// ブラウザはファイルごとの進み具合を教えてくれないので「ファイル数」で進める（容量ではない）。
// Workbox は sw.js 内のファイル一覧（precacheAndRoute([{url, revision}, ...])）を
// "workbox-precache-v2-<scope>" のキャッシュへ1件ずつ保存し、保存済み（変わっていない）ものは取り直さない。
// なので「始めた時点で足りないファイル」を分母にし、減っていく分を進捗にする。
let tracking = null;
async function trackDownload(reg, sw) {
  if (!sw || sw === tracking || sw.state !== 'installing' || !globalThis.caches) return;
  tracking = sw;
  const update = !!navigator.serviceWorker.controller; // 今の版が動いている＝アップデート
  try {
    const src = await (await fetch(sw.scriptURL, { cache: 'no-cache' })).text();
    const keys = [...src.matchAll(/\{url:"([^"]+)",revision:(?:null|"([^"]*)")\}/g)].map(([, url, rev]) => {
      const u = new URL(url, sw.scriptURL);
      if (rev) u.searchParams.set('__WB_REVISION__', rev);
      return u.href;
    });
    if (!keys.length) return;
    const cacheName = `workbox-precache-v2-${reg.scope}`;
    const countMissing = async () => {
      const have = (await caches.has(cacheName))
        ? new Set((await (await caches.open(cacheName)).keys()).map((r) => r.url))
        : new Set();
      return keys.filter((k) => !have.has(k)).length;
    };
    const total = await countMissing();
    if (!total || sw.state !== 'installing') return;
    pwa.dl = { done: 0, total, update };
    let timer;
    const tick = async () => {
      if (sw.state !== 'installing') { // 保存完了（installed）／失敗（redundant）
        clearInterval(timer);
        if (tracking === sw) pwa.dl = null;
        return;
      }
      const done = total - (await countMissing());
      if (pwa.dl && tracking === sw) pwa.dl.done = Math.max(pwa.dl.done, done);
    };
    timer = setInterval(tick, 400);
    sw.addEventListener('statechange', tick);
  } catch {
    if (tracking === sw) pwa.dl = null; // 進捗が出せないだけで、更新そのものは裏で進む
  }
}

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
