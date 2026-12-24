// ジュエルの種類と抽選のルール。DOM / three / 物理に依存しないので Node でも回せる。
//
// 効果を変えたら、遊び方の説明（Guide.svelte）も直す。
//
//   小ジュエル: 落とすと色ごとの抽選
//     ピンク   … ルーレット（メダル / カギ / ジュエル / プッシュ）。カギがたまるとメダルタワー（本数は台ごと）
//     イエロー … キャラバンすごろく（story.js）
//     グリーン … キャラバンすごろく。払い出しの枚数が2倍
//     パープル … ボーナスプッシュ（獲得したメダルを左の台の奥に落としてから、押し台が出て押す）
//   ビッグジュエル: 落とすとジャックポット
//     ルビー     … 右の円盤抽選で RED JP / 半分 / メダルタワー など
//     サファイア … BLUE JP の枚数をそのまま獲得
//     トパーズ   … すごろくの今のマスの枚数 × 倍率 + 30。倍率は右の円盤抽選

import { CHAPTERS, LAST, fromTwelve, pick, squareAt, outcome, supplyText } from './story.js';

export const JEWELS = {
  pink: { big: false, color: '#ff2f9a', weight: 38 },
  yellow: { big: false, color: '#ffb400', weight: 30 },
  green: { big: false, color: '#00c45a', weight: 16 },
  purple: { big: false, color: '#7a22ff', weight: 12 },
  ruby: { big: true, color: '#ff0a2a', weight: 34, name: 'ルビー' },
  sapphire: { big: true, color: '#0a4dff', weight: 33, name: 'サファイア' },
  topaz: { big: true, color: '#ff8a00', weight: 33, name: 'トパーズ' },
};

// ボーナスプッシュ1回で左の台の奥に落とすメダルの枚数と、同じ枚数でもう1回押せる（連チャン）確率と上限
export const PUSH_COINS = 15, PUSH_AGAIN = 0.5, PUSH_CHAIN = 10;

// 下の台からジュエルが無くなった時に、ランプの精が届ける数。ルーレットのマスの並び
export const GIFTS = [{ n: 1, w: 35 }, { n: 3, w: 22 }, { n: 2, w: 33 }, { n: 5, w: 10 }];
export const pickGift = (rng = Math.random) => pick(GIFTS, rng);

const PINK = [
  { label: '3枚', w: 24, coins: 3 },
  { label: '🗝️', w: 26, key: 1 },
  { label: '8枚', w: 14, coins: 8 },
  { label: '💎', w: 26, jewels: 1 },
  { label: 'BP', w: 10, push: 1 },
];
const RED = [
  { label: 'JP', c: '#e0122f', jp: 1 },
  { label: '30枚', c: '#0b7f86', coins: 30 },
  { label: 'タワー', c: '#c07a10', tower: 1 },
  { label: '1/2 JP', c: '#c21f7f', jp: 0.5 },
  { label: '50枚', c: '#1a49c4', coins: 50 },
];
const TIMES = [
  { label: '×2', c: '#1a49c4', times: 2 },
  { label: '×3', c: '#0b8f4a', times: 3 },
  { label: '×5', c: '#e0122f', times: 5 },
];

// 円盤の8つの穴に入る賞（上のリストの番号）。どの穴も同じ確率なので、数がそのまま当たりやすさになる
const RED_HOLES = [0, 1, 2, 4, 3, 1, 2, 4], TIMES_HOLES = [2, 0, 1, 0, 1, 0, 1, 0];

// weights: 台ごとの色の出やすさ（machines.js）
export function pickJewel(big, weights = {}, rng = Math.random) {
  const ks = Object.keys(JEWELS).filter((k) => JEWELS[k].big === big);
  return ks[pick(ks.map((k) => ({ w: weights[k] ?? JEWELS[k].weight })), rng)];
}

