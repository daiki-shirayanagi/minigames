// 洋食屋「いくつもの火加減を同時に見る」: フライパンごとに、弱火・強火の切りかえ、返すタイミング、火の通りを見る
import * as C from './core.js';
const { has, lv, ops, PZ } = C;

// t: 強火で焼きあがるまでの秒数 / flip: とちゅうで返す（まぜる）
export const COOK = {
  hamb: { name: 'ハンバーグ', from: 'meat', t: 12, flip: '返す' },
  omu: { name: 'オムライス', from: 'egg', t: 6, flip: null },
  napo: { name: 'ナポリタン', from: 'pasta', t: 9, flip: 'まぜる' },
};
export const MENU = {
  hamb: { name: 'ハンバーグ', price: 980 }, omu: { name: 'オムライス', price: 850 }, napo: { name: 'ナポリタン', price: 880 }, stew: { name: 'ビーフシチュー', price: 1150 },
  bread: { name: 'パン', price: 180 }, coffee: { name: 'コーヒー', price: 300 },
};
const RAW = Object.fromEntries(Object.entries(COOK).map(([k, v]) => [v.from, k]));
const SIDE = ['bread', 'coffee'];
export const T = { flipA: 0.4, flipB: 0.85, good: 1.45, burn: 1.75, stew: 20, stewN: 4, side: 9 };
const mains = (S) => ['hamb', 'omu', 'napo', 'stew'].filter((k) => k === 'hamb' || has(S, k));
const nPan = (S) => 2 + lv(S, 'pan');
const nSlot = (S) => (has(S, 'plate5') ? 5 : 4);
const idx = (id, p) => (id?.startsWith(p + ':') ? +id.slice(p.length + 1) : -1);
const burnt = (p) => p.k && p.c >= T.burn;
const canFlip = (p) => p.k && COOK[p.k].flip && !p.f && p.c >= T.flipA && p.c < T.burn;
const flipSnd = (p) => (p.k === 'hamb' ? 'flip' : 'grind');
// 焼き色。ハンバーグは上の面の色なので、返すまでは焼き目が見えない（f・g: 返したあと、まだ焼けていない）
const tone = (p) => (burnt(p) ? 'b' : p.k === 'hamb' && p.f && p.c < 1 ? (p.c > 0.5 ? 'g' : 'f') : p.c >= 1 && (p.k !== 'hamb' || p.f) ? 'd' : p.c > 0.5 ? 'm' : 'r');
const ready = (p) => p.k && p.c >= 1 && p.c < T.burn && (p.f || !COOK[p.k].flip);

