// ひだまりカフェ: ゲームの中身（DOM なしの純粋なロジック）
// 道具を「ドラッグして決まった場所へ運ぶ」操作: drop(S, 運ぶ物, 置き場所)
// 持ったまま続ける操作: pour(S, dt)（ケトルをドリッパーの上で傾ける）/ pourCup(S, dt, i)（サーバーを受け渡し台のカップの上で傾ける）
// S はセーブできる素のオブジェクト。画面（Cafe.svelte）は S を $state にして表示するだけ。tools/cafe-bot.mjs から node でも動く。
import { makeLook, seeded } from './people.js';

export const SAVE_KEY = 'cafe-v2';

// ---------- メニュー ----------
export const MENU = {
  hot: { name: 'ホットコーヒー', price: 400 },
  iced: { name: 'アイスコーヒー', price: 450 },
  latte: { name: 'カフェラテ', price: 520 },
  ilatte: { name: 'アイスラテ', price: 560 },
  cake: { name: 'ケーキ', price: 480 },
  mocha: { name: 'カフェモカ', price: 620 },
};
export const ITEM_NAME = {
  ...Object.fromEntries(Object.entries(MENU).map(([k, v]) => [k, v.name])),
  shot: 'エスプレッソ', shotIce: '氷入りエスプレッソ', shotChoco: 'チョコ入りエスプレッソ', cup: '空のカップ', glass: '空のグラス',
};
const NEXT_OF = { shot: ['latte', 'ilatte', 'mocha'], shotIce: ['ilatte'], shotChoco: ['mocha'], cup: ['hot'], glass: ['iced'] };
const VESSEL = { hot: 'cup', iced: 'glass' }; // ホットはカップ、アイスはグラスに注ぐ
const FINISHED = new Set(Object.keys(MENU));

// ---------- 時間などの数字 ----------
export const T = {
  grind: 2.5, doseCap: 1, doseCapAuto: 2,
  cupPour: 1.6, // サーバーからカップへ注ぐ秒数（溜まっていくのが見える長さ）
  kettleHeat: 5, kettleHeatFast: 1.5, kettleUse: 55, // 1回のドリップで使うお湯（満タン100）
  pourRate: 0.55, bloomAt: 0.22, bloom: 3, drip: 3, dripYield: 2,
  machine: 8, // 1杯分ではなく、サーバーの大きさ（2杯 / 4杯）だけできる
  esp: 3.5, steam: 3.5,
  oven: 10, ovenYield: 4, caseCap: 8,
  hall: 1.6, barista: 2.6, dripStaff: 1,
  day: 300, // 8:00〜20:00 を何秒で回すか
  // できあがった物をおいしく出せる秒数（受け渡し台に置いてから）。過ぎても消えないが、もう出せない
  fresh: { hot: 45, iced: 35, latte: 45, ilatte: 35, mocha: 45, cake: 90 },
};
const OPEN_MIN = 8 * 60, CLOSE_MIN = 20 * 60, LAST_ORDER = 19 * 60 + 30;

