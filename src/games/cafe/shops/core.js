// 新しい4つの店（パン屋・花屋・洋食屋・本屋）で共通の中身: 1日の時計、お客さん、会計、お店を育てる買い物
// 店ごとの遊びは bakery.js / flower.js / grill.js / book.js の「店の決まり（D）」に書く。DOM なしで tools/cafe-bot.mjs からも動く
//
// D = {
//   id, name, icon, menu, SHOP（育てる物）, how（作り方の説明）, first（はじめからあるメニューの作り方。なくてもよい）
//   st()              作業台の最初の状態
//   seats(S), gap(S)  席の数 / お客さんの来る間隔（秒）
//   want(S)           次のお客さんの注文 { ... }
//   patience(S, c)    待ってくれる秒数
//   late?             true なら、注文はお客さんが来たときに決める（先の人の注文は作らない）
//   ready(S)?         false のあいだは、仕込み時間が終わらない / soldOut(S)? true なら、もうお客さんは来ない / blocked(S, i)? true なら、席 i は使えない
//   tick(S, dt, emit) 店ごとの毎フレーム
//   canDrag(S, src), act(S, src, tgt, emit), hold(S, dt, src, tgt, emit)?, tap(S, id, emit)?
//   deliver(S, c, k, emit)  スタッフが運び終わったとき
//   view(S)           画面に並べる物（shop3d.js が表示する）
//   carry(S, src)     持っているときの見た目
//   advise(S)         次にやるとよいこと（最初の案内と自動プレイ）
// }
import { makeLook } from '../people.js';
import * as Mem from '../memory.js';

export const OPEN_MIN = 480, CLOSE_MIN = 1200, DAY = 300;
const SPEED = (CLOSE_MIN - OPEN_MIN) / DAY; // 時計の進み方（ゲームの分/秒）。仕込み中も営業中も、カフェ（engine.js）とどの店でも同じにする
// 店ごとの時刻: open は開店、close は閉店（書いていない店は OPEN_MIN・CLOSE_MIN）、prep は仕込み時間の倍率
// first: 1日目から仕込み時間がある
const HOURS = {
  bakery: { open: 360, close: 1080, prep: 3 }, // パン屋は朝が早く、閉まるのも早い。ふくらませて焼くまで約20秒かかるので、仕込みも長い
  grill: { open: 660, close: 1320, prep: (S) => 1.5 + 0.5 * ['omu', 'napo', 'stew'].filter((k) => has(S, k)).length, first: true }, // 洋食屋は、朝から仕込んで昼に開ける。料理が増えると、仕込みも長くなる。仕込んだ分だけで営業するので、1日目から仕込みがある
};
export const openMin = (S) => HOURS[S.id]?.open ?? OPEN_MIN;
export const closeMin = (S) => HOURS[S.id]?.close ?? CLOSE_MIN;
const lastMin = (S) => closeMin(S) - 30; // ラストオーダー
const prepMin = (S, perk) => { const k = HOURS[S.id]?.prep ?? 1; return perk.prep * (typeof k === 'function' ? k(S) : k); };
export const PZ = -2.0; // お客さんとの受け渡し台の奥行き

export function newShop(D, perk = {}) {
  const S = {
    id: D.id, days: 1, clock: openMin(D), phase: 'open', t: 0,
    coins: 0, served: 0, love: 0, lost: 0, best: 0, servedBy: {}, own: {},
    st: D.st(), cust: [], next: [], nextIn: 2, cid: 1, fly: [], fid: 1,
    seenHow: false, perk, dayStats: stats(), mem: [], // mem: 思い出（memory.js）
  };
  return S;
}
const stats = () => ({ sales: 0, tips: 0, served: 0, lost: 0, love: 0, waste: 0 });

export const lv = (S, id) => S.own[id] || 0;
export const has = (S, id) => lv(S, id) > 0;
export const priceOf = (S, it) => (it.max ? Math.round(it.cost * it.grow ** lv(S, it.id) / 100) * 100 : it.cost);
export const itemName = (it, n) => (it.names ? it.names[n - 1] : it.name + (it.max ? ` Lv${n}` : ''));
const owned = (S, it) => (it.max ? lv(S, it.id) >= it.max : has(S, it.id));
export function shopPreview(D, S) {
  const by = Object.fromEntries(D.SHOP.map((x) => [x.id, x]));
  const row = (it) => {
    const miss = (it.after || []).filter((a) => !has(S, a)).map((a) => by[a].name);
    const why = miss.length ? `${miss.join('・')}のあとで` : it.need && !it.need(S) ? it.needText || '' : '';
    return { ...it, price: priceOf(S, it), lv: lv(S, it.id), locked: !!miss.length || (it.need && !it.need(S)) || false, why };
  };
  const all = D.SHOP.filter((it) => !owned(S, it)).map(row);
  return [...all.filter((x) => !x.locked), ...all.filter((x) => x.locked)];
}
export const shopList = (D, S) => shopPreview(D, S).filter((x) => !x.locked);
export function buy(D, S, id, emit = () => {}) {
  const it = shopList(D, S).find((x) => x.id === id);
  if (!it) return { ok: false };
  if (S.coins < it.price) return { ok: false, msg: 'お金が足りない' };
  S.coins -= it.price; S.own[id] = lv(S, id) + 1;
  D.onBuy?.(S, id);
  emit('buy', id);
  return { ok: true, item: it };
}
export const level = (D, S) => D.SHOP.filter((x) => !x.max && has(S, x.id)).length;
export const total = (D) => D.SHOP.filter((x) => !x.max).length;

