// アクセス数・インストール数・ゲームごとに遊ばれた回数の記録（GoatCounter、Cookie なし）。
// 何を送っているかの説明は public/stats.html。送る内容を変えたら、そちらも直す。
import { install, portal } from './frost-app/install.svelte.js';

// GoatCounter のサイト名（https://<SITE>.goatcounter.com で見られる）。空なら何も送らない
const SITE = '10hoursgame';

const QUEUE_KEY = 'mg-stats-queue';
const QUEUE_MAX = 50; // オフラインで貯めておく上限（古いものから捨てる）
// 公式の github.io でだけ数える（開発中・itch.io 版・無断転載・自動テストは数えない）
export const statsOn = !!SITE && !portal && location.hostname === 'daiki-shirayanagi.github.io' && !navigator.webdriver;

let queue = [];
try { const q = JSON.parse(localStorage.getItem(QUEUE_KEY)); if (Array.isArray(q)) queue = q; } catch {}
const saveQueue = () => { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); } catch {} };

let sending = false;
async function flush() {
  if (sending) return;
  sending = true;
  while (queue.length && navigator.onLine) {
    const hit = queue[0];
    const q = new URLSearchParams({ ...hit, s: screen.width, rnd: Math.random().toString(36).slice(2, 7) });
    try { await fetch(`https://${SITE}.goatcounter.com/count?${q}`, { method: 'POST', mode: 'no-cors', keepalive: true }); }
    catch { break; } // つながらない: 残しておいて、次の機会に送る
    queue = queue.filter((h) => h !== hit);
    saveQueue();
    await new Promise((ok) => setTimeout(ok, 300)); // 続けて送りすぎない
  }
  sending = false;
}

function add(hit) {
  if (!statsOn) return;
  queue = [...queue, hit].slice(-QUEUE_MAX);
  saveQueue();
  flush();
}
// ns: 同じ人が続けて遊んでも、そのつど1回と数える（付けないと8時間は1回にまとめられる）
const event = (p, t) => add({ p, t, e: 'true', ns: 'true' });

export const countPlay = (game) => event(`play-${game.id}`, `遊んだ: ${game.title}`);

// 起動時に一度だけ呼ぶ
export function initStats({ frostOnly }) {
  if (!statsOn) return;
  const app = frostOnly ? { id: 'frost', name: '極寒キャンプ' } : { id: 'home', name: 'ゲーム集' };
  add({ p: location.pathname, t: `アクセス: ${app.name}`, r: document.referrer });

  // iPhone ではインストールの瞬間がわからないので、アプリとして初めて開いたときにも数える。二重には数えない
  const key = `mg-stats-installed-${app.id}`;
  const installed = () => {
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch { return; }
    event(`install-${app.id}`, `インストール: ${app.name}`);
  };
  if (install.installed) installed();
  addEventListener('appinstalled', installed);
  addEventListener('online', flush);
}
