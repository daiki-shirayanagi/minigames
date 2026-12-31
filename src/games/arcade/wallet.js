// ゲームセンター全体で共通のメダルとおこづかい。保存の形はメダルプッシャーと同じ（medal/save.js、medal/shop.js）。
// メダルプッシャーは遊んでいる間だけ自分で枚数を持つので、同時に使わない。
// ここでは毎回読み直して、その場で書く。いつ閉じても、枚数がなくならない
import { loadCredits, saveCredits } from '../medal/save.js';
import { newPurse, claimDaily, ITEMS } from '../medal/shop.js';

const BEST = 'medal-best', PURSE = 'medal-purse';
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const medals = () => loadCredits();
export const best = () => Math.max(medals(), +get(BEST) || 0);
export function addMedals(n) {
  const v = medals() + n;
  saveCredits(v, 0);
  if (v > (+get(BEST) || 0)) set(BEST, v);
  return v;
}
// 足りない時は何もせず false
export function spendMedals(n) {
  const v = medals();
  if (v < n) return false;
  saveCredits(v - n, 0);
  return true;
}

export const money = () => ({ yen: newPurse(get(PURSE)).yen });
// 今日のおこづかいがまだなら足し、もらえた額を返す
export function daily() { const p = newPurse(get(PURSE)), got = claimDaily(p); if (got) set(PURSE, p); return got; }
// おこづかいを払い、メダルをすぐに足す。演出の途中で閉じてもなくならない
export function buyMedals(i) {
  const it = ITEMS[i], p = newPurse(get(PURSE));
  if (!it || p.yen < it.yen) return 0;
  p.yen -= it.yen; set(PURSE, p);
  addMedals(it.medals);
  return it.medals;
}
