// オーロラ氷山のルール。DOM / three に依存しない。
//
//   3段の氷山をボールが登る。穴の数と並び、動きは、実際にある「氷山を登るメダルゲーム」の公式の遊び方と動画に合わせた。
//   1段目: 城のゲートが回り、ボールは手前のレールをゆらゆら。UP のゲートに入ると2段目へ。OUT でもトーチ抽選がある（gate.js）
//   2段目: 左右に傾く流氷。HOLD に入ったボールはその場に残り、次に UP した時に一緒に3段目へ挑む（最大4球）（floe.js）
//   3段目: 回る皿。AURORA に入ると、空から降りてくる輪で「オーロララッシュ」。END に入るまで続く（table.js）
//   払い出しは、ボールごとの BET × 倍率。HOLD したボールは、打った時の BET を覚えている。
//
//   穴に入る確率は物理から決まる。全体の戻り率は、抽選の重み（下の Q など。実物の値は公開されていないので推測）で合わせる。
//   穴の数や倍率、重み、物理を変えたら tools/iceberg-balance.mjs で測り直す

export const MAX_BET = 99, BALLS = 4, TORCHES = 3, GEMS = 8;
export const RUSH_MAX = 100, RUSH_DOUBLE = 10; // ラッシュは100連まで。10連目からは配当が2倍
export const GEM_PAY = 3;                     // ダイヤが8個たまると、ためた間の平均 BET × この倍率

// 穴の種類。up 上へ / torch はずれ + トーチ抽選 / gem ダイヤ抽選 / pay 倍率 / q 「?」 / rush ラッシュへ / end ラッシュ終わり
const up = { t: 'up', label: 'UP' }, gem = { t: 'gem', label: '💎' }, torch = { t: 'torch', label: 'OUT' };
const pay = (x, more) => ({ t: 'pay', x, label: `×${x}`, ...more });
const q = (table) => ({ t: 'q', table, label: '×?' });
const at = (x, side, h) => ({ ...h, spot: { x, side } }); // 2段目の場所。side は 1 が手前の列、-1 が奥の列

export const TIERS = [
  { id: 't1', holes: Array.from({ length: 3 }, () => [up, torch, gem, up, torch, torch]).flat() },
  // 手前は左から ×3 ×? ×2 ×1 ×3、奥は左から ×2 ×1 UP 💎 ×?。HOLD の番号は、前の版で保存したボールがそのまま残るようにしてある
  { id: 't2', holes: [
    at(0, -1, up), at(-3.6, 1, pay(3, { hold: true })), at(1.8, 1, pay(1)), at(-1.8, 1, q('low')), at(-1.65, -1, pay(1)),
    at(3.6, 1, pay(3, { hold: true })), at(1.65, -1, gem), at(3.3, -1, q('low')), at(-3.3, -1, pay(2)), at(0, 1, pay(2, { hold: true })),
  ] },
  { id: 't3', holes: [{ t: 'rush', label: 'AURORA' }, pay(3), q('low'), pay(2), pay(3), pay(2), q('low'), pay(3)] },
  { id: 'rush', holes: [{ ...pay(6), t: 'end', label: 'END' }, pay(2), q('high'), pay(4), pay(2), q('high')] },
];

// 「?」の倍率と重み。low は氷山の中、high はラッシュ
export const Q = {
  low: [[1, 42], [2, 28], [3, 13], [4, 6], [5, 5], [7, 3], [10, 3]],
  high: [[2, 44], [3, 26], [4, 13], [5, 8], [7, 5], [10, 4]],
};
export const GEM_DRAW = [[0, 40], [1, 36], [2, 16], [3, 8]];
export const TORCH_DRAW = [['yellow', 28], ['green', 22], [null, 50]]; // null は、はずれ

export function draw(list, rnd = Math.random) {
  let r = rnd() * list.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of list) if ((r -= w) < 0) return v;
  return list[0][0];
}
