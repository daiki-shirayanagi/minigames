// 吐き出し率の自動調整。DOM / 物理に依存しない。
//
//   台ごとに、投入した枚数と獲得した枚数を数え、吐き出し率（獲得 ÷ 投入）を TARGET に近づける。
//   台の上のメダルが増えた分も、これから落ちる物として獲得に数える。台にメダルがたまるだけの遊び始めを
//   「出ていない」と数えたり、降らせたごほうびが落ちるまでの間に当たりを重ねたりしないため。
//   率が低い時は luck が + になって当たりやすく、高い時は - になって当たりにくくなる。
//   luck で動くもの: さいころの目、ピンクルーレット、ごほうびのジュエルの色、円盤の穴の内訳、すごろくのミニゲームの難しさと倍率。ボーナスプッシュの連チャン率は動かさない。
//   メダルの動きは変えない。横穴（physics.js の hole）に落ちた分だけ、抽選で返す余地ができる。

export const TARGET = 0.95;  // 目標の吐き出し率
const WINDOW = 1000;         // 直近の何枚ぶんで率を見るか
const SPAN = 0.08;           // 目標からこれだけ外れたら、補正が最大になる
const MAX_UP = 0.4;          // 当たりやすくする側の補正の上限。当たりが続きすぎないように、辛くする側より弱くする
const FORCE = 4;             // 補正が最大の時、いちばん良い目の重みを何倍にするか（悪い目は逆数）

const num = (v, d) => (Number.isFinite(v) && v >= 0 && v <= 1e6 ? v : d);
// はじめは、目標どおりに WINDOW 枚遊んだことにしておく
export function newMeter(saved) {
  const paid = num(saved?.in, 0);
  // board: 前に数えた時の、台の上の枚数。記録がない前の版のデータは、数え方が違うので始めからにする
  return paid > 0 && Number.isInteger(saved.board) ? { in: paid, out: num(saved.out, paid * TARGET), board: saved.board } : { in: WINDOW, out: WINDOW * TARGET, board: null };
}
// 投入するたびに、古い分を少しずつ忘れる
export function countIn(m, n = 1) {
  const k = Math.max(0, 1 - n / WINDOW);
  m.in = m.in * k + n; m.out *= k;
}
export function countOut(m, n = 1) { m.out += n; }
// 台の上の枚数の変化を数える。投入や、降ってきたごほうびで増え、獲得や横穴で減る
export function countBoard(m, n) { if (m.board !== null) m.out += n - m.board; m.board = n; }
export const payRate = (m) => m.out / m.in;
export const luckOf = (m) => Math.max(-1, Math.min(MAX_UP, (TARGET - payRate(m)) / SPAN));

// 抽選の表の重みを luck で傾ける。g: その目の良さ（-1〜1、省くと 0）
export const tilt = (list, luck) => list.map((c) => ({ ...c, w: c.w * FORCE ** (luck * (c.g ?? 0)) }));
