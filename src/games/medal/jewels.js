// ジュエルの種類と抽選のルール。DOM / three / 物理に依存しないので Node でも回せる。
//
// 効果を変えたら、遊び方の説明（Guide.svelte）も直す。
//
//   小ジュエル: 落とすと色ごとの抽選
//     ピンク   … ルーレット（メダル / カギ / ジュエル / プッシュ）。カギが全部そろうと、メイン台のメダルとジュエルが滝になって落ち、奥の扉からタワー枚数ぶんの財宝が出る（カギの本数は台ごと）
//     イエロー … 左右の横穴がしばらく塞がる
//     グリーン … WIDE_SEC 秒の間、チャッカーの幅が広がる
//     パープル … ボーナスプッシュ（獲得したメダルを左の台の奥に落としてから、押し台が出て押す）
//   ビッグジュエル: 落とすとジャックポット
//     ルビー     … 落ちたルビー自身が右の円盤を転がり、止まった穴で RED JP / 半分 / メダル
//     サファイア … BLUE JP の枚数をそのまま獲得
//     トパーズ   … 同じく右の円盤を転がり、止まった穴の枚数だけタワー枚数が増える。タワーの穴なら、たまった枚数のタワーが出て初期枚数に戻る

import { tilt, newMeter } from './balance.js';
import { CHAPTERS, LAST, DICE_MAX, currentPos, pick, outcome, supplyText } from './story.js';

// weight: 出やすさ / g: 吐き出し率の補正で、出やすさがどちらへ動くか（balance.js の tilt）
export const JEWELS = {
  pink: { big: false, color: '#ff2f9a', weight: 38 },
  yellow: { big: false, color: '#ffb400', weight: 30, g: 1 },
  green: { big: false, color: '#00c45a', weight: 16 },
  purple: { big: false, color: '#7a22ff', weight: 12, g: 1 },
  ruby: { big: true, color: '#ff0a2a', weight: 34, name: 'ルビー' },
  sapphire: { big: true, color: '#0a4dff', weight: 33, g: 1, name: 'サファイア' },
  topaz: { big: true, color: '#ff8a00', weight: 33, name: 'トパーズ' },
};

// ボーナスプッシュ1回で左の台の奥に落とすメダルの枚数と、同じ枚数でもう1回押せる（連チャン）確率と上限。この確率は吐き出し率の補正でも動かさない
export const PUSH_COINS = 15, PUSH_AGAIN = 0.5, PUSH_CHAIN = 10;

// グリーンでチャッカーが広がる秒数と、ためられる上限
export const WIDE_SEC = 30, WIDE_MAX = 90;
// さいころがいっぱいの時に、入りきらない1回分の代わりに払い出すメダルの枚数
export const DICE_REFUND = 3;
// 黄色のジュエル1個で横穴が塞がる秒数と、続けて落とした時の上限
export const GUARD_SEC = 15, GUARD_MAX = 45;

// g は balance.js の tilt を参照
const PINK = [
  { label: '3枚', w: 24, coins: 3, g: -1 },
  { label: '🗝️', w: 26, key: 1, g: 0.3 },
  { label: '8枚', w: 14, coins: 8, g: 0.3 },
  { label: '💎', w: 26, jewels: 1, g: 0.3 },
  { label: 'BP', w: 10, push: 1, g: 1 },
];
const RED = [
  { label: 'JP', c: '#e0122f', jp: 1 },
  { label: '30枚', c: '#0b7f86', coins: 30 },
  { label: '1/2 JP', c: '#c21f7f', jp: 0.5 },
  { label: '50枚', c: '#1a49c4', coins: 50 },
];
const TOPAZ = [
  { label: '+50枚', c: '#1a49c4', grow: 50 },
  { label: '+100枚', c: '#0b8f4a', grow: 100 },
  { label: 'タワー', c: '#e0122f', tower: 1 },
];

