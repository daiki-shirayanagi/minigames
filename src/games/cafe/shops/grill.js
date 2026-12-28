// 洋食屋「開店前に仕込んで、いくつもの火加減を同時に見る」
// 仕込み: タネをこねる、シチューを煮こむ（この2つは開店前だけ。なくなったら売り切れ）、野菜を切る、ライスを炒める、パスタをゆでる（営業中もできる）
// 調理: フライパンごとに、弱火・強火の切りかえ、具を足すタイミング、返すタイミングを見る / 片付け: 席のお皿を下げて、流しで洗う
import * as C from './core.js';
const { has, lv, ops, PZ } = C;

// t: 強火で焼きあがるまでの秒数 / add: とちゅうで足す物（addA から） / flip: とちゅうで一度する事（flipA から） / low: 返したあとは弱火で、中まで火を通す / to: 焼けたら移す先（なければお皿）
export const COOK = {
  hamb: { name: 'ハンバーグ', t: 12, flip: '返す', flipA: 0.4, low: true },
  omu: { name: 'オムライス', t: 8, add: 'rice', addA: 0.35, flip: '包む', flipA: 0.6 },
  napo: { name: 'ナポリタン', t: 10, add: 'noodle', addA: 0.3, flip: 'まぜる', flipA: 0.55 },
  rice: { name: 'チキンライス', t: 8, flip: '炒める', flipA: 0.4, to: 'rice' },
  beef: { name: '牛肉', t: 5, to: 'pot' },
};
export const MENU = {
  hamb: { name: 'ハンバーグ', price: 980 }, omu: { name: 'オムライス', price: 850 }, napo: { name: 'ナポリタン', price: 880 }, stew: { name: 'ビーフシチュー', price: 1150 },
  bread: { name: 'パン', price: 180 }, coffee: { name: 'コーヒー', price: 300 },
};
const SIDE = ['bread', 'coffee'], LIMITED = ['hamb', 'stew']; // LIMITED: 開店前に仕込んだ分だけ
// make: 1回の仕込みでできる数 / max: 置いておける数
const MAKE = { patty: 4, veg: 6, rice: 4, noodle: 4, stew: 6 }, MAX = { patty: 12, veg: 12, rice: 8, noodle: 8, stew: 12 };
export const T = { flipB: 0.85, good: 1.45, burn: 1.75, hard: 0.3, stew: 20, boil: 9, side: 9, knead: 1.8, cut: 1.5, wash: 0.7, washer: 2.2 };
const mains = (S) => ['hamb', 'omu', 'napo', 'stew'].filter((k) => k === 'hamb' || has(S, k));
const nPan = (S) => 2 + lv(S, 'pan');
const nSlot = (S) => (has(S, 'plate5') ? 5 : 4);
const nPlate = (S) => (has(S, 'plate5') ? 9 : 7);
const maxOf = (S, k) => (k === 'patty' && has(S, 'fridge') ? 24 : MAX[k]);
const room = (S, k) => S.st.stock[k] + MAKE[k] <= maxOf(S, k);
const idx = (id, p) => (id?.startsWith(p + ':') ? +id.slice(p.length + 1) : -1);
const newPan = (k = null) => ({ k, c: 0, f: false, a: false, h: 0, hi: true }); // c 火の通り / a 具を足した / f 返した / h 弱火にしなかった分
const burnt = (p) => p.k && p.c >= T.burn;
const canAdd = (p) => p.k && COOK[p.k].add && !p.a && p.c >= COOK[p.k].addA && p.c < T.burn;
const canFlip = (p) => p.k && COOK[p.k].flip && !p.f && (p.a || !COOK[p.k].add) && p.c >= COOK[p.k].flipA && p.c < T.burn;
const wantLow = (p) => p.k && COOK[p.k].low && p.f && p.c < 1 && p.hi;
const flipSnd = (p) => (p.k === 'hamb' ? 'flip' : 'grind');
// 焼き色。ハンバーグは上の面の色なので、返すまでは焼き目が見えない（f・g: 返したあと、まだ焼けていない）
const tone = (p) => (burnt(p) ? 'b' : p.k === 'hamb' && p.f && p.c < 1 ? (p.c > 0.5 ? 'g' : 'f') : p.c >= 1 && (p.k !== 'hamb' || p.f) ? 'd' : p.c > 0.5 ? 'm' : 'r');
const ready = (p) => p.k && p.c >= 1 && p.c < T.burn && (p.f || !COOK[p.k].flip);
const prepOK = (S) => !!S.practice || C.isPrep(S); // タネとシチューを仕込める時間か

