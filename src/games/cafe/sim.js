// ほそぼそ珈琲：お金と在庫と客足の計算（描画に依存しない）
import {
  START_CAPITAL, START_DATE, CLOSED_DOW, PROPERTIES, propById, LOAN_RATE, LOAN_MONTHS, MISC_MONTHLY,
  DEPRECIATION_MONTHS, INGREDIENTS, MENU, FOOD_RATE,
} from './data.js';

export const SAVE_KEY = 'cafe-save';
export const RECORDS_KEY = 'cafe-records';

const DAY_MS = 86400000;
export const dateOf = (d) => new Date(START_DATE + d * DAY_MS);
export const ymOf = (d) => { const t = dateOf(d); return t.getUTCFullYear() * 12 + t.getUTCMonth(); };
export const fmtDate = (d) => { const t = dateOf(d); return `${t.getUTCFullYear()}年${t.getUTCMonth() + 1}月${t.getUTCDate()}日`; };
export const fmtYm = (ym) => `${Math.floor(ym / 12)}年${(ym % 12) + 1}月`;
export const dowOf = (d) => dateOf(d).getUTCDay();
export const yen = (v) => `${Math.round(v) < 0 ? '-' : ''}¥${Math.abs(Math.round(v)).toLocaleString('ja-JP')}`;
export const man = (v) => {
  const r = Math.round(v / 1000) / 10;
  return `${r.toLocaleString('ja-JP', { maximumFractionDigits: 1 })}万円`;
};

export function openingCash(prop, loan) {
  return START_CAPITAL + loan - prop.rent * prop.depositMonths - prop.fitout - prop.rent;
}

function newMonth(ym) {
  return {
    ym, sales: 0, cogs: 0, waste: 0, opening: 0, purchases: 0,
    customers: 0, parties: 0, angry: 0, lost: 0, days: 0, sold: {},
  };
}

export function newGame({ name, propId, loan }) {
  const prop = propById(propId);
  const deposit = prop.rent * prop.depositMonths;
  const s = {
    v: 1, name, propId, loanInit: loan, day: 0,
    cash: openingCash(prop, loan),
    loan: { balance: loan, monthly: Math.ceil(loan / LOAN_MONTHS) },
    deposit,
    fixtures: { cost: prop.fitout, book: prop.fitout },
    inv: Object.fromEntries(Object.keys(INGREDIENTS).map((k) => [k, []])), // [{q, life, cost}]
    targets: Object.fromEntries(Object.entries(INGREDIENTS).map(([k, g]) => [k, g.def])),
    menu: Object.fromEntries(Object.keys(MENU).map((k) => [k, true])),
    awareness: 0.3,
    scores: [],
    reviews: [],
    month: newMonth(ymOf(0)),
    history: [],
    last: null, // 前の営業日の結果
    totals: { sales: 0, customers: 0, days: 0 },
    best: 0,
  };
  s.month.opening = prop.rent; // 仲介手数料（開業費）
  return s;
}

export const prop = (s) => propById(s.propId);
export const stockOf = (s, k) => s.inv[k].reduce((a, l) => a + l.q, 0);
export const invValue = (s) => Object.entries(s.inv).reduce((a, [k, ls]) => a + ls.reduce((b, l) => b + l.q * INGREDIENTS[k].price, 0), 0);

// ★（直近40組の満足度の平均）。口コミがまだ少ないうちは 3.5 扱い
export function rating(s) {
  if (s.scores.length < 5) return null;
  const avg = s.scores.reduce((a, b) => a + b, 0) / s.scores.length;
  return Math.max(1, Math.min(5, 1 + avg / 25));
}

// 開店前に足りない分を発注（今日の朝に届く）。現金が足りなければ買える分だけ
export function purchasePlan(s) {
  const out = {};
  for (const [k, g] of Object.entries(INGREDIENTS)) {
    const need = Math.max(0, s.targets[k] - stockOf(s, k));
    const packs = Math.ceil(need / g.pack);
    out[k] = { qty: packs * g.pack, cost: packs * g.pack * g.price };
  }
  return out;
}

const rnd = Math.random;
function pickWeighted(entries) {
  const tot = entries.reduce((a, e) => a + e[1], 0);
  let r = rnd() * tot;
  for (const e of entries) { if ((r -= e[1]) <= 0) return e[0]; }
  return entries[entries.length - 1][0];
}

