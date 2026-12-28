// 洋食屋「開店前に仕込んで、いくつもの火加減を同時に見る」
// 仕込み（開店前だけ）: 野菜を切る、卵を溶く、タネをこねる、シチューを煮こむ。足りなくなった料理は、その日は売り切れ
// 調理: フライパンごとに、弱火・強火の切りかえ、具を足すタイミング、返すタイミングを見る。パスタは注文が入ってから1皿分ずつゆで、のびる前に使う / 片付け: 席のお皿を下げて、流しで洗う
import * as C from './core.js';
const { has, lv, ops, PZ } = C;

// t: 強火で焼きあがるまでの秒数 / add: とちゅうで足す物（addA から） / flip: とちゅうで一度する事（flipA から） / low: 返したあとは弱火で、中まで火を通す / to: 焼けたら移す先（なければお皿）
export const COOK = {
  hamb: { name: 'ハンバーグ', t: 12, flip: '返す', flipA: 0.4, low: true },
  omu: { name: '卵', t: 8 }, // 焼くだけ。焼けたら、お皿のケチャップライスにのせる
  base: { name: '炒めた野菜', t: 9, add: 'any', addA: 0.3 }, // 足した物で、ケチャップライスかナポリタンになる
  napo: { name: 'ナポリタン', t: 10, flip: 'まぜる', flipA: 0.55 },
  rice: { name: 'ケチャップライス', t: 8, flip: '炒める', flipA: 0.55, to: 'rice' },
};
export const MENU = {
  hamb: { name: 'ハンバーグ', price: 980 }, omu: { name: 'オムライス', price: 850 }, napo: { name: 'ナポリタン', price: 880 }, stew: { name: 'ビーフシチュー', price: 1150 },
  bread: { name: 'パン', price: 180 }, coffee: { name: 'コーヒー', price: 300 },
};
const SIDE = ['bread', 'coffee'];
// make: 1回の仕込みでできる数 / max: 置いておける数
const MAKE = { patty: 4, veg: 8, egg: 6, rice: 3, stew: 12 }, MAX = { patty: 12, veg: 24, egg: 12, rice: 6 };
// 仕込みの台: 材料は、台が空くと自動で出てくる。材料 → 台・使う道具・かかる秒数。肉・卵・野菜で台も道具も分け、開店したら片付ける
const CRACK = 3; // 卵を割る回数。割り終わったら、混ぜられる
const PREP = { veg: { at: 'board', tool: 'knife', t: 1.5 }, egg: { at: 'bowl', tool: 'whisk', t: 1.5 }, patty: { at: 'meat', tool: 'spat', t: 1.8 } };
const STATION = Object.fromEntries(Object.entries(PREP).map(([k, p]) => [p.at, k])), TOOL = Object.fromEntries(Object.entries(PREP).map(([k, p]) => [p.tool, k]));
// sear・saute: シチューの牛肉・野菜を、鍋で炒める秒数 / stew: 煮こむ秒数 / stir: かき混ぜる間隔 / stick: 混ぜないと、底がこげ始めるまで / stewVeg: 1鍋に使う野菜
// cool: 火を止めてから、冷めて出せなくなるまで / thick: 厚いフライパンなら、その何倍か
// boil: パスタがゆであがるまで / al: ゆであがってから、おいしく使える秒数 / soft: のびて使えなくなるまで
export const T = { flipB: 0.85, good: 1.45, burn: 1.75, hard: 0.3, sear: 5, saute: 4, stew: 30, stir: 8, stick: 8, stewVeg: 2, boil: 9, al: 6, soft: 14, side: 9, wash: 0.7, washer: 2.2, cool: 12, thick: 3 };
const mains = (S) => ['hamb', 'omu', 'napo', 'stew'].filter((k) => k === 'hamb' || has(S, k));
const nPan = (S) => 2 + lv(S, 'pan');
const nSlot = (S) => (has(S, 'plate5') ? 5 : 4);
const nPlate = (S) => (has(S, 'plate5') ? 9 : 7);
const maxOf = (S, k) => ((k === 'patty' || k === 'egg') && has(S, 'fridge') ? 24 : MAX[k]);
const room = (S, k) => S.st.stock[k] + MAKE[k] <= maxOf(S, k);
const idx = (id, p) => (id?.startsWith(p + ':') ? +id.slice(p.length + 1) : -1);
const newPan = (k = null) => ({ k, c: 0, f: false, a: false, h: 0, hi: true, off: false, cool: 0 }); // c 火の通り / a 具を足した / f 返した / h 弱火にしなかった分 / off 火を止めた / cool 止めてからの秒数
const burnt = (p) => p.k && p.c >= T.burn;
const coolAt = (S) => T.cool * (has(S, 'thick') ? T.thick : 1);
const cools = (p) => p.k && !COOK[p.k].to && p.k !== 'base'; // 冷めるのは、そのままお客さんに出す料理だけ
const cold = (S, p) => cools(p) && p.cool >= coolAt(S), dead = (S, p) => burnt(p) || cold(S, p); // 冷めた / もう出せない
const canAdd = (p) => p.k && COOK[p.k].add && !p.a && p.c >= COOK[p.k].addA && p.c < T.burn;
const canFlip = (p) => p.k && COOK[p.k].flip && !p.f && (p.a || !COOK[p.k].add) && p.c >= COOK[p.k].flipA && p.c < T.burn;
const wantLow = (p) => p.k && COOK[p.k].low && p.f && p.c < 1 && p.hi;
const flipSnd = (p) => (p.k === 'hamb' ? 'flip' : 'grind');
// 焼き色。ハンバーグは上の面の色なので、返すまでは焼き目が見えない（f・g: 返したあと、まだ焼けていない）
const tone = (p) => (burnt(p) ? 'b' : p.k === 'hamb' && p.f && p.c < 1 ? (p.c > 0.5 ? 'g' : 'f') : p.c >= 1 && (p.k !== 'hamb' || p.f) ? 'd' : p.c > 0.5 ? 'm' : 'r');
const ready = (p) => p.k && p.c >= 1 && p.c < T.burn && (p.f || !COOK[p.k].flip) && (p.a || !COOK[p.k].add);
const boiled = (S) => S.st.boil.on && S.st.boil.t >= T.boil, over = (S) => S.st.boil.t - T.boil, soggy = (S) => boiled(S) && over(S) >= T.soft; // ゆであがった / そこからの秒数 / のびた
const riceOK = (S) => has(S, 'omu') && (!!S.practice || !C.isPrep(S)); // ライスを炒めるのは、開店してから
const prepOK = (S) => !!S.practice || C.isPrep(S); // タネとシチューを仕込める時間か

// 仕込みの台を出しておくか。出している間は、流しとパン・コーヒーをしまう
const NEED = { hamb: ['patty', 'veg'], set: ['patty', 'veg'], omu: ['veg', 'egg'], napo: ['veg'], stew: ['veg'] };
const begun = (w) => w.on && w.p > 0.5; // 開店までに仕上がるとみなす
const table = (S) => (S.practice ? NEED[S.practice].some((k) => S.st.stock[k] < 1) || Object.values(S.st.work).some((w) => w.on) : C.isPrep(S));
// 台に、つぎの材料を出す（手をつけた物は、そのまま）
function refill(S) {
  for (const [at, k] of Object.entries(STATION)) { const w = S.st.work[at]; if (!w.p && !w.c) w.on = (k !== 'egg' || has(S, 'omu')) && room(S, k) && (!S.practice || (NEED[S.practice].includes(k) && S.st.stock[k] < 1)); }
}