// 保存データを読み込む（壊れた値は初期値に戻す）
export function newProgress(saved, m) {
  const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  return {
    red: num(saved?.red, m.red.start, m.red.max, m.red.start),
    blue: num(saved?.blue, m.blue.start, m.blue.max, m.blue.start),
    keys: Math.floor(num(saved?.keys, 0, m.keys - 1, 0)),
    // squares がないのは12マスだった頃の保存データ。前の版ではゴールに止まったまま保存されることもあった
    pos: Math.min(LAST - 1, saved?.squares ? Math.floor(num(saved.pos, 0, LAST, 0)) : fromTwelve(Math.floor(num(saved?.pos, 0, 11, 0)))),
    squares: LAST + 1,
    chapter: Math.floor(num(saved?.chapter, 0, CHAPTERS.length - 1, 0)),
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
    coins: int(w?.coins, 0, 5000), push: int(w?.push, 0, 100), tower: int(w?.tower, 0, 100),
    // 進行中だったボーナスプッシュ（盤面に落とし終えたメダルを二重に出さないため、残りの枚数から続ける）
    show: ['show', 'drop', 'push', 'result'].includes(s?.phase)
      ? { phase: s.phase, chain: Math.max(1, int(s.chain, 1, PUSH_CHAIN)), left: int(s.left, 0, PUSH_COINS), win: s.win === true, rang: true } : null,
    dry: int(w?.dry, 0, 100), gift: int(w?.gift, 0, 5), // ランプの精が来るまでに入れた枚数 / 届け終えていないジュエル
    supply: {
      jewels: int(w?.supply?.jewels, 0, 200), coins: int(w?.supply?.coins, 0, 200),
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
export function lotteryFor(kind) {
  if (kind === 'pink') return { title: 'ピンクルーレット', list: PINK };
  if (kind === 'ruby') return { title: 'RED JACKPOT CHANCE', list: RED, holes: RED_HOLES };
  if (kind === 'topaz') return { title: 'トパーズボーナス', list: TIMES, holes: TIMES_HOLES };
  return null;
}
export const drawLottery = (lot, rng = Math.random) => pick(lot.list, rng);

// 結果を p に反映し、払い出す内容を返す: { coins, push, tower, title, sub, big, supply }（すごろくは story.js の settleTrip）
export function resolve(p, kind, cell, m) {
  const out = outcome();
  const medals = (n) => { out.coins = n; out.title ||= `+${n} 枚`; };
  if (kind === 'purple') { out.push = 1; return out; } // 知らせは演出（PushShow.svelte）が兼ねる
  if (kind === 'sapphire') {
    out.big = true; out.title = 'BLUE JACKPOT!'; medals(Math.floor(p.blue)); out.sub = `+${out.coins} 枚`;
    p.blue = m.blue.start;
    return out;
  }
  if (kind === 'topaz') {
    const base = squareAt(p).coins || 10;
    out.big = true; out.title = 'TOPAZ BONUS!'; medals(base * cell.times + 30);
    out.sub = `${base}枚 ×${cell.times} ＋ 30枚`;
    return out;
  }
  if (cell.key) {
    p.keys++;
    out.title = `カギ ${p.keys} / ${m.keys}`;
    if (p.keys >= m.keys) { p.keys = 0; out.tower = 1; out.big = true; out.title = '宝の扉がひらいた!'; out.sub = 'メダルタワー出現'; }
    return out;
  }
  if (cell.jp) {
    out.big = true; out.title = cell.jp === 1 ? 'RED JACKPOT!!' : 'HALF JACKPOT!';
    medals(Math.floor(p.red * cell.jp)); out.sub = `+${out.coins} 枚`;
    if (cell.jp === 1) p.red = m.red.start;
    return out;
  }
  if (cell.tower) { out.tower = 1; out.big = true; out.title = 'メダルタワー!'; return out; }
  if (cell.jewels) { out.supply = { jewels: cell.jewels, coins: 0, bigs: [] }; out.title = 'ジュエル獲得!'; out.sub = supplyText(out.supply); return out; }
  if (cell.push) { out.push = cell.push; out.title = 'BONUS PUSH!'; return out; }
  medals(cell.coins);
  return out;
}
