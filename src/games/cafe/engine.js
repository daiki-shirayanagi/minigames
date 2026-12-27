// ひだまりカフェ: ゲームの中身（DOM なしの純粋なロジック）
// 道具を「ドラッグして決まった場所へ運ぶ」操作: drop(S, 運ぶ物, 置き場所)
// 持ったまま続ける操作: pour(S, dt)（ケトルをドリッパーの上で傾ける）/ pourCup(S, dt, i)（サーバーを受け渡し台のカップの上で傾ける）
// S はセーブできる素のオブジェクト。画面（Cafe.svelte）は S を $state にして表示するだけ。tools/cafe-bot.mjs から node でも動く。
import { makeLook, seeded } from './people.js';
import * as Mem from './memory.js';

// ---------- メニュー ----------
export const MENU = {
  hot: { name: 'ホットコーヒー', price: 400 },
  iced: { name: 'アイスコーヒー', price: 450 },
  latte: { name: 'カプチーノ', price: 520 },
  ilatte: { name: 'アイスラテ', price: 560 },
  cake: { name: 'ケーキ', price: 480 },
  shot: { name: 'エスプレッソ', price: 380 },
  mocha: { name: 'カフェモカ', price: 620 },
  imocha: { name: 'アイスモカ', price: 660 },
  toast: { name: 'バタートースト', price: 420 },
  sand: { name: 'サンドイッチ', price: 640 },
};
export const ITEM_NAME = {
  ...Object.fromEntries(Object.entries(MENU).map(([k, v]) => [k, v.name])),
  shot: 'エスプレッソ', shotIce: '氷とエスプレッソのグラス', milkIce: '氷とミルクのグラス', chocoIce: '氷とチョコのグラス', shotChocoIce: '氷とチョコとエスプレッソのグラス', milkChocoIce: '氷とチョコと泡ミルクのグラス', shotChoco: 'チョコ入りエスプレッソ', cupChoco: 'チョコを入れたカップ', mochaBase: 'チョコとエスプレッソのカップ', capBase: 'エスプレッソを入れたカップ', cup: '空のカップ', glass: '空のグラス', glassIce: '氷入りのグラス', breadP: 'パンのお皿',
};
const NEXT_OF = { breadP: ['sand'], shot: ['ilatte', 'imocha'], capBase: ['latte'], milkIce: ['ilatte', 'imocha'], shotChoco: ['imocha'], cupChoco: ['mocha'], mochaBase: ['mocha'], cup: ['hot', 'latte', 'mocha'], glass: ['iced', 'ilatte', 'imocha'], glassIce: ['iced', 'ilatte', 'imocha'] };
// 氷のグラスに入っている物（f: 泡ミルク, s: エスプレッソ, c: チョコ）。
// アイスラテ: 氷 → 泡ミルク → エスプレッソ / アイスモカ: 氷 → 泡ミルク → チョコ入りエスプレッソ（この順番だけ）
const ICE = { glassIce: '', milkIce: 'f', ilatte: 'fs', imocha: 'cfs' };
// サーバーのコーヒーはいつも熱い。カップに注ぐとホット、氷を入れたグラスに注ぐとアイスコーヒー
const POURED = { cup: 'hot', glassIce: 'iced' };
const VESSELS = new Set(['cup', 'glass', 'glassIce']); // 受け渡し台の、まだ中身のない器
const FINISHED = new Set(Object.keys(MENU));

// ---------- 時間などの数字 ----------
export const T = {
  grind: 2.5, doseCap: 1, doseCapAuto: 2,
  cupPour: 1.6, // サーバーからカップへ注ぐ秒数（溜まっていくのが見える長さ）
  kettleHeat: 4, kettleUse: 55, // 1回のドリップで使うお湯（満タン100）
  pourRate: 0.55, bloomAt: 0.22, bloom: 3, drip: 3, dripYield: 2,
  machine: 8, // 1杯分ではなく、サーバーの大きさ（2杯 / 4杯）だけできる
  esp: 3.5, steam: 3.5,
  oven: 10, ovenYield: 4, caseCap: 8,
  toast: 5, toastN: [1, 2, 4], toastCap: [4, 4, 8], basket: 6, delivery: 9, // トースター / となりの店から届くパンと野菜（9秒に1つずつ）
  hall: 1.6, dripStaff: 1,
  day: 300, // 8:00〜20:00 を何秒で回すか
  // できあがった物をおいしく出せる秒数（受け渡し台に置いてから）。過ぎても消えないが、もう出せない
  fresh: { hot: 45, iced: 35, latte: 45, ilatte: 35, mocha: 45, imocha: 35, cake: 90, toast: 60, sand: 120, shot: 40, shotIce: 40, milkIce: 40, shotChocoIce: 40, milkChocoIce: 40, shotChoco: 40, mochaBase: 40, capBase: 40 },
  server: 120, // サーバーのコーヒーがおいしい秒数（淹れてから）
  hallFly: 0.9, hallGap: 0.35, // ホール係: 1つ運ぶのにかかる秒数 / 次を出すまでの間
  foam: 40, // 泡ミルクがおいしい秒数（オートスチーマーがあれば落ちない）
};
const OPEN_MIN = 8 * 60, CLOSE_MIN = 20 * 60, LAST_ORDER = 19 * 60 + 30;

