// パン屋「先を読んで仕込む」: こねる → ふくらませる → 焼く。焼きあがるまで時間がかかるので、このあと来るお客さんを見て先に作っておく
import * as C from './core.js';
const { has, lv, ops, PZ } = C;

export const T = { knead: 1.8, rise: 10, over: 55, bake: 9, burn: 20, yield: 4, hot: 40 };
export const MENU = {
  shoku: { name: '山食パン', price: 320 },
  anpan: { name: 'あんパン', price: 280 },
  croi: { name: 'クロワッサン', price: 340 },
  melon: { name: 'メロンパン', price: 310 },
};
const TOP = { an: 'anpan', butter: 'croi', cookie: 'melon' }; // のせる物 → できるパン
const kinds = (S) => Object.keys(MENU).filter((k) => k === 'shoku' || has(S, k));
const nProof = (S) => 2 + lv(S, 'proof');
const nOven = (S) => 1 + lv(S, 'oven');
const cap = (S) => (has(S, 'rackBig') ? 12 : 8);
const nIdx = (id, p) => (id?.startsWith(p + ':') ? +id.slice(p.length + 1) : -1);
const risen = (p) => p.on && p.t >= T.rise && p.t < T.over;
const over = (S, p) => p.on && p.t >= T.over;
const burnt = (S, o) => o.k && !has(S, 'timer') && o.t >= T.burn;

