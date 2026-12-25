// キャラバンすごろくの物語・マス・進行のルール。DOM / 物理に依存しないので Node でも回せる。
//
//   1周が1章。ゴールのミニゲームに勝つと章が終わり、その章の大宝石（ビッグジュエル）が台に現れる。
//   左の台へのメダルとジュエルの補充、ビッグジュエルの出現は、ここと jewels.js が返す supply だけで起きる。
//
// マス: coins 払い出し / push ボーナスプッシュ（連チャンがあるので、いつも1回。表示は BP） / jewels 左の台へのジュエル（ごほうびのジュエルはいつも1個。多いとプッシュなしで台からあふれる） / game ミニゲーム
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
  { name: 'クー', color: '#ffb400', odds: 2, w: 45 },
  { name: 'サハル', color: '#ff2f9a', odds: 3, w: 32 },
  { name: 'ドゥー', color: '#13b5b1', odds: 4, w: 23 },
];

export const CHAPTERS = [
  {
    title: '砂の海', scene: 'dunes', gem: 'topaz',
    intro: [
      'ある夜、空から星がひとつ残らず消えた。',
      '商人見習いのライラは、古いランプから出てきた精霊ザフィに頼まれる。「三つの大宝石を、空の宮殿へ返しておくれ」',
      '相棒のらくだ、クーと一緒に出発だ。まずは砂の海にねむるトパーズを探そう。',
    ],
    outro: ['月の門が開き、砂の中からトパーズが浮かび上がった！', '東の空に、最初の星がともる。'],
    squares: [
      { text: '旅立ちの町' },
      { coins: 5, text: '市場のおばさんが、せんべつをくれた' },
      { game: 'rub', text: '砂に半分うまったランプを見つけた' },
      { coins: 8, text: '砂丘のてっぺんで、落とし物の財布を届けた' },
      { jewels: 1, text: '砂の中で何かが光っている' },
      { push: 1, text: '追い風だ！ 砂丘をいっきにすべり降りる' },
      { game: 'race', text: '遊牧民のレース大会に出くわした' },
      { game: 'cards', text: 'たき火を囲む隊商が、カード遊びに誘ってきた' },
      { coins: 10, text: '迷子の子らくだを送り届けて、お礼をもらった' },
      { jewels: 1, text: '流れ星のかけらを拾った' },
      { game: 'cups', text: '水売りが、にやりと笑って勝負をもちかけてきた' },
      { jewels: 1, text: 'クーが砂を掘ると、宝石が出てきた' },
      { push: 1, text: 'ザフィが大きなくしゃみ！ 突風が吹いた' },
      { coins: 20, text: '古い井戸の底に、メダルの山' },
      { game: 'rub', text: '砂嵐の跡から、もうひとつランプが顔を出した' },
      { goal: true, coins: 50, game: 'stop', text: '砂に立つ月の門。月の光がそろう一瞬をねらえ' },
    ],
  },
  {
    title: 'まぼろしの泉', scene: 'oasis', gem: 'sapphire',
    intro: ['地図の次のしるしは、夜にだけ現れる泉。', '「泉の底のサファイアは、心のきれいな者にしか見えないよ」と、ザフィ。クーは水が飲みたいだけのようだ。'],
    outro: ['泉の精がほほえみ、水の底からサファイアを差し出した。', '南の空に星がもどり、水面いっぱいに映った。'],
    squares: [
      { text: '泉へ続く道' },
      { jewels: 1, text: '夜つゆが宝石に変わった' },
      { coins: 8, text: 'やしの実を割ったら、メダルが出てきた' },
      { game: 'race', text: '水辺まで競走だと、旅の少年が言い出した' },
      { game: 'stop', text: '月あかりの橋。光に合わせて渡ろう' },
      { coins: 10, text: '旅の楽団と歌って、おひねりをもらった' },
      { game: 'cards', text: '木かげで、あやしい男がカードを切っている' },
      { coins: 12, text: '釣り人を手伝って、分け前をもらった' },
      { push: 1, text: 'クーが水音に気づいて走り出した！' },
      { game: 'cups', text: '泉の番人が、三つの水がめを並べた' },
      { jewels: 1, text: 'ほたるの群れが、宝石の場所を教えてくれた' },
      { game: 'rub', text: 'こけむしたランプが、水辺で光っている' },
      { coins: 20, text: '沈んだ舟の中に宝箱があった' },
      { push: 1, text: '泉の水があふれて、流される！' },
      { jewels: 1, text: 'ぬれた砂の上に、宝石が打ち上げられていた' },
      { goal: true, coins: 60, game: 'rub', text: '泉のほとりの銀のランプ。みがいて泉の精を呼ぼう' },
    ],
  },
  {
    title: '盗賊の谷', scene: 'canyon', gem: 'ruby',
    intro: ['最後の大宝石ルビーは、盗賊の頭ガラムの手の中。', '「返してほしけりゃ、おれさまに勝ってみな」谷じゅうに笑い声がひびく。'],
    outro: ['「ちぇっ、おれさまの負けだ。持っていきな」', 'ガラムは照れくさそうに、ルビーを投げてよこした。西の空に星がもどる。'],
    squares: [
      { text: '谷の入口' },
      { game: 'cards', text: '見張りの盗賊が、カードで勝負しろと言う' },
      { coins: 10, text: '落とし穴！ 底に誰かのへそくりがあった' },
      { game: 'stop', text: '仕掛けとびらだ。光がそろう時に開くらしい' },
      { jewels: 1, text: '盗賊の荷車から宝石がこぼれている' },
      { game: 'rub', text: 'ザフィがランプの中でねてしまった。起こそう' },
      { push: 1, text: '大岩が転がってきた！ 走れ！' },
      { coins: 12, text: '盗賊の忘れた弁当箱に、メダルが入っていた' },
      { coins: 15, text: '盗賊の子どもに読み書きを教えて、お礼をもらった' },
      { game: 'race', text: '盗賊たちの、らくだレースにまぎれこんだ' },
      { push: 1, text: 'つり橋が切れる！ 飛びこえろ！' },
      { game: 'cups', text: 'かくれ家の番人が、水がめを三つ並べて待っていた' },
      { jewels: 1, text: '秘密の宝物庫を見つけた' },
      { coins: 30, text: 'ガラムの部屋の前に、メダルが積んである' },
      { game: 'race', text: 'ガラムの手下と、最後のらくだ勝負' },
      { goal: true, coins: 70, game: 'cups', text: 'ガラムの早わざ勝負。ルビーのかめを見やぶれ' },
    ],
  },
  {
    title: '空の宮殿', scene: 'palace', gem: 'all',
    intro: ['三つの大宝石がかがやき、雲の上への道が開いた。', '空の宮殿の星の炉に宝石を返せば、夜空は元どおり。「長い旅だったね」と、ザフィが少しさみしそうに言う。'],
    outro: ['星の炉に火がともり、空いっぱいに星があふれ出した！', '「ありがとう、ライラ。きみの旅の話は、星座になって残るよ」', 'クーが、次の道のほうへ鼻を向けている。旅はまだ続きそうだ。'],
    squares: [
      { text: '雲のきざはし' },
      { jewels: 1, text: '雲をちぎると、中から宝石が出てきた' },
      { game: 'stop', text: '空とぶじゅうたんに、うまく飛び乗ろう' },
      { coins: 12, text: '雲の郵便屋を手伝って、お礼をもらった' },
      { coins: 15, text: '雲の上の茶屋で、福引きに当たった' },
      { push: 1, text: 'じゅうたんが、全速力で飛び出した！' },
      { game: 'race', text: '天馬ならぬ、天らくだのレースが始まる' },
      { game: 'rub', text: '雲の間で、金色のランプがねむっている' },
      { jewels: 1, text: '星の子どもたちが、宝石を分けてくれた' },
      { game: 'cups', text: '宮殿の門番は、いたずら好きの双子' },
      { coins: 30, text: '王さまの間で、旅のほうびをもらった' },
      { jewels: 1, text: '宮殿の庭で、宝石の花がさいていた' },
      { game: 'cards', text: '月の女王が、カードのお相手をお望みだ' },
      { push: 1, text: '星の風が、背中を押してくれる' },
      { coins: 20, text: '星くずを集めたら、メダルに変わった' },
      { goal: true, coins: 120, game: 'stop', text: '星の炉の前。三つの光が重なる時に、宝石を返そう' },
    ],
  },
];
export const LAST = 15; // ゴールのマス
// 12マスだった頃の位置を、同じできごとのマスに直す（4か所にマスを足した）
export const fromTwelve = (pos) => pos + [2, 5, 8, 10].filter((i) => pos > i).length;
export const squareAt = (p) => CHAPTERS[p.chapter].squares[p.pos];
// 全体マップに書く、マスの名前
export const squareName = (s) => (s.goal ? 'ゴール' : s.game ? GAMES[s.game].name : s.push ? 'プッシュ' : s.jewels ? 'ジュエル' : s.coins ? `メダル${s.coins}枚` : 'スタート');
export const squareLabel = (s) => (s.goal ? '👑' : s.game ? (GAMES[s.game].coin ? '🎲' : '🎮') : s.push ? 'BP' : s.jewels ? '💎' : s.coins ?? '🏠');