// ---------- お店を育てる ----------
export const SHOP = [
  { id: 'iced', icon: '🧊', cat: 'メニュー', name: 'アイスコーヒー', cost: 1000, after: [], need: (S) => S.served >= 3,
    desc: '先にサーバーへ氷を入れてからドリップ',
    how: ['氷をサーバーへドラッグ', 'その上でいつも通りドリップするとアイスコーヒー', '氷なしならホット。氷を抜くならサーバーをゴミ箱へ'] },
  { id: 'kettle', icon: '🔌', cat: '自動化', name: '電気ケトル', cost: 3000, after: ['iced'],
    desc: 'コンロに戻すと、すぐにお湯が沸く' },
  { id: 'tray2', icon: '🍽️', cat: '道具', name: '受け渡し台を広げる', cost: 4000, after: ['iced'],
    desc: 'カップを5つまで置ける' },
  { id: 'grinder', icon: '⚙️', cat: '自動化', name: '電動グラインダー', cost: 6000, after: ['kettle'],
    desc: '豆を入れなくても、粉を2杯分ずっと用意しておく' },
  { id: 'espresso', icon: '☕', cat: 'メニュー', name: 'エスプレッソマシン', cost: 10000, after: ['grinder', 'tray2'],
    desc: 'エスプレッソとミルクの泡でカフェラテ',
    how: ['粉とカップをマシンへドラッグすると抽出', 'できたエスプレッソを受け渡し台へ', 'ミルクをスチームノズルへ → 泡ミルクをカップへ'] },
  { id: 'seat3', icon: '🪑', cat: 'お店', name: 'カウンター席', cost: 8000, after: ['espresso'],
    desc: '3人まで並べる。お客さんが増える' },
  { id: 'machine', icon: '🤖', cat: '自動化', name: 'コーヒーマシン', cost: 14000, after: ['espresso'],
    desc: '粉を入れるだけで2杯。サーバー2つを切りかえて、ホットとアイスを作り分け',
    how: ['サーバーをマシンにセットして、粉をマシンへドラッグ', '氷を入れたサーバーをセットするとアイス、氷なしならホット', 'サーバーをマシンへドラッグすると入れかわる'] },
  { id: 'srvBig', icon: '🫖', cat: '道具', name: '大きなサーバー', cost: 9000, after: ['machine'],
    desc: 'サーバーが2杯→4杯に。マシン1回で4杯できる' },
  { id: 'srvAdd', icon: '🫙', cat: '道具', name: 'サーバーを増やす', cost: 6000, after: ['machine'], max: 2, grow: 1.6,
    desc: 'サーバーを1つ増やす。ホットもアイスも作りためておける' },
  { id: 'ilatte', icon: '🥛', cat: 'メニュー', name: 'アイスラテ', cost: 12000, after: ['machine'],
    desc: 'エスプレッソ＋氷＋冷たいミルク',
    how: ['受け渡し台のエスプレッソへ氷をドラッグ', 'そこへミルクをドラッグするとアイスラテ'] },
  { id: 'steamer', icon: '♨️', cat: '自動化', name: 'オートスチーマー', cost: 15000, after: ['ilatte'],
    desc: 'ミルクの泡をいつも用意しておく' },
  { id: 'hall', icon: '', cat: 'スタッフ', name: 'ホール係', cost: 20000, after: ['steamer', 'seat3'],
    desc: '受け渡し台のカップとサーバーのコーヒーをお客さんへ運ぶ',
    how: ['できた物は受け渡し台に置けば運んでくれる', 'サーバーのコーヒーもカップに注いで運ぶ'] },
  { id: 'cake', icon: '🍰', cat: 'メニュー', name: 'ケーキ', cost: 18000, after: ['hall'],
    desc: 'オーブンで焼いてショーケースに並べる',
    how: ['生地をオーブンへドラッグすると4つ焼ける', 'ショーケースからお客さんへドラッグ'] },
  { id: 'tray3', icon: '🍽️', cat: '道具', name: '大きな受け渡し台', cost: 15000, after: ['cake'],
    desc: 'カップを6つまで置ける' },
  { id: 'autoEsp', icon: '⚡', cat: '自動化', name: '全自動エスプレッソ', cost: 24000, after: ['cake'],
    desc: '粉とカップを自分でセットして抽出しておく' },
  { id: 'seat4', icon: '🪑', cat: 'お店', name: 'テーブル席', cost: 22000, after: ['tray3', 'autoEsp'],
    desc: '4人まで並べる。お客さんがもっと増える' },
  { id: 'dripStaff', icon: '', cat: 'スタッフ', name: 'ドリップ係', cost: 28000, after: ['autoEsp'],
    desc: '注文を見てサーバーをセットし、氷を入れてコーヒーマシンを回す' },
  { id: 'machine2', icon: '🤖', cat: '自動化', name: '2台目のコーヒーマシン', cost: 22000, after: ['srvBig', 'srvAdd'],
    desc: 'ホットとアイスを同時に淹れられる' },
  { id: 'mocha', icon: '🍫', cat: 'メニュー', name: 'カフェモカ', cost: 26000, after: ['seat4'],
    desc: 'エスプレッソ＋チョコ＋ミルクの泡',
    how: ['受け渡し台のエスプレッソへチョコをドラッグ', 'そこへ泡ミルクをドラッグするとモカ'] },
  { id: 'patissier', icon: '', cat: 'スタッフ', name: 'パティシエ', cost: 32000, after: ['mocha'],
    desc: 'ケーキが減ったら焼いておく' },
  { id: 'esp2', icon: '☕', cat: '自動化', name: '2連エスプレッソ', cost: 34000, after: ['mocha'],
    desc: '一度に2ショット抽出できる' },
  { id: 'barista', icon: '', cat: 'スタッフ', name: 'バリスタ', cost: 60000, after: ['patissier', 'esp2', 'dripStaff'],
    desc: 'ラテもモカも、注文を見て作って運ぶ',
    how: ['これでお店はほとんど自動！', '内装を整えて売上をのばそう'] },
  { id: 'deco', icon: '🪴', cat: 'お店', name: '内装', cost: 10000, after: ['seat3'], max: 10, grow: 1.55,
    desc: '値段が少し上がり、お客さんが増える' },
];
const SHOP_BY = Object.fromEntries(SHOP.map((x) => [x.id, x]));
export const lv = (S, id) => S.own[id] || 0;
export const has = (S, id) => lv(S, id) > 0;
export const priceOf = (S, it) => (it.max ? Math.round(it.cost * it.grow ** lv(S, it.id) / 100) * 100 : it.cost);
export function shopList(S) {
  return SHOP.filter((it) => (it.max ? lv(S, it.id) < it.max : !has(S, it.id)) &&
    it.after.every((a) => has(S, a)) && (!it.need || it.need(S)))
    .map((it) => ({ ...it, price: priceOf(S, it), lv: lv(S, it.id) }));
}
export function menuOf(S) {
  const m = ['hot'];
  if (has(S, 'iced')) m.push('iced');
  if (has(S, 'espresso')) m.push('latte');
  if (has(S, 'ilatte')) m.push('ilatte');
  if (has(S, 'cake')) m.push('cake');
  if (has(S, 'mocha')) m.push('mocha');
  return m;
}
export const slotCap = (S) => (has(S, 'tray3') ? 6 : has(S, 'tray2') ? 5 : 4);
// 受け渡し台のいちばん左の空き（なければ -1）
export function freeSpot(S) {
  for (let i = 0; i < slotCap(S); i++) if (!S.slots[i]) return i;
  return -1;
}
// 置きたい場所 ti が空いていればそこへ、だめなら左から空いている所へ
function place(S, k, ti = -1) {
  const i = ti >= 0 && ti < slotCap(S) && !S.slots[ti] ? ti : freeSpot(S);
  setSlot(S, i, k);
}
// 受け渡し台の i 番に k を置く（できあがった物なら、おいしく出せる時間を付ける）
function setSlot(S, i, k) {
  S.slots[i] = k;
  S.fresh[i] = k && T.fresh[k] ? T.fresh[k] : null;
}
export const isStale = (S, i) => FINISHED.has(S.slots[i]) && S.fresh[i] != null && S.fresh[i] <= 0;
// 出せる物がある場所（時間切れは除く）
const servable = (S, k) => S.slots.findIndex((x, i) => x === k && !isStale(S, i));
export const seats = (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2);
const doseCap = (S) => (has(S, 'grinder') ? T.doseCapAuto : T.doseCap);

// ---------- サーバーとコーヒーマシン ----------
// サーバーは 'server'（1つ目。ハンドドリップでも使う）, 'server2'〜'server4'。コーヒーマシンは 'machine', 'machine2'
// マシンの on = セットされているサーバーの番号（0〜）、なければ -1。セットされていないサーバーはサーバー置きにある
export const isSrv = (id) => /^server\d?$/.test(id || '');
export const isMach = (id) => id === 'machine' || id === 'machine2';
export const srvCount = (S) => (has(S, 'machine') ? 2 + lv(S, 'srvAdd') : 1);
export const srvIds = (S) => Array.from({ length: srvCount(S) }, (_, i) => (i ? 'server' + (i + 1) : 'server'));
const srvIdx = (id) => (id === 'server' ? 0 : +id.slice(6) - 1);
export function srvOf(S, id) { const i = srvIdx(id); return i === 0 ? S.st.server : S.st.xsv[i - 1]; }
export const machIds = (S) => (!has(S, 'machine') ? [] : has(S, 'machine2') ? ['machine', 'machine2'] : ['machine']);
export const srvCap = (S) => (has(S, 'srvBig') ? 4 : 2); // マシン1回で何杯
// サーバー id がセットされているマシン（なければ null）
export const srvAt = (S, id) => machIds(S).find((m) => S.st[m].on === srvIdx(id)) || null;
// サーバー置きの場所の数（マシンに乗っていない分）
export const padCount = (S) => Math.max(1, srvCount(S) - machIds(S).length);
const onMach = (S, m) => (S.st[m].on >= 0 ? srvIds(S)[S.st[m].on] : null);
// 注げる状態か（上にドリッパー・抽出中のマシンの上はだめ）
function srvFree(S, id) {
  if (id === 'server' && S.st.dripper.at === 'server' && !has(S, 'machine')) return false;
  const m = srvAt(S, id);
  return !(m && S.st[m].busy);
}
const pourable = (S, id, k) => { const s = srvOf(S, id); return s.n > 0 && (!k || s.kind === k) && srvFree(S, id); };
// サーバーの数をそろえ、マシンが空ならサーバーをセットしておく（買ったとき・新しい日）
function setupServers(S) {
  const st = S.st;
  while (st.xsv.length < srvCount(S) - 1) st.xsv.push({ n: 0, kind: null, ice: false, cupT: 0 });
  const ids = srvIds(S);
  for (const m of machIds(S)) {
    if (st[m].on >= 0) continue;
    const i = ids.findIndex((id) => !srvAt(S, id) && srvOf(S, id).n === 0);
    if (i >= 0) st[m].on = i;
  }
}

