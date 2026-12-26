// キャラバンすごろくの物語・マス・進行のルール。DOM / 物理に依存しないので Node でも回せる。
//
//   1周が1章。ゴールのミニゲームに勝つと章が終わり、その章の大宝石（ビッグジュエル）が台に現れる。
//   左の台へのメダルとジュエルの補充、ビッグジュエルの出現は、ここと jewels.js が返す supply だけで起きる。
//
//   さいころは、メダルが盤面のチャッカーを通ると1回分たまる（engine.js）。
//
// マス: coins 払い出し / dice さいころの追加 / push ボーナスプッシュ（連チャンがあるので、いつも1回。表示は BP） / jewels 左の台へのジュエル（ごほうびのジュエルはいつも1個。多いとプッシュなしで台からあふれる） / game ミニゲーム
import { tilt } from './balance.js';

export const GAMES = {
  cups: { name: '水がめ当て', rule: '宝石が入った水がめを目で追って、選ぼう' },
  stop: { name: '月の門', rule: '光が金色の所に来たら止めよう。真ん中なら大成功' },
  rub: { name: 'ランプみがき', rule: '時間内にランプを連打して、精霊を呼び出そう' },
  race: { name: 'らくだレース', rule: 'メダルを賭けて、1着のらくだを当てよう', coin: true },
  cards: { name: '盗賊のカード', rule: 'メダルを賭けて、次のカードが上か下かを当てよう', coin: true },
};
export const STAKES = [5, 10, 20];
export const CAMELS = [
  { name: 'クー', color: '#ffb400' },
  { name: 'サハル', color: '#ff2f9a' },
  { name: 'ドゥー', color: '#13b5b1' },
  { name: 'ジン', color: '#8f6bff' },
];

// ミニゲームの難しさ。遊ぶたびに変わり、吐き出し率が低い時はやさしく、高い時はむずかしくなりやすい（balance.js の tilt）。
// 月の門（stop）はゴールだけで遊び、難しさは変えない
const LEVELS = [
  { name: 'やさしい', w: 25, g: 1, coins: 3 }, // coins: クリアした時に左の台へ足すメダル。むずかしいほど多い
  { name: 'ふつう', w: 40, coins: 4 },
  { name: 'むずかしい', w: 25, g: -0.5, coins: 6 },
  { name: '激ムズ', w: 10, g: -1, coins: 8 },
];
// 難しさごとの遊び方。同じ難しさに複数ある時は、どれかひとつになる。label: 画面に出す、ふだんとの違い
//   cups  jars 水がめの数 / swaps 入れかえる回数 / ms 1回の速さ / sec 選ぶ時間
//   rub   goal みがく回数 / sec 制限時間 / fade 1秒ごとにゲージが減る回数
//   race  odds 倍率 / w 勝ちやすさ
//   cards from, to 最初のカードの範囲 / rate 当たるごとの倍率 / wins 続けられる回数
const cups = { jars: 3, swaps: 5, ms: 370, sec: 10 }, rub = { goal: 20, sec: 6, fade: 0 };
const race = { odds: [2, 3, 4], w: [45, 32, 23] }, four = { odds: [2, 3, 4, 6], w: [38, 27, 20, 15] };
const cards = { from: 6, to: 8, rate: 2, wins: 3 };
const VARIANTS = {
  cups: [
    [{ ...cups, swaps: 4, ms: 460, label: 'ゆっくり' }],
    [cups],
    [{ ...cups, swaps: 6, ms: 270, label: 'スピードアップ' }, { ...cups, jars: 4, label: '水がめ4つ' }, { ...cups, swaps: 6, ms: 330, sec: 3, label: '時間が短い' }],
    [{ ...cups, jars: 4, swaps: 8, ms: 270, label: '水がめ4つ・スピードアップ' }, { ...cups, jars: 5, swaps: 7, ms: 320, label: '水がめ5つ' }],
  ],
  rub: [
    [{ ...rub, goal: 15, label: 'よごれが少ない' }],
    [rub],
    [{ ...rub, sec: 4.5, label: '時間が短い' }, { ...rub, goal: 27, label: 'がんこなよごれ' }, { ...rub, fade: 1.3, label: 'すぐくもるランプ' }],
    [{ ...rub, goal: 27, sec: 5, label: 'がんこなよごれ・時間が短い' }, { ...rub, sec: 4.5, fade: 1.3, label: 'すぐくもるランプ・時間が短い' }],
  ],
  race: [
    [{ ...race, odds: [2, 4, 6], label: '倍率アップ' }, { ...race, odds: [3, 4, 5], label: '倍率アップ' }],
    [race],
    [{ ...four, label: '4頭で勝負' }, { ...race, odds: [2, 2, 3], label: '倍率ダウン' }],
    [{ ...four, odds: [2, 2, 3, 5], label: '4頭で勝負・倍率ダウン' }],
  ],
  cards: [
    [{ ...cards, from: 4, to: 10, label: '読みやすいカード' }, { ...cards, rate: 2.5, wins: 2, label: '倍率アップ' }],
    [cards],
    [{ ...cards, from: 7, to: 7, label: '必ず7から' }, { ...cards, rate: 1.5, label: '倍率ダウン' }],
    [{ ...cards, from: 7, to: 7, rate: 1.5, label: '必ず7から・倍率ダウン' }],
  ],
};
// 今回の遊び方を決める。ゴールは1段むずかしくする
export function pickPlay(sq, luck = 0, rng = Math.random) {
  if (!VARIANTS[sq.game]) return null;
  const level = Math.min(LEVELS.length - 1, pick(tilt(LEVELS, luck), rng) + (sq.goal ? 1 : 0));
  const list = VARIANTS[sq.game][level], v = list[Math.floor(rng() * list.length)];
  // メダルを賭けるゲームは腕前で決まらないので、難しさの名前は出さず、違いだけを出す
  return { ...v, level, label: [!GAMES[sq.game].coin && LEVELS[level].name, v.label].filter(Boolean).join('・') };
}