const BACK = 3; // 砂嵐でもどるマス
const DICE = [{ w: 30, step: 1, g: -0.2 }, { w: 32, step: 2, g: 0.2 }, { w: 24, step: 3, g: 0.6 }, { w: 14, storm: true, g: -1 }]; // g は balance.js の tilt を参照
export function pick(list, rng = Math.random) {
  let r = rng() * list.reduce((a, c) => a + c.w, 0);
  for (let i = 0; i < list.length; i++) if ((r -= list[i].w) < 0) return i;
  return list.length - 1;
}

// さいころを振った結果。p はまだ変えない（途中で閉じても、次に同じ所から振り直せるように）
export function planTrip(p, kind, luck = 0, rng = Math.random) {
  const d = DICE[pick(tilt(DICE, luck), rng)], from = p.pos;
  const to = d.storm ? Math.max(0, from - BACK) : Math.min(LAST, from + d.step);
  return { double: kind === 'green', chapter: p.chapter, from, to, step: d.step ?? 0, storm: !!d.storm, square: CHAPTERS[p.chapter].squares[to], intro: !p.seen };
}

export const noSupply = () => ({ jewels: 0, coins: 0, bigs: [] });
// 左の台に足すものの説明
export const supplyText = (s) => `左の台に ジュエル${s.jewels}個${s.coins ? `＋メダル${s.coins}枚` : ''}`;
export const outcome = () => ({ coins: 0, push: 0, tower: 0, title: '', sub: '', big: false, supply: noSupply() });

