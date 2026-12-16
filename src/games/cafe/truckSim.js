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
  kitCost: 50, // 1杯分の仕込み（豆・牛乳・氷・カップ）
  base: 40, // 知名度100%・★4 のときの1日の客数の目安
  prepStep: 5,
  prepMax: 120,
};

// 時間帯ごとの客の来やすさ（8時台〜18時台）。オフィス街に出店している想定
const CURVE = [1.8, 1.3, 0.7, 0.8, 1.7, 1.4, 0.7, 0.8, 1.0, 0.9, 0.6];
const DOW = [0.6, 1.1, 1.05, 1, 1.05, 1.15, 0.7];

export const DRINKS = {
  hot: { name: 'ホットコーヒー', icon: '☕', price: 400, station: 'coffee', make: 1.6, w: 40 },
  iced: { name: 'アイスコーヒー', icon: '🧊', price: 450, station: 'coffee', make: 1.6, w: 30 },
  latte: { name: 'カフェラテ', icon: '🥛', price: 500, station: 'espresso', make: 2.4, w: 30 },
};

function newMonth(ym) {
  return { ym, sales: 0, material: 0, wasteCups: 0, fee: 0, opening: 0, customers: 0, soldout: 0, angry: 0, lost: 0, days: 0, sold: {} };
}

export function newTruck(name) {
  const s = {
    v: 2, mode: 'truck', name, day: 0,
    cash: TRUCK.capital - TRUCK.opening,
    prep: 20,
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
  const prep = Math.min(s.prep, Math.floor(Math.max(0, s.cash) / TRUCK.kitCost));
  const cost = prep * TRUCK.kitCost;
  s.cash -= cost;
  s.month.material += cost;
  const r = rating(s) ?? 3.5;
  const rf = Math.max(0.4, Math.min(1.3, 0.5 + 0.25 * (r - 2)));
  const n = Math.max(2, Math.round(TRUCK.base * s.awareness * rf * DOW[dowOf(s.day)] * (0.85 + rnd() * 0.3)));
  const times = [];
  for (let i = 0; i < n; i++) {
    const h = pickWeighted(CURVE.map((w, k) => [k, w]));
    times.push(((h + rnd()) / CURVE.length) * 0.97);
  }
  times.sort((a, b) => a - b);
  return { prep, times };
}

export const pickDrink = () => pickWeighted(Object.entries(DRINKS).map(([k, d]) => [k, d.w]));

export function sell(s, id) {
  const p = DRINKS[id].price;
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
  good: ['手早くて気持ちいい', '朝の一杯にちょうどいい', 'また寄ります', 'ラテがおいしかった', 'この値段ならうれしい'],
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
  m.days += 1;
  m.customers += stats.customers;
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
  s.last = { day: s.day, ...stats, scores: undefined, reviews, prep: stats.prep };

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
  const net = m.sales - m.material - m.fee - TRUCK.lease - TRUCK.misc - m.opening;
  const report = {
    ym: m.ym, days: m.days, customers: m.customers, soldout: m.soldout, angry: m.angry, lost: m.lost, sold: m.sold,
    pl: { sales: m.sales, material: m.material, wasteCups: m.wasteCups, waste: m.wasteCups * TRUCK.kitCost, fee: m.fee, lease: TRUCK.lease, misc: TRUCK.misc, opening: m.opening, net },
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