// 開店：仕入れと今日の来店予定をつくる
export function openDay(s) {
  const p = prop(s);
  const plan = purchasePlan(s);
  for (const [k, { qty, cost }] of Object.entries(plan)) {
    if (!qty) continue;
    const g = INGREDIENTS[k];
    let q = qty, c = cost;
    if (c > s.cash) { q = Math.floor(Math.max(0, s.cash) / (g.pack * g.price)) * g.pack; c = q * g.price; }
    if (!q) continue;
    s.cash -= c;
    s.month.purchases += c;
    s.inv[k].push({ q, life: g.life });
  }
  const r = rating(s) ?? 3.5;
  const rf = Math.max(0.35, Math.min(1.35, 0.5 + 0.25 * (r - 2)));
  const n = Math.max(1, Math.round(p.base * s.awareness * rf * p.dow[dowOf(s.day)] * (0.8 + rnd() * 0.4)));
  const curve = p.curve.map((w, i) => [i, w]);
  const arrivals = [];
  for (let i = 0; i < n; i++) {
    const h = pickWeighted(curve);
    const t = (h + rnd()) / p.curve.length * 0.96;
    const size = pickWeighted(p.sizes.map((w, j) => [j + 1, w]));
    arrivals.push({ t, size });
  }
  arrivals.sort((a, b) => a.t - b.t);
  return { arrivals };
}

export function canMake(s, id) {
  if (!s.menu[id]) return false;
  for (const [k, q] of Object.entries(MENU[id].recipe)) if (stockOf(s, k) < q) return false;
  return true;
}

// 材料を古い順に使う。原価は売上原価へ
export function consume(s, id) {
  if (!canMake(s, id)) return false;
  const m = MENU[id];
  for (const [k, q] of Object.entries(m.recipe)) {
    let need = q;
    for (const l of s.inv[k]) {
      const use = Math.min(l.q, need);
      l.q -= use; need -= use;
      if (!need) break;
    }
    s.inv[k] = s.inv[k].filter((l) => l.q > 0);
    s.month.cogs += q * INGREDIENTS[k].price;
  }
  s.month.cogs += m.misc;
  s.cash -= m.misc;
  return true;
}

// 1人分の注文を決める。返り値 { items, penalty, reasons }
export function pickOrder(s) {
  const items = [], reasons = [];
  let penalty = 0;
  const drinks = Object.entries(MENU).filter(([, m]) => m.kind === 'drink');
  const want = pickWeighted(drinks.map(([k, m]) => [k, m.w]));
  let drink = null;
  if (canMake(s, want)) drink = want;
  else {
    const alt = drinks.filter(([k]) => canMake(s, k));
    if (alt.length) {
      drink = pickWeighted(alt.map(([k, m]) => [k, m.w]));
      if (s.menu[want]) { penalty += 15; reasons.push('soldout'); }
    } else { penalty += 30; reasons.push('nodrink'); }
  }
  if (drink && consume(s, drink)) items.push(drink);
  if (rnd() < FOOD_RATE) {
    const foods = Object.entries(MENU).filter(([, m]) => m.kind === 'food');
    const f = pickWeighted(foods.map(([k, m]) => [k, m.w]));
    if (canMake(s, f)) { consume(s, f); items.push(f); }
    else if (s.menu[f]) { penalty += 10; reasons.push('foodout'); }
  }
  return { items, penalty, reasons };
}

export function sell(s, amount, items) {
  s.cash += amount;
  s.month.sales += amount;
  s.totals.sales += amount;
  for (const id of items) s.month.sold[id] = (s.month.sold[id] || 0) + 1;
}

const REVIEW = {
  ignored: ['席に着いてもずっと放っておかれた', '注文を取りに来ない。帰りました'],
  nofood: ['注文したのに全然出てこない', '待ちくたびれて帰った'],
  slowOrder: ['注文を取りに来るまでが長い', '店員さんを呼ぶのに気をつかう'],
  slowFood: ['出てくるのが遅い', 'コーヒー1杯にこんなに待つとは'],
  slowPay: ['会計で待たされた', 'レジに誰もいない'],
  soldout: ['飲みたかったものが売り切れ', '品切れが多い'],
  foodout: ['ケーキもトーストも売り切れだった', 'フードが品切れ'],
  nodrink: ['コーヒー屋なのにコーヒーがない', '何も頼めなかった'],
  good: ['落ち着ける店。また来ます', 'さっと出てきて気持ちいい', '近くにあってうれしい', 'のんびりできた', 'ちょうどいい感じの店'],
  ok: ['ふつうのカフェ', '可もなく不可もなく', 'まあまあ'],
};
export function reviewText(score, reasons) {
  const key = reasons[0];
  if (key && REVIEW[key] && (score < 70 || rnd() < 0.5)) return REVIEW[key][Math.floor(rnd() * REVIEW[key].length)];
  const pool = score >= 72 ? REVIEW.good : REVIEW.ok;
  return pool[Math.floor(rnd() * pool.length)];
}