// ---------- 新しいゲーム ----------
export function newState() {
  return {
    v: 2, t: 0, day: 1, clock: OPEN_MIN, phase: 'open',
    coins: 0, rep: 0, served: 0, lost: 0, best: 0,
    servedBy: {}, own: {},
    slots: [], // 受け渡し台に置いたカップ。添字が台の場所で、空いた所は null（取っても他のカップは動かない）
    fresh: [], // できあがった物の残り秒数（slots と同じ添字）。0 になったら出せない
    st: {
      grinder: { dose: 0, busy: 0 },
      kettle: { w: 100, heat: 0 },
      // ドリッパー: at = 'stand'（置き台）/ 'server'（サーバーの上）
      // step: '' → 'ready'（粉まで入った）→ 'bloom'（蒸らし）→ 'pour'（本注ぎ）→ 'drip'（落ちている）→ 'used'
      dripper: { at: 'stand', paper: false, grounds: false, water: 0, step: '', t: 0 },
      server: { n: 0, kind: null, ice: false, cupT: 0 },
      xsv: [], // 2つ目からのサーバー（コーヒーマシンを買うと増える）
      machine: { busy: 0, on: -1 },
      machine2: { busy: 0, on: -1 },
      espresso: { dose: false, cup: false, busy: 0, out: 0 },
      pitcher: { foam: false, busy: 0 },
      oven: { busy: 0 },
      case: { n: 0 },
    },
    staff: { hall: null, drip: null, barista: null },
    cust: [], nextIn: 2, cid: 1,
    dayStats: { sales: 0, tips: 0, served: 0, lost: 0 },
  };
}
export function fixState(s) {
  const base = newState();
  for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
  for (const k of Object.keys(base.st)) if (k !== 'xsv') s.st[k] = { ...base.st[k], ...(s.st[k] || {}) };
  if (!Array.isArray(s.st.xsv)) s.st.xsv = [];
  if (s.st.machine.on === -1 && !s.st.machine.busy && s.own?.machine && !(s.st.machine2.on >= 0)) s.st.machine.on = 0;
  setupServers(s);
  s.staff = { ...base.staff, ...(s.staff || {}) };
  if (!Array.isArray(s.fresh)) s.fresh = s.slots.map((k) => (k && T.fresh[k] ? T.fresh[k] : null));
  for (const c of s.cust) if (!c.look) c.look = makeLook(seeded(c.id));
  return s;
}

// ---------- お客さん ----------
const hourOf = (S) => Math.floor(S.clock / 60);
function rushFactor(S) {
  const h = hourOf(S);
  if (h < 10) return 1.35;
  if (h < 12) return 0.85;
  if (h < 14) return 1.25;
  if (h < 17) return 0.9;
  if (h < 19) return 1.1;
  return 0.75;
}
const LEVEL_IDS = SHOP.filter((x) => !x.max).map((x) => x.id);
export function storeLevel(S) { return LEVEL_IDS.filter((id) => has(S, id)).length; }
function arrivalGap(S) {
  const base = 24 / (1 + 0.15 * storeLevel(S) + 0.07 * lv(S, 'deco'));
  return base / rushFactor(S) * (0.7 + Math.random() * 0.6);
}
function pickOrder(S) {
  const m = menuOf(S);
  const w = m.map((k, i) => (i === m.length - 1 && m.length > 1 ? 1.6 : 1));
  const one = () => { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < m.length; i++) { r -= w[i]; if (r <= 0) return m[i]; } return m[0]; };
  let n = 1;
  if (S.served >= 8 && Math.random() < 0.1 + 0.05 * (seats(S) - 2)) n = 2;
  if (slotCap(S) >= 4 && n === 2 && Math.random() < 0.2) n = 3;
  return Array.from({ length: n }, one).sort((a, b) => m.indexOf(a) - m.indexOf(b));
}
function addCustomer(S) {
  const order = pickOrder(S);
  const pat = S.served < 3 ? 300 : 75 + 30 * (order.length - 1);
  let slot = 0;
  while (S.cust.some((c) => c.slot === slot)) slot++;
  S.cust.push({ id: S.cid++, slot, look: makeLook(), order, got: [], coming: [], pat, patMax: pat, leave: 0, mood: '' });
}
export function remaining(c) {
  const left = [...c.order];
  for (const x of [...c.got, ...c.coming]) { const i = left.indexOf(x); if (i >= 0) left.splice(i, 1); }
  return left;
}
const activeCust = (S) => S.cust.filter((c) => !c.leave && !c.gone);