// 円盤の5つの穴に入る賞（上のリストの番号）。どの穴も同じ確率なので、数がそのまま当たりやすさになる
// 吐き出し率の補正（balance.js の luck）で、並びを [当たりにくい, ふつう, 当たりやすい] から選ぶ。JP の穴はいつもある。トパーズは補正せず、いつも同じ並び
const RED_HOLES = [[0, 1, 3, 1, 1], [0, 1, 3, 2, 1], [0, 1, 0, 2, 3]], TOPAZ_HOLES = [2, 0, 1, 0, 1];
const holesFor = (sets, luck) => sets[luck < -0.4 ? 0 : luck > 0.4 ? 2 : 1];

// メダルタワーの枚数。start: 初期枚数。トパーズで増え、タワーか財宝が出ると戻る / first: はじめて遊ぶ時に置いておくタワー
export const TOWER = { start: 30, max: 9999, first: 144 };

// weights: 台ごとの色の出やすさ（machines.js）
export function pickJewel(big, weights = {}, luck = 0, rng = Math.random) {
  const ks = Object.keys(JEWELS).filter((k) => JEWELS[k].big === big);
  return ks[pick(tilt(ks.map((k) => ({ w: weights[k] ?? JEWELS[k].weight, g: JEWELS[k].g })), luck), rng)];
}

// 保存データを読み込む（壊れた値は初期値に戻す）
export function newProgress(saved, m) {
  const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  return {
    red: num(saved?.red, m.red.start, m.red.max, m.red.start),
    blue: num(saved?.blue, m.blue.start, m.blue.max, m.blue.start),
    tower: Math.floor(num(saved?.tower, TOWER.start, TOWER.max, TOWER.start)), // トパーズでたまったタワー枚数
    keys: Math.floor(num(saved?.keys, 0, m.keys - 1, 0)),
    pos: Math.min(LAST - 1, currentPos(Math.floor(num(saved?.pos, 0, LAST, 0)), saved?.squares ?? 12)), // 前の版ではゴールに止まったまま保存されることもあった
    squares: LAST + 1,
    chapter: Math.floor(num(saved?.chapter, 0, CHAPTERS.length - 1, 0)),
    meter: newMeter(saved?.meter),          // 投入と獲得の記録（balance.js）
    guard: num(saved?.guard, 0, GUARD_MAX, 0), // 横穴が塞がっている残りの秒数
    seen: saved?.seen === true,            // 今の章の始まりの話を見たか
    tours: Math.floor(num(saved?.tours, 0, 1e6, 0)), // 物語を最後まで終えた回数
  };
}
// まだ払い出していない当たりを読み込む。前の版のデータや壊れた値は初期値にする
export function loadPending(saved) {
  const int = (v, d = 0, hi = 1e9) => (Number.isInteger(v) && v >= 0 && v <= hi ? v : d);
  const w = saved?.pending, s = w?.show;
  return {
    lots: Array.isArray(w?.lots) ? w.lots.filter((k) => Object.hasOwn(JEWELS, k)) : [],
    coins: int(w?.coins, 0, 5000), push: int(w?.push, 0, 100), 
    // これから出すタワーの枚数の列。前の版では本数だけを保存していた
    falls: Array.isArray(w?.falls) ? w.falls.filter((n) => n > 0 && int(n, 0, TOWER.max)) : [], // カギがそろって、まだ渡していない財宝の枚数
    towers: Array.isArray(w?.towers) ? w.towers.filter((n) => int(n, 0, TOWER.max)) : Array(int(w?.tower, 0, 100)).fill(TOWER.first),
    // 進行中だったボーナスプッシュ（盤面に落とし終えたメダルを二重に出さないため、残りの枚数から続ける）
    show: ['show', 'drop', 'push', 'result'].includes(s?.phase)
      ? { phase: s.phase, chain: Math.max(1, int(s.chain, 1, PUSH_CHAIN)), left: int(s.left, 0, PUSH_COINS), win: s.win === true, rang: true } : null,
    dice: int(w?.dice, 0, DICE_MAX), wide: Number.isFinite(w?.wide) ? Math.max(0, Math.min(WIDE_MAX, w.wide)) : 0, // たまっているさいころ / チャッカーが広がっている残りの秒数
    // gift: 前の版で、ランプの精が届け終えていなかったジュエル
    supply: {
      jewels: int(w?.supply?.jewels, 0, 200) + int(w?.gift, 0, 5), coins: int(w?.supply?.coins, 0, 200),
      bigs: Array.isArray(w?.supply?.bigs) ? w.supply.bigs.filter((k) => k === 'any' || JEWELS[k]?.big).slice(0, 20) : [],
    },
  };
}
// メダルを1枚入れるごとにジャックポットが育つ
export function feedJackpot(p, m) {
  p.red = Math.min(m.red.max, p.red + m.red.rate);
  p.blue = Math.min(m.blue.max, p.blue + m.blue.rate);
}

