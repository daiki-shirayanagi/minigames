// 本屋「会話の手がかり」: 話を聞くほど、好みが分かる。棚からいちばん合う1冊を選んで渡す
import * as C from './core.js';
const { has, lv, ops } = C;

export const GENRE = { adv: ['🗺️', '冒険'], mys: ['🔍', 'なぞとき'], love: ['💌', '恋'], life: ['🍵', '暮らし'], fan: ['🐉', 'ふしぎ'], nat: ['🌿', '自然'] };
export const MOOD = { fun: ['😄', '笑える'], cry: ['💧', '泣ける'], thr: ['⚡', 'どきどき'], calm: ['🌙', 'ほっとする'] };
export const LEN = { s: ['薄い', '短い'], l: ['厚い', '長い'] };
// [題名, ジャンル, 気分, 長さ, ひとこと]
export const BOOKS = [
  ['夜明けの帆船', 'adv', 'thr', 'l', '地図にない島をめざす、嵐つづきの航海記'],
  ['まいごの郵便犬', 'adv', 'fun', 's', '手紙を届けたいのに、道をまちがえてばかり'],
  ['消えた七本目の鍵', 'mys', 'thr', 'l', '屋敷の客は七人。鍵は六本しかない'],
  ['猫は見ていた、寝ていた', 'mys', 'fun', 's', '名探偵の猫は、だいじな所で必ず寝ている'],
  ['駅のベンチで', 'love', 'cry', 's', '毎朝となりに座る人の、名前だけ知らない'],
  ['百年目のラブレター', 'love', 'cry', 'l', '祖母の箱から出てきた、宛名のない手紙'],
  ['ことこと豆の本', 'life', 'calm', 's', '豆を煮るあいだに読む、台所の随筆'],
  ['となりの傘屋さん', 'life', 'fun', 'l', '雨の日だけ開く店の、にぎやかな一年'],
  ['月を編むひと', 'fan', 'calm', 's', '眠れない町に、月あかりのマフラーを'],
  ['竜の歯みがき係', 'fan', 'fun', 'l', '城でいちばん勇気のいる仕事'],
  ['森のねむり方', 'nat', 'calm', 'l', '木々はどうやって冬を越すのか'],
  ['しずくの旅', 'nat', 'cry', 's', '雨つぶが海へ帰るまでの、短いお話'],
  // 2段目
  ['砂漠の図書館', 'adv', 'calm', 'l', 'らくだの背に本を積んで、村から村へ'],
  ['さよなら、ぼくの飛行船', 'adv', 'cry', 's', '最後の飛行に、弟を乗せていく'],
  ['時計塔の証言', 'mys', 'cry', 'l', '止まった針が、二十年前の約束を語る'],
  ['恋は三分間', 'love', 'fun', 's', 'カップ麺ができるまでに告白する男'],
  ['闇の森の契約', 'fan', 'thr', 'l', '名前を取られた少女が、森の王に挑む'],
  ['オオカミの夜', 'nat', 'thr', 's', '雪原の群れを追った、写真家の一晩'],
  // 3段目
  ['深海エレベーター', 'adv', 'thr', 's', 'ボタンは「下」しかない'],
  ['静かな犯人', 'mys', 'calm', 's', '謎はとける。でも、だれも責めない'],
  ['花火が終わったら', 'love', 'thr', 'l', '夏の夜、二人は逃げることにした'],
  ['母のレシピ帳', 'life', 'cry', 's', '最後の頁だけ、分量が書いていない'],
  ['雲の上の学校', 'fan', 'cry', 'l', '卒業すると、地上のことを忘れてしまう'],
  ['虫たちの大運動会', 'nat', 'fun', 's', '一等賞は、まさかのダンゴムシ'],
].map(([title, g, m, l, note], i) => ({ i, title, g, m, l, note, color: [0xc0483a, 0x3f6fa8, 0x4f8a5a, 0xd99a3a, 0x7d5aa8, 0x2f7f86][i % 6] }));
const SAY = {
  g: {
    adv: ['知らない場所へ行ってみたくて', '地図を見るのが好きなんです', '最近どこにも出かけていなくてね'],
    mys: ['考えごとをするのが好きなの', '最後にあっと言わされたい', 'クロスワードは全部といてしまって'],
    love: ['友だちが結婚してね。ちょっとうらやましくて', '胸がきゅっとするのを、ひさしぶりに', '手紙を書きたい相手がいるんです'],
    life: ['毎日のごはんを、少し楽しくしたくて', 'ふつうの人の、ふつうの話が好き', '引っこしたばかりで、部屋がまだ落ち着かないの'],
    fan: ['この世にないものを見たいんだ', '子どものころ、竜を信じていてね', '現実は、ちょっとお休みしたくて'],
    nat: ['庭に来る鳥の名前が気になって', '山歩きが好きだったの', '土や雨のにおいがする本はある？'],
  },
  m: {
    fun: ['くすっとできるのがいいな', '落ちこんでいる友だちに貸したくて', '電車で吹き出しても後悔しません'],
    cry: ['思いきり泣いて、すっきりしたいの', 'ハンカチは持ってきました', 'じーんとくるのを頼むよ'],
    thr: ['手に汗にぎるやつを！', '眠気がふっとぶ本がほしい', '続きが気になって困るくらいのを'],
    calm: ['寝る前に、少しずつ読みたくて', 'お茶を飲みながら、のんびりと', '心がざわざわしているので、静かなのを'],
  },
  l: {
    s: ['読むのは通勤のあいだだけ', '本を読むのは、ひさしぶりで', 'かばんが小さいんです'],
    l: ['長い休みに入るんです', 'すぐ読み終わると、さみしくて', '読みごたえがあるほど、うれしい'],
  },
};
const books = (S) => BOOKS.slice(0, 12 + 6 * lv(S, 'shelf'));
const fit = (b, w) => (b.g === w.g ? 2 : 0) + (b.m === w.m ? 2 : 0) + (b.l === w.l ? 1 : 0);
export const bestOf = (S, w) => books(S).slice().sort((a, b) => fit(b, w) - fit(a, w))[0];
export const hearts = (S, b, w) => { const f = fit(b, w), m = fit(bestOf(S, w), w); return f >= m ? 3 : f >= m - 1 ? 2 : f >= 2 ? 1 : 0; };
const bi = (id) => (id?.startsWith('book:') ? +id.slice(5) : -1);