// ---------- お店を育てる ----------
export const SHOP = [
  { id: 'iced', icon: '🧊', cat: 'メニュー', name: 'アイスコーヒー', cost: 1000, after: [], need: (S) => S.served >= 3, needText: 'お客さんに3杯出したら',
    desc: '氷を入れたグラスに、熱いコーヒーを注ぐ',
    how: ['グラスを受け渡し台へ置いて、氷をグラスへドラッグ', 'サーバーのコーヒーを氷のグラスに注ぐとアイスコーヒー', 'カップに注げばいつものホット'] },
  { id: 'tray2', icon: '🍽️', cat: '道具', name: '受け渡し台を広げる', cost: 4000, after: [],
    desc: 'カップを5つまで置ける' },
  { id: 'grinder', icon: '⚙️', cat: '自動化', name: '電動グラインダー', cost: 6000, after: [],
    desc: '豆を入れなくても、粉を2杯分ずっと用意しておく' },
  { id: 'espresso', icon: '☕', cat: 'メニュー', name: 'エスプレッソマシン', cost: 9000, after: [], need: (S) => S.perk.lv >= 2, needText: '牛乳店が開いたら',
    desc: 'カップ → エスプレッソ → 泡ミルク でカプチーノ',
    how: ['粉とカップをマシンへドラッグすると抽出', '空のカップを台に置いて、できたエスプレッソを入れる', 'ミルクをスチームで泡ミルクにして、そのカップへ'] },
  { id: 'seat3', icon: '🪑', cat: 'お店', name: 'カウンター席', cost: 8000, after: [],
    desc: '3人まで並べる。お客さんが増える' },
  { id: 'machine', icon: '🤖', cat: '自動化', name: 'コーヒーマシン', cost: 14000, after: [],
    desc: '粉を入れるだけで2杯。サーバー2つを入れかえて、続けて淹れられる',
    how: ['サーバーをマシンにセットして、粉をマシンへドラッグ', 'できたら置き場の空のサーバーと入れかえて、次を淹れよう', 'サーバーをマシンへドラッグすると入れかわる'] },
  { id: 'srvBig', icon: '🫖', cat: '道具', name: '大きなサーバー', cost: 9000, after: ['machine'],
    desc: 'サーバーが2杯→4杯に。マシン1回で4杯できる' },
  { id: 'srvAdd', icon: '🫙', cat: '道具', name: 'サーバーを増やす', cost: 6000, after: ['machine'], max: 2, grow: 1.6,
    desc: 'サーバーを1つ増やす。コーヒーをたくさん作りためておける' },
  { id: 'ilatte', icon: '🥛', cat: 'メニュー', name: 'アイスラテ', cost: 12000, after: ['espresso', 'iced'],
    desc: '氷のグラス＋ミルク＋エスプレッソ（この順番）',
    how: ['グラスを台に置いて氷を入れる', 'ミルク、エスプレッソの順に入れるとアイスラテ'] },
  { id: 'steamer', icon: '♨️', cat: '自動化', name: 'オートスチーマー', cost: 15000, after: ['espresso'],
    desc: 'ミルクの泡をいつも用意しておく。泡ミルクが冷めなくなる' },
  { id: 'hall', icon: '', cat: 'スタッフ', name: 'ソウタ（ホール係）', cost: 9000, after: [], need: (S) => S.perk.flags.sota, needText: 'だれか、手伝ってくれる人がいれば',
    desc: '受け渡し台にできた物を、お客さんへ運ぶ',
    how: ['受け渡し台で注文の品ができあがると、お客さんへ運んでくれる', 'コーヒーを注いだり、ケーキを台に出すのは自分で'] },
  { id: 'cake', icon: '🍰', cat: 'メニュー', name: 'ケーキ', cost: 16000, after: [], need: (S) => S.perk.flags.koharu, needText: 'ケーキを焼ける人がいれば',
    desc: 'オーブンで焼いてショーケースに並べる',
    how: ['生地をオーブンへドラッグすると4つ焼ける', 'ショーケースからお客さんへドラッグ'] },
  { id: 'tray3', icon: '🍽️', cat: '道具', name: '大きな受け渡し台', cost: 15000, after: ['tray2'],
    desc: 'カップを6つまで置ける' },
  { id: 'autoEsp', icon: '⚡', cat: '自動化', name: '全自動エスプレッソ', cost: 24000, after: ['espresso'],
    desc: '粉とカップを自分でセットして抽出しておく。マシンの上のエスプレッソが冷めなくなる' },
  { id: 'seat4', icon: '🪑', cat: 'お店', name: 'テーブル席', cost: 22000, after: ['seat3'],
    desc: '4人まで並べる。お客さんがもっと増える' },
  { id: 'dripStaff', icon: '', cat: 'スタッフ', name: 'ナギ（ドリップ係）', cost: 20000, after: ['machine'], need: (S) => S.perk.flags.nagi, needText: 'コーヒーを任せられる人がいれば',
    desc: 'コーヒーマシンを回して、サーバーをいつも満杯にしておく。サーバーのコーヒーが冷めなくなる' },
  { id: 'mocha', icon: '🍫', cat: 'メニュー', name: 'カフェモカ', cost: 26000, after: ['espresso'],
    desc: 'カップ → チョコ → エスプレッソ → 泡ミルク',
    how: ['空のカップを台に置いて、チョコを入れる', 'そこへエスプレッソを入れる', '泡ミルクを入れるとカフェモカ'] },
  { id: 'imocha', icon: '🧋', cat: 'メニュー', name: 'アイスモカ', cost: 28000, after: ['espresso', 'iced'],
    desc: '氷のグラス＋ミルク＋チョコ入りエスプレッソ（この順番）',
    how: ['エスプレッソにチョコを入れておく', 'グラスに氷 → ミルクの順に入れる', 'そこへチョコ入りエスプレッソを入れるとアイスモカ'] },
  { id: 'patissier', icon: '', cat: 'スタッフ', name: 'コハル（パティシエ）', cost: 28000, after: ['cake'],
    desc: 'ケーキが減ったら焼いておく' },
  { id: 'toast', icon: '🍞', cat: 'メニュー', name: 'バタートースト', cost: 12000, after: [], need: (S) => S.perk.lv >= 3, needText: 'パン屋が開いたら',
    desc: 'パン屋から届くパンを、トースターで焼く',
    how: ['パンをトースターへドラッグすると焼ける', '焼けたトーストを、お客さんへドラッグ', 'パンは、となりのパン屋から少しずつ届く'] },
  { id: 'sand', icon: '🥪', cat: 'メニュー', name: 'サンドイッチ', cost: 18000, after: ['toast'], need: (S) => S.perk.lv >= 4, needText: '八百屋が開いたら',
    desc: 'パンに、八百屋の野菜をはさむ',
    how: ['パンを受け渡し台へ置く', '野菜をのせるとサンドイッチ'] },
  { id: 'toast2', icon: '🍞', cat: '道具', name: '2枚焼きトースター', names: ['2枚焼きトースター', '4枚焼きトースター'], cost: 14000, after: ['toast'], max: 2, grow: 1.7,
    desc: 'パンを1回入れるだけで、まとめて焼ける（2枚 → 4枚）。焼く時間は同じ' },
  { id: 'esp2', icon: '☕', cat: '自動化', name: '2連エスプレッソマシン', names: ['2連エスプレッソマシン', '3連エスプレッソマシン', '4連エスプレッソマシン'], cost: 24000, after: ['espresso'], max: 3, grow: 1.5,
    desc: '一度に抽出できるエスプレッソを1杯増やす（2連 → 3連 → 4連）' },
  { id: 'wand2', icon: '♨️', cat: '道具', name: '2台目のスチーム', cost: 14000, after: ['espresso'],
    desc: '泡ミルクを2つ同時に用意できる' },
  { id: 'deco', icon: '🪴', cat: 'お店', name: '内装', cost: 10000, after: [], max: 10, grow: 1.55,
    desc: '値段が少し上がり、お客さんが増える' },
];
const SHOP_BY = Object.fromEntries(SHOP.map((x) => [x.id, x]));
export const lv = (S, id) => S.own[id] || 0;
// 設備の n 段目の名前（段ごとの名前があればそれ、なければ Lv を付ける）
export const itemName = (it, n) => (it.names ? it.names[n - 1] : it.name + (it.max ? ` Lv${n}` : ''));
export const has = (S, id) => lv(S, id) > 0;
export const priceOf = (S, it) => (it.max ? Math.round(it.cost * it.grow ** lv(S, it.id) / 100) * 100 : it.cost);
export function shopList(S) {
  return SHOP.filter((it) => (it.max ? lv(S, it.id) < it.max : !has(S, it.id)) &&
    it.after.every((a) => has(S, a)) && (!it.need || it.need(S)))
    .map((it) => ({ ...it, price: priceOf(S, it), lv: lv(S, it.id) }));
}
// お店を育てる画面に並べる全部（まだ買えない物も、何のあとで買えるかを付けて見せる）
export function shopPreview(S) {
  const open = shopList(S), ids = new Set(open.map((x) => x.id));
  const locked = SHOP.filter((it) => !ids.has(it.id) && (it.max ? lv(S, it.id) < it.max : !has(S, it.id)))
    .map((it) => {
      const miss = it.after.filter((a) => !has(S, a)).map((a) => SHOP_BY[a].name);
      const why = miss.length ? `${miss.join('・')}のあとで` : it.needText || '';
      return { ...it, price: priceOf(S, it), lv: lv(S, it.id), locked: true, why };
    });
  return [...open, ...locked];
}
export function menuOf(S) {
  const m = ['hot'];
  if (has(S, 'iced')) m.push('iced');
  if (has(S, 'espresso')) m.push('shot', 'latte');
  if (has(S, 'ilatte')) m.push('ilatte');
  if (has(S, 'cake')) m.push('cake');
  if (has(S, 'toast')) m.push('toast');
  if (has(S, 'sand')) m.push('sand');
  if (has(S, 'mocha')) m.push('mocha');
  if (has(S, 'imocha')) m.push('imocha');
  return m;
}
export const slotCap = (S) => (has(S, 'tray3') ? 6 : has(S, 'tray2') ? 5 : 4);
// 作業台（slots の WO 番から）はなくなった。前の版のセーブにある物は fixState で受け渡し台へ移す
export const WO = 8;
export const hasWork = () => false;
export const isWorkI = (i) => i >= WO;
// 使える場所の番号（受け渡し台 → 作業台）
export const slotIdxs = (S) => { const n = slotCap(S), a = []; for (let i = 0; i < n; i++) a.push(i); if (hasWork(S)) for (let i = 0; i < n; i++) a.push(WO + i); return a; };
const okIdx = (S, i) => i >= 0 && (i < slotCap(S) || (hasWork(S) && i >= WO && i < WO + slotCap(S)));
// 器を置く場所の、いちばん左の空き（なければ -1）。ホール係がいれば作業台、counter なら受け渡し台
export function freeSpot(S, counter = !hasWork(S)) {
  const o = counter ? 0 : WO;
  for (let i = 0; i < slotCap(S); i++) if (!S.slots[o + i]) return o + i;
  return -1;
}
// 置きたい場所 ti が空いていればそこへ、だめなら左から空いている所へ（ケーキはそのまま受け渡し台へ）
function place(S, k, ti = -1, r = 1) {
  const i = okIdx(S, ti) && !S.slots[ti] ? ti : freeSpot(S, !hasWork(S) || k === 'cake');
  setSlot(S, i, k, r);
}
const OLD_SHOT = '時間がたったエスプレッソ。ゴミ箱へ';
const ON_MACH = 'エスプレッソを台に出してから入れよう';
// 氷のグラス k に x を足すと何になるか（足せなければ null）
// x: 'f'（泡ミルク）/ 's'（エスプレッソ）/ 'sc'（チョコ入りエスプレッソ）
function iceAdd(S, k, x) {
  if (k === 'glassIce' && x === 'f' && (has(S, 'ilatte') || has(S, 'imocha'))) return 'milkIce';
  if (k === 'milkIce' && x === 's' && has(S, 'ilatte')) return 'ilatte';
  if (k === 'milkIce' && x === 'sc' && has(S, 'imocha')) return 'imocha';
  return null;
}
const ICE_ORDER = '氷 → ミルク → エスプレッソ の順番で';
const OLD_GLASS = '時間がたったグラス。ゴミ箱へ';
const OLD_SRV = 'サーバーのコーヒーが冷めちゃった。ゴミ箱へ';
// 受け渡し台の i 番に k を置く（できあがった物なら、おいしく出せる時間を付ける）
// r: 鮮度の割合（0〜1）。省略すると出来たて
function setSlot(S, i, k, r = 1) {
  while (S.slots.length < i) S.slots.push(null);
  while (S.fresh.length < i) S.fresh.push(null);
  S.slots[i] = k;
  S.fresh[i] = k && T.fresh[k] ? T.fresh[k] * r : null;
}
export const isStale = (S, i) => !!T.fresh[S.slots[i]] && S.fresh[i] != null && S.fresh[i] <= 0;
// 受け渡し台の i 番の鮮度の割合
const freshR = (S, i) => (T.fresh[S.slots[i]] && S.fresh[i] != null ? Math.max(0, S.fresh[i] / T.fresh[S.slots[i]]) : 1);
// マシンに出ているエスプレッソ（いちばん古い1つ）と、泡ミルクの鮮度の割合
// マシンの i 番目のカップの鮮度の割合 / いちばん古いエスプレッソ（ラテにしていない物）の番号と鮮度
export const outR = (S, i) => Math.max(0, (S.st.espresso.fr[i] ?? T.fresh.shot) / T.fresh.shot);
export const shotIdx = (S) => S.st.espresso.kinds.indexOf('shot');
export const shotR = (S) => (shotIdx(S) >= 0 ? outR(S, shotIdx(S)) : 1);
// 一度に抽出できる数（連数アップで 2〜4）
export const espN = (S) => 1 + lv(S, 'esp2');
// トースターで一度に焼ける枚数と、焼けたトーストを置いておける枚数（2枚焼き → 4枚焼き）
export const toastN = (S) => T.toastN[lv(S, 'toast2')];
const toastCap = (S) => T.toastCap[lv(S, 'toast2')];
// マシンのカップを掴む名前（左から shotOut, shotOut2, shotOut3, shotOut4）と、その番号（違えば -1）
export const outSrc = (i) => (i ? 'shotOut' + (i + 1) : 'shotOut');
export const outIdx = (id) => (id === 'shotOut' ? 0 : /^shotOut[2-4]$/.test(id || '') ? +id[7] - 1 : -1);
// スチーム（wand, wand2）と、その泡ミルク（pitcher, pitcher2）
export const pitIds = (S) => (has(S, 'wand2') ? ['pitcher', 'pitcher2'] : ['pitcher']);
export const isPit = (id) => id === 'pitcher' || id === 'pitcher2';
const pitOfWand = (w) => (w === 'wand2' ? 'pitcher2' : w === 'wand' ? 'pitcher' : null);
const wandOf = (p) => (p === 'pitcher2' ? 'wand2' : 'wand');
// マシンから i 番目のカップを取る
function takeOut(S, i) { const e = S.st.espresso; e.out--; e.fr.splice(i, 1); e.kinds.splice(i, 1); }
export const srvR = (sv) => (sv.n > 0 ? Math.max(0, (sv.fr ?? T.server) / T.server) : 1);
export const foamR = (S, id = 'pitcher') => (has(S, 'steamer') ? 1 : Math.max(0, (S.st[id].fr ?? T.foam) / T.foam));
// 混ぜたら鮮度は平均
const avgR = (...rs) => rs.reduce((a, b) => a + b, 0) / rs.length;
// 出せる物（期限切れは除く）の台の番号を、鮮度の低い順に
const serveOrder = (S) => S.slots.map((k, i) => i).filter((i) => S.slots[i] && FINISHED.has(S.slots[i]) && !isStale(S, i)).sort((a, b) => freshR(S, a) - freshR(S, b));
// k を頼んでいてまだ届いていないお客さんのうち、残りの待ち時間がいちばん短い人
const custFor = (S, k) => activeCust(S).filter((c) => remaining(c).includes(k)).sort((a, b) => a.pat - b.pat)[0];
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
export const machIds = (S) => (has(S, 'machine') ? ['machine'] : []); // コーヒーマシンは1台（2台目はなくなった）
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
const pourable = (S, id, k) => { const s = srvOf(S, id); return s.n > 0 && srvR(s) > 0 && (!k || s.kind === k) && srvFree(S, id); };
// サーバーの数をそろえ、マシンが空ならサーバーをセットしておく（買ったとき・新しい日）
function setupServers(S) {
  const st = S.st;
  while (st.xsv.length < srvCount(S) - 1) st.xsv.push({ n: 0, kind: null, ice: false, cupT: 0, fr: 0 });
  const ids = srvIds(S);
  for (const m of machIds(S)) {
    if (st[m].on >= 0) continue;
    const i = ids.findIndex((id) => !srvAt(S, id) && srvOf(S, id).n === 0);
    if (i >= 0) st[m].on = i;
  }
}