const D = {
  id: 'grill', name: '洋食屋', sign: 'グリル ゴロウ', icon: '🍳', menu: MENU, color: '#c0483a', wall: 0xead2b4,
  think: 'つまみをタップで弱火・強火。焼けたら弱火にすると、こげずに待てる',
  how: ['お皿を台に置く。材料はフライパンへ', 'つまみをタップすると、弱火と強火が切りかわる', '焼けたら、こげる前にお皿へ。お皿をお客さんへドラッグ'],
  first: { id: 'hamb', icon: '🥩', cat: 'メニュー', name: 'ハンバーグ', how: ['お肉をフライパンへ', '「返す！」が出たら、フライパンをタップ', '焼けたらお皿へ', 'お皿のハンバーグに、棚の「野菜」をそえる'] },
  SHOP: [
    { id: 'omu', icon: '🥚', cat: 'メニュー', name: 'オムライス', cost: 39000, after: [], desc: '早く焼けるが、こげるのも早い', how: ['卵をフライパンへ。とちゅうで返さなくてよい', '早く焼けるので、お皿を先に置いておく', '焼けたらお皿へ'] },
    { id: 'pan', icon: '🍳', cat: '道具', name: 'コンロを増やす', cost: 45000, after: [], max: 2, grow: 1.7, desc: '同時に使えるフライパンを1つ増やす' },
    { id: 'seat3', icon: '🪑', cat: 'お店', name: 'カウンター席', cost: 50000, after: [], desc: '3人まで座れる' },
    { id: 'napo', icon: '🍝', cat: 'メニュー', name: 'ナポリタン', cost: 62000, after: ['omu'], desc: 'とちゅうで一度まぜる', how: ['パスタをフライパンへ', '「まぜる！」が出たら、フライパンをタップ', '焼けたらお皿へ'] },
    { id: 'set', icon: '☕', cat: 'メニュー', name: 'セットメニュー', cost: 56000, after: [], desc: 'パン屋のパンと、カフェのコーヒーを付けられる', how: ['棚のパンとコーヒーを、注文したお客さんへドラッグ。お皿はいらない', '減った分は、少しずつ届く'] },
    { id: 'stew', icon: '🍲', cat: 'メニュー', name: 'ビーフシチュー', cost: 78000, after: ['omu'], desc: '鍋にお肉を入れて煮こむ。一度に4皿分できる', how: ['お肉を鍋へ。約20秒煮こむ。こげないので、待たせておける', 'できたら、鍋からお皿へ。一度に4皿分', '4皿分がなくなったら、またお肉を鍋へ'] },
    { id: 'thick', icon: '🥘', cat: '道具', name: '厚いフライパン', cost: 67000, after: [], desc: '焼けたあと、こげるまでがゆっくりになる' },
    { id: 'plate5', icon: '🍽️', cat: '道具', name: '台を広げる', cost: 42000, after: [], desc: 'お皿を5枚まで置ける' },
    { id: 'garnish', icon: '🥦', cat: '自動化', name: '野菜の仕込み', cost: 73000, after: [], desc: 'お皿のハンバーグに、野菜を自動でそえる' },
    { id: 'seat4', icon: '🪑', cat: 'お店', name: 'テーブル席', cost: 90000, after: ['seat3'], desc: '4人まで座れる' },
    { id: 'waiter', icon: '🛎️', cat: '自動化', name: '配膳の呼びりん', cost: 95000, after: [], desc: 'できた料理を、お客さんへ運んでくれる' },
    { id: 'staff', icon: '', look: 'goro', cat: 'スタッフ', name: 'ゴロウの火の番', cost: 106000, after: ['thick'], desc: '返すのと、焼けたら弱火にするのを、ゴロウがやってくれる' },
    C.DECO,
  ],
  core: ['omu', 'napo', 'stew', 'staff'],
  st: () => ({ pan: [0, 1, 2, 3].map(() => ({ k: null, c: 0, f: false, hi: true })), slot: [null, null, null, null, null], pot: { n: 0, t: 0 }, side: { bread: 4, coffee: 4 }, sideT: 0, serve: 0 }),
  seats: (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2),
  gap: (S) => 26 / (1 + 0.1 * C.level(D, S) + Math.min(0.6, S.served / 350)),
  patience: (S, c) => 78 + 14 * (c.want.length - 1),
  want(S) {
    const m = mains(S), one = () => m[Math.floor(Math.random() * m.length)], w = [one()];
    if (S.served > 8 && Math.random() < 0.28) w.push(one());
    if (has(S, 'set')) for (const s of SIDE) if (Math.random() < 0.35) w.push(s);
    return { want: w, q: 0 };
  },
  tick(S, dt, emit) {
    const st = S.st;
    for (let i = 0; i < nPan(S); i++) {
      const p = st.pan[i]; if (!p.k) continue;
      const K = COOK[p.k], a = p.c;
      let r = (p.hi ? 1 : 0.45) / K.t;
      if (p.c >= 1) r *= p.hi ? (has(S, 'thick') ? 0.55 : 1) : 0.12; // 焼けたあと弱火なら、ほとんど進まない
      p.c += r * dt;
      if (K.flip && !p.f && p.c > T.flipB) p.c += r * dt; // 返さないと、片面だけ早くこげる
      if (a < T.flipA && p.c >= T.flipA && K.flip) emit('done', 'pan:' + i);
      if (a < 1 && p.c >= 1) emit('brew', 'pan:' + i);
      if (has(S, 'staff')) { if (canFlip(p)) { p.f = true; emit(flipSnd(p)); } if (p.c >= 1 && p.hi) p.hi = false; }
    }
    if (st.pot.t > 0 && (st.pot.t -= dt) <= 0) { st.pot.t = 0; st.pot.n = T.stewN; emit('brew', 'pot'); }
    if (has(S, 'set')) { const wait = T.side * (S.perk.fast ? 0.5 : 1); if ((st.sideT += dt) > wait) { st.sideT = 0; for (const s of SIDE) st.side[s] = Math.min(6, st.side[s] + 1); } }
    if (has(S, 'garnish')) st.slot.forEach((s, i) => { if (s?.k === 'hamb0') { s.k = 'hamb'; emit('done', 'slot:' + i); } });
    if (has(S, 'waiter') && (st.serve -= dt) <= 0) {
      out: for (const c of C.byUrgency(S)) for (const k of left(c)) {
        const i = st.slot.findIndex((s) => s?.k === k);
        if (i >= 0) { c.q += st.slot[i].q; st.slot[i] = null; c.coming.push(k); C.send(S, c, 'dish:' + k, slotX(S, i), PZ); st.serve = 0.5; break out; }
        if (st.side[k] > 0) { st.side[k]--; c.coming.push(k); C.send(S, c, 'dish:' + k, k === 'bread' ? 1 : 1.6, -0.9); st.serve = 0.5; break out; }
      }
    }
  },
  deliver(S, c, k, emit) { k = k.slice(5); c.coming.splice(c.coming.indexOf(k), 1); give(S, c, k, 0, emit); },
  canDrag(S, src) {
    const st = S.st, i = idx(src, 'pan'), j = idx(src, 'slot');
    if (RAW[src]) return mains(S).includes(RAW[src]);
    if (src === 'plates' || src === 'veg') return true;
    if (SIDE.includes(src)) return has(S, 'set') && st.side[src] > 0;
    if (src === 'pot') return st.pot.n > 0;
    if (i >= 0) return !!st.pan[i].k;
    return j >= 0 && !!st.slot[j];
  },
  act(S, src, tgt, emit) {
    const { no, yes } = ops(emit), st = S.st;
    const pi = idx(src, 'pan'), pt = idx(tgt, 'pan'), si = idx(src, 'slot'), t = idx(tgt, 'slot'), c = C.custOf(S, tgt);
    const plate = t >= 0 && st.slot[t]?.k === 'plate';
    if (src === 'meat' && tgt === 'pot') return st.pot.n || st.pot.t ? no('いまのシチューがなくなってから') : yes(() => (st.pot.t = T.stew), 'pour');
    if (RAW[src]) return pt < 0 ? no('フライパンへ') : st.pan[pt].k ? no('そのフライパンは使っているよ') : yes(() => (st.pan[pt] = { k: RAW[src], c: 0, f: false, hi: true }), 'steam');
    if (src === 'plates') { const to = t >= 0 && !st.slot[t] ? t : st.slot.findIndex((x, i) => i < nSlot(S) && !x); return t < 0 && tgt !== 'any' ? no('お皿は台へ') : to < 0 ? no('台がいっぱい') : yes(() => (st.slot[to] = { k: 'plate', q: 1 })); }
    if (src === 'veg') return t >= 0 && st.slot[t]?.k === 'hamb0' ? yes(() => (st.slot[t].k = 'hamb'), 'done') : no('お皿のハンバーグにそえよう');
    if (src === 'pot') return plate ? yes(() => { st.slot[t] = { k: 'stew', q: 1 }; st.pot.n--; }, 'pour') : no('お皿へよそおう');
    if (SIDE.includes(src)) return c && left(c).includes(src) ? yes(() => { st.side[src]--; give(S, c, src, 0, emit); }, 'give') : no('注文したお客さんへ');
    if (pi >= 0) {
      const p = st.pan[pi];
      if (tgt === 'trash') return yes(() => (st.pan[pi] = { k: null, c: 0, f: false, hi: true }), 'trash');
      if (burnt(p)) return no('こげちゃった。ゴミ箱へ');
      if (!plate) return no(t >= 0 ? '先にお皿を置こう' : 'お皿へ盛りつけよう');
      if (!ready(p)) return no(canFlip(p) ? `先に${COOK[p.k].flip}` : 'まだ焼けていないよ');
      return yes(() => { st.slot[t] = { k: p.k === 'hamb' ? 'hamb0' : p.k, q: p.c <= T.good ? 1 : 0.4 }; st.pan[pi] = { k: null, c: 0, f: false, hi: true }; });
    }
    if (si >= 0) {
      const s = st.slot[si];
      if (tgt === 'trash') return yes(() => (st.slot[si] = null), 'trash');
      if (t >= 0) return st.slot[t] ? no() : yes(() => { st.slot[t] = s; st.slot[si] = null; });
      if (!c) return no('お客さんへ渡そう');
      if (s.k === 'plate') return no('からっぽのお皿だよ');
      if (s.k === 'hamb0') return no('野菜をそえてから');
      if (!left(c).includes(s.k)) return no('ご注文とちがうよ');
      return yes(() => { st.slot[si] = null; give(S, c, s.k, s.q, emit); }, 'give');
    }
    return no();
  },
  tap(S, id, emit) {
    const i = idx(id, 'knob'), j = idx(id, 'pan');
    if (i >= 0) { S.st.pan[i].hi = !S.st.pan[i].hi; emit('tap'); return { ok: true }; }
    if (j >= 0 && canFlip(S.st.pan[j])) { S.st.pan[j].f = true; emit(flipSnd(S.st.pan[j]), id); return { ok: true }; }
    if (id === 'plates') return D.act(S, 'plates', 'any', emit);
    return null;
  },
  carry: (S, src) => { const i = idx(src, 'pan'), j = idx(src, 'slot'); return i >= 0 ? 'food:' + S.st.pan[i].k + (burnt(S.st.pan[i]) ? ':b' : ':d') : j >= 0 ? 'dish:' + S.st.slot[j].k : src === 'pot' ? 'ladle' : SIDE.includes(src) ? 'dish:' + src : src === 'plates' ? 'dish:plate' : src; },
  view(S) {
    const st = S.st, v = [], n = nSlot(S), np = nPan(S);
    for (let i = 0; i < n; i++) { const s = st.slot[i]; v.push({ id: 'slot:' + i, k: 'mat', x: slotX(S, i), z: PZ, src: !!s, drop: [3.7 / n, 0.7, 0.8], in: s ? 'dish:' + s.k : null, inAt: [0, 0.03, 0], tag: s?.k === 'hamb0' ? '野菜を' : '' }); }
    const shelf = ['plates', ...mains(S).filter((k) => COOK[k]).map((k) => COOK[k].from), 'veg', ...(has(S, 'set') ? SIDE : [])];
    shelf.forEach((k, i) => v.push({ id: k, k, x: -2.0 + (i + 0.5) * (4.0 / shelf.length), z: -0.85, s: shelf.length > 6 ? 0.95 : 1.1, src: SIDE.includes(k) ? st.side[k] > 0 : true, tap: k === 'plates', label: NAME[k] + (SIDE.includes(k) ? ` ${st.side[k]}` : '') }));
    const pot = has(S, 'stew'), tot = np + (pot ? 1 : 0), two = tot > 3; // 4つからは2段に
    const at = (i) => (two ? [-1.95 + ((i % 3) + 0.5) * 1.3, i < 3 ? 0.35 : 1.75] : [-1.95 + (i + 0.5) * (3.9 / tot), 0.85]);
    for (let i = 0; i < np; i++) {
      const p = st.pan[i], [x, z] = at(i), K = p.k && COOK[p.k];
      v.push({ id: 'pan:' + i, k: 'pan', x, z, s: two ? 1 : 1.2, src: !!p.k, tap: true, drop: [1.2, 0.8, 0.9], flame: p.k ? (p.hi ? 2 : 1) : 0, smoke: !!p.k && p.c > T.good, flipped: p.k === 'hamb' && p.f, in: p.k ? 'food:' + p.k + ':' + tone(p) : null, inAt: [0, 0.17, 0],
        bar: p.k && p.c < 1 ? p.c : null, warn: p.k && p.c >= 1 && !burnt(p) ? (p.c - 1) / (T.burn - 1) : null, tag: !p.k ? '' : burnt(p) ? 'こげた…' : canFlip(p) ? K.flip + '！' : ready(p) ? '焼けた！' : '', hot: canFlip(p) });
      v.push({ id: 'knob:' + i, k: 'knob:' + (p.hi ? 2 : 1), x, z: z + (two ? 0.58 : 0.72), s: 1, tap: true, label: p.hi ? '強火' : '弱火', lz: 0.12, chip: p.hi ? 'hi' : 'lo' });
    }
    if (pot) { const [x, z] = at(np); v.push({ id: 'pot', k: st.pot.n || st.pot.t ? 'pot' : 'potE', x, z, s: 1.1, src: st.pot.n > 0, drop: [1.2, 0.9, 0.9], flame: st.pot.t > 0 ? 1 : 0, steam: st.pot.n > 0, bar: st.pot.t > 0 ? 1 - st.pot.t / T.stew : null, label: st.pot.n ? `あと${st.pot.n}皿` : st.pot.t ? '煮こみ中' : 'お肉を入れる' }); }
    return v;
  },
  advise(S) {
    const st = S.st, cs = C.byUrgency(S);
    for (let i = 0; i < nPan(S); i++) { if (canFlip(st.pan[i])) return { tap: 'pan:' + i }; if (burnt(st.pan[i])) return { from: 'pan:' + i, to: 'trash' }; }
    if (!has(S, 'waiter')) for (const c of cs) for (const k of left(c)) {
      const i = st.slot.findIndex((s) => s?.k === k); if (i >= 0) return { from: 'slot:' + i, to: 'cust:' + c.id };
      if (SIDE.includes(k) && st.side[k] > 0) return { from: k, to: 'cust:' + c.id };
    }
    const h0 = st.slot.findIndex((s) => s?.k === 'hamb0'); if (h0 >= 0 && !has(S, 'garnish')) return { from: 'veg', to: 'slot:' + h0 };
    const need = []; for (const c of cs) for (const k of left(c)) if (!SIDE.includes(k)) need.push(k);
    for (const s of st.slot) if (s && s.k !== 'plate') { const i = need.indexOf(s.k === 'hamb0' ? 'hamb' : s.k); if (i >= 0) need.splice(i, 1); }
    const pl = st.slot.findIndex((s) => s?.k === 'plate'), fr = st.slot.findIndex((s, i) => i < nSlot(S) && !s);
    const plate = (from) => (pl >= 0 ? { from, to: 'slot:' + pl } : fr >= 0 ? { from: 'plates', to: 'slot:' + fr } : null);
    const rd = st.pan.map((p, i) => [p, i]).filter(([p]) => ready(p)).sort((a, b) => b[0].c - a[0].c);
    for (const [p, i] of rd) if (need.includes(p.k) || rd.length > 1) { const a = plate('pan:' + i); if (a) return a; }
    if (need.includes('stew')) { if (st.pot.n > 0) { const a = plate('pot'); if (a) return a; } }
    if (has(S, 'stew') && (!S.practice || need.includes('stew')) && !st.pot.n && !st.pot.t) return { from: 'meat', to: 'pot' };
    for (const [p, i] of rd) if (p.hi) return { tap: 'knob:' + i };
    for (const p of st.pan) if (p.k) { const i = need.indexOf(p.k); if (i >= 0) need.splice(i, 1); }
    const k = need.find((x) => COOK[x]), e = st.pan.findIndex((p, i) => i < nPan(S) && !p.k);
    if (k && e >= 0) return { from: COOK[k].from, to: 'pan:' + e };
    if (fr < 0 && !need.length) { const w = st.slot.findIndex((s) => s && s.k !== 'plate'); if (w >= 0 && cs.length) return { from: 'slot:' + w, to: 'trash' }; }
    return null;
  },
};
const NAME = { plates: 'お皿', meat: 'お肉', egg: '卵', pasta: 'パスタ', veg: '野菜', bread: 'パン', coffee: 'コーヒー' };
const slotX = (S, i) => -2.05 + (i + 0.5) * (3.8 / nSlot(S));
const left = (c) => { const l = [...c.want]; for (const x of [...c.got, ...c.coming]) { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); } return l; };
function give(S, c, k, q, emit) {
  c.got.push(k); c.q += q;
  if (left(c).length || c.coming.length) return;
  for (const x of c.want) C.count(S, x);
  const n = c.want.filter((x) => !SIDE.includes(x)).length;
  if (c.want.length > n) C.count(S, 'setm');
  C.pay(S, c, emit, c.want.reduce((a, x) => a + MENU[x].price, 0), c.q / n);
}
export const orderOf = (c) => ({ all: c.want, left: left(c), coming: c.coming });
export default D;
