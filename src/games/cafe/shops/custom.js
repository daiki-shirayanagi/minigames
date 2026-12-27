// 花屋の特注アレンジ（DOM なし）: 注文を作る・採点する・満点の花束を探す
// 点は知識だけで決まる。操作の速さや運では変わらない。注文は、いまある花で100点が作れると確かめてから出す
//
// 花束 B = { items: [[花, 色, 本数], ...], care: { toge, kafun, hosui }, paper: 包み紙の色 }
import { FLOWERS, have } from './flowers.js';

// 受け取ったお客さんのひとこと。よろこびの段階: 4 満点 / 3 90点〜 / 2 75点〜 / 1 50点〜 / 0 それより下
export const joy = (p) => (p >= 100 ? 4 : p >= 90 ? 3 : p >= 75 ? 2 : p >= 50 ? 1 : 0);
const THANKS = {
  omimai: ['病室が、ぱっと明るくなります！', 'きっと元気になってくれます'], kaiten: ['お店の顔になる花束です！', 'いいお祝いになります'],
  sonae: ['きっと、よろこんでくれています', 'やさしい花を、ありがとうございます'], haha: ['母の笑顔が、目にうかびます！', '「ありがとう」が伝わりそうです'],
  propo: ['勇気が出ました。行ってきます！', 'これなら、気持ちを伝えられそうです'], onshi: ['先生に、胸をはってわたせます！', '感謝の気持ちが、伝わりそうです'],
  tabi: ['最高の門出になります！', '笑顔で見送れそうです'],
};
export const thanks = (q, r) => (r.danger ? 'うちには猫がいて…。この花は、かざれないんです' : joy(r.total) >= 3 ? THANKS[q.scene][4 - joy(r.total)] : ['うーん…。思っていたのと、ちがうかも', 'ありがとう。これにします', 'きれいですね。ありがとう！'][joy(r.total)]);
export const PAPERS = { 桃: 0xf79ab8, 白: 0xfffaf2, 赤: 0xd9303f, 橙: 0xf7a65a, 青: 0x7fa6dc };
export const CARE = { toge: ['🌹', 'トゲ取り', 'バラのトゲを取る'], kafun: ['🧹', '花粉取り', 'おしべの先を取る'], hosui: ['💧', '保水', '茎をぬらして包む'] };
export const MAX_N = 14; // 1つの花束に入る本数
export const VIEWS = { scene: ['場面と相手', 30], wish: ['お客さんの希望', 25], build: ['組み立て', 20], care: ['仕上げ', 10], color: ['配色', 10], money: ['予算', 5] };

