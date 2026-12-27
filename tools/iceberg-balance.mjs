// オーロラ氷山の戻り率を測る。
//   node tools/iceberg-balance.mjs [球数] [real]
//   ふだんは「どの穴も同じ確率」とみなして速く測る。real を付けると、皿の物理で転がして測る（遅い）
import { createIceberg } from '../src/games/arcade/iceberg/game.js';

const N = +process.argv[2] || 1e6, real = process.argv[3] === 'real';
// 物理の代わりに、空いている穴を等しい確率で選ぶ皿
const quick = (id, count) => {
  const T = { plugged: new Set(), balls: [], launch: (b) => T.balls.push(b), step: () => {
    const fell = T.balls.map((b) => { let i; do i = Math.floor(Math.random() * count); while (T.plugged.has(i)); return [b, i]; });
    T.balls = []; return fell;
  } };
  return T;
};
const by = { t1: 0, t2: 0, t3: 0, rush: 0, gems: 0 }, seen = {}, chain = [], wins = [];
let where = '';
const g = createIceberg({ ...(real ? {} : { table: quick }), on(name, d) {
  if (name === 'fall') { where = d.id; if (!d.back) { seen[d.id] ??= Array(g.HOLES[d.id].length).fill(0); seen[d.id][d.i]++; } }
  if (name === 'win') by[d.kind === 'gems' ? 'gems' : where] += d.n;
  if (name === 'rushEnd') { chain.push(d.n); wins.push(d.win); }
} });
let out = 0, hit = 0, sec = 0;
for (let i = 0; i < N; i++) {
  g.fire(1);
  while (g.stage) { g.update(real ? 1 / 60 : 0.5); sec += real ? 1 / 60 : 0; }
  out += g.won; if (g.won) hit++;
}
const pct = (v) => `${((v / N) * 100).toFixed(1)}%`;
console.log(`戻り率 ${pct(out)}（${Object.entries(by).map(([k, v]) => `${k} ${pct(v)}`).join(' / ')}）  当たり ${pct(hit)}${real ? `  1球 ${(sec / N).toFixed(1)}秒` : ''}`);
const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
console.log(`ラッシュ ${(N / chain.length).toFixed(0)}球に1回、平均 ${avg(chain).toFixed(1)}連 ×${avg(wins).toFixed(1)}、最高 ${chain.reduce((a, b) => Math.max(a, b), 0)}連 ×${wins.reduce((a, b) => Math.max(a, b), 0)}`);
if (real) for (const [id, c] of Object.entries(seen)) console.log(id, c.map((v) => (v / c.reduce((a, b) => a + b, 0) * c.length).toFixed(2)).join(' '));
