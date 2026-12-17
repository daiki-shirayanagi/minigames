// ほそぼそ珈琲 第1段階：キッチンカーのコーヒースタンド（お金と客足の計算）
import { CLOSED_DOW } from './data.js';
import { ymOf, dowOf, fmtDate } from './sim.js';

export const SAVE_KEY = 'cafe-save';
export const RECORDS_KEY = 'cafe-records';

export const TRUCK = {
  capital: 1_000_000, // 自己資金
  opening: 100_000, // 営業許可・備品などの開業費
  lease: 60_000, // キッチンカーのリース（月）
  misc: 20_000, // ガス・電気・保険（月）
  fee: 3_000, // 出店料（日）
  kitCost: 50, // まとめ仕込みの1杯分（豆・牛乳・氷・カップ）
  cupCost: 70, // おまかせ仕入れの1杯分（売れた分だけ払う。割高）
  base: 40, // 知名度100%・★4 のときの1日の客数の目安
  prepStep: 5,
  prepMax: 120,
  // アルバイト代（1時間あたり）。1日60秒に縮めたぶん1杯に時間がかかり、3時間で増やせるのは数杯なので、
  // 実際の時給（1,100円前後）のままだと必ず赤字になる。混む日に呼べば少し得をする程度にそろえている
  wage: 500,
};

// アルバイトのシフト（from/to は時刻。開店8時〜閉店19時の中で）
export const SHIFTS = {
  am: { name: '朝', from: 8, to: 10 },
  pm: { name: '昼', from: 11, to: 14 },
};
export const shiftWage = (k) => (SHIFTS[k] ? (SHIFTS[k].to - SHIFTS[k].from) * TRUCK.wage : 0);

// 時間帯ごとの客の来やすさ（8時台〜18時台）。オフィス街に出店している想定
const CURVE = [1.8, 1.3, 0.7, 0.8, 1.7, 1.4, 0.7, 0.8, 1.0, 0.9, 0.6];
const DOW = [0.6, 1.1, 1.05, 1, 1.05, 1.15, 0.7];

export const DRINKS = {
  hot: { name: 'ホットコーヒー', short: 'ホット', icon: '☕', price: 400, station: 'hot', make: 1.6, w: 40 },
  iced: { name: 'アイスコーヒー', short: 'アイス', icon: '🧊', price: 450, station: 'iced', make: 1.4, w: 30, unlock: 'iced' },
  latte: { name: 'カフェラテ', short: 'ラテ', icon: '🥛', price: 500, station: 'espresso', make: 2.4, w: 30, unlock: 'espresso' },
};

function newMonth(ym) {
  return { ym, sales: 0, material: 0, wasteCups: 0, fee: 0, labor: 0, opening: 0, equip: 0, customers: 0, soldout: 0, angry: 0, lost: 0, days: 0, sold: {} };
}

export function newTruck(name) {
  const s = {
    v: 2, mode: 'truck', name, day: 0,
    cash: TRUCK.capital - TRUCK.opening,
    prep: 20,
    prepMode: false, // まとめ仕込み（解放後に自分で選ぶ）
    shift: null, // アルバイトを呼ぶ時間帯（null / 'am' / 'pm'）
    owned: {}, // 解放して手に入れたもの
    awareness: 0.3,
    scores: [], reviews: [],
    month: newMonth(ymOf(0)),
    history: [], last: null,
    totals: { sales: 0, customers: 0, days: 0 },
    best: 0,
  };
  s.month.opening = TRUCK.opening;
  return s;
}

export function rating(s) {
  if (s.scores.length < 5) return null;
  const avg = s.scores.reduce((a, b) => a + b, 0) / s.scores.length;
  return Math.max(1, Math.min(5, 1 + avg / 25));
}

const rnd = Math.random;
function pickWeighted(entries) {
  const tot = entries.reduce((a, e) => a + e[1], 0);
  let r = rnd() * tot;
  for (const e of entries) if ((r -= e[1]) <= 0) return e[0];
  return entries[entries.length - 1][0];
}

// 開店：仕込みの代金を払い、今日の客の来る時刻を決める
export function openDay(s) {
  let prep = Infinity;
  if (s.prepMode) {
    prep = Math.min(s.prep, Math.floor(Math.max(0, s.cash) / TRUCK.kitCost));
    const cost = prep * TRUCK.kitCost;
    s.cash -= cost;
    s.month.material += cost;
  }
  // できることが増えるほど客も増える（メニュー・道具・人手）。毎日少しずつ忙しくなる
  const levelF = 0.75 + 0.12 * UNLOCKS.filter((u) => s.owned[u.id]).length;
  const r = rating(s) ?? 3.5;
  const rf = Math.max(0.4, Math.min(1.3, 0.5 + 0.25 * (r - 2)));
  const n = Math.max(2, Math.round(TRUCK.base * levelF * s.awareness * rf * DOW[dowOf(s.day)] * (0.85 + rnd() * 0.3)));
  const times = [];
  for (let i = 0; i < n; i++) {
    const h = pickWeighted(CURVE.map((w, k) => [k, w]));
    times.push(((h + rnd()) / CURVE.length) * 0.97);
  }
  times.sort((a, b) => a - b);
  const sh = s.owned.staff && SHIFTS[s.shift];
  const staff = sh ? { from: (sh.from - 8) / 11, to: (sh.to - 8) / 11 } : null;
  return { prep, times, staff };
}