// 場面ごとの決まり。ng: 避ける花（理由を返す） / good: 意味が合う花 / paper: 避ける包み紙
const LILY = 'ユリは、香りと花粉が強い';
export const SCENES = {
  omimai: {
    name: 'お見舞い', says: ['入院した母のお見舞いに', '友だちが足をけがして入院したんです。お見舞いに', '祖父のお見舞いに持っていきます'],
    ng: (f, c) => (f === 'lily' ? LILY + 'ので、病室には向かない' : f === 'tulip' ? 'チューリップは花首が落ちるので、お見舞いでは避ける' : c === '赤' ? 'お見舞いでは、赤い花を避ける' : c === '青' || c === '紫' ? '青や紫は、お悔やみの色に見える' : ''),
    good: (f, c) => ['桃', '橙', '黄'].includes(c), miss: '明るい桃・橙・黄の花が入っていない', paper: [],
    know: '香りや花粉の強い花、花首が落ちるチューリップ、赤・青・紫の花、白だけの花束を避ける。明るい桃・橙・黄が合う',
  },
  kaiten: {
    name: '開店祝い', says: ['友人が店を開くんです。開店祝いに', '後輩が食堂を始めました。開店のお祝いに'],
    ng: (f, c) => (c === '赤' ? '赤は火事や赤字を思わせるので、開店祝いでは避ける' : ''),
    good: (f, c) => c === '橙' || f === 'gerb', miss: '開店に合う花（橙の花やガーベラ）がない', paper: ['赤'],
    know: '赤は火事や赤字を思わせるので、花も包み紙も避ける。橙は「発展」、ガーベラは「常に前進」で、開店に合う',
  },
  sonae: {
    name: 'お供え', says: ['祖父の命日なんです。お供えの花を', '祖母のお墓参りに。お供えの花をください'],
    ng: (f, c) => (f === 'rose' ? 'バラはトゲのある花なので、お供えでは避ける' : c === '赤' || c === '橙' ? 'お供えでは、赤と橙の花を避ける' : ''),
    good: (f, c) => c === '白' && FLOWERS[f].role !== 'fill', miss: '主役か脇役に、白い花がない', paper: ['赤', '橙'],
    know: 'トゲのあるバラと、赤と橙の花を避ける。桃や黄など、ほかの色は使ってよい。白い花を中心にまとめる。包み紙も赤と橙を避ける',
  },
  haha: {
    name: '母への感謝', says: ['母に、いつもの感謝を伝えたくて', '母の日におくる花束を。ありがとうの気持ちで'],
    ng: (f, c) => (f === 'carn' && c === '白' ? '白いカーネーションは「愛の拒絶」の意味もあり、亡くなった人におくる色' : ''),
    good: (f, c) => c === '桃' && (f === 'carn' || f === 'gerb'), miss: '「感謝」の花（桃色のカーネーションやガーベラ）がない', paper: [],
    know: '桃色のカーネーションとガーベラは「感謝」。白いカーネーションは避ける。母の日は、亡くなった母をしのんで白いカーネーションを配ったのが始まりで、白は亡くなった母におくる色とされるから。「愛の拒絶」の意味もある',
  },
  propo: {
    name: 'プロポーズ', says: ['今日、プロポーズします。花の本数にも、意味をこめたいんです', '結婚を申しこみます。本数まで意味のある花束を'],
    ng: (f, c) => (f === 'rose' && c === '黄' ? '黄色いバラには「嫉妬」の意味もある' : f === 'tulip' && c === '黄' ? '黄色いチューリップは「実らぬ恋」' : ''),
    good: (f, c, n) => f === 'rose' && c === '赤' && n === 3, miss: '「愛の告白」になる、赤いバラ3本がない', paper: [],
    know: '赤いバラは「あなたを愛しています」。3本で「愛の告白」。黄色いバラ（嫉妬）と黄色いチューリップ（実らぬ恋）は避ける',
  },
  onshi: {
    name: '恩師の退職', says: ['退職する先生に。お世話になったお礼です', '恩師が、この春で退職するんです。上品な花束を'],
    ng: () => '', good: (f) => f === 'lisi', miss: '恩師へのおくりものに合うトルコキキョウがない', paper: [],
    know: 'トルコキキョウは「優美」「思いやり」で、恩師へのおくりものに合う',
  },
  tabi: {
    name: '旅立ち', says: ['遠くの町へ行く友だちに。旅立ちの花を', '娘がひとり暮らしを始めます。門出に花束を'],
    ng: () => '', good: (f) => f === 'sweet' || f === 'gerb', miss: '門出に合う花（スイートピーやガーベラ）がない', paper: [],
    know: 'スイートピーは「門出」、ガーベラは「常に前進」。旅立ちに合う',
  },
};
// どの場面にも関わる知識
export const KNOW = {
  cat: ['猫のいる家', 'ユリは、花粉をなめただけでも猫の命に関わる。猫のいる家には、ぜったいに入れない'],
  scent: ['香りが苦手な人', 'ユリとスイートピーは香りがある。トルコキキョウは香りがひかえめ'],
  count: ['本数', '4本・9本・13本は縁起が悪いとされる'],
  white: ['白だけの花束', 'おくりものを白一色にすると、お供えに見える。ほかの色を足す'],
  build: ['花束の組み立て', '主役は1〜3本。脇役・小花・グリーンをそれぞれ入れると、まとまる'],
  color: ['色の数', 'グリーンをのぞいて、3色までにまとめる'],
  toge: ['バラの下処理', 'バラは、手をけがしないようにトゲを取ってからわたす'],
  kafun: ['ユリの下処理', 'ユリは、服や部屋をよごさないように花粉を取ってからわたす'],
  hosui: ['長い移動', '長く持ち歩くときは、切り口をぬらして包み、水が切れないようにする'],
};
// お客さんの好み。1つの注文に1〜2個
const COL_SAY = { 桃: 'ピンクが好きな人なんです', 橙: 'オレンジ色を入れてほしいです', 黄: '黄色を入れてもらえますか', 白: '白い花が好きなんです', 紫: '紫が好きな人で', 青: '青い花を入れたいです', 赤: '赤が似合う人なんです' };
export const wishText = (w) => (w.c ? `${{ 桃: 'ピンク', 橙: 'オレンジ', 黄: '黄色', 白: '白', 紫: '紫', 青: '青', 赤: '赤' }[w.c]}の花` : w.f ? `${FLOWERS[w.f].name}を入れる` : '香りの強い花は苦手');
const wishSay = (w) => (w.c ? COL_SAY[w.c] : w.f ? `${FLOWERS[w.f].name}は、入れてください` : '香りの強い花は、苦手な人です');
const wishOk = (w, items) => (w.c ? items.some(([, c]) => c === w.c) : w.f ? items.some(([f]) => f === w.f) : !items.some(([f]) => f === 'lily' || f === 'sweet'));
const FAR = ['ここから電車で1時間かかります', '車で2時間の所まで持っていきます'];

