// 「インストール」（ホーム画面に追加）の仕組み。開いているページのアプリが入る:
//   index.html … ミニゲーム集 / frost.html … 極寒キャンプ単体版
// ゲーム集の中の極寒キャンプからは、frost.html#install（単体版のインストール案内）へ移動する。

// 配布の正式な場所。共有文や、itch.io 版の「アプリ版をインストール」はここへ案内する
export const FROST_URL = 'https://daiki-shirayanagi.github.io/minigames/frost.html';
// itch.io / ふりーむ! 用のビルド（vite build --mode portal）。Service Worker なし、インストールは FROST_URL へ案内
export const portal = import.meta.env.MODE === 'portal';

// frostOnly: 単体版として起動している（frost-main.js が立てる）
// prompt: Chrome などの beforeinstallprompt（押すとインストール画面を出せる）
// installed: すでにホーム画面のアプリとして開いている／いまインストールした
export const install = $state({ frostOnly: false, prompt: null, installed: false });

// 手順の出し分け。inapp は LINE や X などのアプリ内ブラウザ（インストールできない）
const ua = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const platform = /\bLine\/|Instagram|FBAN|FBAV|Twitter/.test(ua) ? 'inapp'
  : isIOS ? 'ios' : /Android/.test(ua) ? 'android'
  : /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg/.test(ua) ? 'mac-safari' : 'pc';

export function initInstall({ frostOnly }) {
  install.frostOnly = frostOnly;
  // 単体版は fullscreen で起動するので、standalone だけでは判定できない
  install.installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  if (portal) return;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install.prompt = e; });
  addEventListener('appinstalled', () => { install.prompt = null; install.installed = true; });
}

// ブラウザのインストール画面を出す。出せないときは false（InstallDialog.svelte で手順を出す）
export async function promptInstall() {
  const p = install.prompt;
  if (!p) return false;
  install.prompt = null; // 1回しか使えない
  try {
    await p.prompt();
    const r = await p.userChoice;
    if (r?.outcome === 'accepted') install.installed = true;
  } catch {}
  return true;
}
