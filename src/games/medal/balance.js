// 吐き出し率の自動調整。DOM / 物理に依存しない。
//
//   台ごとに、投入した枚数と手前に落として獲得した枚数を数え、吐き出し率（獲得 ÷ 投入）を TARGET に近づける。
//   率が低い時は luck が + になって当たりやすく、高い時は - になって当たりにくくなる。
//   luck で動くもの: さいころの目、ピンクルーレット、ごほうびのジュエルの色、円盤の穴の内訳、ボーナスプッシュの連チャン率。
//   メダルの動きは変えない。逃げ口（physics.js の drain）に落ちた分だけ、抽選で返す余地ができる。

export const TARGET = 0.95;  // 目標の吐き出し率
const WINDOW = 1000;         // 直近の何枚ぶんで率を見るか
const SPAN = 0.08;           // 目標からこれだけ外れたら、補正が最大になる
const FORCE = 4;             // 補正が最大の時、いちばん良い目の重みを何倍にするか（悪い目は逆数）

const num = (v, d) => (Number.isFinite(v) && v >= 0 && v <= 1e6 ? v : d);
// はじめは、目標どおりに WINDOW 枚遊んだことにしておく
export function newMeter(saved) {
  const paid = num(saved?.in, 0);
  return paid > 0 ? { in: paid, out: num(saved.out, paid * TARGET) } : { in: WINDOW, out: WINDOW * TARGET };
}
// 投入するたびに、古い分を少しずつ忘れる
export function countIn(m, n = 1) {
  const k = Math.max(0, 1 - n / WINDOW);
  m.in = m.in * k + n; m.out *= k;
}
export function countOut(m, n = 1) { m.out += n; }
export const payRate = (m) => m.out / m.in;
export const luckOf = (m) => Math.max(-1, Math.min(1, (TARGET - payRate(m)) / SPAN));

// 抽選の表の重みを luck で傾ける。g: その目の良さ（-1〜1、省くと 0）
export const tilt = (list, luck) => list.map((c) => ({ ...c, w: c.w * FORCE ** (luck * (c.g ?? 0)) }));
