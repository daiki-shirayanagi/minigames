// オーロラ氷山の戻り率を測る。
//   node tools/iceberg-balance.mjs [球数] [real]
//   ふだんは、段ごとに物理で転がして穴に入る割合を先に測り、その割合で速く回す。real を付けると、全部を物理で転がす（遅い）。
//   1段目は、でたらめに打った時と、いちばん UP に入りやすい瞬間だけを狙った時の両方を出す
import { createIceberg, START } from '../src/games/arcade/iceberg/game.js';
import { createTable } from '../src/games/arcade/iceberg/table.js';
import { createGate } from '../src/games/arcade/iceberg/gate.js';
import { createFloe } from '../src/games/arcade/iceberg/floe.js';
import { TIERS } from '../src/games/arcade/iceberg/rules.js';

const N = +process.argv[2] || 5e5, real = process.argv[3] === 'real';
const HOLES = Object.fromEntries(TIERS.map((t) => [t.id, t.holes]));
const roll = (T, ...go) => { T.launch({}, ...go); for (;;) { const f = T.step(1 / 60); if (f.length) return f[0][1]; } };
const share = (n, count, one) => { const c = Array(count).fill(0); for (let i = 0; i < n; i++) c[one()] += 1 / n; return c; };
const idle = (T, sec) => { for (let t = 0; t < sec; t += 1 / 30) T.step(1 / 30); };

// ---------- 段ごとの割合 ----------
const P = {}, seen = {};
{
  const G = createGate(HOLES.t1);
  P.t1 = share(6000, 18, () => { idle(G, Math.random() * 9); return roll(G); });
  // 狙い打ち: ゲート3つ分（UP から次の UP まで）を12に分け、どの瞬間に打つと入りやすいか
  const phase = () => { const v = ((G.angle - Math.PI / 2) / (Math.PI * 2)) * 6; return v - Math.floor(v); };
  const aim = Array.from({ length: 12 }, (_, k) => share(500, 18, () => { idle(G, Math.random() * 4); while (Math.floor(phase() * 12) !== k) G.step(1 / 60); return roll(G); }));
  const rate = (p) => p.reduce((s, v, i) => s + (HOLES.t1[i].t === 'up' ? v : 0), 0);
  P.aim = aim.sort((a, b) => rate(b) - rate(a))[0];
  console.log(`1段目の UP  でたらめ ${(rate(P.t1) * 100).toFixed(1)}%  狙い打ち ${(rate(P.aim) * 100).toFixed(1)}%`);
}
for (const id of ['t3', 'rush']) { const T = createTable(id, HOLES[id].length); P[id] = share(6000, HOLES[id].length, () => roll(T, START[id], id === 't3' ? -1 : 1)); }
const holds = HOLES.t2.flatMap((h, i) => (h.hold ? [i] : [])), key = (set) => holds.filter((i) => set.has(i)).join();
P.t2 = {};
for (let m = 0; m < 8; m++) {
  const F = createFloe(HOLES.t2); holds.forEach((h, k) => { if (m & (1 << k)) F.plugged.add(h); });
  P.t2[key(F.plugged)] = share(4000, 10, () => { F.step(Math.random() * 0.1); return roll(F); });
  if (!m || m === 7) console.log(`2段目 HOLD ${m ? 3 : 0}球  ${P.t2[key(F.plugged)].map((v, i) => `${HOLES.t2[i].label}${HOLES.t2[i].hold ? 'H' : ''} ${(v * 100).toFixed(1)}`).join('  ')}`);
}
const pick = (p) => { let r = Math.random(); for (let i = 0; i < p.length; i++) if ((r -= p[i]) < 0) return i; return p.indexOf(Math.max(...p)); };
const quick = (aimed) => (id) => {
  const T = { plugged: new Set(), balls: [], launch: (b) => T.balls.push(b), step: () => {
    const fell = T.balls.map((b) => [b, pick(id === 't2' ? P.t2[key(T.plugged)] : P[id === 't1' && aimed ? 'aim' : id])]);
    T.balls = []; return fell;
  } };
  return T;
};

// ---------- 通しで回す ----------
function play(name, n, tables) {
  const by = { t1: 0, t2: 0, t3: 0, rush: 0, gems: 0 }, chain = [], wins = [];
  let where = '', climbs = 0, out = 0, hit = 0, sec = 0;
  const g = createIceberg({ ...(tables ? { tables } : {}), on(ev, d) {
    if (ev === 'fall') where = d.id;
    if (ev === 'climb' && d.from === 't2') climbs++;
    if (ev === 'win') by[d.kind === 'gems' ? 'gems' : where] += d.n;
    if (ev === 'rushEnd') { chain.push(d.n); wins.push(d.win); }
  } });
  const dt = tables ? 0.5 : 1 / 60;
  for (let i = 0; i < n; i++) {
    if (!tables) for (let t = Math.random() * 3; t > 0; t -= dt) g.update(dt);
    g.fire(1);
    while (g.stage) { g.update(dt); sec += dt; }
    out += g.won; if (g.won) hit++;
  }
  const pct = (v) => `${((v / n) * 100).toFixed(1)}%`, avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  console.log(`\n[${name}] 戻り率 ${pct(out)}（${Object.entries(by).map(([k, v]) => `${k} ${pct(v)}`).join(' / ')}）  当たり ${pct(hit)}${tables ? '' : `  1球 ${(sec / n).toFixed(1)}秒`}`);
  console.log(`3段目 ${(n / climbs).toFixed(0)}球に1回。ラッシュ ${(n / chain.length).toFixed(0)}球に1回、平均 ${avg(chain).toFixed(1)}連 ×${avg(wins).toFixed(1)}、最高 ${chain.reduce((a, b) => Math.max(a, b), 0)}連 ×${wins.reduce((a, b) => Math.max(a, b), 0)}`);
}
if (real) play('物理で通し', Math.min(N, 20000));
else { play('でたらめ打ち', N, quick(false)); play('狙い打ち', N, quick(true)); }