// ---------- お客さん ----------
export const active = (S) => S.cust.filter((c) => !c.leave && !c.gone);
export const byUrgency = (S) => active(S).sort((a, b) => a.pat - b.pat);
export const custOf = (S, tgt) => (tgt?.startsWith('cust:') ? S.cust.find((c) => c.id === +tgt.slice(5) && !c.leave) : null);
function rush(S) {
  const h = Math.floor(S.clock / 60), P = S.perk;
  const base = h < 10 ? 1.25 : h < 12 ? 0.9 : h < 14 ? 1.25 : h < 17 ? 0.9 : h < 19 ? 1.1 : 0.8;
  return base * (S.clock >= closeMin(S) - 180 && P.evening ? 1.45 : 1) * (P.rush || 1);
}
// S.next はこのあと来る人（画面の右上に3人まで出す）。ラストオーダーが近づいたら、あと3人（S.left）と決めて、出した人はみな間に合うように来る。1人ずつ減って、最後はなくなる
const SEEN = 3, meanGap = (D, S) => D.gap(S) / (1 + 0.06 * lv(S, 'deco')) / rush(S), toLast = (S) => (lastMin(S) - S.clock) / SPEED;
function lastFew(D, S) {
  if (S.practice || S.left != null || toLast(S) - S.nextIn > meanGap(D, S) * (SEEN - 0.5)) return;
  S.left = SEEN; S.next.length = Math.min(S.next.length, SEEN);
}
function fillNext(D, S) {
  while (!S.practice && !D.late && S.next.length < (S.left ?? 4)) S.next.push({ look: makeLook(), ...D.want(S) });
}
const spots = (D, S) => Math.min(D.seats(S), S.served < 1 ? 1 : S.served < 4 ? 2 : 9);
export const seatX = (n, i) => -2.0 + (i + 0.5) * (4.0 / n);

// お会計。q は出来ばえ（0〜1）。チップは早さと出来ばえで決まる
export function pay(S, c, emit, price, q = 1, love = null) {
  const p = Math.round(price * (1 + 0.05 * lv(S, 'deco')) * (S.perk.price || 1) / 10) * 10;
  const r = Math.max(0, c.pat / c.patMax);
  const tip = Math.round(p * 0.3 * r * q / 10) * 10;
  const L = love ?? (r > 0.5 && q > 0.8);
  S.coins += p + tip; S.served++;
  Object.assign(S.dayStats, { sales: S.dayStats.sales + p + tip, tips: S.dayStats.tips + tip, served: S.dayStats.served + 1 });
  if (L) { S.love++; S.dayStats.love++; }
  Mem.served(S, c);
  c.leave = 1.4; c.mood = L ? 'love' : q > 0.35 ? 'happy' : 'meh';
  emit('pay', { cid: c.id, amount: p + tip, tip });
}
// 決まった金額のお会計（花屋の特注）。内装の値上げやチップは付かない。love: 目標「みずみずしい花を渡す」などに数える / memo: 思い出に残す中身
export function payFlat(S, c, emit, yen, mood, love, memo) {
  S.coins += yen; S.served++;
  if (love) { S.love++; S.dayStats.love++; }
  Object.assign(S.dayStats, { sales: S.dayStats.sales + yen, served: S.dayStats.served + 1, sp: (S.dayStats.sp || 0) + 1, spYen: (S.dayStats.spYen || 0) + yen });
  Mem.served(S, c, memo);
  c.leave = 1.4; c.mood = mood;
  emit('pay', { cid: c.id, amount: yen, tip: 0 });
}
export const count = (S, k) => { S.servedBy[k] = (S.servedBy[k] || 0) + 1; };

// スタッフが運ぶ（ふわっと飛んでいく）
export function send(S, c, k, x, z) { S.fly.push({ id: S.fid++, cid: c.id, k, x, z, t: 0 }); }