// ---------- 新しいゲーム ----------
export function newState(perk = { lv: 1, flags: {} }) {
  return {
    id: 'cafe', perk, // perk: 通りのほかの店からもらう効果（story.js の perkOf）
    v: 3, t: 0, day: 1, clock: OPEN_MIN, phase: 'open',
    coins: 0, rep: 0, served: 0, lost: 0, best: 0,
    seen: [], // 作り方を見たメニュー（まだのメニューは、営業の前に作り方を開く）
    servedBy: {}, own: {},
    slots: [], // 受け渡し台に置いたカップ。添字が台の場所で、空いた所は null（取っても他のカップは動かない）
    fresh: [], // できあがった物の残り秒数（slots と同じ添字）。0 になったら出せない
    st: {
      grinder: { dose: 0, busy: 0 },
      kettle: { w: 100, heat: 0 },
      // ドリッパー: at = 'stand'（置き台）/ 'server'（サーバーの上）
      // step: '' → 'ready'（粉まで入った）→ 'bloom'（蒸らし）→ 'pour'（本注ぎ）→ 'drip'（落ちている）→ 'used'
      dripper: { at: 'stand', paper: false, grounds: false, water: 0, step: '', t: 0 },
      server: { n: 0, kind: null, ice: false, cupT: 0, fr: 0 }, // fr: コーヒーがおいしい残り秒数
      xsv: [], // 2つ目からのサーバー（コーヒーマシンを買うと増える）
      machine: { busy: 0, on: -1 },
      machine2: { busy: 0, on: -1 },
      espresso: { dose: false, cup: false, busy: 0, out: 0, fr: [], kinds: [] }, // マシンに出ているカップ: fr 残り秒数 / kinds 'shot' / 'latte'（ミルク）/ 'shotChoco' / 'mocha'
      pitcher: { foam: false, busy: 0, fr: 0 }, // fr: 泡ミルクの残り秒数
      pitcher2: { foam: false, busy: 0, fr: 0 }, // 2台目のスチーム
      oven: { busy: 0 },
      case: { n: 0 },
      toaster: { busy: 0, k: 0, n: 0 }, // k: いま焼いている枚数
      basket: { bread: T.basket, veg: T.basket, t: 0 }, // パン屋と八百屋から届いた物
    },
    staff: { hall: null, drip: null },
    cust: [], nextIn: 2, cid: 1,
    peak: null, // いまのピークと、よく出るメニュー { day, name, k }
    fly: [], // ホール係が運んでいる途中の物 { id, cid, k, i（台の場所）, t（経過秒） }
    fid: 1,
    dayStats: { sales: 0, tips: 0, served: 0, lost: 0 },
    mem: [], // 思い出（memory.js）
  };
}
// 抜けている所を補う（作り方の画面で使う、とちゅうの状態にも）
export function fixState(s) {
  const base = newState(s.perk);
  for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
  for (const k of Object.keys(base.st)) if (k !== 'xsv') s.st[k] = { ...base.st[k], ...(s.st[k] || {}) };
  s.dragKettle = false; // ケトルを持ったまま閉じた保存でも、お湯がまた沸くように
  setupServers(s);
  return s;
}