// ---------- 1フレーム進める ----------
export function tick(S, dt, emit = () => {}) {
  if (S.phase !== 'open') return;
  S.t += dt;
  if (S.served >= 3 || S.day > 1) S.clock = Math.min(CLOSE_MIN, S.clock + dt * (CLOSE_MIN - OPEN_MIN) / T.day);
  const st = S.st;
  const run = (o, k, done) => { if (o[k] > 0) { o[k] -= dt; if (o[k] <= 0) { o[k] = 0; done(); } } };
  S.slots.forEach((k, i) => { if (FINISHED.has(k) && S.fresh[i] > 0) { S.fresh[i] = Math.max(0, S.fresh[i] - dt); if (!S.fresh[i]) emit('stale', i); } });
  run(st.grinder, 'busy', () => { st.grinder.dose++; emit('done', 'grinder'); });
  run(st.kettle, 'heat', () => { st.kettle.w = 100; emit('done', 'kettle'); });
  const d = st.dripper;
  run(d, 't', () => {
    if (d.step === 'bloom') { d.step = 'pour'; emit('done', 'dripper'); }
    else if (d.step === 'drip') { d.step = 'used'; brewInto(st.server, T.dripYield); emit('brew', 'server'); }
  });
  for (const m of machIds(S)) run(st[m], 'busy', () => { const id = onMach(S, m); if (id) { brewInto(srvOf(S, id), srvCap(S)); emit('brew', m); } });
  run(st.espresso, 'busy', () => { st.espresso.out += has(S, 'esp2') ? 2 : 1; st.espresso.cup = false; emit('done', 'espresso'); });
  run(st.pitcher, 'busy', () => { st.pitcher.foam = true; emit('done', 'wand'); });
  run(st.oven, 'busy', () => { st.case.n = Math.min(T.caseCap, st.case.n + T.ovenYield); emit('done', 'oven'); });

  // 自動の機械
  if (!st.kettle.heat && st.kettle.w < 50 && !S.dragKettle) st.kettle.heat = has(S, 'kettle') ? T.kettleHeatFast : T.kettleHeat;
  if (has(S, 'grinder') && !st.grinder.busy && st.grinder.dose < doseCap(S)) st.grinder.busy = T.grind;
  const e = st.espresso;
  if (has(S, 'autoEsp') && !e.busy && !e.out) {
    if (!e.dose && st.grinder.dose > 0) { st.grinder.dose--; e.dose = true; }
    e.cup = true;
  }
  if (e.dose && e.cup && !e.busy && !e.out) { e.dose = false; e.busy = T.esp; emit('espresso', 'espresso'); }
  if (has(S, 'steamer') && !st.pitcher.busy && !st.pitcher.foam) st.pitcher.busy = T.steam;
  if (has(S, 'patissier') && !st.oven.busy && st.case.n <= T.caseCap - T.ovenYield) st.oven.busy = T.oven;
  staffTick(S, dt, emit);

  for (const c of S.cust) {
    if (c.leave) { c.leave -= dt; if (c.leave <= 0) c.gone = true; continue; }
    c.pat -= dt;
    if (c.pat <= 0) {
      c.leave = 1.4; c.mood = 'angry'; c.coming = [];
      S.lost++; S.dayStats.lost++; S.rep = Math.max(0, S.rep - 1);
      emit('angry', c.id);
    }
  }
  if (S.cust.some((c) => c.gone)) S.cust = S.cust.filter((c) => !c.gone);
  if (S.clock < LAST_ORDER) {
    const tutLimit = S.served < 1 ? 1 : S.served < 3 ? 2 : seats(S);
    S.nextIn -= dt;
    if (S.nextIn <= 0) {
      if (S.cust.length < Math.min(seats(S), tutLimit)) { addCustomer(S); emit('arrive'); S.nextIn = S.served < 3 ? 10 : arrivalGap(S); }
      else S.nextIn = 1.5;
    }
  } else if (S.cust.length === 0) {
    S.phase = 'closed'; S.clock = CLOSE_MIN;
    S.best = Math.max(S.best, S.dayStats.sales);
    emit('close');
  }
}
function brewInto(sv, n) {
  sv.kind = sv.ice ? 'iced' : 'hot';
  sv.ice = false;
  sv.n += n;
}

// ---------- スタッフ ----------
function staffTick(S, dt, emit) {
  const st = S.st, F = S.staff;
  const byUrg = activeCust(S).sort((a, b) => a.pat - b.pat);
  if (has(S, 'hall')) {
    if (F.hall) {
      F.hall.t -= dt;
      if (F.hall.t <= 0) { finishDelivery(S, F.hall.job, emit); F.hall = null; }
    } else {
      let sid;
      outer: for (const c of byUrg) {
        for (const k of remaining(c)) {
          const i = servable(S, k);
          if (i >= 0) { setSlot(S, i, null); }
          else if ((sid = srvIds(S).find((id) => pourable(S, id, k)))) { const s = srvOf(S, sid); s.n--; if (!s.n) s.kind = null; }
          else if (k === 'cake' && st.case.n > 0) st.case.n--;
          else continue;
          c.coming.push(k);
          F.hall = { t: T.hall, job: { cid: c.id, k } };
          break outer;
        }
      }
    }
  }
  if (has(S, 'dripStaff') && has(S, 'machine')) {
    if (F.drip) {
      F.drip.t -= dt;
      if (F.drip.t <= 0) { staffBrew(S, F.drip.job.ice, emit); F.drip = null; }
    } else if (st.grinder.dose > 0 && machIds(S).some((m) => !st[m].busy)) {
      const need = coffeeNeed(S);
      if (need.hot > 0 || need.iced > 0) F.drip = { t: T.dripStaff, job: { ice: need.iced > need.hot } };
    }
  }
  if (has(S, 'barista')) {
    if (F.barista) {
      F.barista.t -= dt;
      if (F.barista.t <= 0) { finishDelivery(S, F.barista.job, emit); F.barista = null; }
    } else {
      for (const c of byUrg) {
        const k = remaining(c).find((x) => ['latte', 'ilatte', 'mocha'].includes(x));
        if (!k || st.espresso.out < 1) continue;
        const foam = k !== 'ilatte';
        if (foam && !st.pitcher.foam) continue;
        st.espresso.out--; if (foam) st.pitcher.foam = false;
        c.coming.push(k);
        F.barista = { t: T.barista, job: { cid: c.id, k } };
        break;
      }
    }
  }
}
// まだ足りないホット・アイスの数（注文 − 受け渡し台 − サーバーの中 − 抽出中）
function coffeeNeed(S) {
  const st = S.st, need = { hot: 0, iced: 0 };
  for (const c of activeCust(S)) for (const x of remaining(c)) if (x in need) need[x]++;
  S.slots.forEach((x, i) => { if (!isStale(S, i) && x in need) need[x]--; });
  for (const id of srvIds(S)) { const s = srvOf(S, id); if (s.n > 0) need[s.kind] -= s.n; }
  for (const m of machIds(S)) { const id = onMach(S, m); if (st[m].busy && id) need[srvOf(S, id).ice ? 'iced' : 'hot'] -= srvCap(S); }
  return need;
}
// ドリップ係: 空いたマシンに空のサーバーをセットし、氷を入れて回す
function staffBrew(S, ice, emit) {
  const st = S.st, m = machIds(S).find((x) => !st[x].busy);
  if (!m || st.grinder.dose < 1) return;
  const need = coffeeNeed(S);
  let id = onMach(S, m);
  if (!id || srvOf(S, id).n > 0) {
    id = srvIds(S).find((x) => !srvAt(S, x) && srvOf(S, x).n === 0)
      || srvIds(S).find((x) => srvFree(S, x) && srvOf(S, x).n > 0 && need[srvOf(S, x).kind] < 0 && !srvAt(S, x));
    if (!id) return;
    const s = srvOf(S, id);
    if (s.n > 0) Object.assign(s, { n: 0, kind: null });
    st[m].on = srvIdx(id);
  }
  srvOf(S, id).ice = ice;
  st.grinder.dose--; st[m].busy = T.machine;
  emit('machine', m);
}
function finishDelivery(S, job, emit) {
  const c = S.cust.find((x) => x.id === job.cid);
  if (c && !c.leave) {
    const i = c.coming.indexOf(job.k);
    if (i >= 0) c.coming.splice(i, 1);
    c.got.push(job.k);
    emit('staffServe', c.id);
    if (remaining(c).length === 0 && c.coming.length === 0) pay(S, c, emit);
  }
}