export function tick(D, S, dt, emit = () => {}) {
  if (S.phase !== 'open') return;
  S.t += dt;
  if (canOpen(D, S) > 1) openNow(D, S);
  const open = openMin(S), close = closeMin(S), prep = S.clock < open;
  if (S.served >= 2 || S.days > 1 || prep) S.clock = Math.min(close, S.clock + dt * SPEED);
  if (prep && S.clock >= open && D.ready && !D.ready(S)) S.clock = open - 0.5;
  if (prep && S.clock >= open) emit('open');
  if (S.clock >= open) lastFew(D, S);
  fillNext(D, S);
  D.tick(S, dt, emit);
  for (const f of S.fly) { f.t += dt; if (f.t >= 0.9) { const c = S.cust.find((x) => x.id === f.cid && !x.leave); if (c) { D.deliver(S, c, f.k, emit); emit('staffServe', c.id); } } }
  if (S.fly.length) S.fly = S.fly.filter((f) => f.t < 0.9);
  for (const c of S.cust) {
    if (c.leave) { c.leave -= dt; if (c.leave <= 0) c.gone = true; continue; }
    if (!S.practice) c.pat -= dt;
    if (c.pat <= 0) { c.leave = 1.4; c.mood = 'angry'; S.lost++; S.dayStats.lost++; emit('angry', c.id); }
  }
  if (S.cust.some((c) => c.gone)) S.cust = S.cust.filter((c) => !c.gone);
  const sold = soldOut(D, S);
  if (S.clock < lastMin(S) && !sold) {
    if (S.clock >= open) S.nextIn -= dt;
    if (S.nextIn <= 0 && S.left !== 0) {
      let slot = 0; while (S.cust.some((x) => x.slot === slot) || D.blocked?.(S, slot)) slot++;
      if (S.cust.length < spots(D, S) && slot < D.seats(S)) {
        const c = { id: S.cid++, slot, got: [], coming: [], leave: 0, mood: '', ...(S.next.shift() || { look: makeLook(), ...D.want(S) }) };
        const p = D.patience(S, c) * (S.served < 3 ? 3 : 1) * (S.perk.flower ? 1.25 : 1);
        c.pat = c.patMax = p;
        S.cust.push(c); if (S.left) S.left--; fillNext(D, S); emit('arrive');
        S.nextIn = S.served < 3 ? 8 : meanGap(D, S) * (0.7 + Math.random() * 0.6);
        if (S.left) S.nextIn = Math.min(S.nextIn, Math.max(0, toLast(S) - 1) / S.left);
      } else S.nextIn = 0.8;
    }
  } else if (!S.cust.length) {
    S.phase = 'closed'; S.clock = close; S.best = Math.max(S.best, S.dayStats.sales);
    D.onClose?.(S);
    emit('close');
  }
}
// 営業中に、出せる物が全部なくなったか。なくなったら新しいお客さんは来ず、いまのお客さんが帰ったら閉店
const soldOut = (D, S) => S.phase === 'open' && S.clock >= openMin(S) && !S.practice && !!D.soldOut?.(S);
// 新しい日（片付いた店から）
export function startDay(D, S, perk) {
  S.perk = perk;
  if (S.phase === 'closed') { S.days++; S.phase = 'open'; }
  S.clock = openMin(S) - (S.days > 1 || HOURS[S.id]?.first ? prepMin(S, perk) : 0);
  Object.assign(S, { st: D.st(), cust: [], next: [], left: null, fly: [], nextIn: 2, dayStats: stats() });
  D.onDay?.(S);
  fillNext(D, S);
}
export const canDrag = (D, S, src) => S.phase === 'open' && D.canDrag(S, src);
export const check = (D, S, src, tgt) => (src === tgt ? { ok: false } : D.act(S, src, tgt, null));
export const drop = (D, S, src, tgt, emit = () => {}) => (S.phase !== 'open' || src === tgt ? { ok: false } : D.act(S, src, tgt, emit));
// act の中で使う: だめ / できる（emit があるときだけ本当に行う）
export const ops = (emit) => ({
  no: (msg = '') => ({ ok: false, msg }),
  yes: (fn, snd = 'set', x) => { if (emit) { fn(); emit(snd, x); } return { ok: true }; },
});
export const clockText = (S) => { const m = Math.floor(S.clock); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const dayProgress = (S) => Math.max(0, (S.clock - openMin(S)) / (closeMin(S) - openMin(S)));
export const isPrep = (S) => S.phase === 'open' && S.clock < openMin(S);
// 仕込みがすんだら、開店時刻まで時計を飛ばせる。0 まだ飛ばせない / 1 もう飛ばしてもよい / 2 仕込む物がもうないので、自動で飛ばす（tick）
export const canOpen = (D, S) => (isPrep(S) && !S.practice && D.prepDone?.(S)) || 0;
export function openNow(D, S) { if (canOpen(D, S)) S.clock = openMin(S) - 0.001; } // つぎの tick で開店する
export const prepLeft = (S) => Math.max(0, Math.ceil(openMin(S) - S.clock));
export const lastOrder = (S) => S.clock >= lastMin(S);
export const DECO = { id: 'deco', icon: '🪴', cat: 'お店', name: '内装', cost: 9000, after: [], max: 5, grow: 1.6, desc: '値段が少し上がり、お客さんが増える' };
