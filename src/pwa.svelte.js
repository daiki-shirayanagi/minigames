import { registerSW } from 'virtual:pwa-register';

// Service Worker の登録と更新チェック（アプリ起動時に一度だけ実行）
// needRefresh: 新しい版がダウンロード済みで、切り替え待ち（承諾されるまで今の版のまま遊べる）
// atGameTitle: ゲームのタイトル画面（極寒キャンプの「つづきから」など）を表示中。ここでも確認を出してよい
// 更新まわりの表示はこの確認ダイアログ（UpdatePrompt.svelte）1つだけ。勝手には切り替えない。
// オフライン用の保存・新しい版のダウンロードは裏で黙って行い、終わったら確認を出す。
export const pwa = $state({ needRefresh: false, atGameTitle: false });

const HOUR = 60 * 60 * 1000;
// ゲーム中に更新→リロードで進行が途切れないよう、一覧画面かゲームのタイトル画面にいるときだけ確認する
export const canPrompt = (hash = location.hash) => !/^#\/./.test(hash) || pwa.atGameTitle;

const updateSW = registerSW({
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
