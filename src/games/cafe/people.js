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

// 物語の登場人物（決まった見た目）
export const CAST = {
  sota: { name: 'ソウタ', look: { skin: '#fbd3b1', hair: '#3b2a22', style: 'short', top: 'apron', color: '#3d405b', acc: 'cap', capColor: '#e0892f' } },
  nagi: { name: 'ナギ', look: { skin: '#dca57c', hair: '#1f2a3d', style: 'spiky', top: 'apron', color: '#5a3825', acc: 'phones' } },
  koharu: { name: 'コハル', look: { skin: '#ffe3cc', hair: '#c08a4a', style: 'pony', top: 'chef', color: '#ffffff', acc: 'toque' } },
  me: { name: '店長', look: { skin: '#fbd3b1', hair: '#5a3825', style: 'bob', top: 'apron', color: '#c0703a', acc: '' } },
  kaicho: { name: '会長', look: { skin: '#efbf98', hair: '#e4e4e8', style: 'bald', top: 'knit', color: '#5f7a6a', acc: 'glasses', beard: true, elder: true } },
  midori: { name: 'ミドリ', look: { skin: '#fbd3b1', hair: '#2b1d16', style: 'long', top: 'apron', color: '#5f9a5a', acc: 'ribbon' } },
  goro: { name: 'ゴロウ', look: { skin: '#dca57c', hair: '#a9a9b2', style: 'short', top: 'chef', color: '#ffffff', acc: '', beard: true } },
  shiori: { name: 'シオリ', look: { skin: '#ffe3cc', hair: '#1f2a3d', style: 'bun', top: 'knit', color: '#6a5a8a', acc: 'glasses' } },
  master: { name: '前のマスター', look: { skin: '#efbf98', hair: '#c9c9cf', style: 'curly', top: 'suit', color: '#7a5a44', acc: 'beret', beretColor: '#3d405b', elder: true } },
  milk: { name: '牛乳店のおばさん', look: { skin: '#ffe3cc', hair: '#8a5530', style: 'curly', top: 'apron', color: '#5b8bd9', acc: '' } },
  yao: { name: '八百屋の大将', look: { skin: '#bd8158', hair: '#2b1d16', style: 'short', top: 'apron', color: '#4f8a3a', acc: 'cap', capColor: '#4f8a3a' } },
  clock: { name: '時計店のご主人', look: { skin: '#efbf98', hair: '#a9a9b2', style: 'short', top: 'suit', color: '#3d405b', acc: 'glasses', elder: true } },
  bike: { name: '自転車店の姉さん', look: { skin: '#dca57c', hair: '#a8442f', style: 'pony', top: 'tee', color: '#2f9a95', acc: 'cap', capColor: '#f2cc3f' } },
  photo: { name: '写真館の先生', look: { skin: '#fbd3b1', hair: '#5a3825', style: 'curly', top: 'suit', color: '#8a3a4a', acc: 'beret', beretColor: '#8a3a4a' } },
  bath: { name: '銭湯の番台さん', look: { skin: '#fbd3b1', hair: '#c9c9cf', style: 'bun', top: 'knit', color: '#5b8bd9', acc: '', elder: true } },
  kid: { name: '近所の子', look: { skin: '#ffe3cc', hair: '#5a3825', style: 'spiky', top: 'hoodie', color: '#f2cc8f', acc: '', kid: true } },
};
// お店を育てる画面のスタッフの絵（育てる物の id → 見た目）
export const STAFF_LOOK = { hall: CAST.sota.look, dripStaff: CAST.nagi.look, patissier: CAST.koharu.look };
