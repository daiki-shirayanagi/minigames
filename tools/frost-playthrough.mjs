// 極寒キャンプ: 新しいセーブから最後（エンドロール）まで自動で遊んで、章ごとの時間・資材の不足/余りを数える
//
// 使い方:
//   npm run build && node tools/frost-playthrough.mjs [最大の時間(時間)=40] [乱数の種=1]
//
// プレイヤー役は tools/frost-bot.js。クエストの矢印を追い、建設マスへは資材置き場から材料を運び、
// 足りない資材は自分で集める（そのあいだを「不足で待った時間」として数える）。村では余った資材で建物・装備を上げる。
// 結果: 章ごとの所要時間（ゲーム内の時間）、不足で待った時間（資材別）、章の終わりの在庫、長くかかったクエスト、
// 気絶・ワープ（自動プレイが進めなかった所）・エラー。JSON は /tmp/frost-playthrough.json にも書く。
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { preview } from 'vite';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MAX_H = +process.argv[2] || 40;
const SEED = +process.argv[3] || 1;
const PORT = 4183 + (SEED % 10);
const server = await preview({ root: ROOT, preview: { port: PORT, strictPort: true } });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await browser.newPage({ viewport: { width: 400, height: 300 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
// 乱数を固定（ゲームは Math.random を使う）
await pg.addInitScript((seed) => { let s = seed * 2654435761 % 2147483647 || 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; localStorage.removeItem('frost-camp-v1'); }, SEED);
await pg.goto(`http://localhost:${PORT}/#/frost-camp`);
await pg.waitForFunction(() => window.__frost);
await pg.addScriptTag({ path: fileURLToPath(new URL('./frost-bot.js', import.meta.url)) });
await pg.evaluate((TRACE) => {
  const e = window.__frost, d = e.debug;
  e.start();
  window.__traceQ = TRACE;
  window.__b = window.__frostBot(e);
  window.__rec = { ch: [], last: 1, chT: 0, built: {}, have: {} };
}, process.env.TRACE ? +process.env.TRACE : null);
const t0 = Date.now();
let done = false, simT = 0;
while (!done) {
  const r = await pg.evaluate(() => {
    const e = window.__frost, d = e.debug, b = window.__b, S = d.S, rec = window.__rec, B = d.bot;
    for (let i = 0; i < 4000; i++) {
      b.tick(0.05); d.step(0.05);
      const c = S.q >= d.quests.length ? 11 : B.chOf(S.q);
      if (c !== rec.last) {
        const TY = ['wood', 'coal', 'meat', 'iron', 'crystal', 'obsidian', 'gear', 'star'];
        const have = {}; for (const t of TY) have[t] = S.stock[t] + d.player.carrier.count(t);
        const spent = {};
        const costAt = (p, n) => p.kind === 'up' ? B.UPS[p.up].cost(n) : p.kind === 'vtool' ? B.VTOOLS[p.vt].cost[n - 1] : p.levels ? p.levels[n - 1] : null;
        for (const p of d.pads) for (let n = (rec.built[p.id] || 0) + 1; n <= (S.built[p.id] || 0); n++) { const c = costAt(p, n) || {}; for (const t of TY) if (c[t]) spent[t] = (spent[t] || 0) + c[t]; }
        const inc = {}; for (const t of TY) inc[t] = have[t] - (rec.have[t] || 0) + (spent[t] || 0);
        rec.ch.push({ ch: rec.last, t: b.st.t - rec.chT, day: S.day, stock: have, spent, inc, block: { ...b.st.block }, pop: S.pop, flv: B.flv(), faints: S.faints || 0, warps: b.st.warps.length, built: { ...S.built } });
        rec.built = { ...S.built }; rec.have = have;
        rec.last = c; rec.chT = b.st.t; b.st.block = {};
      }
      if (S.q >= d.quests.length) { rec.endT = (rec.endT || 0) + 0.05; if (rec.endT > 40) break; }
      if (i % 100 === 0) {
        const P = d.player;
        (window.__trace ||= []).push(`${Math.round(b.st.t)} q${S.q} ${b.st.act} p(${P.x.toFixed(1)},${P.z.toFixed(1)}) w${P.warmth.toFixed(0)} hp${P.hp.toFixed(1)} carry${JSON.stringify(Object.fromEntries(["wood","coal","meat","iron","crystal","obsidian","gear","star"].map((t) => [t, P.carrier.count(t)]).filter((x) => x[1])))} in${S.ironIn} dump${P.dump}`);
        if (window.__trace.length > 80) window.__trace.shift();
        if (window.__traceQ != null && S.q >= window.__traceQ && !window.__tq0) window.__tq0 = b.st.t;
        if (window.__tq0 && b.st.t - window.__tq0 > 400) { window.__traceDone = true; break; }
      }
    }
    const q = d.quests[S.q];
    return { t: b.st.t, q: S.q, qt: q ? q.t : 'END', act: b.st.act, ended: !!S.ended, day: S.day, stock: { ...S.stock }, qAge: b.st.t - b.st.qStart, pop: S.pop, flv: B.flv(), fuel: Math.round(S.fuel) };
  });
  simT = r.t;
  if (Math.round(simT) % 1200 < 200) console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${(simT / 60).toFixed(0)}分 day${r.day} q${r.q} ${r.qt} | ${r.act} | pop${r.pop} flv${r.flv} fuel${r.fuel} | ${Object.entries(r.stock).map(([k, v]) => k[0] + k[1] + v).join(' ')}`);
  if (r.q >= 144 && await pg.evaluate(() => window.__rec.endT > 40)) {
    // エンドロールの「旅のまとめを見る」ボタンと同じ
    const fin = await pg.evaluate(() => { const e = window.__frost; e.endCredits(); const sm = e.summary(); return { ended: !!e.debug.S.ended, spring: sm.spring, day: sm.day, chDay: sm.chDay }; });
    console.log('エンディング:', JSON.stringify(fin));
    done = true;
  }
  else if (r.ended) done = true;
  else if (await pg.evaluate(() => window.__traceDone)) { console.log((await pg.evaluate(() => window.__trace)).join('\n')); done = true; }
  else if (simT > MAX_H * 3600) { console.log('時間切れ'); done = true; }
  else if (r.qAge > 3 * 3600) { console.log('クエストが3時間進まない: q' + r.q + ' ' + r.qt + ' / ' + r.act); console.log((await pg.evaluate(() => window.__trace)).join('\n')); done = true; }
}
const out = await pg.evaluate(() => {
  const b = window.__b, d = window.__frost.debug;
  return { rec: window.__rec.ch, qTimes: b.st.qTimes, warps: b.st.warps, blockQ: b.st.blockQ, stuck: d.stuckLog.slice(), q: d.S.q, ended: !!d.S.ended, me: d.S.me, faints: d.S.faints || 0, totalT: b.st.t, selfFuel: b.st.selfFuel || 0, stoker: d.S.built.stoker || 0, titles: d.quests.map((q) => q.t) };
});
out.errs = errs;
writeFileSync(`/tmp/frost-playthrough-${SEED}.json`, JSON.stringify(out, null, 1));
const RES = ['wood', 'coal', 'meat', 'iron', 'crystal', 'obsidian', 'gear', 'star'];
const IC = { wood: '木', coal: '炭', meat: '肉', iron: '鉄', crystal: '晶', obsidian: '黒', gear: '歯', star: '星' };
console.log('\n章 | 所要(分) | 日 | 不足で待った(分) | 章末の在庫 | 人 | かまど');
for (const c of out.rec) {
  const bl = RES.filter((t) => c.block[t] > 30).map((t) => `${IC[t]}${(c.block[t] / 60).toFixed(0)}`).join(' ') || '-';
  console.log(`${c.ch} | ${(c.t / 60).toFixed(0)} | ${c.day} | ${bl} | ${RES.map((t) => `${IC[t]}${c.stock[t]}`).join(' ')} | ${c.pop} | ${c.flv}`);
}
console.log('\n章ごとの 入った量 / 使った量（建物・装備）');
for (const c of out.rec) console.log(`${c.ch} | ${RES.filter((t) => c.inc[t] || c.spent[t]).map((t) => `${IC[t]}${c.inc[t]}/${c.spent[t] || 0}`).join(' ')}`);
console.log('\n長くかかったクエスト (>15分):');
for (const q of out.qTimes) if (q.t > 900) console.log(`  q${q.q} ${(q.t / 60).toFixed(0)}分 ${out.titles[q.q]}`);
console.log('ワープ', out.warps.length, JSON.stringify(out.warps.slice(0, 15)));
console.log('働き手の近道', out.stuck.length, '気絶', out.faints, 'エラー', errs.length, errs.slice(0, 5));
console.log('火夫小屋', 'Lv' + out.stoker, '火夫がいるのに自分でくべた時間', (out.selfFuel / 60).toFixed(1), '分');
console.log('合計', (out.totalT / 3600).toFixed(1), '時間', out.ended ? 'エンディング到達' : '未到達 q' + out.q);
await browser.close(); server.close();
