// 思い出: 店ごとの「初めて」や節目を、その日・お客さん・内容ごと記録する（DOM なし）。文は memoryText.js、エンドロールは Roll.svelte
//
// 記録は店の S.mem に入る: { ks: [種類], late: [種類], shop, day 通りの日数, clock, look, want?, sp?, B?, ... }
// 1人のお客さんで2つそろったら、1つの記録に ks を2つ入れる
// S.memLate: 記録を始める前から遊んでいた店。本当の「初めて」が過ぎているかもしれないので、過ぎていたら late に入れて「初めて」と呼ばない

// was: 記録を始める前に、もう起きていたか（いまの1回は数え終わっている）。書いていない物は、過ぎていたら記録しない
const RULES = {
  first: { on: (S) => S.served === 1 },
  n100: { on: (S) => S.served === 100 },
  big: { shop: 'cafe', on: (S, c) => c.big, was: () => true },
  refill: { shop: 'cafe', on: (S, c) => c.again, was: (S) => S.servedBy.refill > 1 },
  hot: { shop: 'bakery', on: (S, c) => c.hot === c.want.length, was: (S) => S.love > 1 },
  sp1: { shop: 'flower', on: (S, c, x) => !!x.B, was: (S) => S.servedBy.custom > 1 },
  sp100: { shop: 'flower', on: (S, c, x) => x.total >= 100, was: (S, c, x) => x.best >= 100 },
  setm: { shop: 'grill', on: (S, c) => c.want.some((k) => k === 'bread' || k === 'coffee'), was: (S) => S.servedBy.setm > 1 },
  stew: { shop: 'grill', on: (S, c) => c.want.includes('stew'), was: (S, c) => S.servedBy.stew > c.want.filter((k) => k === 'stew').length },
  fit: { shop: 'book', on: (S, c) => c.hearts === 3, was: (S) => S.love > 1 },
};
const has = (S, k) => S.mem.some((m) => m.ks.includes(k));
const copy = (o) => JSON.parse(JSON.stringify(o));
const add = (S, ks, late, x) => S.mem.push({ ks, late, shop: S.id, day: S.perk.day ?? null, ...copy(x) });

// お会計のとき。x: 花屋の特注だけの物 { B 花束, total 点, best これまでの最高点, yen, thanks }
export function served(S, c, x = {}) {
  if (S.practice || S.finale || !S.mem) return;
  const ks = Object.keys(RULES).filter((k) => (!RULES[k].shop || RULES[k].shop === S.id) && !has(S, k) && RULES[k].on(S, c, x));
  if (!ks.length) return;
  const late = S.memLate ? ks.filter((k) => RULES[k].was?.(S, c, x)) : [];
  const { best, ...gift } = x;
  add(S, ks, late, { clock: Math.floor(S.clock), look: c.look, want: c.order || c.want, ...(c.say ? { say: c.say, got: c.got } : {}), ...(c.sp ? { sp: c.sp } : {}), ...gift });
}

// 閉店のとき。days: この店で働いた日数。いちばん売れた日は、記録が変わるたびに新しい日へ替える
export function closed(S, days) {
  if (!S.mem) return;
  const d = S.dayStats, ks = [];
  if (S.id === 'bakery' && d.waste === 0 && d.served >= 15 && !has(S, 'sold')) ks.push('sold');
  if (days >= 3 && d.sales > 0 && d.sales >= S.best) {
    for (const m of S.mem) m.ks = m.ks.filter((k) => k !== 'best');
    S.mem = S.mem.filter((m) => m.ks.length); ks.push('best');
  }
  if (ks.length) add(S, ks, S.memLate ? ks.filter((k) => k === 'sold') : [], { sales: d.sales, served: d.served });
}

// 前の版の保存に、記録の場所を作る
export function fix(S, day) {
  if (!S.mem) { S.mem = []; S.memLate = S.served > 0; }
  if (S.perk) S.perk.day ??= day; // 営業の途中で保存したデータ
}
// 全部の店の思い出を、日付の順に
export const memories = (W) => Object.values(W.shops).flatMap((S) => S?.mem || []).sort((a, b) => a.day - b.day || (a.clock ?? 1440) - (b.clock ?? 1440));