export const CHAPTERS = [
  {
    title: '砂の海', scene: 'dunes', gem: 'topaz',
    intro: [
      'ある夜、空から星がひとつ残らず消えた。',
      '商人見習いのライラは、古いランプから出てきた精霊ザフィに頼まれる。「三つの大宝石を集めて、空の宮殿へ返しておくれ」',
      '相棒のらくだ、クーと一緒に出発だ。まずは砂の海にねむるトパーズを探そう。',
    ],
    outro: ['月の門が開き、砂の中からトパーズが浮かび上がった！', '東の空に、最初の星がともる。'],
    squares: [
      { text: '旅立ちの町' },
      { coins: 3, text: '市場のおばさんが、せんべつをくれた' },
      { dice: 1, text: '占い師が、さいころを分けてくれた' },
      { game: 'rub', text: '砂に半分うまったランプを見つけた' },
      { coins: 5, text: '砂丘のてっぺんで、落とし物の財布を届けた' },
      { coins: 3, text: '日よけの布を売ったら、よく売れた' },
      { jewels: 1, text: '砂の中で何かが光っている' },
      { push: 1, text: '追い風だ！ 砂丘をいっきにすべり降りる' },
      { jewels: 1, text: 'サボテンの花の中に、宝石がひとつ' },
      { game: 'race', text: '遊牧民のレース大会に出くわした' },
      { game: 'cards', text: 'たき火を囲む隊商が、カード遊びに誘ってきた' },
      { push: 1, text: '砂つむじに乗って、ひとっ飛び！' },
      { coins: 5, text: '迷子の子らくだを送り届けて、お礼をもらった' },
      { jewels: 1, text: '流れ星のかけらを拾った' },
      { coins: 5, text: '砂に埋もれた荷車を、みんなで掘り出した' },
      { game: 'cups', text: '水売りが、にやりと笑って勝負をもちかけてきた' },
      { jewels: 1, text: 'クーが砂を掘ると、宝石が出てきた' },
      { dice: 1, text: '隊商の子どもと、さいころを交換した' },
      { push: 1, text: 'ザフィが大きなくしゃみ！ 突風が吹いた' },
      { coins: 10, text: '古い井戸の底に、メダルの山' },
      { coins: 5, text: '月あかりの市で、買い物のおつりが多かった' },
      { game: 'rub', text: '砂嵐の跡から、もうひとつランプが顔を出した' },
      { jewels: 1, text: 'クーがなにかにおどろいて、宝石をけとばした' },
      { goal: true, coins: 30, game: 'stop', text: '砂に立つ月の門。月の光がそろう一瞬をねらえ' },
    ],
  },
  {
    title: 'まぼろしの泉', scene: 'oasis', gem: 'sapphire',
    intro: ['地図の次のしるしは、夜にだけ現れる泉。', '「泉の底のサファイアは、心のきれいな者にしか見えないよ」と、ザフィ。クーは水が飲みたいだけのようだ。'],
    outro: ['泉の精がほほえみ、水の底からサファイアを差し出した。', '南の空に星がもどり、水面いっぱいに映った。'],
    squares: [
      { text: '泉へ続く道' },
      { jewels: 1, text: '夜つゆが宝石に変わった' },
      { dice: 1, text: 'かえるの楽士が、さいころをくれた' },
      { coins: 5, text: 'やしの実を割ったら、メダルが出てきた' },
      { game: 'race', text: '水辺まで競走だと、旅の少年が言い出した' },
      { push: 1, text: '丸木舟で、滝をすべり降りる！' },
      { game: 'cups', text: '橋のたもとの水売りが、水がめの中を当ててみろと言う' },
      { coins: 5, text: '旅の楽団と歌って、おひねりをもらった' },
      { jewels: 1, text: '貝がらを開けると、宝石が入っていた' },
      { game: 'cards', text: '木かげで、あやしい男がカードを切っている' },
      { coins: 6, text: '釣り人を手伝って、分け前をもらった' },
      { dice: 1, text: '水面に浮かぶ、ふしぎなさいころを拾った' },
      { push: 1, text: 'クーが水音に気づいて走り出した！' },
      { game: 'cups', text: '泉の番人が、水がめをずらりと並べた' },
      { coins: 5, text: '水草の間に、メダルが沈んでいた' },
      { jewels: 1, text: 'ほたるの群れが、宝石の場所を教えてくれた' },
      { game: 'rub', text: 'こけむしたランプが、水辺で光っている' },
      { jewels: 1, text: '大きな魚が、宝石をくわえてきた' },
      { coins: 10, text: '沈んだ舟の中に宝箱があった' },
      { push: 1, text: '泉の水があふれて、流される！' },
      { coins: 5, text: '迷った渡り鳥を、群れに帰してあげた' },
      { jewels: 1, text: 'ぬれた砂の上に、宝石が打ち上げられていた' },
      { coins: 6, text: '水くみを手伝って、お礼をもらった' },
      { goal: true, coins: 35, game: 'rub', text: '泉のほとりの銀のランプ。みがいて泉の精を呼ぼう' },
    ],
  },
  {
    title: '盗賊の谷', scene: 'canyon', gem: 'topaz',
    intro: ['最後の大宝石は、もうひとつのトパーズ。盗賊の頭ガラムの手の中だ。', '「返してほしけりゃ、おれさまに勝ってみな」谷じゅうに笑い声がひびく。'],
    outro: ['「ちぇっ、おれさまの負けだ。持っていきな」', 'ガラムは照れくさそうに、トパーズを投げてよこした。西の空に星がもどる。'],
    squares: [
      { text: '谷の入口' },
      { game: 'cards', text: '見張りの盗賊が、カードで勝負しろと言う' },
      { dice: 1, text: '盗賊のポケットから、さいころが落ちた' },
      { coins: 5, text: '落とし穴！ 底に誰かのへそくりがあった' },
      { game: 'cups', text: '仕掛けとびらの前に、水がめが並ぶ。鍵の宝石はどれかの中' },
      { push: 1, text: 'トロッコが動き出した！ つかまれ！' },
      { jewels: 1, text: '盗賊の荷車から宝石がこぼれている' },
      { game: 'rub', text: 'ザフィがランプの中でねてしまった。起こそう' },
      { coins: 5, text: 'やまびこに道を聞いたら、メダルが返ってきた' },
      { push: 1, text: '大岩が転がってきた！ 走れ！' },
      { coins: 6, text: '盗賊の忘れた弁当箱に、メダルが入っていた' },
      { jewels: 1, text: '岩の割れ目が、赤く光っている' },
      { coins: 8, text: '盗賊の子どもに読み書きを教えて、お礼をもらった' },
      { game: 'race', text: '盗賊たちの、らくだレースにまぎれこんだ' },
      { dice: 1, text: '見張りがいねむり。さいころを借りていこう' },
      { push: 1, text: 'つり橋が切れる！ 飛びこえろ！' },
      { game: 'cups', text: 'かくれ家の番人が、水がめを並べて待っていた' },
      { coins: 6, text: '盗賊のねこを、木から下ろしてあげた' },
      { jewels: 1, text: '秘密の宝物庫を見つけた' },
      { coins: 15, text: 'ガラムの部屋の前に、メダルが積んである' },
      { jewels: 1, text: '盗賊があわててにげて、宝石を落としていった' },
      { game: 'race', text: 'ガラムの手下と、最後のらくだ勝負' },
      { coins: 8, text: '古い見張り台に、忘れられた金貨袋があった' },
      { goal: true, coins: 40, game: 'cups', text: 'ガラムの早わざ勝負。トパーズのかめを見やぶれ' },
    ],
  },
  {
    title: '空の宮殿', scene: 'palace', gem: 'ruby',
    intro: ['三つの大宝石がかがやき、雲の上への道が開いた。', '空の宮殿の星の炉に宝石を返せば、夜空は元どおり。「長い旅だったね」と、ザフィが少しさみしそうに言う。'],
    outro: ['星の炉に火がともり、空いっぱいに星があふれ出した！', '炎の中から、まっ赤なルビーが生まれた。空の宮殿からのお礼だ。', '「ありがとう、ライラ。きみの旅の話は、星座になって残るよ」', 'クーが、次の道のほうへ鼻を向けている。旅はまだ続きそうだ。'],
    squares: [
      { text: '雲のきざはし' },
      { jewels: 1, text: '雲をちぎると、中から宝石が出てきた' },
      { dice: 1, text: '雷さまが、さいころを落としていった' },
      { game: 'cards', text: '雲の関所の番人が、カードで勝てば通すと言う' },
      { coins: 6, text: '雲の郵便屋を手伝って、お礼をもらった' },
      { push: 1, text: 'ほうき星のしっぽに、つかまった！' },
      { coins: 8, text: '雲の上の茶屋で、福引きに当たった' },
      { push: 1, text: 'じゅうたんが、全速力で飛び出した！' },
      { jewels: 1, text: '雨つぶが、宝石になって降ってきた' },
      { game: 'race', text: '天馬ならぬ、天らくだのレースが始まる' },
      { game: 'rub', text: '雲の間で、金色のランプがねむっている' },
      { coins: 6, text: '虹の橋の通行料を、まけてもらった' },
      { jewels: 1, text: '星の子どもたちが、宝石を分けてくれた' },
      { game: 'cups', text: '宮殿の門番は、いたずら好きの双子' },
      { dice: 1, text: '星座の双子が、さいころで遊んでいた' },
      { coins: 15, text: '王さまの間で、旅のほうびをもらった' },
      { jewels: 1, text: '宮殿の庭で、宝石の花がさいていた' },
      { jewels: 1, text: '天の川の岸に、宝石が流れ着いていた' },
      { game: 'cards', text: '月の女王が、カードのお相手をお望みだ' },
      { push: 1, text: '星の風が、背中を押してくれる' },
      { coins: 8, text: '三日月をみがいて、おだちんをもらった' },
      { coins: 10, text: '星くずを集めたら、メダルに変わった' },
      { coins: 10, text: '宮殿の楽師に、旅の歌を教えてあげた' },
      { goal: true, coins: 60, game: 'stop', text: '星の炉の前。三つの光が重なる時に、宝石を返そう' },
    ],
  },
];
export const LAST = 23; // ゴールのマス
// マスが少なかった頃の位置を、同じできごとのマスに直す。squares: 保存した時のマスの数（記録がないのは12マスの頃）
const ADDED = { 12: [2, 5, 8, 10], 16: [1, 3, 5, 7, 9, 11, 13, 14] }; // この番号のマスの後ろに、1つずつ足した
export function currentPos(pos, squares) {
  for (const n of [12, 16]) if (n >= squares) pos += ADDED[n].filter((i) => pos > i).length;
  return pos;
}
export const squareAt = (p) => CHAPTERS[p.chapter].squares[p.pos];
// 全体マップに書く、マスの名前
export const squareName = (s) => (s.goal ? 'ゴール' : s.game ? GAMES[s.game].name : s.push ? 'プッシュ' : s.dice ? `さいころ+${s.dice}` : s.jewels ? 'ジュエル' : s.coins ? `メダル${s.coins}枚` : 'スタート');
export const squareLabel = (s) => (s.goal ? '👑' : s.game ? (GAMES[s.game].coin ? '💰' : '🎮') : s.push ? 'BP' : s.dice ? `🎲${s.dice}` : s.jewels ? '💎' : s.coins ?? '🏠');

