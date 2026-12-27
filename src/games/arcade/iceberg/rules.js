// オーロラ氷山のルール。DOM / three に依存しない。
//
//   3段の氷山をボールが登る。各段の皿には穴（ポケット）が並び、UP に入ると上の段へ進む。
//   2段目の HOLD に入ったボールはその場に残り、次に UP した時に一緒に3段目へ挑む（最大4球）。
//   3段目の AURORA に入ると、空から降りてくる輪で「オーロララッシュ」。END に入るまで続く。
//   払い出しは、ボールごとの BET × 倍率。HOLD したボールは、打った時の BET を覚えている。
//
//   穴に入る確率は、皿の物理（table.js）から決まり、どの穴もほぼ同じ。全体の戻り率は「?」の倍率の重みで合わせる。
//   穴の数や倍率、重みを変えたら tools/iceberg-balance.mjs で測り直す

export const MAX_BET = 99, BALLS = 4, TORCHES = 3, GEMS = 8;
export const RUSH_MAX = 100, RUSH_DOUBLE = 10; // ラッシュは100連まで。10連目からは配当が2倍
export const GEM_PAY = 2;                     // ダイヤが8個たまると、ためた間の平均 BET × この倍率

// 穴の種類。up 上へ / out はずれ / gem ダイヤ抽選 / torch トーチ抽選 / pay 倍率 / q 「?」 / rush ラッシュへ / end ラッシュ終わり
const up = { t: 'up', label: 'UP' }, out = { t: 'out', label: 'OUT' }, gem = { t: 'gem', label: '💎' }, torch = { t: 'torch', label: '🔥' };
const pay = (x, more) => ({ t: 'pay', x, label: `×${x}`, ...more });
const q = (table) => ({ t: 'q', table, label: '×?' });

export const TIERS = [
  { id: 't1', holes: [up, torch, gem, torch, up, out, torch, up, gem, torch, torch, up, gem, torch, up, torch, gem, torch] },
  { id: 't2', holes: [up, pay(3, { hold: true }), pay(1), q('low'), pay(1), pay(3, { hold: true }), gem, q('low'), pay(1), pay(2, { hold: true })] },
  { id: 't3', holes: [{ t: 'rush', label: 'AURORA' }, pay(2), pay(3), q('low'), pay(2), pay(2), q('low'), pay(2)] },
  { id: 'rush', holes: [{ ...pay(4), t: 'end', label: 'END' }, pay(2), q('high'), pay(4), pay(2), q('high')] },
];

// 「?」の倍率と重み。low は氷山の中、high はラッシュ
export const Q = {
  low: [[1, 60], [2, 22], [3, 9], [4, 4], [5, 2], [7, 2], [10, 1]],
  high: [[2, 52], [3, 24], [4, 11], [5, 7], [7, 4], [10, 2]],
};
export const GEM_DRAW = [[0, 45], [1, 35], [2, 14], [3, 6]];
export const TORCH_DRAW = [['yellow', 28], ['green', 22], [null, 50]]; // null は、はずれ

export function draw(list, rnd = Math.random) {
  let r = rnd() * list.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of list) if ((r -= w) < 0) return v;
  return list[0][0];
}
