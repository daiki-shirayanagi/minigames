// ゲームを人に紹介するための共有。案内する先は、どこで動いていても公式の配布先（HOME_URL）
import { HOME_URL } from './copyright.js';
import { FROST_URL } from './frost-app/install.svelte.js';

// game を省くとゲーム集そのものを共有する
export function shareData(game) {
  if (!game) return { title: 'Mini Games', text: 'Mini Games｜ブラウザですぐ遊べるミニゲーム集', url: HOME_URL };
  // 極寒キャンプは紹介用の画像が出る単体版のページへ
  const url = game.id === 'frost-camp' ? FROST_URL : `${HOME_URL}#/${game.id}`;
  return { title: game.title, text: `${game.title}｜${game.desc}`, url };
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  // 埋め込み（itch.io など）で clipboard API が止められているとき
  const ta = document.createElement('textarea');
  ta.value = text; ta.readOnly = true;
  ta.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  return ok;
}

// 共有シートを出す。使えない環境ではリンクをコピーする。
// 返り値: 画面に出すひとこと（共有シートが出た・閉じられたときは空）
export async function share(game) {
  const d = shareData(game);
  if (navigator.share) {
    try { await navigator.share(d); return ''; } catch (e) {
      if (e?.name === 'AbortError' || e?.name === 'InvalidStateError') return ''; // 閉じた・すでに開いている
    }
  }
  return (await copy(`${d.text}\n${d.url}`)) ? 'リンクをコピーしました' : d.url;
}
