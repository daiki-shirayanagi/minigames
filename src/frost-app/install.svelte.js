// 極寒キャンプ単体版（frost.html）と、itch.io / ふりーむ! 用の単体版で使う「ホーム画面に追加」の仕組み。
// ミニゲーム集（index.html）からは使わない（そちらでインストールするとゲーム集が入るため）。

// 配布の正式な場所。共有文や、itch.io 版の「アプリ版をインストール」はここへ案内する
export const FROST_URL = 'https://daiki-shirayanagi.github.io/minigames/frost.html';
// itch.io / ふりーむ! 用のビルド（vite build --mode portal）。Service Worker なし、インストールは FROST_URL へ案内
export const portal = import.meta.env.MODE === 'portal';

// frostOnly: 単体版として起動している（frost-main.js が立てる）
// prompt: Chrome などの beforeinstallprompt（押すとインストール画面を出せる）
// installed: すでにホーム画面のアプリとして開いている／いまインストールした
export const install = $state({ frostOnly: false, prompt: null, installed: false });

export const isIOS = typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export function initInstall() {
  install.frostOnly = true;
  install.installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (portal) return;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install.prompt = e; });
  addEventListener('appinstalled', () => { install.prompt = null; install.installed = true; });
}

// ブラウザのインストール画面を出す。出せないときは false（手順の案内を出す）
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
