// ひだまりカフェ: 物語を最初から最後まで自動で遊び、日数とお金のバランスを見る
// node tools/cafe-bot.mjs [1回の操作にかかる秒数] [sp=特注で満点を取る割合] [osu=洋食屋のおすすめ（hamb・omu・napo・stew。書かなければ、前の営業日と違う料理）] [-v 毎日の表も出す]
// ゲームのヒントと同じ advise() に従って操作し、目標の物を先に、あとは安い物から買う
import * as W0 from '../src/games/cafe/story.js';
import * as G from '../src/games/cafe/engine.js';
import * as C from '../src/games/cafe/shops/core.js';
import * as F from '../src/games/cafe/shops/flower.js';
import { SCENE_IDS } from '../src/games/cafe/script.js';
import { memories } from '../src/games/cafe/memory.js';
import { tellOf } from '../src/games/cafe/memoryText.js';

const REACT = +process.argv[2] || 1.4, VERB = process.argv.includes('-v');
const SP = +(process.argv.find((x) => x.startsWith('sp='))?.slice(3) ?? 0.5); // 花屋の特注で満点を取る割合（残りは、小花とグリーンを忘れる）
const dt = 0.05, fails = {}, seen = [];
const fail = (k) => (fails[k] = (fails[k] || 0) + 1);

function shopping(W, S, id, keep) {
  const g = W0.goalOf(W), A = W0.grow(id);
  for (let i = 0; i < 40; i++) {
    const list = A.list(S).filter((x) => !x.locked);
    const goalIds = (g?.parts || []).filter((p) => !p.ok && p.buy && p.shop === id).map((p) => p.buy);
    let it = list.find((x) => goalIds.includes(x.id));
    // 目標の物がまだ買えないなら、その前に要る物
    if (!it && goalIds.length) { const all = A.list(S); const need = all.find((x) => goalIds.includes(x.id))?.after || []; it = list.find((x) => need.includes(x.id)); }
    if (!it) {
      if (goalIds.length) return;
      const next = W0.BEATS[W.beat + 1]?.pay || 0, save = g?.pay || (next && !W.managed[id] ? next * 0.3 : 0);
      if (g?.pay) return;
      it = [...list].sort((a, b) => a.price - b.price).find((x) => S.coins - x.price >= save);
    }
    if (!it || S.coins < it.price + keep) return;
    const r = A.buy(S, it.id); if (!r.ok) return;
  }
}
function cafeDay(S, W) {
  let cool = 0, hold = null;
  for (let n = 0; S.phase === 'open' && n < 20000; n++) {
    G.tick(S, dt);
    if (hold) {
      let go;
      if (hold.from === 'kettle') { const b = G.advise(S); go = !!b && b.from === 'kettle' && G.pour(S, dt).ok; }
      else go = !G.pourCup(S, dt, +hold.to.slice(5), undefined, hold.from).done && ['cup', 'glassIce'].includes(S.slots[+hold.to.slice(5)]);
      if (go) continue;
      hold = null; S.dragKettle = false; cool = 0.4;
    }
    if ((cool -= dt) > 0) continue;
    const a = G.advise(S);
    if (!a) { cool = 0.1; continue; }
    if (a.hold) { hold = a; if (a.from === 'kettle') S.dragKettle = true; }
    else { const r = G.drop(S, a.from, a.to); if (!r.ok) fail(`cafe ${a.from}->${a.to} ${r.msg}`); }
    cool = REACT;
  }
}
const OSU = process.argv.find((x) => x.startsWith('osu='))?.slice(4);
function miniDay(D, S) {
  if (D.askSpecial?.(S)) { const l = D.specials(S), o = l.filter((x) => !x.again); D.pickSpecial(S, (l.find((x) => x.k === OSU) || o[Math.floor(Math.random() * o.length)]).k); }
  let cool = 0, hold = null, think = D.id === 'book' ? 2.5 : 0; // 言葉を読む時間
  for (let n = 0; S.phase === 'open' && n < 20000; n++) {
    C.tick(D, S, dt);
    D.view(S);
    if (hold) { if (D.hold(S, dt, hold.from, hold.to, () => {}) && D.advise(S)?.hold) continue; hold = null; cool = 0.4; } // 手を止める合図（洋食屋のタネ）が出たら放す
    if ((cool -= dt) > 0) continue;
    const a = D.advise(S);
    if (!a) { cool = 0.1; continue; }
    if (a.hold) hold = a;
    else if (a.tap?.startsWith('cust:') && D.id === 'flower') { // 特注: 時計は止まっている
      const c = S.cust.find((x) => x.id === D.tap(S, a.tap, () => {}).special), B = F.best(S, c);
      if (!B) { fail('flower 特注が解けない'); F.decline(c); continue; }
      if (Math.random() >= SP) B.items = B.items.filter(([f]) => !['kasumi', 'stat', 'euca'].includes(f));
      const r = F.finish(S, c, B, () => {}); sps.push(r.total);
    } else { const r = a.tap ? D.tap(S, a.tap, () => {}) : C.drop(D, S, a.from, a.to); if (!r?.ok) fail(`${D.id} ${a.tap || a.from + '->' + a.to} ${r?.msg}`); }
    cool = a.tap ? REACT * 0.6 : REACT + think;
  }
}

