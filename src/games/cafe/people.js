// ひだまりカフェの人物: 見た目（look）の組み合わせを作る。絵は Person.svelte
const SKIN = ['#ffe3cc', '#fbd3b1', '#efbf98', '#dca57c', '#bd8158', '#8f5c3c'];
const HAIR = ['#2b1d16', '#3b2a22', '#5a3825', '#8a5530', '#c08a4a', '#e6c27a', '#1f2a3d', '#a8442f'];
const GRAY = ['#c9c9cf', '#e4e4e8', '#a9a9b2'];
const TOP = ['#5b8bd9', '#e07a5f', '#81b29a', '#f2cc8f', '#9d7bd8', '#3d405b', '#e9a1b8', '#5fb3b3', '#d95d5d', '#7a8f4a'];
const STYLES = ['short', 'short', 'bob', 'long', 'spiky', 'bun', 'pony', 'curly'];
const TOPS = ['tee', 'shirt', 'hoodie', 'suit', 'knit'];
const ACC = ['', '', '', '', 'glasses', 'glasses', 'beret', 'cap', 'phones', 'ribbon'];

// 決まった種から同じ見た目を作れるように（古いセーブのお客さん用）
export function seeded(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];

export function makeLook(r = Math.random) {
  const elder = r() < 0.14;
  let style = elder ? pick(r, ['bald', 'bun', 'short', 'curly']) : pick(r, STYLES);
  const acc = elder ? pick(r, ['glasses', 'glasses', '', 'beret']) : pick(r, ACC);
  return {
    skin: pick(r, SKIN),
    hair: elder ? pick(r, GRAY) : pick(r, HAIR),
    style,
    top: pick(r, TOPS),
    color: pick(r, TOP),
    acc: acc === 'ribbon' && !['long', 'bob', 'pony', 'bun'].includes(style) ? 'glasses' : acc,
    beard: ['short', 'spiky', 'bald', 'curly'].includes(style) && r() < 0.22,
    elder,
  };
}

// スタッフは決まった見た目
export const STAFF_LOOK = {
  hall: { skin: '#fbd3b1', hair: '#3b2a22', style: 'short', top: 'apron', color: '#3d405b', acc: 'cap', capColor: '#e0892f' },
  dripStaff: { skin: '#dca57c', hair: '#1f2a3d', style: 'spiky', top: 'apron', color: '#5a3825', acc: 'phones' },
  patissier: { skin: '#ffe3cc', hair: '#c08a4a', style: 'pony', top: 'chef', color: '#ffffff', acc: 'toque' },
  barista: { skin: '#efbf98', hair: '#5a3825', style: 'bob', top: 'apron', color: '#2b1d16', acc: 'beret', beretColor: '#a8442f' },
};