const D = {
  id: 'bakery', name: 'パン屋', sign: 'こむぎ', icon: '🍞', menu: MENU, color: '#d98a3a', wall: 0xf3dfc0,
  think: '焼きあがるまで約20秒。「このあと」を見て、先に仕込もう',
  how: ['小麦粉を台へ。めん棒を台の上で持っていると、生地がこねられる', 'こねた生地をかごへ。まるくふくらむまで待つ', 'ふくらんだ生地を窯へ。焼けたら、こげる前に棚へ', '棚のパンをお客さんへドラッグ。焼きたてはチップが多い'],
  SHOP: [
    { id: 'anpan', icon: '🫘', cat: 'メニュー', name: 'あんパン', cost: 8000, after: [], desc: 'かごの生地に、あんをのせると、あんパンになる' },
    { id: 'proof', icon: '🧺', cat: '道具', name: '発酵かご', cost: 6000, after: [], max: 2, grow: 1.8, desc: 'ふくらませる場所を1つ増やす' },
    { id: 'seat3', icon: '🚪', cat: 'お店', name: '入口を広げる', cost: 11000, after: [], desc: '3人まで並べる' },
    { id: 'croi', icon: '🥐', cat: 'メニュー', name: 'クロワッサン', cost: 18000, after: ['anpan'], desc: 'かごの生地に、バターをのせる' },
    { id: 'mixer', icon: '⚙️', cat: '自動化', name: 'ミキサー', cost: 19000, after: [], desc: '小麦粉を台に置くだけで、生地をこねてくれる' },
    { id: 'oven', icon: '🧱', cat: '道具', name: '窯を増やす', cost: 20000, after: [], max: 2, grow: 1.6, desc: '同時に焼ける数を1つ増やす' },
    { id: 'rackBig', icon: '🗄️', cat: '道具', name: '大きなパン棚', cost: 15000, after: [], desc: '1種類につき12個まで並べられる' },
    { id: 'timer', icon: '⏲️', cat: '自動化', name: '窯のタイマー', cost: 22000, after: ['oven'], desc: '焼けたら火を止めてくれる。もうこげない' },
    { id: 'melon', icon: '🍈', cat: 'メニュー', name: 'メロンパン', cost: 28000, after: ['croi'], desc: 'かごの生地に、クッキー生地をのせる' },
    { id: 'seat4', icon: '🚪', cat: 'お店', name: '行列の案内', cost: 25000, after: ['seat3'], desc: '4人まで並べる' },
    { id: 'staff', icon: '', look: 'koharu', cat: 'スタッフ', name: 'コハルの接客', cost: 30000, after: [], desc: '棚のパンを、お客さんへ渡してくれる' },
    C.DECO,
  ],
  core: ['anpan', 'croi', 'mixer', 'staff'], // これがそろうと、コハルに任せられる
  st: () => ({ board: { on: false, k: 0 }, proof: [0, 1, 2, 3].map(() => ({ on: false, t: 0, k: 'shoku' })), oven: [0, 1, 2].map(() => ({ k: null, t: 0 })), rack: {}, serve: 0 }),
  seats: (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2),
  gap: (S) => 21 / (1 + 0.13 * C.level(D, S) + Math.min(0.7, S.served / 500)),
  patience: (S, c) => 62 + 8 * c.want.length,
  want(S) {
    const m = kinds(S), pop = m[Math.floor(S.days * 7 + C.dayProgress(S) * 3) % m.length]; // 時間帯ごとに、よく出るパンが変わる
    const n = 1 + (Math.random() < 0.45 + 0.05 * C.level(D, S) ? 1 : 0) + (S.served > 10 && Math.random() < 0.25 ? 1 : 0);
    return { want: Array.from({ length: n }, () => (Math.random() < 0.35 ? pop : m[Math.floor(Math.random() * m.length)])).sort(), hot: 0 };
  },
  onClose(S) { S.dayStats.waste = Object.values(S.st.rack).reduce((a, r) => a + (r.n || 0), 0); },
  tick(S, dt, emit) {
    const st = S.st;
    if (st.board.on && st.board.k < 1 && has(S, 'mixer')) knead(S, dt * 0.8, emit);
    st.proof.forEach((p, i) => { if (!p.on) return; const a = p.t; p.t += dt; if (a < T.rise && p.t >= T.rise) emit('done', 'proof:' + i); if (a < T.over && p.t >= T.over) emit('stale'); });
    st.oven.forEach((o, i) => { if (!o.k) return; const a = o.t; o.t += dt; if (a < T.bake && o.t >= T.bake) emit('brew', 'oven:' + i); if (a < T.burn && burnt(S, o)) emit('angry0'); });
    for (const r of Object.values(st.rack)) if (r.hot > 0) r.hot -= dt;
    if (has(S, 'staff') && (st.serve -= dt) <= 0) {
      for (const c of C.byUrgency(S)) {
        const k = left(c).find((k) => st.rack[k]?.n > 0);
        if (!k) continue;
        take(S, c, k); c.coming.push(k); C.send(S, c, 'bread:' + k, rackX(S, k), PZ); st.serve = 0.5; break;
      }
    }
  },
  deliver(S, c, k, emit) { k = k.slice(6); c.coming.splice(c.coming.indexOf(k), 1); give(S, c, k, emit); },
  canDrag(S, src) {
    const st = S.st, i = nIdx(src, 'proof'), j = nIdx(src, 'oven');
    if (src === 'flour' || src === 'pin' || TOP[src]) return true;
    if (src === 'board') return st.board.on && st.board.k >= 1;
    if (i >= 0) return st.proof[i].on;
    if (j >= 0) return !!st.oven[j].k && st.oven[j].t >= T.bake;
    if (src.startsWith('rack:')) return st.rack[src.slice(5)]?.n > 0;
    return false;
  },
  act(S, src, tgt, emit) {
    const { no, yes } = ops(emit), st = S.st;
    const pi = nIdx(src, 'proof'), pt = nIdx(tgt, 'proof'), oi = nIdx(src, 'oven'), ot = nIdx(tgt, 'oven');
    if (src === 'flour') return tgt !== 'board' ? no('小麦粉はこね台へ') : st.board.on ? no('いまの生地を先にかごへ') : yes(() => (st.board = { on: true, k: 0 }));
    if (src === 'pin') return tgt === 'board' && st.board.on ? (st.board.k < 1 ? { ok: true, hold: true } : no('もうこねあがったよ。かごへ')) : no('小麦粉を台に置いてから、こねよう');
    if (src === 'board') {
      if (tgt === 'trash') return yes(() => (st.board = { on: false, k: 0 }), 'trash');
      if (pt < 0) return no('こねた生地は、かごへ');
      if (st.proof[pt].on) return no('そのかごは使っているよ');
      return yes(() => { st.board = { on: false, k: 0 }; st.proof[pt] = { on: true, t: 0, k: 'shoku' }; });
    }
    if (TOP[src]) {
      if (pt < 0 || !st.proof[pt].on) return no('かごの生地にのせよう');
      if (st.proof[pt].k !== 'shoku') return no('もうのせてあるよ');
      return yes(() => (st.proof[pt].k = TOP[src]), 'milk');
    }
    if (pi >= 0) {
      const p = st.proof[pi];
      if (tgt === 'trash') return yes(() => (p.on = false), 'trash');
      if (ot < 0) return no('ふくらんだ生地は、窯へ');
      if (over(S, p)) return no('ふくらみすぎてしぼんじゃった。ゴミ箱へ');
      if (!risen(p)) return no('まだふくらんでいないよ');
      if (st.oven[ot].k) return no('窯は使っているところ');
      return yes(() => { st.oven[ot] = { k: p.k, t: 0 }; p.on = false; }, 'oven');
    }
    if (oi >= 0) {
      const o = st.oven[oi], b = burnt(S, o);
      if (tgt === 'trash') return yes(() => (st.oven[oi] = { k: null, t: 0 }), 'trash');
      if (b) return no('こげちゃった。ゴミ箱へ');
      if (!tgt.startsWith('rack:')) return no('焼けたパンは、棚へ');
      const r = st.rack[o.k] || { n: 0, hot: 0 };
      if (r.n + T.yield > cap(S)) return no(`${MENU[o.k].name}の棚がいっぱい`);
      return yes(() => { st.rack[o.k] = { n: r.n + T.yield, hot: T.hot }; st.oven[oi] = { k: null, t: 0 }; });
    }
    if (src.startsWith('rack:')) {
      const k = src.slice(5), c = C.custOf(S, tgt);
      if (!c) return no('お客さんへ渡そう');
      if (!left(c).includes(k)) return no('ご注文とちがうよ');
      return yes(() => { take(S, c, k); give(S, c, k, emit); }, 'give');
    }
    return no();
  },
  hold(S, dt, src, tgt, emit) { if (src !== 'pin' || tgt !== 'board' || !S.st.board.on || S.st.board.k >= 1) return false; knead(S, dt, emit); return true; },
  holdSnd: 'crunch',
  carry: (S, src) => (src === 'board' ? 'dough' : src.startsWith('proof:') ? 'risen:' + S.st.proof[+src.slice(6)].k : src.startsWith('oven:') ? (burnt(S, S.st.oven[+src.slice(5)]) ? 'tray:burnt' : 'tray:' + S.st.oven[+src.slice(5)].k) : src.startsWith('rack:') ? 'bread:' + src.slice(5) : src),
  view(S) {
    const st = S.st, v = [], m = kinds(S);
    m.forEach((k) => { const r = st.rack[k]; v.push({ id: 'rack:' + k, k: 'rack:' + k + ':' + (r?.n || 0), x: rackX(S, k), z: PZ, src: r?.n > 0, drop: [Math.min(0.95, 3.6 / m.length), 0.6, 0.75], lz: 0.3, label: `${r?.n || 0}`, tag: r?.hot > 0 && r.n ? '焼きたて' : '', steam: r?.hot > 0 && r.n > 0 }); });
    const shelf = ['flour', ...(has(S, 'anpan') ? ['an'] : []), ...(has(S, 'croi') ? ['butter'] : []), ...(has(S, 'melon') ? ['cookie'] : [])];
    shelf.forEach((k, i) => v.push({ id: k, k, x: -1.95 + (i + 0.5) * (3.9 / shelf.length), z: -0.8, s: k === 'flour' ? 0.85 : 1.05, src: true, label: NAME[k] }));
    for (let i = 0; i < nOven(S); i++) {
      const o = st.oven[i], n = nOven(S);
      v.push({ id: 'oven:' + i, k: 'kiln', x: -1.95 + (i + 0.5) * (3.9 / n), z: 0.65, s: n > 2 ? 1.05 : 1.2, src: !!o.k && o.t >= T.bake, drop: [3.7 / n, 1.2, 0.95], bar: o.k ? Math.min(1, o.t / T.bake) : null, warn: o.k && o.t >= T.bake && !burnt(S, o) && !has(S, 'timer') ? (o.t - T.bake) / (T.burn - T.bake) : null, tag: !o.k ? '' : burnt(S, o) ? 'こげた…' : o.t >= T.bake ? '焼けた！' : '', in: o.k && o.t >= T.bake ? (burnt(S, o) ? 'tray:burnt' : 'tray:' + o.k) : null, inAt: [0, 0.02, 0.5], fire: !!o.k && o.t < T.bake });
    }
    v.push({ id: 'board', k: st.board.on ? (st.board.k >= 1 ? 'board:2' : 'board:1') : 'board:0', x: -1.45, z: 1.65, s: 1.1, src: st.board.on && st.board.k >= 1, drop: [1.15, 0.6, 0.95], bar: st.board.on && st.board.k < 1 ? st.board.k : null, squash: st.board.on ? st.board.k : 0 });
    if (!has(S, 'mixer')) v.push({ id: 'pin', k: 'pin', x: -1.45, z: 2.2, s: 1, src: true });
    const n = nProof(S);
    for (let i = 0; i < n; i++) {
      const p = st.proof[i], r = Math.min(1, p.t / T.rise);
      v.push({ id: 'proof:' + i, k: 'basket', x: -0.55 + (i + 0.5) * (2.75 / n), z: 1.65, s: n > 3 ? 0.95 : 1.15, src: p.on, drop: [2.7 / n, 0.6, 0.95], bar: p.on && r < 1 ? r : null, tag: over(S, p) ? 'しぼんだ' : p.on && r >= 1 ? 'ふくらんだ' : '', in: p.on ? 'risen:' + p.k : null, inS: over(S, p) ? 0.6 : 0.62 + 0.5 * r });
    }
    return v;
  },
  advise(S) {
    const st = S.st, m = kinds(S);
    const ok = (from, to) => (C.check(D, S, from, to).ok ? { from, to } : null);
    for (const c of C.byUrgency(S)) for (const k of left(c)) if (!has(S, 'staff') && st.rack[k]?.n > 0) return { from: 'rack:' + k, to: 'cust:' + c.id };
    for (let i = 0; i < nOven(S); i++) { const o = st.oven[i]; if (o.k && o.t >= T.bake) { if (burnt(S, o)) return { from: 'oven:' + i, to: 'trash' }; const a = ok('oven:' + i, 'rack:' + o.k); if (a) return a; } }
    const fo = st.oven.findIndex((o, i) => i < nOven(S) && !o.k);
    // 足りない見込み: 棚＋仕込み中 − 注文 − このあとのお客さん
    const need = Object.fromEntries(m.map((k) => [k, -(st.rack[k]?.n || 0)]));
    for (const o of st.oven) if (o.k) need[o.k] -= T.yield;
    for (const c of C.active(S)) for (const k of left(c)) need[k]++;
    for (const c of S.next) for (const k of c.want) need[k]++;
    for (const p of st.proof) if (p.on && p.k !== 'shoku') need[p.k] -= T.yield;
    const worst = () => m.slice().sort((a, b) => need[b] - need[a])[0];
    const late = C.lastOrder(S) || S.clock > 1140;
    if (fo >= 0) { const i = st.proof.findIndex((p) => risen(p) && p.k !== 'shoku'); if (i >= 0) return { from: 'proof:' + i, to: 'oven:' + fo }; }
    for (let i = 0; i < nProof(S); i++) {
      const p = st.proof[i]; if (!p.on) continue;
      if (over(S, p)) return { from: 'proof:' + i, to: 'trash' };
      if (p.k !== 'shoku') continue;
      const w = worst(); need[w] -= T.yield;
      if (w !== 'shoku') { const t = Object.keys(TOP).find((x) => TOP[x] === w); return { from: t, to: 'proof:' + i }; }
      if (fo >= 0 && risen(p) && (st.rack.shoku?.n || 0) + T.yield <= cap(S)) return { from: 'proof:' + i, to: 'oven:' + fo };
    }
    if (st.board.on) { if (st.board.k < 1) return has(S, 'mixer') ? null : { from: 'pin', to: 'board', hold: true }; const i = st.proof.findIndex((p, i) => i < nProof(S) && !p.on); return i >= 0 ? { from: 'board', to: 'proof:' + i } : null; }
    if (!late && need[worst()] > -2) return { from: 'flour', to: 'board' };
    return null;
  },
};
const NAME = { flour: '小麦粉', an: 'あん', butter: 'バター', cookie: 'クッキー生地' };
const rackX = (S, k) => { const m = kinds(S); return -2.05 + (m.indexOf(k) + 0.5) * (3.7 / m.length); };
const left = (c) => { const l = [...c.want]; for (const x of [...c.got, ...c.coming]) { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); } return l; };
function knead(S, dt, emit) { const b = S.st.board; b.k = Math.min(1, b.k + dt / T.knead); if (b.k >= 1) emit('done', 'board'); }
function take(S, c, k) { const r = S.st.rack[k]; r.n--; if (r.hot > 0) c.hot++; }
function give(S, c, k, emit) {
  c.got.push(k);
  if (left(c).length || c.coming.length) return;
  for (const x of c.want) C.count(S, x);
  C.pay(S, c, emit, c.want.reduce((a, x) => a + MENU[x].price, 0), 0.4 + 0.6 * (c.hot / c.want.length), c.hot === c.want.length);
}
export const orderOf = (c) => ({ all: c.want, left: left(c), coming: c.coming });
export default D;