export const menuOf = (s) => Object.keys(DRINKS).filter((k) => !DRINKS[k].unlock || s.owned?.[DRINKS[k].unlock]);
export const pickDrink = (menu) => pickWeighted(menu.map((k) => [k, DRINKS[k].w]));

// だんだん増える「できること」。cond を満たすと朝の画面で手に入れられる
// 解放の順番。最初のうちは毎日のように何か増えるよう、1日がんばれば届く目標にしている
export const UNLOCKS = [
  {
    id: 'iced', title: '製氷機', cost: 30_000,
    mission: 'ホットコーヒーを 8杯 売ろう', reward: 'アイスコーヒーが出せるようになる',
    done: 'アイスコーヒーを始めよう！',
    desc: '製氷機を置くと、メニューにアイスコーヒーが増える。メニューやできることが増えるほど、お客さんも増える',
    goal: 8, progress: (s) => sold(s, 'hot'), left: (s) => `あと ${Math.max(0, 8 - sold(s, 'hot'))}杯`,
  },
  {
    id: 'espresso', title: 'エスプレッソマシン', cost: 120_000,
    mission: '売上を合計 1万円 にしよう', reward: 'カフェラテが出せるようになる',
    done: 'カフェラテを始めよう！',
    desc: 'エスプレッソマシンでカフェラテを作る。ボタンを押すとマシンが2杯ぶん勝手に淹れてくれるが、できあがった杯はマシンの上に置かれる。もう一度「ラテ」を押して取りに行こう',
    goal: 10_000, progress: (s) => s.totals.sales, left: (s) => `あと ${yenS(10_000 - s.totals.sales)}`,
  },
  {
    id: 'hot2', title: '大きいドリッパー', cost: 20_000,
    mission: 'カフェラテを 8杯 売ろう', reward: 'ホットを2杯まとめて淹れられる',
    done: 'ホットを2杯まとめて淹れられる！',
    desc: 'ホットの注文が2つたまっていれば、1回で2杯まとめて淹れる（少しだけ時間がかかる）',
    goal: 8, progress: (s) => sold(s, 'latte'), left: (s) => `あと ${Math.max(0, 8 - sold(s, 'latte'))}杯`,
  },
  {
    id: 'iced2', title: '大きいピッチャー', cost: 20_000,
    mission: '1日で 15杯 売ろう', reward: 'アイスを2杯まとめて淹れられる',
    done: 'アイスを2杯まとめて淹れられる！',
    desc: 'アイスの注文が2つたまっていれば、1回で2杯まとめて注ぐ（少しだけ時間がかかる）',
    goal: 15, progress: (s) => s.bestCups || 0, left: (s) => `これまでの最高 ${s.bestCups || 0}杯`,
  },
  {
    id: 'cashless', title: 'キャッシュレス端末', cost: 20_000,
    mission: '売上を合計 4万円 にしよう', reward: '会計が速くなる',
    done: 'キャッシュレス決済を始めよう！',
    desc: 'カードやスマホで払ってもらえるので、注文・会計にかかる時間が4割ほど短くなる',
    goal: 40_000, progress: (s) => s.totals.sales, left: (s) => `あと ${yenS(40_000 - s.totals.sales)}`,
  },
  {
    id: 'staff', title: 'アルバイト', cost: 0,
    mission: 'カフェラテを合計 25杯 売ろう', reward: 'アルバイトを雇えるようになる',
    done: 'アルバイトを雇えるようになった！',
    desc: '混む時間だけアルバイトを呼ぶと、注文と会計を引き受けてくれる。手が空いたら受け渡しや淹れるのも手伝う。呼んだ日だけバイト代がかかる',
    goal: 25, progress: (s) => sold(s, 'latte'), left: (s) => `あと ${Math.max(0, 25 - sold(s, 'latte'))}杯`,
  },
  {
    id: 'prep', title: 'まとめ仕込み', cost: 0,
    mission: '最初の月末まで営業しよう', reward: '仕入れを安くする方法が使えるようになる',
    done: '仕入れを安くできるようになった！',
    desc: '朝に何杯分か決めてまとめて仕込むと、1杯の原価が70円→50円に下がる。ただし足りないと売り切れ、余ると廃棄。いつでも元に戻せる',
    goal: 1, progress: (s) => s.history.length, left: () => '月末のしめまで',
  },
];
const sold = (s, id) => (s.month.sold[id] || 0) + s.history.reduce((a, h) => a + (h.sold[id] || 0), 0);
const yenS = (v) => `${Math.max(0, Math.round(v)).toLocaleString('ja-JP')}円`;
export const unlockReady = (s, u) => !s.owned[u.id] && u.progress(s) >= u.goal;
export const nextUnlock = (s) => UNLOCKS.find((u) => !s.owned[u.id]);
export function buyUnlock(s, id) {
  const u = UNLOCKS.find((x) => x.id === id);
  if (!u || !unlockReady(s, u) || s.cash < u.cost) return false;
  s.cash -= u.cost;
  s.month.equip += u.cost;
  s.owned[id] = true;
  return true;
}