const D = {
  id: 'book', name: '本屋', sign: '栞堂', icon: '📚', color: '#4f8a5a', wall: 0xdfe3cf,
  think: 'お客さんをタップすると、話の続きが聞ける。手がかりから1冊を選ぼう',
  how: ['お客さんの言葉を読む。タップすると、続きを話してくれる（3つまで）', '本の表紙には、ジャンルと気分のしるし。厚い本は長い', '本をタップすると、あらすじが読める', 'いちばん合う1冊をお客さんへ。ぴったりなら♥3つ'],
  SHOP: [
    { id: 'seat3', icon: '🪑', cat: 'お店', name: '立ち読みの場所', cost: 64000, after: [], desc: '3人まで待ってもらえる' },
    { id: 'shelf', icon: '📚', cat: '本', name: '本棚を増やす', cost: 70000, after: [], max: 2, grow: 1.7, desc: '本が6冊増える。ぴったりの1冊が見つかりやすくなる' },
    { id: 'lamp', icon: '💡', cat: '道具', name: '読書灯', cost: 77000, after: [], desc: '本を選ぶあいだ、お客さんが長く待ってくれる' },
    { id: 'pop', icon: '🏷️', cat: '道具', name: '手書きのPOP', cost: 96000, after: ['shelf'], desc: '話から分かったことに合う本が光る' },
    { id: 'cover', icon: '📔', cat: '道具', name: 'ブックカバー', cost: 83000, after: [], desc: '本が少し高く売れる' },
    { id: 'seat4', icon: '🪑', cat: 'お店', name: '奥のソファ', cost: 109000, after: ['seat3'], desc: '4人まで待ってもらえる' },
    { id: 'staff', icon: '', look: 'sota', cat: 'スタッフ', name: 'ソウタの聞き役', cost: 128000, after: [], desc: 'お客さんの話を、ソウタが先に聞いておいてくれる' },
    C.DECO,
  ],
  core: ['shelf', 'pop', 'cover', 'staff'],
  st: () => ({ ear: 0 }),
  seats: (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2),
  gap: (S) => 20 / (1 + 0.12 * C.level(D, S) + Math.min(0.6, S.served / 350)),
  patience: (S) => 70 * (has(S, 'lamp') ? 1.35 : 1),
  want(S) {
    // 棚にある本から1冊を思い浮かべて、好みを作る（ぴったりの本が必ずある）
    const bs = books(S), b = bs[Math.floor(Math.random() * bs.length)], w = { g: b.g, m: b.m, l: b.l };
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const order = Math.random() < 0.5 ? ['g', 'm', 'l'] : Math.random() < 0.5 ? ['m', 'g', 'l'] : ['l', 'm', 'g'];
    return { want: w, say: order.map((k) => [k, pick(SAY[k][w[k]])]), heard: 1 };
  },
  tick(S, dt, emit) {
    if (has(S, 'staff') && (S.st.ear += dt) > 1.5) { S.st.ear = 0; const c = C.byUrgency(S).find((c) => c.heard < 3); if (c) { c.heard++; emit('done'); } }
  },
  deliver() {},
  canDrag: (S, src) => bi(src) >= 0,
  act(S, src, tgt, emit) {
    const { no, yes } = ops(emit), b = BOOKS[bi(src)], c = C.custOf(S, tgt);
    if (!b) return no();
    if (!c) return no('お客さんへ渡そう');
    return yes(() => {
      const h = hearts(S, b, c.want);
      c.hearts = h; c.got.push(b.i); C.count(S, 'book');
      C.pay(S, c, emit, ([500, 750, 1050, 1400][h] + (b.l === 'l' ? 200 : 0)) * (has(S, 'cover') ? 1.15 : 1), h / 3, h === 3);
    }, 'give');
  },
  tap(S, id, emit) {
    const c = C.custOf(S, id); if (c) { if (c.heard >= 3) return { ok: false, msg: 'もう全部話してくれたよ' }; c.heard++; emit('tap'); return { ok: true }; }
    const b = BOOKS[bi(id)]; return b ? { ok: true, card: b } : null;
  },
  carry: (S, src) => src,
  // 分かっている手がかりに合うか（POP）
  match: (c, b) => c.say.slice(0, c.heard).every(([k]) => b[k] === c.want[k]),
  view(S) {
    const bs = books(S), rows = Math.ceil(bs.length / 6), cs = C.active(S), z0 = rows > 3 ? -1.0 : rows > 2 ? -0.75 : -0.45, dz = rows > 3 ? 0.88 : rows > 2 ? 1.0 : 1.3;
    return bs.map((b, i) => ({ id: 'book:' + b.i, k: 'book:' + b.i, x: -1.9 + ((i % 6) + 0.5) * (4.1 / 6), z: z0 + Math.floor(i / 6) * dz, s: rows > 3 ? 0.92 : 1.05, src: true, tap: true, sub: GENRE[b.g][0] + MOOD[b.m][0], lz: rows > 3 ? 0.34 : 0.42, hot: has(S, 'pop') && cs.some((c) => c.heard >= 2 && D.match(c, b)) }));
  },
  advise(S) {
    for (const c of C.byUrgency(S)) { if (c.heard < 3) return { tap: 'cust:' + c.id }; return { from: 'book:' + bestOf(S, c.want).i, to: 'cust:' + c.id }; }
    return null;
  },
};
export default D;