function expire(s) {
  let w = 0;
  for (const [k, ls] of Object.entries(s.inv)) {
    for (const l of ls) l.life -= 1;
    for (const l of ls) if (l.life <= 0) w += l.q * INGREDIENTS[k].price;
    s.inv[k] = ls.filter((l) => l.life > 0);
  }
  s.month.waste += w;
  return w;
}

// 1日の締め。stats = { sales, customers, parties, angry, lost, scores:[{score, reasons}] }
// 返り値: { reviews, closedDays, months: [月次の締め] }
export function closeDay(s, stats) {
  const p = prop(s);
  const m = s.month;
  m.days += 1;
  m.customers += stats.customers;
  m.parties += stats.parties;
  m.angry += stats.angry;
  m.lost += stats.lost;
  s.totals.customers += stats.customers;
  s.totals.days += 1;
  const reviews = [];
  for (const { score, reasons } of stats.scores) {
    s.scores.push(score);
    if (rnd() < 0.4 || score < 40) reviews.push({ stars: Math.max(1, Math.min(5, Math.round(1 + score / 25))), text: reviewText(score, reasons) });
  }
  s.scores = s.scores.slice(-40);
  s.reviews = [...reviews, ...s.reviews].slice(0, 12);
  s.awareness = Math.min(1, s.awareness + (0.01 + stats.customers * 0.0012) * p.aware);
  s.last = { day: s.day, sales: stats.sales, customers: stats.customers, parties: stats.parties, angry: stats.angry, lost: stats.lost, reviews };

  const months = [];
  let closedDays = 0, waste = 0;
  // 次の営業日まで進める（定休日も日持ちは減る）
  do {
    waste += expire(s);
    const prevYm = ymOf(s.day);
    s.day += 1;
    if (ymOf(s.day) !== prevYm) {
      months.push(closeMonth(s));
      if (s.over) break;
    }
    if (dowOf(s.day) === CLOSED_DOW) closedDays++;
  } while (dowOf(s.day) === CLOSED_DOW);
  s.last.waste = waste;
  return { reviews, closedDays, months };
}

// 月末：家賃・光熱費・返済を払い、損益計算書と貸借対照表をつくる
export function closeMonth(s) {
  const p = prop(s);
  const m = s.month;
  const rent = p.rent;
  const utilities = Math.round(p.utilities * (0.75 + 0.25 * Math.min(1, m.days / 26)) + m.customers * 6);
  const misc = MISC_MONTHLY;
  const interest = Math.round(s.loan.balance * LOAN_RATE / 12);
  const principal = Math.min(s.loan.monthly, s.loan.balance);
  const dep = Math.min(s.fixtures.book, Math.round(s.fixtures.cost / DEPRECIATION_MONTHS));
  s.cash -= rent + utilities + misc + interest + principal;
  s.loan.balance -= principal;
  s.fixtures.book -= dep;
  const gross = m.sales - m.cogs - m.waste;
  const sga = rent + utilities + misc + m.opening + dep;
  const op = gross - sga;
  const net = op - interest;
  const inv = invValue(s);
  const assets = s.cash + inv + s.deposit + s.fixtures.book;
  const report = {
    ym: m.ym, days: m.days, customers: m.customers, parties: m.parties, angry: m.angry, lost: m.lost, sold: m.sold,
    pl: { sales: m.sales, cogs: m.cogs, waste: m.waste, gross, rent, utilities, misc, opening: m.opening, dep, sga, op, interest, net },
    bs: {
      cash: s.cash, inv, deposit: s.deposit, fixtures: s.fixtures.book, assets,
      loan: s.loan.balance, capital: START_CAPITAL, retained: assets - s.loan.balance - START_CAPITAL,
    },
    cf: { principal },
  };
  s.history.push(report);
  s.best = Math.max(s.best, m.sales);
  s.month = newMonth(ymOf(s.day));
  if (s.cash < 0) s.over = { reason: 'bankrupt', day: s.day };
  return report;
}

// 経営の記録に残す1行
export function makeRecord(s, reason) {
  const p = prop(s);
  const months = s.history.length + (s.month.days ? 1 : 0);
  const days = s.day;
  return {
    name: s.name, prop: p.name, area: p.area, reason,
    opened: fmtDate(0), closed: fmtDate(s.day), days, months,
    totalSales: s.totals.sales, customers: s.totals.customers, bestMonth: s.best,
    cash: s.cash, loan: s.loan.balance, at: Date.now(),
  };
}

export const durationText = (days) => {
  const y = Math.floor(days / 365), mo = Math.floor((days % 365) / 30.4), d = Math.round(days - y * 365 - mo * 30.4);
  if (y) return `${y}年${mo}か月`;
  if (mo) return `${mo}か月`;
  return `${Math.max(1, d)}日`;
};

export { PROPERTIES };
