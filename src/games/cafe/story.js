// ひだまり通りの物語の進み方（DOM なし）。会話の文は script.js、店の中身は engine.js（カフェ）と shops/*.js
//
// 1日の流れ（W.phase）: morning（通りで店を選ぶ）→ open（営業）→ result（閉店）→ night（夜の場面）→ 次の morning
// 物語は BEATS を上から1つずつ。目標がそろった日の夜に場面が流れ、店が開くと次の朝に屋根が1枚透明になる
import * as Cafe from './engine.js';
import * as C from './shops/core.js';
import bakery from './shops/bakery.js';
import flower from './shops/flower.js';
import grill from './shops/grill.js';
import book from './shops/book.js';
import * as Mem from './memory.js';
import { CHATS } from './script.js';

export const SAVE_KEY = 'cafe-story-v1';
const OLD_KEYS = ['cafe-v2']; // 物語になる前のデータ。引きつがないので消す

export const DEFS = { bakery, flower, grill, book };
// 通りの12軒（開く順番 = 通りのレベル）。own: 自分で営業する店
export const STREET = [
  { id: 'cafe', name: 'ひだまりカフェ', kind: 'カフェ', icon: '☕', own: true, give: 'すべての始まり' },
  { id: 'milk', name: '牛乳店', icon: '🥛', who: 'milk', give: 'カフェで、カプチーノなどミルクのメニューを出せる' },
  { id: 'bakery', name: 'パン屋 こむぎ', kind: 'パン屋', icon: '🍞', own: true, give: 'カフェで、トーストを出せる' },
  { id: 'grocer', name: '八百屋', icon: '🥬', who: 'yao', give: 'カフェで、サンドイッチを出せる' },
  { id: 'flower', name: '花みどり', kind: '花屋', icon: '💐', own: true, give: 'どの店でも、お客さんが長く待ってくれる' },
  { id: 'clock', name: '時計店', icon: '🕰️', who: 'clock', give: 'どの店でも、朝の仕込み時間が2倍になる' },
  { id: 'bike', name: '自転車店', icon: '🚲', who: 'bike', give: '店から店へのパンや野菜の配達が、2倍速くなる' },
  { id: 'grill', name: 'グリル ゴロウ', kind: '洋食屋', icon: '🍳', own: true, give: '仕込みから手をかけた、できたての洋食を出せる' },
  { id: 'photo', name: '写真館', icon: '📷', who: 'photo', give: 'アルバムで、名場面を見返せる' },
  { id: 'book', name: '栞堂', kind: '本屋', icon: '📚', own: true, give: '本を読む人が、カフェでおかわりをしてくれる' },
  { id: 'bath', name: '銭湯', icon: '♨️', who: 'bath', give: 'どの店でも、夕方のお客さんが増える' },
  { id: 'glass', name: '硝子店', icon: '🪟', who: 'kaicho', give: '通りぜんぶが、ひだまりになる（売上10%アップ）' },
];
export const SHOP_OF = Object.fromEntries(STREET.map((x) => [x.id, x]));
export const OWN = STREET.filter((x) => x.own).map((x) => x.id);
export const CHAPTERS = [
  null,
  { name: 'ひとつだけの日だまり', season: '冬', sky: 'winter' },
  { name: 'もう一度、焼く', season: '早春', sky: 'spring' },
  { name: '花の咲く通り', season: '春', sky: 'spring' },
  { name: '雨の日の屋根', season: '梅雨', sky: 'rain' },
  { name: '日かげの本屋', season: '夏から秋', sky: 'summer' },
  { name: 'ひだまり市', season: '冬', sky: 'winter' },
  { name: 'ひだまり通り', season: 'それから', sky: 'spring' },
];

