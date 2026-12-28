// 練習モード: 本番の店の写しで、作りたい物を1つずつ試す（DOM なし）。本番の状態（W）は読むだけで変えない
// お客さんは1人。時計は止まり、待ち時間も減らない。スタッフは休みで、機械と道具はいまの店と同じ
import * as Cafe from './engine.js';
import * as C from './shops/core.js';
import { DEFS, perkOf } from './story.js';
import { makeLook } from './people.js';
import { COOK } from './shops/grill.js';
import { FLOWERS, MIX, mixes, shelfKinds } from './shops/flower.js';
import { makeOrder } from './shops/custom.js';

const PAT = 1e9; // 帰らないお客さん

// 練習できる物 [{ k, name }]。注文が毎回変わる本屋は1つだけ
export function drills(S) {
  if (S.id === 'cafe') return Cafe.menuOf(S).map((k) => ({ k, name: Cafe.MENU[k].name }));
  if (S.id === 'flower') return [{ k: 'single', name: '単品の花' }, ...mixes(S).map((k) => ({ k, name: MIX[k].name })), { k: 'sp', name: '特注アレンジ' }];
  if (S.id === 'book') return [{ k: 'any', name: '本選び' }];
  const M = DEFS[S.id].menu, first = Object.keys(M)[0];
  const l = Object.keys(M).filter((k) => k === first || S.own[k]).map((k) => ({ k, name: M[k].name }));
  if (S.id === 'grill' && S.own.set) l.push({ k: 'set', name: 'セット' });
  return l;
}
const flowerWant = (S, k) => {
  if (k === 'sp') { const sp = makeOrder(S); if (sp) return { want: [], sp }; }
  const l = shelfKinds(S).filter((f) => FLOWERS[f].role === 'main');
  return { want: [MIX[k] ? k : l[Math.floor(Math.random() * l.length)]], hot: 0 };
};
const wantOf = (S, k) => (S.id === 'flower' ? flowerWant(S, k) : S.id === 'bakery' ? { want: [k], hot: 0 } : S.id === 'grill' ? { want: k === 'set' ? ['hamb', 'bread', 'coffee'] : [k], q: 0 } : DEFS[S.id].want(S));

// 練習用の店を作る。cid: お客さんの番号（やり直すたびに変えて、新しい人にする）
export function practiceState(W, id, k, cid = 1) {
  const R = W.shops[id], cafe = id === 'cafe', perk = { ...perkOf(W), refill: false };
  const S = cafe ? Cafe.newState(perk) : C.newShop(DEFS[id], perk);
  const staff = (cafe ? Cafe.SHOP : DEFS[id].SHOP).filter((x) => x.cat === 'スタッフ').map((x) => x.id);
  S.own = Object.fromEntries(Object.entries(R.own).filter(([x]) => !staff.includes(x)));
  if (R.know) S.know = { ...R.know }; // 花図鑑
  const l = drills(S);
  S.practice = l.some((x) => x.k === k) ? k : l[0].k;
  S.cid = cid + 1;
  const c = { id: cid, slot: 0, look: makeLook(), got: [], coming: [], pat: PAT, patMax: PAT, leave: 0, mood: '' };
  // 新しい4店は、1日目の2人目までは時計が進まない（core.js の tick）。それをそのまま使い、つぎのお客さんも来ないようにする
  if (cafe) { S.served = 9; S.day = 2; S.seen = Cafe.menuOf(S); Cafe.fixState(S); S.cust = [{ ...c, order: [S.practice] }]; }
  else { S.nextIn = Infinity; S.seenHow = R.seenHow; S.cust = [{ ...c, ...wantOf(S, S.practice) }]; }
  return S;
}