// ---------- 売り切れ ----------
const made = { hamb: (S) => S.st.stock.patty + (S.st.board.k === 'patty' ? MAKE.patty : 0) + S.st.pan.filter((p) => p.k === 'hamb' && !burnt(p)).length, stew: (S) => S.st.pot.n + (S.st.pot.t > 0 ? MAKE.stew : 0) };
// まだ注文を受けられる数（いまある分 − もう受けた注文）
function spare(S, k) {
  if (!LIMITED.includes(k)) return Infinity;
  let n = made[k](S) + S.st.slot.filter((s) => s && (s.k === 'hamb0' ? 'hamb' : s.k) === k).length;
  for (const c of C.active(S)) for (const x of left(c)) if (x === k) n--;
  return n;
}
const onSale = (S) => mains(S).filter((k) => spare(S, k) > 0);
// こがしたり捨てたりして、受けた注文の分が足りなくなったら、ほかの料理に替えてもらう。何もなければ、あやまって帰ってもらう
function shortage(S, emit) {
  for (const k of LIMITED) while (spare(S, k) < 0) {
    const c = C.active(S).filter((x) => left(x).includes(k)).pop(); if (!c) break;
    const to = onSale(S)[0], i = c.want.lastIndexOf(k);
    if (to) { c.want[i] = to; emit('swap', `${MENU[k].name}が足りない。${MENU[to].name}に替えてもらった`); continue; }
    c.want.splice(i, 1);
    if (left(c).length || c.coming.length) continue;
    if (c.got.some((x) => !SIDE.includes(x))) checkout(S, c, emit); else { c.leave = 1.4; c.mood = 'meh'; S.lost++; S.dayStats.lost++; emit('swap', `${MENU[k].name}が足りない。お客さんにあやまった`); }
  }
}

// ---------- お皿 ----------
// お皿の数は決まっている。きれいな枚数 = ぜんぶ − 台の上 − お客さんの所 − 席に残った分 − 流し
const mainsOf = (l) => l.filter((k) => !SIDE.includes(k)).length;
function clean(S) {
  const st = S.st; let n = nPlate(S) - st.sink.n - st.slot.filter(Boolean).length;
  for (const d of st.dirty) n -= d;
  for (const c of S.cust) if (!c.ate) n -= mainsOf(c.got) + mainsOf(c.coming);
  return Math.max(0, n);
}
const clear = (S, i) => { S.st.sink.n += S.st.dirty[i]; S.st.dirty[i] = 0; };
function wash(S, dt, sec, emit) { const k = S.st.sink; if ((k.p += dt / sec) >= 1) { k.p = 0; k.n--; emit('done', 'sink'); } }