// ---------- 目標の部品 ----------
const served = (shop, max) => ({ shop, max, label: `${kindOf(shop)}でお客さんを迎える`, unit: '人', n: (W) => cnt(W, shop, 'served') });
const item = (shop, k, name, max) => ({ shop, max, label: `${name}を出す`, unit: '', n: (W) => (W.shops[shop]?.servedBy[k] || 0) - (W.base[shop]?.by[k] || 0) });
const own = (shop, id, name) => ({ shop, max: 1, buy: id, label: name, unit: '', n: (W) => Math.min(1, W.shops[shop]?.own[id] || 0) });
const love = (shop, max, what = 'ぴったりの品を渡す（♥3つ）') => ({ shop, max, label: `${kindOf(shop)}で、${what}`, unit: '人', n: (W) => cnt(W, shop, 'love') });
// 洋食屋の料理を、何人に出したか（同じ料理を2皿たのんだ人も1人）。dish は、朝の「今日のおすすめ」で目標の料理に印をつけるため
const dish = (k, max) => ({ ...item('grill', 'p:' + k, DEFS.grill.menu[k].name, max), unit: '人', dish: k });
const special = (max) => ({ ...item('flower', 'custom', '', max), label: '花屋で、特注の花束を渡す', unit: '件' });
const FRESH = 'みずみずしい花を渡す';
const days = (max, label) => ({ max, label, unit: '日', n: (W) => W.day - W.base.day + (W.phase === 'result' || W.phase === 'night' ? 1 : 0) });
const kindOf = (id) => SHOP_OF[id].kind || SHOP_OF[id].name;
const cnt = (W, shop, k) => (W.shops[shop]?.[k] || 0) - (W.base[shop]?.[k] || 0);