// ---------- お客さん ----------
const hourOf = (S) => Math.floor(S.clock / 60);
function rushFactor(S) {
  const h = hourOf(S);
  return hourRush(h) * (h >= 17 && S.perk.evening ? 1.45 : 1) * (S.perk.rush || 1); // 銭湯が開くと夕方がにぎわう / お祭りの日
}
function hourRush(h) {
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
  // 店が育つほど混む。後半（レベル8より上）はさらに混み、評判（出した数）が広まるほどお客さんが増える
  const L = storeLevel(S), fame = Math.min(2, S.served / 700);
  const base = 24 / (1 + 0.15 * L + 0.07 * lv(S, 'deco') + 0.3 * Math.max(0, L - 8) + fame);
  return base / rushFactor(S) * (0.7 + Math.random() * 0.6);
}
// 混む時間帯（ピーク）。ピークごとに「よく出るメニュー」をランダムに1つ決める
const PEAKS = [['朝', 8 * 60, 10 * 60], ['ランチ', 12 * 60, 14 * 60], ['夕方', 17 * 60, 19 * 60]];
function updatePeak(S, emit) {
  const p = PEAKS.find(([, a, b]) => S.clock >= a && S.clock < b), m = menuOf(S);
  if (!p || m.length < 2) { S.peak = null; return; }
  if (S.peak?.day === S.day && S.peak.name === p[0] && m.includes(S.peak.k)) return;
  const was = S.peak?.day === S.day && S.peak.name === p[0];
  S.peak = { day: S.day, name: p[0], k: m[Math.floor(Math.random() * m.length)] };
  if (!was) emit('peak', S.peak);
}
// いまのピーク（{ name, k }）/ null
export const peakOf = (S) => S.peak || null;
// 後半のにぎわい: 店が育つほど、団体のお客さん・たくさん注文するお客さんが出やすい
export const groupChance = (S) => (S.served < 8 ? 0 : Math.min(0.35, Math.max(0, 0.03 * (storeLevel(S) - 6))));
export const bigChance = (S) => (S.served < 8 || slotCap(S) < 4 || menuOf(S).length < 4 ? 0 : Math.min(0.15, Math.max(0, 0.02 * (storeLevel(S) - 9))));
function pickOrder(S, big = false) {
  const m = menuOf(S), pk = S.peak?.k;
  // コーヒー系とエスプレッソ系は 1:1（ケーキは別に 15%）。同じ系の中はどれも同じくらい
  const grp = (k) => (['cake', 'toast', 'sand'].includes(k) ? 'cake' : k === 'hot' || k === 'iced' ? 'coffee' : 'esp');
  const n = {}; for (const k of m) n[grp(k)] = (n[grp(k)] || 0) + 1;
  const share = { cake: n.cake > 1 ? 0.34 : n.cake ? 0.15 : 0 }; const rest = 1 - share.cake;
  share.coffee = n.esp ? rest / 2 : rest; share.esp = n.esp ? rest / 2 : 0;
  // ピーク中は、その時のメニューが3倍出やすい
  const w = m.map((k) => share[grp(k)] / n[grp(k)] * (k === pk ? 3 : 1));
  const one = () => { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < m.length; i++) { r -= w[i]; if (r <= 0) return m[i]; } return m[0]; };
  if (big) return Array.from({ length: 4 + Math.floor(Math.random() * 3) }, one).sort((a, b) => m.indexOf(a) - m.indexOf(b)); // 4〜6個
  let cnt = 1;
  if (S.served >= 8 && Math.random() < 0.1 + 0.05 * (seats(S) - 2)) cnt = 2;
  if (slotCap(S) >= 4 && cnt === 2 && Math.random() < 0.2) cnt = 3;
  return Array.from({ length: cnt }, one).sort((a, b) => m.indexOf(a) - m.indexOf(b));
}
function addCustomer(S, big = false) {
  const order = pickOrder(S, big);
  const pat = (S.served < 3 ? 300 : big ? 90 + 28 * order.length : 75 + 30 * (order.length - 1)) * (S.perk.flower ? 1.25 : 1); // 花を飾ると、長く待ってくれる
  let slot = 0;
  while (S.cust.some((c) => c.slot === slot)) slot++;
  const c = { id: S.cid++, slot, look: makeLook(), order, got: [], coming: [], pat, patMax: pat, leave: 0, mood: '' };
  if (big) c.big = true;
  S.cust.push(c);
}
// お客さんが来る（ひとり / 団体 / たくさん注文する人）
function arrive(S, emit) {
  const free = seats(S) - S.cust.length;
  if (free >= 2 && Math.random() < groupChance(S)) {
    const n = Math.min(free, Math.random() < 0.35 ? 3 : 2);
    for (let i = 0; i < n; i++) addCustomer(S);
    emit('arrive'); emit('group', n);
    return;
  }
  const big = Math.random() < bigChance(S);
  addCustomer(S, big);
  emit('arrive'); if (big) emit('big');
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
  const prep = S.clock < OPEN_MIN;
  if (!S.finale && !S.practice && (S.served >= 3 || S.day > 1)) S.clock = Math.min(CLOSE_MIN, S.clock + dt * (CLOSE_MIN - OPEN_MIN) / T.day);
  if (prep && S.clock >= OPEN_MIN) emit('open');
  if (!S.practice) updatePeak(S, emit);
  const st = S.st;
  const run = (o, k, done) => { if (o[k] > 0) { o[k] -= dt; if (o[k] <= 0) { o[k] = 0; done(); } } };
  S.slots.forEach((k, i) => { if (T.fresh[k] && S.fresh[i] > 0) { S.fresh[i] = Math.max(0, S.fresh[i] - dt); if (!S.fresh[i]) emit('stale', i); } });
  // 自動化したところは鮮度を気にしなくてよい: 自動エスプレッソならマシンの上では冷めない、ドリップ係がいればサーバーは冷めない
  if (has(S, 'autoEsp')) st.espresso.fr = st.espresso.fr.map(() => T.fresh.shot);
  else st.espresso.fr = st.espresso.fr.map((f) => Math.max(0, f - dt));
  for (const id of srvIds(S)) { const sv = srvOf(S, id); if (sv.n > 0) sv.fr = has(S, 'dripStaff') ? T.server : Math.max(0, sv.fr - dt); }
  for (const id of pitIds(S)) if (st[id].foam && !has(S, 'steamer')) st[id].fr = Math.max(0, st[id].fr - dt);
  run(st.grinder, 'busy', () => { st.grinder.dose++; emit('done', 'grinder'); });
  run(st.kettle, 'heat', () => { st.kettle.w = 100; emit('done', 'kettle'); });
  const d = st.dripper;
  run(d, 't', () => {
    if (d.step === 'bloom') { d.step = 'pour'; emit('done', 'dripper'); }
    else if (d.step === 'drip') { d.step = 'used'; brewInto(st.server, T.dripYield); emit('brew', 'server'); }
  });
  for (const m of machIds(S)) run(st[m], 'busy', () => { const id = onMach(S, m); if (id) { brewInto(srvOf(S, id), srvCap(S)); emit('brew', m); } });
  run(st.espresso, 'busy', () => { const n = espN(S); st.espresso.out += n; for (let i = 0; i < n; i++) { st.espresso.fr.push(T.fresh.shot); st.espresso.kinds.push('shot'); } st.espresso.cup = false; emit('done', 'espresso'); });
  for (const id of pitIds(S)) run(st[id], 'busy', () => { st[id].foam = true; st[id].fr = T.foam; emit('done', wandOf(id)); });
  run(st.oven, 'busy', () => { st.case.n = Math.min(T.caseCap, st.case.n + T.ovenYield); emit('done', 'oven'); });
  run(st.toaster, 'busy', () => { st.toaster.n += st.toaster.k || 1; st.toaster.k = 0; emit('done', 'toaster'); });
  if (has(S, 'toast') && (st.basket.t += dt * (S.perk.fast ? 2 : 1)) > T.delivery) { st.basket.t = 0; st.basket.bread = Math.min(T.basket, st.basket.bread + 1); st.basket.veg = Math.min(T.basket, st.basket.veg + 1); }

  // 自動の機械
  if (!st.kettle.heat && st.kettle.w < 50 && !S.dragKettle) st.kettle.heat = T.kettleHeat;
  if (has(S, 'grinder') && !st.grinder.busy && st.grinder.dose < doseCap(S)) st.grinder.busy = T.grind;
  const e = st.espresso;
  if (has(S, 'autoEsp') && !e.busy && !e.out) {
    if (!e.dose && st.grinder.dose > 0) { st.grinder.dose--; e.dose = true; }
    e.cup = true;
  }
  if (e.dose && e.cup && !e.busy && !e.out) { e.dose = false; e.busy = T.esp; emit('espresso', 'espresso'); }
  if (has(S, 'steamer')) for (const id of pitIds(S)) if (!st[id].busy && !st[id].foam) st[id].busy = T.steam;
  if (has(S, 'patissier') && !st.oven.busy && st.case.n <= T.caseCap - T.ovenYield) st.oven.busy = T.oven;
  staffTick(S, dt, emit);

  for (const c of S.cust) {
    if (c.leave) { c.leave -= dt; if (c.leave <= 0) c.gone = true; continue; }
    if (!S.finale && !S.practice) c.pat -= dt;
    if (c.pat <= 0) {
      c.leave = 1.4; c.mood = 'angry'; c.coming = [];
      S.lost++; S.dayStats.lost++; S.rep = Math.max(0, S.rep - 1);
      emit('angry', c.id);
    }
  }
  if (S.cust.some((c) => c.gone)) S.cust = S.cust.filter((c) => !c.gone);
  if (S.practice) return; // 練習中は、つぎのお客さんも閉店もない（practice.js）
  if (S.finale ? S.cust.length : S.clock < LAST_ORDER) {
    if (S.finale) return;
    const tutLimit = S.served < 1 ? 1 : S.served < 3 ? 2 : seats(S);
    if (S.clock >= OPEN_MIN) S.nextIn -= dt;
    if (S.nextIn <= 0) {
      if (S.cust.length < Math.min(seats(S), tutLimit)) { if (S.served < 3) { addCustomer(S); emit('arrive'); } else arrive(S, emit); S.nextIn = S.served < 3 ? 10 : arrivalGap(S); }
      else S.nextIn = 0.8; // 席が空いたらすぐ次のお客さん
    }
  } else if (S.cust.length === 0) {
    S.phase = 'closed'; if (!S.finale) S.clock = CLOSE_MIN;
    S.best = Math.max(S.best, S.dayStats.sales);
    emit('close');
  }
}
function brewInto(sv, n) {
  sv.kind = 'hot';
  sv.n += n;
  sv.fr = T.server;
}

// ---------- スタッフ ----------
function staffTick(S, dt, emit) {
  const st = S.st, F = S.staff;
  if (has(S, 'hall')) {
    // 運んでいる物は、台からお客さんへ動いていき、着いたら渡す
    for (const f of S.fly) { f.t += dt; if (f.t >= T.hallFly) finishDelivery(S, f, emit); }
    S.fly = S.fly.filter((f) => f.t < T.hallFly);
    if (F.hall) { F.hall.t -= dt; if (F.hall.t <= 0) F.hall = null; }
    if (!F.hall) {
      // 鮮度の低い物から、残りの待ち時間が短いお客さんへ（受け渡し台にできた物を運ぶだけ）
      for (const i of serveOrder(S)) {
        const k = S.slots[i], c = isWorkI(i) ? null : custFor(S, k);
        if (!c) continue;
        setSlot(S, i, null);
        c.coming.push(k);
        S.fly.push({ id: S.fid++, cid: c.id, k, i, t: 0 });
        F.hall = { t: T.hallGap };
        break;
      }
    }
  }
  if (has(S, 'dripStaff') && has(S, 'machine')) {
    for (const id of srvIds(S)) { const sv = srvOf(S, id); if (sv.n > 0 && srvR(sv) <= 0 && srvFree(S, id)) Object.assign(sv, { n: 0, kind: null, fr: 0 }); } // 冷めたコーヒーは捨てる
    if (F.drip) {
      F.drip.t -= dt;
      if (F.drip.t <= 0) { staffBrew(S, emit); F.drip = null; }
    } else if (st.grinder.dose > 0 && machIds(S).some((m) => !st[m].busy) && srvIds(S).some((id) => srvOf(S, id).n === 0 && srvFree(S, id))) {
      F.drip = { t: T.dripStaff, job: {} }; // 注文がなくても、空のサーバーがあれば淹れて満杯にしておく
    }
  }
}
// ドリップ係: 空いたマシンに空のサーバーをセットして回す（乗っていた方はサーバー置きへ）
function staffBrew(S, emit) {
  const st = S.st, m = machIds(S).find((x) => !st[x].busy);
  if (!m || st.grinder.dose < 1) return;
  let id = onMach(S, m);
  if (!id || srvOf(S, id).n > 0) {
    // コーヒーが入っていたら、サーバー置きの空のサーバーと入れかえる（継ぎ足しはしない）
    id = srvIds(S).find((x) => !srvAt(S, x) && srvOf(S, x).n === 0);
    if (!id) return;
    st[m].on = srvIdx(id);
  }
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
  if (has(S, 'mocha') || has(S, 'imocha')) shelf.push('choco');
  if (has(S, 'cake') && !has(S, 'patissier')) shelf.push('dough');
  if (has(S, 'toast')) shelf.push('bread');
  if (has(S, 'sand')) shelf.push('veg');
  const row1 = m ? ['grinder', ...machIds(S), 'rack'] : ['grinder', 'stand', 'server', 'stove'];
  if (has(S, 'toast')) row1.push('toaster');
  const row2 = [];
  if (esp) row2.push('espresso', 'wand');
  if (has(S, 'wand2')) row2.push('wand2');
  if (has(S, 'cake')) row2.push('oven', 'case');
  const front = []; // いちばん手前の段（今は使っていない）
  return { shelf, row1, row2, front, srv: m ? srvIds(S) : [] };
}