const D = {
  id: 'grill', name: '洋食屋', sign: 'グリル ゴロウ', icon: '🍳', menu: MENU, color: '#c0483a', wall: 0xead2b4,
  think: 'つまみをタップで弱火・強火。焼けたら弱火にすると、こげずに待てる',
  how: ['開店は11時。その前の仕込み時間に、タネや野菜を用意する', 'ハンバーグのタネとシチューは、開店前にしか仕込めない。なくなったら、その日は売り切れ', 'お皿を台に置き、焼けた料理をこげる前に盛りつけて、お客さんへドラッグ', '食べ終わったお皿は、タップで流しへ下げる。下げるまで、その席に次の人は座れない', 'スポンジを流しの上で持っていると、お皿が洗える。お皿の数には限りがある'],
  first: { id: 'hamb', icon: '🥩', cat: 'メニュー', name: 'ハンバーグ', how: ['仕込み: ひき肉を調理台へ。へらを台の上で持っていると、こねてタネが4つできる', '仕込み: 野菜を調理台へ。包丁を台の上で持っていると、6皿分が切れる', 'タネをフライパンへ。「返す！」が出たら、フライパンをタップ', '返したら、つまみをタップして弱火に。強火のままだと、かたくなってチップが減る', '焼けたらお皿へ。切った野菜をそえる'] },
  SHOP: [
    { id: 'omu', icon: '🥚', cat: 'メニュー', name: 'オムライス', cost: 39000, after: [], desc: 'チキンライスを炒めておき、半熟の卵で包む', how: ['仕込み: ごはんを空いたフライパンへ。「炒める！」でタップし、できたらもう一度タップで、器に4皿分うつる', '卵をフライパンへ。「ライスを」が出たら、チキンライスをのせる', '「包む！」が出たら、フライパンをタップ', '焼けたらお皿へ。ライスは営業中も炒められる'] },
    { id: 'pan', icon: '🍳', cat: '道具', name: 'コンロを増やす', cost: 45000, after: [], max: 2, grow: 1.7, desc: '同時に使えるフライパンを1つ増やす' },
    { id: 'seat3', icon: '🪑', cat: 'お店', name: 'カウンター席', cost: 50000, after: [], desc: '3人まで座れる' },
    { id: 'fridge', icon: '🧊', cat: '道具', name: '大きな冷蔵庫', cost: 48000, after: [], desc: 'ハンバーグのタネを、24個まで仕込んでおける' },
    { id: 'napo', icon: '🍝', cat: 'メニュー', name: 'ナポリタン', cost: 62000, after: ['omu'], desc: 'パスタをゆでておき、炒めた野菜とまぜる', how: ['仕込み: パスタをゆで鍋へ。「湯切り！」が出たらタップで、4皿分の麺ができる', '切った野菜を、空いたフライパンへ', '「麺を」が出たら、ゆでた麺を足す', '「まぜる！」が出たら、フライパンをタップ。焼けたらお皿へ'] },
    { id: 'set', icon: '☕', cat: 'メニュー', name: 'セットメニュー', cost: 56000, after: [], desc: 'パン屋のパンと、カフェのコーヒーを付けられる', how: ['パンとコーヒーを、注文したお客さんへドラッグ。お皿はいらない', '減った分は、少しずつ届く'] },
    { id: 'stew', icon: '🍲', cat: 'メニュー', name: 'ビーフシチュー', cost: 78000, after: ['omu'], desc: '開店前に煮こんでおく。一度に6皿分できる', how: ['仕込み: 牛肉をフライパンで焼き、焼けたら鍋へ', '仕込み: 切った野菜も鍋へ。両方入ると、約20秒煮こむ', 'できたら、鍋からお皿へ。こげないので、待たせておける', '開店前にしか仕込めない。急げば、2回分まで作れる'] },
    { id: 'thick', icon: '🥘', cat: '道具', name: '厚いフライパン', cost: 67000, after: [], desc: '焼けたあと、こげるまでがゆっくりになる' },
    { id: 'plate5', icon: '🍽️', cat: '道具', name: '台とお皿を増やす', cost: 42000, after: [], desc: '台に5枚まで置ける。お皿も2枚増える' },
    { id: 'washer', icon: '🫧', cat: '自動化', name: '食器洗い機', cost: 58000, after: [], desc: '流しに下げたお皿を、自動で洗ってくれる' },
    { id: 'garnish', icon: '🥦', cat: '自動化', name: '野菜の下ごしらえ', cost: 73000, after: [], desc: '野菜を少しずつ切っておき、お皿のハンバーグにもそえてくれる' },
    { id: 'seat4', icon: '🪑', cat: 'お店', name: 'テーブル席', cost: 90000, after: ['seat3'], desc: '4人まで座れる' },
    { id: 'waiter', icon: '🛎️', cat: '自動化', name: '配膳の呼びりん', cost: 95000, after: [], desc: 'できた料理をお客さんへ運び、食べ終わったお皿を流しへ下げてくれる' },
    { id: 'staff', icon: '', look: 'goro', cat: 'スタッフ', name: 'ゴロウの火の番', cost: 106000, after: ['thick'], desc: '返す・包む・まぜると、火を弱めるのを、ゴロウがやってくれる' },
    C.DECO,
  ],
  core: ['omu', 'napo', 'stew', 'staff'],
  st: () => ({
    pan: [0, 1, 2, 3].map(() => newPan()), slot: [null, null, null, null, null], stock: { patty: 0, veg: 0, rice: 0, noodle: 0 }, board: { k: null, p: 0 },
    boil: { t: 0, n: 0 }, pot: { n: 0, t: 0, beef: false, veg: false }, dirty: [0, 0, 0, 0], sink: { n: 0, p: 0 }, side: { bread: 4, coffee: 4 }, sideT: 0, cutT: 0, serve: 0, out: [],
  }),
  // 前の版の保存（仕込みがないころ）: 営業の途中なら、その日の分を仕込みずみにして続ける
  fix(S) { if (!S.st.stock) { S.st = D.st(); Object.assign(S.st.stock, { patty: 12, veg: 6 }); if (has(S, 'stew')) S.st.pot.n = MAKE.stew; } },
  late: true, // 注文は、お客さんが来たときに決める（そのとき残っている料理だけ）
  ready: (S) => onSale(S).length > 0, // 出せる料理ができるまで、開店を待つ
  soldOut: (S) => !onSale(S).length,
  blocked: (S, i) => S.st.dirty[i] > 0,
  seats: (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2),
  gap: (S) => 26 / (1 + 0.09 * C.level(D, S) + Math.min(0.6, S.served / 350)),
  patience: (S, c) => 90 + 16 * (c.want.length - 1),
  want(S) {
    const w = [], one = () => { const m = mains(S).filter((k) => spare(S, k) - w.filter((x) => x === k).length > 0); if (m.length) w.push(m[Math.floor(Math.random() * m.length)]); };
    one(); if (S.served > 8 && Math.random() < 0.28) one();
    if (has(S, 'set')) for (const s of SIDE) if (Math.random() < 0.35) w.push(s);
    return { want: w, q: 0 };
  },
  tick(S, dt, emit) {
    const st = S.st;
    for (const c of S.cust) if (c.leave && !c.ate) { c.ate = true; st.dirty[c.slot] += mainsOf(c.got); } // 食べ終わったお皿は、席に残る
    for (let i = 0; i < nPan(S); i++) {
      const p = st.pan[i]; if (!p.k) continue;
      const K = COOK[p.k], a = p.c, add = canAdd(p), flip = canFlip(p);
      let r = (p.hi ? 1 : K.low && p.f ? 0.8 : 0.45) / K.t;
      if (p.c >= 1) r *= p.hi ? (has(S, 'thick') ? 0.55 : 1) : 0.12; // 焼けたあと弱火なら、ほとんど進まない
      if (wantLow(p)) p.h += r * dt;
      p.c += r * dt;
      if (K.flip && !p.f && p.c > T.flipB && p.hi) p.c += r * dt; // 返さないと、片面だけ早くこげる
      if ((!add && canAdd(p)) || (!flip && canFlip(p))) emit('done', 'pan:' + i);
      if (a < 1 && p.c >= 1) emit('brew', 'pan:' + i);
      if (has(S, 'staff')) { if (canFlip(p)) { p.f = true; emit(flipSnd(p)); } if ((p.c >= 1 || wantLow(p)) && p.hi) p.hi = false; }
    }
    if (st.pot.t > 0 && (st.pot.t -= dt) <= 0) { st.pot.t = 0; st.pot.n += MAKE.stew; emit('brew', 'pot'); }
    if (st.boil.t > 0 && (st.boil.t -= dt) <= 0) { st.boil.t = 0; st.boil.n = MAKE.noodle; emit('brew', 'boil'); }
    if (has(S, 'set')) { const wait = T.side * (S.perk.fast ? 0.5 : 1); if ((st.sideT += dt) > wait) { st.sideT = 0; for (const s of SIDE) st.side[s] = Math.min(6, st.side[s] + 1); } }
    if (has(S, 'garnish')) {
      if ((st.cutT += dt) > 4) { st.cutT = 0; if (st.stock.veg < 6) st.stock.veg++; }
      st.slot.forEach((s, i) => { if (s?.k === 'hamb0' && st.stock.veg > 0) { s.k = 'hamb'; st.stock.veg--; emit('done', 'slot:' + i); } });
    }
    if (has(S, 'washer') && st.sink.n > 0) wash(S, dt, T.washer, emit);
    if (has(S, 'waiter') && (st.serve -= dt) <= 0) {
      const d = st.dirty.findIndex((n) => n > 0); if (d >= 0) { clear(S, d); st.serve = 0.5; emit('set'); }
      else out: for (const c of C.byUrgency(S)) for (const k of left(c)) {
        const i = st.slot.findIndex((s) => s?.k === k);
        if (i >= 0) { c.q += st.slot[i].q; st.slot[i] = null; c.coming.push(k); C.send(S, c, 'dish:' + k, slotX(S, i), PZ); st.serve = 0.5; break out; }
        if (st.side[k] > 0) { st.side[k]--; c.coming.push(k); C.send(S, c, 'dish:' + k, k === 'bread' ? 1.16 : 1.84, WORK); st.serve = 0.5; break out; }
      }
    }
    if (S.practice || C.isPrep(S)) return;
    shortage(S, emit);
    for (const k of mains(S)) if (spare(S, k) <= 0 && !st.out.includes(k)) { st.out.push(k); emit('soldout', MENU[k].name); }
  },
  deliver(S, c, k, emit) { k = k.slice(5); c.coming.splice(c.coming.indexOf(k), 1); give(S, c, k, 0, emit); },
  canDrag(S, src) {
    const st = S.st, i = idx(src, 'pan'), j = idx(src, 'slot'), d = idx(src, 'dirty');
    if (src === 'patty') return st.stock.patty > 0 || prepOK(S);
    if (src === 'veg') return true;
    if (src === 'egg' || src === 'rice') return has(S, 'omu');
    if (src === 'noodle') return has(S, 'napo');
    if (src === 'beef') return has(S, 'stew') && prepOK(S);
    if (src === 'plates') return clean(S) > 0;
    if (src === 'tool') return true;
    if (src === 'sponge') return !has(S, 'washer');
    if (SIDE.includes(src)) return has(S, 'set') && st.side[src] > 0;
    if (src === 'pot') return st.pot.n > 0;
    if (d >= 0) return st.dirty[d] > 0;
    if (i >= 0) return !!st.pan[i].k;
    return j >= 0 && !!st.slot[j];
  },
  act(S, src, tgt, emit) {
    const { no, yes } = ops(emit), st = S.st, K = st.stock;
    const pi = idx(src, 'pan'), pt = idx(tgt, 'pan'), si = idx(src, 'slot'), t = idx(tgt, 'slot'), di = idx(src, 'dirty'), c = C.custOf(S, tgt);
    const plate = t >= 0 && st.slot[t]?.k === 'plate', P = pt >= 0 ? st.pan[pt] : null;
    const put = (k) => yes(() => { st.pan[pt] = newPan(k); }, 'steam');
    // 調理台の仕込み
    if (tgt === 'board' && (src === 'patty' || src === 'veg')) {
      if (src === 'patty' && !prepOK(S)) return no('タネの仕込みは、開店前だけ');
      if (st.board.k) return no('いまの仕込みが終わってから');
      if (!room(S, src)) return no(src === 'patty' ? 'もうタネを置く場所がない' : '切った野菜は、もう十分');
      return yes(() => { st.board = { k: src, p: 0 }; });
    }
    if (src === 'tool') return tgt === 'board' && st.board.k ? { ok: true, hold: true } : no('ひき肉か野菜を、調理台に置いてから');
    if (src === 'sponge') return tgt === 'sink' && st.sink.n > 0 ? { ok: true, hold: true } : no(st.sink.n ? '流しの上で持ったままにして洗おう' : '洗うお皿は、まだないよ');
    if (di >= 0) return tgt === 'sink' ? yes(() => clear(S, di)) : no('食べ終わったお皿は、流しへ');
    if (src === 'patty') return !P ? no('タネはフライパンへ') : K.patty < 1 ? no('先に調理台でこねよう') : P.k ? no('そのフライパンは使っているよ') : yes(() => { K.patty--; st.pan[pt] = newPan('hamb'); }, 'steam');
    if (src === 'egg') return !P ? no('卵はフライパンへ') : P.k ? no('そのフライパンは使っているよ') : put('omu');
    if (src === 'beef') return !P ? no(tgt === 'pot' ? '先にフライパンで焼こう' : '牛肉はフライパンへ') : P.k ? no('そのフライパンは使っているよ') : put('beef');
    if (src === 'rice') {
      if (!P) return no('フライパンへ');
      if (P.k === 'omu' && !P.a) return burnt(P) ? no('こげちゃった。ゴミ箱へ') : !canAdd(P) ? no('卵が半熟になってから') : K.rice < 1 ? no('先にチキンライスを炒めよう') : yes(() => { K.rice--; P.a = true; }, 'milk');
      return P.k ? no('そのフライパンは使っているよ') : !room(S, 'rice') ? no('チキンライスは、もう十分') : put('rice');
    }
    if (src === 'noodle') {
      if (tgt === 'boil') return st.boil.t || st.boil.n ? no('ゆで鍋は使っているよ') : !room(S, 'noodle') ? no('ゆでた麺は、もう十分') : yes(() => (st.boil.t = T.boil), 'pour');
      if (P?.k === 'napo' && !P.a) return burnt(P) ? no('こげちゃった。ゴミ箱へ') : !canAdd(P) ? no('野菜に火が通ってから') : K.noodle < 1 ? no('先にパスタをゆでよう') : yes(() => { K.noodle--; P.a = true; }, 'steam');
      return no(P ? '先に切った野菜を炒めよう' : 'ゆで鍋か、野菜のフライパンへ');
    }
    if (src === 'veg') {
      if (K.veg < 1) return no('先に調理台で切ろう');
      if (t >= 0) return st.slot[t]?.k === 'hamb0' ? yes(() => { st.slot[t].k = 'hamb'; K.veg--; }, 'done') : no('お皿のハンバーグにそえよう');
      if (tgt === 'pot') return !prepOK(S) ? no('シチューの仕込みは、開店前だけ') : potBusy(S) ? no('鍋がいっぱい') : st.pot.veg ? no('野菜はもう入っているよ') : yes(() => { K.veg--; st.pot.veg = true; simmer(S); }, 'pour');
      if (P) return !has(S, 'napo') ? no('調理台か、お皿のハンバーグへ') : P.k ? no('そのフライパンは使っているよ') : yes(() => { K.veg--; st.pan[pt] = newPan('napo'); }, 'steam');
      return no('調理台か、料理へ');
    }
    if (src === 'plates') { const to = t >= 0 && !st.slot[t] ? t : st.slot.findIndex((x, i) => i < nSlot(S) && !x); return clean(S) < 1 ? no('きれいなお皿がない。洗おう') : t < 0 && tgt !== 'any' ? no('お皿は台へ') : to < 0 ? no('台がいっぱい') : yes(() => (st.slot[to] = { k: 'plate', q: 1 })); }
    if (src === 'pot') return plate ? yes(() => { st.slot[t] = { k: 'stew', q: 1 }; st.pot.n--; }, 'pour') : no(t >= 0 ? '先にお皿を置こう' : 'お皿へよそおう');
    if (SIDE.includes(src)) return c && left(c).includes(src) ? yes(() => { st.side[src]--; give(S, c, src, 0, emit); }, 'give') : no('注文したお客さんへ');
    if (pi >= 0) {
      const p = st.pan[pi], R = COOK[p.k], free = () => { st.pan[pi] = newPan(); };
      if (tgt === 'trash') return yes(free, 'trash');
      if (burnt(p)) return no('こげちゃった。ゴミ箱へ');
      const wait = canFlip(p) ? `先に${R.flip}` : canAdd(p) ? `先に${ADD[R.add]}` : 'まだ焼けていないよ';
      if (R.to === 'rice') return tgt !== 'rice' ? no('できたライスは、器へ') : ready(p) ? yes(() => { K.rice += MAKE.rice; free(); }) : no(wait);
      if (R.to === 'pot') return tgt !== 'pot' ? no('焼いた牛肉は、鍋へ') : !ready(p) ? no(wait) : potBusy(S) ? no('鍋がいっぱい') : st.pot.beef ? no('お肉はもう入っているよ') : yes(() => { st.pot.beef = true; free(); simmer(S); }, 'pour');
      if (!plate) return no(t >= 0 ? '先にお皿を置こう' : 'お皿へ盛りつけよう');
      if (!ready(p)) return no(wait);
      return yes(() => { st.slot[t] = { k: p.k === 'hamb' ? 'hamb0' : p.k, q: p.c > T.good ? 0.4 : 1 - 0.6 * Math.min(1, Math.max(0, p.h - 0.12) / T.hard) }; free(); }); // 弱火にするまでの少しの間は、減らさない
    }
    if (si >= 0) {
      const s = st.slot[si];
      if (tgt === 'trash') return yes(() => { if (s.k !== 'plate') st.sink.n++; st.slot[si] = null; }, 'trash'); // 料理だけ捨てて、お皿は流しへ
      if (t >= 0) return st.slot[t] ? no() : yes(() => { st.slot[t] = s; st.slot[si] = null; });
      if (!c) return no('お客さんへ渡そう');
      if (s.k === 'plate') return no('からっぽのお皿だよ');
      if (s.k === 'hamb0') return no('野菜をそえてから');
      if (!left(c).includes(s.k)) return no('ご注文とちがうよ');
      return yes(() => { st.slot[si] = null; give(S, c, s.k, s.q, emit); }, 'give');
    }
    return no();
  },
  // 調理台でこねる・切る、流しで洗う。どちらも、道具を上で持ったままにする
  hold(S, dt, src, tgt, emit) {
    const b = S.st.board;
    if (src === 'sponge' && tgt === 'sink' && S.st.sink.n > 0) { wash(S, dt, T.wash, emit); return true; }
    if (src !== 'tool' || tgt !== 'board' || !b.k) return false;
    if ((b.p += dt / (b.k === 'patty' ? T.knead : T.cut)) >= 1) { S.st.stock[b.k] += MAKE[b.k]; S.st.board = { k: null, p: 0 }; emit('done', 'board'); }
    return true;
  },
  holdSnd: (src) => (src === 'sponge' ? 'kettle' : 'crunch'),
  tap(S, id, emit) {
    const st = S.st, i = idx(id, 'knob'), j = idx(id, 'pan'), d = idx(id, 'dirty'), p = st.pan[j];
    if (i >= 0) { st.pan[i].hi = !st.pan[i].hi; emit('tap'); return { ok: true }; }
    if (p && canFlip(p)) { p.f = true; emit(flipSnd(p), id); return { ok: true }; }
    if (p?.k === 'rice' && ready(p)) return D.act(S, id, 'rice', emit);
    if (id === 'boil' && st.boil.n) { st.stock.noodle += st.boil.n; st.boil.n = 0; emit('pour'); return { ok: true }; }
    if (d >= 0 && st.dirty[d]) return D.act(S, id, 'sink', emit);
    if (id === 'plates') return D.act(S, 'plates', 'any', emit);
    return null;
  },
  // over: いま重ねている所。材料は、仕込む所の上では生の姿になる
  carry(S, src, over) {
    const st = S.st, i = idx(src, 'pan'), j = idx(src, 'slot'), d = idx(src, 'dirty');
    if (i >= 0) return 'food:' + foodKey(st.pan[i]);
    if (j >= 0) return 'dish:' + st.slot[j].k;
    if (d >= 0) return 'dirty:' + st.dirty[d];
    if (src === 'patty' || src === 'veg' || src === 'rice' || src === 'noodle') { const o = idx(over, 'pan'); return 'one:' + src + (st.stock[src] < 1 || over === 'board' || over === 'boil' || (src === 'rice' && o >= 0 && !st.pan[o].k) ? ':raw' : ''); }
    return src === 'pot' ? 'ladle' : SIDE.includes(src) ? 'dish:' + src : src === 'plates' ? 'dish:plate' : src === 'tool' ? toolOf(S) : src;
  },
  view(S) {
    const st = S.st, v = [], n = nSlot(S), np = nPan(S), prep = prepOK(S), K = st.stock;
    for (let i = 0; i < n; i++) { const s = st.slot[i]; v.push({ id: 'slot:' + i, k: 'mat', x: slotX(S, i), z: PZ, src: !!s, drop: [3.7 / n, 0.7, 0.8], in: s ? 'dish:' + s.k : null, inAt: [0, 0.03, 0], tag: s?.k === 'hamb0' ? '野菜を' : '' }); }
    st.dirty.forEach((m, i) => { if (m) v.push({ id: 'dirty:' + i, k: 'dirty:' + m, x: C.seatX(D.seats(S), i), z: -2.62, s: 0.95, src: true, tap: true, tag: '下げる' }); });
    const shelf = ['plates', 'patty', ...(has(S, 'omu') ? ['egg', 'rice'] : []), ...(has(S, 'napo') ? ['noodle'] : []), 'veg', ...(has(S, 'stew') && prep ? ['beef'] : [])];
    shelf.forEach((k, i) => {
      const m = K[k], out = k === 'patty' && !m && !prep;
      v.push({ id: k, k: k === 'plates' ? 'plates:' + Math.min(5, clean(S)) : m == null ? k : `stk:${k}:${out ? 'out' : Math.min(6, m)}`, x: -2.05 + (i + 0.5) * (4.1 / shelf.length), z: SHELF, s: shelf.length > 6 ? 0.95 : 1.1, src: D.canDrag(S, k), tap: k === 'plates', drop: k === 'rice' ? [0.6, 0.6, 0.6] : null,
        label: k === 'plates' ? `お皿${clean(S)}` : out ? (spare(S, 'hamb') > 0 ? 'タネなし' : '売り切れ') : m ? NAME[k] + m : RAW[k], chip: out ? 'out' : m === 0 ? 'raw' : '' });
    });
    const boil = has(S, 'napo'), pot = has(S, 'stew'), tot = np + (boil ? 1 : 0) + (pot ? 1 : 0), two = tot > 3; // 4つからは2段に
    const at = (i) => (two ? [-1.95 + ((i % 3) + 0.5) * 1.3, i < 3 ? 0.08 : 1.12] : [-1.95 + (i + 0.5) * (3.9 / tot), 0.35]), s = two ? 0.88 : 1.12, drop = [1.2, 0.8, two ? 0.8 : 0.9];
    for (let i = 0; i < np; i++) {
      const p = st.pan[i], [x, z] = at(i), R = p.k && COOK[p.k], add = canAdd(p), flip = canFlip(p), low = wantLow(p);
      v.push({ id: 'pan:' + i, k: 'pan', x, z, s, src: !!p.k, tap: true, drop, flame: p.k ? (p.hi ? 2 : 1) : 0, smoke: !!p.k && p.c > T.good, flipped: p.k === 'hamb' && p.f, in: p.k ? 'food:' + foodKey(p) : null, inAt: [0, 0.17, 0],
        bar: p.k && p.c < 1 ? p.c : null, warn: p.k && p.c >= 1 && !burnt(p) ? (p.c - 1) / (T.burn - 1) : null, tag: !p.k ? '' : burnt(p) ? 'こげた…' : add ? ADD[R.add] : flip ? R.flip + '！' : low ? '弱火に' : ready(p) ? (R.to === 'rice' ? '器へ！' : R.to === 'pot' ? '鍋へ！' : '焼けた！') : '', hot: add || flip || low });
      v.push({ id: 'knob:' + i, k: `knob:${p.hi ? 2 : 1}${two ? ':s' : ''}`, x: two ? x - 0.58 : x, z: z + (two ? 0.06 : 0.66), s: 1, /* 2段のときは、つまみをコンロの左に */ tap: true, label: p.hi ? '強火' : '弱火', lz: 0.12, chip: p.hi ? 'hi' : 'lo' });
    }
    if (boil) { const [x, z] = at(np), b = st.boil; v.push({ id: 'boil', k: 'boil:' + (b.n ? 2 : b.t ? 1 : 0), x, z, s, tap: true, drop, flame: b.t > 0 ? 2 : 0, steam: b.t > 0 || b.n > 0, bar: b.t > 0 ? 1 - b.t / T.boil : null, tag: b.n ? '湯切り！' : '', hot: b.n > 0, label: b.t ? 'ゆで中' : b.n ? '' : 'ゆで鍋' }); }
    if (pot) { const [x, z] = at(tot - 1), q = st.pot, out = !q.n && !q.t && !prep; v.push({ id: 'pot', k: q.n || q.t ? 'pot' : 'potE', x, z, s: s * 0.95, src: q.n > 0, drop, flame: q.t > 0 ? 1 : 0, steam: q.n > 0, bar: q.t > 0 ? 1 - q.t / T.stew : null, chip: out ? 'out' : '', label: q.t ? '煮こみ中' : q.beef ? 'あと野菜' : q.veg ? 'あと牛肉' : q.n ? `あと${q.n}皿` : out ? '売り切れ' : '牛肉と野菜' }); }
    // 手前: 調理台と流し
    const b = st.board, side = has(S, 'set'), wx = side ? 0.08 : 1.05;
    v.push({ id: 'board', k: 'gboard:' + (b.k ? b.k + (b.p > 0.5 ? ':2' : ':1') : '0'), x: -1.35, z: WORK, s: 1, drop: [1.3, 0.6, 0.85], bar: b.k ? b.p : null });
    v.push({ id: 'tool', k: toolOf(S), x: -1.35, z: WORK + 0.55, s: 1, src: true, rest: null });
    v.push({ id: 'sink', k: `sink:${Math.min(5, st.sink.n)}:${has(S, 'washer') ? 1 : 0}`, x: wx, z: WORK, s: 1, drop: [1.2, 0.6, 0.85], bar: st.sink.n && st.sink.p > 0 ? st.sink.p : null, label: st.sink.n ? `洗い物${st.sink.n}` : has(S, 'washer') ? '食器洗い機' : '流し', lz: has(S, 'washer') ? 0.55 : 0.36 });
    if (!has(S, 'washer')) v.push({ id: 'sponge', k: 'sponge', x: wx - 0.72, z: WORK + 0.08, s: 1, src: true });
    if (side) SIDE.forEach((k, i) => v.push({ id: k, k, x: 1.16 + i * 0.68, z: WORK, s: 1, src: st.side[k] > 0, label: `${NAME[k]}${st.side[k]}` }));
    return v;
  },
  advise(S) {
    const st = S.st, K = st.stock, cs = C.byUrgency(S), prep = C.isPrep(S), m = S.practice ? mains(S).filter((k) => S.practice === k || (S.practice === 'set' && k === 'hamb')) : mains(S), on = (k) => m.includes(k);
    const free = st.pan.findIndex((p, i) => i < nPan(S) && !p.k), nFree = st.pan.filter((p, i) => i < nPan(S) && !p.k).length;
    // いま火にかけている物
    for (let i = 0; i < nPan(S); i++) {
      const p = st.pan[i], id = 'pan:' + i;
      if (canFlip(p)) return { tap: id }; if (burnt(p)) return { from: id, to: 'trash' };
      if (canAdd(p) && K[COOK[p.k].add] > 0) return { from: COOK[p.k].add, to: id };
      if (wantLow(p)) return { tap: 'knob:' + i };
      if (ready(p) && p.k === 'rice') return { tap: id };
      if (ready(p) && p.k === 'beef' && C.check(D, S, id, 'pot').ok) return { from: id, to: 'pot' };
    }
    if (st.boil.n) return { tap: 'boil' };
    if (!has(S, 'waiter')) for (const c of cs) for (const k of left(c)) {
      const i = st.slot.findIndex((s) => s?.k === k); if (i >= 0) return { from: 'slot:' + i, to: 'cust:' + c.id };
      if (SIDE.includes(k) && st.side[k] > 0) return { from: k, to: 'cust:' + c.id };
    }
    const work = st.board.k ? { from: 'tool', to: 'board', hold: true } : null, cut = work || { from: 'veg', to: 'board' };
    const h0 = st.slot.findIndex((s) => s?.k === 'hamb0'); if (h0 >= 0 && !has(S, 'garnish')) return K.veg > 0 ? { from: 'veg', to: 'slot:' + h0 } : cut;
    const need = []; for (const c of cs) for (const k of left(c)) if (!SIDE.includes(k)) need.push(k);
    const take = (k) => { const i = need.indexOf(k); if (i >= 0) need.splice(i, 1); return i >= 0; };
    for (const s of st.slot) if (s && s.k !== 'plate') take(s.k === 'hamb0' ? 'hamb' : s.k);
    const washing = !has(S, 'washer') && st.sink.n > 0 ? { from: 'sponge', to: 'sink', hold: true } : null;
    const pl = st.slot.findIndex((s) => s?.k === 'plate'), fr = st.slot.findIndex((s, i) => i < nSlot(S) && !s);
    const plate = (from) => (pl >= 0 ? { from, to: 'slot:' + pl } : fr < 0 ? null : clean(S) > 0 ? { from: 'plates', to: 'slot:' + fr } : washing);
    const rd = st.pan.map((p, i) => [p, i]).filter(([p]) => ready(p) && !COOK[p.k].to).sort((a, b) => b[0].c - a[0].c);
    for (const [p, i] of rd) if (need.includes(p.k)) { const a = plate('pan:' + i); if (a) return a; }
    if (need.includes('stew') && st.pot.n > 0) { const a = plate('pot'); if (a) return a; }
    for (let i = 0; i < nPan(S); i++) { const p = st.pan[i]; if (p.k && p.c >= 1 && p.hi) return { tap: 'knob:' + i }; }
    const dirty = st.dirty.findIndex((n) => n > 0); if (dirty >= 0 && !has(S, 'waiter')) return { tap: 'dirty:' + dirty };
    if (work) return work;
    // 注文の分を焼く
    for (const p of st.pan) if (p.k) take(p.k);
    const making = (k) => st.pan.some((p) => p.k === k), stockRice = K.rice > 0 || making('rice'), stockNood = K.noodle > 0 || st.boil.t > 0;
    if (free >= 0) for (const k of need) {
      const to = 'pan:' + free;
      if (k === 'hamb' && K.patty > 0) return { from: 'patty', to };
      if (k === 'omu') return K.rice > 0 ? { from: 'egg', to } : !stockRice ? { from: 'rice', to } : null;
      if (k === 'napo' && K.noodle > 0) return K.veg > 0 ? { from: 'veg', to } : cut;
      if (k === 'napo' && !stockNood) return { from: 'noodle', to: 'boil' };
    }
    if (S.practice && !need.length) return null;
    if (washing && (!prep || S.practice)) return washing;
    // 仕込み: 開店前だけの物を先に
    if (prepOK(S)) {
      const goal = S.practice ? 1 : Math.min(maxOf(S, 'patty'), Math.ceil(36 / m.length / MAKE.patty) * MAKE.patty);
      const q = st.pot, stew = on('stew') && !potBusy(S) && (S.practice ? !q.n : true);
      if (on('hamb') && K.patty < Math.min(goal, 4)) return { from: 'patty', to: 'board' };
      if (stew && !q.beef && !making('beef') && free >= 0) return { from: 'beef', to: 'pan:' + free };
      if (K.veg < 1) return cut;
      if (stew && !q.veg) return { from: 'veg', to: 'pot' };
      if (on('hamb') && K.patty < goal && room(S, 'patty')) return { from: 'patty', to: 'board' };
    }
    if (on('napo') && K.noodle < (S.practice ? 1 : 3) && !st.boil.t) return { from: 'noodle', to: 'boil' };
    if (on('omu') && K.rice < (S.practice ? 1 : 3) && !making('rice') && free >= 0 && (prep || nFree > 1 || S.practice)) return { from: 'rice', to: 'pan:' + free };
    if (K.veg < 3 && !S.practice) return cut;
    if (fr < 0 && !need.length) { const w = st.slot.findIndex((s) => s && s.k !== 'plate'); if (w >= 0 && cs.length) return { from: 'slot:' + w, to: 'trash' }; }
    return null;
  },
};
const SHELF = -1.2, WORK = 2.12; // 材料の棚と、手前の調理台・流しの奥行き
const ADD = { rice: 'ライスを', noodle: '麺を' };
const NAME = { patty: 'タネ', veg: '野菜', rice: 'ライス', noodle: '麺', bread: 'パン', coffee: 'コーヒー' }; // 仕込んだあとの名前
const RAW = { patty: 'ひき肉', veg: '野菜', rice: 'ごはん', noodle: 'パスタ', egg: '卵', beef: '牛肉' };
const slotX = (S, i) => -2.05 + (i + 0.5) * (3.8 / nSlot(S));
const toolOf = (S) => (S.st.board.k === 'patty' ? 'spat' : 'knife');
const foodKey = (p) => `${p.k}:${tone(p)}:${p.f ? 2 : p.a ? 1 : 0}`;
const potBusy = (S) => S.st.pot.t > 0 || S.st.pot.n + MAKE.stew > MAX.stew;
function simmer(S) { const q = S.st.pot; if (q.beef && q.veg) Object.assign(q, { beef: false, veg: false, t: T.stew }); }
const left = (c) => { const l = [...c.want]; for (const x of [...c.got, ...c.coming]) { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); } return l; };
function give(S, c, k, q, emit) {
  c.got.push(k); c.q += q;
  if (left(c).length || c.coming.length) return;
  checkout(S, c, emit);
}
function checkout(S, c, emit) {
  for (const x of c.want) C.count(S, x);
  const n = c.want.filter((x) => !SIDE.includes(x)).length;
  if (c.want.length > n) C.count(S, 'setm');
  C.pay(S, c, emit, c.want.reduce((a, x) => a + MENU[x].price, 0), c.q / n);
}
export const orderOf = (c) => ({ all: c.want, left: left(c), coming: c.coming });
export default D;
