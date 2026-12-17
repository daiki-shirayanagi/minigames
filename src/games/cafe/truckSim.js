// ほそぼそ珈琲：キッチンカーのコーヒースタンド（お金・ショップ・客足）
// 日の区切りはなし。ずっと営業が続き、売れた1杯ごとに原価を引いた分が手元に入る。
// 稼いだお金で、ショップに順番に出てくる機械・道具・人手・お店の拡張を好きなときに買う。

export const SAVE_KEY = 'cafe-save';
export const RECORDS_KEY = 'cafe-records';

export const START_CASH = 3_000; // 最初の手持ち
export const CUP_COST = 70; // 1杯の原価（豆・牛乳・氷・カップ）
export const BASE_RATE = 6; // お客さんの来る数（1分あたり）の基本

export const DRINKS = {
  hot: { name: 'ホットコーヒー', short: 'ホット', icon: '☕', price: 400, station: 'hot', make: 1.6, w: 40 },
  iced: { name: 'アイスコーヒー', short: 'アイス', icon: '🧊', price: 450, station: 'iced', make: 1.4, w: 30, unlock: 'iced' },
  latte: { name: 'カフェラテ', short: 'ラテ', icon: '🥛', price: 500, station: 'espresso', make: 2.4, w: 30, unlock: 'espresso' },
};

// ショップに並ぶもの。上から順に出てきて、前のものを買うと次が現れる。
// rate：買うと増えるお客さん（1分あたり）。できることが増えるほど忙しくなる
// 値段は実際の相場ではなく、2〜4分ごとに次のものが買えるくらいにそろえている（1杯の利益は300〜400円ほど）
export const ITEMS = [
  { id: 'iced', kind: '機械', icon: '🧊', title: '製氷機', cost: 5_000, rate: 1.5, desc: 'アイスコーヒーが出せるようになる。ボタンが1つ増える' },
  { id: 'hot2', kind: '道具', icon: '☕', title: '大きいドリッパー', cost: 8_000, rate: 1, desc: 'ホットの注文が2つたまっていれば、1回で2杯まとめて淹れる（少しだけ長くかかる）' },
  { id: 'espresso', kind: '機械', icon: '🥛', title: 'エスプレッソマシン', cost: 12_000, rate: 2.5, desc: 'カフェラテが出せるようになる。マシンが2杯ぶん勝手に淹れ、できた杯はマシンの上に置かれる。もう一度「ラテ」を押して取りに行こう' },
  { id: 'cashless', kind: '道具', icon: '💳', title: 'キャッシュレス端末', cost: 12_000, rate: 1, desc: 'カードやスマホで払ってもらえるので、注文・会計が4割ほど速くなる' },
  { id: 'iced2', kind: '道具', icon: '🧊', title: '大きいピッチャー', cost: 14_000, rate: 1, desc: 'アイスの注文が2つたまっていれば、1回で2杯まとめて注ぐ' },
  { id: 'flag', kind: '拡張', icon: '🚩', title: 'のぼり旗', cost: 18_000, rate: 2.5, desc: '遠くからでも目立って、お客さんが増える' },
  { id: 'staff', kind: '人手', icon: '🙋', title: 'アルバイトを雇う', cost: 25_000, rate: 1.5, desc: 'レジで注文と会計を引き受けてくれる。手が空いたら受け渡しやホット・アイスを淹れるのも手伝う' },
  { id: 'esp3', kind: '機械', icon: '🥛', title: 'エスプレッソマシンの口を増やす', cost: 30_000, rate: 2, desc: 'ラテを一度に3杯淹れられる' },
  { id: 'hot3', kind: '道具', icon: '☕', title: '業務用ポット', cost: 35_000, rate: 2, desc: 'ホットを3杯まとめて淹れる' },
  { id: 'iced3', kind: '道具', icon: '🧊', title: '業務用ピッチャー', cost: 40_000, rate: 2, desc: 'アイスを3杯まとめて注ぐ' },
  { id: 'terrace', kind: '拡張', icon: '⛱️', title: 'テラス席', cost: 55_000, rate: 4, desc: 'パラソルとテーブルを置く。お客さんが増えて、並んで待てる時間も長くなる' },
];
export const SHOW_NEXT = 2; // ショップに見せる数（1つ目が買える、2つ目は次に出てくるもの）

export function newStand(name) {
  return {
    v: 3, name, cash: START_CASH, owned: {},
    totals: { sales: 0, cups: 0, angry: 0, lost: 0, spent: 0 },
    sold: {}, scores: [], playSec: 0, startedAt: Date.now(),
  };
}

export const menuOf = (s) => Object.keys(DRINKS).filter((k) => !DRINKS[k].unlock || s.owned?.[DRINKS[k].unlock]);

const rnd = Math.random;
function pickWeighted(entries) {
  const tot = entries.reduce((a, e) => a + e[1], 0);
  let r = rnd() * tot;
  for (const e of entries) if ((r -= e[1]) <= 0) return e[0];
  return entries[entries.length - 1][0];
}
export const pickDrink = (menu) => pickWeighted(menu.map((k) => [k, DRINKS[k].w]));

// 評価（★1〜5）。最近40人の満足度の平均
export function rating(s) {
  if (s.scores.length < 5) return null;
  const avg = s.scores.reduce((a, b) => a + b, 0) / s.scores.length;
  return Math.max(1, Math.min(5, 1 + avg / 25));
}
// 1分あたりに来るお客さんの数
export function arrivalRate(s) {
  const r = rating(s) ?? 3.5;
  const rf = Math.max(0.6, Math.min(1.25, 0.55 + 0.2 * (r - 2)));
  const items = ITEMS.reduce((a, it) => a + (s.owned[it.id] ? it.rate : 0), 0);
  return (BASE_RATE + items) * rf;
}

// ---- お店で起きたこと（エンジンから呼ばれる） ----
export function sell(s, id) {
  const p = DRINKS[id].price;
  s.cash += p - CUP_COST;
  s.totals.sales += p;
  s.sold[id] = (s.sold[id] || 0) + 1;
  return p;
}
function pushScore(s, score) {
  s.scores.push(score);
  if (s.scores.length > 40) s.scores.shift();
}
export function served(s, score) { s.totals.cups += 1; pushScore(s, score); }
export function angry(s, score) { s.totals.angry += 1; pushScore(s, score); }
export function lost(s) { s.totals.lost += 1; }

// ---- ショップ ----
export const shopList = (s) => ITEMS.filter((it) => !s.owned[it.id]).slice(0, SHOW_NEXT);
export const canBuy = (s, it) => it === shopList(s)[0] && s.cash >= it.cost;
export function buy(s, id) {
  const it = ITEMS.find((x) => x.id === id);
  if (!it || !canBuy(s, it)) return false;
  s.cash -= it.cost;
  s.totals.spent += it.cost;
  s.owned[id] = true;
  return true;
}

export function makeRecord(s) {
  return {
    v: 3, name: s.name, reason: 'closed',
    totalSales: s.totals.sales, cups: s.totals.cups, playSec: Math.round(s.playSec),
    items: ITEMS.filter((it) => s.owned[it.id]).length, itemsAll: ITEMS.length,
    cash: s.cash, at: Date.now(),
  };
}
