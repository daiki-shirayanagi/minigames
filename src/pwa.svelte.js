import { registerSW } from 'virtual:pwa-register';

// Service Worker の登録と更新チェック（アプリ起動時に一度だけ実行）
// needRefresh: 新しい版がダウンロード済みで、切り替え待ち（承諾されるまで今の版のまま遊べる）
// atGameTitle: ゲームのホーム画面（極寒キャンプの「つづきから」など）を表示中。ここでも確認を出してよい（askAtHome で伝える）
// gate: ホーム画面がなくすぐ始まるゲームを、始まる前に止めている（App.svelte が、答えるまでゲームを出さない）
// noteOff: ゲーム中の小さなお知らせを「あとで」で閉じた（ホーム画面や一覧に戻れば、いつもの確認が出る）
// 更新まわりの表示は UpdatePrompt.svelte だけ（ホーム画面や一覧では確認ダイアログ、ゲーム中は小さなお知らせ）。勝手には切り替えない。
// オフライン用の保存・新しい版のダウンロードは裏で黙って行い、終わったら確認を出す。
// waiting: 新しい版がダウンロード済み（「あとで」を選んでも true のまま。一覧の「更新を確認」ボタンで再び聞ける）
// updating: 「アップデート」を押して切り替え中（リロードするまでダイアログに「更新中…」を出し続ける）
// frostOnly: 極寒キャンプ単体版（frost.html）。ゲーム一覧がないので、確認はタイトル画面でだけ出す
export const pwa = $state({ needRefresh: false, atGameTitle: false, gate: false, noteOff: false, waiting: false, updating: false, frostOnly: false });
let swReg = null;

const HOUR = 60 * 60 * 1000;
// ゲーム中に更新→リロードで進行が途切れないよう、一覧画面かゲームのホーム画面、すぐ始まるゲームの始まる前にだけ確認する
export const canPrompt = (hash = location.hash) => pwa.atGameTitle || pwa.gate || (!pwa.frostOnly && !/^#\/./.test(hash));

// ゲームのホーム画面にいる間 true を返す関数を渡す。コンポーネントの初期化中に呼ぶ
export function askAtHome(isHome) {
  $effect(() => { pwa.atGameTitle = !!isHome(); });
  $effect(() => () => { pwa.atGameTitle = false; });
}

// ゲームを開いたとき（App.svelte）。新しい版が待っていれば、「あとで」にした後でももう一度聞く。
// home のあるゲームはホーム画面の上に、ないゲームは始まる前に出す
export function askOnOpen(game) {
  pwa.gate = false;
  if (!game || !pwa.waiting || !navigator.onLine) return;
  pwa.needRefresh = true;
  pwa.noteOff = false;
  pwa.gate = !game.home;
}
// リンクなどでゲームを直接開いたとき。登録（registerSW）を待つとゲームが始まってしまうので、待っている版を先に調べる
export async function askOnLaunch(game) {
  if (!game || game.home || !navigator.onLine || !navigator.serviceWorker) return;
  pwa.gate = true;
  const reg = await Promise.race([navigator.serviceWorker.getRegistration().catch(() => null), new Promise((ok) => setTimeout(ok, 1000))]);
  if (!pwa.gate) return; // 調べている間に別の画面へ移った
  if (reg?.waiting) { swReg ??= reg; pwa.waiting = true; }
  askOnOpen(game);
}

registerSW({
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
// workbox-window 任せ（updateSW(true)）だと、起動時にページが SW に制御されていなかった場合や、
// 待機中の版を「更新を確認」で見つけた場合にリロードが呼ばれず「更新中…」のまま固まることがあったので、
// 切り替え（SKIP_WAITING）→ controllerchange でのリロードを自前で行い、時間切れでも必ずリロードする。
const SWITCH_TIMEOUT = 6000;
export function acceptUpdate() {
  if (pwa.updating) return;
  pwa.updating = true;
  let done = false;
  const reload = () => { if (!done) { done = true; location.reload(); } };
  const sw = navigator.serviceWorker;
  sw?.addEventListener('controllerchange', reload, { once: true });
  const waiting = swReg?.waiting;
  if (waiting) {
    // 起動時に SW の制御下になかったページでは controllerchange が来ないので、新しい版が動き出した時点でもリロード
    waiting.addEventListener('statechange', () => waiting.state === 'activated' && reload());
    waiting.postMessage({ type: 'SKIP_WAITING' });
    // 切り替わらないまま時間が過ぎたら、SW を登録しなおして新しい版を読み直す（セーブデータは消えない）
    setTimeout(async () => {
      if (done) return;
      if (swReg?.waiting === waiting) {
        try { await Promise.race([swReg.unregister(), new Promise((ok) => setTimeout(ok, 1500))]); } catch {}
      }
      if (!done) { done = true; location.replace(`${location.pathname}?v=${Date.now()}${location.hash}`); }
    }, SWITCH_TIMEOUT);
  } else {
    // 待機中の版がもういない（別のタブで切り替え済みなど）: 読み直せば新しい版になる
    reload();
  }
}
// 「あとで」: 今の版のまま遊ぶ。次にゲームを開いたときにまた聞く（askOnOpen）
// （アプリを完全に閉じると、次回起動時に新しい版が使われる）
export function dismissUpdate() {
  pwa.needRefresh = false;
  pwa.gate = false;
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