// goal: 目標の部品 / pay: 朝の通りで払う（払うとその場で場面が流れる） / night: 達成した夜の場面 / open: 開く店 / dawn: 次の朝の場面
// flag: 立てる印 / manage: 任せられるようになる店 / next: 章が終わり、次の章のはじめの場面 / fair: ひだまり市で営業する店
// お客さんの人数の目標は、店に慣れるはじめのうちだけ。そのあとは設備と新しいメニューを目標にする（人数で日数をのばすと、買う物がなくなってもお金が貯まり続ける）
export const BEATS = [
  // 第1章
  { ch: 1, title: '一杯ずつ淹れる', goal: [served('cafe', 15)], night: ['c1_first'] },
  { ch: 1, title: '日だまりの常連さん', goal: [served('cafe', 30)], night: ['c1_sota'], flag: 'sota' },
  { ch: 1, title: '運んでくれる人', goal: [own('cafe', 'hall', 'ソウタを迎える'), served('cafe', 25)], night: ['c1_milk'], open: 'milk', dawn: ['c1_roof'] },
  { ch: 1, title: '牛乳のある店', goal: [own('cafe', 'espresso', 'エスプレッソマシンを入れる'), item('cafe', 'latte', 'カプチーノ', 12)], night: ['c1_nagi'], flag: 'nagi' },
  { ch: 1, title: 'コーヒーを任せる', goal: [own('cafe', 'machine', 'コーヒーマシンを入れる'), own('cafe', 'dripStaff', 'ナギを迎える')], night: ['c1_end'], manage: 'cafe', next: ['c2_koharu'], nextFlag: 'koharu' },
  // 第2章
  { ch: 2, title: '焼きすぎたケーキ', goal: [own('cafe', 'cake', 'ケーキを始める'), item('cafe', 'cake', 'ケーキ', 8)], night: ['c2_kiln'] },
  { ch: 2, title: '古い窯に火を入れる', pay: 30000, payText: 'パン屋の鍵を受け取る', night: ['c2_open'], open: 'bakery', dawn: ['c2_roof'] },
  { ch: 2, title: '売れ残りのパン', goal: [served('bakery', 30)], night: ['c2_left'] },
  { ch: 2, title: '朝のトースト', goal: [own('cafe', 'toast', 'カフェでトーストを始める'), item('cafe', 'toast', 'トースト', 8)], night: ['c2_toast'] },
  { ch: 2, title: '焼きたてを待つ列', goal: [own('bakery', 'anpan', 'あんパンを始める'), own('bakery', 'croi', 'クロワッサンを始める'), item('bakery', 'croi', 'クロワッサン', 10)], night: ['c2_yao'], open: 'grocer', dawn: ['c2_yaoroof'] },
  { ch: 2, title: '4軒ぶんのトレー', goal: [own('cafe', 'sand', 'カフェでサンドイッチを始める'), item('cafe', 'sand', 'サンドイッチ', 8)], night: ['c2_sand'] },
  { ch: 2, title: '看板の名前', goal: [own('bakery', 'mixer', 'ミキサーを入れる'), own('bakery', 'oven', '窯を増やす'), own('bakery', 'staff', 'コハルに接客を頼む')], night: ['c2_end'], manage: 'bakery', next: ['c3_pot'] },
  // 第3章
  { ch: 3, title: '日だまりの鉢植え', pay: 100000, payText: '花屋の鍵を受け取る', night: ['c3_open'], open: 'flower', dawn: ['c3_roof'] },
  { ch: 3, title: '話を聞いて束ねる', goal: [served('flower', 30)], night: ['c3_kaicho'] },
  { ch: 3, title: 'ぴったりの花束', goal: [own('flower', 'carn', 'カーネーションを仕入れる'), love('flower', 20, FRESH)], night: ['c3_clock'], open: 'clock', dawn: ['c3_clockroof'] },
  { ch: 3, title: '屋根の妖精を見張る', goal: [own('flower', 'lily', 'ユリを仕入れる'), special(4)], night: ['c3_plan', 'c3_watch'] },
  { ch: 3, title: '5軒の店先', goal: [own('flower', 'wrap', 'ラッピング台を入れる'), own('flower', 'staff', 'ミドリに接客を頼む')], night: ['c3_end'], manage: 'flower', next: ['c4_rain'] },
  // 第4章
  { ch: 4, title: '雨もりの通り', goal: [days(3, '雨の日も、店を開ける')], night: ['c4_bike'], open: 'bike', dawn: ['c4_bikeroof'] },
  { ch: 4, title: '閉まった洋食屋', pay: 200000, payText: '洋食屋を手伝う準備をする', night: ['c4_open'], open: 'grill', dawn: ['c4_roof'] },
  { ch: 4, title: 'ゴロウの手の代わり', goal: [dish('hamb', 20)], night: ['c4_busy'] },
  { ch: 4, title: 'ひとりで抱えこむ', goal: [own('grill', 'omu', 'オムライスを始める'), own('grill', 'napo', 'ナポリタンを始める'), dish('napo', 15)], night: ['c4_busy2'], fall: true, dawn: ['c4_fall', 'c4_rest'] },
  { ch: 4, title: '雨やどりの通り', goal: [own('grill', 'seat3', 'カウンター席を増やす'), own('grill', 'washer', '食器洗い機を入れる')], night: ['c4_shelter'] },
  { ch: 4, title: '親父の代からの鍋', goal: [own('grill', 'stew', 'ビーフシチューを始める'), own('grill', 'staff', 'ゴロウに火の番を頼む'), dish('stew', 15)], night: ['c4_end'], manage: 'grill', next: ['c5_summer'] },
  // 第5章
  { ch: 5, title: '夏の通り', goal: [days(2, '好きな店で働く')], night: ['c5_photo'], open: 'photo', dawn: ['c5_photoroof'] },
  { ch: 5, title: '黒い布の本屋', pay: 400000, payText: '本屋の「準備営業」を手伝う', night: ['c5_open'], start: 'book' },
  { ch: 5, title: '話を聞いて選ぶ', goal: [served('book', 30)], night: ['c5_sun'] },
  { ch: 5, title: 'ぴったりの1冊', goal: [own('book', 'shelf', '本棚を増やす'), love('book', 25)], night: ['c5_sota'] },
  { ch: 5, title: 'ソウタのやりたいこと', goal: [own('book', 'pop', '手書きのPOPを置く'), own('book', 'staff', 'ソウタに聞き役を頼む')], night: ['c5_eve'], open: 'book', manage: 'book', frost: true, dawn: ['c5_end'], next: ['c6_start'] },
  // 第6章
  { ch: 6, title: '本のとなりで、おかわりを', goal: [item('cafe', 'refill', 'カフェでおかわり', 10)], night: ['c6_bath'], open: 'bath', dark: true, dawn: ['c6_dark', 'c6_truth'] },
  { ch: 6, title: '屋根を残すために', pay: 600000, payText: '12軒ぶんの会費をおさめる', night: ['c6_letter'] },
  { ch: 6, title: '残った2枚のガラス', goal: [days(3, '夜にそなえて、いつもどおり店を開ける')], night: ['c6_glass'], open: 'glass', dawn: ['c6_full'] },
  ...[['cafe', 'c6_f1'], ['bakery', 'c6_f2'], ['flower', 'c6_f3'], ['grill', 'c6_f4'], ['book', 'c6_f5']].map(([id, s], i) => ({
    ch: 6, title: `ひだまり市 ${i + 1}日目`, fair: id, goal: [{ shop: id, max: 1, label: `${kindOf(id)}に立つ`, unit: '日', n: (W) => (W.last === id && (W.phase === 'result' || W.phase === 'night') ? 1 : 0) }], night: i === 4 ? [s, 'fin_start'] : [s], finale: i === 4,
  })),
];
export const beatOf = (W) => BEATS[W.beat] || null;