export const LABEL = {
  beans: '豆', paper: 'ペーパー', cups: 'カップ', glasses: 'グラス', ice: '氷', milk: 'ミルク', choco: 'チョコ', dough: '生地', bread: 'パン', veg: '野菜', toaster: 'トースター',
  grinder: 'グラインダー', dose: '粉', stand: 'ドリッパー置き', dripper: 'ドリッパー', server: 'サーバー', stove: 'コンロ', kettle: 'ケトル',
  machine: 'コーヒーマシン', machine2: 'コーヒーマシン', rack: 'サーバー置き', server2: 'サーバー', server3: 'サーバー', server4: 'サーバー', espresso: 'エスプレッソ', shotOut: 'エスプレッソ', shotOut2: 'エスプレッソ', shotOut3: 'エスプレッソ', shotOut4: 'エスプレッソ', wand: 'スチーム', wand2: 'スチーム', pitcher: '泡ミルク', pitcher2: '泡ミルク',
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
    case 'pitcher': case 'pitcher2': return st[src].foam;
    case 'case': return st.case.n > 0;
    case 'bread': case 'veg': return st.basket[src] > 0;
    case 'toaster': return st.toaster.n > 0;
  }
  if (src.startsWith('slot:')) return !!S.slots[+src.slice(5)];
  if (outIdx(src) >= 0) return st.espresso.out > outIdx(src);
  if (isSrv(src)) {
    if (!srvOf(S, src) || !srvFree(S, src)) return false;
    const s = srvOf(S, src);
    return has(S, 'machine') || s.n > 0; // マシンがあれば、空でもセットしに運べる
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
  if (outIdx(src) >= 0) return S.st.espresso.kinds[outIdx(src)] || 'shot';
  if (src === 'case') return 'cake';
  if (src === 'toaster') return 'toast';
  return null;
}

