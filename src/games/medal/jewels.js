// ジュエルの種類と抽選のルール。DOM / three / 物理に依存しないので Node でも回せる。
//
//   小ジュエル: 落とすと色ごとの抽選
//     ピンク   … ルーレット（メダル / カギ / プッシュ）。カギが7本たまるとメダルタワー
//     イエロー … キャラバンすごろく。止まったマスの枚数
//     グリーン … キャラバンすごろく。枚数が2倍
//     パープル … ボーナスプッシュ（左の台の押し板が大きく動き、小ジュエルをまとめて落とす）
//   ビッグジュエル: 落とすとジャックポット
//     ルビー     … 右の円盤抽選で RED JP / 半分 / メダルタワー など
//     サファイア … BLUE JP の枚数をそのまま獲得
//     トパーズ   … すごろくの今のマスの枚数 × 倍率 + 30。倍率は右の円盤抽選

export const JEWELS = {
  pink: { big: false, color: '#ff2f9a', weight: 38 },
  yellow: { big: false, color: '#ffb400', weight: 30 },
  green: { big: false, color: '#00c45a', weight: 16 },
  purple: { big: false, color: '#7a22ff', weight: 12 },
  ruby: { big: true, color: '#ff0a2a', weight: 34, name: 'ルビー' },
  sapphire: { big: true, color: '#0a4dff', weight: 33, name: 'サファイア' },
  topaz: { big: true, color: '#ff8a00', weight: 33, name: 'トパーズ' },
};

// すごろくのマス。coins: 払い出し / push: ボーナスプッシュの回数
export const TRACK = [
  { coins: 3 }, { coins: 5 }, { coins: 4 }, { coins: 8 }, { push: 1 }, { coins: 10 },
  { coins: 5 }, { coins: 15 }, { push: 2 }, { coins: 20 }, { coins: 8 }, { coins: 40 },
];
export const KEYS_MAX = 7;
export const RED_START = 100, BLUE_START = 50;
const RED_MAX = 500, BLUE_MAX = 300;