// 抽選の台。null ならルーレットなしで即決まる
export function lotteryFor(kind, luck = 0) {
  if (kind === 'pink') return { title: 'ピンクルーレット', list: PINK, luck };
  if (kind === 'ruby') return { title: 'RED JACKPOT CHANCE', list: RED, holes: holesFor(RED_HOLES, luck) };
  if (kind === 'topaz') return { title: 'タワーチャンス', list: TOPAZ, holes: TOPAZ_HOLES };
  return null;
}
export const drawLottery = (lot, rng = Math.random) => pick(tilt(lot.list, lot.luck), rng);

// たまった枚数のタワーを出し、初期枚数に戻す
function popTower(p, out) { out.tower = p.tower; out.sub = `たまった ${p.tower} 枚のタワーが出現`; p.tower = TOWER.start; }

// 結果を p に反映し、払い出す内容を返す（tower はタワーの枚数、treasure は財宝の枚数）: { coins, push, dice, wide, tower, treasure, title, sub, big, supply, jackpot }（すごろくは story.js の settleTrip）
export function resolve(p, kind, cell, m) {
  const out = outcome();
  const medals = (n) => { out.coins = n; out.title ||= `+${n} 枚`; };
  if (kind === 'purple') { out.push = 1; return out; } // 知らせは演出（PushShow.svelte）が兼ねる
  if (kind === 'yellow') {
    p.guard = Math.min(GUARD_MAX, p.guard + GUARD_SEC);
    out.title = '横穴がふさがった!'; out.sub = `${Math.round(p.guard)}秒間、左右からこぼれない`;
    return out;
  }
  if (kind === 'green') { out.wide = WIDE_SEC; out.title = 'チャッカー拡大!'; out.sub = `${WIDE_SEC}秒間`; return out; }
  if (kind === 'sapphire') {
    out.big = true; out.jackpot = 'blue'; out.title = 'BLUE JACKPOT!'; medals(Math.floor(p.blue)); // 知らせは演出（jackpot.js）が兼ねる
    p.blue = m.blue.start;
    return out;
  }
  if (kind === 'topaz') {
    out.big = true;
    if (cell.tower) { out.title = 'メダルタワー!'; popTower(p, out); return out; }
    p.tower = Math.min(TOWER.max, p.tower + cell.grow);
    out.title = `タワー +${cell.grow}枚`; out.sub = `タワー枚数 ${p.tower} 枚`;
    return out;
  }
  if (cell.key) {
    p.keys++;
    out.title = `カギ ${p.keys} / ${m.keys}`;
    // 知らせは演出（treasure.js）が兼ねる
    if (p.keys >= m.keys) { p.keys = 0; out.big = true; out.treasure = p.tower; p.tower = TOWER.start; }
    return out;
  }
  if (cell.jp) {
    out.big = true; out.jackpot = cell.jp === 1 ? 'red' : 'half'; out.title = cell.jp === 1 ? 'RED JACKPOT!!' : 'HALF JACKPOT!';
    medals(Math.floor(p.red * cell.jp));
    if (cell.jp === 1) p.red = m.red.start;
    return out;
  }
  if (cell.jewels) { out.supply = { jewels: cell.jewels, coins: 0, bigs: [] }; out.title = 'ジュエル獲得!'; out.sub = supplyText(out.supply); return out; }
  if (cell.push) { out.push = cell.push; out.title = 'BONUS PUSH!'; return out; }
  medals(cell.coins);
  return out;
}
