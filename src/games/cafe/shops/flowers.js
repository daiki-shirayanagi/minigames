// 花の一覧（花屋）。role: 花束の中の役割 / price: 1本の値段 / colors: 特注で選べる色/ season: 特注で使える季節（なければ一年中）
// shop: 店頭の色（なければ colors の先頭）。並んだときに、できるだけ色が重ならないように決めている
// say: 花図鑑のひとこと。採点（custom.js）に使う知識は、ここと custom.js の KNOW に書いたものだけ
export const ROLES = { main: '主役', sub: '脇役', fill: '小花', green: 'グリーン' };
export const TONE = { 赤: 0xe0364a, 桃: 0xff8fb0, 白: 0xfffaf2, 黄: 0xffcf3a, 橙: 0xffa04a, 紫: 0x9a78d6, 青: 0x5b8bf0, 緑: 0x86b096 };
export const FLOWERS = {
  rose: { name: 'バラ', role: 'main', price: 500, colors: ['赤', '桃', '白', '黄'], say: '赤は「あなたを愛しています」。黄色は友情や幸せのほかに、嫉妬の意味もある。茎にトゲがある' },
  gerb: { name: 'ガーベラ', role: 'main', price: 350, colors: ['橙', '桃', '黄'], say: '「希望」「常に前進」。桃色は「感謝」。香りはひかえめ' },
  lily: { name: 'ユリ', role: 'main', price: 800, colors: ['白'], say: '「純粋」。香りが強く、花粉が落ちやすい。猫には毒になる' },
  sun: { name: 'ひまわり', role: 'main', price: 450, colors: ['黄'], season: ['夏'], say: '「あなただけを見つめる」。夏の花' },
  tulip: { name: 'チューリップ', role: 'sub', price: 300, colors: ['桃', '赤', '黄'], shop: 0xffea7a, season: ['冬', '春'], say: '「思いやり」。黄色は「実らぬ恋」。散るときに花首が落ちる。冬から春の花' },
  carn: { name: 'カーネーション', role: 'sub', price: 300, colors: ['桃', '赤', '白'], shop: 0xf25a94, say: '桃色は「感謝」。白は「愛の拒絶」の意味もあり、亡くなった人におくる色' },
  lisi: { name: 'トルコキキョウ', role: 'sub', price: 500, colors: ['白', '紫', '桃'], shop: TONE.紫, say: '「優美」「思いやり」。香りはひかえめ。恩師へのおくりものにも、お供えにも合う' },
  delph: { name: 'デルフィニウム', role: 'sub', price: 450, colors: ['青'], say: '「清明」「高貴」。すっきりした青い花' },
  sweet: { name: 'スイートピー', role: 'sub', price: 250, colors: ['桃'], shop: 0xffb9d2, season: ['冬', '春'], say: '「門出」「優しい思い出」。甘い香りがある。冬から春の花' },
  kasumi: { name: 'かすみ草', role: 'fill', price: 300, colors: ['白'], say: '「感謝」「幸福」。小さな花が、すきまをうめてくれる' },
  stat: { name: 'スターチス', role: 'fill', price: 250, colors: ['紫'], say: '小さな紫の花が、たくさん付く' },
  euca: { name: 'ユーカリ', role: 'green', price: 250, colors: ['緑'], say: '枝もので、長持ちする。花束の土台になるグリーン' },
};
export const shopTone = (f) => FLOWERS[f].shop ?? TONE[FLOWERS[f].colors[0]];
export const BASE = ['rose', 'tulip', 'gerb', 'kasumi', 'euca']; // 最初から仕入れられる花
export const have = (S) => Object.keys(FLOWERS).filter((k) => BASE.includes(k) || S.own[k]);