// ---------- お手本の文 ----------
const base = (id) => (id || '').split(':')[0];
const at = (id) => +id.split(':')[1];
const SAY = {
  bakery: {
    'flour>board': '小麦粉を、こね台へ', 'pin>board': 'めん棒を、台の上で持ったままにしてこねる', 'board>proof': 'こねた生地を、かごへ',
    'an>proof': 'かごの生地に、あんをのせる', 'butter>proof': 'かごの生地に、バターをのせる', 'cookie>proof': 'かごの生地に、クッキー生地をのせる',
    'proof>oven': 'ふくらんだ生地を、窯へ', 'oven>rack': '焼けたパンを、こげる前に棚へ', 'oven>wagon': '焼けたパンを、ワゴンへ', 'wagon>rack': 'ワゴンのパンを、棚へ', 'rack>cust': '棚のパンを、お客さんへ',
    'proof>trash': 'ふくらみすぎた生地は、ゴミ箱へ', 'oven>trash': 'こげたパンは、ゴミ箱へ',
  },
  grill: {
    'spat>meat': 'へらを、肉用の台の上で持ったままにしてこねる', 'tap>bowl': 'ボウルをタップして、卵を割る', 'knife>board': '包丁を、まな板の上で持ったままにして切る', 'whisk>bowl': '泡立て器を、ボウルの上で持ったままにして混ぜる', 'patty>pan': 'こねたタネを、フライパンへ', 'egg>pan': '卵液を、フライパンへ', 'beef>pot': '牛肉を、鍋に入れて炒める', 'sauce>pot': '水とルーを、鍋へ', 'tap>pot': '鍋をタップして、かき混ぜる', 'veg>pan': '切った野菜を、フライパンへ',
    'noodle>boil': 'パスタを、ゆで鍋へ', 'boil>pan': 'ゆでたての麺を、野菜のフライパンへ', 'boil>trash': 'のびた麺は、ゴミ箱へ', 'veg>pot': '切った野菜も、鍋に入れて炒める', 'tap>dirty': '食べ終わったお皿を、タップで流しへ下げる', 'sponge>sink': 'スポンジを、流しの上で持ったままにして洗う',
    'plates>slot': 'お皿を、台へ', 'veg>slot': 'お皿のハンバーグに、野菜をそえる', 'pot>slot': 'シチューを、お皿へよそう',
    'pan>slot': '焼けた料理を、お皿へ', 'pan>trash': 'こげた料理は、ゴミ箱へ', 'slot>cust': 'できた料理を、お客さんへ', 'slot>trash': '注文とちがう料理は、ゴミ箱へ',
    'bread>cust': 'パンを、お客さんへ', 'coffee>cust': 'コーヒーを、お客さんへ', 'tap>knob': 'つまみをタップして、弱火にする',
  },
  flower: {
    'tap>cust': 'お客さんをタップして、相談を聞く', 'scis>board': 'はさみを、台の上で持ったままにして茎を切る', 'board>vat': '切れた花を、水揚げのおけへ', 'vat>f': '水を吸った花を、同じ花のバケツへ',
    'f>slot': 'バケツの花を、束ねる台へ', 'paper>slot': 'そろったら、包み紙をかける', 'slot>b': '包んだブーケを、棚へ', 'f>cust': 'バケツの花を、お客さんへ', 'b>cust': '棚のブーケを、お客さんへ', 'slot>cust': 'できたブーケを、お客さんへ',
  },
  book: { 'tap>cust': 'お客さんをタップして、話の続きを聞く', 'book>cust': '話に合う本を、お客さんへ' },
};
// a: advise() の結果。null は待つところ
export function tell(S, a) {
  if (!S.cust.some((c) => !c.leave)) return 'できあがり！';
  if (S.id === 'cafe') return cafeTell(S, a);
  if (!a) return waitText(S);
  if (S.id === 'grill') {
    const p = S.st.pan[at(a.tap || a.to)], o = base(a.tap || a.to) === 'pan';
    if (base(a.tap) === 'knob' && p.c >= 1) return 'つまみをタップして、火を止める';
    if (a.tap && o) return p.f ? 'フライパンをタップして、ケチャップライスを器へうつす' : `フライパンをタップして、${COOK[p.k].flip}`;
    if (base(a.from) === 'pan' && S.st.pan[at(a.from)].k === 'omu' && base(a.to) === 'slot') return '焼けた卵を、お皿のケチャップライスにのせる';
    if (a.from === 'rice') return base(a.to) === 'slot' ? 'ケチャップライスを、お皿に盛る' : '野菜のフライパンに、ごはんを足す';
  }
  if (S.id === 'flower' && base(a.tap) === 'f') return `${FLOWERS[a.tap.slice(2)].name}のバケツをタップして、仕入れる`;
  return SAY[S.id][a.tap ? 'tap>' + base(a.tap) : base(a.from) + '>' + base(a.to)] || '';
}
function waitText(S) {
  const st = S.st;
  if (S.fly.length) return '配膳の呼びりんが、お客さんへ運んでくれる';
  if (S.id === 'bakery') return st.oven.some((o) => o.k) ? '焼けるまで待つ' : st.proof.some((p) => p.on) ? 'まるくふくらむまで待つ' : st.board.on ? 'ミキサーがこねてくれるのを待つ' : '';
  if (S.id === 'grill') return st.pan.some((p) => p.k) ? '焼けるまで待つ' : st.pot.s ? (st.pot.step > 1 ? '野菜に火が通るまで待つ' : 'お肉に焼き色がつくまで待つ') : st.boil.on ? 'ゆであがるまで待つ' : st.pot.t ? '煮こめるまで待つ' : '';
  if (S.id === 'flower') return st.vat.some((v) => v.k) ? '花が水を吸うまで待つ' : st.slot.some((s) => s.f.length) ? '包めるまで待つ' : '';
  return '';
}
function cafeTell(S, a) {
  const L = Cafe.LABEL;
  if (!a) return S.st.dripper.step === 'bloom' ? '粉がふくらむまで待つ' : 'できあがるまで待つ';
  const slot = (id) => S.slots[at(id)];
  const from = base(a.from) === 'slot' ? Cafe.ITEM_NAME[slot(a.from)] || 'カップ' : { case: 'ショーケースのケーキ', toaster: '焼けたトースト' }[a.from] || L[a.from];
  const VES = { cup: 'カップ', glass: 'グラス', glassIce: '氷のグラス' };
  if (a.hold) return a.from === 'kettle' ? `ケトルを、ドリッパーの上で持ったままにして${S.st.dripper.step === 'pour' ? 'たっぷり注ぐ' : '少し注ぐ'}` : `サーバーを、${VES[slot(a.to)] || 'カップ'}の上で持ったままにして注ぐ`;
  const s = base(a.to) === 'slot' ? slot(a.to) : null;
  const to = a.to === 'slots' || a.to === 'counter' ? '受け渡し台' : base(a.to) === 'cust' ? 'お客さん' : base(a.to) === 'slot' ? (s ? VES[s] || Cafe.ITEM_NAME[s] || '台のカップ' : '受け渡し台') : a.to === 'espresso' ? 'エスプレッソマシン' : L[a.to];
  return a.to === 'trash' ? `${from}を、ゴミ箱へ捨てる` : `${from}を、${to}へ`;
}
