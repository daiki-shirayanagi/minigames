// ひだまりカフェ: 自動プレイでバランスを見る（node tools/cafe-bot.mjs [日数] [1タップの秒数]）
// ゲームのヒントと同じ advise() に従ってタップし、買える物は棚の先頭から買う。
import * as G from '../src/games/cafe/engine.js';

const DAYS = +process.argv[2] || 14;
const REACT = +process.argv[3] || 0.8; // 人がタップする間隔（秒）
const S = G.newState();
const dt = 0.05;
let cool = 0, idle = 0, taps = 0;
const bought = [];
const rows = [];
while (S.day <= DAYS) {
  if (S.phase === 'closed') {
    rows.push({ day: S.day, sales: S.dayStats.sales, served: S.dayStats.served, lost: S.dayStats.lost, coins: S.coins, lvl: G.storeLevel(S), deco: G.lv(S, 'deco') });
    // 閉店後にまとめて買う
    for (;;) { const it = G.shopList(S).find((x) => S.coins >= x.price); if (!it) break; G.buy(S, it.id); bought.push(`D${S.day} ${it.name}${it.max ? 'Lv' + G.lv(S, it.id) : ''}`); }
    G.nextDay(S);
    continue;
  }
  G.tick(S, dt);
  cool -= dt;
  if (cool <= 0) {
    // 営業中も、メニュー以外の安い物は買う
    const it = G.shopList(S).find((x) => S.coins >= x.price + 300);
    if (it) { G.buy(S, it.id); bought.push(`D${S.day} ${G.clockText(S)} ${it.name}${it.max ? 'Lv' + G.lv(S, it.id) : ''}`); }
    const a = G.advise(S);
    if (a) {
      taps++;
      if (a.t === 'st') G.tap(S, a.id); else if (a.t === 'cust') G.serve(S, a.cid); else if (a.t === 'dump') G.dumpServer(S); else G.trash(S);
      cool = REACT;
    } else { idle += dt; cool = 0.1; }
  }
}
console.table(rows);
console.log(bought.join('\n'));
console.log(`taps=${taps} idle=${idle.toFixed(0)}s served=${S.served} lost=${S.lost}`);