const sps = [];
const W = W0.newWorld(), rows = [], chap = {};
let guard = 0;
while (W.phase !== 'credits' && guard++ < 2000) {
  if (W.queue.length) { seen.push(W.queue[0]); W0.sceneDone(W); continue; }
  if (W.phase === 'morning') {
    if (W.chat != null) W0.chatDone(W);
    if (W0.payGoal(W)) { chap[`${W.ch}章 ${W0.BEATS[W.beat - 1].title}`] = W.day; continue; }
    const g = W0.goalOf(W);
    let id = g?.shop || Object.keys(W.shops).filter((x) => W0.canWork(W, x)).sort((a, b) => (W.avg[b] || 0) - (W.avg[a] || 0))[0];
    W0.startWork(W, id);
    const S = W.shops[id];
    if (id === 'cafe') cafeDay(S, W); else miniDay(W0.DEFS[id], S);
    const r = W0.endWork(W);
    shopping(W, S, id, 0); W.coins = S.coins;
    // 目標がほかの店の買い物なら、そこも
    for (const p of W0.goalOf(W)?.parts || []) if (p.buy && !p.ok && p.shop !== id) { const T = W.shops[p.shop]; T.coins = W.coins; shopping(W, T, p.shop, 0); W.coins = T.coins; }
    rows.push({ day: W.day, ch: W.ch, beat: W0.beatOf(W)?.title || '-', shop: id, sales: r.sales, served: r.served, lost: r.lost, love: r.love ?? '', waste: r.waste ?? '', sp: r.spYen ?? '', income: r.income.reduce((a, x) => a + x.yen, 0), coins: W.coins, own: W0.grow(id).level(S) + '/' + W0.grow(id).total });
    const b = W.beat; W0.toNight(W); if (W.beat > b) chap[`${W0.BEATS[b].ch}章 ${W0.BEATS[b].title}`] = W.day;
    continue;
  }
  if (W.phase === 'night') { W0.toMorning(W); JSON.parse(JSON.stringify(W)); continue; }
  if (W.phase === 'finale') {
    const S = G.finaleState([{}, {}]); let t = 0; cafeDay(S, W);
    console.log('finale', S.phase, S.served - 9); W0.finaleDone(W); continue;
  }
  break;
}
if (VERB) console.table(rows);
if (VERB) console.table(chap);
const byCh = {}; for (const r of rows) byCh[r.ch] = (byCh[r.ch] || 0) + 1;
console.log('章ごとの営業日数', byCh, '合計', rows.length, '目安 14/17/15/18/15/13 = 92');
console.log('思い出', memories(W).length, '件'); if (VERB) for (const m of memories(W)) { const t = tellOf(m); console.log(` ${t.when} ${t.titles.join(' / ')} | ${[...t.quote, ...t.body, t.thanks].filter(Boolean).join(' | ')}`); }
if (process.env.SAVE) (await import('node:fs')).writeFileSync(process.env.SAVE, JSON.stringify(W));
console.log('花屋の特注', sps.length, '件', sps.join(' '));
console.log('残りの場面', SCENE_IDS.filter((s) => !seen.includes(s)), 'phase', W.phase, 'coins', W.coins);
if (Object.keys(fails).length) console.log('できなかった操作', fails);