// アルバムの題名
export function sceneTitle(id) {
  if (id === 'c1_open') return '日だまりの店';
  if (id === 'fin_end') return '明るいところで飲むもの';
  for (const b of BEATS) { if (b.night?.includes(id)) return b.title; if (b.dawn?.includes(id)) return `${b.title}・次の朝`; if (b.next?.includes(id)) return CHAPTERS[b.ch + 1].name; }
  return '';
}

// ---------- 通りの効果 ----------
const SEASON = { 1: '冬', 2: '春', 3: '春', 4: '夏', 5: '夏', 6: '冬', 7: '春' }; // 章の季節（花屋の特注で使える花が変わる）
export function perkOf(W) {
  const L = W.lv, b = beatOf(W);
  return { lv: L, day: W.day, flags: { ...W.flags }, prep: L >= 6 ? 60 : 30, flower: L >= 5, fast: L >= 7, refill: L >= 10, evening: L >= 11, price: L >= 12 ? 1.1 : 1, season: SEASON[W.ch] || '春', rush: b?.fair ? 1.5 : 1 };
}
// 店が開いた効果を、すぐ全部の店へ。朝の「育てる」で、その店のおかげで買える物が鍵のままにならないように
function spread(W) { for (const S of Object.values(W.shops)) if (S) S.perk = perkOf(W); }
export const isOpen = (W, id) => STREET.findIndex((x) => x.id === id) < W.lv;
export const canWork = (W, id) => { const f = beatOf(W)?.fair; return !!W.shops[id] && (!f || f === id); };

// ---------- はじまり・保存 ----------
export function newWorld() {
  const W = {
    v: 1, day: 1, ch: 1, beat: 0, lv: 1, coins: 0, phase: 'morning', cur: null, last: null,
    flags: {}, base: {}, shops: { cafe: null }, managed: {}, avg: {}, roof: ['cafe'],
    queue: ['ch:1', 'c1_open'], album: [], dawn: null, report: null, chat: null, chatSeen: [], cleared: false,
  };
  W.shops.cafe = Cafe.newState(perkOf(W));
  snap(W);
  return W;
}
function snap(W) { // 目標を数えはじめる所
  W.base = { day: W.day };
  for (const id of Object.keys(W.shops)) { const S = W.shops[id]; W.base[id] = { served: S.served, love: S.love || 0, by: { ...S.servedBy } }; }
}
// 保存が使えない場面（プライベートな枠の中など）では null。保存されないだけで遊べる
const storage = () => { try { return localStorage; } catch { return null; } };
export function load(store = storage()) {
  try { for (const k of OLD_KEYS) store.removeItem(k); } catch {}
  try {
    const W = JSON.parse(store.getItem(SAVE_KEY));
    if (!W || W.v !== 1 || !W.shops?.cafe) return null;
    for (const S of Object.values(W.shops)) if (S) Mem.fix(S, W.day); // fixState が mem を足す前に
    Cafe.fixState(W.shops.cafe);
    if (W.shops.grill) for (const k of Object.keys(DEFS.grill.menu)) for (const by of [W.shops.grill.servedBy, W.base.grill?.by]) if (by?.[k] && by['p:' + k] == null) by['p:' + k] = by[k]; // 料理ごとの人数を数える前のデータ。皿の数を引きつぐ
    for (const id of Object.keys(DEFS)) {
      const back = (W.shops[id] && DEFS[id].fix?.(W.shops[id])) || 0; // なくした設備のお金を返す
      if (back) { W.coins += back; if (W.cur) W.shops[W.cur].coins += back; }
    }
    if (W.phase === 'morning') spread(W); // 前の版で、朝に保存したデータ
    return W;
  } catch { return null; }
}
export const save = (W, store = storage()) => { try { store.setItem(SAVE_KEY, JSON.stringify(W)); } catch {} };
export const erase = (store = storage()) => { try { store.removeItem(SAVE_KEY); } catch {} };

// ---------- 目標 ----------
export function goalOf(W) {
  const b = beatOf(W);
  if (!b) return null;
  const parts = (b.goal || []).map((g) => { const n = Math.max(0, Math.min(g.max, g.n(W))); return { label: g.label, n, max: g.max, unit: g.unit, shop: g.shop, buy: g.buy, dish: g.dish, ok: n >= g.max }; });
  // いま働くとよい店: まだの目標の店
  const left = parts.find((p) => !p.ok && p.shop) || parts.find((p) => p.shop);
  return { ...b, parts, shop: b.fair || left?.shop || null, done: b.pay ? false : parts.every((p) => p.ok) };
}