const PINK = [
  { label: '3枚', w: 42, coins: 3 },
  { label: '🗝️', w: 26, key: 1 },
  { label: '8枚', w: 20, coins: 8 },
  { label: 'PUSH', w: 12, push: 1 },
];
const DICE = [
  { label: '+1', w: 40, step: 1 },
  { label: '+2', w: 26, step: 2 },
  { label: '💀', w: 16, skull: true },
  { label: '+3', w: 18, step: 3 },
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

function pick(list, rng) {
  let r = rng() * list.reduce((a, c) => a + c.w, 0);
  for (let i = 0; i < list.length; i++) if ((r -= list[i].w) < 0) return i;
  return list.length - 1;
}
export function pickJewel(big, rng = Math.random) {
  const ks = Object.keys(JEWELS).filter((k) => JEWELS[k].big === big);
  return ks[pick(ks.map((k) => ({ w: JEWELS[k].weight })), rng)];
}

// 保存データを読み込む（壊れた値は初期値に戻す）
export function newProgress(saved) {
  const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  return {
    red: num(saved?.red, RED_START, RED_MAX, RED_START),
    blue: num(saved?.blue, BLUE_START, BLUE_MAX, BLUE_START),
    keys: Math.floor(num(saved?.keys, 0, KEYS_MAX - 1, 0)),
    pos: Math.floor(num(saved?.pos, 0, TRACK.length - 1, 0)),
  };
}
// 持っているメダルと、まだ払い出していない当たりを読み込む（盤面は保存しない）。前の版のデータや壊れた値は初期値にする
export function newWallet(saved, startCredits) {
  const int = (v, d = 0, hi = 1e9) => (Number.isInteger(v) && v >= 0 && v <= hi ? v : d);
  const credits = int(saved?.credits, startCredits), w = saved?.pending;
  return {
    credits, won: int(saved?.won), over: saved?.over === true && credits === 0,
    pending: {
      lots: Array.isArray(w?.lots) ? w.lots.filter((k) => Object.hasOwn(JEWELS, k)) : [],
      coins: int(w?.coins, 0, 5000), push: int(w?.push, 0, 100), tower: int(w?.tower, 0, 100),
    },
  };
}
// メダルを1枚入れるごとにジャックポットが育つ
export function feedJackpot(p) {
  p.red = Math.min(RED_MAX, p.red + 0.15);
  p.blue = Math.min(BLUE_MAX, p.blue + 0.06);
}

// 抽選の台。null ならルーレットなしで即決まる
export function lotteryFor(kind) {
  if (kind === 'pink') return { title: 'ピンクルーレット', list: PINK };
  if (kind === 'yellow') return { title: 'キャラバンすごろく', list: DICE };
  if (kind === 'green') return { title: 'キャラバンすごろく 2倍', list: DICE };
  if (kind === 'ruby') return { title: 'RED JACKPOT CHANCE', list: RED, holes: RED_HOLES };
  if (kind === 'topaz') return { title: 'トパーズボーナス', list: TIMES, holes: TIMES_HOLES };
  return null;
}
export const drawLottery = (lot, rng = Math.random) => pick(lot.list, rng);

// 結果を p に反映し、払い出す内容を返す: { coins, push, tower, title, sub, big }
export function resolve(p, kind, cell) {
  const out = { coins: 0, push: 0, tower: 0, title: '', sub: '', big: false };
  const medals = (n) => { out.coins = n; out.title ||= `+${n} 枚`; };
  if (kind === 'purple') { out.push = 1; out.title = 'BONUS PUSH!'; return out; }
  if (kind === 'sapphire') {
    out.big = true; out.title = 'BLUE JACKPOT!'; medals(Math.floor(p.blue)); out.sub = `+${out.coins} 枚`;
    p.blue = BLUE_START;
    return out;
  }
  if (kind === 'topaz') {
    const base = TRACK[p.pos].coins || 10;
    out.big = true; out.title = 'TOPAZ BONUS!'; medals(base * cell.times + 30);
    out.sub = `${base}枚 ×${cell.times} ＋ 30枚`;
    p.pos = 0;
    return out;
  }
  if (cell.skull) { p.pos = 0; out.title = 'ふりだしへ…'; return out; }
  if (cell.step) {
    const x = kind === 'green' ? 2 : 1;
    // ゴールで止まる。ゴールにいる時は次の周に入る
    p.pos = p.pos === TRACK.length - 1 ? cell.step - 1 : Math.min(TRACK.length - 1, p.pos + cell.step);
    const sq = TRACK[p.pos];
    if (sq.push) { out.push = sq.push; out.title = `BONUS PUSH ×${out.push}`; }
    else medals(sq.coins * x);
    if (p.pos === TRACK.length - 1) { out.big = true; out.sub = out.title; out.title = 'GOAL!'; }
    return out;
  }
  if (cell.key) {
    p.keys++;
    out.title = `カギ ${p.keys} / ${KEYS_MAX}`;
    if (p.keys >= KEYS_MAX) { p.keys = 0; out.tower = 1; out.big = true; out.title = '宝の扉がひらいた!'; out.sub = 'メダルタワー出現'; }
    return out;
  }
  if (cell.jp) {
    out.big = true; out.title = cell.jp === 1 ? 'RED JACKPOT!!' : 'HALF JACKPOT!';
    medals(Math.floor(p.red * cell.jp)); out.sub = `+${out.coins} 枚`;
    if (cell.jp === 1) p.red = RED_START;
    return out;
  }
  if (cell.tower) { out.tower = 1; out.big = true; out.title = 'メダルタワー!'; return out; }
  if (cell.push) { out.push = cell.push; out.title = 'BONUS PUSH!'; return out; }
  medals(cell.coins);
  return out;
}