// 置けるか（ok と、だめなときの一言）。drop と同じ判定
export function check(S, src, tgt) {
  return act(S, src, tgt, null);
}
export function drop(S, src, tgt, emit = () => {}) {
  if (S.phase !== 'open' || !canDrag(S, src)) return { ok: false }; // 運んでいるあいだに、係や機械が使ってなくなった物は置けない
  return act(S, src, tgt, emit);
}
function act(S, src, tgt, emit) {
  const st = S.st, d = st.dripper, e = st.espresso;
  const sv = isSrv(src) ? srvOf(S, src) : st.server;
  const go = !!emit;
  const no = (msg) => ({ ok: false, msg });
  const yes = (fn, snd = 'tap') => { if (go) { fn(); emit(snd, tgt); } return { ok: true }; };
  const freeSlot = () => (okIdx(S, ti) && !S.slots[ti]) || freeSpot(S) >= 0;
  // 氷のグラス i に x（鮮度 r。チョコは null）を足す。鮮度は中身の平均
  const intoIce = (i, x, r) => {
    const k = iceAdd(S, S.slots[i], x), cur = T.fresh[S.slots[i]] ? freshR(S, i) : null;
    setSlot(S, i, k, r == null ? cur ?? 1 : cur == null ? r : avgR(cur, r));
  };
  // 氷のグラスへ x を入れる操作の判定。null なら氷のグラスではない（ほかの使い方へ）
  const iceCheck = (x, name) => {
    if (ICE[cupAt] == null) return null;
    if (isStale(S, ti)) return no(OLD_GLASS);
    if (iceAdd(S, cupAt, x)) return { ok: true };
    if (!has(S, 'ilatte') && !has(S, 'imocha')) return null;
    if (cupAt === 'glassIce') return x === 'f' ? null : no(ICE_ORDER);
    if (cupAt === 'milkIce' && x === 'f') return no(`${name}はもう入っているよ`);
    if (cupAt === 'milkIce' && x === 's') return no(has(S, 'imocha') ? 'アイスモカなら、エスプレッソに先にチョコを' : 'アイスラテのメニューがまだないよ');
    if (cupAt === 'milkIce' && x === 'sc') return no(has(S, 'ilatte') ? 'アイスラテならチョコなしのエスプレッソを' : 'アイスモカのメニューがまだないよ');
    return no('もうできあがっているよ');
  };
  if (src === tgt) return no('');
  // マシンのカップ（左右どちらか）
  const oi = Math.max(0, outIdx(src)), oKind = e.kinds[oi] || 'shot', oR = outR(S, oi);
  if (outIdx(src) > 0) src = 'shotOut';
  // 泡ミルク（1台目か2台目）
  const pid = isPit(src) ? src : 'pitcher', PT = st[pid];
  if (src === 'pitcher2') src = 'pitcher';
  // 受け渡し台のカップ
  const slotI = (x) => (x?.startsWith('slot:') ? +x.slice(5) : -1);
  const si = slotI(src), ti = slotI(tgt);
  const cupAt = ti >= 0 ? S.slots[ti] : null;
  if (tgt.startsWith('cust:')) {
    const c = S.cust.find((x) => x.id === +tgt.slice(5));
    if (!c || c.leave) return no('');
    const k = si >= 0 ? S.slots[si] : src === 'case' ? 'cake' : src === 'toaster' ? 'toast' : null;
    if (!k) return no('');
    if (si >= 0 && isStale(S, si)) return no('時間がたって出せないよ。ゴミ箱へ');
    if (!remaining(c).includes(k)) return no(FINISHED.has(k) ? 'ご注文とちがうよ' : 'まだできあがっていないよ');
    return yes(() => {
      if (si >= 0) setSlot(S, si, null); else if (src === 'case') st.case.n--; else st.toaster.n--;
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
      if (!sv.n) return no('サーバーは空っぽだよ');
      return yes(() => Object.assign(sv, { n: 0, kind: null, ice: false, fr: 0 }), 'trash');
    }
    if (src === 'shotOut') return yes(() => takeOut(S, oi), 'trash');
    if (src === 'pitcher') return yes(() => (PT.foam = false), 'trash');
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
        if (!VESSELS.has(cupAt)) return no(cupAt ? 'からっぽのカップかグラスに注ごう' : '先にカップかグラスを置こう');
        if (cupAt === 'glass') return no('先にグラスに氷を入れよう');
        if (sv.n < 1) return no('サーバーが空っぽ');
        if (srvR(sv) <= 0) return no(OLD_SRV);
        return { ok: true, hold: true };
      }
      return no(has(S, 'machine') ? 'カップの上で傾けて注ぐか、マシンにセットしよう' : 'カップの上で傾けて注ごう');
    case 'ice':
      if (tgt === 'slots') { // タップ: 左から、氷の入っていないグラスへ
        const gi = S.slots.indexOf('glass');
        if (gi < 0) return no('氷を入れるグラスがないよ');
        return yes(() => setSlot(S, gi, 'glassIce'), 'ice');
      }
      if (cupAt === 'glass') return yes(() => setSlot(S, ti, 'glassIce'), 'ice');
      if (cupAt === 'glassIce' || cupAt === 'shotIce' || cupAt === 'milkIce') return no('氷はもう入っているよ');
      return no('氷は受け渡し台のグラスへ');
    case 'milk': {
      const W = pitOfWand(tgt);
      if (W) { // スチームで泡立てる
        if (st[W].foam || st[W].busy) return no('泡ミルクはもうあるよ');
        return yes(() => (st[W].busy = T.steam), 'steam');
      }
      // アイスラテ・アイスモカ: 氷のグラスに冷たいミルク
      { const c = iceCheck('f', 'ミルク'); if (c) return c.ok ? yes(() => intoIce(ti, 'f', 1), 'milk') : c; }
      if (cupAt === 'glassIce') return no('ミルクのメニュー（アイスラテ・アイスモカ）がまだないよ');
      if (cupAt === 'glass') return no(has(S, 'ilatte') || has(S, 'imocha') ? '先にグラスに氷を入れよう' : 'ミルクはスチームノズルへ');
      if (tgt === 'espresso' || outIdx(tgt) >= 0) return no(ON_MACH);
      if (['shot', 'shotChoco', 'capBase', 'mochaBase'].includes(cupAt)) return no('カプチーノ・モカには、スチームで泡立てた泡ミルクを');
      return no('ミルクはスチームノズルか、氷のグラスへ');
    }
    case 'pitcher':
      if (foamR(S, pid) <= 0) return no('泡ミルクが冷めちゃった。ゴミ箱へ');
      if (tgt === 'espresso' || outIdx(tgt) >= 0) return no(ON_MACH);
      if ((cupAt === 'capBase' || cupAt === 'mochaBase') && isStale(S, ti)) return no(OLD_SHOT);
      if (cupAt === 'capBase') return yes(() => { setSlot(S, ti, 'latte', avgR(freshR(S, ti), foamR(S, pid))); PT.foam = false; }, 'foam');
      if (cupAt === 'shot') return no('カプチーノは カップ → エスプレッソ → 泡ミルク。エスプレッソを空のカップへ入れてから');
      if (cupAt === 'cup') return no('先にエスプレッソを入れよう');
      if (cupAt === 'mochaBase') return yes(() => { setSlot(S, ti, 'mocha', avgR(freshR(S, ti), foamR(S, pid))); PT.foam = false; }, 'foam');
      if (cupAt === 'cupChoco') return no('先にエスプレッソを入れよう');
      if (cupAt === 'shotChoco') return no('チョコ入りエスプレッソはアイスモカ用。カフェモカは カップ → チョコ → エスプレッソ → 泡ミルク');
      if (ICE[cupAt] != null || cupAt === 'glass') return no('アイスのドリンクには冷たいミルクを');
      return no('泡ミルクはエスプレッソのカップへ');
    case 'choco': {
      if (tgt === 'espresso' || outIdx(tgt) >= 0) return no(ON_MACH);
      // カフェモカ: 空のカップに先にチョコ（そこへエスプレッソ、泡ミルク）
      if (cupAt === 'cup' && has(S, 'mocha')) return yes(() => setSlot(S, ti, 'cupChoco'), 'milk');
      if (cupAt === 'cupChoco' || cupAt === 'mochaBase') return no('チョコはもう入っているよ');
      // アイスモカ: エスプレッソにチョコを溶かしておく
      if (cupAt === 'shot' && !has(S, 'imocha')) return no('カフェモカは、空のカップに先にチョコを入れてから');
      if (cupAt === 'shot' && isStale(S, ti)) return no(OLD_SHOT);
      if (cupAt === 'shot') return yes(() => setSlot(S, ti, 'shotChoco', freshR(S, ti)), 'milk');
      if (ICE[cupAt] != null || cupAt === 'glass') return no('チョコはエスプレッソに入れてから、グラスへ');
      return no(has(S, 'mocha') ? 'チョコは空のカップへ（カフェモカ）' : 'チョコはエスプレッソへ（アイスモカ）');
    }
    case 'shotOut':
      if (oR <= 0) return no(oKind === 'latte' ? '時間がたったラテ。ゴミ箱へ' : OLD_SHOT);
      if (oKind === 'shot' && cupAt === 'cupChoco') return yes(() => { setSlot(S, ti, 'mochaBase', oR); takeOut(S, oi); }, 'pourCup');
      if (oKind === 'shot' && cupAt === 'cup') return yes(() => { setSlot(S, ti, 'capBase', oR); takeOut(S, oi); }, 'pourCup'); // カプチーノ: 空のカップへ
      if (oKind === 'shot' || oKind === 'shotChoco') { const c = iceCheck(oKind === 'shot' ? 's' : 'sc', 'エスプレッソ'); if (c) return c.ok ? yes(() => { intoIce(ti, oKind === 'shot' ? 's' : 'sc', oR); takeOut(S, oi); }, 'pourCup') : c; }
      if (ti >= 0 || tgt === 'slots') {
        if (!freeSlot()) return no('受け渡し台がいっぱい');
        return yes(() => { place(S, oKind, ti, oR); takeOut(S, oi); }, 'pourCup');
      }
      return no(oKind === 'latte' ? 'ラテは受け渡し台へ' : 'エスプレッソは受け渡し台へ');
    case 'dough':
      if (tgt !== 'oven') return no('生地はオーブンへ');
      if (st.oven.busy) return no('焼いているところ');
      if (st.case.n > T.caseCap - T.ovenYield) return no('ショーケースがいっぱい');
      return yes(() => (st.oven.busy = T.oven), 'oven');
    case 'bread':
      if (tgt === 'toaster') {
        if (st.toaster.busy) return no('焼いているところ');
        if (st.toaster.n >= toastCap(S)) return no('トーストはたくさんあるよ');
        return yes(() => { // 1回で、焼ける枚数まで（パンの残りと、置いておける枚数の分だけ）
          const n = Math.min(toastN(S), st.basket.bread, toastCap(S) - st.toaster.n);
          st.basket.bread -= n; st.toaster.k = n; st.toaster.busy = T.toast;
        }, 'oven');
      }
      if (has(S, 'sand') && (ti >= 0 || tgt === 'slots')) return freeSlot() ? yes(() => { place(S, 'breadP', ti); st.basket.bread--; }, 'set') : no('受け渡し台がいっぱい');
      return no('パンはトースターへ');
    case 'veg':
      if (cupAt === 'breadP') return yes(() => { setSlot(S, ti, 'sand'); st.basket.veg--; }, 'done');
      return no('野菜は、台に置いたパンの上へ');
    case 'toaster':
      if (ti >= 0 || tgt === 'slots') return freeSlot() ? yes(() => { place(S, 'toast', ti); st.toaster.n--; }, 'set') : no('受け渡し台がいっぱい');
      return no('トーストはお客さんへ');
    case 'case':
      if (ti >= 0 || tgt === 'slots') {
        if (!freeSlot()) return no('受け渡し台がいっぱい');
        return yes(() => { place(S, 'cake', ti); st.case.n--; }, 'pourCup');
      }
      return no('ケーキはお客さんへ');
  }
  // 台のエスプレッソを、チョコを入れたカップへ（カフェモカ）
  if (S.slots[si] === 'shot' && (cupAt === 'cupChoco' || cupAt === 'cup')) { // カフェモカ / カプチーノ
    if (isStale(S, si)) return no(OLD_SHOT);
    const nk = cupAt === 'cup' ? 'capBase' : 'mochaBase';
    return yes(() => { const r = freshR(S, si); setSlot(S, si, null); setSlot(S, ti, nk, r); }, 'pourCup');
  }
  // 台のエスプレッソを、氷のグラスへ
  if ((S.slots[si] === 'shot' || S.slots[si] === 'shotChoco') && ti >= 0) {
    const x = S.slots[si] === 'shot' ? 's' : 'sc';
    const c = iceCheck(x, 'エスプレッソ');
    if (c && !c.ok) return c;
    if (c) {
      if (isStale(S, si)) return no(OLD_SHOT);
      return yes(() => { const r = freshR(S, si); setSlot(S, si, null); intoIce(ti, x, r); }, 'pourCup');
    }
  }
  // 台の物を空いた場所へ動かす（作業台で仕上げた物を受け渡し台へ載せる）
  if (si >= 0 && (tgt === 'counter' || (ti >= 0 && !cupAt && okIdx(S, ti)))) {
    const to = tgt === 'counter' ? freeSpot(S, true) : ti;
    if (to < 0) return no('受け渡し台がいっぱい');
    return yes(() => { const k = S.slots[si], f = S.fresh[si]; setSlot(S, si, null); setSlot(S, to, k); S.fresh[to] = f; }, 'set');
  }
  if (si >= 0) return no(tgt.startsWith('slot:') ? '' : hasWork(S) ? '受け渡し台へ載せると、ホール係が運ぶよ' : 'お客さんへドラッグして渡そう');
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
  const res = POURED[S.slots[i]];
  if (S.phase !== 'open' || !srvFree(S, id) || sv.n < 1 || !res || srvR(sv) <= 0) { sv.cupT = 0; return { ok: false }; }
  sv.cupT += dt;
  if (sv.cupT >= T.cupPour) {
    sv.cupT = 0;
    setSlot(S, i, res, srvR(sv)); sv.n--; if (!sv.n) { sv.kind = null; sv.fr = 0; }
    emit('pourCup', 'slot:' + i);
    return { ok: true, done: true };
  }
  return { ok: true };
}
function pay(S, c, emit) {
  const mult = (1 + 0.08 * lv(S, 'deco')) * (S.perk.price || 1);
  const price = Math.round(c.order.reduce((a, k) => a + MENU[k].price, 0) * mult / 10) * 10;
  const ratio = Math.max(0, c.pat / c.patMax);
  const tip = Math.round(price * (c.big ? 0.5 : 0.3) * ratio / 10) * 10; // たくさん注文する人は、ていねいに出すとチップが多い
  S.coins += price + tip;
  S.served++; S.rep += ratio > 0.6 ? 2 : 1;
  for (const k of c.order) S.servedBy[k] = (S.servedBy[k] || 0) + 1;
  S.dayStats.sales += price + tip; S.dayStats.tips += tip; S.dayStats.served++;
  c.paid = price + tip;
  Mem.served(S, c);
  // 本屋が開くと、本を読みながらおかわりをする人がいる
  if (S.perk.refill && !c.big && !c.again && !S.finale && S.clock < LAST_ORDER && Math.random() < 0.3) {
    const d = c.order.filter((k) => !['cake', 'toast', 'sand'].includes(k));
    Object.assign(c, { again: true, order: [d[0] || 'hot'], got: [], coming: [], pat: c.patMax, mood: '' });
    S.servedBy.refill = (S.servedBy.refill || 0) + 1;
    emit('refill', c.id);
  } else { c.leave = 1.4; c.mood = ratio > 0.6 ? 'love' : 'happy'; if (ratio > 0.6) S.love = (S.love || 0) + 1; }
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
// 朝: 店を開ける準備（perk.prep は開店前の仕込み時間。1日目はなし）
export function startDay(S, perk) {
  S.perk = perk;
  if (S.phase === 'closed') { S.day++; S.phase = 'open'; }
  S.clock = S.day > 1 ? OPEN_MIN - perk.prep : OPEN_MIN; S.nextIn = 2; S.peak = null;
  S.dayStats = { sales: 0, tips: 0, served: 0, lost: 0 };
  // 新しい日は片付いたお店から: 台のカップ、サーバーのコーヒー、ドリッパーや機械の中身を全部リセット
  const fresh = newState();
  S.slots = []; S.fresh = []; S.st = fresh.st; S.staff = fresh.staff; S.cust = []; S.fly = [];
  setupServers(S);
}
// 最後の1日: 機械もスタッフもない店で、会長と前のマスターに2杯淹れる
export function finaleState(looks) {
  const S = newState();
  S.finale = true; S.day = 2; S.served = 9; S.clock = 17 * 60 + 40; S.seen = ['hot'];
  S.cust = looks.map((look, i) => ({ id: i + 1, slot: i, look, order: ['hot'], got: [], coming: [], pat: 999, patMax: 999, leave: 0, mood: '' }));
  return S;
}
export const clockText = (S) => { const m = Math.floor(S.clock); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const dayProgress = (S) => Math.max(0, (S.clock - OPEN_MIN) / (CLOSE_MIN - OPEN_MIN));
// 仕込み時間中か / 開店までの残り分
export const isPrep = (S) => S.phase === 'open' && S.clock < OPEN_MIN;
export const prepLeft = (S) => Math.max(0, Math.ceil(OPEN_MIN - S.clock));
export const lastOrder = (S) => S.clock >= LAST_ORDER;

// ---------- 次にやるとよいこと（ヒントの指と、自動プレイの両方で使う） ----------
// 戻り値: { from, to, hold?（ケトルのように持ったまま） } / null
export function advise(S) {
  if (S.phase !== 'open') return null;
  const st = S.st, d = st.dripper, sv = st.server, e = st.espresso;
  const cs = activeCust(S).sort((a, b) => a.pat - b.pat);
  const free = freeSpot(S) >= 0;
  const ok = (from, to) => (canDrag(S, from) && check(S, from, to).ok ? { from, to } : null);
  // 1) 受け渡し台から渡せる物（作業台でできあがった物は、受け渡し台へ載せる）
  const counterFree = freeSpot(S, true) >= 0;
  for (const i of serveOrder(S)) { // 鮮度の低い物から、残りの待ち時間が短いお客さんへ
    const c = custFor(S, S.slots[i]);
    if (!c) continue;
    if (!isWorkI(i)) return { from: 'slot:' + i, to: 'cust:' + c.id };
    if (counterFree) return { from: 'slot:' + i, to: 'counter' };
  }
  const needs = [];
  for (const c of cs) for (const k of remaining(c)) needs.push(k);
  const want = [...needs];
  const take = (k) => { const i = want.indexOf(k); if (i >= 0) { want.splice(i, 1); return true; } return false; };
  const ICED_ESP = ['ilatte', 'imocha']; // 氷のグラスで作るエスプレッソの飲み物
  const tgtOf = []; // 途中の物が、何になる予定か
  const use = [];
  // 作りかけの氷のグラスを先に数える（台のエスプレッソは、その後で残った注文か、グラスへ入れる分に）
  const order = S.slots.map((k, i) => i).sort((a, b) => (ICE[S.slots[b]] != null) - (ICE[S.slots[a]] != null));
  for (const i of order) {
    const k = S.slots[i];
    if (!k) { use[i] = true; continue; }
    if (isStale(S, i)) { use[i] = false; continue; }
    if (VESSELS.has(k)) { use[i] = null; continue; }
    if (take(k)) { tgtOf[i] = k; use[i] = true; continue; }
    const n = (NEXT_OF[k] || []).find((n) => want.includes(n));
    if (n) { take(n); tgtOf[i] = n; use[i] = true; continue; }
    use[i] = false;
  }
  // 泡ミルクの入った氷のグラスで、まだエスプレッソを待っている物（目的ごと）
  const waitIce = (tg) => S.slots.some((x, j) => x === 'milkIce' && tgtOf[j] === tg);
  // 余った台のエスプレッソは、待っている氷のグラスへ（チョコ入りはアイスモカだけ）
  S.slots.forEach((k, i) => {
    if (use[i] !== false || isStale(S, i)) return;
    const waitMocha = S.slots.some((x, j) => x === 'cupChoco' && tgtOf[j] === 'mocha') || (want.includes('latte') && S.slots.includes('cup'));
    if ((k === 'shot' && (waitIce('ilatte') || waitIce('imocha') || waitMocha)) || (k === 'shotChoco' && waitIce('imocha'))) { use[i] = true; tgtOf[i] = 'feed'; }
  });
  // マシンの上のラテ・モカ・チョコ入りエスプレッソ（台に出す前でも、注文の分として数える）
  const outTgt = {};
  e.kinds.forEach((k, i) => {
    if (outR(S, i) <= 0) return;
    if (k === 'latte' || k === 'mocha') outTgt[i] = take(k) ? k : null;
    else if (k === 'shotChoco') outTgt[i] = take('mocha') ? 'mocha' : take('imocha') ? 'imocha' : waitIce('imocha') ? 'feed' : null;
  });
  // グラスがまだ要る、エスプレッソ側が先にできている分（台とマシンの上）
  const shotIl = tgtOf.filter((n, i) => ICED_ESP.includes(n) && (S.slots[i] === 'shot' || S.slots[i] === 'shotChoco')).length + Object.values(outTgt).filter((n) => n === 'imocha').length;
  // 空の器は、まだ足りない数だけ使う（want からは引かない: 淹れる指示が要るので）。グラスはアイスコーヒーが先、残りをアイスラテ・アイスモカに
  const cntW = (k) => want.filter((x) => x === k).length;
  const left = { cup: cntW('hot'), latte: cntW('latte'), mocha: cntW('mocha'), iced: cntW('iced'), ilatte: cntW('ilatte'), imocha: cntW('imocha') };
  let extra = shotIl;
  const extraFor = [...tgtOf.filter((n, i) => ICED_ESP.includes(n) && (S.slots[i] === 'shot' || S.slots[i] === 'shotChoco')), ...Object.values(outTgt).filter((n) => n === 'imocha')];
  const purp = [];
  for (let i = 0; i < S.slots.length; i++) {
    if (use[i] !== null) continue;
    if (S.slots[i] === 'cup') { const p = left.cup-- > 0 ? 'hot' : left.latte-- > 0 ? 'latte' : left.mocha-- > 0 ? 'mocha' : null; purp[i] = p; use[i] = !!p; continue; }
    let p = ['iced', 'ilatte', 'imocha'].find((x) => left[x] > 0) || null;
    if (p) left[p]--;
    else if (extra > 0) p = extraFor[shotIl - extra--];
    purp[i] = p;
    use[i] = !!p;
  }
  let ilG = purp.filter((p) => ICED_ESP.includes(p)).length - shotIl; // アイスラテ・モカ用に空いているグラス
  const hasVessel = (k) => purp.includes(k === 'hot' ? 'hot' : 'iced');
  let mochaCups = purp.filter((p) => p === 'mocha').length; // カフェモカ用に置いてあるカップ
  let capCups = purp.filter((p) => p === 'latte').length; // カプチーノ用に置いてあるカップ
  // 使える泡ミルク（あればその名前）/ 空いているスチームで泡立てる
  const foamOk = () => pitIds(S).find((id) => st[id].foam && foamR(S, id) > 0) || null;
  const makeFoam = () => { if (has(S, 'steamer')) return null; const id = pitIds(S).find((id) => !st[id].foam && !st[id].busy); return id ? { from: 'milk', to: wandOf(id) } : null; };
  // カップ（to）へエスプレッソを入れる次の一手: マシンの上 → 台の余り → 抽出
  const feedShot = (to) => {
    const m = outOf('shot'); if (m >= 0) return { from: outSrc(m), to };
    const j = S.slots.findIndex((x, jj) => x === 'shot' && !isStale(S, jj) && tgtOf[jj] === 'feed'); if (j >= 0) return { from: 'slot:' + j, to };
    return makeShot();
  };
  const makeShot = () => (e.busy || e.out ? null : !e.dose ? (st.grinder.dose > 0 ? { from: 'dose', to: 'espresso' } : grind()) : !e.cup ? { from: 'cups', to: 'espresso' } : null);
  // 台の k（エスプレッソ / チョコ入り）で、氷のグラス用の物
  const slotEsp = (k, tg) => S.slots.findIndex((x, j) => x === k && !isStale(S, j) && (tgtOf[j] === tg || tgtOf[j] === 'feed'));
  const outOf = (k) => e.kinds.findIndex((x, j) => x === k && outR(S, j) > 0);
  // tg 用のエスプレッソがもうあるか（マシンの上か台に）
  const espReady = (tg) => outOf('shot') >= 0 || slotEsp('shot', tg) >= 0 || (tg === 'imocha' && (outOf('shotChoco') >= 0 || slotEsp('shotChoco', tg) >= 0));
  // ミルクの入った氷のグラス（to）を tg に仕上げる次の一手
  const iceFinish = (to, tg) => {
    if (tg === 'ilatte') {
      const m = outOf('shot'); if (m >= 0) return { from: outSrc(m), to };
      const j = slotEsp('shot', 'ilatte'); if (j >= 0) return { from: 'slot:' + j, to };
      return makeShot();
    }
    const m = outOf('shotChoco'); if (m >= 0) return { from: outSrc(m), to };
    const j = slotEsp('shotChoco', 'imocha'); if (j >= 0) return { from: 'slot:' + j, to };
    const m2 = outOf('shot'); if (m2 >= 0) return free ? { from: outSrc(m2), to: 'slots' } : null; // 台に出して、先にエスプレッソにチョコ
    const j2 = slotEsp('shot', 'imocha'); if (j2 >= 0) return { from: 'choco', to: 'slot:' + j2 };
    return makeShot();
  };
  // 氷のグラスを用意する（もう目的の付いたグラスがあればいらない）
  const prepGlass = () => {
    if (purp.some((p) => ICED_ESP.includes(p)) || S.slots.some((x, j) => x === 'milkIce' && ICED_ESP.includes(tgtOf[j]))) return null;
    const gi = S.slots.indexOf('glass'); if (gi >= 0) return { from: 'ice', to: 'slot:' + gi };
    return free ? { from: 'glasses', to: 'slots' } : null;
  };
  const vessel = (k) => ({ from: k === 'hot' ? 'cups' : 'glasses', to: 'slots' });
  const grind = () => (!has(S, 'grinder') && !st.grinder.busy && st.grinder.dose < doseCap(S) ? { from: 'beans', to: 'grinder' } : null);
  // サーバーのコーヒーを注ぐ前に、上のドリッパーをどける（使ったペーパーは先に捨てる）
  const clearServer = () => (d.at !== 'server' ? null : d.step === 'used' ? { from: 'dripper', to: 'trash' } : !['bloom', 'drip'].includes(d.step) ? { from: 'dripper', to: 'stand' } : null);
  // 冷めたエスプレッソ・泡ミルクは捨てる
  for (let i = 0; i < e.out; i++) if (outR(S, i) <= 0) return { from: outSrc(i), to: 'trash' };
  // マシンの上の物（前の版のラテ・モカなど）は、注文があれば台へ。いらなければ捨てる
  for (const [si, tg] of Object.entries(outTgt)) {
    const i = +si;
    if (!tg) return { from: outSrc(i), to: 'trash' };
    if (free) return { from: outSrc(i), to: 'slots' };
  }
  for (const id of pitIds(S)) if (st[id].foam && foamR(S, id) <= 0) return { from: id, to: 'trash' };
  if (!has(S, 'dripStaff')) for (const id of srvIds(S)) { const x = srvOf(S, id); if (x.n > 0 && srvR(x) <= 0 && srvFree(S, id) && canDrag(S, id)) return { from: id, to: 'trash' }; }
  // 2) 途中のカップを仕上げる / いらない物を捨てる
  for (let i = 0; i < S.slots.length; i++) {
    const k = S.slots[i], to = 'slot:' + i;
    if (!k) continue;
    if (!use[i]) { if (!free || !FINISHED.has(k) || isStale(S, i)) return { from: to, to: 'trash' }; continue; }
    if (VESSELS.has(k)) {
      if (k === 'glass') return { from: 'ice', to }; // グラスにはまず氷
      if (ICED_ESP.includes(purp[i])) return { from: 'milk', to }; // アイスラテ・モカ: 氷の次は冷たいミルク
      if (purp[i] === 'mocha') return { from: 'choco', to }; // カフェモカ: 空のカップにまずチョコ
      if (purp[i] === 'latte') { const a = feedShot(to); if (a) return a; continue; } // カプチーノ: 空のカップにエスプレッソ
      const sid = srvIds(S).find((id) => pourable(S, id));
      if (sid) return { from: sid, to, hold: true };
      if (sv.n > 0) { const c = clearServer(); if (c) return c; }
      continue;
    }
    // カフェモカ: チョコのカップへエスプレッソ、その次に泡ミルク
    if (k === 'breadP') { if (st.basket.veg > 0) return { from: 'veg', to }; continue; }
    if (k === 'cupChoco' && tgtOf[i] === 'mocha') { const a = feedShot(to); if (a) return a; continue; }
    if ((k === 'mochaBase' && tgtOf[i] === 'mocha') || (k === 'capBase' && tgtOf[i] === 'latte')) { if (foamOk()) return { from: foamOk(), to }; const f = makeFoam(); if (f) return f; continue; }
    if (k === 'milkIce' && ICED_ESP.includes(tgtOf[i])) { const a = iceFinish(to, tgtOf[i]); if (a) return a; continue; }
    if (k === 'shot' || k === 'shotChoco') {
      const target = tgtOf[i];
      if (target === 'shot' || target === 'feed') continue;
      if (target === 'imocha' && k === 'shot') return { from: 'choco', to }; // アイスモカ: 先にチョコ
      if (ICED_ESP.includes(target)) { const g = prepGlass(); if (g) return g; continue; } // グラスの方で入れる
      if (foamOk()) return { from: foamOk(), to };
      const f = makeFoam(); if (f) return f;
    }
  }
  let svLeft = sv.n;
  // コーヒーマシン: サーバーの中と抽出中の分
  const mach = has(S, 'machine');
  let avail = 0;
  if (mach) {
    for (const id of srvIds(S)) avail += srvOf(S, id).n;
    for (const m of machIds(S)) { const id = onMach(S, m); if (st[m].busy && id) avail += srvCap(S) - srvOf(S, id).n; }
  }
  // マシンで淹れるための次の一手: 空のサーバーが乗っていれば粉、なければ空のサーバーと入れかえ
  const brew = () => {
    const empty = (id) => srvOf(S, id).n === 0;
    for (const m of machIds(S)) {
      if (st[m].busy) continue;
      const on = onMach(S, m);
      if (on && empty(on)) return st.grinder.dose > 0 ? { from: 'dose', to: m } : grind();
      const c = srvIds(S).find((id) => !srvAt(S, id) && empty(id));
      if (c) return { from: c, to: m };
    }
    return null;
  };
  for (const k of want) {
    let a = null;
    if ((k === 'hot' || k === 'iced') && mach) {
      if (avail > 0) {
        avail--;
        if (free && !hasVessel(k) && srvIds(S).some((id) => pourable(S, id))) a = vessel(k);
      } else if (!has(S, 'dripStaff')) a = brew();
    } else if (k === 'hot' || k === 'iced') {
      if (sv.n > 0) {
        if (svLeft-- > 0) {
          if (free && !hasVessel(k)) a = vessel(k);
          else if (d.at === 'server') a = clearServer();
        }
      } else {
        if (d.step === 'used') a = { from: 'dripper', to: 'trash' };
        else if (d.at === 'server' && ['bloom', 'drip'].includes(d.step)) a = null;
        else if (d.at === 'server' && ['ready', 'pour'].includes(d.step)) a = st.kettle.heat ? null : { from: 'kettle', to: 'dripper', hold: true };
        else if (!d.paper) a = { from: 'paper', to: 'dripper' };
        else if (!d.grounds) a = st.grinder.dose > 0 ? { from: 'dose', to: 'dripper' } : grind();
        else if (d.at === 'stand') a = { from: 'dripper', to: 'server' };
      }
    } else if (k === 'ilatte' || k === 'imocha') {
      // グラスがあればエスプレッソを用意（アイスモカは先にチョコ）。なければグラスから
      if (ilG-- > 0) { const m = outOf('shot'); a = k === 'imocha' && m >= 0 ? (free ? { from: outSrc(m), to: 'slots' } : null) : makeShot(); }
      else if (free) a = { from: 'glasses', to: 'slots' };
    } else if (k === 'latte') {
      // カプチーノ: カップを置いて、エスプレッソと泡ミルクを先に用意しておく
      if (capCups-- > 0) a = makeShot() || (!foamOk() && !pitIds(S).some((id) => st[id].busy) ? makeFoam() : null);
      else if (free) a = { from: 'cups', to: 'slots' };
    } else if (k === 'mocha') {
      // カフェモカ: カップを置いて（チョコはその後）、エスプレッソと泡ミルクを先に用意しておく
      if (mochaCups-- > 0) a = makeShot() || (!foamOk() && !pitIds(S).some((id) => st[id].busy) ? makeFoam() : null);
      else if (free) a = { from: 'cups', to: 'slots' };
    } else if (k === 'shot') {
      const si = shotIdx(S);
      if (si >= 0) a = free ? { from: outSrc(si), to: 'slots' } : null;
      else if (e.out > 0) a = null; // ラテを取り出すのを待つ
      else if (!e.busy) {
        if (!e.dose) a = st.grinder.dose > 0 ? { from: 'dose', to: 'espresso' } : grind();
        else if (!e.cup) a = { from: 'cups', to: 'espresso' };
      }
    } else if (k === 'cake') {
      const c = cs.find((c) => remaining(c).includes('cake'));
      if (st.case.n > 0 && c) a = { from: 'case', to: 'cust:' + c.id };
      else if (!st.oven.busy && st.case.n === 0 && !has(S, 'patissier')) a = { from: 'dough', to: 'oven' };
    }
    else if (k === 'toast') {
      const c = cs.find((c) => remaining(c).includes('toast'));
      if (st.toaster.n > 0 && c) a = { from: 'toaster', to: 'cust:' + c.id };
      else if (!st.toaster.busy && st.basket.bread > 0) a = { from: 'bread', to: 'toaster' };
    } else if (k === 'sand') { if (free && st.basket.bread > 0) a = { from: 'bread', to: 'slots' }; }
    if (a) return a;
  }
  const g = st.grinder.dose < 1 && !S.practice ? grind() : null;
  if (g) return g;
  return null;
}