// ---------- 店 ----------
export const shopApi = (id) => DEFS[id] || null;
const dayOf = (S) => (S.id === 'cafe' ? S.day : S.days);
export function startWork(W, id) {
  if (!canWork(W, id)) return false;
  const S = W.shops[id], perk = perkOf(W);
  S.coins = W.coins;
  if (id === 'cafe') Cafe.startDay(S, perk); else C.startDay(DEFS[id], S, perk);
  W.cur = W.last = id; W.phase = 'open';
  return true;
}
// 閉店: 任せた店の売上も入れて、1日のまとめを作る
export function endWork(W) {
  const S = W.shops[W.cur];
  W.coins = S.coins;
  const sales = S.dayStats.sales, a = W.avg[W.cur];
  W.avg[W.cur] = a ? a * 0.6 + sales * 0.4 : sales;
  const income = incomes(W, W.cur);
  for (const x of income) W.coins += x.yen;
  S.coins = W.coins;
  Mem.closed(S, dayOf(S));
  W.report = { shop: W.cur, day: dayOf(S), ...S.dayStats, best: S.best, income };
  W.phase = 'result';
  return W.report;
}
export const managedYen = (W, id) => Math.round((W.avg[id] || 0) * 0.25 * (perkOf(W).rush) / 100) * 100;
const incomes = (W, except) => Object.keys(W.managed).filter((id) => id !== except && W.shops[id]).map((id) => ({ id, yen: managedYen(W, id) }));

// 朝の通りで払う目標
export function payGoal(W) {
  const b = beatOf(W);
  if (!b?.pay || W.phase !== 'morning' || W.coins < b.pay) return false;
  W.coins -= b.pay;
  complete(W, b);
  spread(W);
  return true;
}
function openShop(W, id) {
  if (OWN.includes(id) && !W.shops[id]) W.shops[id] = C.newShop(DEFS[id], perkOf(W));
}
function complete(W, b) {
  W.queue.push(...(b.night || []));
  if (b.flag) W.flags[b.flag] = true;
  if (b.start) openShop(W, b.start);
  if (b.open) { openShop(W, b.open); W.lv = STREET.findIndex((x) => x.id === b.open) + 1; }
  if (b.manage) W.managed[b.manage] = true;
  const was = W.dawn, dawn = [...(was?.scenes || []), ...(b.dawn || [])]; // 払ったその日に次の目標もそろったら、両方を朝に
  if (b.next) { dawn.push('ch:' + (b.ch + 1), ...b.next); }
  // 屋根は次の朝に変わる（銭湯の朝だけは暗いまま。残りの2枚は、硝子店の朝にまとめて）
  const roof = b.open && !b.dark ? (b.open === 'glass' ? ['bath', 'glass'] : [b.open]) : [];
  W.dawn = { scenes: dawn, roof: [...(was?.roof || []), ...roof], flag: b.nextFlag || null, ch: b.next ? b.ch + 1 : null, fall: !!b.fall, finale: !!b.finale, keep: !!b.pay };
  W.beat++;
  snap(W);
  if (b.pay || b.fair) W.base.day = W.day; // 払ったその日も1日目に数える
}
// 閉店のまとめを閉じる: 目標がそろっていれば、夜の場面へ
export function toNight(W) {
  if (W.phase !== 'result') return;
  W.phase = 'night';
  const g = goalOf(W);
  if (g?.done) { complete(W, beatOf(W)); W.base.day = W.day + 1; }
}
export function sceneDone(W) { // 流れ終わった場面を外す（アルバムにのこす）
  const id = W.queue.shift();
  if (id && !W.album.includes(id)) W.album.push(id);
  if (!W.queue.length && W.phase === 'ending') { W.phase = 'credits'; }
}
// 夜が明ける
export function toMorning(W) {
  const d = W.dawn; W.dawn = null;
  W.cur = null; W.report = null;
  if (d?.finale) { W.phase = 'finale'; return; }
  W.day++; W.phase = 'morning';
  if (d) {
    W.roof.push(...d.roof.filter((x) => !W.roof.includes(x)));
    if (d.flag) W.flags[d.flag] = true;
    if (d.ch) W.ch = d.ch;
    W.queue.push(...d.scenes);
    if (d.fall) { // 店長のいない1日。みんなが店を回してくれた
      W.rest = Object.keys(W.shops).map((id) => ({ id, yen: Math.round((W.avg[id] || 0) * 0.6 / 100) * 100 }));
      for (const x of W.rest) W.coins += x.yen;
      W.day++;
    }
    if (!d.keep) W.base.day = W.day;
  }
  spread(W);
  pickChat(W);
}
// 払ってその場で開いた店の屋根も、次の朝に（払った日の夜に toMorning で反映される）
export function finaleDone(W) { W.queue.push('fin_end'); W.phase = 'ending'; }
export function endingDone(W) { W.cleared = true; W.ch = 7; W.day++; W.phase = 'morning'; spread(W); pickChat(W); }