// ---------- 作業台に出ている物 ----------
// 運べる物（src）と置き場所（drop）の一覧。画面はこれを並べる
export function layout(S) {
  const m = has(S, 'machine'), esp = has(S, 'espresso');
  const shelf = [];
  if (!has(S, 'grinder')) shelf.push('beans');
  if (!m) shelf.push('paper');
  shelf.push('cups');
  if (has(S, 'iced')) shelf.push('glasses');
  if (has(S, 'iced')) shelf.push('ice');
  if (esp) shelf.push('milk');
  if (has(S, 'mocha')) shelf.push('choco');
  if (has(S, 'cake') && !has(S, 'patissier')) shelf.push('dough');
  const row1 = m ? ['grinder', ...machIds(S), 'rack'] : ['grinder', 'stand', 'server', 'stove'];
  const row2 = [];
  if (esp) row2.push('espresso', 'wand');
  if (has(S, 'cake')) row2.push('oven', 'case');
  return { shelf, row1, row2, srv: m ? srvIds(S) : [] };
}

export const LABEL = {
  beans: '豆', paper: 'ペーパー', cups: 'カップ', glasses: 'グラス', ice: '氷', milk: 'ミルク', choco: 'チョコ', dough: '生地',
  grinder: 'グラインダー', dose: '粉', stand: 'ドリッパー置き', dripper: 'ドリッパー', server: 'サーバー', stove: 'コンロ', kettle: 'ケトル',
  machine: 'コーヒーマシン', machine2: 'コーヒーマシン', rack: 'サーバー置き', server2: 'サーバー', server3: 'サーバー', server4: 'サーバー', espresso: 'エスプレッソ', shotOut: 'エスプレッソ', wand: 'スチーム', pitcher: '泡ミルク',
  oven: 'オーブン', case: 'ショーケース', trash: 'ゴミ箱',
};

// いま掴める物か
export function canDrag(S, src) {
  const st = S.st;
  switch (src) {
    case 'beans': case 'paper': case 'cups': case 'glasses': case 'ice': case 'milk': case 'choco': case 'dough': return true;
    case 'dose': return st.grinder.dose > 0;
    case 'dripper': return !['bloom', 'drip'].includes(st.dripper.step);
    case 'kettle': return !st.kettle.heat && st.kettle.w > 0;
    case 'shotOut': return st.espresso.out > 0;
    case 'pitcher': return st.pitcher.foam;
    case 'case': return st.case.n > 0;
  }
  if (src.startsWith('slot:')) return !!S.slots[+src.slice(5)];
  if (isSrv(src)) {
    if (!srvOf(S, src) || !srvFree(S, src)) return false;
    const s = srvOf(S, src);
    return has(S, 'machine') || s.n > 0 || s.ice; // マシンがあれば、空でもセットしに運べる
  }
  return false;
}
// 持ったまま続ける組み合わせ（離しても何も起きない）
export function isHold(src, tgt) {
  return (src === 'kettle' && (tgt === 'dripper' || tgt === 'server')) || (isSrv(src) && !!tgt?.startsWith('slot:'));
}
// 掴んだときの見た目（カップなら中身）
export function itemOf(S, src) {
  if (src.startsWith('slot:')) return S.slots[+src.slice(5)];
  if (src === 'shotOut') return 'shot';
  if (src === 'case') return 'cake';
  return null;
}