export function sell(s, id) {
  const p = DRINKS[id].price;
  if (!s.prepMode) { s.cash -= TRUCK.cupCost; s.month.material += TRUCK.cupCost; }
  s.cash += p;
  s.month.sales += p;
  s.totals.sales += p;
  s.month.sold[id] = (s.month.sold[id] || 0) + 1;
  return p;
}

const REVIEW = {
  line: ['行列が全然進まない', '並んだけど諦めた'],
  slowLine: ['注文までけっこう並んだ', '列の進みが遅い'],
  slowCup: ['受け取りまでが長い', '注文してから待たされた'],
  soldout: ['売り切れだった…', '昼前なのにもう売り切れ'],
  good: ['手早くて気持ちいい', '朝の一杯にちょうどいい', 'また寄ります', 'コーヒーがおいしかった', 'この値段ならうれしい'],
  ok: ['ふつうのコーヒー', 'まあまあ', '可もなく不可もなく'],
};
export function reviewText(score, reasons) {
  const k = reasons[0];
  if (k && REVIEW[k] && (score < 70 || rnd() < 0.5)) return REVIEW[k][Math.floor(rnd() * REVIEW[k].length)];
  const pool = score >= 72 ? REVIEW.good : REVIEW.ok;
  return pool[Math.floor(rnd() * pool.length)];
}

// 1日の締め。stats = { sales, customers, soldout, angry, lost, left, scores:[{score, reasons}] }
export function closeDay(s, stats) {
  const m = s.month;
  s.cash -= TRUCK.fee;
  m.fee += TRUCK.fee;
  const wage = s.owned.staff ? shiftWage(s.shift) : 0;
  s.cash -= wage;
  m.labor = (m.labor || 0) + wage;
  m.days += 1;
  m.customers += stats.customers;
  s.bestCups = Math.max(s.bestCups || 0, stats.customers);
  m.soldout += stats.soldout;
  m.angry += stats.angry;
  m.lost += stats.lost;
  m.wasteCups += stats.left;
  s.totals.customers += stats.customers;
  s.totals.days += 1;
  const reviews = [];
  for (const { score, reasons } of stats.scores) {
    s.scores.push(score);
    if (rnd() < 0.35 || score < 40) reviews.push({ stars: Math.max(1, Math.min(5, Math.round(1 + score / 25))), text: reviewText(score, reasons) });
  }
  s.scores = s.scores.slice(-40);
  s.reviews = reviews;
  s.awareness = Math.min(1, s.awareness + 0.012 + stats.customers * 0.0006);
  s.last = { day: s.day, ...stats, scores: undefined, reviews, prep: stats.prep, wage };

  const months = [];
  let closed = 0;
  do {
    const prev = ymOf(s.day);
    s.day += 1;
    if (ymOf(s.day) !== prev) { months.push(closeMonth(s)); if (s.over) break; }
    if (dowOf(s.day) === CLOSED_DOW) closed++;
  } while (dowOf(s.day) === CLOSED_DOW);
  return { reviews, closed, months };
}

export function closeMonth(s) {
  const m = s.month;
  s.cash -= TRUCK.lease + TRUCK.misc;
  const net = m.sales - m.material - m.fee - (m.labor || 0) - TRUCK.lease - TRUCK.misc - m.opening - m.equip;
  const report = {
    ym: m.ym, days: m.days, customers: m.customers, soldout: m.soldout, angry: m.angry, lost: m.lost, sold: m.sold,
    pl: { sales: m.sales, material: m.material, wasteCups: m.wasteCups, waste: m.wasteCups * TRUCK.kitCost, fee: m.fee, labor: m.labor || 0, lease: TRUCK.lease, misc: TRUCK.misc, opening: m.opening, equip: m.equip, net },
    bs: { cash: s.cash, capital: TRUCK.capital, retained: s.cash - TRUCK.capital },
  };
  s.history.push(report);
  s.best = Math.max(s.best, m.sales);
  s.month = newMonth(ymOf(s.day));
  if (s.cash < 0) s.over = { reason: 'bankrupt' };
  return report;
}

export function makeRecord(s, reason) {
  return {
    name: s.name, prop: 'キッチンカー', area: 'キッチンカー', reason,
    opened: fmtDate(0), closed: fmtDate(s.day), days: s.day,
    totalSales: s.totals.sales, customers: s.totals.customers, bestMonth: s.best,
    cash: s.cash, at: Date.now(),
  };
}