// 朝のひとこと話
function pickChat(W) {
  const ok = CHATS.map((c, i) => [c, i]).filter(([c, i]) => c[0] <= Math.min(6, W.ch) && c[1] <= W.lv && !W.chatSeen.includes(i));
  if (!ok.length) { if (W.cleared) W.chatSeen = []; W.chat = null; return; }
  const top = Math.max(...ok.map(([c]) => c[0])), now = ok.filter(([c]) => c[0] === top);
  W.chat = now[Math.floor(Math.random() * now.length)][1];
}
export const chatOf = (W) => (W.chat == null ? null : { who: CHATS[W.chat][2], lines: CHATS[W.chat].slice(3) });
export function chatDone(W) { if (W.chat != null) W.chatSeen.push(W.chat); W.chat = null; }

// 店を育てる画面は、カフェと新しい店で同じように使う
export const grow = (id) => (id === 'cafe'
  ? { list: Cafe.shopPreview, buy: (S, x, e) => Cafe.buy(S, x, e), level: Cafe.storeLevel, total: Cafe.SHOP.filter((x) => !x.max).length, name: Cafe.itemName }
  : { list: (S) => C.shopPreview(DEFS[id], S), buy: (S, x, e) => C.buy(DEFS[id], S, x, e), level: (S) => C.level(DEFS[id], S), total: C.total(DEFS[id]), name: C.itemName });

// ---------- 画面用 ----------
// 上の帯に出す、いまの目標（まだの部品を1つ）
export function goalLine(W, id, S) {
  const g = goalOf(W);
  if (!g) return null;
  if (g.pay) return { text: g.payText, coins: (id ? S.coins : W.coins), price: g.pay };
  const p = g.parts.find((x) => !x.ok && x.shop === id) || g.parts.find((x) => !x.ok);
  if (!p) return { text: '目標達成！ 閉店まで営業しよう', done: true };
  if (p.buy) { const it = grow(p.shop).list(W.shops[p.shop]).find((x) => x.id === p.buy); return { text: p.label, coins: S ? S.coins : W.coins, price: it?.price || 0, buy: true }; }
  return { text: p.shop === id ? p.label.replace(kindOf(id) + 'で', '').replace(/^、/, '') : p.label, n: p.n, max: p.max, unit: p.unit };
}
// 場面の背景: どの店の前か、時間帯、脚立
const FOCUS = (() => {
  const m = { c1_open: 'cafe', c4_fall: 'cafe', c4_rest: 'cafe', c3_kaicho: 'flower', c3_watch: 'cafe', c3_plan: 'flower', c5_sun: 'book', c5_sota: 'book', c6_truth: 'glass', c6_letter: 'glass', c6_glass: 'bath', c6_full: null, fin_start: 'cafe', fin_end: 'cafe', c6_start: 'cafe', c5_summer: 'cafe', c4_rain: 'milk', c3_pot: 'flower', c2_koharu: 'cafe' };
  for (const b of BEATS) for (const s of [...(b.night || []), ...(b.dawn || [])]) if (!(s in m)) m[s] = b.open || b.start || b.fair || b.goal?.[0]?.shop || 'cafe';
  return m;
})();
export const focusOf = (id) => (id in FOCUS ? FOCUS[id] : 'cafe');
export const ladderIn = (id) => ['c3_watch', 'c6_truth', 'c6_glass'].includes(id);
export const todOf = (place, dflt = 'day') => (/夜明け前|夜|閉店|会長の家/.test(place) ? 'night' : /夕/.test(place) ? 'eve' : /朝|昼|午後|店長のいない/.test(place) ? 'day' : dflt);
export const isRain = (W) => W.ch === 4 && !W.managed.grill;
export const isFest = (W) => !!beatOf(W)?.fair || W.phase === 'finale' || W.phase === 'ending' || W.phase === 'credits' || W.cleared;
