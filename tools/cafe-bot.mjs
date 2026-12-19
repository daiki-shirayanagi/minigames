// ひだまりカフェ: 自動プレイでバランスを見る（node tools/cafe-bot.mjs [日数] [1ドラッグの秒数]）
// ゲームのヒントと同じ advise() に従ってドラッグし、買える物は棚の先頭から買う。
import * as G from '../src/games/cafe/engine.js';

const DAYS = +process.argv[2] || 14;
const REACT = +process.argv[3] || 1.2; // 1回ドラッグするのにかかる秒数
const S = G.newState();
const dt = 0.05;
let cool = 0, idle = 0, drags = 0, fails = 0, holding = null;
const bought = [];
const rows = [];
const failMsg = {};
while (S.day <= DAYS) {
  if (S.phase === 'closed') {
    rows.push({ day: S.day, sales: S.dayStats.sales, served: S.dayStats.served, lost: S.dayStats.lost, coins: S.coins, lvl: G.storeLevel(S), deco: G.lv(S, 'deco') });
    for (;;) { const it = G.shopList(S).find((x) => S.coins >= x.price); if (!it) break; G.buy(S, it.id); bought.push(`D${S.day} 閉店後 ${it.name}${it.max ? 'Lv' + G.lv(S, it.id) : ''}`); }
    G.nextDay(S);
    continue;
  }
  G.tick(S, dt);
  if (holding) {
    // 持ったまま: ケトルはドリッパーへ / サーバーはカップへ
    const a = holding;
    let go = false;
    if (a.from === 'kettle') { const b = G.advise(S); go = !!b && b.from === 'kettle' && G.pour(S, dt).ok; }
    else if (G.isSrv(a.from)) go = !G.pourCup(S, dt, +a.to.slice(5), undefined, a.from).done && ['cup', 'glassIce'].includes(S.slots[+a.to.slice(5)]);
    if (go) continue;
    holding = null; S.dragKettle = false; cool = 0.4;
  }
  cool -= dt;
  if (cool <= 0) {
    const it = G.shopList(S).find((x) => S.coins >= x.price + 300);
    if (it) { G.buy(S, it.id); bought.push(`D${S.day} ${G.clockText(S)} ${it.name}${it.max ? 'Lv' + G.lv(S, it.id) : ''}`); }
    const a = G.advise(S);
    if (a) {
      drags++;
      if (a.hold) { holding = a; if (a.from === 'kettle') S.dragKettle = true; }
      else {
        const r = G.drop(S, a.from, a.to);
        if (!r.ok) { fails++; const k = `${a.from}->${a.to}: ${r.msg}`; failMsg[k] = (failMsg[k] || 0) + 1; }
      }
      cool = REACT;
    } else { idle += dt; cool = 0.1; }
  }
}
console.table(rows);
console.log(bought.join('\n'));
console.log(`drags=${drags} fails=${fails} idle=${idle.toFixed(0)}s served=${S.served} lost=${S.lost}`);
if (fails) console.log(failMsg);