// さいころの6つの面。0 は進まず、何も起きない
const DICE = [{ step: 0, w: 2, g: -1 }, { step: 1, w: 2 }, { step: 2, w: 1, g: 0.5 }, { step: 3, w: 1, g: 1 }]; // w: その目の面の数 / g: 吐き出し率の補正で、出やすさがどちらへ動くか（balance.js の tilt）
export const FACES = DICE.flatMap((d) => Array(d.w).fill(d.step));
// さいころは20回分までためておける
export const DICE_MAX = 20;
export function pick(list, rng = Math.random) {
  let r = rng() * list.reduce((a, c) => a + c.w, 0);
  for (let i = 0; i < list.length; i++) if ((r -= list[i].w) < 0) return i;
  return list.length - 1;
}

// さいころを振った結果。p はまだ変えない（途中で閉じても、次に同じ所から振り直せるように）
export function planTrip(p, luck = 0, rng = Math.random) {
  const { step } = DICE[pick(tilt(DICE, luck), rng)], to = Math.min(LAST, p.pos + step);
  const square = CHAPTERS[p.chapter].squares[to];
  return { chapter: p.chapter, from: p.pos, to, step, square, play: pickPlay(square, luck, rng), intro: !p.seen };
}

export const noSupply = () => ({ jewels: 0, coins: 0, bigs: [] });
// 左の台に足すものの説明
export const supplyText = (s) => `左の台に ジュエル${s.jewels}個${s.coins ? `＋メダル${s.coins}枚` : ''}`;
export const outcome = () => ({ coins: 0, push: 0, dice: 0, wide: 0, tower: 0, title: '', sub: '', big: false, supply: noSupply() });

