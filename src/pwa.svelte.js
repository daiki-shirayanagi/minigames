import { registerSW } from 'virtual:pwa-register';

// Service Worker の登録と更新チェック（アプリ起動時に一度だけ実行）
// needRefresh: 新しい版がダウンロード済みで、切り替え待ち（承諾されるまで今の版のまま遊べる）
// atGameTitle: ゲームのタイトル画面（極寒キャンプの「つづきから」など）を表示中。ここでも確認を出してよい
// 更新まわりの表示はこの確認ダイアログ（UpdatePrompt.svelte）1つだけ。勝手には切り替えない。
// オフライン用の保存・新しい版のダウンロードは裏で黙って行い、終わったら確認を出す。
// waiting: 新しい版がダウンロード済み（「あとで」を選んでも true のまま。一覧の「更新を確認」ボタンで再び聞ける）
export const pwa = $state({ needRefresh: false, atGameTitle: false, waiting: false });
let swReg = null;

const HOUR = 60 * 60 * 1000;
// ゲーム中に更新→リロードで進行が途切れないよう、一覧画面かゲームのタイトル画面にいるときだけ確認する
export const canPrompt = (hash = location.hash) => !/^#\/./.test(hash) || pwa.atGameTitle;

const updateSW = registerSW({
  // オフラインでは確認しない（そもそも更新の取得もできない）
  onNeedRefresh: () => {
    if (pwa.waiting) return; // 「更新を確認」ボタンで先に見つけて聞いた版。二重に聞かない
    pwa.waiting = true;
    if (navigator.onLine) pwa.needRefresh = true;
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    swReg = reg;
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

// 一覧の「更新を確認」ボタン（手動）。仕組みは自動チェックと共通で、新しい版があれば
// 同じ「アップデートしますか？」ダイアログを出すだけ（ここでは切り替えない）。
// 戻り値: 'found'（ダイアログを出した）| 'latest' | 'offline' | 'error'
export async function checkForUpdate() {
  if (!navigator.onLine) return 'offline';
  if (pwa.waiting) { pwa.needRefresh = true; return 'found'; } // 「あとで」にした版をもう一度聞く
  if (!swReg) return 'error';
  try { await swReg.update(); } catch { return navigator.onLine ? 'error' : 'offline'; }
  const sw = swReg.installing;
  if (sw) {
    // 新しい版のダウンロード中。終われば onNeedRefresh でダイアログが出る
    await new Promise((ok) => {
      const done = () => { if (sw.state !== 'installing') { sw.removeEventListener('statechange', done); ok(); } };
      sw.addEventListener('statechange', done);
      done();
    });
  }
  if (swReg.waiting) { pwa.waiting = true; pwa.needRefresh = true; return 'found'; }
  return 'latest';
}
