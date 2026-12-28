// 思い出の文（エンドロールとアルバム）。記録の中身は memory.js
import { MENU as CAFE } from './engine.js';
import { SHOP_OF, DEFS } from './story.js';
import { FLOWERS } from './shops/flowers.js';
import { SCENES, wishText } from './shops/custom.js';
import { BOOKS } from './shops/book.js';

// [初めてのとき, 記録を始める前にも起きていたかもしれないとき]
const TITLE = {
  first: ['最初のお客さん'], n100: ['100人目のお客さん'], best: ['いちばん売れた日'],
  big: ['初めての、たくさんのご注文', 'たくさんのご注文'], refill: ['初めてのおかわり', '本のとなりで、おかわり'],
  hot: ['初めて、ぜんぶ焼きたてで', 'ぜんぶ焼きたてで'], sold: ['初めて、パンが売り切れた日', 'パンが売り切れた日'],
  sp1: ['初めての特注', '特注の花束'], sp100: ['初めての100点', '100点の花束'],
  setm: ['初めてのセット', 'セットのご注文'], stew: ['初めてのシチュー', '親父の代からの鍋のシチュー'],
  fit: ['初めての、ぴったりの1冊', 'ぴったりの1冊'],
};
// 1つの記録に2つあるときに、先に見せる順
const ORDER = ['sp100', 'fit', 'hot', 'stew', 'setm', 'refill', 'big', 'sold', 'best', 'n100', 'first', 'sp1'];
export const titles = (m) => ORDER.filter((k) => m.ks.includes(k) && !(k === 'sp1' && m.ks.includes('sp100') && m.late.includes('sp1'))).map((k) => TITLE[k][m.late.includes(k) ? 1 : 0]);
const yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
const time = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const OLD = { bread: 'パン', coffee: 'コーヒー' }; // なくしたメニュー。前の版の思い出にだけ残っている（setm も）
const nameOf = (shop, k) => (shop === 'cafe' ? CAFE : DEFS[shop].menu)[k]?.name || OLD[k];
function listOf(m) { const n = {}; for (const k of m.want) n[k] = (n[k] || 0) + 1; return Object.entries(n).map(([k, x]) => nameOf(m.shop, k) + (x > 1 ? ` ${x}つ` : '')).join('、'); }

// { titles, icon, when, quote お客さんの言葉, body 内容, thanks 受け取ったときの言葉 }
export function tellOf(m) {
  const o = SHOP_OF[m.shop], r = { titles: titles(m), icon: o.icon, when: `${o.name}・${m.day == null ? '' : `${m.day}日目`}${m.clock == null ? '' : ` ${time(m.clock)}`}`, quote: [], body: [], thanks: '' };
  if (m.sales != null) r.body.push(`お客さん ${m.served}人、売上 ${yen(m.sales)}`);
  else if (m.sp) {
    r.quote.push(m.sp.say[0]);
    r.body.push(`${SCENES[m.sp.scene].name}の花束・${m.total}点`);
    r.body.push(`希望: ${[...m.sp.wish.map(wishText), ...(m.sp.cat ? ['猫がいる家'] : [])].join('、')}`);
    r.body.push(m.B.items.map(([f, c, n]) => `${FLOWERS[f].name}${c === '緑' ? '' : `（${c}）`}${n}本`).join('、'));
    r.thanks = m.thanks;
  } else if (m.shop === 'book') { r.quote.push(...m.say.map((x) => x[1])); r.body.push(`わたした本『${BOOKS[m.got.at(-1)].title}』`); } else r.body.push(`ご注文: ${listOf(m)}`);
  return r;
}