// ---------- 売り切れ ----------
// 注文の一覧 l を作るのに、足りない材料の数。0 なら全部作れる
function lack(S, l) {
  const st = S.st, K = st.stock, n = (k) => l.filter((x) => x === k).length, slot = (k) => st.slot.filter((s) => s?.k === k).length, pan = (f) => st.pan.filter((p) => p.k && !dead(S, p) && f(p)).length;
  const have = (k) => K[k] + (begun(st.work[PREP[k].at]) ? MAKE[k] : 0), up = (x) => Math.max(0, x);
  const h = up(n('hamb') - slot('hamb')), patty = up(h - slot('hamb0') - pan((p) => p.k === 'hamb'));
  const o = up(n('omu') - slot('omu')), egg = up(o - pan((p) => p.k === 'omu'));
  const fry = Math.ceil(up(o - slot('omu0') - K.rice - MAKE.rice * pan((p) => p.k === 'rice')) / MAKE.rice), napo = up(n('napo') - slot('napo') - pan((p) => p.k === 'napo'));
  const veg = h + up(fry + napo - pan((p) => p.k === 'base')), stew = up(n('stew') - slot('stew'));
  return up(patty - have('patty')) + up(egg - have('egg')) + up(veg - have('veg')) + up(stew - st.pot.n - (st.pot.t > 0 ? MAKE.stew : 0));
}
const orders = (S) => C.active(S).flatMap(left).filter((k) => !SIDE.includes(k));
const onSale = (S, w = []) => { const l = [...orders(S), ...w.filter((k) => !SIDE.includes(k))]; return mains(S).filter((k) => !lack(S, [...l, k])); }; // いま注文を受けられる料理
// 「売り切れ」と知らせてよい料理か。注文を止めるのは onSale が先で、知らせるのは、最後の食材で作った料理を出すか捨てるかしたあと
const FROM = { hamb: ['hamb'], omu: ['omu', 'rice', 'base'], napo: ['napo', 'base'], stew: [] };
function gone(S, k) {
  if (!lack(S, [k])) return false; // まだ作れる（ほかの注文の分に取ってあるだけのときも）
  const cs = C.active(S);
  return !cs.some((c) => left(c).includes(k) || c.coming.includes(k)) && !(cs.length && S.st.pan.some((p) => FROM[k].includes(p.k))); // こげた物、冷めた物は、捨てるまで
}
// こがしたり使いすぎたりして、受けた注文の分が足りなくなったら、ほかの料理に替えてもらう。何もなければ、あやまって帰ってもらう
function shortage(S, emit) {
  for (let n = lack(S, orders(S)); n > 0; n = lack(S, orders(S))) {
    let hit = null;
    for (const c of C.active(S).reverse()) for (const k of left(c)) { if (hit || SIDE.includes(k)) continue; const l = orders(S); l.splice(l.indexOf(k), 1); if (lack(S, l) < n) hit = [c, k, l]; }
    if (!hit) return;
    const [c, k, l] = hit, less = lack(S, l), i = c.want.lastIndexOf(k), to = mains(S).find((m) => m !== k && lack(S, [...l, m]) <= less);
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

// 仕込みのやり方。use: 使う料理（どれも出していない店では、のせない）
const PREP_HOW = [
  { icon: '🥕', name: '切った野菜', use: ['hamb', 'omu', 'napo', 'stew'], how: '包丁をまな板の上で持っていると、8つ分が切れる。つぎの野菜は、自動で出てくる' },
  { icon: '🥩', name: 'タネ', use: ['hamb'], how: 'へらを肉用の台の上で持っていると、4つできる' },
  { icon: '🥚', name: '卵液', use: ['omu'], how: 'ボウルを3回タップして卵を割る。泡立て器を上で持っていると混ざって、6皿分できる' },
  { icon: '🍲', name: 'シチュー', use: ['stew'], how: '鍋で牛肉を炒め、つぎに切った野菜を炒める。水とルーを入れたら、約30秒煮る。「かき混ぜる！」が出たら鍋をタップ。1日1鍋で、12皿分できる' },
];

const D = {
  id: 'grill', name: '洋食屋', sign: 'グリル ゴロウ', icon: '🍳', menu: MENU, color: '#c0483a', wall: 0xead2b4,
  think: 'つまみをタップで弱火・強火。焼けたあとは、火を止められる。こげないかわりに、冷めていく',
  // 「やり方」は、仕込み（prepHow）、メニュー別の作り方（first と SHOP の how）、盛りつけと片付け（how）の順に出す
  prepHow: {
    text: '開店は11時。その前に、材料をそろえておく。足りなくなった料理は、その日は売り切れ',
    list: (S) => PREP_HOW.filter((x) => x.use.some((k) => mains(S).includes(k))).map((x) => ({ ...x, use: x.use.filter((k) => mains(S).includes(k)).map((k) => MENU[k].name).join('・') })),
  },
  how: ['焼けたら、つまみをタップで火を止められる。こげないかわりに冷めていき、冷めた料理は出せない', 'お皿を台に置き、焼けた料理をこげる前に盛りつけて、お客さんへドラッグ', '食べ終わったお皿は、タップで流しへ下げる。下げるまで、その席に次の人は座れない', 'スポンジを流しの上で持っていると、お皿が洗える。お皿の数には限りがある'],
  first: { id: 'hamb', icon: '🥩', cat: 'メニュー', name: 'ハンバーグ', how: ['タネをフライパンへ。「返す！」が出たら、フライパンをタップ', '返したら、つまみをタップして弱火に。強火のままだと、かたくなってチップが減る', '焼けたらお皿へ。切った野菜をそえる'] },
  SHOP: [
    { id: 'omu', icon: '🥚', cat: 'メニュー', name: 'オムライス', cost: 39000, after: [], desc: '野菜とごはんを炒めたケチャップライスに、焼いた卵をのせる', how: ['切った野菜を空いたフライパンへ。「ごはんを」が出たら、ごはんを足す', '「炒める！」が出たらタップ。できたらもう一度タップで、ケチャップライスが器に3皿分うつる', 'お皿を台に置き、ケチャップライスを盛る', '卵液をフライパンへ。「焼けた！」が出たら、お皿のケチャップライスにのせる'] },
    { id: 'pan', icon: '🍳', cat: '道具', name: 'コンロを増やす', cost: 45000, after: [], max: 2, grow: 1.7, desc: '同時に使えるフライパンを1つ増やす' },
    { id: 'seat3', icon: '🪑', cat: 'お店', name: 'カウンター席', cost: 50000, after: [], desc: '3人まで座れる' },
    { id: 'fridge', icon: '🧊', cat: '道具', name: '大きな冷蔵庫', cost: 48000, after: [], desc: 'ハンバーグのタネと卵液を、24皿分まで仕込んでおける' },
    { id: 'napo', icon: '🍝', cat: 'メニュー', name: 'ナポリタン', cost: 62000, after: ['omu'], desc: '注文が入ってからパスタをゆで、炒めた野菜とまぜる', how: ['注文が入ったら、パスタをゆで鍋へ。1皿分ずつゆでる', 'ゆでている間に、切った野菜を空いたフライパンへ', '「ゆでたて！」が出たら、鍋から野菜のフライパンへ。置いておくと麺がのびて、チップが減る', '「まぜる！」が出たら、フライパンをタップ。焼けたらお皿へ'] },
    { id: 'set', icon: '☕', cat: 'メニュー', name: 'セットメニュー', cost: 56000, after: [], desc: 'パン屋のパンと、カフェのコーヒーを付けられる', how: ['パンとコーヒーを、注文したお客さんへドラッグ。お皿はいらない', '減った分は、少しずつ届く'] },
    { id: 'stew', icon: '🍲', cat: 'メニュー', name: 'ビーフシチュー', cost: 78000, after: ['omu'], desc: '開店前に、1日分の12皿を鍋で煮こんでおく', how: ['煮こんだ鍋から、お皿へよそう。こげないので、待たせておける'] },
    { id: 'thick', icon: '🥘', cat: '道具', name: '厚いフライパン', cost: 67000, after: [], desc: '火を止めてから冷めるまでの時間が、3倍にのびる。こげるのも、ゆっくりになる' },
    { id: 'plate5', icon: '🍽️', cat: '道具', name: '台とお皿を増やす', cost: 42000, after: [], desc: '台に5枚まで置ける。お皿も2枚増える' },
    { id: 'washer', icon: '🫧', cat: '自動化', name: '食器洗い機', cost: 58000, after: [], desc: '流しに下げたお皿を、自動で洗ってくれる' },
    { id: 'garnish', icon: '🥦', cat: '自動化', name: '野菜の盛りつけ', cost: 73000, after: [], desc: 'お皿のハンバーグに、切った野菜を自動でそえてくれる' },
    { id: 'seat4', icon: '🪑', cat: 'お店', name: 'テーブル席', cost: 90000, after: ['seat3'], desc: '4人まで座れる' },
    { id: 'waiter', icon: '🛎️', cat: '自動化', name: '配膳の呼びりん', cost: 95000, after: [], desc: 'できた料理をお客さんへ運び、食べ終わったお皿を流しへ下げてくれる' },
    { id: 'staff', icon: '', look: 'goro', cat: 'スタッフ', name: 'ゴロウの火の番', cost: 106000, after: ['thick'], desc: '返す・炒める・まぜると、火を弱める・止めるのを、ゴロウがやってくれる' },
    C.DECO,
  ],
  core: ['omu', 'napo', 'stew', 'staff'],
  st: () => ({
    pan: [0, 1, 2, 3].map(() => newPan()), slot: [null, null, null, null, null], stock: { patty: 0, veg: 0, egg: 0, rice: 0 }, work: { board: { on: false, p: 0 }, bowl: { on: false, p: 0, c: 0 }, meat: { on: false, p: 0 } },
    boil: { on: false, t: 0 }, pot: { n: 0, t: 0, s: 0, step: 0, w: 0, q: 1 }, dirty: [0, 0, 0, 0], sink: { n: 0, p: 0 }, side: { bread: 4, coffee: 4 }, sideT: 0, serve: 0, out: [],
  }),
  // 前の版の保存（仕込みがないころ）: 営業の途中なら、その日の分を仕込みずみにして続ける
  fix(S) {
    if (!S.st.stock) { S.st = D.st(); Object.assign(S.st.stock, { patty: 12 }); if (has(S, 'stew')) S.st.pot.n = 6; }
    if (!S.st.work) { // 営業中も野菜を切れた前の版: その日の分を足しておく
      S.st.work = D.st().work; const K = S.st.stock; K.egg = MAX.egg; K.veg = Math.max(K.veg, 16);
      if (S.st.board?.k === 'patty') K.patty += MAKE.patty; delete S.st.board; delete S.st.meat;
    }
    if ('noodle' in S.st.stock) { delete S.st.stock.noodle; S.st.boil = D.st().boil; } // 麺をゆでて置いておけた前の版
    for (const p of S.st.pan) { if (p.k === 'napo' && !p.a) p.k = 'base'; if (p.k === 'rice') p.a = true; if (p.k === 'omu' && p.a) { p.a = false; S.st.stock.rice++; } } // 野菜とごはんを、いっしょに炒める前の版。卵にのせてあったライスは、器へもどす
    const pt = S.st.pot; if (pt.step == null) { if (pt.veg) S.st.stock.veg++; S.st.pot = { ...D.st().pot, n: pt.n, t: pt.n ? 0 : pt.t, step: pt.beef && !pt.n && !pt.t ? 1 : 0 }; } // 2回に分けて作れた前の版
    const bw = S.st.work.bowl; if (bw.c == null) bw.c = bw.p > 0 ? CRACK : 0; // 卵を割る手順がない前の版
    // 仕込み中もフライパンを使えた前の版: 使いかけの材料をもどす
    for (const [i, p] of S.st.pan.entries()) if (p.k === 'beef' || (p.k && C.isPrep(S))) { const k = { hamb: 'patty', omu: 'egg', base: 'veg', rice: 'veg', napo: 'veg' }[p.k]; if (k) S.st.stock[k]++; S.st.pan[i] = newPan(); }
  },
  late: true, // 注文は、お客さんが来たときに決める（そのとき残っている料理だけ）
  ready: (S) => onSale(S).length > 0, // 出せる料理ができるまで、開店を待つ
  soldOut: (S) => !onSale(S).length,
  blocked: (S, i) => S.st.dirty[i] > 0,
  seats: (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2),
  gap: (S) => 26 / (1 + 0.09 * C.level(D, S) + Math.min(0.6, S.served / 350)),
  patience: (S, c) => 90 + 16 * (c.want.length - 1),
  want(S) {
    const w = [], one = () => { const m = onSale(S, w); if (m.length) w.push(m[Math.floor(Math.random() * m.length)]); };
    one(); if (S.served > 8 && Math.random() < 0.28) one();
    if (has(S, 'set')) for (const s of SIDE) if (Math.random() < 0.35) w.push(s);
    return { want: w, q: 0 };
  },
  tick(S, dt, emit) {
    const st = S.st;
    if (table(S)) refill(S);
    for (const c of S.cust) if (c.leave && !c.ate) { c.ate = true; st.dirty[c.slot] += mainsOf(c.got); } // 食べ終わったお皿は、席に残る
    for (let i = 0; i < nPan(S); i++) {
      const p = st.pan[i]; if (!p.k) continue;
      if (cold(S, p)) continue;
      if (p.off) { if (cools(p)) p.cool += dt; continue; } // 火を止めると、こげないかわりに冷めていく
      p.cool = Math.max(0, (p.cool || 0) - dt * 3); // 冷めきる前なら、火をつければ温まる
      const K = COOK[p.k], a = p.c, add = canAdd(p), flip = canFlip(p);
      let r = (p.hi ? 1 : K.low && p.f ? 0.8 : 0.45) / K.t;
      if (p.c >= 1) r *= (has(S, 'thick') ? 0.55 : 1) * (p.hi || !K.low ? 1 : 0.5); // 焼けたあとは、弱火でもゆっくりこげていく
      if (wantLow(p)) p.h += r * dt;
      p.c += r * dt;
      if (K.flip && !p.f && p.c > T.flipB && p.hi) p.c += r * dt; // 返さないと、片面だけ早くこげる
      if ((!add && canAdd(p)) || (!flip && canFlip(p))) emit('done', 'pan:' + i);
      if (a < 1 && p.c >= 1) emit('brew', 'pan:' + i);
      if (has(S, 'staff')) { if (canFlip(p)) { p.f = true; emit(flipSnd(p)); } if ((p.c >= 1 || wantLow(p)) && p.hi) p.hi = false; if (p.c > 1.35) p.off = true; }
    }
    if (st.pot.s > 0 && (st.pot.s -= dt) <= 0) { st.pot.s = 0; emit('done', 'pot'); }
    if (st.pot.t > 0) { // 煮ている間は、たまにかき混ぜる。長くほうっておくと、底がこげて出来ばえが下がる
      const q = st.pot, a = q.w; q.t -= dt; q.w += dt;
      if (a < T.stir && q.w >= T.stir) emit('done', 'pot');
      if (q.w > T.stir + T.stick) q.q = Math.max(0.4, q.q - 0.05 * dt);
      if (q.t <= 0) { Object.assign(q, { t: 0, step: 0, n: MAKE.stew }); emit('brew', 'pot'); }
    }
    if (st.boil.on) { const a = boiled(S); st.boil.t += dt; if (!a && boiled(S)) emit('brew', 'boil'); }
    if (has(S, 'set')) { const wait = T.side * (S.perk.fast ? 0.5 : 1); if ((st.sideT += dt) > wait) { st.sideT = 0; for (const s of SIDE) st.side[s] = Math.min(6, st.side[s] + 1); } }
    if (has(S, 'garnish')) {
      st.slot.forEach((s, i) => { if (s?.k === 'hamb0' && st.stock.veg > 0) { s.k = 'hamb'; st.stock.veg--; emit('done', 'slot:' + i); } });
    }
    if (has(S, 'washer') && st.sink.n > 0) wash(S, dt, T.washer, emit);
    if (has(S, 'waiter') && (st.serve -= dt) <= 0) {
      const d = st.dirty.findIndex((n) => n > 0); if (d >= 0) { clear(S, d); st.serve = 0.5; emit('set'); }
      else out: for (const c of C.byUrgency(S)) for (const k of left(c)) {
        const i = st.slot.findIndex((s) => s?.k === k);
        if (i >= 0) { c.q += st.slot[i].q; st.slot[i] = null; c.coming.push(k); C.send(S, c, 'dish:' + k, slotX(S, i), PZ); st.serve = 0.5; break out; }
        if (st.side[k] > 0) { st.side[k]--; c.coming.push(k); C.send(S, c, 'dish:' + k, SIDE_X[SIDE.indexOf(k)], WORK); st.serve = 0.5; break out; }
      }
    }
    if (S.practice || C.isPrep(S)) return;
    for (const [at, k] of Object.entries(STATION)) { if (begun(st.work[at])) st.stock[k] = Math.min(maxOf(S, k), st.stock[k] + MAKE[k]); st.work[at] = { on: false, p: 0, c: 0 }; } // 半分より進んだ仕込みは、開店のときに仕上げておく
    if (st.pot.step && !st.pot.t) { Object.assign(st.pot, { s: 0, step: 0 }); emit('swap', 'シチューは、仕込みが間に合わなかった'); } // 煮始めていれば、開店してからもできあがる
    shortage(S, emit);
    const no = mains(S).filter((k) => gone(S, k)), out = no.filter((k) => !st.out.includes(k)), all = no.length === mains(S).length;
    if (out.length) { st.out.push(...out); if (!all) emit('soldout', out.map((k) => MENU[k].name).join('・')); }
    if (!all) st.all = false; else if (!st.all) { st.all = true; emit('allout'); } // 全部なくなったら、いまのお客さんで閉店（core.js の tick）
  },
  deliver(S, c, k, emit) { k = k.slice(5); c.coming.splice(c.coming.indexOf(k), 1); give(S, c, k, 0, emit); },
  canDrag(S, src) {
    const st = S.st, i = idx(src, 'pan'), j = idx(src, 'slot'), d = idx(src, 'dirty');
    if (PREP[src]) return st.stock[src] > 0 && (!C.isPrep(S) || (src === 'veg' && has(S, 'stew'))); // 開店前に使うのは、シチューに入れる野菜だけ
    if (src === 'rice') return has(S, 'omu');
    if (src === 'noodle') return has(S, 'napo');
    if (src === 'beef' || src === 'sauce') return has(S, 'stew') && prepOK(S) && potNext(S) === src;
    if (src === 'plates') return clean(S) > 0;
    if (TOOL[src]) return table(S);
    if (src === 'sponge') return !has(S, 'washer') && !table(S);
    if (SIDE.includes(src)) return has(S, 'set') && !table(S) && st.side[src] > 0;
    if (src === 'pot') return st.pot.n > 0;
    if (src === 'boil') return boiled(S);
    if (d >= 0) return st.dirty[d] > 0;
    if (i >= 0) return !!st.pan[i].k;
    return j >= 0 && !!st.slot[j];
  },
  act(S, src, tgt, emit) {
    const { no, yes } = ops(emit), st = S.st, K = st.stock;
    const pi = idx(src, 'pan'), pt = idx(tgt, 'pan'), si = idx(src, 'slot'), t = idx(tgt, 'slot'), di = idx(src, 'dirty'), c = C.custOf(S, tgt);
    const plate = t >= 0 && st.slot[t]?.k === 'plate', P = pt >= 0 ? st.pan[pt] : null;
    if (pt >= 0 && !S.practice && C.isPrep(S)) return no('フライパンは、開店してから');
    // 仕込みの台
    if (TOOL[src]) { const k = TOOL[src], at = PREP[k].at, w = st.work[at]; return tgt !== at ? no(`${PLACE[at]}の上で、持ったままにしよう`) : !w.on ? no(`${NAME[k]}は、もう十分`) : k === 'egg' && w.c < CRACK ? no('先に、卵をタップして割ろう') : { ok: true, hold: true }; }
    if (src === 'sponge') return tgt === 'sink' && st.sink.n > 0 ? { ok: true, hold: true } : no(st.sink.n ? '流しの上で持ったままにして洗おう' : '洗うお皿は、まだないよ');
    if (di >= 0) return tgt === 'sink' ? yes(() => clear(S, di)) : no('食べ終わったお皿は、流しへ');
    if (src === 'patty') return !P ? no('タネはフライパンへ') : K.patty < 1 ? no('今日のタネは、もうない') : P.k ? no('そのフライパンは使っているよ') : yes(() => { K.patty--; st.pan[pt] = newPan('hamb'); }, 'steam');
    if (src === 'egg') return !P ? no('卵液はフライパンへ') : K.egg < 1 ? no('今日の卵液は、もうない') : P.k ? no('そのフライパンは使っているよ') : yes(() => { K.egg--; st.pan[pt] = newPan('omu'); }, 'steam');
    if (tgt === 'pot' && (src === 'beef' || src === 'veg' || src === 'sauce')) {
      const q = st.pot, next = potNext(S);
      if (!prepOK(S)) return no('シチューの仕込みは、開店前だけ');
      if (!next) return no(q.t ? 'いま煮ているよ' : 'シチューは、1日1鍋だけ');
      if (q.s > 0) return no(q.step > 1 ? '野菜に火が通ってから' : 'お肉に焼き色がついてから');
      if (src !== next) return no({ beef: '先に牛肉を炒めよう', veg: 'つぎは切った野菜を炒めよう', sauce: 'つぎは水とルーを入れよう' }[next]);
      if (src === 'veg' && K.veg < T.stewVeg) return no('切った野菜が足りない');
      return yes(() => {
        if (src === 'sauce') Object.assign(q, { step: 0, t: T.stew, w: 0, q: 1 }); else Object.assign(q, { step: q.step + 1, s: src === 'veg' ? T.saute : T.sear });
        if (src === 'veg') K.veg -= T.stewVeg;
      }, src === 'sauce' ? 'pour' : 'steam');
    }
    if (src === 'beef' || src === 'sauce') return no(`${RAW[src]}は、シチューの鍋へ`);
    if (src === 'rice') {
      if (t >= 0) return !plate ? no(st.slot[t] ? 'きれいなお皿に盛ろう' : '先にお皿を置こう') : K.rice < 1 ? no('先にケチャップライスを炒めよう') : yes(() => { K.rice--; st.slot[t] = { k: 'omu0', q: 1 }; }, 'done');
      if (!P) return no('フライパンか、お皿へ');
      if (P.k === 'omu') return no('ライスはお皿へ。卵は、あとからのせよう');
      if (P.k === 'base') return burnt(P) ? no('こげちゃった。ゴミ箱へ') : !canAdd(P) ? no('野菜に火が通ってから') : !room(S, 'rice') ? no('ケチャップライスは、もう十分') : yes(() => Object.assign(P, { k: 'rice', a: true, hi: true, off: false }), 'steam');
      return no(P.k ? 'そのフライパンは使っているよ' : '先に切った野菜を炒めよう');
    }
    if (src === 'noodle') return tgt !== 'boil' ? no('先に、ゆで鍋でゆでよう') : !S.practice && C.isPrep(S) ? no('早くゆでると、のびちゃう。注文が入ってから') : st.boil.on ? no('ゆで鍋は使っているよ') : yes(() => (st.boil = { on: true, t: 0 }), 'pour');
    if (src === 'boil') {
      const drain = () => { st.boil = { on: false, t: 0 }; };
      if (tgt === 'trash') return yes(drain, 'trash');
      if (soggy(S)) return no('麺がのびちゃった。ゴミ箱へ');
      if (P?.k !== 'base') return no(P?.k ? 'そのフライパンは使っているよ' : '野菜を炒めたフライパンへ');
      // 麺が入ると、火の通りは少しもどる。のびかけの麺は、出来ばえが下がる（h は、かたいハンバーグと同じ数え方）
      return burnt(P) ? no('こげちゃった。ゴミ箱へ') : !canAdd(P) ? no('野菜に火が通ってから') : yes(() => { Object.assign(P, { k: 'napo', a: true, hi: true, off: false, c: Math.min(P.c, COOK.base.addA), h: over(S) > T.al ? 0.12 + T.hard * (over(S) - T.al) / (T.soft - T.al) : 0 }); drain(); }, 'steam');
    }
    if (src === 'veg') {
      if (K.veg < 1) return no('今日の野菜は、もうない');
      if (t >= 0) return st.slot[t]?.k === 'hamb0' ? yes(() => { st.slot[t].k = 'hamb'; K.veg--; }, 'done') : no('お皿のハンバーグにそえよう');
      if (P) return !has(S, 'omu') ? no('お皿のハンバーグへ') : P.k ? no('そのフライパンは使っているよ') : yes(() => { K.veg--; st.pan[pt] = newPan('base'); }, 'steam');
      return no(C.isPrep(S) ? '野菜は、シチューの鍋へ' : '野菜は、フライパンか料理へ');
    }
    if (src === 'plates') { const to = t >= 0 && !st.slot[t] ? t : st.slot.findIndex((x, i) => i < nSlot(S) && !x); return clean(S) < 1 ? no('きれいなお皿がない。洗おう') : t < 0 && tgt !== 'any' ? no('お皿は台へ') : to < 0 ? no('台がいっぱい') : yes(() => (st.slot[to] = { k: 'plate', q: 1 })); }
    if (src === 'pot') return plate ? yes(() => { st.slot[t] = { k: 'stew', q: st.pot.q }; st.pot.n--; }, 'pour') : no(t >= 0 ? '先にお皿を置こう' : 'お皿へよそおう');
    if (SIDE.includes(src)) return c && left(c).includes(src) ? yes(() => { st.side[src]--; give(S, c, src, 0, emit); }, 'give') : no('注文したお客さんへ');
    if (pi >= 0) {
      const p = st.pan[pi], R = COOK[p.k], free = () => { st.pan[pi] = newPan(); };
      if (tgt === 'trash') return yes(free, 'trash');
      if (burnt(p)) return no('こげちゃった。ゴミ箱へ');
      if (cold(S, p)) return no('冷めちゃった。ゴミ箱へ');
      const wait = canFlip(p) ? `先に${R.flip}` : canAdd(p) ? `先に${addText(S)}` : 'まだ焼けていないよ';
      if (R.to === 'rice') return tgt !== 'rice' && !plate ? no('できたライスは、器かお皿へ') : ready(p) ? yes(() => { K.rice += MAKE.rice; if (plate) { K.rice--; st.slot[t] = { k: 'omu0', q: 1 }; } free(); }) : no(wait);
      if (p.k === 'omu') return st.slot[t]?.k !== 'omu0' ? no(plate ? '先に、お皿へケチャップライスを盛ろう' : 'お皿のケチャップライスにのせよう') : !ready(p) ? no(wait) : yes(() => { st.slot[t] = { k: 'omu', q: p.c > T.good ? 0.4 : 1 }; free(); }, 'done');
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
      if (s.k === 'omu0') return no('焼いた卵をのせてから');
      if (!left(c).includes(s.k)) return no('ご注文とちがうよ');
      return yes(() => { st.slot[si] = null; give(S, c, s.k, s.q, emit); }, 'give');
    }
    return no();
  },
  // 台でこねる・切る・溶く、流しで洗う。どれも、道具を上で持ったままにする
  hold(S, dt, src, tgt, emit) {
    if (src === 'sponge' && tgt === 'sink' && S.st.sink.n > 0) { wash(S, dt, T.wash, emit); return true; }
    const k = TOOL[src], w = k && S.st.work[tgt];
    if (!w?.on || PREP[k].at !== tgt || (k === 'egg' && w.c < CRACK)) return false;
    if ((w.p += dt / PREP[k].t) >= 1) { S.st.stock[k] = Math.min(maxOf(S, k), S.st.stock[k] + MAKE[k]); S.st.work[tgt] = { on: false, p: 0, c: 0 }; refill(S); emit('done', tgt); }
    return true;
  },
  holdSnd: (src) => (src === 'sponge' ? 'kettle' : 'crunch'),
  tap(S, id, emit) {
    const st = S.st, i = idx(id, 'knob'), j = idx(id, 'pan'), d = idx(id, 'dirty'), p = st.pan[j];
    if (i >= 0) { const q = st.pan[i]; if (q.k && q.c >= 1) q.off = !q.off; else q.hi = !q.hi; emit('tap'); return { ok: true }; }
    if (p && canFlip(p) && !cold(S, p)) { p.f = true; emit(flipSnd(p), id); return { ok: true }; }
    if (p?.k === 'rice' && ready(p)) return D.act(S, id, 'rice', emit);
    if (d >= 0 && st.dirty[d]) return D.act(S, id, 'sink', emit);
    if (id === 'pot' && st.pot.t > 0) { st.pot.w = 0; emit('milk'); return { ok: true }; }
    if (id === 'bowl' && st.work.bowl.on && st.work.bowl.c < CRACK) { st.work.bowl.c++; emit('crunch'); return { ok: true }; }
    if (id === 'plates') return D.act(S, 'plates', 'any', emit);
    return null;
  },
  // over: いま重ねている所。材料は、仕込む所の上では生の姿になる
  carry(S, src, over) {
    const st = S.st, i = idx(src, 'pan'), j = idx(src, 'slot'), d = idx(src, 'dirty');
    if (i >= 0) return 'food:' + foodKey(st.pan[i]);
    if (j >= 0) return 'dish:' + st.slot[j].k;
    if (d >= 0) return 'dirty:' + st.dirty[d];
    if (src === 'noodle' || src === 'boil') return 'one:noodle' + (src === 'noodle' ? ':raw' : '');
    if (PREP[src]) return 'one:' + src;
    if (src === 'rice') { const o = idx(over, 'pan'); return 'one:' + src + (st.stock[src] < 1 || st.pan[o]?.k === 'base' ? ':raw' : ''); }
    return src === 'pot' ? 'ladle' : SIDE.includes(src) ? 'dish:' + src : src === 'plates' ? 'dish:plate' : src;
  },
  view(S) {
    const st = S.st, v = [], n = nSlot(S), prep = prepOK(S), K = st.stock;
    for (let i = 0; i < n; i++) { const s = st.slot[i]; v.push({ id: 'slot:' + i, k: 'mat', x: slotX(S, i), z: PZ, src: !!s, drop: [3.7 / n, 0.7, 0.8], in: s ? 'dish:' + s.k : null, inAt: [0, 0.03, 0], tag: s?.k === 'hamb0' ? '野菜を' : s?.k === 'omu0' ? '卵を' : '' }); }
    st.dirty.forEach((m, i) => { if (m) v.push({ id: 'dirty:' + i, k: 'dirty:' + m, x: C.seatX(D.seats(S), i), z: -2.62, s: 0.95, src: true, tap: true, tag: '下げる' }); });
    // 開店前は、使う物だけを出す。材料のすぐ下に、それを仕込む台や鍋を並べる
    const shut = prep && !S.practice, cols = ['patty', ...(has(S, 'omu') ? ['egg'] : []), 'veg', ...(has(S, 'stew') ? ['pot'] : [])], colX = (k) => (cols.indexOf(k) - (cols.length - 1) / 2) * (cols.length > 3 ? 1.03 : 1.35), WZ = shut ? 0.7 : WORK;
    const pot1 = has(S, 'stew') && prep ? ['beef', 'sauce'].filter((k) => k === potNext(S)) : []; // 鍋の上には、つぎに入れる材料
    const shelf = shut ? [...cols.filter((k) => k !== 'pot'), ...pot1] : ['plates', 'patty', ...(has(S, 'omu') ? ['egg', 'rice'] : []), ...(has(S, 'napo') ? ['noodle'] : []), 'veg', ...pot1];
    shelf.forEach((k, i) => {
      const m = K[k], none = !!PREP[k] && !m, out = none && !table(S);
      v.push({ id: k, k: k === 'plates' ? 'plates:' + Math.min(5, clean(S)) : k === 'noodle' ? 'stk:noodle' : m == null ? k : `stk:${k}:${none ? 'out' : Math.min(6, m)}`, x: shut ? colX(PREP[k] ? k : 'pot') : -2.05 + (i + 0.5) * (4.1 / shelf.length), z: SHELF, s: shut ? 1.25 : shelf.length > 6 ? 0.95 : 1.1, src: D.canDrag(S, k), tap: k === 'plates', drop: k === 'rice' ? [0.6, 0.6, 0.6] : null,
        label: k === 'plates' ? `お皿${clean(S)}` : out ? NAME[k] + 'なし' : m || none ? NAME[k] + m : RAW[k], chip: out ? 'out' : m === 0 && k !== 'rice' ? 'raw' : '' });
    });
    const np = shut ? 0 : nPan(S), boil = has(S, 'napo') && !shut, pot = has(S, 'stew'), tot = np + (boil ? 1 : 0) + (pot ? 1 : 0), two = tot > 3; // 4つからは2段に。仕込み中は、使わないフライパンとゆで鍋をしまう
    const at = (i) => (two ? [-1.95 + ((i % 3) + 0.5) * 1.3, i < 3 ? 0.08 : 1.12] : [-1.95 + (i + 0.5) * (3.9 / tot), 0.35]), s = two ? 0.88 : 1.12, drop = [1.2, 0.8, two ? 0.8 : 0.9];
    for (let i = 0; i < np; i++) {
      const p = st.pan[i], [x, z] = at(i), R = p.k && COOK[p.k], add = canAdd(p), flip = canFlip(p), low = wantLow(p);
      v.push({ id: 'pan:' + i, k: 'pan', x, z, s, src: !!p.k, tap: true, drop, flame: p.k && !p.off ? (p.hi ? 2 : 1) : 0, smoke: !!p.k && p.c > T.good, flipped: p.k === 'hamb' && p.f, in: p.k ? 'food:' + foodKey(p) : null, inAt: [0, 0.17, 0],
        bar: p.k && p.c < 1 ? p.c : null, cold: p.off && cools(p) && !dead(S, p) ? p.cool / coolAt(S) : null, warn: p.k && p.c >= 1 && !dead(S, p) && !p.off ? (p.c - 1) / (T.burn - 1) : null, tag: !p.k ? '' : burnt(p) ? 'こげた…' : cold(S, p) ? '冷めた…' : add ? addText(S) : flip ? R.flip + '！' : low ? '弱火に' : ready(p) ? (R.to === 'rice' ? '器へ！' : p.off && p.cool > coolAt(S) * 0.6 ? '冷めそう！' : '焼けた！') : '', hot: add || flip || low });
      v.push({ id: 'knob:' + i, k: `knob:${p.off ? 0 : p.hi ? 2 : 1}${two ? ':s' : ''}`, x: two ? x - 0.58 : x, z: z + (two ? 0.06 : 0.66), s: 1, /* 2段のときは、つまみをコンロの左に */ tap: true, label: p.off ? '火を止めた' : p.hi ? '強火' : '弱火', lz: 0.12, chip: p.off ? 'out' : p.hi ? 'hi' : 'lo' });
    }
    if (boil) { const [x, z] = at(np), b = st.boil, done = boiled(S), bad = soggy(S); v.push({ id: 'boil', k: 'boil:' + (done ? 2 : b.on ? 1 : 0), x, z, s, src: done, drop, flame: b.on ? 2 : 0, steam: b.on, bar: b.on && !done ? b.t / T.boil : null, warn: done && !bad ? over(S) / T.soft : null, tag: !done ? '' : bad ? 'のびた…' : over(S) > T.al ? 'のびそう！' : 'ゆでたて！', hot: done && !bad, label: done ? '' : b.on ? 'ゆで中' : 'ゆで鍋' }); }
    if (pot) {
      const [x, z] = shut ? [colX('pot'), WZ] : at(tot - 1), q = st.pot, out = !q.n && !q.t && !prep, stir = q.t > 0 && q.w >= T.stir, next = potNext(S);
      v.push({ id: 'pot', k: q.n || q.t ? 'pot' : 'potE', x, z, s: s * 0.95, src: q.n > 0, tap: q.t > 0, drop, flame: q.s > 0 ? 2 : q.t > 0 || q.step ? 1 : 0, steam: q.n > 0 || q.t > 0 || q.s > 0, in: q.step ? `food:${q.step > 1 ? 'fry' : 'beef'}:${q.step > 1 || q.s <= 0 ? 'd' : q.s > T.sear / 2 ? 'r' : 'm'}` : null, inAt: [0, 0.38, 0],
        bar: q.s > 0 ? 1 - q.s / (q.step > 1 ? T.saute : T.sear) : q.t > 0 ? 1 - q.t / T.stew : null, tag: stir ? (q.w > T.stir + T.stick ? '底がこげる！' : 'かき混ぜる！') : q.step && !q.s ? (next === 'veg' ? '野菜を' : '水とルーを') : '', hot: true, chip: out ? 'out' : '',
        label: q.t ? '煮こみ中' : q.s ? (q.step > 1 ? '野菜を炒め中' : '牛肉を炒め中') : q.step ? '' : q.n ? `あと${q.n}皿` : out ? (gone(S, 'stew') ? '売り切れ' : '空っぽ') : 'シチューの鍋' });
    }
    // 手前: 開店前は仕込みの台、開店したら流しとパン・コーヒー
    if (table(S)) {
      for (const [k, wx] of [['patty', -1.45], ...(has(S, 'omu') ? [['egg', 0]] : []), ['veg', 1.45]]) {
        const x = shut ? colX(k) : wx, s = shut && cols.length > 3 ? 0.92 : 1;
        const { at: id, tool } = PREP[k], w = st.work[id], crack = k === 'egg' && w.on && w.c < CRACK;
        v.push({ id, k: `gboard:${k}:${!w.on ? 0 : w.p > 0.5 ? 2 : 1}${k === 'egg' && w.on ? ':' + w.c : ''}`, x, z: WZ, s, drop: [shut ? 1 : 1.3, 0.6, 0.85], bar: w.p > 0 ? w.p : null, tap: crack, tag: crack ? '割る！' : '', label: !w.on ? NAME[k] + 'は十分' : w.p > 0 || crack ? '' : DO[k], lz: w.p > 0 ? 0.36 : 0.06 }, { id: tool, k: tool, x, z: WZ + 0.66, s, src: true });
      }
      return v;
    }
    const side = has(S, 'set'), wash = has(S, 'washer'), wx = side ? -0.8 : 0.1;
    v.push({ id: 'sink', k: `sink:${Math.min(5, st.sink.n)}:${wash ? 1 : 0}`, x: wx, z: WORK, s: 1.1, drop: [1.3, 0.6, 0.9], bar: st.sink.n && st.sink.p > 0 ? st.sink.p : null, label: st.sink.n ? `洗い物${st.sink.n}` : wash ? '食器洗い機' : '流し', lz: wash ? 0.58 : 0.4 });
    if (!wash) v.push({ id: 'sponge', k: 'sponge', x: wx - 0.82, z: WORK + 0.08, s: 1.1, src: true });
    if (side) SIDE.forEach((k, i) => v.push({ id: k, k, x: SIDE_X[i], z: WORK, s: 1.05, src: st.side[k] > 0, label: `${NAME[k]}${st.side[k]}` }));
    return v;
  },
  advise(S) {
    const st = S.st, K = st.stock, cs = C.byUrgency(S), prep = C.isPrep(S), m = S.practice ? mains(S).filter((k) => S.practice === k || (S.practice === 'set' && k === 'hamb')) : mains(S), on = (k) => m.includes(k);
    const free = st.pan.findIndex((p, i) => i < nPan(S) && !p.k), nFree = st.pan.filter((p, i) => i < nPan(S) && !p.k).length;
    const wants = cs.flatMap(left), making = (k) => st.pan.some((p) => p.k === k && !dead(S, p)), many = (k) => wants.filter((x) => x === k).length - st.slot.filter((s) => s?.k === k).length - st.pan.filter((p) => p.k === k && !dead(S, p)).length, noRice = K.rice < 1 && !making('rice');
    // いま火にかけている物
    for (let i = 0; i < nPan(S); i++) {
      const p = st.pan[i], id = 'pan:' + i;
      if (dead(S, p)) return { from: id, to: 'trash' }; if (canFlip(p)) return { tap: id };
      if (canAdd(p) && p.k === 'base') { // ライスがなければごはん、ゆでたての麺があれば注文のナポリタン
        const rice = riceOK(S) && on('omu') && room(S, 'rice'), dry = noRice && many('omu') > st.slot.filter((s) => s?.k === 'omu0').length, nood = on('napo') && many('napo') > 0, use = nood && boiled(S) && !soggy(S);
        if (rice && dry && !use) return { from: 'rice', to: id }; if (use) return { from: 'boil', to: id }; if (rice && !nood) return { from: 'rice', to: id };
      }
      if (wantLow(p)) return { tap: 'knob:' + i };
      if (ready(p) && p.k === 'rice') return { tap: id };
    }
    if (st.pot.t > 0 && st.pot.w >= T.stir) return { tap: 'pot' };
    if (soggy(S)) return { from: 'boil', to: 'trash' };
    if (!has(S, 'waiter')) for (const c of cs) for (const k of left(c)) {
      const i = st.slot.findIndex((s) => s?.k === k); if (i >= 0) return { from: 'slot:' + i, to: 'cust:' + c.id };
      if (SIDE.includes(k) && st.side[k] > 0 && !table(S)) return { from: k, to: 'cust:' + c.id };
    }
    const cook = (k) => { const { at, tool } = PREP[k], w = st.work[at]; return !w.on ? null : k === 'egg' && w.c < CRACK ? { tap: at } : { from: tool, to: at, hold: true }; }; // 仕込みを1つ進める
    if (table(S)) for (const k of ['patty', 'egg', 'veg']) if (st.work[PREP[k].at].p || st.work[PREP[k].at].c || (S.practice && NEED[S.practice].includes(k) && K[k] < 1)) return cook(k);
    const h0 = st.slot.findIndex((s) => s?.k === 'hamb0'); if (h0 >= 0 && !has(S, 'garnish') && K.veg > 0) return { from: 'veg', to: 'slot:' + h0 };
    const need = []; for (const c of cs) for (const k of left(c)) if (!SIDE.includes(k)) need.push(k);
    const take = (k) => { const i = need.indexOf(k); if (i >= 0) need.splice(i, 1); return i >= 0; };
    for (const s of st.slot) if (s && s.k !== 'plate') take(s.k === 'hamb0' ? 'hamb' : s.k);
    const washing = !has(S, 'washer') && st.sink.n > 0 ? { from: 'sponge', to: 'sink', hold: true } : null;
    const pl = st.slot.findIndex((s) => s?.k === 'plate'), fr = st.slot.findIndex((s, i) => i < nSlot(S) && !s);
    const plate = (from) => (pl >= 0 ? { from, to: 'slot:' + pl } : fr < 0 ? null : clean(S) > 0 ? { from: 'plates', to: 'slot:' + fr } : washing);
    const rd = st.pan.map((p, i) => [p, i]).filter(([p]) => ready(p) && !COOK[p.k].to).sort((a, b) => b[0].c - a[0].c);
    // オムライス: お皿にライスを盛る → 卵を焼く → のせる。ライスのお皿は、いま焼ける卵の数まで
    const nOmu = need.filter((k) => k === 'omu').length, nRice = st.slot.filter((s) => s?.k === 'omu0').length, nEgg = st.pan.filter((p) => p.k === 'omu' && !dead(S, p)).length, onto = st.slot.findIndex((s) => s?.k === 'omu0');
    for (const [p, i] of rd) if (p.k === 'omu') { if (onto >= 0) return { from: 'pan:' + i, to: 'slot:' + onto }; } else if (need.includes(p.k)) { const a = plate('pan:' + i); if (a) return a; }
    if (free >= 0 && K.egg > 0 && nRice > nEgg && nOmu > nEgg) return { from: 'egg', to: 'pan:' + free };
    if (K.rice > 0 && nRice < Math.min(nOmu, nEgg + (free >= 0 && K.egg > 0 ? 1 : 0))) { const a = plate('rice'); if (a) return a; }
    if (need.includes('stew') && st.pot.n > 0) { const a = plate('pot'); if (a) return a; }
    for (let i = 0; i < nPan(S); i++) { const p = st.pan[i]; if (p.k && p.c >= 1 && !p.off) return { tap: 'knob:' + i }; }
    const dirty = st.dirty.findIndex((n) => n > 0); if (dirty >= 0 && !has(S, 'waiter')) return { tap: 'dirty:' + dirty };
    // 注文の分を焼く
    for (const p of st.pan) if (p.k) take(p.k);
    let bases = st.pan.filter((p) => p.k === 'base' && !burnt(p)).length; const fry = (to) => (bases-- > 0 ? null : K.veg > 0 ? { from: 'veg', to } : null);
    if (noRice && nOmu > nRice && free >= 0) { const a = fry('pan:' + free); if (a) return a; }
    if (free >= 0) for (const k of need) {
      const to = 'pan:' + free;
      if (k === 'hamb' && K.patty > 0) return { from: 'patty', to };
      if (k === 'napo' && !st.boil.on) return { from: 'noodle', to: 'boil' };
      if (k === 'napo' && st.boil.t > T.boil * 0.4) { const a = fry(to); if (a) return a; } // 麺がゆであがるころに、野菜に火が通るように
    }
    if (S.practice && !need.length) return null;
    if (washing && (!prep || S.practice)) return washing;
    // 仕込み: 出す料理の数から、要る分を見積もる。まず1回分ずつ、つぎに残り
    if (prepOK(S)) {
      const q = st.pot, stew = on('stew'), next = potNext(S), each = Math.ceil(34 / m.length);
      const goal = { patty: on('hamb') ? each : 0, egg: on('omu') ? each : 0, veg: (on('hamb') ? Math.min(each, maxOf(S, 'patty')) : 0) + (on('napo') ? each : 0) + (on('omu') ? each / 3 : 0) + (stew && !q.n && !q.t && q.step < 2 ? T.stewVeg : 0) };
      const low = (k, n) => !S.practice && K[k] < Math.min(goal[k], n) && cook(k);
      if (stew && next && next !== 'veg' && !q.s) return { from: next, to: 'pot' };
      if (stew && next === 'veg' && !q.s && K.veg >= T.stewVeg) return { from: 'veg', to: 'pot' };
      const a = low('patty', 4) || low('veg', 8) || low('egg', 6) || low('patty', 99) || low('veg', 99) || low('egg', 99); if (a) return a;
    }
    if (on('omu') && !S.practice && riceOK(S) && noRice && !making('base') && nFree > 1 && K.veg > 0) return { from: 'veg', to: 'pan:' + free };
    if (fr < 0 && !need.length) { const w = st.slot.findIndex((s) => s && s.k !== 'plate'); if (w >= 0 && cs.length) return { from: 'slot:' + w, to: 'trash' }; }
    return null;
  },
};
const SHELF = -1.2, WORK = 2.12; // 材料の棚と、手前の調理台・流しの奥行き
const addText = (S) => (has(S, 'napo') ? 'ごはんか麺を' : 'ごはんを'); // いま足す物
const NAME = { patty: 'タネ', veg: '野菜', egg: '卵液', rice: 'ライス', bread: 'パン', coffee: 'コーヒー' }; // 仕込んだあとの名前
const PLACE = { board: 'まな板', bowl: 'ボウル', meat: '肉用の台' };
const DO = { patty: 'こねる', veg: '切る', egg: '混ぜる' };
const RAW = { patty: 'ひき肉', veg: '野菜', rice: 'ごはん', noodle: 'パスタ', egg: '卵', beef: '牛肉', sauce: '水とルー' };
const slotX = (S, i) => -2.05 + (i + 0.5) * (3.8 / nSlot(S));
const SIDE_X = [0.8, 1.5]; // パンとコーヒーの場所
const foodKey = (p) => `${p.k === 'base' ? 'napo' : p.k}:${tone(p)}:${p.f || (p.k === 'omu' && p.c >= 1) ? 2 : p.a ? 1 : 0}`;
const potNext = (S) => { const q = S.st.pot; return q.n || q.t ? null : ['beef', 'veg', 'sauce'][q.step]; }; // 鍋につぎに入れる物。1日1鍋なので、できあがったあとは足せない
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