export const inSeason = (f, season) => !FLOWERS[f].season || FLOWERS[f].season.includes(season);
export const stock = (S) => have(S).filter((f) => inSeason(f, S.perk?.season || '春')); // 特注に使える花
export const cost = (items) => items.reduce((a, [f, , n]) => a + FLOWERS[f].price * n, 0);
export const count = (items) => items.reduce((a, x) => a + x[2], 0);

// ---------- 採点 ----------
// 返す物: { total, parts: [{ k, name, max, got, why: [文] }], know: [花図鑑に書きこむ項目], danger }
export function score(q, B) {
  const sc = SCENES[q.scene], { items } = B, why = Object.fromEntries(Object.keys(VIEWS).map((k) => [k, []])), got = {};
  const cols = new Set(items.map((x) => x[1]).filter((c) => c !== '緑')), n = count(items), yen = cost(items);
  const has = (f) => items.some((x) => x[0] === f), role = (r) => items.filter((x) => FLOWERS[x[0]].role === r).reduce((a, x) => a + x[2], 0);
  const know = new Set(['s:' + q.scene, ...items.map((x) => 'f:' + x[0])]);
  // 場面と相手
  let a = 30;
  for (const t of new Set(items.map(([f, c]) => sc.ng(f, c)).filter(Boolean))) { a -= 15; why.scene.push(t); }
  if (!items.some(([f, c, m]) => sc.good(f, c, m) && !sc.ng(f, c))) { a -= 10; why.scene.push(sc.miss); }
  if (q.scene !== 'sonae' && cols.size === 1 && cols.has('白')) { a -= 15; why.scene.push('白一色は、お供えに見える'); know.add('white'); }
  if ([4, 9, 13].includes(n)) { a -= 5; why.scene.push(`${n}本は、縁起が悪いとされる`); know.add('count'); }
  got.scene = Math.max(0, a);
  // お客さんの希望
  const bad = q.wish.filter((w) => !wishOk(w, items));
  got.wish = Math.round(25 * (1 - bad.length / q.wish.length));
  for (const w of bad) why.wish.push(w.no ? '香りの強い花が入っている' : `「${wishText(w)}」の希望が、かなっていない`);
  if (q.wish.some((w) => w.no)) know.add('scent');
  // 組み立て
  const b = [[role('main') >= 1 && role('main') <= 3, role('main') ? '主役が多すぎる。1〜3本に' : '主役の花がない'], [role('sub'), '脇役の花がない'], [role('fill'), '小花がない'], [role('green'), 'グリーンがない']];
  got.build = 0; for (const [ok, t] of b) if (ok) got.build += 5; else why.build.push(t);
  know.add('build');
  // 仕上げ
  const need = [[has('rose'), 'toge', 'バラのトゲが残っている'], [has('lily'), 'kafun', 'ユリの花粉が残っている'], [q.far, 'hosui', '長い移動なのに、保水をしていない']].filter((x) => x[0]);
  const miss = need.filter((x) => !B.care[x[1]]);
  got.care = (miss.length ? 0 : 5) + (sc.paper.includes(B.paper) ? 0 : 5);
  for (const x of need) know.add(x[1]);
  for (const x of miss) why.care.push(x[2]);
  if (sc.paper.includes(B.paper)) why.care.push(`${sc.name}に、${B.paper}い包み紙は合わない`.replace('橙い', '橙の'));
  // 配色・予算
  got.color = cols.size <= 3 ? 10 : 0; if (cols.size > 3) { why.color.push(`花の色が${cols.size}色ある。3色までに`); know.add('color'); }
  got.money = yen >= q.budget * 0.8 ? 5 : 0; if (!got.money) why.money.push('予算が余りすぎている。8割以上を使おう');
  let total = Object.values(got).reduce((x, y) => x + y, 0);
  const danger = q.cat && has('lily'); if (q.cat) know.add('cat');
  if (danger) { why.scene.unshift('猫のいる家に、ユリは命に関わるほど危険'); total = Math.min(40, total); }
  return { total, danger, know: [...know], parts: Object.entries(VIEWS).map(([k, [name, max]]) => ({ k, name, max, got: got[k], why: why[k] })) };
}
// 点数 → もらえる金額（予算の何倍か）
export const rate = (p) => (p >= 100 ? 6 : p >= 90 ? 4 : p >= 75 ? 2 : p >= 50 ? 1 : 0.3);
export const reward = (q, p) => Math.round(q.budget * rate(p) / 10) * 10;

