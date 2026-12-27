// オーロラ氷山の進行。DOM / three に依存しない。
//   on(name, data) で画面と音に知らせる。枚数の増減は win で知らせ、持っているメダルは呼ぶ側が管理する
import { createTable } from './table.js';
import { createGate } from './gate.js';
import { createFloe } from './floe.js';
import { TIERS, Q, GEM_DRAW, TORCH_DRAW, TORCHES, GEMS, GEM_PAY, MAX_BET, BALLS, RUSH_MAX, RUSH_DOUBLE, draw } from './rules.js';

const HOLES = Object.fromEntries(TIERS.map((t) => [t.id, t.holes]));
export const START = { t3: Math.PI * 0.25, rush: Math.PI * 0.5 }; // ボールが皿に出てくる向き
export const CLIMB = { t1: 4, t2: 5.6 };  // UP の演出の秒数
const HURRY = 5;                          // 演出を飛ばす時の早送り
const STAGGER = 0.55, DRAW = 1.5; // 続けて打ち出す間隔 / 小さな抽選を見せる秒数

const table = (id, holes, rnd) => (id === 't1' ? createGate(holes, rnd) : id === 't2' ? createFloe(holes, rnd) : createTable(id, holes.length, rnd));
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const bets = (v) => (Array.isArray(v) ? v.filter((b) => int(b, 1, MAX_BET, 0)).slice(0, BALLS) : []);