// 旅の結果を p に反映し、払い出す内容を返す。r: ミニゲームの結果 { clear, great, skip }
export function settleTrip(p, trip, r = {}) {
  const out = outcome(), x = trip.double ? 2 : 1, sq = trip.square;
  p.pos = trip.to; p.seen = true;
  if (trip.storm) { out.title = '砂嵐だ…'; out.sub = trip.from === trip.to ? '町でひと休み' : `${trip.from - trip.to}マスもどった`; return out; }
  if (sq.goal) {
    if (!r.clear) { p.pos = LAST - 1; out.title = 'あと一歩…'; out.sub = 'もう一度ゴールに挑戦しよう'; return out; }
    const ch = CHAPTERS[p.chapter];
    out.big = true; out.title = `第${p.chapter + 1}章 クリア!`; out.coins = sq.coins * x;
    out.sub = `メダル${out.coins}枚 ＋ ビッグジュエル`;
    out.supply = { jewels: 1, coins: 6, bigs: ch.gem === 'all' ? ['topaz', 'sapphire', 'ruby'] : [ch.gem] };
    p.pos = 0; p.seen = false; p.chapter = (p.chapter + 1) % CHAPTERS.length;
    if (p.chapter === 0) p.tours++;
    return out;
  }
  if (sq.game) {
    if (!r.clear) { out.title = r.skip ? '先を急いだ' : 'ざんねん…'; return out; }
    out.title = r.great ? '大成功!' : 'クリア!'; out.big = !!r.great;
    out.supply = { jewels: 1, coins: 4, bigs: r.great ? ['any'] : [] };
    out.sub = r.great ? `ビッグジュエル出現 ／ ${supplyText(out.supply)}` : supplyText(out.supply);
  } else if (sq.jewels) {
    out.supply = { jewels: sq.jewels, coins: 3, bigs: [] };
    out.title = 'ジュエル獲得!'; out.sub = supplyText(out.supply);
  } else if (sq.push) {
    out.push = sq.push; out.title = 'BONUS PUSH!'; out.supply.jewels = 1;
  } else if (sq.coins) {
    // ジュエルが途切れないよう、止まったマスでは必ず1個もらえる
    out.coins = sq.coins * x; out.title = `+${out.coins} 枚`; out.sub = supplyText(out.supply = { jewels: 1, coins: 0, bigs: [] });
  }
  return out;
}