// 旅の結果を p に反映し、払い出す内容を返す。r: ミニゲームの結果 { clear, great, skip }
export function settleTrip(p, trip, r = {}) {
  const out = outcome(), sq = trip.square;
  p.pos = trip.to; p.seen = true;
  if (!trip.step) return out;
  if (sq.goal) {
    if (!r.clear) { p.pos = LAST - 1; out.title = 'あと一歩…'; out.sub = 'もう一度ゴールに挑戦しよう'; return out; }
    const ch = CHAPTERS[p.chapter];
    out.big = true; out.title = `第${p.chapter + 1}章 クリア!`; out.coins = sq.coins;
    out.sub = `メダル${out.coins}枚 ＋ ビッグジュエル`;
    out.supply = { jewels: 1, coins: 6, bigs: [ch.gem] };
    p.pos = 0; p.seen = false; p.chapter = (p.chapter + 1) % CHAPTERS.length;
    if (p.chapter === 0) p.tours++;
    return out;
  }
  if (sq.game) {
    if (!r.clear) { out.title = r.skip ? '先を急いだ' : 'ざんねん…'; return out; }
    out.title = r.great ? '大成功!' : 'クリア!'; out.big = !!r.great;
    out.supply = { jewels: 1, coins: LEVELS[trip.play.level].coins, bigs: r.great ? ['any'] : [] };
    out.sub = r.great ? `ビッグジュエル出現 ／ ${supplyText(out.supply)}` : supplyText(out.supply);
  } else if (sq.jewels) {
    out.supply = { jewels: sq.jewels, coins: 3, bigs: [] };
    out.title = 'ジュエル獲得!'; out.sub = supplyText(out.supply);
  } else if (sq.dice) {
    out.dice = sq.dice; out.title = `さいころ +${sq.dice}`;
  } else if (sq.push) {
    out.push = sq.push; out.title = 'BONUS PUSH!'; out.supply.jewels = 1;
  } else if (sq.coins) {
    out.coins = sq.coins; out.title = `+${out.coins} 枚`;
  }
  return out;
}