// 置けるか（ok と、だめなときの一言）。drop と同じ判定
export function check(S, src, tgt) {
  return act(S, src, tgt, null);
}
export function drop(S, src, tgt, emit = () => {}) {
  if (S.phase !== 'open') return { ok: false };
  return act(S, src, tgt, emit);
}
function act(S, src, tgt, emit) {
  const st = S.st, d = st.dripper, e = st.espresso;
  const sv = isSrv(src) ? srvOf(S, src) : st.server;
  const go = !!emit;
  const no = (msg) => ({ ok: false, msg });
  const yes = (fn, snd = 'tap') => { if (go) { fn(); emit(snd, tgt); } return { ok: true }; };
  const freeSlot = () => freeSpot(S) >= 0;
  if (src === tgt) return no('');
  // 受け渡し台のカップ
  const slotI = (x) => (x?.startsWith('slot:') ? +x.slice(5) : -1);
  const si = slotI(src), ti = slotI(tgt);
  const cupAt = ti >= 0 ? S.slots[ti] : null;
  if (tgt.startsWith('cust:')) {
    const c = S.cust.find((x) => x.id === +tgt.slice(5));
    if (!c || c.leave) return no('');
    const k = si >= 0 ? S.slots[si] : src === 'case' ? 'cake' : null;
    if (!k) return no('');
    if (si >= 0 && isStale(S, si)) return no('時間がたって出せないよ。ゴミ箱へ');
    if (!remaining(c).includes(k)) return no(FINISHED.has(k) ? 'ご注文とちがうよ' : 'まだできあがっていないよ');
    return yes(() => {
      if (si >= 0) setSlot(S, si, null); else st.case.n--;
      c.got.push(k);
      if (remaining(c).length === 0 && c.coming.length === 0) pay(S, c, emit);
    }, 'give');
  }
  if (tgt === 'trash') {
    if (si >= 0) return yes(() => setSlot(S, si, null), 'trash');
    if (src === 'dripper') {
      if (!d.paper && !d.grounds) return no('まだ使っていないよ');
      // ペーパーだけ捨てる。ドリッパーはその場（サーバーの上か置き台）に残る
      return yes(() => Object.assign(d, { paper: false, grounds: false, water: 0, step: '', t: 0 }), 'trash');
    }
    if (isSrv(src)) {
      if (!sv.n && !sv.ice) return no('サーバーは空っぽだよ');
      return yes(() => Object.assign(sv, { n: 0, kind: null, ice: false }), 'trash');
    }
    if (src === 'shotOut') return yes(() => e.out--, 'trash');
    if (src === 'pitcher') return yes(() => (st.pitcher.foam = false), 'trash');
    return no('');
  }
  switch (src) {
    case 'beans':
      if (tgt !== 'grinder') return no('豆はグラインダーへ');
      if (st.grinder.busy) return no('いま挽いているところ');
      if (st.grinder.dose >= doseCap(S)) return no('粉はもうあるよ');
      return yes(() => (st.grinder.busy = T.grind), 'grind');
    case 'paper':
      if (tgt !== 'dripper' && !(tgt === 'stand' && d.at === 'stand') && !(tgt === 'server' && d.at === 'server')) return no('ペーパーはドリッパーへ');
      if (d.step === 'used') return no('使ったペーパーをゴミ箱へ');
      if (d.paper) return no('ペーパーはもう入っているよ');
      return yes(() => (d.paper = true), 'set');
    case 'dose': {
      const toDrip = tgt === 'dripper' || (tgt === 'stand' && d.at === 'stand');
      if (toDrip) {
        if (d.step === 'used') return no('使ったペーパーをゴミ箱へ');
        if (!d.paper) return no('先にペーパーをセットしよう');
        if (d.grounds) return no('粉はもう入っているよ');
        return yes(() => { st.grinder.dose--; d.grounds = true; d.step = 'ready'; }, 'set');
      }
      if (tgt === 'espresso') {
        if (e.dose || e.busy) return no('もう粉が入っているよ');
        return yes(() => { st.grinder.dose--; e.dose = true; }, 'set');
      }
      if (isMach(tgt)) {
        const M = st[tgt], on = onMach(S, tgt);
        if (M.busy) return no('いま抽出中');
        if (!on) return no('先にサーバーをマシンにセットしよう');
        if (srvOf(S, on).n > 0) return no('先にサーバーのコーヒーを出すか、空のサーバーと入れかえよう');
        return yes(() => { st.grinder.dose--; M.busy = T.machine; }, 'machine');
      }
      return no(has(S, 'machine') ? '粉はコーヒーマシンかエスプレッソへ' : '粉はドリッパーへ');
    }
    case 'dripper':
      if (tgt === 'server') {
        if (d.at === 'server') return no('');
        if (sv.n > 0) return no('先にサーバーのコーヒーを出してね');
        if (d.step === 'used') return no('使ったペーパーをゴミ箱へ');
        return yes(() => (d.at = 'server'), 'set');
      }
      if (tgt === 'stand') {
        if (d.at === 'stand') return no('');
        if (d.step === 'pour') return no('注いでいる途中だよ');
        return yes(() => (d.at = 'stand'), 'set');
      }
      return no(d.step === 'used' ? '使ったペーパーはゴミ箱へ' : 'ドリッパーはサーバーの上へ');
    case 'kettle':
      if (tgt === 'stove') return yes(() => {}, 'tap');
      if (isHold(src, tgt)) return d.at === 'server' && d.grounds ? { ok: true, hold: true } : no(d.at === 'server' ? '先にペーパーと粉を' : 'ドリッパーをサーバーの上へ');
      return no('ケトルはドリッパーの上で傾けよう');
    case 'glasses':
      if (ti >= 0 || tgt === 'slots') {
        if (!freeSlot()) return no('受け渡し台がいっぱい');
        return yes(() => place(S, 'glass', ti), 'set'); // 空いた場所ならそこへ、埋まっていれば左から空いている所へ
      }
      return no('グラスは受け渡し台へ（アイスコーヒー用）');
    case 'cups':
      if (ti >= 0 || tgt === 'slots') {
        if (!freeSlot()) return no('受け渡し台がいっぱい');
        return yes(() => place(S, 'cup', ti), 'set');
      }
      if (tgt === 'server') return no('カップは受け渡し台へ置いて、サーバーから注ごう');
      if (tgt === 'espresso') {
        if (e.cup || e.busy) return no('カップはもう置いてあるよ');
        if (e.out) return no('先にエスプレッソを取ろう');
        return yes(() => (e.cup = true), 'set');
      }
      return no('カップは受け渡し台へ');
    case 'server': case 'server2': case 'server3': case 'server4':
      if (isMach(tgt)) {
        // マシンにセット。ほかのサーバーが乗っていたら入れかえ
        const M = st[tgt], from = srvAt(S, src);
        if (from === tgt) return no('');
        if (M.busy) return no('いま抽出中');
        return yes(() => { const old = M.on; M.on = srvIdx(src); if (from) st[from].on = old; }, 'set');
      }
      if (tgt === 'rack') {
        const from = srvAt(S, src);
        if (!from) return no('');
        if (srvIds(S).filter((id) => !srvAt(S, id)).length >= padCount(S)) return no('サーバー置きがいっぱい。ほかのサーバーと入れかえよう');
        return yes(() => (st[from].on = -1), 'set');
      }
      if (ti >= 0) {
        if (cupAt !== 'cup' && cupAt !== 'glass') return no(cupAt ? 'からっぽのカップに注ごう' : '先にカップを置こう');
        if (sv.n < 1) return no(sv.ice ? 'まだ氷だけだよ' : 'サーバーが空っぽ');
        if (VESSEL[sv.kind] !== cupAt) return no(sv.kind === 'iced' ? 'アイスコーヒーはグラスに注ごう' : 'ホットはカップに注ごう');
        return { ok: true, hold: true };
      }
      return no(has(S, 'machine') ? 'カップの上で傾けて注ぐか、マシンにセットしよう' : 'カップの上で傾けて注ごう');
    case 'ice': {
      const sid = isSrv(tgt) ? tgt : isMach(tgt) ? onMach(S, tgt) : null;
      if (sid) {
        const s = srvOf(S, sid);
        if (!s) return no('');
        if (sid === 'server' && d.at === 'server' && !has(S, 'machine')) return no('ドリッパーをどけてから');
        if (s.n > 0) return no('先にサーバーのコーヒーを出してね');
        if (s.ice) return no('氷はもう入っているよ');
        if (!srvFree(S, sid)) return no('いま抽出中');
        return yes(() => (s.ice = true), 'ice');
      }
      if (cupAt === 'shot') return yes(() => setSlot(S, ti, 'shotIce'), 'ice');
      return no(has(S, 'ilatte') ? '氷はサーバーか、エスプレッソのカップへ' : '氷はサーバーへ');
    }
    case 'milk':
      if (tgt === 'wand') {
        if (st.pitcher.foam || st.pitcher.busy) return no('泡ミルクはもうあるよ');
        return yes(() => (st.pitcher.busy = T.steam), 'steam');
      }
      if (cupAt === 'shotIce') return yes(() => setSlot(S, ti, 'ilatte'), 'milk');
      return no(cupAt ? 'このカップにはミルクの泡を' : 'ミルクはスチームノズルへ');
    case 'pitcher':
      if (cupAt === 'shot') return yes(() => { setSlot(S, ti, 'latte'); st.pitcher.foam = false; }, 'foam');
      if (cupAt === 'shotChoco') return yes(() => { setSlot(S, ti, 'mocha'); st.pitcher.foam = false; }, 'foam');
      return no('泡ミルクはエスプレッソのカップへ');
    case 'choco':
      if (cupAt === 'shot') return yes(() => setSlot(S, ti, 'shotChoco'), 'milk');
      return no('チョコはエスプレッソのカップへ');
    case 'shotOut':
      if (ti >= 0 || tgt === 'slots') {
        if (!freeSlot()) return no('受け渡し台がいっぱい');
        return yes(() => { place(S, 'shot', ti); e.out--; }, 'pourCup');
      }
      return no('エスプレッソは受け渡し台へ');
    case 'dough':
      if (tgt !== 'oven') return no('生地はオーブンへ');
      if (st.oven.busy) return no('焼いているところ');
      if (st.case.n > T.caseCap - T.ovenYield) return no('ショーケースがいっぱい');
      return yes(() => (st.oven.busy = T.oven), 'oven');
    case 'case':
      if (ti >= 0 || tgt === 'slots') {
        if (!freeSlot()) return no('受け渡し台がいっぱい');
        return yes(() => { place(S, 'cake', ti); st.case.n--; }, 'pourCup');
      }
      return no('ケーキはお客さんへ');
  }
  if (si >= 0) return no(tgt.startsWith('slot:') ? '' : 'お客さんへドラッグして渡そう');
  return no('');
}