// ---------- 満点の花束を探す ----------
const mix = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
export function solve(q, flowers) {
  const sc = SCENES[q.scene], V = (r) => mix(flowers.filter((f) => FLOWERS[f].role === r).flatMap((f) => FLOWERS[f].colors.map((c) => [f, c]))
    .filter(([f, c]) => !sc.ng(f, c) && !(f === 'lily' && q.cat) && !(q.wish.some((w) => w.no) && (f === 'lily' || f === 'sweet'))));
  const paper = Object.keys(PAPERS).find((p) => !sc.paper.includes(p)), care = { toge: true, kafun: true, hosui: true };
  const subs = V('sub'), fills = V('fill'), greens = V('green');
  for (const m of V('main')) for (const s of subs) for (const s2 of [null, ...subs.filter((x) => x !== s)]) for (const f of fills) for (const g of greens) {
    const base = [[...m, 1], [...s, 1], ...(s2 ? [[...s2, 2]] : []), [...f, 1], [...g, 1]];
    if (!q.wish.every((w) => wishOk(w, base))) continue;
    for (const mn of [3, 2, 1]) for (const sn of [3, 2, 4, 1]) for (const fn of [2, 1]) for (const gn of [2, 1]) {
      const items = base.map((x, i) => [x[0], x[1], i === 0 ? mn : i === 1 ? sn : i === base.length - 1 ? gn : i === base.length - 2 ? fn : 2]), y = cost(items);
      if (y > q.budget || y < q.budget * 0.8) continue;
      const B = { items, care, paper }; if (score(q, B).total === 100) return B;
    }
  }
  return null;
}

// ---------- 注文を作る ----------
export function makeOrder(S) {
  const fl = stock(S), pick = (l) => l[Math.floor(Math.random() * l.length)];
  const cols = [...new Set(fl.filter((f) => f !== 'euca').flatMap((f) => FLOWERS[f].colors))];
  for (let i = 0; i < 40; i++) {
    const scene = pick(mix(Object.keys(SCENES)).filter((s) => s !== S.lastScene)), sc = SCENES[scene];
    const wish = [Math.random() < 0.7 ? { c: pick(cols) } : { f: pick(fl.filter((f) => FLOWERS[f].role !== 'green')) }];
    if (Math.random() < 0.3) wish.push({ no: 1 });
    const q = { scene, wish, cat: Math.random() < 0.25 && scene !== 'sonae' && scene !== 'kaiten', far: Math.random() < 0.4, budget: pick([3000, 4000, 5000]) };
    if (!solve(q, fl)) continue;
    S.lastScene = scene;
    q.say = [pick(sc.says), ...wish.map(wishSay), ...(q.cat ? ['家に、猫がいます'] : []), ...(q.far ? [pick(FAR)] : [])];
    return q;
  }
  return null;
}