export function createIceberg({ saved = null, on = () => {}, rnd = Math.random, tables = table } = {}) {
  const T = Object.fromEntries(TIERS.map((t) => [t.id, tables(t.id, t.holes, rnd)]));
  const G = {
    T, HOLES,
    held: new Map(),  // 2段目の穴の番号 → 打った時の BET
    yellow: int(saved?.yellow, 0, TORCHES, 0), green: int(saved?.green, 0, TORCHES, 0),
    gems: int(saved?.gems, 0, GEMS - 1, 0), gemSum: int(saved?.gemSum, 0, GEMS * MAX_BET, 0),
    stage: null,      // null は打てる / t1 / t2 / t3 / rush / back（もどり抽選）
    rush: null,       // { bet, n 何連目, win }
    climb: null,      // UP の演出 { from, balls, t 進んだ秒数, sec, hurry }
    won: 0,           // この1球で出た枚数
  };
  if (Array.isArray(saved?.held)) for (const [i, b] of saved.held) if (HOLES.t2[i]?.hold && int(b, 1, MAX_BET, 0)) G.held.set(i, b);
  for (const i of G.held.keys()) T.t2.plugged.add(i);

  let live = [];      // 今の段で、まだ穴に落ちていないボールの BET
  let used = [];      // 3段目を終えたボールの BET。もどり抽選へ回る
  let rushes = [];    // これから始めるラッシュの BET
  let later = [];
  let lotT = 0, closing = false;
  const wait = (sec, fn) => later.push({ sec, fn });
  const save = () => on('save');
  const award = (n, info) => { if (!n) return; G.won += n; if (G.rush) G.rush.win += n; on('win', { n, ...info }); save(); };
  const launch = (id, bet, i = 0) => {
    const go = () => { const b = { bet }; T[id].launch(b, (START[id] ?? 0) + (rnd() - 0.5) * 0.1, id === 't3' ? -1 : 1); on('launch', { id, ball: b }); };
    if (i) wait(i * STAGGER, go); else go();
  };
  function enter(stage, list) { G.stage = stage; live = [...list]; on('stage', { stage, balls: list.length }); save(); }
  function finish() { G.stage = null; live = []; used = []; on('stage', { stage: null, won: G.won }); save(); }

  // 小さな抽選。結果は先に決め、見せ終わってから then を呼ぶ。重なった時は順番に見せる
  function lottery(kind, list, then) {
    const v = draw(list, rnd), show = () => { on('lottery', { kind, value: v, table: list.map(([x]) => x), sec: DRAW }); wait(DRAW, () => then(v)); };
    if (lotT) wait(lotT, show); else show();
    lotT += DRAW + 0.4;
  }
  function gemDraw(bet, then) {
    lottery('gem', GEM_DRAW, (n) => {
      live = [];
      for (let i = 0; i < n; i++) {
        G.gems++; G.gemSum += bet;
        if (G.gems < GEMS) continue;
        const dbl = G.green >= TORCHES, pay = Math.max(1, Math.round((G.gemSum / GEMS) * GEM_PAY)) * (dbl ? 2 : 1);
        G.gems = G.gemSum = 0; if (dbl) G.green = 0;
        award(pay, { kind: 'gems', double: dbl });
      }
      on('state'); then();
    });
  }

  function climb(from, balls, then) { G.climb = { from, balls, t: 0, sec: CLIMB[from], hurry: false, then }; on('climb', G.climb); save(); }
  function fallen(id, ball, i) {
    const h = HOLES[id][i], bet = ball.bet, back = G.stage === 'back';
    on('fall', { id, ball, i, hole: h, back });
    if (id === 'rush') return rushFall(h);
    if (id === 't3') return topFall(h, bet);
    if (back) {
      live.splice(live.indexOf(bet), 1);
      if (h.hold) { G.held.set(i, bet); T.t2.plugged.add(i); }
      if (live.length) return save();
      if (!G.held.size) { G.yellow = G.green = TORCHES; on('consolation'); }
      return wait(0.9, finish);
    }
    // 昇っている間に閉じても、上の段から続ける
    if (h.t === 'up' && id === 't1') { G.stage = 't2'; live = [bet]; return climb('t1', 1, () => { enter('t2', [bet]); launch('t2', bet); }); }
    if (h.t === 'up') {
      const all = [bet, ...G.held.values()];
      G.held.clear(); T.t2.plugged.clear();
      G.stage = 't3'; live = [...all]; used = []; rushes = [];
      return climb('t2', all.length, () => top(all));
    }
    if (h.t === 'gem') return gemDraw(bet, () => wait(0.3, finish));
    if (h.t === 'torch') return lottery('torch', TORCH_DRAW, (c) => { live = []; if (c) G[c] = Math.min(TORCHES, G[c] + 1); on('state'); wait(0.3, finish); });
    if (h.t === 'q') return lottery('q', Q[h.table], (x) => { live = []; award(bet * x, { x, bet }); wait(0.9, finish); });
    if (h.t === 'pay') {
      if (h.hold) { G.held.set(i, bet); T.t2.plugged.add(i); on('hold', { balls: G.held.size }); }
      live = [];
      award(bet * h.x, { x: h.x, bet });
      return wait(h.hold ? 1.3 : 0.9, finish);
    }
  }

  // ---------- 3段目とラッシュ ----------
  function top(all) { used = []; rushes = []; closing = false; enter('t3', all); all.forEach((b, i) => launch('t3', b, i)); }
  function topFall(h, bet) {
    const least = G.yellow >= TORCHES ? 3 : 1;
    // 結果が出たボールから順に、もどり抽選へ回す
    const settle = (n, x) => {
      live.splice(live.indexOf(bet), 1); used.push(bet);
      if (n) award(n, { x, bet }); else save();
      wait(n ? 0.9 : 1.6, () => { if (!live.length && !closing) { closing = true; after(); } });
    };
    if (h.t === 'rush') { rushes.push(bet); on('rushHit'); return settle(0); }
    if (h.t === 'q') return lottery('q', Q[h.table].filter(([x]) => x >= least), (x) => settle(bet * x, x));
    const x = Math.max(least, h.x);
    settle(bet * x, x);
  }
  function after() {
    if (G.yellow >= TORCHES) { G.yellow = 0; on('state'); }
    if (rushes.length) return startRush({ bet: rushes.shift(), n: 0, win: 0 });
    G.rush = null;
    enter('back', used);
    used = [];
    live.forEach((b, i) => launch('t2', b, i));
  }
  function startRush(r) {
    G.rush = r; G.stage = 'rush'; live = [];
    on('stage', { stage: 'rush', balls: 1 }); save();
    wait(3.2, spin);
  }
  function spin() { G.rush.n++; on('rush', G.rush); launch('rush', G.rush.bet); }
  function rushFall(h) {
    const r = G.rush, k = r.n >= RUSH_DOUBLE ? 2 : 1;
    const got = (x) => {
      const end = h.t === 'end' || r.n >= RUSH_MAX;
      r.ended = end;
      award(r.bet * x * k, { x: x * k, bet: r.bet, end });
      wait(0.7, () => {
        if (!end) return spin();
        on('rushEnd', { n: r.n, win: r.win });
        wait(3.4, after);
      });
    };
    if (h.t === 'q') return lottery('q', Q[h.table], got);
    got(h.x);
  }

  // ---------- 外から使うもの ----------
  G.fire = (bet) => {
    if (G.stage || !int(bet, 1, MAX_BET, 0)) return false;
    G.won = 0;
    enter('t1', [bet]);
    launch('t1', bet);
    return true;
  };
  G.hurry = () => { if (G.climb) G.climb.hurry = true; }; // 演出を早送りする
  G.update = (dt) => {
    const c = G.climb;
    if (c && (c.t += dt * (c.hurry ? HURRY : 1)) >= c.sec) { G.climb = null; c.then(); }
    for (const id in T) for (const [b, i] of T[id].step(dt)) fallen(id, b, i);
    const due = [];
    later = later.filter((w) => (w.sec -= dt) > 0 || (due.push(w), false));
    for (const w of due) w.fn();
    lotT = Math.max(0, lotT - dt);
  };
  G.save = () => ({
    held: [...G.held], yellow: G.yellow, green: G.green, gems: G.gems, gemSum: G.gemSum,
    live: G.stage && { stage: G.stage, balls: live, used, rushes, rush: G.stage === 'rush' && !G.rush.ended ? { bet: G.rush.bet, n: Math.max(0, G.rush.n - 1), win: G.rush.win } : null },
  });
  // 途中で閉じた時は、まだ結果が出ていないボールを、その段からもう一度転がす
  G.resume = () => {
    const l = saved?.live;
    if (!l) return;
    const list = bets(l.balls);
    used = bets(l.used); rushes = bets(l.rushes);
    if ((l.stage === 't1' || l.stage === 't2' || l.stage === 'back') && list.length) { enter(l.stage, list); list.forEach((b, i) => launch(l.stage === 't1' ? 't1' : 't2', b, i)); }
    else if (l.stage === 't3' && list.length) { const u = used, r = rushes; top(list); used = u; rushes = r; save(); }
    else if (l.stage === 'rush' && int(l.rush?.bet, 1, MAX_BET, 0)) startRush({ bet: l.rush.bet, n: int(l.rush.n, 0, RUSH_MAX - 1, 0), win: int(l.rush.win, 0, 1e9, 0) });
    else if ((l.stage === 't3' || l.stage === 'rush') && used.length) after();
  };
  return G;
}