// ケトルをドリッパーの上で持っている間（毎フレーム）。戻り値: 注げた / 一言
export function pour(S, dt, emit = () => {}) {
  const d = S.st.dripper, k = S.st.kettle;
  if (S.phase !== 'open') return { ok: false };
  if (d.at !== 'server') return { ok: false, msg: 'ドリッパーをサーバーの上へ' };
  if (!d.grounds) return { ok: false, msg: d.paper ? '粉を入れよう' : 'ペーパーと粉を入れよう' };
  if (k.w <= 0 || k.heat) return { ok: false, msg: 'お湯がない！ コンロへ戻そう' };
  if (d.step === 'bloom') return { ok: false, msg: 'じっくり蒸らし中…', wait: true };
  if (d.step === 'drip' || d.step === 'used') return { ok: false, msg: d.step === 'drip' ? '落ちているところ' : '' };
  const dw = dt * T.pourRate;
  d.water = Math.min(1, d.water + dw);
  k.w = Math.max(0, k.w - dw * T.kettleUse);
  if (d.step === 'ready' && d.water >= T.bloomAt) { d.step = 'bloom'; d.t = T.bloom; emit('done', 'dripper'); }
  else if (d.step === 'pour' && d.water >= 1) { d.step = 'drip'; d.t = T.drip; emit('done', 'dripper'); }
  return { ok: true };
}

// サーバーを受け渡し台の空のカップの上で持っている間
export function pourCup(S, dt, i, emit = () => {}, id = 'server') {
  const sv = srvOf(S, id);
  if (S.phase !== 'open' || !srvFree(S, id) || sv.n < 1 || S.slots[i] !== VESSEL[sv.kind]) { sv.cupT = 0; return { ok: false }; }
  sv.cupT += dt;
  if (sv.cupT >= T.cupPour) {
    sv.cupT = 0;
    setSlot(S, i, sv.kind); sv.n--; if (!sv.n) sv.kind = null;
    emit('pourCup', 'slot:' + i);
    return { ok: true, done: true };
  }
  return { ok: true };
}
function pay(S, c, emit) {
  const mult = 1 + 0.08 * lv(S, 'deco');
  const price = Math.round(c.order.reduce((a, k) => a + MENU[k].price, 0) * mult / 10) * 10;
  const ratio = Math.max(0, c.pat / c.patMax);
  const tip = Math.round(price * 0.3 * ratio / 10) * 10;
  S.coins += price + tip;
  S.served++; S.rep += ratio > 0.6 ? 2 : 1;
  for (const k of c.order) S.servedBy[k] = (S.servedBy[k] || 0) + 1;
  S.dayStats.sales += price + tip; S.dayStats.tips += tip; S.dayStats.served++;
  c.leave = 1.4; c.mood = ratio > 0.6 ? 'love' : 'happy'; c.paid = price + tip;
  emit('pay', { cid: c.id, amount: price + tip, tip });
}
export function buy(S, id, emit = () => {}) {
  const it = SHOP_BY[id];
  if (!it || !shopList(S).some((x) => x.id === id)) return { ok: false };
  const p = priceOf(S, it);
  if (S.coins < p) return { ok: false, msg: 'お金が足りない' };
  S.coins -= p;
  S.own[id] = lv(S, id) + 1;
  if (id === 'machine') {
    const d = S.st.dripper;
    if (d.grounds && d.step === 'ready') S.st.grinder.dose = Math.min(T.doseCapAuto, S.st.grinder.dose + 1);
    Object.assign(d, { at: 'stand', paper: false, grounds: false, water: 0, step: '', t: 0 });
  }
  if (['machine', 'machine2', 'srvAdd'].includes(id)) setupServers(S);
  emit('buy', id);
  return { ok: true, item: it };
}
export function nextDay(S) {
  if (S.phase !== 'closed') return;
  S.day++; S.clock = OPEN_MIN; S.phase = 'open'; S.nextIn = 2;
  S.dayStats = { sales: 0, tips: 0, served: 0, lost: 0 };
  // 新しい日は片付いたお店から: 台のカップ、サーバーのコーヒー、ドリッパーや機械の中身を全部リセット
  const fresh = newState();
  S.slots = []; S.fresh = []; S.st = fresh.st; S.staff = fresh.staff; S.cust = [];
  setupServers(S);
}
export const clockText = (S) => { const m = Math.floor(S.clock); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const dayProgress = (S) => (S.clock - OPEN_MIN) / (CLOSE_MIN - OPEN_MIN);
export const lastOrder = (S) => S.clock >= LAST_ORDER;

// ---------- 次にやるとよいこと（ヒントの指と、自動プレイの両方で使う） ----------
// 戻り値: { from, to, hold?（ケトルのように持ったまま） } / null
export function advise(S) {
  if (S.phase !== 'open') return null;
  const st = S.st, d = st.dripper, sv = st.server, e = st.espresso;
  const cs = activeCust(S).sort((a, b) => a.pat - b.pat);
  const free = freeSpot(S) >= 0;
  const ok = (from, to) => (canDrag(S, from) && check(S, from, to).ok ? { from, to } : null);
  // 1) 受け渡し台から渡せる物
  for (let i = 0; i < S.slots.length; i++) {
    const k = S.slots[i];
    if (!k || !FINISHED.has(k) || isStale(S, i)) continue;
    const c = cs.find((c) => remaining(c).includes(k));
    if (c) return { from: 'slot:' + i, to: 'cust:' + c.id };
  }
  const needs = [];
  for (const c of cs) for (const k of remaining(c)) needs.push(k);
  const want = [...needs];
  const take = (k) => { const i = want.indexOf(k); if (i >= 0) { want.splice(i, 1); return true; } return false; };
  const use = S.slots.map((k, i) => (!k ? true : isStale(S, i) ? false : k === 'cup' || k === 'glass' ? null : FINISHED.has(k) ? take(k) : NEXT_OF[k].some((n) => take(n))));
  // 空のカップは、まだ足りないホット・アイスの数だけ使う（want からは引かない: 淹れる指示が要るので）
  const left = { cup: want.filter((x) => x === 'hot').length, glass: want.filter((x) => x === 'iced').length };
  for (let i = 0; i < S.slots.length; i++) if (use[i] === null) use[i] = left[S.slots[i]]-- > 0;
  const grind = () => (!has(S, 'grinder') && !st.grinder.busy && st.grinder.dose < doseCap(S) ? { from: 'beans', to: 'grinder' } : null);
  // サーバーのコーヒーを注ぐ前に、上のドリッパーをどける（使ったペーパーは先に捨てる）
  const clearServer = () => (d.at !== 'server' ? null : d.step === 'used' ? { from: 'dripper', to: 'trash' } : !['bloom', 'drip'].includes(d.step) ? { from: 'dripper', to: 'stand' } : null);
  // 2) 途中のカップを仕上げる / いらない物を捨てる
  for (let i = 0; i < S.slots.length; i++) {
    const k = S.slots[i], to = 'slot:' + i;
    if (!k) continue;
    if (!use[i]) { if (!free || !FINISHED.has(k) || isStale(S, i)) return { from: to, to: 'trash' }; continue; }
    if (k === 'cup' || k === 'glass') {
      const kind = k === 'cup' ? 'hot' : 'iced';
      if (needs.includes(kind)) {
        const sid = srvIds(S).find((id) => pourable(S, id, kind));
        if (sid) return { from: sid, to, hold: true };
        if (sv.n > 0 && sv.kind === kind) { const c = clearServer(); if (c) return c; }
      }
      continue;
    }
    if (k === 'shotIce') return { from: 'milk', to };
    if (k === 'shot' || k === 'shotChoco') {
      const target = k === 'shotChoco' ? 'mocha' : ['latte', 'ilatte', 'mocha'].find((n) => needs.includes(n));
      if (target === 'ilatte') return { from: 'ice', to };
      if (target === 'mocha' && k === 'shot') return { from: 'choco', to };
      if (st.pitcher.foam) return { from: 'pitcher', to };
      if (!st.pitcher.busy && !has(S, 'steamer')) return { from: 'milk', to: 'wand' };
    }
  }
  let svLeft = sv.n;
  // コーヒーマシン: サーバーの中と抽出中の分（種類ごと）
  const mach = has(S, 'machine');
  const avail = { hot: 0, iced: 0 };
  if (mach) {
    for (const id of srvIds(S)) { const s = srvOf(S, id); if (s.n > 0) avail[s.kind] += s.n; }
    for (const m of machIds(S)) { const id = onMach(S, m); if (st[m].busy && id) avail[srvOf(S, id).ice ? 'iced' : 'hot'] += srvCap(S); }
  }
  // マシンで k を淹れるための次の一手
  const brew = (k) => {
    const ice = k === 'iced';
    const pads = srvIds(S).filter((id) => !srvAt(S, id));
    const empty = (id) => srvOf(S, id).n === 0;
    for (const m of machIds(S)) {
      if (st[m].busy) continue;
      const on = onMach(S, m), s = on && srvOf(S, on);
      if (s && empty(on) && s.ice === ice) return st.grinder.dose > 0 ? { from: 'dose', to: m } : grind();
      let c = pads.find((id) => empty(id) && srvOf(S, id).ice === ice);
      if (c) return { from: c, to: m };
      if (s && empty(on) && ice) return { from: 'ice', to: on };
      if (ice && (c = pads.find(empty))) return { from: 'ice', to: c };
      if (s && empty(on)) return { from: on, to: 'trash' }; // 氷を捨ててホットに
      if ((c = pads.find(empty))) return { from: c, to: 'trash' };
      const junk = srvIds(S).find((id) => pourable(S, id) && !want.includes(srvOf(S, id).kind));
      if (junk) return { from: junk, to: 'trash' };
    }
    return null;
  };
  for (const k of want) {
    let a = null;
    if ((k === 'hot' || k === 'iced') && mach) {
      if (avail[k] > 0) {
        avail[k]--;
        if (!has(S, 'hall') && free && !S.slots.includes(VESSEL[k]) && srvIds(S).some((id) => pourable(S, id, k))) a = { from: VESSEL[k] === 'glass' ? 'glasses' : 'cups', to: 'slots' };
      } else if (!has(S, 'dripStaff')) a = brew(k);
    } else if (k === 'hot' || k === 'iced') {
      if (sv.n > 0 && sv.kind === k) {
        if (svLeft-- > 0 && !has(S, 'hall')) {
          if (free && !S.slots.includes(VESSEL[k])) a = { from: VESSEL[k] === 'glass' ? 'glasses' : 'cups', to: 'slots' };
          else if (d.at === 'server') a = clearServer();
        }
      } else if (sv.n > 0) {
        if (!want.includes(sv.kind) && d.at !== 'server') a = { from: 'server', to: 'trash' };
        else if (d.at === 'server') a = clearServer();
      } else {
        const want_ice = k === 'iced';
        if (d.step === 'used') a = { from: 'dripper', to: 'trash' };
        else if (d.at === 'server' && ['bloom', 'drip'].includes(d.step)) a = null;
        else if (d.at === 'server' && ['ready', 'pour'].includes(d.step) && (d.step === 'pour' || sv.ice === want_ice)) a = st.kettle.heat ? null : { from: 'kettle', to: 'dripper', hold: true };
        else if (sv.ice !== want_ice && d.step !== 'pour') {
          if (d.at === 'server') a = { from: 'dripper', to: 'stand' };
          else a = want_ice ? { from: 'ice', to: 'server' } : { from: 'server', to: 'trash' };
        } else if (!d.paper) a = { from: 'paper', to: 'dripper' };
        else if (!d.grounds) a = st.grinder.dose > 0 ? { from: 'dose', to: 'dripper' } : grind();
        else if (d.at === 'stand') a = { from: 'dripper', to: 'server' };
      }
    } else if (k === 'latte' || k === 'ilatte' || k === 'mocha') {
      if (has(S, 'barista')) continue;
      if (e.out > 0) a = free ? { from: 'shotOut', to: 'slots' } : null;
      else if (!e.busy) {
        if (!e.dose) a = st.grinder.dose > 0 ? { from: 'dose', to: 'espresso' } : grind();
        else if (!e.cup) a = { from: 'cups', to: 'espresso' };
      }
      if (!a && k !== 'ilatte' && !st.pitcher.foam && !st.pitcher.busy && !has(S, 'steamer')) a = { from: 'milk', to: 'wand' };
    } else if (k === 'cake') {
      if (has(S, 'hall') && st.case.n > 0) continue;
      const c = cs.find((c) => remaining(c).includes('cake'));
      if (st.case.n > 0 && c) a = { from: 'case', to: 'cust:' + c.id };
      else if (!st.oven.busy && st.case.n === 0 && !has(S, 'patissier')) a = { from: 'dough', to: 'oven' };
    }
    if (a) return a;
  }
  const g = st.grinder.dose < 1 ? grind() : null;
  if (g) return g;
  return null;
}
