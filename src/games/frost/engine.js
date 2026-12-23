// 極寒キャンプ: ゲーム本体（three.js）。UI は FrostCamp.svelte、ここは描画とロジック。
import * as THREE from 'three';
import { createBatcher } from './batcher.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAudio } from './audio.js';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const DAY_LEN = 150, NIGHT_START = 100, NIGHT_END = 146;
const WORLD_R = 50; // 村の盆地の半径。外側は森の尾根（峠だけ通れる）
const RIDGE_OUT = 64, OUTER_R = 138; // 尾根の外側〜雪原の果て
export const SAVE_KEY = 'frost-camp-v1';
const TYPES = ['wood', 'coal', 'meat', 'iron', 'crystal', 'obsidian', 'gear', 'star'];
const FUEL = { wood: 8, coal: 25 };
const COAL_Q = 3; // 「石炭を掘り、かまどへ」のクエストで、くべる石炭の数
export const ICON = { wood: '🪵', coal: '🪨', meat: '🍖', iron: '🔩', crystal: '💎', obsidian: '⚫', gear: '⚙️', star: '🌟' };
// 資源が使われはじめる章（資材置き場や画面に出すかどうか）
export const UNLOCK = { wood: 1, coal: 1, meat: 1, iron: 2, crystal: 3, obsidian: 4, gear: 6, star: 7 };
// 運んだ数を数える資源（クエスト用）
const IN_KEY = { iron: 'ironIn', crystal: 'crystalIn', obsidian: 'obsidianIn', gear: 'gearIn', star: 'starIn' };
const COAL = { x: 26, z: -22 }; // 石炭の岩場（北東）
// 第2章: 尾根の峠と、その先の雪原の名所
const CH2 = 20; // 第2章の最初のクエスト番号
const PASSES = [
  { id: 'pass_n', name: '北の峠', dx: 0, dz: -1 },
  { id: 'pass_w', name: '西の峠', dx: -1, dz: 0 },
  { id: 'pass_se', name: '南東の峠', dx: Math.SQRT1_2, dz: Math.SQRT1_2 },
];
const PASS_W = 6.5; // 峠の道の半幅
// 第3章〜: 雪原の外側の地方。村から見た方角 ang（atan2(z, x) の度）に、裂け目の道と丸い盆地がある
//  D=盆地の中心までの距離, R=盆地の半径, gap=道をひらく建設マスの id
const DEG = Math.PI / 180, GAP_W = 7;
const mkReg = (o) => { const a = o.ang * DEG, ux = Math.cos(a), uz = Math.sin(a); return { D: 172, R: 30, ...o, ux, uz, cx: ux * (o.D || 172), cz: uz * (o.D || 172) }; };
const REGIONS = [
  mkReg({ id: 'coast', ch: 3, ang: 90, D: 175, R: 34, gap: 'glacier', gapName: '氷河の裂け目', gapTitle: '🧊 氷河の裂け目', gapMsg: '🧊 氷河の裂け目がひらけた！南へ道が続いている', wall: [0xa9d8ec, 0xc6e8f5], fog: 1, map: '#c9d7e6' }),
  mkReg({ id: 'volcano', ch: 4, ang: 0, gap: 'gap_e', gapName: '東の岩の門', gapTitle: '🪨 東の岩の門', gapMsg: '🪨 岩の門がくずれた！東から暖かい風が吹いてくる', wall: [0x5a524c, 0x6d6560], ground: 0x6b625c, groundK: 0.85, cliff: 'rock', fog: 0.3, map: '#8a7a70' }),
  mkReg({ id: 'forest', ch: 5, ang: -45, gap: 'gap_ne', gapName: '倒木の道', gapTitle: '🌲 倒木の道', gapMsg: '🌲 倒木がどいた！北東に白い森が見える', wall: [0x6e4a2e, 0xe6edf7], ground: 0xe4eef6, groundK: 0.5, fog: 1.3, map: '#b8d4c4' }),
  mkReg({ id: 'ruins', ch: 6, ang: -90, gap: 'gap_n', gapName: '雪崩の跡', gapTitle: '⛏️ 雪崩の跡', gapMsg: '⛏️ 雪崩の跡を抜けた！北に古い砦の影が見える', wall: [0xe6edf7, 0x8d96a3], ground: 0xb4bcc6, groundK: 0.35, fog: 0.5, map: '#b4bcc6' }),
  mkReg({ id: 'aurora', ch: 7, ang: -135, gap: 'gap_nw', gapName: '氷壁の道', gapTitle: '🧊 氷壁の道', gapMsg: '🧊 氷壁に道ができた！北西の高原は空が近い', wall: [0x9fc6e6, 0xd7e6f6], ground: 0xdcd8ee, groundK: 0.45, fog: 0.4, map: '#cfc6ee' }),
  mkReg({ id: 'yeti', ch: 8, ang: 180, gap: 'gap_w', gapName: '雪の壁の道', gapTitle: '🏔️ 雪の壁の道', gapMsg: '🏔️ 雪の壁がくずれた！西の山から地鳴りが聞こえる', wall: [0xf3f7fd, 0xdfe8f2], ground: 0xf6f9fd, groundK: 0.3, cliff: 'rock', fog: 0.7, map: '#e8eef6' }),
  mkReg({ id: 'city', ch: 9, ang: 135, gap: 'gap_sw', gapName: '凍った川の橋', gapTitle: '🌉 凍った川の橋', gapMsg: '🌉 橋がかかった！南西に凍った都が見える', wall: [0x7a5536, 0x9fc6e6], ground: 0xa9b0ba, groundK: 0.55, fog: 0.6, map: '#a9b0ba' }),
  mkReg({ id: 'tower', ch: 10, ang: 45, gap: 'gap_se', gapName: '氷の道', gapTitle: '❄️ 島への氷の道', gapMsg: '❄️ 島への氷の道がひらけた！海のむこうに氷の塔がそびえている', wall: [0x8fc8e6, 0xbfe3f2], ground: 0xf4f9fd, groundK: 0.9, fog: 0.9, map: '#e6f1f8' }),
];
const REG = Object.fromEntries(REGIONS.map((rg) => [rg.id, rg]));
const alongOf = (rg, x, z) => x * rg.ux + z * rg.uz;
const perpOf = (rg, x, z) => z * rg.ux - x * rg.uz;
// 地方の中の位置: f=奥へ, s=横へ（盆地の中心から）
const W = (rg, f, s) => ({ x: rg.cx + rg.ux * f - rg.uz * s, z: rg.cz + rg.uz * f + rg.ux * s });
const fromAxis = (rg, a, p) => ({ x: rg.ux * a - rg.uz * p, z: rg.uz * a + rg.ux * p });
// 歩ける場所: 裂け目の道 + 盆地
const inReg = (rg, x, z, m = 0) => { const a = alongOf(rg, x, z); return (Math.abs(perpOf(rg, x, z)) < GAP_W - m && a > 124 && a < rg.D) || Math.hypot(x - rg.cx, z - rg.cz) < rg.R - m; };
const deepIn = (rg, x, z) => alongOf(rg, x, z) > 134 && Math.abs(perpOf(rg, x, z)) < 60;
const regAt = (x, z) => { for (const rg of REGIONS) if (deepIn(rg, x, z)) return rg; return null; };
function rDist(rg, x, z) {
  const a = alongOf(rg, x, z), dc = Math.hypot(x - rg.cx, z - rg.cz) - rg.R;
  return Math.min(dc, a > 118 && a < rg.D ? Math.abs(perpOf(rg, x, z)) - GAP_W : 1e9);
}
const regDist = (x, z) => { let d = 1e9; for (const rg of REGIONS) d = Math.min(d, rDist(rg, x, z)); return d; };
const AREAS = {
  mine: { name: '北の廃坑', icon: '⛏️', x: 0, z: -102, r: 16, temp: -14, cold: 1.35 },
  lake: { name: '凍った湖', icon: '🧊', x: -100, z: 8, r: 24, temp: -6, cold: 1.1 },
  spring: { name: '雪原の温泉', icon: '♨️', x: 82, z: 80, r: 12, temp: 0, cold: 1 },
  // 仲間との滝修行の場所（温泉の東、雪原の果ての崖から湯が落ちる）
  falls: { name: '湯けむりの滝', icon: '🏞️', x: 103.5, z: 64.7, r: 8, temp: 0, cold: 1 },
  den: { name: '大狼の巣', icon: '🐺', x: -72, z: -80, r: 14, temp: -8, cold: 1.15 },
  // 第3章: 氷河の裂け目の先の凍った海（小さい名所を先に。最後の coast が全体）
  cave: { name: '氷河の洞窟', icon: '💎', x: -22, z: 160, r: 10, temp: -16, cold: 1.8 },
  wreck: { name: '氷の中の難破船', icon: '⚓', x: -17, z: 191, r: 9, temp: -18, cold: 1.9 },
  cape: { name: '灯台の岬', icon: '🏮', x: 17, z: 192, r: 8, temp: -18, cold: 1.9 },
  coast: { name: '凍った海', icon: '🌊', x: 0, z: 175, r: 34, temp: -16, cold: 1.8 },
  // 第4章〜（それぞれ小さい名所を先に、最後が地方全体）
  lava: { name: '溶岩の池', icon: '🔥', ...W(REG.volcano, 6, -8), r: 8, temp: 45, cold: 0.2 },
  forge: { name: '古い鍛冶場', icon: '⚒️', ...W(REG.volcano, -8, 12), r: 7, temp: 32, cold: 0.3 },
  volcano: { name: '火の谷', icon: '🌋', ...W(REG.volcano, 0, 0), r: 30, temp: 30, cold: 0.35 },
  bigtree: { name: '千年樹', icon: '🌳', ...W(REG.forest, 4, 0), r: 8, temp: -8, cold: 1.5 },
  shrine: { name: '森の祠', icon: '⛩️', ...W(REG.forest, -10, -12), r: 6, temp: -8, cold: 1.5 },
  forest: { name: '樹氷の森', icon: '🌲', ...W(REG.forest, 0, 0), r: 30, temp: -10, cold: 1.6 },
  engine: { name: '古い暖房機関', icon: '⚙️', ...W(REG.ruins, 8, -10), r: 6, temp: -12, cold: 1.8 },
  ruins: { name: '北の古い砦', icon: '🏰', ...W(REG.ruins, 0, 0), r: 30, temp: -14, cold: 1.9 },
  stars: { name: '星見の丘', icon: '🔭', ...W(REG.aurora, 6, 8), r: 7, temp: -18, cold: 2.1 },
  aurora: { name: 'オーロラの高原', icon: '🌌', ...W(REG.aurora, 0, 0), r: 30, temp: -18, cold: 2.1 },
  cavern: { name: '雪男のほら穴', icon: '🕳️', ...W(REG.yeti, 22, 0), r: 7, temp: -20, cold: 2.3 },
  summit: { name: '山頂', icon: '⛰️', ...W(REG.yeti, 10, 16), r: 6, temp: -24, cold: 2.4 },
  yeti: { name: '雪男の山', icon: '🏔️', ...W(REG.yeti, 0, 0), r: 30, temp: -22, cold: 2.3 },
  plaza: { name: '凍った噴水の広場', icon: '⛲', ...W(REG.city, 0, 0), r: 8, temp: -16, cold: 2.0 },
  clock: { name: '時計塔', icon: '🕰️', ...W(REG.city, 12, -12), r: 6, temp: -16, cold: 2.0 },
  city: { name: '凍った都', icon: '🏙️', ...W(REG.city, 0, 0), r: 30, temp: -16, cold: 2.0 },
  gate: { name: '塔の入り口', icon: '🚪', ...W(REG.tower, -8, 0), r: 6, temp: -26, cold: 2.6 },
  tower: { name: '氷の塔', icon: '❄️', ...W(REG.tower, 0, 0), r: 30, temp: -26, cold: 2.7 },
};
const LAKE_R = 21, SPRING_R = 7.5, OUTPOST_R = 6;
const FALLS_R = 3.2; // 滝つぼ（ここに立つと滝に打たれる）
// 仲間との共闘: 第3章から、村の暇な住人を何人か連れて歩ける。いっしょにボスやオオカミと戦う。
// 資材のいらない「修行」を1つ終えるごとに仲間の力が Lv+1（最大10）: 攻撃が強くなり、連れていける人数が増え、倒れても早く起きる。
// ch = その修行ができるようになる章（ボスは章ごとに強くなるので、その章の修行を終えるとちょうど倒しやすくなる）
const TRAIN = [
  { k: 'bath', n: 8, ch: 3 }, { k: 'run', n: 300, ch: 3 }, { k: 'fall', n: 8, ch: 4 }, { k: 'wolf', n: 3, ch: 4 },
  { k: 'fire', n: 15, ch: 5 }, { k: 'bath', n: 15, ch: 6 }, { k: 'fall', n: 15, ch: 7 }, { k: 'run', n: 800, ch: 8 },
  { k: 'wolf', n: 8, ch: 9 }, { k: 'fall', n: 25, ch: 10 },
];
const TRAIN_T = { // [アイコン, 短い名前（仲間パネルに出す）, 単位]
  bath: ['♨️', '雪原の温泉につかる', '秒'],
  fall: ['🏞️', '湯けむりの滝に打たれる', '秒'],
  run: ['🏃', '雪原を歩く', 'm'],
  fire: ['🔥', '夜にかまどを囲む', '秒'],
  wolf: ['🐺', 'オオカミをたおす', '匹'],
};
const ALLY_N = [2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 5]; // 仲間の力 Lv ごとの、連れていける人数
const allyDmg = (lv) => 2 + 1.6 * lv; // 仲間の1撃（0.9秒ごと）
// 第3章: 雪原の南の果ての「氷河の裂け目」と、その先の凍った海
const CH3 = 37;
const COAST = { x: 0, z: 175 }, COAST_R = 34, SEA_Z = 181;
const BEAR_HOME = { x: 19, z: 163 };
// 第10章の地方は、凍った海にうかぶ島。島と氷の道のまわりは崖にせず、平らな海の氷にする（1 = 海）
const ISLE = REG.tower, ISLE_SEA = 72;
const isleSea = (x, z) => sstep(ISLE_SEA, ISLE_SEA - 14, Math.hypot(x - ISLE.cx, z - ISLE.cz));
const inSouthArea = (x, z, m = 0) => inReg(REG.coast, x, z, m);
// 第4章〜第10章の最初のクエスト番号（CH[11] = 全クエスト数）。各章 13 個
const CH = [0, 0, 20, 37, 53, 66, 79, 92, 105, 118, 131, 144];
const CH_NAME = ['', '', '峠の向こうへ', '凍てつく海へ', '火の谷', '樹氷の森', '北の古い砦', 'オーロラの高原', '雪男の山', '凍った都', '氷の塔'];
const CH_ICON = ['', '', '🏔️', '🌊', '🌋', '🌲', '🏰', '🌌', '🏔️', '🏙️', '❄️'];
// 物語（StoryScene.svelte）: 章をクリアしたあとに短いアニメで見せる。キー = 新しく始まる章。11 = 春が来たあと
// 2: 吹雪が村をおそった / 3: 冬の王のしわざらしい / 4: 旅人が見た王 / 6: 泣き声 / 7: 吹雪は海から / 8: 古い歌の灯 / 9: 海の小さな光 / 10: 島に塔が見えた / 11: みんなで灯を守る
// 冬の王の正体は、たおしたあとに本人が打ち明けるまで出さない
const STORY_AT = [2, 3, 4, 6, 7, 8, 9, 10];
// 地方のボスが出てくるクエスト番号（最終章だけ、人数・仲間の修行のあと）
const REG_BOSS_Q = (c) => CH[c] + (c === 10 ? 11 : 9);
const chOf = (q) => { let c = 1; for (let i = 2; i <= 10; i++) if (q >= CH[i]) c = i; return c; };

// かまどの段階: r=暖かい範囲, max=燃料の上限（秒）, cost=その段階へ上げる費用
const FURN = [null,
  { r: 9, max: 160 },
  { r: 12, max: 260, cost: { wood: 40, coal: 10 } },
  { r: 15, max: 380, cost: { wood: 90, coal: 40 } },
  { r: 18, max: 520, cost: { wood: 160, coal: 90, meat: 20 } },
  { r: 21, max: 680, cost: { wood: 260, coal: 160, meat: 50 } },
  { r: 24, max: 860, cost: { wood: 400, coal: 260, meat: 60 } },
  // Lv7 から: 木と石炭を減らして、余りがちな鉄を多めに
  { r: 27, max: 1050, cost: { wood: 340, coal: 220, meat: 120, iron: 40 } },
  { r: 30, max: 1250, cost: { wood: 410, coal: 280, meat: 150, iron: 90 } },
  { r: 33, max: 1500, cost: { wood: 530, coal: 360, meat: 190, iron: 160 } },
  { r: 36, max: 1800, cost: { wood: 680, coal: 450, meat: 240, iron: 260 } },
  { r: 39, max: 2100, cost: { wood: 750, coal: 520, meat: 280, iron: 320, crystal: 20 } },
  { r: 42, max: 2400, cost: { wood: 900, coal: 640, meat: 330, iron: 400, crystal: 45 } },
];
// 第4章〜: Lv13〜25（各章 2 段階、最終章は Lv25 だけ）。暖かい範囲は盆地いっぱい（48）まで、燃料の上限は伸び続ける
const furnCost = (lv) => {
  // 肉は Lv が上がってもほとんど増やさない（狩猟小屋は Lv3 止まりなので、9・10章で足りなくなっていた）。代わりに余りがちな黒曜石・歯車を多めに
  const k = lv - 12, cost = { wood: 900 + 40 * k, coal: 650 + 25 * k, meat: 300 + 5 * k, iron: 350 + 30 * k, crystal: 45 + 5 * k, obsidian: 20 + 12 * (lv - 13) };
  if (lv >= 17) cost.gear = 30 + 20 * (lv - 17);
  if (lv >= 21) cost.star = 8 + 4 * (lv - 21);
  return cost;
};
// Lv26 をなくしたとき、そのぶんの材料が余らないように分けた: 余りがちな鉄は Lv19〜25 に多めに、残りは最後の Lv25 にまとめる。
// 木・石炭は足りなくなりやすいので、Lv26 の分の4割くらいだけ Lv25 に足す（最終章は かまどが1段になっても、ほかの章に近い長さになる）
const FURN_LAST = { wood: 560, coal: 400, meat: 180, iron: 600, crystal: 40, obsidian: 50, gear: 110, star: 28 };
for (let lv = 13; lv <= 25; lv++) {
  const cost = furnCost(lv);
  if (lv >= 19 && lv < 25) cost.iron += lv < 21 ? 100 : 250; // 鉄が余りはじめるのは第7章の終わりごろから
  if (lv === 25) for (const t in FURN_LAST) cost[t] += FURN_LAST[t];
  FURN.push({ r: Math.min(48, 42 + (lv - 12) * 0.5), max: 2400 + 250 * (lv - 12), cost });
}
const FURN_MAX = FURN.length - 1;
// かまどが Lv26 まであった頃の Lv26 の材料（古いセーブに返すため）
const FURN_OLD = [furnCost(26)];
// 火夫小屋の Lv ごとの補給の速さ（燃料/秒）。かまどの燃え方は 0.7×(1+0.03×住人(70人まで))、夜 ×1.25、寒波 ×2
//  Lv1: 〜10人 / Lv2: 〜25人 / Lv3: 〜55人 / Lv4: 70人の夜まで。人が増えて Lv が追いつかないと火がゆっくり減る
const STOKE_RATE = [0, 1.0, 1.3, 2.0, 2.5];
// Lv6 からは鉄が要る（かまど Lv7 から）
// Lv11 からは氷晶も要る（かまど Lv11 から）
// Lv13 からは章ごとの資源も（かまどが同じ Lv 以上のとき）
const ironUp = (n) => {
  if (n <= 5) return {};
  const c = { iron: 4 * (n - 5), flv: 7 + Math.floor((n - 6) / 2) };
  if (n > 10) Object.assign(c, { crystal: 6 * (n - 10), flv: 11 });
  if (n > 12) Object.assign(c, { obsidian: 4 * (n - 12), flv: n });
  if (n > 16) c.gear = 4 * (n - 16);
  if (n > 20) c.star = 3 * (n - 20);
  return c;
};
const UPS = {
  coat: { name: '毛皮のコート', icon: '🧥', max: 10, cost: (n) => ({ wood: 10 * n, meat: 8 * n, ...ironUp(n) }) }, // Lv10 で打ち止め（その先はよろい）
  // Lv15 で打ち止め。Lv11 から先は 1 段で前の数段ぶん強くなり、材料もその段の分をまとめて（Lv15 = 前の Lv25）
  axe: { name: '鋼の斧', icon: '🪓', max: 15, cost: (n) => axeCost(n) },
  boots: { name: 'スノーブーツ', icon: '🥾', max: 10, cost: (n) => ({ coal: 6 * n, meat: 6 * n, ...ironUp(n) }) }, // Lv10 で打ち止め（その先は犬ぞり）
  // コート Lv10 のあとに出てくる。Lv ごとにハート +1。材料が解放される章ごとに上げられる（Lv3 第4章、Lv4 第6章、Lv5 第7章）
  armor: { name: '鉄のよろい', icon: '🛡️', max: 5, cost: (n) => ARMOR_COST[n - 1] },
};
const HP_BASE = 5;
const ARMOR_COST = [
  { wood: 120, meat: 60, iron: 30 },
  { wood: 200, meat: 90, iron: 50, crystal: 15 },
  { wood: 300, meat: 120, iron: 70, crystal: 25, obsidian: 15 },
  { wood: 400, meat: 150, iron: 90, crystal: 35, obsidian: 25, gear: 15 },
  { wood: 500, meat: 180, iron: 110, crystal: 45, obsidian: 35, gear: 25, star: 12 },
];
const MAX_UP = 20;
// 斧が Lv25 まであった頃の 1 段ぶんの材料（いまの各段は、この何段ぶんかをまとめたもの）
const axeOldCost = (n) => ({ wood: 10 * n, coal: 8 * n, ...ironUp(n) });
// 斧 Lv11〜15 の各段 = Lv20 まであった頃の段（Lv25 まであった頃の数で）をまとめたもの（古いセーブの読みかえに使う）。
// 材料は まとめた中で一番上の段の 1 段ぶんだけ（段が減ったぶん、合計もへらした）。上げられるのは その段のかまど Lv から（Lv11 第3章、Lv12 第5章、Lv13 第7章、Lv14 第9章、Lv15 第10章）
const AXE_STEPS = [[12], [13, 15], [16, 18, 19], [21, 22], [24, 25]];
// 斧の効き目の Lv（Lv10 までは同じ）。どの章でも Lv20 まであった頃に上げられた強さ以上になるように（Lv15 は前の最大よりすこし強い）
const AXE_POW = [13, 18, 22, 25, 27];
const axeK = (lv) => (lv <= 10 ? lv : AXE_POW[Math.min(lv, 15) - 11]);
const axeCost = (n) => axeOldCost(n <= 10 ? n : AXE_STEPS[n - 11].at(-1));
// Lv20 まであった頃の斧の段 → その強さ（前の Lv25 での段）
const axeK20 = (lv) => (lv <= 10 ? lv : Math.round(10 + 1.5 * (lv - 10)));
// 装備クエストで求める斧の Lv（章 → Lv。その章のかまど Lv で上げられる段）。斧のクエストは1章おき、間の章は仲間の修行
const AXE_Q = { 5: 12, 7: 13, 9: 14, 10: 15 };
const upMax = (k) => UPS[k].max || MAX_UP;
// 犬ぞり（第3章〜）: 犬小屋の Lv = つなげる犬の数。犬は各地方で見つけて連れ帰る
const SLED_MAX = 4; // Lv4（犬4匹）で打ち止め
const dogK = (n) => 1.9 + 0.2 * (n - 1); // 1匹 1.90（ブーツ Lv10 の 1.80 より少し速い）〜 4匹 2.50
const DOG_EAT = 20; // 1匹が肉を1個食べるまでに走る秒数
const KENNEL = { x: 8.5, z: -5.5 };
// 犬ぞりが Lv6 まであった頃の Lv5・Lv6 の材料（古いセーブに返すため）
// 村の道具（背負いかご・働き手の道具・かんじき）が Lv4 まであった頃の Lv4 の材料（古いセーブに返すため）
const VT_OLD = {
  basket: [{ wood: 450, meat: 160, iron: 150, crystal: 45, obsidian: 35, gear: 15, star: 8 }],
  pick: [{ wood: 400, coal: 260, iron: 170, crystal: 45, obsidian: 35, gear: 15, star: 8 }],
  shoes: [{ wood: 360, meat: 180, iron: 130, crystal: 40, obsidian: 30, gear: 12, star: 6 }],
};
const SLED_OLD = [
  { wood: 440, iron: 120, crystal: 30, gear: 20, star: 8, meat: 120 },
  { wood: 500, iron: 140, crystal: 40, gear: 25, star: 15, meat: 150 },
];
// 装備の効き目（コートは Lv5 まで 13%ずつ、その先はゆるやかに 100% に近づく）
const coatK = (lv) => (lv <= 5 ? 0.13 * lv : lv <= 10 ? 0.65 + 0.05 * (lv - 5) : 1 - 0.1 * Math.pow(0.85, lv - 10));
// ブーツの速さ（Lv10 から先はゆるやかに）
const bootK = (lv) => 1 + 0.08 * Math.min(lv, 10) + 0.03 * Math.max(0, lv - 10);
const KIND = {
  tent: { name: 'テント', icon: '⛺', r: 1.2 },
  pile: { name: '資材置き場', icon: '📦', r: 0 },
  lumber: { name: '木こり小屋', icon: '🪓', r: 1.5 },
  mine: { name: '炭鉱', icon: '⛏️', r: 1.7 },
  heater: { name: 'ストーブ', icon: '🔥', r: 0.7 },
  furnace: { name: 'かまど', icon: '🔥', r: 0 },
  stoker: { name: '火夫小屋', icon: '🛢️', r: 1.5 },
  hunter: { name: '狩猟小屋', icon: '🏹', r: 1.5 },
  tower: { name: '見張り台', icon: '🗼', r: 1.0 },
  watch: { name: '見張り小屋', icon: '🛡️', r: 1.3 },
  workshop: { name: '工房', icon: '🔨', r: 1.5 },
  lodge: { name: '長屋', icon: '🏠', r: 1.9 },
  pass: { name: '峠の雪かき', icon: '🏔️', r: 0 },
  outpost: { name: '前哨キャンプ', icon: '🔥', r: 0.7 },
  ironmine: { name: '採鉄所', icon: '⚒️', r: 1.6 },
  cart: { name: 'トロッコ', icon: '🛤️', r: 0 },
  glacier: { name: '氷河の裂け目', icon: '🧊', r: 0 },
  beacon: { name: 'のろし台', icon: '🔥', r: 0.6 },
  quarry: { name: '氷晶採掘場', icon: '💎', r: 1.6 },
  lighthouse: { name: '灯台', icon: '🏮', r: 2.0 },
  gap: { name: '道', icon: '🧊', r: 0 },
  manor: { name: '大きな館', icon: '🏛️', r: 2.4 },
  obsmine: { name: '黒曜石の採掘場', icon: '⚫', r: 1.6 },
  gearworks: { name: '歯車工房', icon: '⚙️', r: 1.6 },
  starhut: { name: '星見小屋', icon: '🌟', r: 1.6 },
  landmark: { name: '', icon: '', r: 2.0 },
  kennel: { name: '犬ぞり', icon: '🛷', r: 1.4 },
  up: { name: '', icon: '', r: 0 },
  vtool: { name: '', icon: '', r: 0 },
  deco: { name: '飾り', icon: '🎀', r: 0.6 },
};
const JOBS = ['stoker', 'lumber', 'mine', 'ironmine', 'quarry', 'obsmine', 'gearworks', 'starhut', 'hunter', 'watch'];
const JOB_RES = { lumber: 'wood', mine: 'coal', ironmine: 'iron', quarry: 'crystal', obsmine: 'obsidian', gearworks: 'gear', starhut: 'star' }; // 働き手を割り当てる優先順

const flvOf = (S) => 1 + (S.built.furnace || 0);
// 生存者は村が POP_MAX 人になったら現れなくなる（課題で迎える団体は別）。その先は工房の「村の道具」で働き手を強くする
const POP_MAX = 140;
// 1軒で増える寝床の数。はじめの2人ぶんと全部の家（テント8・長屋7・大きな館4）を足すと、ちょうど POP_MAX になる
const BEDS_START = 2;
const BEDS = { tent: 3, lodge: 6, manor: 18 };
const bedsOf = (p) => (p.noBeds ? 0 : BEDS[p.kind] || 0);
// 課題で迎える団体（S[key] = まだ迎えていない人数）。通りすがりの生存者はこの人数ぶんをあけて POP_MAX で止まる
const GROUP_KEYS = ['caravan', 'wreck', 'travel', 'miners', 'kids', 'soldiers', 'nomads', 'climbers', 'citizens', 'captives'];
// 村の道具（工房の右の列）: 段ごとに働き手みんなが強くなる。材料が解放される章ごとに上げられる（Lv2 第3章、Lv3 第4章）
// 村の道具はどれも Lv3 が最大
const VTOOLS = {
  basket: { name: '背負いかご', icon: '🧺', eff: '働き手が一度に運べる数', at: (n) => `${4 + n}個`, cost: [
    { wood: 150, meat: 40, iron: 30 },
    { wood: 250, meat: 80, iron: 60, crystal: 15 },
    { wood: 350, meat: 120, iron: 100, crystal: 30, obsidian: 20 },
  ] }, // 背負いかごも Lv3 で打ち止め
  pick: { name: '働き手の道具', icon: '⛏️', eff: '働き手の掘る・切る速さ', at: (n) => `+${15 * n}%`, cost: [
    { wood: 120, coal: 80, iron: 40 },
    { wood: 200, coal: 140, iron: 80, crystal: 15 },
    { wood: 300, coal: 200, iron: 120, crystal: 30, obsidian: 20 },
  ] }, // 働き手の道具は Lv3 で打ち止め
  shoes: { name: 'かんじき', icon: '🎿', eff: '働き手の歩く速さ', at: (n) => `+${10 * n}%`, cost: [
    { wood: 100, meat: 60, iron: 25 },
    { wood: 180, meat: 100, iron: 50, crystal: 10 },
    { wood: 260, meat: 140, iron: 90, crystal: 25, obsidian: 15 },
  ] }, // かんじきも Lv3 で打ち止め
};
// 住人1人ごとにかまどの燃料は 3% 早く減る。ただし FUEL_POP_MAX 人ぶんで頭打ち（館の暖炉で打ち消していた分の代わり）
const FUEL_POP_MAX = 70;
// 村の人数の節目: そのたびに住人たちから一度だけ贈り物が資材置き場に届く（S.popGift = 受け取った節目の数）
const POP_GIFT_AT = [20, 40, 60, 80, 100, 120, 140];
const popGift = (k, ch) => { // k = 1..7 番目の節目、ch = 今の章
  const g = { wood: 50 + 25 * k, coal: 30 + 15 * k, meat: 15 + 5 * k };
  if (ch >= UNLOCK.iron) g.iron = 20 + 10 * k;
  if (ch >= UNLOCK.crystal) g.crystal = 5 + 3 * k;
  const r = ch >= UNLOCK.star ? 'star' : ch >= UNLOCK.gear ? 'gear' : ch >= UNLOCK.obsidian ? 'obsidian' : null;
  if (r) g[r] = 5 + 2 * k;
  return g;
};
// ダイナマイト（廃止）: 古いセーブに残った本数と途中まで払った材料を返すための1本の材料
const DYN_OLD_COST = { iron: 10, gear: 4, star: 2 };
// ほっこり飾り: 置いても何も起きない。住人が増えたご褒美に（20・50・100人で）順に3つの場所が出て、それぞれ3つの中から1つ選んで置く（村の雰囲気にプレイヤーの好みが出る）
// 場所は建物から 10m 以上、地方への道（45度おき）の間。clear = 木や岩・見張り台を離す半径（その場所の選択肢のうち一番大きいものに合わせる）
const DECO_AT = (deg, r) => ({ x: Math.cos(deg * Math.PI / 180) * r, z: Math.sin(deg * Math.PI / 180) * r });
// col = 建ったあとの当たり判定の半径、rad = 見た目の半径（まわりをあける計算に使う）、desc = 選ぶときの一言
const DECO = {
  slide: { icon: '🛝', name: '雪の滑り台', col: 2.0, rad: 4.4, desc: 'ときどき雪玉がすべりおりる', msg: '🛝 雪の滑り台ができた！ときどき雪玉がすべりおりてくる' },
  onsen: { icon: '♨️', name: '村の温泉', col: 2.3, rad: 2.9, desc: '雪猿がのんびりつかる', msg: '♨️ 村に温泉がわいた！雪猿がさっそくつかっている' },
  kamakura: { icon: '⛄', name: 'かまくら', col: 1.9, rad: 2.3, desc: '中でろうそくがゆれる', msg: '⛄ かまくらができた！中でろうそくの火がゆれている' },
  swing: { icon: '🪢', name: 'ブランコ', col: 1.6, rad: 2.1, desc: 'だれも乗っていないのにゆれる', msg: '🪢 ブランコができた！風でゆらゆらゆれている' },
  sauna: { icon: '🧖', name: 'サウナ小屋と整いエリア', col: 2.4, rad: 2.8, desc: '煙突から湯気、外にいすと水風呂', msg: '🧖 サウナ小屋と整いエリアができた！ととのう…' },
  snowmen: { icon: '☃️', name: '雪だるま一家', col: 1.8, rad: 2.0, desc: 'バケツの帽子の家族がならぶ', msg: '☃️ 雪だるま一家がやってきた！にこにこ村を見守っている' },
  rink: { icon: '⛸️', name: 'スケートリンク', col: 0, rad: 4.3, desc: '氷の上をペンギンがすべる', msg: '⛸️ スケートリンクができた！ペンギンがくるくるすべっている' },
  xtree: { icon: '🎄', name: '大きなツリー', col: 1.4, rad: 2.9, desc: 'てっぺんの星がきらきら', msg: '🎄 大きなツリーが立った！てっぺんの星がきらきらしている' },
  icecastle: { icon: '🏰', name: '氷のお城', col: 2.4, rad: 3.0, desc: '夜はぼんやり青く光る', msg: '🏰 氷のお城ができた！ぼんやり青く光っている' },
};
// 置く向き（y 軸の回転）。0 = 正面が南のカメラを向く。少しななめにすると立体感が出るものはななめに
const DECO_ROT = { slide: Math.PI / 2 + 0.35, kamakura: 0.35, swing: 0.3, sauna: -0.35, snowmen: 0, onsen: 0, rink: 0, xtree: 0, icecastle: 0.25 };
const DECO_SLOTS = [
  { id: 'deco1', ...DECO_AT(-67.5, 23), clear: 6.5, opts: ['slide', 'onsen', 'kamakura'], pop: 20, cost: { wood: 160, coal: 80, meat: 30 }, gate: (s) => s.q >= 12 && s.pop >= 20 },
  { id: 'deco2', ...DECO_AT(112.5, 32), clear: 6.5, opts: ['swing', 'sauna', 'snowmen'], pop: 50, cost: { wood: 300, coal: 140, iron: 60, crystal: 20 }, gate: (s) => s.pop >= 50 },
  { id: 'deco3', ...DECO_AT(67.5, 41), clear: 6.5, opts: ['rink', 'xtree', 'icecastle'], pop: 100, cost: { wood: 550, coal: 250, iron: 150, obsidian: 40 }, gate: (s) => s.pop >= 100 },
];
// 前の飾り（場所ごとに決まった1つ）の材料。古いセーブで新しい場所に移せなかった分を返す
const DECO_OLD = { slide: { wood: 30, coal: 10 }, xtree: { wood: 80, iron: 30, crystal: 10 }, onsen: { wood: 100, iron: 80, obsidian: 15 } };
// クリア後に自由に置く飾り: ほかの飾り・建物・岩とは見た目のふちから DECO_GAP 以上、村の木とは DECO_TREE_GAP 以上あける（木は飾りを置くと片づき、どけるとまた生える）
const DECO_GAP = 4, DECO_TREE_GAP = 2.5, DECO_STEP = 2;
// クリア後に自由に置く飾りの資材（元の場所ごと）。クリアした頃は木・石炭・鉄が足りず（残りの建物の Lv上げにも要る）、肉・黒曜石・歯車・星のかけらが余るので、余る方を多く使い、鉄は使わない
const FREE_COST = {
  deco1: { wood: 80, coal: 40, meat: 150 },
  deco2: { wood: 120, coal: 60, crystal: 40, obsidian: 100 },
  deco3: { wood: 200, obsidian: 250, gear: 60, star: 20 },
};
const SHOP = { x: 1.5, z: 17.6 }; // さすらいの道具屋の屋台（荷そり）が止まる所: 村の南のはずれ、テントや工房から離れた道ばた
const P = (id, kind, x, z, levels, gate, extra = {}) => ({ id, kind, x, z, levels, gate, ...extra });
const PADS = [
  P('tent1', 'tent', -4.5, 4.5, [{ wood: 8 }], (s) => s.q >= 2),
  P('pile', 'pile', 5.2, 3.2, [{ wood: 12 }], (s) => s.q >= 4),
  P('lumber', 'lumber', -11, 3, [{ wood: 18 }, { wood: 45, coal: 10, flv: 2 }, { wood: 100, coal: 40, flv: 4 }], (s) => s.q >= 5),
  P('tent2', 'tent', -7, -0.5, [{ wood: 20 }], (s) => s.q >= 6),
  P('mine', 'mine', 14, -9, [{ wood: 25 }, { wood: 60, coal: 20, flv: 2 }, { wood: 130, coal: 70, flv: 4 }], (s) => s.q >= 7),
  P('heater', 'heater', 21, -16, [{ wood: 20, coal: 6 }], (s) => s.q >= 7),
  P('furnace', 'furnace', 0, -3.9, FURN.slice(2).map((f) => f.cost), (s) => s.q >= 8),
  P('stoker', 'stoker', 6.5, -9.5, [{ wood: 25, coal: 10 }, { wood: 80, coal: 40, flv: 5 }], (s) => s.q >= 9),
  P('tent3', 'tent', -1.5, 7.5, [{ wood: 30, coal: 5 }], (s) => s.q >= 9),
  P('hunter', 'hunter', -10, -8, [{ wood: 35, coal: 10 }, { wood: 90, coal: 30, meat: 10, flv: 3 }], (s) => s.q >= 10),
  P('tower1', 'tower', 8, 9.5, [{ wood: 40, coal: 20 }], (s) => s.q >= 12),
  P('workshop', 'workshop', 10, 1.5, [{ wood: 40, meat: 10 }], (s) => s.q >= 13),
  P('up_coat', 'up', 13.6, 2.2, null, (s) => s.built.workshop > 0, { up: 'coat' }),
  P('up_axe', 'up', 13.6, -0.6, null, (s) => s.built.workshop > 0, { up: 'axe' }),
  P('up_boots', 'up', 13.6, -3.4, null, (s) => s.built.workshop > 0, { up: 'boots' }),
  P('up_armor', 'up', 13.6, 5.0, null, (s) => s.built.workshop > 0 && (s.built.up_coat || 0) >= UPS.coat.max, { up: 'armor' }),
  // 村の道具は、さすらいの道具屋（村の南のはずれに来る荷そりの屋台）の前と両わきの台で買う。道具屋がいるときだけ出る
  P('vt_basket', 'vtool', SHOP.x - 3.6, SHOP.z + 0.6, null, (s) => s.built.workshop > 0 && s.q >= CH2, { vt: 'basket' }),
  P('vt_pick', 'vtool', SHOP.x, SHOP.z + 3.0, null, (s) => s.built.workshop > 0 && s.q >= CH2, { vt: 'pick' }),
  P('vt_shoes', 'vtool', SHOP.x + 3.6, SHOP.z + 0.6, null, (s) => s.built.workshop > 0 && s.q >= CH2, { vt: 'shoes' }),
  P('tent4', 'tent', -5, -8, [{ wood: 45, coal: 10 }], (s) => s.q >= 12 && flvOf(s) >= 3),
  P('tent5', 'tent', 2.5, 10.5, [{ wood: 55, coal: 15 }], (s) => s.q >= 12 && flvOf(s) >= 3),
  P('heater2', 'heater', -21, 16, [{ wood: 30, coal: 15 }], (s) => flvOf(s) >= 3),
  P('tent6', 'tent', -8.5, 7.5, [{ wood: 70, coal: 25 }], (s) => flvOf(s) >= 4),
  P('tower2', 'tower', -12.5, 12, [{ wood: 70, coal: 40 }], (s) => flvOf(s) >= 4),
  P('tent7', 'tent', -1, -10.5, [{ wood: 90, coal: 35, meat: 10 }], (s) => flvOf(s) >= 5),
  P('tent8', 'tent', 5.5, 13.5, [{ wood: 110, coal: 45, meat: 15 }], (s) => flvOf(s) >= 5),
  P('tower3', 'tower', 18, -21, [{ wood: 120, coal: 70 }], (s) => flvOf(s) >= 5),
  // ---- 第2章 ----
  P('pass_n', 'pass', 0, -45, [{ wood: 80, coal: 30 }], (s) => s.q >= CH2, { pass: 0 }),
  P('outpost', 'outpost', -7, -88, [{ wood: 40, coal: 20 }], (s) => s.q >= CH2 + 3),
  // 採鉄所は Lv6 まで（Lv4〜6 は第3章ごろから）: 鉄だけが足りなくなりやすいので、働き手を最大6人に。前は北の廃坑の東に2つ目を建てていた（すぐ近くに2つ並んでまぎらわしかった）
  P('ironmine', 'ironmine', 7, -90, [{ wood: 80, coal: 30, iron: 10 }, { wood: 150, coal: 60, iron: 30, flv: 7 }, { wood: 250, coal: 120, iron: 60, flv: 9 },
    { wood: 300, coal: 120, iron: 40, flv: 10 }, { wood: 450, coal: 200, iron: 80, crystal: 15, flv: 12 }, { wood: 600, coal: 300, iron: 120, crystal: 30, obsidian: 20, flv: 15 }], (s) => s.q >= CH2 + 4),
  // 北の廃坑の壊れたトロッコ: 直すと鉄を村まで運んでくれる（採鉄所を建てたあと）
  P('cart', 'cart', -3.4, -103.5, [{ wood: 150, coal: 60, iron: 30, flv: 7 }, { wood: 250, coal: 120, iron: 60, flv: 9 }, { wood: 350, coal: 160, iron: 90, crystal: 20, flv: 11 }], (s) => s.built.ironmine > 0),
  P('lodge1', 'lodge', -16, -3, [{ wood: 90, coal: 30, iron: 8 }], (s) => s.q >= CH2 + 3),
  P('lodge2', 'lodge', 17, 8, [{ wood: 120, coal: 45, iron: 15 }], (s) => s.q >= CH2 + 6),
  P('lodge3', 'lodge', -4, 16, [{ wood: 160, coal: 60, iron: 25 }], (s) => s.q >= CH2 + 6 && flvOf(s) >= 8),
  P('pass_w', 'pass', -45, 0, [{ wood: 120, coal: 50, iron: 10 }], (s) => s.q >= CH2 + 6, { pass: 1 }),
  P('pass_se', 'pass', 31.8, 31.8, [{ wood: 150, coal: 60, iron: 20 }], (s) => s.q >= CH2 + 6, { pass: 2 }),
  // ---- 第3章 ----
  P('glacier', 'gap', 0, 126, [{ wood: 300, coal: 150, iron: 60 }], (s) => s.q >= CH3),
  P('outpost2', 'outpost', 8, 152, [{ wood: 120, coal: 60, iron: 20 }], (s) => s.q >= CH3 + 2, { title: '凍った海のキャンプ' }),
  P('beacon1', 'beacon', 20, 94, [{ wood: 100, coal: 50, iron: 15 }], (s) => s.q >= CH3 + 4),
  P('beacon2', 'beacon', 6, 114, [{ wood: 100, coal: 50, iron: 15 }], (s) => s.q >= CH3 + 4),
  P('quarry', 'quarry', -11, 166, [{ wood: 150, coal: 60, iron: 30, crystal: 5 }, { wood: 250, coal: 100, iron: 60, crystal: 15, flv: 11 }, { wood: 350, coal: 160, iron: 90, crystal: 30, flv: 12 }], (s) => s.q >= CH3 + 5),
  P('lodge4', 'lodge', -18, 8, [{ wood: 200, coal: 80, iron: 30 }], (s) => s.q >= CH3 + 6),
  P('lodge5', 'lodge', 20, -4, [{ wood: 240, coal: 100, iron: 40, crystal: 5 }], (s) => s.q >= CH3 + 9),
  P('lodge6', 'lodge', 8, 18, [{ wood: 280, coal: 120, iron: 50, crystal: 10 }], (s) => s.q >= CH3 + 9 && flvOf(s) >= 11),
  // 灯台の旅人(5人)を迎える寝床（第3章までの寝床は 62 で、60人＋5人には足りない）
  P('lodge7', 'lodge', -13, -15, [{ wood: 300, coal: 130, iron: 55, crystal: 10 }], (s) => s.q >= CH3 + 14),
  P('kennel', 'kennel', KENNEL.x, KENNEL.z, [
    { wood: 200, iron: 40, crystal: 10, meat: 40, flv: 11 },
    { wood: 260, iron: 60, crystal: 15, obsidian: 10, meat: 60, flv: 13 },
    { wood: 320, iron: 80, crystal: 20, obsidian: 20, meat: 80, flv: 15 },
    { wood: 380, iron: 100, crystal: 25, gear: 10, meat: 100, flv: 17 },
  ], (s) => s.q >= CH3 + 2),
  // ほっこり飾り（何の役にも立たない）: 住人が増えるたびのご褒美に、暖かい範囲のふち近くの決まった場所に1つずつ、3つの中から選んで置ける
  ...DECO_SLOTS.map((d) => P(d.id, 'deco', d.x, d.z, [d.cost], d.gate, { slot: d })),
  P('lighthouse', 'lighthouse', 17, 191, [{ wood: 250, coal: 100, iron: 50 }, { wood: 350, coal: 150, iron: 90, crystal: 20 }, { coal: 300, iron: 80, crystal: 40, flv: 12 }], (s) => s.q >= CH3 + 8),
];
// 既存の建物は第2章で上の段階を追加（鉄とかまど Lv7 以上が要る）
for (const [id, lv] of [['lumber', { wood: 200, coal: 80, iron: 15, flv: 7 }], ['mine', { wood: 220, coal: 100, iron: 15, flv: 7 }], ['hunter', { wood: 160, coal: 60, meat: 30, iron: 10, flv: 7 }], ['stoker', { wood: 160, coal: 80, iron: 10, flv: 9 }]]) PADS.find((p) => p.id === id).levels.push(lv);
// 火夫小屋 Lv4（第3章のなかば）。Lv が低いままだと住人が増えるにつれて補給が追いつかず、火がだんだん弱まる
PADS.find((p) => p.id === 'stoker').levels.push({ wood: 300, coal: 150, iron: 40, crystal: 10, flv: 11 });
// 木と石炭が足りなくなりやすいので、木こり小屋と炭鉱は第3章・第5章でさらに上げられる（Lv = 働き手の数。余りがちな鉄を多めに使う）
PADS.find((p) => p.id === 'lumber').levels.push({ wood: 300, coal: 120, iron: 80, crystal: 10, flv: 11 }, { wood: 400, coal: 160, iron: 150, crystal: 20, obsidian: 20, flv: 15 });
PADS.find((p) => p.id === 'mine').levels.push({ wood: 320, coal: 100, iron: 80, crystal: 10, flv: 11 }, { wood: 420, coal: 140, iron: 150, crystal: 20, obsidian: 20, flv: 15 });
// さらに第7章・第9章で Lv7・8。氷晶採掘場も第5章・第7章で Lv4・5（余りがちな鉄・黒曜石・歯車を使う）
PADS.find((p) => p.id === 'lumber').levels.push({ wood: 500, coal: 200, iron: 220, crystal: 30, obsidian: 30, gear: 15, flv: 19 }, { wood: 600, coal: 240, iron: 300, crystal: 40, gear: 30, star: 10, flv: 23 });
PADS.find((p) => p.id === 'mine').levels.push({ wood: 520, coal: 170, iron: 220, crystal: 30, obsidian: 30, gear: 15, flv: 19 }, { wood: 620, coal: 210, iron: 300, crystal: 40, gear: 30, star: 10, flv: 23 });
PADS.find((p) => p.id === 'quarry').levels.push({ wood: 450, coal: 180, iron: 120, crystal: 40, obsidian: 20, flv: 15 }, { wood: 550, coal: 220, iron: 160, crystal: 50, gear: 20, flv: 19 });
// ---- 第4章〜第10章: 地方ごとに 道・キャンプ・働き手の建物・名所の建物、村に大きな館 ----
// 章の主な資源と、その章のかまど Lv
const CH_RES = { 4: 'obsidian', 5: 'obsidian', 6: 'gear', 7: 'star', 8: 'star', 9: 'gear', 10: 'star' };
const chFurn = (c) => [2 * c + 5, Math.min(FURN_MAX, 2 * c + 6)];
// 名所の建物（2段階）。warm=完成後に暖かい範囲
const LM_BY_ITEMS = ['engine', 'flame'];
// 集め終わったときに資材なしで何段目までできるか（暖房機関は部品5つで「動かす」まで完成。永遠の灯は台座だけ）
const LM_FREE_LV = { engine: 2, flame: 1 };
const LANDMARKS = {
  forge: { qs: ['古い鍛冶場に、大鍛冶炉の炉を組もう', '大鍛冶炉に火を入れよう'], ch: 4, rg: 'volcano', at: [-8, 12], name: '⚒️ 大鍛冶炉', msgs: ['⚒️ 大鍛冶炉が組みあがった！', '⚒️ 大鍛冶炉に火が入った！谷じゅうに槌の音がひびく'], warm: 9 },
  shrine: { qs: ['森の祠を建て直そう', '森の祠に灯をともそう'], ch: 5, rg: 'forest', at: [-10, -12], name: '⛩️ 森の祠', msgs: ['⛩️ 森の祠が建ち直った！', '⛩️ 祠に灯がともった！森の木々がやさしく光る'], warm: 7 },
  engine: { qs: ['砦の古い暖房機関を修理しよう', '暖房機関を動かして、砦を暖めよう'], ch: 6, rg: 'ruins', at: [8, -10], name: '⚙️ 暖房機関', msgs: ['⚙️ 暖房機関の修理が終わった！', '⚙️ 暖房機関が動きだした！砦じゅうが暖かい'], warm: 17 },
  observatory: { qs: ['星見の丘に星見台を建てよう', '星見台の望遠鏡をのぞこう'], ch: 7, rg: 'aurora', at: [6, 8], name: '🔭 星見台', msgs: ['🔭 星見台が建った！', '🔭 望遠鏡の向こうに、春の星座が見えた'], warm: 7 },
  beaconpk: { qs: ['山頂にのろし台を組もう', '山頂ののろしに火をともそう'], ch: 8, rg: 'yeti', at: [10, 16], name: '⛰️ 山頂ののろし台', msgs: ['⛰️ 山頂にのろし台を組んだ！', '⛰️ 山頂ののろしが燃えあがった！どの地方からも見える'], warm: 8 },
  clock: { qs: ['時計塔を修理しよう', '時計塔の鐘を鳴らそう'], ch: 9, rg: 'city', at: [12, -12], name: '🕰️ 時計塔', msgs: ['🕰️ 時計塔の針が動きだした！', '🕰️ 鐘が鳴りひびいた！凍った都がよみがえる'], warm: 9 },
  flame: { qs: ['塔のふもとに永遠の灯の台座を築こう', '永遠の灯をともそう'], ch: 10, rg: 'tower', at: [-8, 0], name: '🔥 永遠の灯', msgs: ['🔥 永遠の灯の台座ができた！', '🔥 永遠の灯がともった！'], warm: 14 },
};
{
  const sc = (c) => c - 3; // 1..7
  const res = (c, n) => ({ [CH_RES[c]]: n });
  const add = (id, kind, at, levels, gate, extra) => PADS.push(P(id, kind, at.x, at.z, levels, gate, extra));
  const MANOR = [[36, 14], [-30, 24], [-34, -18], [-14, -32], [10, -34], [14, 36], [-35, 13]];
  const work = { 4: ['obsmine', 'obsmine', [-6, -14]], 5: ['lumber2', 'lumber', [-6, 14]], 6: ['gearworks', 'gearworks', [-10, 10]], 7: ['starhut', 'starhut', [-8, -14]], 9: ['gearworks2', 'gearworks', [-12, 14]] };
  for (const rg of REGIONS) {
    const c = rg.ch, j = sc(c), q0 = CH[c];
    // 見張り小屋: 地方のボスが出てくると建てられる。護衛の仲間が常駐して、働き場に近づくボスを追い払う（Lv = 護衛の人数）
    const rr = c >= 4 ? res(c, 15) : {};
    add('watch_' + rg.id, 'watch', c === 3 ? { x: 15, z: 146 } : W(rg, -22, 6), [
      { wood: 150 + 30 * j, coal: 60 + 10 * j, iron: 30 + 5 * j, crystal: 5 + 3 * j },
      { wood: 250 + 30 * j, coal: 100 + 10 * j, iron: 50 + 5 * j, crystal: 15 + 3 * j },
      { wood: 350 + 30 * j, coal: 150 + 10 * j, iron: 80 + 5 * j, crystal: 25 + 3 * j, ...rr },
    ], (s) => s.q >= (c === 3 ? CH3 + 10 : REG_BOSS_Q(c)), { rg: rg.id, title: AREAS[rg.id].name + 'の見張り小屋' });
    if (c < 4) continue;
    const r1 = c === 4 ? {} : res(c - 1, 10 + 2 * j); // 前の章の資源も少し
    add(rg.gap, 'gap', fromAxis(rg, 127, 0), [{ wood: 300 + 60 * j, coal: 150 + 30 * j, iron: 60 + 15 * j, crystal: 10 * j, ...r1 }], (s) => s.q >= q0, { rg: rg.id });
    add('camp_' + rg.id, 'outpost', W(rg, -20, -7), [{ wood: 150 + 20 * j, coal: 70 + 10 * j, iron: 25 + 5 * j, crystal: 5 * j }], (s) => s.q >= q0 + 2, { title: AREAS[rg.id].name + 'のキャンプ' });
    const wk = work[c];
    if (wk) {
      const [f1, f2] = chFurn(c), r = c === 5 ? 'obsidian' : JOB_RES[wk[1]];
      add(wk[0], wk[1], W(rg, wk[2][0], wk[2][1]), [
        { wood: 180 + 20 * j, coal: 70 + 10 * j, iron: 40 + 5 * j, crystal: 10, ...(c === 4 || c === 6 || c === 7 ? { [r]: 5 } : {}) },
        { wood: 280 + 20 * j, coal: 110 + 10 * j, iron: 60 + 5 * j, crystal: 15, [r]: 15, flv: f1 },
        { wood: 380 + 20 * j, coal: 160 + 10 * j, iron: 90 + 5 * j, crystal: 25, [r]: 30, flv: f2 },
      ], (s) => s.q >= q0 + 4);
    }
    add('manor' + j, 'manor', { x: MANOR[j - 1][0], z: MANOR[j - 1][1] }, [{ wood: 300 + 40 * j, coal: 130 + 20 * j, iron: 50 + 10 * j, crystal: 10 + 3 * j, ...res(c, 10) }], (s) => s.q >= q0 + 5);
    const [lmId, lm] = Object.entries(LANDMARKS).find(([, L]) => L.ch === c);
    add(lmId, 'landmark', W(rg, lm.at[0], lm.at[1]), [
      { wood: 300 + 50 * j, coal: 150 + 20 * j, iron: 80 + 10 * j, crystal: 20 + 5 * j, ...res(c, 20) },
      { coal: 300 + 40 * j, iron: 100 + 10 * j, crystal: 40, ...res(c, 40), flv: chFurn(c)[1] },
    // 第6章の暖房機関・第10章の永遠の灯の台座は、部品・灯のかけらを集めると資材なしで1段目ができる（1段目のマスは出さない）。
    // 永遠の灯の2段目（灯をともす）も資材は要らず、王の火を塔の中へ運ぶとできる（マスは出さない）
    ], (s) => s.q >= q0 + 7 && lmId !== 'flame' && (!LM_BY_ITEMS.includes(lmId) || (s.built[lmId] || 0) >= 1), { lm: lmId });
  }
  add('yhut', 'lodge', W(REG.yeti, -10, 12), [{ wood: 400, coal: 160, iron: 80, star: 10 }], (s) => s.q >= CH[8] + 4, { title: '山小屋', noBeds: true }); // 村の外の小屋なので寝床は増えない
  add('beacon3', 'beacon', W(REG.tower, -14, 12), [{ wood: 400, coal: 200, iron: 80, star: 10 }], (s) => s.q >= CH[10] + 4);
  add('beacon4', 'beacon', W(REG.tower, 10, -16), [{ wood: 400, coal: 200, iron: 80, star: 10 }], (s) => s.q >= CH[10] + 4);
}
// 地形（岩・氷晶・木など）の配置で避ける建設マス。後から足したマスは入れない（遊んでいる世界が変わらないように）
const WPADS = PADS.filter((p) => p.kind !== 'watch' && p.kind !== 'vtool'); // あとから足した台はワールド生成に使わない（飾りは木を離すため入れる）
// 住人は POP_MAX 人までなので、大きな館は第4〜7章の4つだけ（第8章からの館はなくした）。ワールド生成は変えないよう WPADS には残す
const MANOR_OLD = PADS.filter((p) => p.kind === 'manor' && +p.id.slice(5) > 4);
for (const p of MANOR_OLD) PADS.splice(PADS.indexOf(p), 1);
// 見張り小屋は働き場をボスから守る建物なので、働き場のない第8章・第10章の地方には置かない
const WATCH_OLD = PADS.filter((p) => p.id === 'watch_yeti' || p.id === 'watch_tower');
for (const p of WATCH_OLD) PADS.splice(PADS.indexOf(p), 1);
{
  const all = PADS.reduce((n, p) => n + bedsOf(p), BEDS_START);
  if (all !== POP_MAX) console.error('beds total', all, POP_MAX);
}
// 第3章からは木が足りず鉄・石炭が余っていた（働き手の産出: 木 105・石炭 86・鉄 64 /分 に対し、第4章の材料は 木 5570・石炭 3109・鉄 1697）。
// 第3章以降の材料（建物・かまど・装備・村の道具）は木を 1/4 減らし、減らした分を鉄（×0.35）と石炭（×0.2）に回して、3つがそろう時間を近づける
// 第3・4章は木を 1/4、第5・6章は 15%、第7章からは 8% 減らす（後の章ほど木こり小屋が強く、鉄の産出は頭打ちなので減らす量も小さく）
const WOOD_CUT = (c) => (c <= 4 ? 0.25 : c <= 6 ? 0.15 : 0.06), WOOD_TO = { iron: 0.4, coal: 0.1 };
// その材料が使われるおおよその章: かまど Lv の条件と、要る資源が解放される章から
const costCh = (c, flvNeed = c.flv || 0) => Math.max(3, flvNeed > 12 ? Math.floor((flvNeed - 5) / 2) : flvNeed > 10 ? 3 : 0,
  ...['crystal', 'obsidian', 'gear', 'star'].filter((t) => c[t]).map((t) => ({ crystal: 3, obsidian: 4, gear: 6, star: 7 })[t]));
const shifted = new WeakSet();
function shiftWood(c, flvNeed) {
  if (!c || shifted.has(c)) return c;
  shifted.add(c);
  const m = Math.round(((c.wood || 0) * WOOD_CUT(costCh(c, flvNeed))) / 5) * 5;
  if (m <= 0) return c;
  c.wood -= m;
  for (const t in WOOD_TO) c[t] = (c[t] || 0) + Math.round((m * WOOD_TO[t]) / 5) * 5;
  return c;
}
const lateCost = (c) => !!c && ['crystal', 'obsidian', 'gear', 'star'].some((t) => c[t]);
{
  FURN.forEach((f, lv) => { if (lateCost(f?.cost)) shiftWood(f.cost, lv); });
  FURN_OLD.forEach((c, i) => shiftWood(c, FURN_MAX + 1 + i));
  const i3 = PADS.findIndex((p) => p.id === 'glacier');
  PADS.forEach((p, i) => { for (const c of p.levels || []) if ((i >= i3 && p.id !== 'deco1') || lateCost(c)) shiftWood(c); });
  for (const k in VTOOLS) for (const c of VTOOLS[k].cost) if (lateCost(c)) shiftWood(c);
  for (const k in UPS) { const f = UPS[k].cost; UPS[k].cost = (n) => { const c = f(n); return lateCost(c) ? shiftWood(c) : c; }; }
}
const BOSS_Q = CH2 + 12, BEAR_Q = CH3 + 10;
const CARAVAN = { x: -127, z: 20 }; // 遭難したキャラバン（湖の向こう）
const PILE = {
  wood: { x: 3.6, z: 3.2 }, coal: { x: 5.2, z: 3.2 }, meat: { x: 6.8, z: 3.2 }, iron: { x: 5.2, z: 5.5 }, crystal: { x: 6.8, z: 5.5 },
  obsidian: { x: 3.6, z: 5.5 }, gear: { x: 3.6, z: 7.8 }, star: { x: 5.2, z: 7.8 },
};

// 鉱山トロッコ: 採鉄所そばの積み場から北の峠を通って村の北の終点まで
const RAIL = [[-5.8, -101.5], [-5.8, -97], [-3, -86], [-3, -17]];
const RAIL_SEG = RAIL.slice(1).map(([x, z], i) => Math.hypot(x - RAIL[i][0], z - RAIL[i][1]));
const RAIL_LEN = RAIL_SEG.reduce((a, b) => a + b, 0);
const CART_DOCK = 2.5; // 積み場（線路の始点からの距離）
const CART_DROP = { x: -4.3, z: -99 }; // 荷を降ろす所（積み場の横）
const CART_LV = [null, { cap: 12, v: 6 }, { cap: 24, v: 9 }, { cap: 36, v: 12 }];
const CART_WAIT = 40; // 満杯にならなくても、この秒数たつと出発
function railAt(d) {
  d = Math.max(0, Math.min(RAIL_LEN, d));
  for (let i = 0; i < RAIL_SEG.length; i++) {
    if (d <= RAIL_SEG[i] || i === RAIL_SEG.length - 1) {
      const [ax, az] = RAIL[i], [bx, bz] = RAIL[i + 1], k = Math.min(1, d / RAIL_SEG[i]);
      return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, a: Math.atan2(bx - ax, bz - az) };
    }
    d -= RAIL_SEG[i];
  }
}
const railDist = (x, z) => {
  let m = 1e9;
  for (let i = 0; i < RAIL_SEG.length; i++) {
    const [ax, az] = RAIL[i], [bx, bz] = RAIL[i + 1], dx = bx - ax, dz = bz - az;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    m = Math.min(m, Math.hypot(x - ax - dx * k, z - az - dz * k));
  }
  return m;
};

const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// 尾根の高さの係数（峠の道の上は 0）
function ridgeMask(x, z) {
  let m = 1;
  for (const p of PASSES) {
    if (x * p.dx + z * p.dz < 30) continue;
    m = Math.min(m, sstep(PASS_W, PASS_W + 5, Math.abs(z * p.dx - x * p.dz)));
  }
  return m;
}
function groundH(x, z, sea = true) {
  const r = Math.hypot(x, z);
  let h = 0;
  if (r > WORLD_R && r < RIDGE_OUT) {
    const k = (r - WORLD_R) / (RIDGE_OUT - WORLD_R);
    // ふもとはゆるやかに立ち上げる（急に折れるとマスの形どおりに明暗がカクカク出る）
    h = Math.pow(Math.sin(k * Math.PI), 0.7) * sstep(0, 0.3, k) * sstep(1, 0.7, k) * (5 + Math.sin(x * 0.31) * Math.cos(z * 0.27) * 1.8) * ridgeMask(x, z);
  }
  const e = r - OUTER_R - 3;
  if (e > 0) {
    let o = Math.pow(e / 8, 1.6) * (2.2 + Math.sin(x * 0.2) * Math.cos(z * 0.23) * 1.2) * (1 - sstep(SEA_Z - 8, SEA_Z + 2, z));
    // 地方の盆地と裂け目は平らで、まわりの崖はカメラをさえぎらない高さまで
    const d = regDist(x, z);
    if (d < 60) o = Math.min(o, Math.max(0, d - 0.5) * 0.55);
    if (sea) o *= 1 - isleSea(x, z);
    h += o;
  }
  return h;
}
const southK = (x, z) => (z < 110 ? 0 : Math.max(sstep(SEA_Z - 8, SEA_Z + 2, z), sstep(6, 0.5, rDist(REG.coast, x, z))));

export function createGame({ canvas, root, labelsEl, ui, map = () => null }) {
  const snd = createAudio();
  // 位置つき効果音（プレイヤーから遠いほど小さく、16m 以上は鳴らさない）
  const sLast = {};
  const sAt = (name, x, z, v = 1) => { const d = Math.hypot(x - player.x, z - player.z), now = performance.now(); if (d < 16 && !(now - (sLast[name] || 0) < 35)) { sLast[name] = now; snd.play(name, v * (1 - d / 16)); } };
  // =====================================================================
  // セーブデータ
  // =====================================================================
  const fresh = () => ({
    v: 1, q1v: 2, axeV: 2, q: 0, day: 1, time: 6, fuel: 0, everLit: false, built: {}, paid: {}, decoPick: {}, decoFree: {}, // decoPick = 飾りのマスごとに選んだ物、decoFree = クリア後に自由に置いた飾りの場所（id → [x, z]）
    stock: Object.fromEntries(TYPES.map((t) => [t, 0])), pop: 2, rescued: 0, kills: 0, coalFed: 0,
    blizzDone: 0, nextBlizz: 0, best: 1,
    // 第2章（古いセーブにはないので、読み込み時にこの初期値で補われる）
    found: {}, ironIn: 0, caravan: 4, bossKills: 0, bossDay: 0, ch2: false,
    // 第3章
    crystalIn: 0, wreck: 6, travel: 5, bearKills: 0, bearDay: 0, ch3: false,
    // 第4章〜: 運んだ資源の数、助けを待つ人たち、ボスの撃破数（k_）と日（d_）、見た章、エンディング
    obsidianIn: 0, gearIn: 0, starIn: 0,
    miners: 5, kids: 5, soldiers: 6, nomads: 5, climbers: 5, citizens: 8, captives: 6,
    // 第6〜10章の章ごとの遊び: 見つけた部品・灯したのろし・とかした扉（番号）、届けた灯のかけら。寄り道: 村に住みついた小さな動物
    parts6: [], cairns8: [], doors9: [], embers10: 0, pets: [],
    chSeen: 1, spring: false, ended: false, // ended: エンドロールを見た
    // トロッコ: 積み場で待っている荷と、走っている荷（種類ごとの数）
    cartWait: {}, cartRide: {},
    // 犬ぞり: 連れ帰った犬（id → 1）、🛷 をオフにしているか
    dogs: {}, sledOff: false,
    // プレイの記録（クリア後のサマリ用）: 遊んだ実時間（秒）、倒れた回数、章をクリアした日、クリアした日時
    playSec: 0, faints: 0, chDay: {}, clearAt: 0,
    // プレイヤー自身の行動の記録: 自分で集めた資材（種類別）、自分でたおしたオオカミ・ボス、温泉に浸かった回数、歩いた・犬ぞりで走った距離（m）
    me: { got: {}, kills: 0, boss: 0, baths: 0, walk: 0, sled: 0 },
    // 仲間の力（修行で上がる Lv と、いまの修行の進み）
    ally: { lv: 0, p: 0 },
    // バランス調整用のデバッグ記録（画面には出さない）: 手に入れた資材（入手元ごと）、使った資材（使い道ごと）、日ごとの在庫の記録
    dbg: { gain: {}, spend: {}, log: [] },
    // 残り資材メモ: 立ったマスの [id, そのときの Lv]（新しい順、最大 MEMO_N 件。古いものから上書き）
    memo: [],
  });
  let upRefund = null; // 打ち止めより上の Lv だった古いセーブに返した装備と材料
  const load = () => {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && s.v === 1) {
        const o = { ...fresh(), ...s, stock: { ...fresh().stock, ...s.stock } };
        // 交易所（廃止）に途中まで置いた鉄は資材置き場に返す
        for (const id of ['trade_wood', 'trade_coal']) { const pd = o.paid?.[id]; if (pd?.iron) o.stock.iron += pd.iron; if (o.paid) delete o.paid[id]; }
        // 自分の記録を取りはじめる前のセーブ: 記録はこの日から数える（サマリに「◯月◯日から」と出す）
        if (s.me == null) o.recFrom = Date.now();
        o.me = { ...fresh().me, ...o.me, got: { ...(o.me?.got || {}) } };
        o.ally = { ...fresh().ally, ...o.ally };
        // デバッグ記録を取りはじめる前のセーブ: いつから数えたかを残す
        if (s.dbg == null) o.dbgFrom = { at: Date.now(), day: o.day, q: o.q, stock: { ...o.stock } };
        o.dbg = { gain: { ...o.dbg?.gain }, spend: { ...o.dbg?.spend }, log: [...(o.dbg?.log || [])] };
        // 古いセーブ: 白熊の記録と見た章を新しい形へ
        if (o.k_bear == null) { o.k_bear = o.bearKills || 0; o.d_bear = o.bearDay || 0; }
        o.chSeen = Math.max(o.chSeen || 1, o.ch3 ? 3 : o.ch2 ? 2 : 1);
        // 最終章の「ボス・人数・かまど」の順を入れかえた: そのあたりにいたセーブは、ボスの手前からやり直す（済んだものは自動で進む）
        if (o.q >= CH[10] + 9 && o.q <= CH[10] + 11) o.q = CH[10] + 9;
        // 第1章の後半（オオカミ〜かまど Lv6）の順を入れかえ、寒波のクエストをかまど Lv5 にした: そのあたりにいた古いセーブはオオカミのクエストからやり直す（済んだものは自動で進む）
        if (s.q1v == null && o.q >= 11 && o.q < CH[2]) o.q = 11;
        o.q1v = 2;
        // 斧は Lv20 → Lv15 になった（Lv11 から先は前の数段ぶんをまとめた）: 同じ強さ以下で一番上の段にして、まとめた段の途中まで上げていた分の材料を返す
        if ((s.axeV || 0) < 2) {
          const bl = o.built.up_axe || 0;
          if (bl > 10) {
            o.built = { ...o.built }; o.stock = { ...o.stock };
            const k = bl > 20 ? bl : axeK20(bl); // Lv20 を超えていたら Lv25 まであった頃のセーブ
            let n = 10; while (n < 15 && AXE_STEPS[n - 10].at(-1) <= k) n++;
            const back = {};
            if (n < 15) for (const j of AXE_STEPS[n - 10]) if (j <= k) for (const [t, v] of Object.entries(axeOldCost(j))) if (t !== 'flv') back[t] = (back[t] || 0) + v;
            o.built.up_axe = n;
            for (const t in back) o.stock[t] = (o.stock[t] || 0) + back[t];
            if (Object.keys(back).length) (upRefund ||= []).push(['axe', back]);
          }
        }
        o.axeV = 2;
        // ブーツとコートは Lv10、斧は Lv15、犬ぞりは Lv4、村の道具（かご・働き手の道具・かんじき）は Lv3 で打ち止めになった（かまどは Lv25）: 上の Lv に払った材料を資材置き場へ返す
        o.built = { ...o.built }; o.paid = { ...o.paid }; o.stock = { ...o.stock };
        if ((o.built.furnace || 0) >= FURN_MAX) o.furn26 = 1; // Lv26 にしていた: 最終章でかまどの代わりに入った修行はとばす
        for (const k of ['furnace', 'boots', 'coat', 'axe', 'sled', 'basket', 'pick', 'shoes']) {
          const furn = k === 'furnace', sled = k === 'sled', vt = !!VT_OLD[k];
          const id = furn ? k : sled ? 'kennel' : vt ? 'vt_' + k : 'up_' + k, bl = o.built[id] || 0;
          const bmax = furn ? FURN_MAX - 1 : sled ? SLED_MAX : vt ? VTOOLS[k].cost.length : UPS[k].max;
          if (bl < bmax) continue;
          const back = {};
          const addC = (c) => { for (const t of TYPES) if (c[t]) back[t] = (back[t] || 0) + c[t]; };
          for (let n = bmax + 1; n <= bl; n++) addC(furn ? FURN_OLD[n - FURN_MAX] || {} : sled ? SLED_OLD[n - 5] || {} : vt ? VT_OLD[k][n - 4] || {} : UPS[k].cost(n));
          if (o.paid[id]) { addC(o.paid[id]); delete o.paid[id]; }
          o.built[id] = bmax;
          for (const t in back) o.stock[t] = (o.stock[t] || 0) + back[t];
          if (Object.keys(back).length) (upRefund ||= []).push([k, back]);
        }
        o.fuel = Math.min(o.fuel, FURN[flvOf(o)].max); // かまどの Lv が下がったら燃料の上限も下がる
        // ダイナマイトは廃止: 残っていた本数と火薬小屋に途中まで置いた材料を資材置き場へ返す
        {
          const back = {};
          const n = o.dyn || 0;
          if (n > 0) for (const t in DYN_OLD_COST) back[t] = DYN_OLD_COST[t] * n;
          const pd = o.paid.dynamite;
          if (pd) for (const t of TYPES) if (pd[t]) back[t] = (back[t] || 0) + pd[t];
          delete o.dyn; delete o.dynHelp; delete o.paid.dynamite; delete o.built.dynamite;
          for (const t in back) o.stock[t] = (o.stock[t] || 0) + back[t];
          if (Object.keys(back).length) (upRefund ||= []).push(['dyn', back]);
        }
        // 第8章からの大きな館はなくした: 建てていたら（途中まで払っていたら）材料を資材置き場へ返す
        {
          const back = {};
          const addC = (c) => { for (const t of TYPES) if (c[t]) back[t] = (back[t] || 0) + c[t]; };
          for (const p of MANOR_OLD) {
            if (o.built[p.id]) addC(p.levels[0]);
            else if (o.paid[p.id]) addC(o.paid[p.id]);
            delete o.built[p.id]; delete o.paid[p.id];
          }
          for (const t in back) o.stock[t] = (o.stock[t] || 0) + back[t];
          if (Object.keys(back).length) (upRefund ||= []).push(['manor', back]);
        }
        // 第8章・第10章の見張り小屋はなくした: 払った材料（建てた段ぜんぶと置きかけの分）を資材置き場へ返す
        {
          const back = {};
          const addC = (c) => { for (const t of TYPES) if (c[t]) back[t] = (back[t] || 0) + c[t]; };
          for (const p of WATCH_OLD) {
            for (let n = 0; n < (o.built[p.id] || 0); n++) addC(p.levels[n]);
            if (o.paid[p.id]) addC(o.paid[p.id]);
            delete o.built[p.id]; delete o.paid[p.id];
          }
          for (const t in back) o.stock[t] = (o.stock[t] || 0) + back[t];
          if (Object.keys(back).length) (upRefund ||= []).push(['watch', back]);
        }
        // 飾りは3つの場所から選ぶ形になった: 前の滑り台・温泉は1つ目、ツリーは3つ目の場所へ。1つ目に両方あったら温泉の材料を返す。途中まで置いた材料も返す
        {
          const back = {};
          const addC = (c) => { for (const t of TYPES) if (c[t]) back[t] = (back[t] || 0) + c[t]; };
          o.decoPick = { ...o.decoPick };
          for (const [id, slot] of [['slide', 'deco1'], ['xtree', 'deco3'], ['onsen', 'deco1']]) {
            const k = 'deco_' + id;
            if (o.built[k]) { if (o.built[slot]) addC(DECO_OLD[id]); else { o.built[slot] = 1; o.decoPick[slot] = id; } }
            else if (o.paid[k]) addC(o.paid[k]);
            delete o.built[k]; delete o.paid[k];
          }
          for (const t in back) o.stock[t] = (o.stock[t] || 0) + back[t];
          if (Object.keys(back).length) (upRefund ||= []).push(['deco', back]);
        }
        // クリア後に自由に置く飾りの資材を見直した: 置きかけの飾りに、新しい量より多く（または要らなくなった資材を）運んでいたら、その分を資材置き場へ返す
        // （どの飾りも前より増えた資材があるので、返したあとに「もうそろっている」マスは残らない）
        {
          const back = {};
          for (const d of DECO_SLOTS) for (const id of d.opts) {
            const pd = o.paid['free_' + id];
            if (!pd || o.built['free_' + id]) continue;
            const now = (o.paid['free_' + id] = { ...pd });
            for (const t of TYPES) {
              const over = (now[t] || 0) - (FREE_COST[d.id][t] || 0);
              if (over > 0) { now[t] -= over; back[t] = (back[t] || 0) + over; }
            }
          }
          for (const t in back) o.stock[t] = (o.stock[t] || 0) + back[t];
          if (Object.keys(back).length) (upRefund ||= []).push(['freedeco', back]);
        }
        // 2つ目の採鉄所はなくし、1つ目の採鉄所の Lv4〜6 にした: 建てていた Lv は1つ目に足す（最大 Lv6）。途中まで置いた材料は資材置き場へ返す
        {
          const l2 = o.built.ironmine2 || 0;
          if (l2) o.built.ironmine = Math.min(6, (o.built.ironmine || 0) + l2);
          const pd = o.paid.ironmine2;
          if (pd) for (const t of TYPES) if (pd[t]) o.stock[t] = (o.stock[t] || 0) + pd[t];
          if (l2 && o.paid.ironmine) { for (const t of TYPES) if (o.paid.ironmine[t]) o.stock[t] = (o.stock[t] || 0) + o.paid.ironmine[t]; delete o.paid.ironmine; }
          delete o.built.ironmine2; delete o.paid.ironmine2;
        }
        // かまど Lv6 の肉を減らした（100 → 60）: それより多く運んでいた分は資材置き場へ返す。
        // 返したあとに材料がそろっていたら Lv6 にする（材料が届いたときにしか完成しないので、そのままだと進めなくなる）
        if (flvOf(o) === 5 && o.paid.furnace) {
          const c = FURN[6].cost, pd = (o.paid.furnace = { ...o.paid.furnace }), over = (pd.meat || 0) - c.meat;
          if (over > 0) { pd.meat -= over; o.stock.meat = (o.stock.meat || 0) + over; (upRefund ||= []).push(['furn6', { meat: over }]); }
          if (TYPES.every((t) => (pd[t] || 0) >= (c[t] || 0))) { o.built.furnace = 5; delete o.paid.furnace; }
        }
        // 住人は POP_MAX 人まで: 超えていたら（まだ迎えていない課題の団体のぶんもあけて）丸める
        {
          const f = fresh();
          const wait = GROUP_KEYS.reduce((n, k) => n + Math.max(0, o[k] ?? f[k]), 0);
          o.pop = Math.max(2, Math.min(o.pop, POP_MAX - wait));
        }
        // 迷い犬は 4匹（第3〜6章）になった: 第7・8章の犬を連れ帰っていたら、まだいない犬に数え直す
        o.dogs = { ...o.dogs };
        for (const old of ['aurora', 'yeti']) {
          if (!o.dogs[old]) continue;
          delete o.dogs[old];
          const miss = ['coast', 'volcano', 'forest', 'ruins'].find((id) => !o.dogs[id]);
          if (miss) o.dogs[miss] = 1;
        }
        return o;
      }
    } catch {}
    return fresh();
  };
  let S = load();
  // デバッグ記録: book = 'gain'（入手元ごと）/ 'spend'（使い道ごと）
  const dbgAdd = (book, key, t, n = 1) => { const m = (S.dbg[book][key] ||= {}); m[t] = (m[t] || 0) + n; };
  if (upRefund) for (const [k, back] of upRefund) for (const t in back) dbgAdd('gain', 'refund_' + k, t, back[t]);
  let carryNow = null; // 背負っている荷を種類ごとに数える（プレイヤーができてから入る）
  const save = () => { if (carryNow) S.carry = carryNow(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch {} };
  const flv = () => flvOf(S);
  const heatR = () => FURN[flv()].r;
  const maxFuel = () => FURN[flv()].max;
  const lit = () => S.fuel > 0;
  // 火の強さ 0..1: 燃料が半分以上なら 1、そこから減るほど弱まる。暖かい円の大きさ・かまどのそばの気温・温まる速さに効く
  const fireK = () => Math.max(0, Math.min(1, S.fuel / maxFuel() / 0.5));
  const heatTarget = () => lit() ? Math.max(Math.min(6, heatR()), heatR() * (0.4 + 0.6 * fireK())) : 0;
  const up = (k) => S.built['up_' + k] || 0;
  const upSum = () => Object.keys(UPS).reduce((n, k) => n + up(k), 0);
  // 「このクエストが出てから」数えるクエスト用: 出たときの値を S.qBase に覚えておく
  const qBase = () => (S.qBaseQ === S.q ? S.qBase : 0);
  const markQBase = () => { const q = QUESTS[S.q]; if (q?.base && S.qBaseQ !== S.q) { S.qBaseQ = S.q; S.qBase = q.base(); } };
  const beds = () => PADS.reduce((n, p) => n + (S.built[p.id] ? bedsOf(p) : 0), BEDS_START);
  const passOpen = (i) => S.built[PASSES[i].id] > 0;
  const anyPass = () => PASSES.some((_, i) => passOpen(i));
  const regOpen = (rg) => S.built[rg.gap] > 0;
  const southOpen = () => regOpen(REG.coast);
  const rIn = (rg) => fromAxis(rg, OUTER_R - 12, 0), rOut = (rg) => fromAxis(rg, rg.D - rg.R + 3, 0);

  let seed = 20261208;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const R = Math.random;

  // =====================================================================
  // 描画の土台
  // =====================================================================
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // 画素の細かさは 1.5倍まで（スマホでは見た目はほぼ同じで、塗る量が約半分になる）
  const DPR_MAX = 1.5;
  renderer.setPixelRatio(Math.min(devicePixelRatio, DPR_MAX));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const DAY_SKY = new THREE.Color(0xd3e1ee), NIGHT_SKY = new THREE.Color(0x18213a), BLIZ_SKY = new THREE.Color(0xc9d2dc);
  scene.background = DAY_SKY.clone();
  scene.fog = new THREE.Fog(0xd3e1ee, 30, 90);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 300);
  const hemi = new THREE.HemisphereLight(0xeef4ff, 0x8fa4bd, 1.7);
  const sun = new THREE.DirectionalLight(0xfff6ea, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 100 });
  sun.shadow.bias = -0.0006;
  scene.add(hemi, sun, sun.target);
  const fireLight = new THREE.PointLight(0xff8a3a, 0, 40, 1);
  fireLight.position.set(0, 4, 0);
  scene.add(fireLight);
  // 同じ形の部品をまとめて描く（ドローコールを減らす。影はそのまま）
  const batcher = createBatcher(scene, camera, sun);

  const matCache = new Map();
  const lam = (c) => {
    if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
    return matCache.get(c);
  };
  const vc = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // 部品を色付きで作って merge（1メッシュ=1ドローコール）
  const part = (geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    g.scale(s[0], s[1], s[2]); g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); g.translate(p[0], p[1], p[2]);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const merged = (parts) => mergeGeometries(parts);
  const meshOf = (geo, mat = vc) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const Cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
  const Ico = (r) => new THREE.DodecahedronGeometry(r);

  // ---------- 形 ----------
  const SNOW = 0xf3f7fd, WOOD = 0x7a5132, DARK = 0x3b2a1e, PINE = 0x2c5a4c, STONE = 0x6d7584;
  const TREE = merged([
    part(Cyl(0.16, 0.22, 1.0, 6), WOOD, [0, 0.5, 0]),
    part(Cone(1.25, 1.5, 7), PINE, [0, 1.55, 0]),
    part(Cone(0.95, 0.5, 7), SNOW, [0, 2.0, 0]),
    part(Cone(1.0, 1.3, 7), 0x336a58, [0, 2.3, 0]),
    part(Cone(0.72, 0.45, 7), SNOW, [0, 2.75, 0]),
    part(Cone(0.7, 1.1, 7), PINE, [0, 3.0, 0]),
    part(Cone(0.38, 0.5, 7), SNOW, [0, 3.35, 0]),
  ]);
  const STUMP = merged([
    part(Cyl(0.2, 0.25, 0.35, 7), WOOD, [0, 0.17, 0]),
    part(Cyl(0.19, 0.19, 0.04, 7), 0xd2ad78, [0, 0.36, 0]),
    part(Ico(0.35), SNOW, [0.3, 0.05, 0.1], [0, 0, 0], [1, 0.4, 1]),
  ]);
  const coalBits = [[0.55, 0.75, 0.45], [-0.5, 0.6, 0.5], [0.2, 0.45, 0.85], [-0.6, 0.85, -0.3], [0.65, 0.5, -0.4], [0, 1.0, 0.55]];
  const ROCK = merged([
    part(Ico(0.95), STONE, [0, 0.5, 0], [0, 0, 0], [1, 0.75, 1]),
    part(Ico(0.6), 0x5b6270, [0.75, 0.35, 0.35]),
    part(Ico(0.62), SNOW, [0, 1.0, 0], [0, 0, 0], [1, 0.32, 1]),
    ...coalBits.map((p) => part(Ico(0.2), 0x1c1e24, p)),
  ]);
  const IRON_ROCK = merged([
    part(Ico(0.95), 0x6a6470, [0, 0.5, 0], [0, 0, 0], [1, 0.8, 1]),
    part(Ico(0.6), 0x5a5560, [-0.7, 0.35, 0.3]),
    part(Ico(0.6), SNOW, [0, 1.05, 0], [0, 0, 0], [1, 0.3, 1]),
    ...coalBits.map((p) => part(Ico(0.2), 0xc0602a, p)),
  ]);
  // 氷の釣り穴（full=穴があいている / stub=凍りついた）
  const FISH_HOLE = merged([
    part(Cyl(0.85, 0.95, 0.12, 10), 0xdff3fb, [0, 0.03, 0]),
    part(Cyl(0.55, 0.55, 0.14, 10), 0x1d4a66, [0, 0.04, 0]),
    part(Box(0.06, 0.9, 0.06), WOOD, [0.75, 0.45, 0], [0, 0, -0.35]),
    part(Box(0.02, 0.6, 0.02), 0xdddddd, [0.45, 0.45, 0]),
  ]);
  const FISH_ICE = merged([part(Cyl(0.85, 0.95, 0.12, 10), 0xeaf6fb, [0, 0.03, 0]), part(Cyl(0.55, 0.55, 0.13, 10), 0xc4e2ef, [0, 0.04, 0])]);
  // 氷晶の岩（青い結晶の柱）
  const CRY = 0x8fe3ff, CRY2 = 0xc8f4ff;
  const CRYSTAL_ROCK = merged([
    part(Ico(0.9), 0xb7d6e6, [0, 0.4, 0], [0, 0, 0], [1, 0.6, 1]),
    part(Ico(0.5), SNOW, [0.3, 0.75, -0.2], [0, 0, 0], [1, 0.4, 1]),
    part(Cyl(0.16, 0.24, 1.6, 6), CRY, [0, 1.1, 0], [0.12, 0, 0.1]),
    part(Cyl(0.12, 0.2, 1.1, 6), CRY2, [0.45, 0.8, 0.2], [0.2, 0, -0.5]),
    part(Cyl(0.11, 0.18, 1.0, 6), CRY, [-0.45, 0.75, 0.15], [-0.1, 0, 0.55]),
    part(Cyl(0.1, 0.16, 0.8, 6), CRY2, [0.05, 0.7, 0.5], [0.6, 0, 0]),
  ]);
  const ICE_CHIP = merged([
    part(Ico(0.5), 0xb7d6e6, [0, 0.15, 0], [0, 0, 0], [1, 0.35, 1]),
    part(Cyl(0.08, 0.12, 0.35, 6), CRY, [0.2, 0.2, 0.1], [0.3, 0, 0.2]),
  ]);
  // 黒曜石（黒くつやのある石）・がらくたの山（歯車）・星のかけら（夜だけ光る）
  const OBS = 0x1d1a22, OBS2 = 0x3a3346;
  const OBS_ROCK = merged([
    part(Ico(0.9), 0x4a4440, [0, 0.4, 0], [0, 0, 0], [1, 0.6, 1]),
    part(Cone(0.3, 1.3, 4), OBS, [0, 0.95, 0], [0.15, 0.4, 0.1]), part(Cone(0.24, 1.0, 4), OBS2, [0.4, 0.75, 0.2], [0.3, 0, -0.5]),
    part(Cone(0.22, 0.9, 4), OBS, [-0.45, 0.7, 0.1], [-0.1, 0.9, 0.55]), part(Ico(0.25), 0xff7a2a, [0.2, 0.35, 0.55]),
  ]);
  const gearGeo = (r, c, p, rot = [Math.PI / 2, 0, 0]) => [part(Cyl(r, r, 0.12, 10), c, p, rot), ...[0, 1, 2, 3, 4, 5].map((i) => part(Box(r * 0.45, r * 0.3, 0.12), c, [p[0] + Math.cos(i * 1.05) * r, p[1] + Math.sin(i * 1.05) * r, p[2]], [0, 0, i * 1.05]))];
  const SCRAP = merged([
    part(Ico(0.9), 0x6b5a4a, [0, 0.35, 0], [0, 0, 0], [1.1, 0.55, 1]),
    part(Box(0.9, 0.15, 0.5), 0x7a4a2a, [0.1, 0.7, 0], [0.3, 0.4, 0.2]), part(Box(0.12, 0.9, 0.12), 0x55504a, [-0.4, 0.8, 0.2], [0.4, 0, 0.3]),
    ...gearGeo(0.32, 0xa08a5a, [0.3, 0.85, 0.35], [0.4, 0.3, 0]), ...gearGeo(0.22, 0x8a8f99, [-0.3, 0.65, -0.35], [1.2, 0, 0.4]),
    part(Ico(0.45), SNOW, [-0.2, 0.8, -0.1], [0, 0, 0], [1, 0.35, 1]),
  ]);
  const STAR_ROCK = merged([
    part(Ico(0.7), 0x9a9ab0, [0, 0.3, 0], [0, 0, 0], [1, 0.5, 1]),
    part(Ico(0.32), 0xfff19a, [0, 0.75, 0]), part(Ico(0.2), 0xffe46a, [0.35, 0.55, 0.15]), part(Ico(0.17), 0xfff6c8, [-0.3, 0.6, -0.1]),
  ]);
  const DARK_CHIP = merged([part(Ico(0.45), 0x55524f, [0, 0.12, 0], [0, 0, 0], [1, 0.35, 1])]);
  const PEBBLE = merged([
    part(Ico(0.5), STONE, [0, 0.15, 0], [0, 0, 0], [1, 0.35, 1]),
    part(Ico(0.3), 0x5b6270, [0.5, 0.1, 0.2], [0, 0, 0], [1, 0.5, 1]),
  ]);
  const ITEM_GEO = {
    wood: merged([part(Cyl(0.11, 0.11, 0.62, 6), 0x8a5a36, [0, 0, 0], [0, 0, Math.PI / 2]), part(Cyl(0.1, 0.1, 0.63, 6), 0xd9b27c, [0, 0, 0], [0, 0, Math.PI / 2], [0.6, 1, 0.6])]),
    coal: merged([part(Ico(0.17), 0x24262c), part(Ico(0.12), 0x3a3d45, [0.12, 0.02, 0.05])]),
    meat: merged([part(Ico(0.17), 0xb8473b, [0, 0, 0], [0, 0, 0], [1.3, 0.8, 1]), part(Cyl(0.04, 0.04, 0.3, 5), 0xf4ede0, [0.22, 0, 0], [0, 0, Math.PI / 2])]),
    iron: merged([part(Ico(0.17), 0x6a6470, [0, 0, 0], [0, 0, 0], [1.2, 0.85, 1]), part(Ico(0.09), 0xc0602a, [0.1, 0.07, 0.06]), part(Ico(0.08), 0xc0602a, [-0.09, 0.05, -0.07])]),
    obsidian: merged([part(Cone(0.12, 0.34, 4), OBS, [0, 0, 0], [0, 0.4, 0.3]), part(Cone(0.1, 0.26, 4), OBS2, [0.1, -0.03, 0.05], [0.4, 0, -0.6])]),
    gear: merged(gearGeo(0.13, 0xa08a5a, [0, 0, 0])),
    star: merged([part(Ico(0.13), 0xffe46a), part(Ico(0.08), 0xfff6c8, [0.08, 0.06, 0.04])]),
    crystal: merged([part(Cyl(0.07, 0.1, 0.36, 6), CRY, [0, 0.02, 0], [0, 0, 0.25]), part(Cyl(0.06, 0.08, 0.26, 6), CRY2, [0.1, -0.02, 0.05], [0.3, 0, -0.5]), part(Cyl(0.05, 0.07, 0.22, 6), CRY, [-0.1, -0.03, -0.04], [-0.3, 0, 0.6])]),
  };
  const makeItem = (t) => { const m = new THREE.Mesh(ITEM_GEO[t], vc); m.castShadow = true; return m; };

  // =====================================================================
  // 地面・背景
  // =====================================================================
  let groundGeo = null, groundBase = null; // 雪解けで地面の色を変えるときの元の色
  {
    const g = new THREE.PlaneGeometry(620, 620, 248, 248); // 124 だと雪山の斜面がカクカクになるので元の細かさ
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 10); // 外側の地方と南の凍った海まで
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const rgCol = Object.fromEntries(REGIONS.map((rg) => [rg.id, new THREE.Color(rg.ground || 0xffffff)]));
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, groundH(x, z));
      const n = Math.sin(x * 0.9 + z * 0.4) * Math.cos(z * 0.7 - x * 0.3) * 0.5 + 0.5;
      c.setHSL(0.58, 0.35, 0.9 + n * 0.07);
      // 凍った湖は青く、温泉のまわりは雪が解けて土が見える
      const dl = Math.hypot(x - AREAS.lake.x, z - AREAS.lake.z);
      if (dl < LAKE_R + 2) c.lerp(new THREE.Color().setHSL(0.54, 0.6, 0.8 + n * 0.06), sstep(LAKE_R + 2, LAKE_R - 1, dl));
      const ds = Math.hypot(x - AREAS.spring.x, z - AREAS.spring.z);
      if (ds < SPRING_R + 6) c.lerp(new THREE.Color(0x8a8a7a), sstep(SPRING_R + 6, SPRING_R + 1, ds) * 0.7);
      // 南の凍った海（青い氷）と灯台の岬の岩場
      if (z > SEA_Z - 4) c.lerp(new THREE.Color().setHSL(0.55, 0.55, 0.78 + n * 0.08), sstep(SEA_Z - 4, SEA_Z + 1, z));
      const dc = Math.hypot(x - AREAS.cape.x, z - AREAS.cape.z);
      if (dc < 7) c.lerp(new THREE.Color(0x7d8794), sstep(7, 4.5, dc) * 0.8);
      // 第10章の島のまわりの海（青い氷）
      const si = isleSea(x, z);
      if (si > 0) c.lerp(new THREE.Color().setHSL(0.56, 0.58, 0.66 + n * 0.08), si * sstep(-0.5, 2.5, rDist(ISLE, x, z)));
      // 外側の地方の地面の色
      if (Math.hypot(x, z) > OUTER_R - 4) for (const rg of REGIONS) {
        if (!rg.ground) continue;
        const d = rDist(rg, x, z);
        if (d < 4 && alongOf(rg, x, z) > 132) c.lerp(rgCol[rg.id], sstep(rg === ISLE ? 1 : 4, rg === ISLE ? -1.5 : -3, d) * rg.groundK * (0.85 + n * 0.3));
      }
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // 法線は地面の高さの式から直接求める（マスの三角形の向きに引きずられず、斜面の明暗がなめらかになる）
    {
      const nor = new Float32Array(pos.count * 3), E = 0.4;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const nx = groundH(x - E, z) - groundH(x + E, z), nz = groundH(x, z - E) - groundH(x, z + E), ny = 2 * E, l = Math.hypot(nx, ny, nz);
        nor[i * 3] = nx / l; nor[i * 3 + 1] = ny / l; nor[i * 3 + 2] = nz / l;
      }
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    }
    groundGeo = g; groundBase = col.slice();
    const ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    ground.receiveShadow = true;
    scene.add(ground);

    // 飾りは方角ごとにまとめる（見えない方角は描かない）
    const SECT = 10, sect = Array.from({ length: SECT + 1 }, () => []);
    // 島のまわりの海には木も山も置かない。乱数の順は変えない（変えると、みんなの世界の木や鉱石の場所がずれる）
    const putLand = (geo, x, z) => { if (isleSea(x, z) <= 0.05) put(geo, x, z); };
    const put = (geo, x, z) => { const r = Math.hypot(x, z); sect[r < 30 ? SECT : Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * SECT) % SECT].push(geo); };
    // 遠くの山（雪原の果て）
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU + rnd() * 0.12, r = OUTER_R + 26 + rnd() * 18, h = 18 + rnd() * 26, w = 12 + rnd() * 10;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = groundH(x, z);
      if ((z > 112 && Math.abs(x) < 125) || regDist(x, z) < 18) continue; // 南は海へひらけている。地方の盆地もあける
      putLand(part(Cone(w, h, 6), 0x8d9bb0, [x, y + h / 2 - 1, z], [0, rnd() * 3, 0]), x, z);
      putLand(part(Cone(w * 0.42, h * 0.42, 6), SNOW, [x, y + h - h * 0.21 - 1 + 0.05, z], [0, rnd() * 3, 0]), x, z);
    }
    const deco = (x, z, s) => { const t = TREE.clone(); t.scale(s, s, s); t.translate(x, groundH(x, z) - 0.2, z); putLand(t, x, z); };
    // 村を囲む尾根の森（峠の道はあける）
    for (let i = 0, k = 0; i < 300 && k < 4000; k++) {
      const a = rnd() * TAU, r = WORLD_R + 1.5 + rnd() * (RIDGE_OUT - WORLD_R - 3), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (ridgeMask(x, z) < 0.6) continue;
      deco(x, z, 0.9 + rnd() * 0.9); i++;
    }
    // 雪原の果ての森
    for (let i = 0; i < 170; i++) {
      const a = rnd() * TAU, r = OUTER_R + 1 + rnd() * 16, s = 0.9 + rnd() * 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (southK(x, z) > 0.05 || regDist(x, z) < 3) continue; // 裂け目と地方の盆地はあける
      deco(x, z, s);
    }
    // 裂け目の両側の崖と、地方の盆地を囲む森（岩の地方は岩）
    const crag = (x, z, s) => { const y = groundH(x, z); putLand(part(Ico(1.4 * s), 0x5b6270, [x, y + 0.3, z], [rnd(), rnd() * 3, 0], [1, 1.3, 1]), x, z); putLand(part(Ico(0.9 * s), SNOW, [x, y + 1.6 * s, z], [0, rnd() * 3, 0], [1, 0.4, 1]), x, z); };
    for (const rg of REGIONS) {
      for (let i = 0, k = 0; i < (rg.id === 'coast' ? 150 : 130) && k < 3000; k++) {
        const a = 118 + rnd() * (rg.D - 118 + rg.R + 14), p = (rnd() - 0.5) * 2 * (rg.R + 16), s = 0.9 + rnd() * 0.9, { x, z } = fromAxis(rg, a, p);
        if (Math.hypot(x, z) < OUTER_R + 1 || rDist(rg, x, z) < 2.5 || groundH(x, z, false) < 0.4 || (rg.id === 'coast' && z > SEA_Z - 6)) continue;
        if (rg.cliff === 'rock') crag(x, z, s); else deco(x, z, s);
        i++;
      }
    }
    // 凍った海の氷山と、海岸のふちの氷のかたまり
    for (let i = 0; i < 70; i++) {
      const x = (rnd() - 0.5) * 380, z = SEA_Z + 6 + rnd() * 120, h = 3 + rnd() * 9, w = 3 + rnd() * 6;
      if (Math.hypot(x - COAST.x, z - COAST.z) < COAST_R + 6) continue;
      put(part(Cone(w, h, 5), 0xd6eef8, [x, h / 2 - 0.5, z], [0, rnd() * 3, 0]), x, z);
      put(part(Ico(w * 0.7), 0xeaf7fc, [x + w * 0.3, 0.4, z], [0, rnd() * 3, 0], [1, 0.45, 1]), x, z);
    }
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU, x = COAST.x + Math.cos(a) * (COAST_R + 1.8), z = COAST.z + Math.sin(a) * (COAST_R + 1.8);
      if (z < SEA_Z - 6) continue;
      put(part(Ico(1.2 + rnd() * 1.3), rnd() < 0.5 ? 0xd6eef8 : 0xc2e2f0, [x, 0.4, z], [rnd(), rnd() * 3, 0], [1, 0.8 + rnd() * 0.6, 1]), x, z);
    }
    // 第10章の島: 岸をふちどる氷のかたまり（氷の道の入り口はあける）と、海の氷山（ここで使った乱数は巻きもどす）
    const seed0 = seed;
    for (let i = 0; i < 54; i++) {
      const a = (i / 54) * TAU, x = ISLE.cx + Math.cos(a) * (ISLE.R + 1.8), z = ISLE.cz + Math.sin(a) * (ISLE.R + 1.8);
      if (rDist(ISLE, x, z) < 1.2) continue;
      put(part(Ico(1.1 + rnd() * 1.2), rnd() < 0.5 ? 0xd6eef8 : 0xc2e2f0, [x, 0.3, z], [rnd(), rnd() * 3, 0], [1, 0.7 + rnd() * 0.5, 1]), x, z);
    }
    for (let i = 0, k = 0; i < 34 && k < 600; k++) {
      const a = rnd() * TAU, d = ISLE.R + 6 + rnd() * 34, x = ISLE.cx + Math.cos(a) * d, z = ISLE.cz + Math.sin(a) * d, h = 2 + rnd() * 6, w = 2 + rnd() * 4;
      if (isleSea(x, z) < 0.6 || regDist(x, z) < w + 2 || Math.hypot(x, z) < OUTER_R + 6) continue;
      put(part(Cone(w, h, 5), 0xd6eef8, [x, h / 2 - 0.4, z], [0, rnd() * 3, 0]), x, z);
      put(part(Ico(w * 0.7), 0xeaf7fc, [x + w * 0.3, 0.3, z], [0, rnd() * 3, 0], [1, 0.45, 1]), x, z);
      i++;
    }
    seed = seed0;
    // 雪だまり（村の中と雪原）
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU, r = 16 + rnd() * 34, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const pt = part(Ico(0.4 + rnd() * 0.6), 0xe8eef8, [x, 0, z], [0, rnd() * 3, 0], [1.6, 0.28, 1.2]);
      if (railDist(x, z) > 2) put(pt, x, z); // トロッコの線路の上には置かない
    }
    for (let i = 0; i < 160; i++) {
      const a = rnd() * TAU, r = RIDGE_OUT + 3 + rnd() * (OUTER_R - RIDGE_OUT - 5), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - AREAS.lake.x, z - AREAS.lake.z) < LAKE_R + 2) continue;
      const pt = part(Ico(0.5 + rnd() * 0.9), 0xe8eef8, [x, 0, z], [0, rnd() * 3, 0], [1.7, 0.3, 1.3]);
      if (railDist(x, z) > 2.4) put(pt, x, z);
    }
    for (const list of sect) {
      if (!list.length) continue;
      const m = meshOf(merged(list));
      m.castShadow = false;
      scene.add(m);
    }
  }

  // 暖かい範囲の表示（雪をオレンジに染める円）
  const radialTex = (stops) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const x = cv.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const heatTex = radialTex([[0, 'rgba(255,170,90,0.55)'], [0.75, 'rgba(255,150,70,0.28)'], [0.97, 'rgba(255,130,60,0.18)'], [1, 'rgba(255,130,60,0)']]);
  const discGeo = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
  const ringGeo = new THREE.RingGeometry(0.985, 1, 96).rotateX(-Math.PI / 2);
  const heatMat = new THREE.MeshBasicMaterial({ map: heatTex, transparent: true, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffa050, transparent: true, opacity: 0.7, depthWrite: false });
  const mkHeat = (y) => {
    const d = new THREE.Mesh(discGeo, heatMat), r = new THREE.Mesh(ringGeo, ringMat);
    d.position.y = y; r.position.y = y + 0.005; d.renderOrder = r.renderOrder = 1;
    scene.add(d, r); return { d, r, cur: 0 };
  };
  const heat = mkHeat(0.02);

  // 雪
  const SNOW_N = 3000;
  const snowPos = new Float32Array(SNOW_N * 3), snowVel = new Float32Array(SNOW_N);
  for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3] = (R() - 0.5) * 50; snowPos[i * 3 + 1] = R() * 18; snowPos[i * 3 + 2] = (R() - 0.5) * 50;
    snowVel[i] = 1.2 + R() * 1.6;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, transparent: true, opacity: 0.9, depthWrite: false });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);

  // =====================================================================
  // 小物: 飛んでいくアイテム・アニメ・ラベル
  // =====================================================================
  const _a = new V3(), _b = new V3();
  const flights = [];
  function fly(mesh, from, to, dur, done, h = 1.3) {
    scene.add(mesh); mesh.position.copy(from);
    flights.push({ mesh, a: from.clone(), to, t: 0, dur, done, h, spin: (R() - 0.5) * 12 });
  }
  function updFlights(dt) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur), to = typeof f.to === 'function' ? f.to() : f.to;
      f.mesh.position.lerpVectors(f.a, to, k);
      f.mesh.position.y += Math.sin(k * Math.PI) * f.h;
      f.mesh.rotation.y += f.spin * dt;
      if (k >= 1) { flights.splice(i, 1); f.done?.(); }
    }
  }
  const tweens = [];
  const tween = (dur, fn, done) => tweens.push({ t: 0, dur, fn, done });
  function updTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const w = tweens[i]; w.t += dt;
      const k = Math.min(1, w.t / w.dur); w.fn(k);
      if (k >= 1) { tweens.splice(i, 1); w.done?.(); }
    }
  }
  const backOut = (k) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };
  const popIn = (obj, base = 1) => tween(0.55, (k) => obj.scale.setScalar(Math.max(0.01, backOut(k)) * base));
  const puffGeo = Ico(0.35);
  function burst(x, z, color = 0xffffff, n = 16, y = 0.6) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      const a = (i / n) * TAU + R() * 0.3, sp = 2.5 + R() * 2;
      m.position.set(x, y, z); scene.add(m);
      tween(0.7, (k) => {
        m.position.set(x + Math.cos(a) * sp * k, y + Math.sin(k * Math.PI) * 1.2, z + Math.sin(a) * sp * k);
        m.scale.setScalar(1 - k * 0.6); m.material.opacity = 1 - k;
      }, () => { scene.remove(m); m.material.dispose(); });
    }
  }

  // 章が変わるときの花火: 地面から打ち上がって、空で球状にはじける
  const fwGeo = Ico(0.22);
  const FW_COL = [0xffd24a, 0xff6a8a, 0x7cf0ff, 0x9dff7a, 0xffa04a, 0xc89bff, 0xffffff];
  function firework(x, z, color) {
    const rocket = new THREE.Mesh(fwGeo, new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
    const top = 7 + R() * 4;
    scene.add(rocket);
    tween(0.55, (k) => rocket.position.set(x, 0.5 + (top - 0.5) * (1 - (1 - k) ** 2), z), () => {
      scene.remove(rocket); rocket.material.dispose();
      snd.play('pop');
      const n = 30;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(fwGeo, new THREE.MeshBasicMaterial({ color: R() < 0.2 ? 0xffffff : color, transparent: true, depthWrite: false }));
        // 球面上にほぼ均等に散らす
        const yv = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - yv * yv), a = i * 2.39996;
        const dx = Math.cos(a) * rr, dz = Math.sin(a) * rr, sp = 3.2 + R() * 1.2;
        scene.add(m);
        tween(1.3 + R() * 0.4, (k) => {
          const e = 1 - (1 - k) ** 3;
          m.position.set(x + dx * sp * e, top + yv * sp * e - k * k * 2.2, z + dz * sp * e);
          m.scale.setScalar(1.3 - k); m.material.opacity = 1 - k * k;
        }, () => { scene.remove(m); m.material.dispose(); });
      }
    });
  }
  const wait = (s, fn) => tween(s, () => {}, fn);
  // 章の演出: 花火・カメラの揺れとズーム・ファンファーレ・画面のタイトル（UI 側）
  let camShake = 0, camPulse = 0;
  // 章の演出が出ているあいだ（約6秒）は、魔物に襲われず、寒さでも減らない
  let chSafe = 0;
  let sceneK = 0;
  const EPI = [12, 13, 14]; // その後の物語の場面（続けて出す）
  function playScene(n) { ui.scene = { k: ++sceneK, n, chain: EPI.includes(n) }; joy.x = 0; joy.z = 0; keys.clear(); }
  function chapterFx(n, clear, at) {
    chSafe = 6.5;
    if (clear && STORY_AT.includes(n) && !S.ended) wait(5.7, () => playScene(n));
    const cx = at ? at.x : player.x, cz = at ? at.z : player.z;
    ui.chapter = { k: (ui.chapter?.k || 0) + 1, n, clear, icon: n > 10 ? '🌸' : CH_ICON[n], name: n > 10 ? '春が来た' : CH_NAME[n] };
    snd.play('chapter');
    camShake = 0.6; camPulse = 1;
    const cnt = n > 10 ? 16 : 10;
    for (let i = 0; i < cnt; i++) {
      wait(0.15 + i * 0.32 + R() * 0.1, () => {
        const a = R() * TAU, d = 4 + R() * 7;
        firework(cx + Math.cos(a) * d, cz + Math.sin(a) * d - 3, FW_COL[(i + n) % FW_COL.length]);
      });
    }
    burst(cx, cz, 0xffe9a8, 28, 0.5);
  }

  const labels = [];
  let uiK = 1; // 大きな画面での文字とボタンの倍率（FrostCamp.svelte の --ui）
  function mkLabel(cls = '') {
    const el = document.createElement('div');
    el.className = 'lbl ' + cls; el.style.display = 'none';
    labelsEl.appendChild(el);
    const L = {
      el, pos: new V3(), show: false, html: null,
      set(h) { if (h !== this.html) { this.html = h; el.innerHTML = h; } },
      kill() { el.remove(); labels.splice(labels.indexOf(L), 1); },
    };
    labels.push(L);
    return L;
  }
  function updLabels() {
    const w = root.clientWidth / uiK, h = root.clientHeight / uiK; // ラベルの層は CSS の zoom で uiK 倍に描かれる
    for (const L of labels) {
      let vis = L.show;
      if (vis) {
        _a.copy(L.pos).project(camera);
        vis = _a.z < 1 && Math.abs(_a.x) < 1.15 && Math.abs(_a.y) < 1.15;
        if (vis) {
          // 1px 未満の動きでは書き換えない（毎フレームのスタイル書き換えを減らす）
          const tf = `translate(${Math.round(((_a.x + 1) / 2) * w)}px,${Math.round(((1 - _a.y) / 2) * h)}px) translate(-50%,-100%)`;
          if (L.tf !== tf) { L.tf = tf; L.el.style.transform = tf; }
        }
      }
      const d = vis ? '' : 'none';
      if (L.el.style.display !== d) L.el.style.display = d;
    }
  }

  // 背中に積む荷物
  class Carrier {
    constructor(g, cap, y0 = 1.0, bz = -0.34) { this.g = g; this.cap = cap; this.items = []; this.y0 = y0; this.bz = bz; }
    get n() { return this.items.length; }
    space() { return this.cap - this.items.length; }
    count(t) { let c = 0; for (const it of this.items) if (it.type === t) c++; return c; }
    slot(i, v) {
      const n = this.items.length, c = n <= 16 ? 2 : n <= 40 ? 3 : 4; // 多いほど列を増やして高さを抑える
      return v.set(((i % c) - (c - 1) / 2) * 0.3, this.y0 + Math.floor(i / c) * 0.24, this.bz - (c > 3 ? 0.1 : 0));
    }
    add(type, from) {
      const it = { type, mesh: makeItem(type), flying: true, tp: new V3() };
      this.items.push(it);
      const land = () => {
        if (!this.items.includes(it)) { scene.remove(it.mesh); return; }
        this.g.add(it.mesh); it.flying = false; this.layout();
        it.mesh.position.copy(it.tp); it.mesh.rotation.set(0, 0, 0);
      };
      if (!from) return land();
      fly(it.mesh, from, () => this.g.localToWorld(this.slot(Math.max(0, this.items.indexOf(it)), _b)), 0.32, land, 1.0);
    }
    take(pred) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i];
        if (it.flying || !pred(it.type)) continue;
        this.items.splice(i, 1);
        const wp = it.mesh.getWorldPosition(new V3());
        this.g.remove(it.mesh); this.layout();
        return { type: it.type, mesh: it.mesh, wp };
      }
      return null;
    }
    layout() { this.items.forEach((it, i) => { this.slot(i, it.tp); it.mesh.visible = !this.hidden && i < 80; }); } // hidden = 見た目だけ消す（飾りで遊んでいる間）
    update(dt) { const k = Math.min(1, dt * 14); for (const it of this.items) if (!it.flying) it.mesh.position.lerp(it.tp, k); }
    clear() { for (const it of this.items) it.mesh.parent?.remove(it.mesh); this.items = []; }
  }

  // =====================================================================
  // 人・オオカミ
  // =====================================================================
  const PG = {
    body: Box(0.52, 0.62, 0.34), leg: Box(0.18, 0.5, 0.2).translate(0, -0.25, 0), arm: Box(0.14, 0.5, 0.16).translate(0, -0.22, 0),
    head: Box(0.36, 0.34, 0.34), hat: Box(0.42, 0.2, 0.42), pom: Ico(0.09), scarf: Box(0.44, 0.1, 0.38), eye: Box(0.06, 0.06, 0.02),
    handle: Box(0.06, 0.62, 0.06).translate(0, -0.5, 0.05), blade: Box(0.04, 0.22, 0.26).translate(0, -0.74, 0.18),
  };
  const COATS = [0x6b8e3a, 0xa0522d, 0x4f6d8f, 0x8e4a6b, 0x7a6a4f, 0x3f7f7a, 0xb07a2a];
  function makePerson(coat, hatC = 0xeee6d8, axe = false) {
    const g = new THREE.Group(), inner = new THREE.Group();
    g.add(inner);
    const m = (geo, mat, x, y, z, par = inner) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    const grp = (x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); inner.add(o); return o; };
    const legL = grp(-0.13, 0.55, 0), legR = grp(0.13, 0.55, 0);
    m(PG.leg, lam(0x33384a), 0, 0, 0, legL); m(PG.leg, lam(0x33384a), 0, 0, 0, legR);
    m(PG.body, lam(coat), 0, 0.86, 0);
    m(PG.scarf, lam(0xc8443c), 0, 1.17, 0);
    m(PG.head, lam(0xf0c9a0), 0, 1.38, 0);
    m(PG.eye, lam(0x222222), -0.08, 1.4, 0.172); m(PG.eye, lam(0x222222), 0.08, 1.4, 0.172);
    m(PG.hat, lam(hatC), 0, 1.6, 0); m(PG.pom, lam(0xffffff), 0, 1.75, 0);
    const armL = grp(-0.33, 1.12, 0), armR = grp(0.33, 1.12, 0);
    m(PG.arm, lam(coat), 0, 0, 0, armL); m(PG.arm, lam(coat), 0, 0, 0, armR);
    if (axe) { m(PG.handle, lam(WOOD), 0, 0, 0, armR); m(PG.blade, lam(0xc8d0da), 0, 0, 0, armR); }
    return { g, inner, legL, legR, armL, armR, phase: R() * 6, swing: 0 };
  }
  function animPerson(p, moving, dt) {
    if (moving) p.phase += dt * 11;
    const s = moving ? Math.sin(p.phase) * 0.7 : 0;
    p.legL.rotation.x = s; p.legR.rotation.x = -s;
    p.armL.rotation.x = -s * 0.7;
    if (p.swing > 0) {
      p.swing = Math.max(0, p.swing - dt);
      const k = 1 - p.swing / 0.28;
      p.armR.rotation.x = k < 0.35 ? -2.9 * (k / 0.35) : -2.9 + 2.1 * ((k - 0.35) / 0.65);
    } else p.armR.rotation.x = s * 0.7;
    p.inner.position.y = moving ? Math.abs(Math.sin(p.phase)) * 0.06 : 0;
  }
  const setLying = (p, on) => { p.inner.rotation.x = on ? -Math.PI / 2 : 0; p.inner.position.z = on ? 0.15 : 0; if (on) p.inner.position.y = 0.2; };

  const WG = {
    body: Box(0.5, 0.45, 1.1), head: Box(0.4, 0.38, 0.42), snout: Box(0.2, 0.16, 0.28), ear: Cone(0.08, 0.2, 4),
    tail: Box(0.12, 0.12, 0.55), leg: Box(0.12, 0.45, 0.12).translate(0, -0.22, 0), eye: Box(0.07, 0.05, 0.02),
  };
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
  function makeWolf(boss = false, opt = {}) {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    if (boss || opt.scale) inner.scale.setScalar(opt.scale || 2.1);
    const mat = new THREE.MeshLambertMaterial({ color: opt.color || (boss ? 0xf2f6fb : 0x8b929e), flatShading: true });
    const m = (geo, x, y, z, par = inner, mm = mat) => { const o = new THREE.Mesh(geo, mm); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    m(WG.body, 0, 0.62, 0); m(WG.head, 0, 0.84, 0.66); m(WG.snout, 0, 0.75, 0.95);
    m(WG.ear, -0.12, 1.1, 0.6); m(WG.ear, 0.12, 1.1, 0.6);
    const tl = m(WG.tail, 0, 0.72, -0.75); tl.rotation.x = -0.6;
    if (opt.tail) { tl.scale.set(2.6, 2.6, 1.6); tl.position.set(0, 0.85, -0.95); }
    m(WG.eye, -0.1, 0.9, 0.875, inner, eyeMat); m(WG.eye, 0.1, 0.9, 0.875, inner, eyeMat);
    const legs = [[-0.17, 0.38], [0.17, 0.38], [-0.17, -0.38], [0.17, -0.38]].map(([x, z]) => {
      const l = new THREE.Group(); l.position.set(x, 0.45, z); inner.add(l); m(WG.leg, 0, 0, 0, l); return l;
    });
    return { g, inner, legs, mat, phase: 0 };
  }

  // 白熊（第3章のボス）: どっしりした体、黒い鼻
  function makeBear(opt = {}) {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    inner.scale.setScalar(opt.scale || 1.55);
    const mat = new THREE.MeshLambertMaterial({ color: opt.color || 0xf3efe2, flatShading: true }), dk = lam(opt.eye || 0x22252b);
    if (opt.tusks) for (const x of [-0.14, 0.14]) { const t = new THREE.Mesh(Cone(0.05, 0.3, 4), lam(0xf1ead8)); t.position.set(x, 1.0, 1.6); t.rotation.x = -1.1; inner.add(t); }
    if (opt.mane) { const mn = new THREE.Mesh(Box(1.0, 0.35, 1.3), lam(opt.mane)); mn.position.set(0, 1.55, 0.1); inner.add(mn); }
    const m = (geo, x, y, z, par = inner, mm = mat) => { const o = new THREE.Mesh(geo, mm); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    m(Box(0.95, 0.85, 1.7), 0, 1.0, 0); m(Box(0.85, 0.5, 0.7), 0, 1.45, -0.25);
    m(Box(0.6, 0.55, 0.6), 0, 1.18, 1.05); m(Box(0.34, 0.26, 0.32), 0, 1.06, 1.45);
    m(Box(0.12, 0.1, 0.06), 0, 1.15, 1.62, inner, dk);
    m(Box(0.07, 0.07, 0.03), -0.16, 1.3, 1.36, inner, dk); m(Box(0.07, 0.07, 0.03), 0.16, 1.3, 1.36, inner, dk);
    m(Box(0.15, 0.15, 0.08), -0.22, 1.5, 0.95); m(Box(0.15, 0.15, 0.08), 0.22, 1.5, 0.95);
    const legs = [[-0.3, 0.55], [0.3, 0.55], [-0.3, -0.55], [0.3, -0.55]].map(([x, z]) => {
      const l = new THREE.Group(); l.position.set(x, 0.72, z); inner.add(l); m(Box(0.3, 0.72, 0.34).translate(0, -0.36, 0), 0, 0, 0, l); return l;
    });
    return { g, inner, legs, mat, phase: 0 };
  }

  // 大ヘラジカ（森の主）: 長い脚と大きな角
  function makeElk() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); inner.scale.setScalar(1.5);
    const mat = new THREE.MeshLambertMaterial({ color: 0x6e4a2e, flatShading: true }), ant = lam(0xe8dcc0);
    const m = (geo, x, y, z, par = inner, mm = mat) => { const o = new THREE.Mesh(geo, mm); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    m(Box(0.8, 0.8, 1.7), 0, 1.5, 0); m(Box(0.4, 0.8, 0.4), 0, 2.0, 0.85).rotation.x = 0.5; m(Box(0.36, 0.36, 0.7), 0, 2.35, 1.2);
    m(Box(0.07, 0.07, 0.03), -0.12, 2.45, 1.56, inner, eyeMat); m(Box(0.07, 0.07, 0.03), 0.12, 2.45, 1.56, inner, eyeMat);
    for (const sx of [-1, 1]) { m(Box(0.9, 0.08, 0.35), sx * 0.55, 2.7, 1.0, inner, ant).rotation.z = sx * 0.35; for (let i = 0; i < 3; i++) m(Box(0.07, 0.4, 0.07), sx * (0.4 + i * 0.25), 2.95, 1.0, inner, ant); }
    const legs = [[-0.25, 0.6], [0.25, 0.6], [-0.25, -0.6], [0.25, -0.6]].map(([x, z]) => { const l = new THREE.Group(); l.position.set(x, 1.15, z); inner.add(l); m(Box(0.16, 1.15, 0.18).translate(0, -0.57, 0), 0, 0, 0, l); return l; });
    return { g, inner, legs, mat, phase: 0 };
  }
  // 大きな人型（雪男・ゴーレム・番人）
  function makeGiant(opt = {}) {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); inner.scale.setScalar(opt.scale || 2.4);
    const mat = new THREE.MeshLambertMaterial({ color: opt.color || 0xf3f6fa, flatShading: true });
    const m = (geo, x, y, z, par = inner, mm = mat) => { const o = new THREE.Mesh(geo, mm); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    m(opt.rock ? Ico(0.55) : Box(0.9, 0.9, 0.6), 0, 1.25, 0); m(opt.rock ? Ico(0.33) : Box(0.5, 0.45, 0.45), 0, 1.95, 0.05);
    m(Box(0.1, 0.08, 0.03), -0.11, 2.0, 0.29, inner, opt.eye ? new THREE.MeshBasicMaterial({ color: opt.eye }) : eyeMat); m(Box(0.1, 0.08, 0.03), 0.11, 2.0, 0.29, inner, opt.eye ? new THREE.MeshBasicMaterial({ color: opt.eye }) : eyeMat);
    if (opt.face) m(Box(0.36, 0.24, 0.05), 0, 1.92, 0.27, inner, lam(opt.face));
    const limb = (x, y, h) => { const l = new THREE.Group(); l.position.set(x, y, 0); inner.add(l); m(Box(0.3, h, 0.32).translate(0, -h / 2, 0), 0, 0, 0, l); return l; };
    const legs = [limb(-0.25, 0.8, 0.8), limb(0.25, 0.8, 0.8), limb(-0.62, 1.6, 0.95), limb(0.62, 1.6, 0.95)];
    return { g, inner, legs, mat, phase: 0 };
  }
  // 冬の王（最終章のボス）: 氷の王冠とマント、杖を持った大きな王。青白く光り、氷のかけらと吹雪をまとう
  // 見た目だけ（当たり判定・体力・動きは他のボスと同じ）
  function makeKing() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); inner.scale.setScalar(1.8);
    // ヨロイ・顔・腕（ダメージで赤く光る部分）
    const mat = new THREE.MeshLambertMaterial({ color: 0xcfe4f6, flatShading: true });
    const robe = lam(0x23306a), robe2 = lam(0x3a4c9a), cape = lam(0x161d45), fur = lam(0xf4f8ff), beard = lam(0xe8f4ff);
    const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
    const ice = glow(0x8fe6ff), eye = glow(0x6ff6ff), gem = glow(0x4ad8ff);
    const m = (geo, x, y, z, par = inner, mm = mat, sh = true) => { const o = new THREE.Mesh(geo, mm); o.position.set(x, y, z); o.castShadow = sh; par.add(o); return o; };
    // 脚（ローブの下から見える長靴）
    const limb = (x, y, h, w, mm) => { const l = new THREE.Group(); l.position.set(x, y, 0); inner.add(l); m(Box(w, h, w).translate(0, -h / 2, 0), 0, 0, 0, l, mm); return l; };
    const legL = limb(-0.2, 0.75, 0.75, 0.26, robe), legR = limb(0.2, 0.75, 0.75, 0.26, robe);
    // ローブ（すそ広がり）と白い毛皮のふち
    m(Cyl(0.42, 0.66, 0.95, 8), 0, 0.82, 0, inner, robe);
    m(Cyl(0.68, 0.68, 0.1, 8), 0, 0.36, 0, inner, fur);
    m(Box(0.22, 0.95, 0.06), 0, 0.85, 0.5, inner, robe2).rotation.x = -0.22;
    // 胴（氷のヨロイ）とベルト
    m(Box(0.86, 0.78, 0.56), 0, 1.66, 0);
    m(Box(0.9, 0.12, 0.6), 0, 1.3, 0, inner, robe2);
    m(Ico(0.1), 0, 1.72, 0.3, inner, gem, false); // 胸の灯（最後のひとかけら）
    // 肩の氷のトゲ
    for (const sx of [-1, 1]) {
      m(Box(0.36, 0.2, 0.46), sx * 0.55, 2.02, 0, inner, robe2);
      for (const [dx, dz, h] of [[0, 0, 0.5], [0.1, 0.13, 0.32], [0.1, -0.13, 0.32]]) m(Cone(0.08, h, 4), sx * (0.6 + dx), 2.12 + h / 2, dz, inner, ice, false).rotation.z = -sx * 0.35;
    }
    // マント（背中）と毛皮のえり
    m(Box(1.05, 1.9, 0.07), 0, 1.13, -0.36, inner, cape).rotation.x = 0.12;
    m(Box(1.0, 0.2, 0.7), 0, 2.08, -0.02, inner, fur);
    // 頭・ツララのひげ・光る目・王冠（首のところで曲げて、うなだれられるようにまとめる）
    const neck = new THREE.Group(), head = new THREE.Group(); neck.position.set(0, 2.15, 0); head.position.set(0, -2.15, 0); neck.add(head); inner.add(neck);
    m(Box(0.44, 0.44, 0.42), 0, 2.4, 0.04, head);
    for (const [x, h] of [[-0.14, 0.3], [-0.05, 0.42], [0.05, 0.42], [0.14, 0.3]]) m(Cone(0.065, h, 4), x, 2.2 - h / 2, 0.22, head, beard).rotation.x = Math.PI;
    const eyes = [-0.1, 0.1].map((x) => m(Box(0.11, 0.06, 0.03), x, 2.45, 0.26, head, eye, false));
    // 悲しい顔のときだけ見せる、ハの字のまゆ
    const brows = [-0.11, 0.11].map((x) => { const b = m(Box(0.15, 0.04, 0.05), x, 2.53, 0.265, head, beard, false); b.visible = false; return b; });
    const sad = (k) => {
      eyes.forEach((e, i) => { const sx = i ? 1 : -1; e.rotation.z = -sx * 0.32 * k; e.scale.y = 1 - 0.35 * k; });
      brows.forEach((b, i) => { b.visible = k > 0.02; b.rotation.z = -(i ? 1 : -1) * 0.5 * k; });
      orbit.visible = k < 0.5; // 顔の前を氷のかけらが横切らないように
    };
    // 氷の王冠（金のわっかに氷のトゲ、まん中に青い宝石）
    m(Cyl(0.27, 0.27, 0.1, 8), 0, 2.67, 0.04, head, lam(0xe2b84a));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + Math.PI / 2, h = i === 0 ? 0.55 : 0.34 + (i % 2) * 0.1;
      m(Cone(0.06, h, 4), Math.cos(a) * 0.23, 2.72 + h / 2, 0.04 + Math.sin(a) * 0.23, head, ice, false);
    }
    m(Ico(0.06), 0, 2.69, 0.3, head, gem, false);
    // 腕（右手に氷の杖）
    const arm = (sx) => { const l = new THREE.Group(); l.position.set(sx * 0.58, 1.95, 0); inner.add(l); m(Box(0.24, 0.8, 0.26).translate(0, -0.4, 0), 0, 0, 0, l); m(Box(0.27, 0.16, 0.29), 0, -0.72, 0, l, fur); return l; };
    const armL = arm(-1), armR = arm(1);
    m(Cyl(0.04, 0.04, 2.1, 6), 0, -0.5, 0.22, armR, lam(0x9fb4d8)).rotation.x = 0.1;
    const orb = m(new THREE.OctahedronGeometry(0.16), 0, 0.6, 0.3, armR, ice, false);
    for (let i = 0; i < 4; i++) m(Cone(0.04, 0.24, 4), Math.cos(i * TAU / 4) * 0.1, 0.5, 0.3 + Math.sin(i * TAU / 4) * 0.1, armR, ice, false).rotation.z = Math.cos(i * TAU / 4) * 0.5;
    // 足元のオーラ（光る輪）
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.15, 24), new THREE.MeshBasicMaterial({ color: 0x3fb8ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    aura.rotation.x = -Math.PI / 2; aura.position.y = 0.04; inner.add(aura);
    // まわりをまわる氷のかけらと吹雪のつぶ
    const orbit = new THREE.Group(); inner.add(orbit);
    const shardGeo = new THREE.OctahedronGeometry(0.09), snowM = glow(0xffffff, 0.8);
    const bits = [];
    for (let i = 0; i < 6; i++) { const s = m(shardGeo, 0, 0, 0, orbit, ice, false); s.scale.set(0.8, 1.8, 0.8); bits.push({ s, a: (i / 6) * TAU, r: 1.05, y: 1.0 + (i % 3) * 0.5, sp: 1 }); }
    for (let i = 0; i < 16; i++) { const s = m(Box(0.05, 0.05, 0.05), 0, 0, 0, orbit, snowM, false); bits.push({ s, a: R() * TAU, r: 0.8 + R() * 0.7, y: 0.2 + R() * 2.4, sp: 2.2 + R() * 1.5 }); }
    let t = R() * 10;
    const tick = (dt) => {
      t += dt;
      for (const b of bits) { const a = b.a + t * b.sp * 0.8; b.s.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 2 + b.a * 3) * 0.12, Math.sin(a) * b.r); b.s.rotation.y = a; }
      const p = 0.5 + 0.5 * Math.sin(t * 2.4);
      aura.material.opacity = 0.25 + 0.3 * p; aura.scale.setScalar(1 + 0.08 * p);
      orb.rotation.y = t * 1.5; orb.scale.setScalar(0.9 + 0.25 * p);
      inner.position.y = Math.sin(t * 1.6) * 0.04;
    };
    // 歩くと脚と腕がふれる（腕はゆっくり）
    return { g, inner, legs: [legL, legR, armL, armR], mat, phase: 0, tick, emi: [0.12, 0.2, 0.34], labelY: 6.3, neck, sad };
  }
  // 灯守りの王（冬の王が元に戻った姿）: 青い衣に金の冠、白いひげ。村の人よりすこし大きい
  function makeKeeper() {
    const p = makePerson(0x2f5fb8, 0xffd24a);
    const m = (geo, c, x, y, z) => { const o = new THREE.Mesh(geo, lam(c)); o.position.set(x, y, z); o.castShadow = true; p.inner.add(o); return o; };
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m(Cone(0.07, 0.24, 4), 0xffd24a, Math.cos(a) * 0.17, 1.8, Math.sin(a) * 0.17); }
    m(Box(0.32, 0.3, 0.1), 0xffffff, 0, 1.2, 0.2); m(Box(0.2, 0.16, 0.09), 0xffffff, 0, 1.0, 0.2); // ひげ
    m(Box(0.62, 0.95, 0.08), 0xb8323c, 0, 0.75, -0.22).rotation.x = 0.1; // マント
    m(Box(0.62, 0.12, 0.42), 0xffffff, 0, 1.16, -0.02); // えり
    p.g.scale.setScalar(1.3);
    return p;
  }

  // =====================================================================
  // 建物
  // =====================================================================
  const hutParts = (wall, roof = SNOW) => [
    part(Box(2.2, 1.3, 1.8), wall, [0, 0.65, 0]),
    part(Cone(1.8, 0.95, 4), roof, [0, 1.77, 0], [0, Math.PI / 4, 0]),
    part(Box(0.5, 0.8, 0.06), DARK, [0, 0.4, 0.91]),
    part(Box(0.4, 0.3, 0.06), 0xffd27a, [0.7, 0.8, 0.91]),
  ];
  const logPile = (x, z) => [0, 1, 2].map((i) => part(Cyl(0.15, 0.15, 1.1, 6), 0x8a5a36, [x, 0.15 + (i === 2 ? 0.26 : 0), z + (i === 2 ? 0 : (i - 0.5) * 0.32)], [Math.PI / 2, 0, 0]));
  // ---- ほっこり飾り（Group。userData.tick(t) で少し動く） ----
  const Sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  function makeDeco(id) {
    const g = new THREE.Group(), add = (parts, at = [0, 0, 0]) => { const m = meshOf(merged(parts)); m.position.set(...at); g.add(m); return m; };
    if (id === 'slide') {
      // 奥の雪の階段をのぼって、かまど側へすべりおりる
      const ang = Math.atan2(1.7, 3.4), len = Math.hypot(1.7, 3.4);
      add([
        ...[0, 1, 2, 3].map((i) => part(Box(1.2, 0.42 * (i + 1), 0.45), SNOW, [0, 0.21 * (i + 1), -3.0 + i * 0.45])),
        part(Box(1.3, 1.7, 1.0), SNOW, [0, 0.85, -1.2]),
        part(Box(1.0, 0.2, len), SNOW, [0, 0.85, 0.5], [ang, 0, 0]),
        part(Box(0.8, 0.04, len), 0xcfe8f8, [0, 0.97, 0.5], [ang, 0, 0]),
        part(Box(0.14, 0.32, len), SNOW, [-0.52, 1.02, 0.5], [ang, 0, 0]), part(Box(0.14, 0.32, len), SNOW, [0.52, 1.02, 0.5], [ang, 0, 0]),
        part(Box(0.5, 0.08, 0.8), 0xc8463c, [0.9, 0.06, 2.6]), part(Box(0.04, 0.06, 0.9), DARK, [0.72, 0.02, 2.6]), part(Box(0.04, 0.06, 0.9), DARK, [1.08, 0.02, 2.6]),
        part(Cyl(0.04, 0.04, 0.5, 5), 0xc8463c, [-0.55, 1.95, -1.6]), part(Box(0.3, 0.2, 0.02), 0xffd25a, [-0.4, 2.1, -1.6]),
      ]);
      // 雪玉がときどきすべりおりてくる
      const ball = add([part(Sph(0.17, 8, 6), SNOW)]);
      g.userData.tick = (t) => {
        const k = (t % 4) / 2.2;
        ball.visible = k < 1.15;
        const u = Math.min(1, k);
        ball.position.set(0, 1.7 * (1 - u) + 0.17 + (k > 1 ? 0 : 0.1), -1.2 + 3.4 * u + (k > 1 ? (k - 1) * 3 : 0));
        ball.rotation.x = t * 8;
      };
    } else if (id === 'xtree') {
      add([
        part(Cyl(0.3, 0.4, 1.2, 8), WOOD, [0, 0.6, 0]),
        part(Cone(2.2, 2.4, 9), PINE, [0, 2.1, 0]), part(Cone(2.0, 0.5, 9), SNOW, [0, 2.6, 0], [0, 0.2, 0], [1, 1, 1]),
        part(Cone(1.7, 2.1, 9), 0x336a58, [0, 3.5, 0]), part(Cone(1.4, 0.45, 9), SNOW, [0, 3.95, 0]),
        part(Cone(1.2, 1.9, 9), PINE, [0, 4.75, 0]), part(Cone(0.7, 0.45, 9), SNOW, [0, 5.25, 0]),
        part(Box(0.7, 0.5, 0.7), 0xc8463c, [1.0, 0.25, 1.1], [0, 0.4, 0]), part(Box(0.12, 0.52, 0.72), 0xffd25a, [1.0, 0.25, 1.1], [0, 0.4, 0]),
        part(Box(0.5, 0.4, 0.5), 0x4a78c0, [-0.9, 0.2, 1.3], [0, -0.3, 0]),
      ]);
      // 光る飾り玉とてっぺんの星（夜も光って見えるように MeshBasic）
      const cols = [0xff5a4a, 0xffd25a, 0x6ad0ff, 0xff8ad0, 0xa0ff8a];
      const balls = [];
      for (let i = 0; i < 16; i++) {
        const lay = i % 3, a = i * 2.4, rr = [1.75, 1.35, 0.9][lay], y = [1.6, 3.0, 4.3][lay];
        balls.push(part(Sph(0.13, 6, 5), cols[i % cols.length], [Math.cos(a) * rr, y, Math.sin(a) * rr]));
      }
      const lights = new THREE.Mesh(merged(balls), new THREE.MeshBasicMaterial({ vertexColors: true }));
      g.add(lights);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
      star.position.y = 6.0; star.scale.set(1, 1.2, 0.45);
      g.add(star);
      g.userData.tick = (t) => {
        star.rotation.y = t * 0.8;
        const k = 0.75 + 0.25 * Math.sin(t * 2.3);
        lights.material.color.setRGB(k, k, k);
      };
    } else if (id === 'onsen') {
      const rocks = [];
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; rocks.push(part(Ico(0.42 + (i % 3) * 0.08), i % 2 ? STONE : 0x59606c, [Math.cos(a) * 2.0, 0.22, Math.sin(a) * 2.0], [i, i * 2, 0], [1.2, 0.8, 1])); }
      add([
        ...rocks,
        part(Cyl(1.85, 1.85, 0.16, 18), 0x6cc4d6, [0, 0.1, 0]),
        part(Cyl(0.22, 0.17, 0.26, 8), WOOD, [1.55, 0.6, 1.25]), part(Box(0.4, 0.04, 0.3), 0xf3f7fd, [-1.7, 0.5, 1.2], [0, 0.5, 0]),
        part(Cyl(0.05, 0.05, 1.2, 5), WOOD, [-2.4, 0.6, -1.0]), part(Box(0.7, 0.4, 0.06), WOOD, [-2.4, 1.1, -0.96]), part(Box(0.4, 0.06, 0.02), 0xc8463c, [-2.4, 1.12, -0.92]),
      ]);
      // 頭に手ぬぐいをのせた雪猿（ゆっくり上下）
      const monkey = add([
        part(Sph(0.36, 8, 6), 0x8a6a52, [0, 0, 0], [0, 0, 0], [1, 0.85, 1]),
        part(Sph(0.2, 8, 6), 0x8a6a52, [0, 0.42, 0.05]),
        part(Sph(0.14, 8, 6), 0xf0a0a0, [0, 0.4, 0.17], [0, 0, 0], [1, 0.9, 0.6]),
        part(Box(0.035, 0.035, 0.02), DARK, [-0.05, 0.44, 0.27]), part(Box(0.035, 0.035, 0.02), DARK, [0.05, 0.44, 0.27]),
        part(Box(0.26, 0.05, 0.2), SNOW, [0, 0.62, 0.03]),
      ], [0.3, 0.12, -0.3]);
      monkey.rotation.y = 0.5; monkey.scale.setScalar(1.4);
      // 湯気
      const puffs = [0, 1, 2, 3, 4].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false })); m.userData.o = [Math.cos(i * 1.3) * 1.0, Math.sin(i * 1.3) * 1.0, i / 5]; g.add(m); return m; });
      g.userData.tick = (t) => {
        monkey.position.y = 0.12 + Math.sin(t * 0.8) * 0.04;
        for (const m of puffs) {
          const [x, z, ph] = m.userData.o, k = (t * 0.25 + ph) % 1;
          m.position.set(x + Math.sin(t + ph * 6) * 0.15, 0.3 + k * 2.2, z);
          m.scale.setScalar(0.6 + k * 1.2);
          m.material.opacity = 0.4 * (1 - k);
        }
      };
    } else if (id === 'kamakura') {
      // 雪のドーム。入口（かまど側）の奥でろうそくがゆれる
      add([
        part(Sph(1.6, 14, 10), SNOW, [0, 0, 0], [0, 0, 0], [1, 0.85, 1]),
        part(Cyl(0.55, 0.55, 0.9, 10), 0x1e2a3c, [0, 0.42, 1.2], [Math.PI / 2, 0, 0], [1, 1, 0.9]),
        part(Box(1.3, 0.25, 0.4), SNOW, [0, 0.12, 1.75]),
        part(Sph(0.32, 8, 6), SNOW, [1.6, 0.3, 1.2]), part(Sph(0.22, 8, 6), SNOW, [1.6, 0.72, 1.2]),
        part(Box(0.04, 0.04, 0.02), DARK, [1.55, 0.76, 1.41]), part(Box(0.04, 0.04, 0.02), DARK, [1.65, 0.76, 1.41]),
        part(Box(0.7, 0.3, 0.2), 0xc8463c, [-0.75, 1.55, 0.55], [0.4, 0, 0.3]),
      ]);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc860 }));
      glow.position.set(0, 0.35, 0.75); g.add(glow);
      g.userData.tick = (t) => { const k = 0.8 + 0.2 * Math.sin(t * 9) * Math.sin(t * 3.7); glow.scale.set(k, 1.1 * k, k); glow.material.color.setRGB(1, 0.62 + 0.18 * k, 0.3); };
    } else if (id === 'swing') {
      // 木のわく。だれも乗っていない2つの座面がゆれる
      const legs = [];
      for (const x of [-1.5, 1.5]) for (const z of [-0.55, 0.55]) legs.push(part(Cyl(0.08, 0.08, 2.7, 6), WOOD, [x, 1.3, z], [z > 0 ? -0.2 : 0.2, 0, 0]));
      add([...legs, part(Cyl(0.1, 0.1, 3.3, 6), WOOD, [0, 2.6, 0], [0, 0, Math.PI / 2]), part(Box(3.2, 0.06, 0.25), SNOW, [0, 2.72, 0])]);
      const seats = [-0.75, 0.75].map((x, i) => {
        const piv = new THREE.Group(); piv.position.set(x, 2.55, 0); g.add(piv);
        piv.add(meshOf(merged([
          part(Cyl(0.02, 0.02, 1.9, 4), 0xd8c8a8, [-0.25, -0.95, 0]), part(Cyl(0.02, 0.02, 1.9, 4), 0xd8c8a8, [0.25, -0.95, 0]),
          part(Box(0.62, 0.07, 0.32), i ? 0x4a78c0 : 0xc8463c, [0, -1.9, 0]), part(Box(0.5, 0.05, 0.25), SNOW, [0, -1.84, 0]),
        ])));
        return piv;
      });
      g.userData.seat0 = seats[0]; g.userData.seat1 = seats[1]; // 主人公（と仲間）が乗っている間は、遊ぶ処理がこの座面をこぐ
      g.userData.tick = (t) => { if (!g.userData.ride) seats[0].rotation.x = Math.sin(t * 1.6) * 0.35; if (!g.userData.ride1) seats[1].rotation.x = Math.sin(t * 1.6 + 2.2) * 0.22; };
    } else if (id === 'sauna') {
      // 奥にサウナ小屋（煙突から湯気）、手前に外気浴のいすと水風呂の樽
      add([
        part(Box(2.4, 1.7, 2.0), 0x9a6a42, [0, 0.85, -1.0]),
        part(Box(1.5, 0.16, 2.3), 0x5a3a26, [-0.62, 1.95, -1.0], [0, 0, 0.62]), part(Box(1.5, 0.16, 2.3), 0x5a3a26, [0.62, 1.95, -1.0], [0, 0, -0.62]),
        part(Box(1.3, 0.1, 2.2), SNOW, [-0.6, 2.06, -1.0], [0, 0, 0.62]), part(Box(1.3, 0.1, 2.2), SNOW, [0.6, 2.06, -1.0], [0, 0, -0.62]),
        part(Box(0.6, 1.2, 0.06), DARK, [-0.45, 0.6, 0.02]), part(Box(0.4, 0.3, 0.05), 0xffd27a, [0.6, 1.1, 0.02]),
        part(Cyl(0.13, 0.13, 0.9, 6), STONE, [0.7, 2.4, -1.5]),
        part(Box(0.9, 0.1, 0.25), 0xc8a06a, [-0.6, 0.5, 0.5]),
        ...[-1.1, 0.0].map((x) => [part(Box(0.55, 0.06, 1.3), 0xc8a06a, [x, 0.42, 1.6], [-0.25, 0, 0]), part(Box(0.55, 0.06, 0.6), 0xc8a06a, [x, 0.72, 2.25], [0.9, 0, 0]), part(Box(0.06, 0.4, 0.06), DARK, [x, 0.2, 1.1]), part(Box(0.06, 0.4, 0.06), DARK, [x, 0.2, 2.1])]).flat(),
        part(Cyl(0.55, 0.55, 0.75, 12), WOOD, [1.35, 0.37, 1.5]), part(Cyl(0.47, 0.47, 0.04, 12), 0x6cc4d6, [1.35, 0.73, 1.5]),
        part(Box(0.35, 0.03, 0.25), 0xf3f7fd, [-1.1, 0.48, 1.55], [-0.25, 0.3, 0]),
      ]);
      const puffs = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false })); m.userData.ph = i / 3; g.add(m); return m; });
      g.userData.tick = (t) => {
        for (const m of puffs) {
          const k = (t * 0.3 + m.userData.ph) % 1;
          m.position.set(0.7 + Math.sin(t + m.userData.ph * 6) * 0.15, 2.9 + k * 2, -1.5);
          m.scale.setScalar(0.6 + k * 1.4); m.material.opacity = 0.45 * (1 - k);
        }
      };
    } else if (id === 'snowmen') {
      // バケツの帽子の雪だるま一家（父・母・子2人）。子どもがぴょこぴょこはねる
      const man = (x, z, s, scarf, hat) => [
        part(Sph(0.6 * s, 10, 8), SNOW, [x, 0.5 * s, z]), part(Sph(0.42 * s, 10, 8), SNOW, [x, 1.25 * s, z]), part(Sph(0.3 * s, 10, 8), SNOW, [x, 1.82 * s, z]),
        part(Cyl(0.27 * s, 0.31 * s, 0.1 * s, 10), scarf, [x, 1.55 * s, z]),
        part(Cone(0.06 * s, 0.3 * s, 6), 0xff8a2a, [x, 1.82 * s, z + 0.4 * s], [Math.PI / 2, 0, 0]),
        part(Box(0.06 * s, 0.06 * s, 0.03), DARK, [x - 0.1 * s, 1.92 * s, z + 0.27 * s]), part(Box(0.06 * s, 0.06 * s, 0.03), DARK, [x + 0.1 * s, 1.92 * s, z + 0.27 * s]),
        ...(hat ? [part(Cyl(0.2 * s, 0.25 * s, 0.32 * s, 10), hat, [x, 2.18 * s, z], [0, 0, 0.15])] : []),
      ];
      add([...man(-0.9, -0.3, 1.25, 0xc8463c, 0x6d7584), ...man(0.5, -0.5, 1.05, 0x4a78c0, 0xc8463c)]);
      const kids = [[-0.2, 0.9, 0xffd25a], [1.2, 0.7, 0x5ac878]].map(([x, z, c]) => { const m = add([...man(0, 0, 0.62, c, null)], [x, 0, z]); return m; });
      g.userData.tick = (t) => { kids.forEach((m, i) => { m.position.y = Math.max(0, Math.sin(t * 3 + i * 1.7)) * 0.25; }); };
    } else if (id === 'rink') {
      // 雪のふちの氷のリンク（上を歩ける）。ペンギンがくるくるすべる
      const rim = [];
      for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; rim.push(part(Sph(0.35, 8, 6), SNOW, [Math.cos(a) * 3.5, 0.05, Math.sin(a) * 2.5], [0, 0, 0], [1.3, 0.6, 1.3])); }
      add([
        ...rim,
        part(Cyl(3.3, 3.3, 0.08, 28), 0xbfe6f6, [0, 0.05, 0], [0, 0, 0], [1, 1, 0.72]),
        part(Cyl(2.2, 2.2, 0.01, 24), 0xe6f6ff, [0.4, 0.1, -0.3], [0, 0, 0], [1, 1, 0.6]),
        part(Box(1.4, 0.1, 0.35), WOOD, [-2.6, 0.45, 2.6]), part(Box(0.08, 0.4, 0.3), DARK, [-3.2, 0.2, 2.6]), part(Box(0.08, 0.4, 0.3), DARK, [-2.0, 0.2, 2.6]),
        part(Cyl(0.05, 0.05, 1.8, 5), DARK, [3.6, 0.9, 2.0]), part(Box(0.3, 0.3, 0.3), 0xffd27a, [3.6, 1.9, 2.0]),
        part(Cyl(0.05, 0.05, 1.8, 5), DARK, [-3.6, 0.9, -2.0]), part(Box(0.3, 0.3, 0.3), 0xffd27a, [-3.6, 1.9, -2.0]),
      ]);
      const peng = () => add([
        part(Sph(0.28, 8, 6), 0x22262e, [0, 0.36, 0], [0, 0, 0], [1, 1.35, 1]), part(Sph(0.21, 8, 6), SNOW, [0, 0.33, 0.1], [0, 0, 0], [1, 1.3, 0.8]),
        part(Sph(0.17, 8, 6), 0x22262e, [0, 0.78, 0]), part(Cone(0.05, 0.14, 5), 0xff9a2a, [0, 0.77, 0.19], [Math.PI / 2, 0, 0]),
        part(Box(0.04, 0.04, 0.02), SNOW, [-0.06, 0.82, 0.14]), part(Box(0.04, 0.04, 0.02), SNOW, [0.06, 0.82, 0.14]),
        part(Box(0.1, 0.04, 0.16), 0xff9a2a, [-0.08, 0.1, 0.05]), part(Box(0.1, 0.04, 0.16), 0xff9a2a, [0.08, 0.1, 0.05]),
        part(Box(0.04, 0.3, 0.2), 0x22262e, [0.3, 0.4, 0], [0, 0, -0.6]), part(Box(0.04, 0.3, 0.2), 0x22262e, [-0.3, 0.4, 0], [0, 0, 0.6]),
      ]);
      const pg = [peng(), peng()]; pg[1].scale.setScalar(0.7);
      g.userData.tick = (t) => {
        pg.forEach((m, i) => {
          const a = t * (i ? -0.9 : 0.7) + i * 2, rx = i ? 1.4 : 2.4, rz = i ? 1.0 : 1.6;
          m.position.set(Math.cos(a) * rx, 0.05, Math.sin(a) * rz);
          m.rotation.y = Math.atan2(-Math.sin(a) * rx * (i ? -1 : 1), Math.cos(a) * rz * (i ? -1 : 1));
          m.rotation.z = Math.sin(t * 4 + i) * 0.12;
        });
      };
    } else if (id === 'icecastle') {
      // 氷のブロックのお城。窓がぼんやり青く光る
      const ICE = 0xbfe2f2, ICE2 = 0x9cc8e0;
      const towers = [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.0], [1.5, 1.0]].map(([x, z], i) => [
        part(Cyl(0.5, 0.58, 2.6, 8), i % 2 ? ICE : ICE2, [x, 1.3, z]), part(Cone(0.65, 1.1, 8), 0xe8f6ff, [x, 3.15, z]),
      ]).flat();
      const crenel = [];
      for (let i = 0; i < 5; i++) crenel.push(part(Box(0.3, 0.3, 0.3), ICE, [-1.0 + i * 0.5, 2.15, 1.05]));
      add([
        ...towers, ...crenel,
        part(Box(3.0, 2.0, 2.2), ICE, [0, 1.0, -0.1]),
        part(Box(1.6, 3.0, 1.4), ICE2, [0, 1.5, -0.4]), part(Cone(1.05, 1.5, 4), 0xe8f6ff, [0, 3.75, -0.4], [0, Math.PI / 4, 0]),
        part(Cyl(0.04, 0.04, 0.8, 4), DARK, [0, 4.8, -0.4]), part(Box(0.4, 0.25, 0.02), 0x6ad0ff, [0.2, 5.05, -0.4]),
        part(Box(0.7, 1.0, 0.06), 0x2a4a68, [0, 0.5, 1.0]),
      ]);
      const wins = [[-0.45, 2.2, 0.31], [0.45, 2.2, 0.31], [-1.5, 1.9, 1.52], [1.5, 1.9, 1.52], [0, 2.9, 0.31]].map((at) => part(Box(0.25, 0.35, 0.04), 0xffffff, at));
      const glow = new THREE.Mesh(merged(wins), new THREE.MeshBasicMaterial({ color: 0x8ad8ff }));
      g.add(glow);
      g.userData.tick = (t) => { const k = 0.7 + 0.3 * Math.sin(t * 1.4); glow.material.color.setRGB(0.45 * k + 0.1, 0.75 * k + 0.15, 1); };
    }
    // 大きめに見せる（popIn が外側の scale を 1 に戻すので、内側の Group で拡大）
    const root = new THREE.Group();
    g.scale.setScalar({ slide: 1.35, xtree: 1.3, swing: 1.2, snowmen: 1.15, icecastle: 1.2 }[id] || 1);
    root.add(g); root.userData.tick = g.userData.tick;
    return root;
  }
  const BLD = {
    // 犬小屋とそり置き場
    kennel: () => merged([
      part(Box(1.5, 0.9, 1.3), 0x8a5d3b, [-0.4, 0.45, 0]),
      part(Cone(1.25, 0.7, 4), 0xb5473a, [-0.4, 1.25, 0], [0, Math.PI / 4, 0]),
      part(Box(0.5, 0.55, 0.06), DARK, [-0.4, 0.3, 0.66]),
      part(Box(0.08, 0.06, 1.6), 0x5a3d26, [0.75, 0.05, 0]), part(Box(0.08, 0.06, 1.6), 0x5a3d26, [1.35, 0.05, 0]),
      part(Box(0.75, 0.06, 1.1), WOOD, [1.05, 0.22, -0.1]),
      part(Box(0.06, 0.7, 0.06), WOOD, [0.75, 0.55, -0.6]), part(Box(0.06, 0.7, 0.06), WOOD, [1.35, 0.55, -0.6]), part(Box(0.66, 0.06, 0.06), WOOD, [1.05, 0.9, -0.6]),
    ]),
    tent: () => merged([
      part(Cone(1.3, 1.9, 4), 0xd98c4a, [0, 0.95, 0], [0, Math.PI / 4, 0]),
      part(Cone(0.5, 0.7, 4), SNOW, [0, 1.58, 0], [0, Math.PI / 4, 0]),
      part(Box(0.55, 0.85, 0.1), DARK, [0, 0.42, 0.62], [-0.33, 0, 0]),
    ]),
    lumber: () => merged([...hutParts(0x8a5d3b), ...logPile(1.55, 0.2), part(Box(0.5, 0.5, 0.5), 0x9c7550, [-1.5, 0.25, 0.4])]),
    stoker: () => merged([...hutParts(0x5f5a55), part(Box(0.8, 0.5, 0.9), 0x3d3f45, [1.55, 0.35, 0.2]), part(Ico(0.32), 0x1c1e24, [1.55, 0.7, 0.2], [0, 0, 0], [1.2, 0.6, 1.2])]),
    hunter: () => merged([...hutParts(0x6e5a44), part(Box(0.1, 1.3, 0.1), WOOD, [1.5, 0.65, -0.4]), part(Box(0.1, 1.3, 0.1), WOOD, [1.5, 0.65, 0.4]), part(Box(0.08, 0.08, 1.0), WOOD, [1.5, 1.25, 0]), part(Box(0.05, 0.7, 0.7), 0xb49a76, [1.5, 0.85, 0])]),
    workshop: () => merged([...hutParts(0x7c4f3a), part(Box(0.4, 1.1, 0.4), STONE, [0.6, 2.1, -0.4]), part(Box(0.5, 0.35, 0.3), 0x2e3138, [1.6, 0.45, 0.3]), part(Box(0.25, 0.25, 0.25), WOOD, [1.6, 0.13, 0.3])]),
    mine: () => merged([
      part(Ico(1.9), STONE, [0, 0.5, -0.3], [0, 0, 0], [1, 0.75, 1]),
      part(Ico(1.0), SNOW, [0, 1.8, -0.4], [0, 0, 0], [1.2, 0.35, 1.1]),
      part(Box(1.1, 1.2, 0.6), 0x15161a, [0, 0.6, 1.15]),
      part(Box(0.15, 1.3, 0.15), WOOD, [-0.6, 0.65, 1.45]), part(Box(0.15, 1.3, 0.15), WOOD, [0.6, 0.65, 1.45]),
      part(Box(1.45, 0.18, 0.18), WOOD, [0, 1.3, 1.45]),
      part(Box(0.7, 0.4, 0.5), 0x4a4d55, [1.3, 0.3, 1.6]), part(Ico(0.25), 0x1c1e24, [1.3, 0.55, 1.6]),
    ]),
    tower: () => merged([
      ...[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([x, z]) => part(Box(0.16, 3.3, 0.16), WOOD, [x, 1.65, z])),
      part(Box(1.7, 0.16, 1.7), 0x8a5d3b, [0, 3.3, 0]),
      part(Box(1.7, 0.5, 0.08), 0x8a5d3b, [0, 3.6, 0.82]), part(Box(1.7, 0.5, 0.08), 0x8a5d3b, [0, 3.6, -0.82]),
      part(Box(0.08, 0.5, 1.7), 0x8a5d3b, [0.82, 3.6, 0]), part(Box(0.08, 0.5, 1.7), 0x8a5d3b, [-0.82, 3.6, 0]),
      ...[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([x, z]) => part(Box(0.1, 0.9, 0.1), WOOD, [x, 4.0, z])),
      part(Cone(1.4, 0.9, 4), SNOW, [0, 4.85, 0], [0, Math.PI / 4, 0]),
    ]),
    pile: () => merged([
      // 木・石炭・肉の板（あとから使う資源の板は buildPileItems で別に作り、解放されたら出す）
      ...[-1.6, 0, 1.6].map((x) => part(Box(1.35, 0.14, 1.9), 0x9c7550, [x, 0.07, 0])),
      part(Box(0.12, 0.7, 0.12), WOOD, [-2.35, 0.35, -0.9]), part(Box(0.7, 0.45, 0.06), 0xd8c09a, [-2.35, 0.8, -0.9]),
    ]),
  };
  BLD.lodge = () => merged([
    part(Box(3.6, 1.5, 2.2), 0x7a5536, [0, 0.75, 0]),
    part(Box(3.9, 0.9, 2.6), SNOW, [0, 1.9, 0], [0, 0, 0], [1, 1, 1]),
    part(Cone(1.85, 1.0, 4), SNOW, [-1.0, 2.2, 0], [0, Math.PI / 4, 0], [1, 1, 0.75]),
    part(Cone(1.85, 1.0, 4), SNOW, [1.0, 2.2, 0], [0, Math.PI / 4, 0], [1, 1, 0.75]),
    part(Box(0.6, 0.9, 0.06), DARK, [0, 0.45, 1.11]),
    part(Box(0.45, 0.35, 0.06), 0xffd27a, [-1.1, 0.85, 1.11]), part(Box(0.45, 0.35, 0.06), 0xffd27a, [1.1, 0.85, 1.11]),
    part(Box(0.35, 0.9, 0.35), STONE, [1.3, 2.4, -0.5]),
  ]);
  BLD.ironmine = () => merged([
    part(Ico(2.0), 0x6a6470, [0, 0.5, -0.4], [0, 0, 0], [1.1, 0.8, 1]),
    part(Ico(1.0), SNOW, [0, 1.9, -0.5], [0, 0, 0], [1.3, 0.35, 1.1]),
    part(Box(1.2, 1.3, 0.6), 0x15161a, [0, 0.65, 1.15]),
    part(Box(0.16, 1.4, 0.16), WOOD, [-0.65, 0.7, 1.45]), part(Box(0.16, 1.4, 0.16), WOOD, [0.65, 0.7, 1.45]),
    part(Box(1.55, 0.2, 0.2), WOOD, [0, 1.4, 1.45]),
    part(Box(0.9, 0.5, 0.6), 0x4a4d55, [1.5, 0.35, 1.7]), part(Ico(0.25), 0xc0602a, [1.4, 0.65, 1.7]), part(Ico(0.2), 0x6a6470, [1.65, 0.62, 1.6]),
    part(Box(0.12, 0.06, 3), 0x555a62, [-0.25, 0.03, 2.6]), part(Box(0.12, 0.06, 3), 0x555a62, [0.25, 0.03, 2.6]),
  ]);
  BLD.quarry = () => merged([
    part(Box(2.2, 1.2, 1.8), 0x6d7f8e, [0, 0.6, 0]),
    part(Cone(1.8, 0.9, 4), SNOW, [0, 1.65, 0], [0, Math.PI / 4, 0]),
    part(Box(0.5, 0.8, 0.06), DARK, [0, 0.4, 0.91]), part(Box(0.4, 0.3, 0.06), 0xffd27a, [0.7, 0.8, 0.91]),
    part(Box(0.9, 0.5, 0.6), 0x4a4d55, [1.6, 0.35, 0.5]), part(Cyl(0.08, 0.12, 0.5, 6), CRY, [1.5, 0.75, 0.5], [0.2, 0, 0.3]), part(Cyl(0.07, 0.1, 0.4, 6), CRY2, [1.75, 0.7, 0.4], [-0.2, 0, -0.4]),
    part(Box(0.08, 1.0, 0.08), WOOD, [-1.5, 0.5, 0.6]), part(Box(0.5, 0.08, 0.08), 0xc8d0da, [-1.5, 1.0, 0.6]),
  ]);
  BLD.manor = () => merged([
    part(Box(4.6, 2.4, 2.6), 0x8a5d3b, [0, 1.2, 0]), part(Box(4.9, 0.25, 2.9), 0x5e3c24, [0, 2.45, 0]),
    part(Cone(2.0, 1.4, 4), SNOW, [-1.25, 3.25, 0], [0, Math.PI / 4, 0], [1.2, 1, 0.95]), part(Cone(2.0, 1.4, 4), SNOW, [1.25, 3.25, 0], [0, Math.PI / 4, 0], [1.2, 1, 0.95]),
    part(Box(0.8, 1.1, 0.06), DARK, [0, 0.55, 1.31]),
    ...[-1.6, -0.8, 0.8, 1.6].flatMap((x) => [part(Box(0.45, 0.4, 0.06), 0xffd27a, [x, 0.9, 1.31]), part(Box(0.45, 0.4, 0.06), 0xffd27a, [x, 1.85, 1.31])]),
    part(Box(0.4, 1.2, 0.4), STONE, [1.7, 3.4, -0.6]), part(Box(0.4, 1.2, 0.4), STONE, [-1.7, 3.4, -0.6]),
  ]);
  const workHut = (wall, extra) => merged([...hutParts(wall), ...extra]);
  BLD.obsmine = () => workHut(0x4a4440, [part(Box(0.9, 0.5, 0.6), 0x2c3038, [1.6, 0.35, 0.5]), part(Cone(0.14, 0.4, 4), OBS, [1.5, 0.75, 0.5]), part(Cone(0.12, 0.34, 4), OBS2, [1.75, 0.7, 0.4], [0.3, 0, 0.3]), part(Box(0.08, 1.0, 0.08), WOOD, [-1.5, 0.5, 0.6])]);
  BLD.gearworks = () => workHut(0x6a5a4a, [...gearGeo(0.45, 0xa08a5a, [1.2, 1.1, 0.92], [0, 0, 0]), ...gearGeo(0.3, 0x8a8f99, [-1.2, 1.0, 0.92], [0, 0, 0]), part(Box(0.4, 1.1, 0.4), STONE, [0.6, 2.1, -0.4])]);
  BLD.starhut = () => workHut(0x4f5a7a, [part(Cyl(0.08, 0.1, 1.0, 6), 0x2c3038, [1.3, 1.9, 0], [0, 0, -0.6]), part(Cyl(0.16, 0.12, 0.5, 8), 0xc8d0da, [1.6, 2.3, 0], [0, 0, -0.6]), part(Ico(0.2), 0xffe46a, [-1.5, 0.3, 0.6])]);
  BLD.watch = () => workHut(0x5a4a3a, [part(Cyl(0.06, 0.06, 2.6, 6), WOOD, [1.4, 1.3, 0.7]), part(Box(0.7, 0.45, 0.04), 0xc84a3a, [1.78, 2.35, 0.7]), part(Cone(0.12, 0.35, 4), 0xc8d0da, [-1.4, 1.75, 0.7]), part(Cyl(0.04, 0.04, 1.6, 5), WOOD, [-1.4, 0.8, 0.7])]);
  // 峠をふさぐ雪だまりと倒木
  const DRIFT = merged([
    part(Ico(3.2), SNOW, [0, 0, 0], [0, 0, 0], [2.4, 0.75, 1.1]),
    part(Ico(2.2), 0xe6edf7, [2.8, 0.3, 1.2], [0, 0, 0], [1.4, 0.8, 1]),
    part(Ico(2.0), 0xe6edf7, [-3.2, 0.2, -1], [0, 0, 0], [1.5, 0.8, 1]),
    part(Cyl(0.3, 0.35, 7, 7), 0x6e4a2e, [0.5, 1.6, 1.6], [0, 0.3, Math.PI / 2]),
    part(Cyl(0.28, 0.3, 6, 7), 0x6e4a2e, [-1, 2.2, 0.5], [0, -0.4, Math.PI / 2]),
  ]);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.92 });
  const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xfff1a8 });
  const flameMat3 = new THREE.MeshBasicMaterial({ color: 0xffb03a });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a });
  const coldGlow = new THREE.Color(0x2a2522), hotGlow = new THREE.Color(0xff7a2a);
  const flames = []; // {outer, inner, base}
  function makeFlame(scale, always = false) {
    const f = new THREE.Group();
    const o = new THREE.Mesh(Cone(0.9, 1.9, 7), flameMat), m = new THREE.Mesh(Cone(0.65, 1.5, 6), flameMat3), i = new THREE.Mesh(Cone(0.42, 1.0, 6), flameMat2);
    o.position.y = 0.95; m.position.set(0.15, 0.85, 0.1); m.rotation.y = 0.5; i.position.y = 0.5;
    const side = [0, 1, 2].map((k) => { const c = new THREE.Mesh(Cone(0.35, 1.0, 5), flameMat); const a = (k / 3) * TAU; c.position.set(Math.cos(a) * 0.55, 0.45, Math.sin(a) * 0.55); f.add(c); return c; });
    f.add(o, m, i); f.scale.setScalar(scale); f.userData.side = side;
    flames.push({ f, base: scale, always });
    return f;
  }
  function makeHeater(always = false) {
    const g = new THREE.Group();
    g.add(meshOf(merged([part(Cyl(0.55, 0.65, 0.8, 8), 0x3a3f4a, [0, 0.4, 0]), part(Cyl(0.7, 0.55, 0.25, 8), 0x2c3038, [0, 0.9, 0])])));
    const fl = makeFlame(0.45, always); fl.position.y = 0.95; g.add(fl);
    if (always) {
      // 前哨キャンプ: ストーブ + 小さなテントと薪
      g.add(meshOf(merged([
        part(Cone(1.1, 1.6, 4), 0x5f7f9a, [-2.2, 0.8, -1.2], [0, Math.PI / 4, 0]), part(Cone(0.42, 0.6, 4), SNOW, [-2.2, 1.33, -1.2], [0, Math.PI / 4, 0]),
        ...logPile(1.8, -1.2), part(Box(0.12, 1.4, 0.12), WOOD, [1.6, 0.7, 1.4]), part(Box(0.9, 0.5, 0.06), 0xd8c09a, [1.6, 1.25, 1.4]),
      ])));
    }
    return g;
  }

  // のろし台: 石の柱の上で火が燃え続ける
  function makeBeacon() {
    const g = new THREE.Group();
    g.add(meshOf(merged([
      part(Cyl(0.75, 0.95, 0.5, 8), STONE, [0, 0.25, 0]), part(Cyl(0.45, 0.6, 1.6, 8), 0x5b6270, [0, 1.25, 0]),
      part(Cyl(0.85, 0.5, 0.4, 8), 0x2c3038, [0, 2.2, 0]), part(Ico(0.4), SNOW, [0.5, 0.45, 0.4], [0, 0, 0], [1, 0.4, 1]),
    ])));
    const fl = makeFlame(0.55, true); fl.position.y = 2.35; g.add(fl);
    return g;
  }
  // 灯台: 段階ごとに 土台 → 塔 → 灯室と光
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  let beam = null;
  function makeLighthouse() {
    const g = new THREE.Group();
    const base = meshOf(merged([
      part(Cyl(2.3, 2.6, 0.8, 10), STONE, [0, 0.4, 0]), part(Cyl(2.0, 2.0, 0.12, 10), 0x5b6270, [0, 0.85, 0]),
      ...[0, 1, 2, 3, 4, 5].map((i) => part(Box(0.35, 0.35, 0.35), 0x5b6270, [Math.cos(i * 1.05) * 2.3, 1.0, Math.sin(i * 1.05) * 2.3])),
    ]));
    const tower = meshOf(merged([
      ...[0, 1, 2, 3, 4].map((i) => part(Cyl(1.45 - i * 0.12, 1.57 - i * 0.12, 1.4, 10), i % 2 ? 0xc8443c : 0xf3efe6, [0, 1.6 + i * 1.4, 0])),
      part(Box(0.45, 0.8, 0.06), DARK, [0, 1.3, 1.55]),
      part(Cyl(1.3, 1.3, 0.18, 10), 0x2c3038, [0, 8.3, 0]),
    ]));
    const top = new THREE.Group();
    top.add(meshOf(merged([
      ...[0, 1, 2, 3, 4, 5].map((i) => part(Box(0.08, 1.1, 0.08), 0x2c3038, [Math.cos(i * 1.05) * 0.85, 8.95, Math.sin(i * 1.05) * 0.85])),
      part(Cone(1.15, 0.9, 10), 0xc8443c, [0, 9.95, 0]), part(Ico(0.14), 0x2c3038, [0, 10.45, 0]),
    ])));
    const lamp = new THREE.Mesh(Ico(0.45), lampMat); lamp.position.y = 8.9; top.add(lamp);
    beam = new THREE.Group(); beam.position.y = 8.9;
    for (const sgn of [1, -1]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(2.2, 26, 16, 1, true), beamMat);
      c.rotation.x = sgn * Math.PI / 2; c.position.z = sgn * 13; beam.add(c);
    }
    top.add(beam);
    g.add(base, tower, top);
    g.userData.set = (lv) => { tower.visible = lv >= 2; top.visible = lv >= 3; };
    return g;
  }

  // 名所の建物: 段階 1 で土台、2 で完成（火や光）
  function makeLandmark(id) {
    const g = new THREE.Group(), a = new THREE.Group(), b = new THREE.Group();
    g.add(a, b);
    const A = (...ps) => a.add(meshOf(merged(ps))), B = (...ps) => b.add(meshOf(merged(ps)));
    const fire = (sc, x, y, z) => { const f = makeFlame(sc, true); f.position.set(x, y, z); b.add(f); };
    if (id === 'forge') {
      A(part(Box(3.2, 2.2, 2.4), 0x5b6270, [0, 1.1, 0]), part(Box(1.2, 1.0, 0.2), 0x15161a, [0, 0.8, 1.21]), part(Cyl(0.5, 0.6, 3, 8), STONE, [1, 3.4, -0.5]),
        part(Box(0.9, 0.45, 0.45), 0x2c3038, [-2.2, 0.75, 1]), part(Box(0.4, 0.5, 0.3), 0x2c3038, [-2.2, 0.25, 1]));
      B(part(Box(1.0, 0.8, 0.1), 0xff8a2a, [0, 0.75, 1.25]), part(Box(0.3, 0.2, 0.3), 0xffb03a, [-2.2, 1.05, 1]));
      fire(0.4, 1, 5, -0.5);
    } else if (id === 'shrine') {
      A(part(Box(3, 0.4, 2.6), STONE, [0, 0.2, 0]), part(Box(2, 1.4, 1.6), 0x8a4a2a, [0, 1.1, 0]), part(Cone(1.9, 1.0, 4), SNOW, [0, 2.3, 0], [0, Math.PI / 4, 0], [1, 1, 0.8]),
        part(Box(0.5, 0.8, 0.06), DARK, [0, 0.8, 0.81]),
        ...[-1.6, 1.6].flatMap((x) => [part(Box(0.25, 0.9, 0.25), STONE, [x, 0.45, 1.6]), part(Box(0.5, 0.35, 0.5), STONE, [x, 1.05, 1.6]), part(Cone(0.45, 0.35, 4), STONE, [x, 1.4, 1.6], [0, Math.PI / 4, 0])]));
      B(part(Box(0.3, 0.2, 0.3), 0xffd27a, [-1.6, 1.05, 1.6]), part(Box(0.3, 0.2, 0.3), 0xffd27a, [1.6, 1.05, 1.6]), part(Box(0.4, 0.35, 0.06), 0xffd27a, [0.6, 1.2, 0.81]));
    } else if (id === 'engine') {
      A(part(Box(3.6, 0.4, 2.6), STONE, [0, 0.2, 0]), part(Cyl(1.0, 1.0, 3.2, 10), 0x6d7584, [0, 1.4, 0], [0, 0, Math.PI / 2]),
        part(Cyl(0.3, 0.3, 2.4, 8), 0x55504a, [1.1, 2.6, -0.4]), part(Cyl(0.25, 0.25, 2.0, 8), 0x7a4a2a, [-1.0, 2.4, 0.4]),
        ...gearGeo(0.6, 0xa08a5a, [-1.65, 1.4, 0], [0, Math.PI / 2, 0]), ...gearGeo(0.4, 0x8a8f99, [1.65, 1.6, 0.3], [0, Math.PI / 2, 0]));
      B(part(Box(0.7, 0.5, 0.1), 0xff8a2a, [0, 1.3, 1.0]), part(Ico(0.3), 0xffb03a, [1.1, 3.9, -0.4]));
      fire(0.35, 1.1, 3.8, -0.4);
    } else if (id === 'observatory') {
      A(part(Cyl(2.2, 2.4, 0.6, 12), STONE, [0, 0.3, 0]), part(Cyl(1.7, 1.7, 1.6, 12), 0xe6e0d4, [0, 1.4, 0]),
        part(new THREE.SphereGeometry(1.75, 12, 6, 0, TAU, 0, Math.PI / 2), 0xc8d0da, [0, 2.2, 0]),
        part(Box(0.5, 0.8, 0.06), DARK, [0, 0.9, 1.7]));
      B(part(Cyl(0.18, 0.25, 2.2, 8), 0x2c3038, [0.6, 3.4, 0.4], [0.5, 0, -0.6]), part(Box(0.35, 0.3, 0.06), 0xffd27a, [0.9, 1.5, 1.6]));
    } else if (id === 'beaconpk') {
      A(part(Cyl(1.6, 1.9, 0.6, 8), STONE, [0, 0.3, 0]), ...[0, 1, 2, 3].map((i) => part(Cyl(0.18, 0.18, 2.2, 6), 0x6e4a2e, [0, 1.1, 0], [0.5, i * 0.8, 0])), part(Ico(0.6), 0x6e4a2e, [0, 1.0, 0], [0, 0, 0], [1, 0.6, 1]));
      fire(1.1, 0, 1.2, 0);
    } else if (id === 'clock') {
      A(part(Box(2.6, 5, 2.6), 0x8a8478, [0, 2.5, 0]), part(Box(2.8, 0.3, 2.8), 0x6d6560, [0, 5.1, 0]), part(Box(0.7, 1.2, 0.06), DARK, [0, 0.6, 1.31]));
      B(part(Box(2.2, 2.4, 2.2), 0x8a8478, [0, 6.4, 0]), part(Cone(1.9, 2.0, 4), 0x3f5a7a, [0, 8.6, 0], [0, Math.PI / 4, 0]),
        part(Cyl(0.85, 0.85, 0.08, 16), 0xf3efe6, [0, 6.4, 1.12], [Math.PI / 2, 0, 0]), part(Box(0.08, 0.6, 0.04), 0x22252b, [0, 6.6, 1.18]), part(Box(0.45, 0.08, 0.04), 0x22252b, [0.18, 6.4, 1.18]),
        part(Cyl(0.35, 0.5, 0.6, 8), 0xc0a040, [0, 7.4, 0]));
    } else if (id === 'flame') {
      A(part(Cyl(2.6, 2.9, 0.5, 8), 0x9fc6e6, [0, 0.25, 0]), part(Cyl(2.0, 2.3, 0.5, 8), 0xbfe3f2, [0, 0.75, 0]), part(Cyl(0.7, 1.0, 1.6, 8), 0xdff2fa, [0, 1.8, 0]), part(Cyl(1.1, 0.7, 0.4, 8), 0x8fc8e6, [0, 2.7, 0]));
      fire(1.3, 0, 2.8, 0);
    }
    g.userData.set = (lv) => { a.visible = lv >= 1; b.visible = lv >= 2; };
    return g;
  }

  // かまど（中央）
  const furnace = new THREE.Group();
  {
    furnace.add(meshOf(merged([
      part(Cyl(2.0, 2.2, 0.5, 10), STONE, [0, 0.25, 0]),
      part(Cyl(1.4, 1.6, 1.6, 10), 0x3a3f4a, [0, 1.3, 0]),
      part(Cyl(1.47, 1.47, 0.14, 10), 0x9c7a3c, [0, 0.85, 0]),
      part(Cyl(1.43, 1.43, 0.14, 10), 0x9c7a3c, [0, 1.85, 0]),
      part(Cyl(1.75, 1.35, 0.45, 10), 0x2c3038, [0, 2.3, 0]),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => part(Box(0.25, 0.25, 0.25), STONE, [Math.cos((i / 8) * TAU) * 2.05, 0.6, Math.sin((i / 8) * TAU) * 2.05])),
    ])));
    for (let i = 0; i < 4; i++) {
      const grate = new THREE.Mesh(Box(0.7, 0.55, 0.08), glowMat);
      const a = (i / 4) * TAU + Math.PI / 4;
      grate.position.set(Math.sin(a) * 1.5, 1.3, Math.cos(a) * 1.5); grate.rotation.y = a;
      furnace.add(grate);
    }
    const fl = makeFlame(1); fl.position.y = 2.45; furnace.add(fl);
    furnace.userData.flame = fl;
    scene.add(furnace);
  }
  // かまどの大きさ: Lv が上がると主に上へ伸びる（横に広がると資材置き場や強化の台にかぶるため）
  const setFurnScale = (k = 1) => furnace.scale.set((1 + (flv() - 1) * 0.012) * k, (1 + (flv() - 1) * 0.03) * k, (1 + (flv() - 1) * 0.012) * k);

  // 火の粉
  const SPARK_N = 60;
  const sparkPos = new Float32Array(SPARK_N * 3), sparkLife = new Float32Array(SPARK_N);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffb347, size: 0.22, transparent: true, depthWrite: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  for (let i = 0; i < SPARK_N; i++) sparkLife[i] = R() * 2;
  function updSparks(dt, on) {
    sparks.visible = on;
    if (!on) return;
    const s = furnace.scale.x, sy = furnace.scale.y;
    for (let i = 0; i < SPARK_N; i++) {
      const j = i * 3;
      sparkLife[i] -= dt;
      if (sparkLife[i] <= 0) {
        sparkLife[i] = 1.2 + R() * 1.2;
        sparkPos[j] = (R() - 0.5) * 1.6 * s; sparkPos[j + 1] = 3.2 * sy; sparkPos[j + 2] = (R() - 0.5) * 1.6 * s;
      }
      sparkPos[j] += Math.sin(i + sparkLife[i] * 3) * dt * 0.8;
      sparkPos[j + 1] += dt * (2.2 + (i % 4) * 0.4);
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }

  // =====================================================================
  // 資源（木・石炭の岩）
  // =====================================================================
  const nodes = [];
  const NODE = {
    wood: { r: 0.5, max: 4, regen: 35, full: TREE, stub: STUMP, col: 0.45 },
    coal: { r: 0.95, max: 6, regen: 45, full: ROCK, stub: PEBBLE, col: 0.9 },
    iron: { r: 0.95, max: 5, regen: 55, full: IRON_ROCK, stub: PEBBLE, col: 0.9 },
    fish: { r: 0.7, max: 3, regen: 40, full: FISH_HOLE, stub: FISH_ICE, col: 0, give: 'meat' },
    crystal: { r: 0.9, max: 4, regen: 70, full: CRYSTAL_ROCK, stub: ICE_CHIP, col: 0.85 },
    obsidian: { r: 0.9, max: 4, regen: 60, full: OBS_ROCK, stub: DARK_CHIP, col: 0.85 },
    scrap: { r: 0.9, max: 4, regen: 60, full: SCRAP, stub: PEBBLE, col: 0.85, give: 'gear' },
    star: { r: 0.7, max: 3, regen: 25, full: STAR_ROCK, stub: PEBBLE, col: 0.6 },
  };
  const VILLAGE_TREES = 65, VILLAGE_TREE_WOOD = 8; // 村の木の本数と、1本からとれる薪。95本×4 から減らしたぶん多くとれるようにして、木こり小屋の産出を前とほぼ同じにしている（変えたら balance:frost で確かめる）
  function addNode(type, x, z, rng = rnd) {
    const D = NODE[type];
    const s = type === 'wood' ? 0.85 + rng() * 0.4 : type === 'fish' ? 1 : 0.9 + rng() * 0.3;
    const n = { type, give: D.give || type, x, z, r: D.r, max: D.max, regen: 0, shake: 0, res: null, s, inner: Math.hypot(x, z) < WORLD_R };
    n.amt = n.max;
    n.full = meshOf(D.full); n.stub = meshOf(D.stub);
    if (type === 'fish') n.full.castShadow = n.stub.castShadow = false;
    const ry = rng() * TAU;
    for (const m of [n.full, n.stub]) { m.position.set(x, 0, z); m.rotation.y = ry; m.scale.setScalar(s); scene.add(m); }
    n.stub.visible = false;
    nodes.push(n);
  }
  const ROCKFIELDS = []; // 雪原の岩場の中心（ミニマップに出す）
  {
    const ok = (x, z, gap) => nodes.every((n) => Math.hypot(n.x - x, n.z - z) > gap) && WPADS.every((p) => p.id === 'kennel' || p.id === 'up_armor' || (p.kind === 'deco' ? Math.hypot(p.x - x, p.z - z) > p.slot.clear + 1.5 : Math.hypot(p.x - x, p.z - z) > 3.4 && Math.hypot(p.x - x, p.z + 2.4 - z) > 3));
    let tries = 0;
    while (nodes.filter((n) => n.type === 'coal').length < 14 && tries++ < 2000) {
      const a = rnd() * TAU, r = 3 + rnd() * 9, x = COAL.x + Math.cos(a) * r, z = COAL.z + Math.sin(a) * r;
      if (Math.hypot(x, z) < WORLD_R - 3 && ok(x, z, 2.9)) addNode('coal', x, z);
    }
    tries = 0;
    while (nodes.filter((n) => n.type === 'coal').length < 21 && tries++ < 2000) {
      const a = rnd() * TAU, r = 32 + rnd() * 14, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (ok(x, z, 6)) addNode('coal', x, z);
    }
    tries = 0;
    while (nodes.filter((n) => n.type === 'wood').length < 95 && tries++ < 6000) {
      const a = rnd() * TAU, r = 13 + Math.sqrt(rnd()) * 35, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - COAL.x, z - COAL.z) > 13 && ok(x, z, 2.5)) addNode('wood', x, z);
    }
    // ---- 尾根の外の雪原 ----
    const M = AREAS.mine, L = AREAS.lake;
    const nearArea = (x, z, gap) => Object.values(AREAS).some((A) => Math.hypot(x - A.x, z - A.z) < (A === L ? LAKE_R : A.r * 0.6) + gap) || Math.hypot(x - CARAVAN.x, z - CARAVAN.z) < 7;
    const outer = (x, z) => { const r = Math.hypot(x, z); return r > RIDGE_OUT + 3 && r < OUTER_R - 3; };
    tries = 0;
    while (nodes.filter((n) => n.type === 'iron').length < 16 && tries++ < 3000) {
      const a = rnd() * TAU, r = 4 + rnd() * 12, x = M.x + Math.cos(a) * r, z = M.z - 4 + Math.sin(a) * r;
      if (outer(x, z) && ok(x, z, 2.9) && Math.hypot(x - 0, z + 90) > 4) addNode('iron', x, z);
    }
    tries = 0;
    while (nodes.filter((n) => n.type === 'fish').length < 9 && tries++ < 2000) {
      const a = rnd() * TAU, r = 3 + rnd() * (LAKE_R - 6), x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r;
      if (ok(x, z, 4)) addNode('fish', x, z);
    }
    // 追加の釣り穴（9→12）。後の配置がずれないよう別の乱数で置く
    {
      let s2 = 20261220;
      const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 2000 && nodes.filter((n) => n.type === 'fish').length < 12; k++) {
        const a = r2() * TAU, r = 3 + r2() * (LAKE_R - 6), x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r;
        if (ok(x, z, 4)) addNode('fish', x, z, r2);
      }
    }
    tries = 0;
    while (nodes.filter((n) => n.type === 'coal').length < 29 && tries++ < 3000) {
      const a = rnd() * TAU, r = RIDGE_OUT + 5 + rnd() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (outer(x, z) && !nearArea(x, z, 4) && ok(x, z, 8)) addNode('coal', x, z);
    }
    tries = 0;
    while (nodes.filter((n) => n.type === 'wood').length < 215 && tries++ < 8000) {
      // 雪原の林: いくつかの塊にまとめる
      const c = Math.floor(rnd() * 9), ca = c * 0.7 + 0.4, cr = 80 + (c % 3) * 18;
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 13, x = Math.cos(ca) * cr + Math.cos(a) * r, z = Math.sin(ca) * cr + Math.sin(a) * r;
      if (outer(x, z) && !nearArea(x, z, 5) && ok(x, z, 2.6)) addNode('wood', x, z);
    }
    // 雪原の岩場: 林と林のあいだに、石の岩をまとめて置く（石材をまとめて掘れる場所）
    for (let c = 0; c < 9; c += 2) {
      const ca = c * 0.7 + 0.75, cr = 86 + (c % 4) * 8, cx = Math.cos(ca) * cr, cz = Math.sin(ca) * cr, want = nodes.length + 7;
      ROCKFIELDS.push({ x: cx, z: cz });
      tries = 0;
      while (nodes.length < want && tries++ < 600) {
        const a = rnd() * TAU, r = Math.sqrt(rnd()) * 9, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (outer(x, z) && !nearArea(x, z, 4) && ok(x, z, 3.1)) addNode('coal', x, z);
      }
    }
    // 村の木を間引く: いちばん込み合っている木から順に抜く（乱数を使わないので、ほかの配置は変わらない）
    {
      const trees = nodes.filter((n) => n.type === 'wood' && n.inner);
      const crowd = (t) => trees.reduce((sum, o) => (o === t ? sum : sum + 1 / ((o.x - t.x) ** 2 + (o.z - t.z) ** 2)), 0);
      while (trees.length > VILLAGE_TREES) {
        const t = trees.reduce((a, b) => (crowd(b) > crowd(a) ? b : a));
        trees.splice(trees.indexOf(t), 1);
        nodes.splice(nodes.indexOf(t), 1);
        scene.remove(t.full, t.stub);
      }
      for (const t of trees) t.amt = t.max = VILLAGE_TREE_WOOD;
    }
    // トロッコの線路の上にあるものは横へよける（線路はほぼ南北なので東西へずらす）
    for (const n of nodes) {
      const need = (n.type === 'wood' ? 1.9 : 1.2) + n.r * n.s;
      if (railDist(n.x, n.z) >= need) continue;
      const sx = n.x < -4.4 ? -1 : 1;
      for (let i = 0; i < 40 && railDist(n.x, n.z) < need; i++) n.x += sx * 0.2;
      for (const m of [n.full, n.stub]) m.position.x = n.x;
    }
  }
  function deplete(n) {
    n.amt = 0; n.regen = NODE[n.type].regen;
    n.full.visible = false; n.stub.visible = true;
    burst(n.x, n.z, 0xffffff, 8, 0.8);
    rebuildColliders();
  }

  // =====================================================================
  // 当たり判定
  // =====================================================================
  let colliders = [];
  const extraCol = []; // 名所の岩など

  // =====================================================================
  // 雪原の名所
  // =====================================================================
  const steam = [];
  let wreckM = null;
  {
    const parts = [];
    const at = (A, dx, dz) => [A.x + dx, A.z + dz];
    const rock = (x, z, r, col = true) => { parts.push(part(Ico(r), STONE, [x, r * 0.3, z], [0, rnd() * 3, 0], [1, 0.7, 1]), part(Ico(r * 0.62), SNOW, [x, r * 0.78, z], [0, 0, 0], [1, 0.35, 1])); if (col) extraCol.push({ x, z, r: r * 0.9 }); };
    // 北の廃坑: 古いやぐら・線路・壊れたトロッコ
    {
      const [x, z] = at(AREAS.mine, -6, -9);
      parts.push(
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => part(Box(0.22, 5, 0.22), 0x4a3524, [x + a, 2.5, z + b], [0, 0, a * b * 0.05])),
        part(Box(2.4, 0.2, 2.4), 0x4a3524, [x, 4.9, z]), part(Cyl(0.7, 0.7, 0.2, 10), 0x3a3d45, [x, 5.4, z], [Math.PI / 2, 0, 0]),
        part(Box(2.6, 0.18, 0.18), 0x4a3524, [x, 2.6, z + 1], [0, 0, 0.5]),
        part(Ico(1.6), 0x5a5560, [x, 0.6, z - 2.4], [0, 0, 0], [1.6, 0.9, 1]), part(Box(1.3, 1.4, 0.5), 0x111216, [x, 0.7, z - 1.2]),
      );
      extraCol.push({ x, z, r: 1.6 }, { x, z: z - 2.4, r: 2.2 });
      for (let i = 0; i < 9; i++) parts.push(part(Box(1.4, 0.06, 0.18), 0x4a3524, [x + 0.2, 0.03, z + 2 + i * 0.9]));
      parts.push(part(Box(0.08, 0.08, 8), 0x555a62, [x - 0.3, 0.09, z + 5.6]), part(Box(0.08, 0.08, 8), 0x555a62, [x + 0.7, 0.09, z + 5.6]));
      // 壊れたトロッコ（直すと消えて、線路の上に新しいトロッコが出る）
      wreckM = meshOf(merged([part(Box(1.0, 0.6, 0.7), 0x6a4a3a, [x + 2.6, 0.35, z + 7.5], [0.2, 0.5, 1.3]), part(Ico(0.3), 0xc0602a, [x + 2.9, 0.2, z + 8.2])]));
      scene.add(wreckM);
    }
    // 温泉: 湯気の立つ池と岩
    {
      const { x, z } = AREAS.spring;
      const water = new THREE.Mesh(new THREE.CircleGeometry(SPRING_R, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6fc6d8, emissive: 0x1a4a55 }));
      water.position.set(x, 0.04, z); water.receiveShadow = true; scene.add(water);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + rnd() * 0.2; rock(x + Math.cos(a) * (SPRING_R + 0.6), z + Math.sin(a) * (SPRING_R + 0.6), 0.6 + rnd() * 0.5, false); }
      const sm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(Ico(0.35 + rnd() * 0.3), sm.clone());
        const a = rnd() * TAU, r = rnd() * (SPRING_R - 1.5);
        m.userData = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, ph: rnd() * 4 };
        scene.add(m); steam.push(m);
      }
    }
    // 湯けむりの滝: 岩の崖から、温泉の湯が滝つぼへ落ちる（仲間との滝修行の場所）
    // カメラはいつも南から見下ろすので、崖は滝つぼの北側に置き、落ちる湯は南を向ける
    {
      const { x, z } = AREAS.falls;
      // 崖: 滝つぼの北に、まん中が高い岩の壁
      for (let i = -3; i <= 3; i++) {
        const cx = x + i * 1.9, cz = z - 4.4 - Math.abs(i) * 0.45, h = 7 - Math.abs(i) * 0.9, w = 2.3 + rnd() * 0.4;
        parts.push(part(Box(w, h, 2.6), STONE, [cx, h / 2, cz], [0, (rnd() - 0.5) * 0.25, 0]));
        parts.push(part(Box(w + 0.1, 0.45, 2.7), SNOW, [cx, h + 0.1, cz], [0, 0, 0]));
        extraCol.push({ x: cx, z: cz, r: 1.5 });
      }
      for (const sx of [-1, 1]) rock(x + sx * 4.3, z - 1.2, 1.0 + rnd() * 0.4);
      // 滝つぼ
      const pool = new THREE.Mesh(new THREE.CircleGeometry(FALLS_R + 0.4, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7fd0e0, emissive: 0x1a4a55 }));
      pool.position.set(x, 0.05, z); scene.add(pool);
      // 落ちる湯（崖の前に、すこし透ける帯）と流れる白いすじ
      const fallMat = new THREE.MeshLambertMaterial({ color: 0xbfeaf5, emissive: 0x3a8a9a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 7), fallMat);
      sheet.position.set(x, 3.5, z - 2.95); scene.add(sheet);
      const streakMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false });
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.3), streakMat);
        m.userData = { fall: true, x: x + (i - 3.5) * 0.3, z: z - 2.9, ph: rnd() };
        scene.add(m); steam.push(m);
      }
      const sm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
      for (let i = 0; i < 7; i++) {
        const m = new THREE.Mesh(Ico(0.35 + rnd() * 0.3), sm.clone());
        m.userData = { x: x + (rnd() - 0.5) * 3, z: z - 2.2 + rnd() * 1.5, ph: rnd() * 4 };
        scene.add(m); steam.push(m);
      }
    }
    // 大狼の巣: 岩に囲まれたくぼ地と骨
    {
      const { x, z } = AREAS.den;
      for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU * 0.78 + 1.6; rock(x + Math.cos(a) * 11, z + Math.sin(a) * 11, 1.4 + rnd() * 1.2); }
      for (let i = 0; i < 10; i++) {
        const a = rnd() * TAU, r = 1 + rnd() * 6;
        parts.push(part(Cyl(0.07, 0.07, 0.8, 5), 0xf1ead8, [x + Math.cos(a) * r, 0.06, z + Math.sin(a) * r], [Math.PI / 2, rnd() * 3, 0]));
      }
      parts.push(part(Ico(0.4), 0xf1ead8, [x + 2, 0.2, z - 1], [0, 0, 0], [1.2, 0.8, 1]));
    }
    // 遭難キャラバン: 壊れたそりと荷箱、消えたたき火
    {
      const { x, z } = CARAVAN;
      parts.push(
        part(Box(1.4, 0.5, 2.6), 0x8a5d3b, [x - 4, 0.45, z - 2], [0.1, 0.4, 0.25]), part(Box(0.12, 0.12, 3.0), 0x3a2a1e, [x - 4.5, 0.12, z - 2], [0, 0.4, 0]),
        part(Box(1.2, 0.5, 2.4), 0x7a5536, [x + 4, 0.3, z + 1], [0, -0.6, -0.4]),
        part(Box(0.7, 0.6, 0.7), 0xa07a4a, [x + 1.5, 0.3, z - 3.5], [0, 0.3, 0]), part(Box(0.6, 0.5, 0.6), 0xa07a4a, [x - 1.5, 0.25, z + 3.8], [0, 0.8, 0]),
        part(Cyl(0.6, 0.7, 0.15, 8), 0x2a2522, [x, 0.07, z]),
      );
      extraCol.push({ x: x - 4, z: z - 2, r: 1.2 }, { x: x + 4, z: z + 1, r: 1.2 });
    }
    // 凍った湖の氷
    {
      const ice = new THREE.Mesh(new THREE.CircleGeometry(LAKE_R, 40).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xcdeaf6, shininess: 90, specular: 0xffffff, transparent: true, opacity: 0.75 }));
      ice.position.set(AREAS.lake.x, 0.012, AREAS.lake.z); ice.receiveShadow = true; scene.add(ice);
      for (let i = 0; i < 12; i++) {
        const a = rnd() * TAU, r = rnd() * (LAKE_R - 3), x = AREAS.lake.x + Math.cos(a) * r, z = AREAS.lake.z + Math.sin(a) * r;
        parts.push(part(Box(2 + rnd() * 3, 0.01, 0.05), 0xffffff, [x, 0.02, z], [0, rnd() * 3, 0]));
      }
    }
    // ---- 第3章 ----
    const ice = (x, z, r, c = 0xbfe3f2, sy = 1.4) => parts.push(part(Ico(r), c, [x, r * 0.45 * sy, z], [rnd(), rnd() * 3, 0], [1, sy, 1]));
    // 氷河の洞窟: 青い氷の崖にあいた暗い穴
    {
      const { x, z } = AREAS.cave;
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.55 + i * 0.13), r = 7 + rnd() * 1.5, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        ice(px, pz, 2.2 + rnd() * 1.4, i % 2 ? 0xa9d8ec : 0xc6e8f5, 1.6); extraCol.push({ x: px, z: pz, r: 2.2 });
      }
      parts.push(part(Ico(3.2), 0x9fd0e6, [x - 5, 1.6, z - 1], [0, 0.4, 0], [1, 1.3, 1.2]), part(Box(2.2, 2.4, 0.6), 0x0f2433, [x - 2.6, 1.2, z - 0.6], [0, 1.2, 0]));
      extraCol.push({ x: x - 5, z: z - 1, r: 3.2 });
      for (let i = 0; i < 6; i++) parts.push(part(Cone(0.25, 1.2, 5), 0xe6f7fd, [x - 4 + rnd() * 3, 2.6 + rnd(), z - 2 + rnd() * 2.5], [Math.PI, 0, 0]));
    }
    // 氷に閉ざされた難破船
    {
      const { x, z } = AREAS.wreck, rot = 0.5;
      const P2 = (dx, dz) => [x + Math.cos(rot) * dx + Math.sin(rot) * dz, z - Math.sin(rot) * dx + Math.cos(rot) * dz];
      const P3 = (dx, y, dz) => { const [a, b] = P2(dx, dz); return [a, y, b]; };
      const [hx, hz] = P2(0, 0);
      parts.push(
        part(Box(3.2, 1.8, 9), 0x5e3c24, [hx, 0.6, hz], [0.05, rot, 0.18]),
        part(Box(2.8, 0.2, 8.4), 0x8a5d3b, [hx, 1.55, hz], [0.05, rot, 0.18]),
        part(Cone(1.6, 2.4, 4), 0x5e3c24, P3(0, 0.6, 5.4), [Math.PI / 2, rot, Math.PI / 4]),
        part(Cyl(0.18, 0.22, 7, 7), 0x4a3524, P3(0, 4.6, -0.6), [0, 0, 0.32]),
        part(Box(2.6, 0.12, 0.12), 0x4a3524, P3(-0.6, 6, -0.6), [0, rot, 0.32]),
        part(Box(1.6, 1.8, 0.04), 0xd8cfb8, P3(-0.5, 5.2, -0.4), [0, rot, 0.5]),
      );
      for (const [dx, dz] of [[0, -3], [0, 2]]) { const [cx, cz] = P2(dx, dz); extraCol.push({ x: cx, z: cz, r: 2.3 }); }
      for (let i = 0; i < 8; i++) { const [ix, iz] = P2((rnd() - 0.5) * 6, (rnd() - 0.5) * 10); ice(ix, iz, 0.8 + rnd() * 0.6, 0xdff2fa, 0.7); }
    }
    // 灯台の岬の岩
    {
      const { x, z } = AREAS.cape;
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.3; if (Math.sin(a) < -0.3 && Math.abs(Math.cos(a)) < 0.6) continue; rock(x + Math.cos(a) * 5.2, z + Math.sin(a) * 5.2, 0.9 + rnd() * 0.6, false); }
    }
    const m = meshOf(merged(parts)); m.castShadow = true; scene.add(m);
  }
  // 地方への道をふさぐ壁（ひらくまで）
  const walls = Object.fromEntries(REGIONS.map((rg) => {
    const ps = [], [c1, c2] = rg.wall;
    for (let i = 0; i < 7; i++) ps.push(part(Ico(2 + (i % 3) * 0.5), i % 2 ? c1 : c2, [-7.5 + i * 2.5, 1.8, (i % 2) * 0.8], [i, i * 0.7, 0], [1, 1.7, 0.9]));
    ps.push(part(Ico(2.4), SNOW, [0, 4.2, 0.3], [0, 0, 0], [3.2, 0.4, 1]));
    const m = meshOf(merged(ps)), p = fromAxis(rg, OUTER_R + 1.5, 0);
    m.position.set(p.x, 0, p.z); m.rotation.y = Math.atan2(rg.ux, rg.uz); m.castShadow = false; scene.add(m);
    return [rg.id, m];
  }));

  // ---- 第4章〜第10章の地方の景色と仕掛け ----
  const lavaPools = [], vents = [], ribbons = [], cityHouses = [];
  const avalanche = { list: [], t: 4 };
  const ballGeo = Ico(1), ballMat = lam(0xf3f7fd);
  {
    const parts = [];
    const rock = (x, z, r, col = true, c = STONE) => { parts.push(part(Ico(r), c, [x, r * 0.3, z], [0, rnd() * 3, 0], [1, 0.7, 1]), part(Ico(r * 0.62), SNOW, [x, r * 0.78, z], [0, 0, 0], [1, 0.35, 1])); if (col) extraCol.push({ x, z, r: r * 0.9 }); };
    const at = (rg, f, s2) => W(rg, f, s2);
    // 火の谷: 溶岩の池・湯気の噴き出し口・黒い岩
    {
      const rg = REG.volcano;
      const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a1a }), lavaMat2 = new THREE.MeshBasicMaterial({ color: 0xffc04a });
      for (const [f, s2, r] of [[6, -8, 4.5], [14, 6, 3.5], [-2, -18, 3]]) {
        const { x, z } = at(rg, f, s2);
        const d1 = new THREE.Mesh(new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2), lavaMat), d2 = new THREE.Mesh(new THREE.CircleGeometry(r * 0.55, 16).rotateX(-Math.PI / 2), lavaMat2);
        d1.position.set(x, 0.05, z); d2.position.set(x + 0.4, 0.07, z - 0.3); scene.add(d1, d2);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; parts.push(part(Ico(0.7 + rnd() * 0.4), 0x2a2522, [x + Math.cos(a) * (r + 0.4), 0.2, z + Math.sin(a) * (r + 0.4)], [rnd(), rnd() * 3, 0], [1, 0.6, 1])); }
        extraCol.push({ x, z, r: r + 0.3 }); lavaPools.push({ x, z, r, m: d2 });
      }
      for (const [f, s2] of [[-14, -2], [-4, 4], [4, 14], [12, -4], [20, -12], [-2, -6]]) {
        const { x, z } = at(rg, f, s2);
        parts.push(part(Cyl(0.9, 1.2, 0.35, 8), 0x3a3330, [x, 0.17, z]), part(Cyl(0.5, 0.5, 0.37, 8), 0x15161a, [x, 0.18, z]));
        const col = new THREE.Mesh(Cyl(0.6, 1.1, 1, 8).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
        col.position.set(x, 0.2, z); col.visible = false; scene.add(col);
        vents.push({ x, z, ph: rnd() * 9, col, hit: false });
      }
      for (let i = 0; i < 14; i++) {
        const a = rnd() * TAU, r = 10 + rnd() * 17, { x, z } = at(rg, Math.cos(a) * r, Math.sin(a) * r);
        if (extraCol.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + 3) && WPADS.every((q) => Math.hypot(q.x - x, q.z - z) > 5)) rock(x, z, 1 + rnd() * 0.8, true, 0x3a3330);
      }
    }
    // 樹氷の森: 千年樹と、ふちの白い木
    {
      const rg = REG.forest, { x, z } = AREAS.bigtree;
      const big = TREE.clone(); big.scale(4.2, 4.6, 4.2); big.translate(x, -0.6, z); parts.push(big);
      parts.push(part(Ico(2), SNOW, [x + 1.5, 0.2, z + 1], [0, 0, 0], [1.6, 0.4, 1.3]));
      extraCol.push({ x, z, r: 2.6 });
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * TAU + rnd() * 0.1, r = 25 + rnd() * 4, q = at(rg, Math.cos(a) * r, Math.sin(a) * r);
        if (Math.abs(perpOf(rg, q.x, q.z)) < GAP_W + 2 && alongOf(rg, q.x, q.z) < rg.D) continue;
        const t = TREE.clone(), sc = 1.1 + rnd() * 0.7; t.scale(sc, sc * 1.2, sc); t.translate(q.x, -0.2, q.z); parts.push(t);
        extraCol.push({ x: q.x, z: q.z, r: 0.6 });
      }
    }
    // 北の古い砦: くずれた石の壁と見張り塔の跡
    {
      const rg = REG.ruins, c0 = at(rg, 0, 0);
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU, la = Math.atan2(Math.sin(a), Math.cos(a));
        if (Math.abs(la - Math.PI) < 0.4 || Math.abs(la) < 0.25 || Math.abs(Math.abs(la) - Math.PI / 2) < 0.2) continue; // 門と抜け道
        const q = at(rg, Math.cos(a) * 19, Math.sin(a) * 19), h = 1.2 + rnd() * 2.2;
        parts.push(part(Box(4.4, h, 1.2), 0x8a8478, [q.x, h / 2, q.z], [0, -Math.atan2(q.z - c0.z, q.x - c0.x) + Math.PI / 2, 0]), part(Box(4.5, 0.3, 1.3), SNOW, [q.x, h + 0.1, q.z], [0, -Math.atan2(q.z - c0.z, q.x - c0.x) + Math.PI / 2, 0]));
        extraCol.push({ x: q.x, z: q.z, r: 1.6 });
      }
      for (const [f, s2] of [[13, 13], [13, -13], [-13, 13], [-13, -13]]) {
        const q = at(rg, f * 1.05, s2 * 1.05);
        parts.push(part(Cyl(2, 2.3, 4 + rnd() * 2, 8), 0x7d776c, [q.x, 2.4, q.z]), part(Cyl(2.1, 2.1, 0.3, 8), SNOW, [q.x, 5.2, q.z]));
        extraCol.push({ x: q.x, z: q.z, r: 2.4 });
      }
    }
    // オーロラの高原: 立ち石の輪と、夜空のオーロラ
    {
      const rg = REG.aurora;
      for (let i = 0; i < 9; i++) { const q = at(rg, 6 + Math.cos((i / 9) * TAU) * 9, 8 + Math.sin((i / 9) * TAU) * 9); parts.push(part(Box(0.9, 2.6 + rnd(), 0.6), 0x7d8794, [q.x, 1.3, q.z], [0, rnd() * 3, 0.1])); extraCol.push({ x: q.x, z: q.z, r: 0.7 }); }
      const cols = [[0x4affb0, 0x2a7aff], [0x9a6aff, 0x4affd0], [0x4ad8ff, 0xc06aff]];
      cols.forEach(([c1, c2], k) => {
        const g = new THREE.PlaneGeometry(90, 26, 30, 1), cc = new Float32Array(g.attributes.position.count * 3), A = new THREE.Color(c1), B = new THREE.Color(c2);
        for (let i = 0; i < g.attributes.position.count; i++) { const y = g.attributes.position.getY(i), x = g.attributes.position.getX(i); const t = new THREE.Color().copy(A).lerp(B, (x / 90 + 0.5)).multiplyScalar(y > 0 ? 0.15 : 1); cc.set([t.r, t.g, t.b], i * 3); }
        g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        const q = at(rg, -10 + k * 14, -12 + k * 10);
        m.position.set(q.x, 42 + k * 6, q.z); m.rotation.set(-0.5, k * 0.9 + 0.3, 0);
        m.userData.base = g.attributes.position.array.slice(); m.frustumCulled = false;
        scene.add(m); ribbons.push(m);
      });
    }
    // 雪男の山: 大岩とほら穴
    {
      const rg = REG.yeti, cv = AREAS.cavern;
      parts.push(part(Ico(4.5), 0x6d7584, [cv.x - rg.ux * 3, 1.5, cv.z - rg.uz * 3], [0, 0.5, 0], [1.3, 1.1, 1.3]), part(Ico(3), SNOW, [cv.x - rg.ux * 3, 4.6, cv.z - rg.uz * 3], [0, 0, 0], [1.4, 0.4, 1.3]));
      const mouth = W(rg, 20, 0);
      parts.push(part(Box(3, 2.6, 0.5), 0x101418, [mouth.x, 1.3, mouth.z], [0, Math.atan2(rg.ux, rg.uz), 0]));
      extraCol.push({ x: cv.x - rg.ux * 3, z: cv.z - rg.uz * 3, r: 4.8 });
      for (let i = 0; i < 12; i++) {
        const a = rnd() * TAU, r = 8 + rnd() * 18, { x, z } = at(rg, Math.cos(a) * r, Math.sin(a) * r);
        if (extraCol.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + 3) && WPADS.every((q) => Math.hypot(q.x - x, q.z - z) > 5) && Math.abs(perpOf(rg, x, z)) > 4) rock(x, z, 1.2 + rnd() * 1.3);
      }
    }
    // 凍った都: 家並みと凍った噴水
    {
      const rg = REG.city, pl = AREAS.plaza;
      const ice = new THREE.Mesh(new THREE.CircleGeometry(7.5, 28).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xcdeaf6, shininess: 90, specular: 0xffffff, transparent: true, opacity: 0.8 }));
      ice.position.set(pl.x, 0.015, pl.z); ice.receiveShadow = true; scene.add(ice);
      parts.push(part(Cyl(1.8, 2, 0.6, 12), 0x8a8478, [pl.x, 0.3, pl.z]), part(Cyl(0.3, 0.4, 1.6, 8), 0x8a8478, [pl.x, 1.1, pl.z]), part(Cone(0.9, 1.4, 8), 0xdff2fa, [pl.x, 2.3, pl.z], [Math.PI, 0, 0]));
      extraCol.push({ x: pl.x, z: pl.z, r: 2 });
      const houses = [[-6, -20], [3, -21], [-16, -14], [20, 4], [16, 18], [4, 22], [-16, 4], [-22, -6], [24, -8], [-4, 20], [10, -24]];
      for (const [f, s2] of houses) {
        const q = at(rg, f, s2); if (WPADS.some((p2) => Math.hypot(p2.x - q.x, p2.z - q.z) < 5.5) || Math.abs(perpOf(rg, q.x, q.z)) < GAP_W + 1 && f < 0) continue;
        const h = 2.4 + rnd() * 1.6, ry = rnd() * 0.4 - 0.2 + Math.atan2(rg.ux, rg.uz);
        parts.push(part(Box(4, h, 3.4), rnd() < 0.5 ? 0x8a7a6a : 0x7a6a5a, [q.x, h / 2, q.z], [0, ry, 0]), part(Cone(2.9, 1.4, 4), SNOW, [q.x, h + 0.7, q.z], [0, ry + Math.PI / 4, 0], [1, 1, 0.85]),
          part(Box(0.4, 0.4, 3.5), 0xffd27a, [q.x, h * 0.6, q.z], [0, ry, 0], [1, 1, 1.01]));
        extraCol.push({ x: q.x, z: q.z, r: 2.4 });
        cityHouses.push({ x: q.x, z: q.z, ry, f, s: s2 });
      }
    }
    // 氷の塔: 空へのびる氷の塔と、まわりの氷柱
    {
      const rg = REG.tower, c0 = at(rg, 6, 0);
      for (let i = 0; i < 7; i++) parts.push(part(Cyl(5 - i * 0.65, 5.4 - i * 0.65, 7, 6), i % 2 ? 0xbfe3f2 : 0xa9d4e8, [c0.x, 3.5 + i * 7, c0.z], [0, i * 0.4, 0]));
      parts.push(part(Cone(1.2, 8, 6), 0xdff2fa, [c0.x, 53, c0.z]));
      extraCol.push({ x: c0.x, z: c0.z, r: 5.6 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + 0.2, r = 12 + rnd() * 12, { x, z } = at(rg, 6 + Math.cos(a) * r, Math.sin(a) * r), h = 3 + rnd() * 5;
        if (WPADS.some((p2) => Math.hypot(p2.x - x, p2.z - z) < 5) || Math.abs(perpOf(rg, x, z)) < GAP_W && alongOf(rg, x, z) < rg.D) continue;
        parts.push(part(Cone(0.9, h, 5), 0xcfeaf6, [x, h / 2, z], [0.1, rnd() * 3, 0.08])); extraCol.push({ x, z, r: 0.9 });
      }
    }
    const m = meshOf(merged(parts)); scene.add(m);
  }
  {
    // ---- 第3章: 氷河の洞窟の氷晶と、凍った海の釣り穴 ----
    let tries = 0;
    const ok = (x, z, gap) => nodes.every((n) => Math.hypot(n.x - x, n.z - z) > gap) && WPADS.every((p) => p.id === 'kennel' || p.id === 'up_armor' || (p.kind === 'deco' ? Math.hypot(p.x - x, p.z - z) > p.slot.clear + 1.5 : Math.hypot(p.x - x, p.z - z) > 3.4 && Math.hypot(p.x - x, p.z + 2.4 - z) > 3));
    const C = AREAS.cave, clear = (x, z, g) => extraCol.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + g);
    while (nodes.filter((n) => n.type === 'crystal').length < 12 && tries++ < 3000) {
      const a = rnd() * TAU, r = 2 + rnd() * 9, x = C.x + 4 + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
      if (inSouthArea(x, z, 3) && z < SEA_Z - 2 && clear(x, z, 1.5) && ok(x, z, 2.6)) addNode('crystal', x, z);
    }
    tries = 0;
    while (nodes.filter((n) => n.type === 'fish').length < 18 && tries++ < 2000) {
      const x = (rnd() - 0.5) * 50, z = SEA_Z + 3 + rnd() * 22;
      if (inSouthArea(x, z, 3) && clear(x, z, 2) && Math.hypot(x - AREAS.cape.x, z - AREAS.cape.z) > 8 && ok(x, z, 4)) addNode('fish', x, z);
    }
    // ---- 第4章〜: 地方ごとの資源 ----
    const scatter = (rg, type, n, f0, s0, r0, r1, gap) => {
      const want = nodes.filter((q) => q.type === type).length + n;
      for (let k = 0; k < 3000 && nodes.filter((q) => q.type === type).length < want; k++) {
        const a = rnd() * TAU, r = r0 + rnd() * (r1 - r0), { x, z } = W(rg, f0 + Math.cos(a) * r, s0 + Math.sin(a) * r);
        if (inReg(rg, x, z, 3) && Math.abs(perpOf(rg, x, z)) > 3 && clear(x, z, 1.5) && ok(x, z, gap)) addNode(type, x, z);
      }
    };
    scatter(REG.volcano, 'obsidian', 7, 6, -8, 6, 11, 2.6);
    scatter(REG.volcano, 'obsidian', 6, 10, 8, 4, 12, 2.6);
    scatter(REG.forest, 'wood', 50, 0, 0, 5, 24, 2.4);
    scatter(REG.ruins, 'scrap', 12, 0, 0, 4, 16, 2.8);
    scatter(REG.aurora, 'star', 12, 0, 0, 4, 25, 3);
    scatter(REG.city, 'scrap', 10, 0, 0, 9, 24, 2.8);
    scatter(REG.tower, 'crystal', 7, 0, 0, 12, 26, 3);
    scatter(REG.yeti, 'coal', 6, 0, 0, 6, 24, 4);
  }
  function rebuildColliders() {
    colliders = [{ x: 0, z: 0, r: 2.1 }];
    for (const n of nodes) if (NODE[n.type].col) colliders.push({ x: n.x, z: n.z, r: n.amt > 0 ? NODE[n.type].col * n.s : 0.25 });
    for (const c of extraCol) colliders.push(c);
    for (const p of pads) if (S.built[p.id] && KIND[p.kind].r) colliders.push({ x: p.x, z: p.z, r: p.kind === 'deco' ? decoOf(p).col : KIND[p.kind].r });
  }
  function pushOut(o, rad) {
    for (const c of colliders) {
      const dx = o.x - c.x, dz = o.z - c.z, rr = c.r + rad;
      if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      const d = Math.hypot(dx, dz);
      if (d < rr && d > 1e-4) { o.x = c.x + (dx / d) * rr; o.z = c.z + (dz / d) * rr; }
    }
    clampWorld(o, rad);
  }
  // 歩ける範囲: 村の盆地 + ひらいた峠の道 + 尾根の外の雪原
  function clampWorld(o, rad = 0.35) {
    let r = Math.hypot(o.x, o.z);
    if (r > OUTER_R) {
      // 外側の地方（ひらいた道と盆地）: 一番近い歩ける場所へ
      const cl = (v, a, b) => Math.max(a, Math.min(b, v));
      const cands = [{ x: o.x * OUTER_R / r, z: o.z * OUTER_R / r }];
      for (const rg of REGIONS) {
        if (!regOpen(rg) || alongOf(rg, o.x, o.z) < 100) continue;
        if (inReg(rg, o.x, o.z, rad)) return;
        cands.push(fromAxis(rg, cl(alongOf(rg, o.x, o.z), 125, rg.D), cl(perpOf(rg, o.x, o.z), -(GAP_W - rad), GAP_W - rad)));
        const dc = Math.hypot(o.x - rg.cx, o.z - rg.cz) || 1, kc = (rg.R - rad) / dc;
        cands.push({ x: rg.cx + (o.x - rg.cx) * kc, z: rg.cz + (o.z - rg.cz) * kc });
      }
      let best = cands[0], bd = 1e9;
      for (const c of cands) { const d = Math.hypot(c.x - o.x, c.z - o.z); if (d < bd) { bd = d; best = c; } }
      o.x = best.x; o.z = best.z; return;
    }
    if (r <= WORLD_R || r >= RIDGE_OUT) return;
    // 尾根の帯の中: 一番近い「出口」へ押し出す（峠の壁 / 盆地側 / 雪原側）
    const toIn = r - WORLD_R, toOut = RIDGE_OUT - r;
    let best = Math.min(toIn, toOut), fix = null;
    for (let i = 0; i < PASSES.length; i++) {
      if (!passOpen(i)) continue;
      const p = PASSES[i], along = o.x * p.dx + o.z * p.dz;
      if (along < 30) continue;
      const perp = o.z * p.dx - o.x * p.dz, w = PASS_W - rad, out = Math.abs(perp) - w;
      if (out <= 0) return; // 道の上
      if (out < best) { best = out; fix = { p, along, perp: Math.sign(perp) * w }; }
    }
    if (fix) { o.x = fix.p.dx * fix.along - fix.p.dz * fix.perp; o.z = fix.p.dz * fix.along + fix.p.dx * fix.perp; return; }
    const k = (toIn < toOut ? WORLD_R : RIDGE_OUT) / r;
    o.x *= k; o.z *= k;
  }
  // 0=村の盆地, 1=峠の道, 2=雪原
  const zoneOf = (x, z) => { const r = Math.hypot(x, z); return r <= WORLD_R + 0.5 ? 0 : r >= RIDGE_OUT - 0.5 ? 2 : 1; };
  // 尾根をまたぐ移動は峠を経由する（次に向かう地点を返す）
  function waypoint(o, tx, tz) {
    const a = zoneOf(o.x, o.z), b = zoneOf(tx, tz);
    if (a === 2 && b === 2) {
      // 雪原どうし: まっすぐ行くと尾根をかすめる（尾根のふちで押し戻されて進めない）なら、尾根の外側をまわる
      const ro = Math.hypot(o.x, o.z), dx = tx - o.x, dz = tz - o.z, L2 = dx * dx + dz * dz || 1;
      const k = Math.max(0, Math.min(1, -(o.x * dx + o.z * dz) / L2));
      if (Math.hypot(o.x + dx * k, o.z + dz * k) >= Math.min(RIDGE_OUT + 0.5, Math.hypot(tx, tz) - 0.2)) return null;
      if (ro < RIDGE_OUT + 0.5) return { x: o.x / ro * (RIDGE_OUT + 3), z: o.z / ro * (RIDGE_OUT + 3) }; // 尾根のふち: まず雪原側へ出る
      const ao = Math.atan2(o.z, o.x), df = ((Math.atan2(tz, tx) - ao + Math.PI) % TAU + TAU) % TAU - Math.PI;
      const a2 = ao + Math.sign(df) * Math.min(Math.abs(df), 0.3), r2 = Math.max(RIDGE_OUT + 4, Math.min(ro, Math.hypot(tx, tz)));
      return { x: Math.cos(a2) * r2, z: Math.sin(a2) * r2 };
    }
    if (a === b && a !== 1) return null;
    const open = PASSES.filter((_, i) => passOpen(i));
    if (!open.length) return null;
    const mouth = (p, side) => { const r = side ? RIDGE_OUT + 3 : WORLD_R - 3; return { x: p.dx * r, z: p.dz * r }; };
    if (a === 1) {
      // 峠の道の中: 目的地の側の出口へ
      let p = open[0], bd = 1e9;
      for (const q of open) { const d = Math.abs(o.z * q.dx - o.x * q.dz) + (o.x * q.dx + o.z * q.dz < 30 ? 1e6 : 0); if (d < bd) { bd = d; p = q; } }
      if (b === 1) return null;
      const m = mouth(p, b === 2);
      return Math.hypot(m.x - o.x, m.z - o.z) < 1.2 ? null : m;
    }
    // 峠の道の延長線上（入口の手前）にいれば、そのまま反対側の出口へ
    for (const q of open) {
      const along = o.x * q.dx + o.z * q.dz, perp = Math.abs(o.z * q.dx - o.x * q.dz);
      if (perp < PASS_W - 0.3 && (a === 0 ? along >= WORLD_R - 4 : along > 30 && along <= RIDGE_OUT + 4)) return mouth(q, a !== 2);
    }
    let p = open[0], bd = 1e9;
    for (const q of open) {
      const m1 = mouth(q, a === 2), m2 = mouth(q, a !== 2);
      const d = Math.hypot(m1.x - o.x, m1.z - o.z) + Math.hypot(m2.x - tx, m2.z - tz);
      if (d < bd) { bd = d; p = q; }
    }
    return mouth(p, a === 2);
  }
  // 裂け目の南と北をまたぐ移動は、裂け目の道（x=0）を通る
  // 地方の中と外をまたぐ移動は、裂け目の道（地方の軸の上）を通る
  function southWay(o, tx, tz) {
    const ra = regAt(o.x, o.z), rb = regAt(tx, tz);
    if (ra === rb) return null;
    if (ra) {
      if (!regOpen(ra)) return null;
      const out = rOut(ra);
      return alongOf(ra, o.x, o.z) > alongOf(ra, out.x, out.z) + 1 && Math.abs(perpOf(ra, o.x, o.z)) > GAP_W - 1.5 ? out : rIn(ra);
    }
    if (!regOpen(rb)) return null;
    // すでに裂け目の道に入っていれば奥へ（入口へ戻ろうとして入口で行ったり来たりしないように）
    if (alongOf(rb, o.x, o.z) > OUTER_R - 13 && Math.abs(perpOf(rb, o.x, o.z)) < GAP_W) return rOut(rb);
    const i = rIn(rb);
    return Math.hypot(o.x - i.x, o.z - i.z) > 1.5 ? i : rOut(rb);
  }
  // 峠・裂け目を経由して歩く。着いたら true
  //  働き手には見張りがつく: 目的地へ近づかないまま STUCK_WALK m 歩くか STUCK_T 秒たったら（道の判定の不具合で行ったり来たり・
  //  壁に引っかかる等）、目的地まで「近道」して着いたことにする。経路探索に何か不具合があっても、仕事（資材運び）は止まらない
  const WATCH_SCARE = [0, 45, 75, 120]; // 見張り小屋 Lv ごとの、ボスが働き場に近づかない秒数
  const STUCK_T = 25, STUCK_WALK = 90, stuckLog = [], delivered = {}; // delivered: 働き場ごとに運んだ数（確認用）
  function go(o, tx, tz, speed, dt, stop = 0.15) {
    if (o.job && JOB_RES[o.job.kind]) speed *= (1 + 0.1 * vtLv('shoes')) * (wishOn('work') ? 1.3 : 1); // かんじき・豊作の願い
    const s = southWay(o, tx, tz);
    const w = waypoint(o, s ? s.x : tx, s ? s.z : tz) || s;
    const ox = o.x, oz = o.z;
    const arrived = w ? (moveTo(o, w.x, w.z, speed, dt, 0.3), false) : moveTo(o, tx, tz, speed, dt, stop);
    if (!o.job || arrived) { o.stuck = null; return arrived; }
    const d = Math.hypot(tx - o.x, tz - o.z);
    // 別の目的地になった・しばらく歩いていなかった（掘っていた等）なら、見張りをやり直す
    const now = S.day * DAY_LEN + S.time;
    let k = o.stuck;
    if (!k || Math.hypot(k.tx - tx, k.tz - tz) > 2 || now - k.at > 0.5) k = o.stuck = { tx, tz, best: d, t: 0, walk: 0 };
    k.at = now;
    if (d < k.best - 0.5) { k.best = d; k.t = 0; k.walk = 0; } else { k.t += dt; k.walk += Math.hypot(o.x - ox, o.z - oz); }
    if (k.t < STUCK_T && k.walk < STUCK_WALK) return false;
    // 近道: 目的地へ移す
    o.stuck = null;
    stuckLog.push({ kind: o.job.kind, pad: o.job.pad.id, task: o.task, from: [Math.round(o.x), Math.round(o.z)], to: [Math.round(tx), Math.round(tz)], day: S.day, time: Math.round(S.time) });
    if (stuckLog.length > 50) stuckLog.shift();
    if (o.g.visible) burst(o.x, o.z, 0xffffff, 8, 0.5);
    o.x = tx; o.z = tz; o.moving = false;
    pushOut(o, 0.35);
    return true;
  }
  const angLerp = (a, b, k) => { let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * k; };
  // 目的地へ歩く。着いたら true
  function moveTo(o, tx, tz, speed, dt, stop = 0.15) {
    const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
    if (d <= stop) { o.moving = false; return true; }
    const st = Math.min(d, speed * dt);
    o.x += (dx / d) * st; o.z += (dz / d) * st;
    o.face = angLerp(o.face, Math.atan2(dx, dz), Math.min(1, dt * 12));
    o.moving = true;
    pushOut(o, 0.35);
    // 働き手: 建物や岩に正面からぶつかって進めないときは、横へよけて回り込む
    if (o.job && st > 1e-3 && d - Math.hypot(tx - o.x, tz - o.z) < st * 0.25) {
      const sd = o.side || (o.side = R() < 0.5 ? 1 : -1);
      o.x += (-dz / d) * st * sd; o.z += (dx / d) * st * sd;
      pushOut(o, 0.35);
    }
    return false;
  }
  const faceTo = (o, x, z, dt) => { o.face = angLerp(o.face, Math.atan2(x - o.x, z - o.z), Math.min(1, dt * 12)); };

  // =====================================================================
  // 建設マス
  // =====================================================================
  const padTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const x = cv.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,0.28)'; x.beginPath(); x.roundRect(8, 8, 112, 112, 18); x.fill();
    x.strokeStyle = '#ffffff'; x.lineWidth = 7; x.setLineDash([16, 10]); x.beginPath(); x.roundRect(8, 8, 112, 112, 18); x.stroke();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const padGeo = new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2);
  const fillGeo = new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2).translate(0, 0, -1.15);
  // クリア後に好きな場所へ置ける飾り（選ばなかった物）のマス。場所は S.decoFree に入るまで決まらない
  const FREE_DECOS = DECO_SLOTS.flatMap((d) => d.opts.map((id) => P('free_' + id, 'deco', 0, 0, [FREE_COST[d.id]], (s) => !!(s.ended && s.decoFree?.[id]), { deco: id, slot: d })));
  const pads = [...PADS, ...FREE_DECOS].map((d) => {
    const p = { ...d, pend: Object.fromEntries(TYPES.map((t) => [t, 0])), bld: null, inner: Math.hypot(d.x, d.z) < WORLD_R };
    p.grp = new THREE.Group();
    p.plate = new THREE.Mesh(padGeo, new THREE.MeshBasicMaterial({ map: padTex, transparent: true, depthWrite: false }));
    p.fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0x7cf0a0, transparent: true, opacity: 0.45, depthWrite: false }));
    p.fill.position.set(0, 0.01, 1.15);
    p.grp.add(p.plate, p.fill);
    p.grp.position.y = 0.03; p.grp.renderOrder = 2;
    scene.add(p.grp);
    p.label = mkLabel('pad');
    return p;
  });
  const padById = Object.fromEntries(pads.map((p) => [p.id, p]));
  const warmPads = pads.filter((p) => p.kind === 'outpost' || p.kind === 'beacon' || p.kind === 'lighthouse' || p.kind === 'landmark');
  const padLevel = (p) => S.built[p.id] || 0;
  const decoId = (p) => p.deco || S.decoPick[p.id]; // 飾りのマスに置く物（まだ選んでいなければ undefined）
  const decoOf = (p) => DECO[decoId(p)] || null;
  const freeDecos = pads.filter((p) => p.deco);
  for (const p of freeDecos) { const at = S.decoFree[p.deco]; if (at) [p.x, p.z] = at; }
  // かまどから見た方角（8方位。北 = -z、東 = +x）。ちょうど境目（飾りの場所は 22.5° ずれ）はななめの方角にする
  const dirName = (x, z) => {
    const k = Math.atan2(-z, x) / (Math.PI / 4), f = Math.floor(k);
    const i = Math.abs(k - f - 0.5) < 0.05 ? (f % 2 ? f : f + 1) : Math.round(k);
    return ['東', '北東', '北', '北西', '西', '南西', '南', '南東'][((i % 8) + 8) % 8];
  };
  // 飾りのマスで置く物を選ぶ（選びなおすと別の物に変わる。何も選ばなければ前のまま）。建ったあとは変えられない。材料はどれも同じなので払った分はそのまま
  function pickDeco(padId, id) {
    const p = padById[padId];
    if (!p || p.kind !== 'deco' || p.deco || padLevel(p) || !p.slot.opts.includes(id)) return;
    S.decoPick[p.id] = id;
    const D = DECO[id]; say(`${D.icon} ${D.name}は村の${dirName(p.x, p.z)}に！`, 3); snd.play('put');
    save();
  }
  // ---- クリア後: 選ばなかった飾りを好きな場所に置く ----
  // 🎀 から飾りを選んでいる間だけ、置けるマスを地面に出す。マスをタップするとそこが建設マスになり、資材を運ぶと建つ。建ったあとは資材なしで動かせる
  let placing = null; // { p, cells: [{ x, z }], mesh }
  let placeK = 0; // 置く場所を選んでいる間はカメラを引く
  const freeList = () => (S.ended ? DECO_SLOTS.filter((d) => S.built[d.id]).flatMap((d) => d.opts.filter((id) => id !== S.decoPick[d.id])) : []);
  function decoCells(self) {
    const F = DECO[self.deco].rad, G = DECO_GAP, out = [];
    const segD = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, k = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * k - x, az + dz * k - z); };
    const nearLine = (L, x, z, d) => L.some((q, i) => i && segD(x, z, L[i - 1], q) < d);
    const ok = (x, z) => {
      const r = Math.hypot(x, z);
      if (r < F + 3 + G || r > WORLD_R - F || (x === self.x && z === self.z && S.decoFree[self.deco])) return false;
      // 峠の道: 村のはずれだけあける（まん中のほうは広場なので置ける）
      if (r > 30 && PASSES.some((q) => x * q.dx + z * q.dz > 0 && Math.abs(x * q.dz - z * q.dx) < PASS_W + F - 1)) return false;
      if (nearLine(RAIL, x, z, F + 2.5) || nearLine(SHOP_PATH, x, z, F + 1.5) || Math.hypot(SHOP.x - x, SHOP.z - z) < F + 2 + G) return false;
      if (TYPES.some((t) => Math.hypot(PILE[t].x - x, PILE[t].z - z) < F + 1 + G)) return false;
      if (nodes.some((n) => n.inner && n.type !== 'wood' && Math.hypot(n.x - x, n.z - z) < F + NODE[n.type].col * n.s + G)) return false;
      if (extraCol.some((c) => Math.hypot(c.x - x, c.z - z) < F + c.r + G)) return false;
      return pads.every((q) => {
        if (q === self || !q.inner || (q.deco && !S.decoFree[q.deco])) return true;
        const d = Math.hypot(q.x - x, q.z - z);
        if (q.kind === 'deco') return d > F + DECO[decoId(q) || 'slide'].rad + G; // まだ選んでいない場所は一番大きい物に合わせる
        return d > F + (KIND[q.kind].r ? KIND[q.kind].r + 0.8 : 1.3) + G && Math.hypot(q.x - x, q.z + 2.5 - z) > F + 2.3; // 建物と、その手前の強化マス
      });
    };
    for (let x = -48; x <= 48; x += DECO_STEP) for (let z = -48; z <= 48; z += DECO_STEP) if (ok(x, z)) out.push({ x, z });
    // マス同士も、となり合うマスの両方に置いても DECO_GAP あくだけ離す（かまどに近い所から順に残す）
    const cells = [];
    for (const c of out.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) if (cells.every((q) => Math.hypot(q.x - c.x, q.z - c.z) >= F * 2 + G)) cells.push(c);
    return cells;
  }
  // 置いた飾りのまわりの村の木を片づける（飾りをどけたら切り株からまた生える）
  const hidTrees = [];
  function syncDecoTrees() {
    const hit = (n) => freeDecos.some((p) => S.decoFree[p.deco] && Math.hypot(p.x - n.x, p.z - n.z) < DECO[p.deco].rad + 1.25 * n.s + DECO_TREE_GAP);
    for (let i = hidTrees.length - 1; i >= 0; i--) if (!hit(hidTrees[i])) { const n = hidTrees.splice(i, 1)[0]; n.stub.visible = true; n.regen = 1; nodes.push(n); }
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (n.type !== 'wood' || !n.inner || !hit(n)) continue;
      nodes.splice(i, 1); hidTrees.push(n);
      n.amt = 0; n.full.visible = n.stub.visible = false; // 切っている途中の人は、残りがないので別の木へ行く
    }
    rebuildColliders();
  }
  function placeDeco(id) {
    endPlaceDeco();
    if (!freeList().includes(id) || play || zoneOf(player.x, player.z) !== 0) return;
    const p = padById['free_' + id], cells = decoCells(p);
    const mesh = new THREE.InstancedMesh(padGeo, new THREE.MeshBasicMaterial({ map: padTex, color: 0xff4f93, transparent: true, depthWrite: false }), Math.max(1, cells.length));
    const m = new THREE.Matrix4();
    cells.forEach((c, i) => mesh.setMatrixAt(i, m.makeTranslation(c.x, 0.04, c.z)));
    mesh.count = cells.length; mesh.frustumCulled = false; mesh.renderOrder = 2;
    scene.add(mesh);
    placing = { p, cells, mesh };
    ui.place = { id, icon: DECO[id].icon, name: DECO[id].name, wip: !!S.decoFree[id] && !padLevel(p) };
    snd.play('put');
  }
  function endPlaceDeco() {
    if (!placing) return;
    scene.remove(placing.mesh); placing.mesh.material.dispose(); placing.mesh.dispose(); // 形と模様は建設マスと共用なので捨てない
    placing = null; ui.place = null;
  }
  function placeDecoAt(c) {
    const { p } = placing, D = DECO[p.deco];
    endPlaceDeco();
    S.decoFree[p.deco] = [c.x, c.z]; p.x = c.x; p.z = c.z;
    say(`${D.icon} ${D.name}は村の${dirName(p.x, p.z)}に！`, 3); snd.play('put');
    if (p.bld) { p.bld.position.set(p.x, 0, p.z); popIn(p.bld); burst(p.x, p.z, 0xffffff, 12); }
    syncDecoTrees(); pushOut(player, 0.35);
    save();
  }
  // 建つ前なら置くのをやめられる（運んだ資材は資材置き場に戻す。飛んでいる途中の分は payPad で戻す）
  function removeDeco() {
    const p = placing?.p;
    if (!p || padLevel(p)) return;
    endPlaceDeco();
    const paid = paidOf(p);
    for (const t of TYPES) if (paid[t]) S.stock[t] += paid[t];
    delete S.paid[p.id]; delete S.decoFree[p.deco];
    syncDecoTrees();
    snd.play('drop'); save();
  }
  // ---- クリア後: 建物と飾りを全部、最大まで作ると「その後の物語」が見られる ----
  // 数えるのは建物と飾りだけ（装備と働き手の道具、集め物や王の火でできる暖房機関・永遠の灯は入れない）。最初に選んだ飾りの free_ のマスは出てこないので数えない
  const goalPads = () => pads.filter((p) => p.kind !== 'up' && p.kind !== 'vtool' && !LM_BY_ITEMS.includes(p.lm) && !(p.deco && S.decoPick[p.slot.id] === p.deco));
  const goalLeft = () => goalPads().filter((p) => padCost(p));
  // いま目指すマス: 最後に立った作りかけのマス（資材を取りに戻っても矢印が変わらない）、なければ一番近いマス
  function goalTarget() {
    const left = goalLeft().filter((p) => padActive(p));
    const last = left.find((p) => p.id === S.memo?.[0]?.[0]);
    if (last) return padPos(last);
    if (left.length) return nearestOf(left.map(padPos));
    return goalLeft().length && zoneOf(player.x, player.z) !== 0 ? { x: 0, z: 0 } : null; // 残りは 🎀 から置く飾りだけ → 村へ
  }
  const goalQuest = {
    get t() { return goalLeft().some((p) => !p.deco || S.decoFree[p.deco]) ? '建物と飾りを ぜんぶ完成させよう' : '🎀 から 残りの飾りを置こう'; },
    prog: () => { const all = goalPads(); return [all.filter((p) => !padCost(p)).length, all.length]; },
    target: goalTarget,
  };
  const curQuest = () => QUESTS[S.q] || (S.ended && !S.epi ? goalQuest : undefined);
  let epiT = 2.5; // 最後のマスができてから、物語が始まるまでの間
  function updEpilogue(dt) {
    if (!S.ended || S.epi || cine || kc || enter || fairy || play || placing || player.down || ui.scene || ui.credits || ui.summaryOpen || goalLeft().length) return;
    chSafe = Math.max(chSafe, 1);
    if (epiT === 2.5) { snd.play('chapter'); for (let i = 0; i < 6; i++) wait(i * 0.35, () => { const a = R() * TAU; firework(player.x + Math.cos(a) * 6, player.z + Math.sin(a) * 6 - 3, FW_COL[i % FW_COL.length]); }); }
    epiT -= dt;
    if (epiT <= 0) playScene(EPI[0]);
  }
  function closeScene() {
    const i = EPI.indexOf(ui.scene?.n);
    if (i >= 0 && i < EPI.length - 1) { playScene(EPI[i + 1]); return; }
    ui.scene = null;
    if (i >= 0 && !S.epi) { S.epi = 1; save(); chSafe = Math.max(chSafe, 1.2); say('🔥 塔に 新しい灯守りが やってきた！', 4); }
  }
  const vtLv = (k) => S.built['vt_' + k] || 0;
  function padCost(p) {
    const lv = padLevel(p);
    if (p.kind === 'up') return lv >= upMax(p.up) ? null : UPS[p.up].cost(lv + 1);
    if (p.kind === 'vtool') return VTOOLS[p.vt].cost[lv] || null;
    return p.levels[lv] || null;
  }
  function padActive(p, anyShop = false) {
    if (!p.gate(S)) return false;
    if (p.kind === 'vtool' && !anyShop && shop.st !== 'here') return false; // 道具屋がいないときは買えない
    const c = padCost(p);
    // まだ解放されていない資源が要る段階は出さない（例: 第3章でかまど Lv13 の黒曜石）
    return !!c && !(c.flv && flv() < c.flv) && !TYPES.some((t) => c[t] && chOf(S.q) < UNLOCK[t]);
  }
  function padPos(p) {
    // 建った後の強化マスは建物の手前
    if (padLevel(p) > 0 && p.kind !== 'up' && p.kind !== 'vtool' && p.kind !== 'furnace' && p.kind !== 'cart') return { x: p.x, z: p.z + 2.5 };
    return { x: p.x, z: p.z };
  }
  // 見張り台は、かまどの暖かい範囲の円周ギリギリに立つ（オオカミは暖かい範囲に入れないので、内側に建てても矢が届かない）。
  // かまどが大きくなるたびに外へ移る。最初の方角から、木・岩・ほかの建物・峠の道を避けて近い方角を探す
  const towerPads = pads.filter((p) => p.kind === 'tower');
  for (const p of towerPads) p.a0 = Math.atan2(p.z, p.x);
  function towerSpotOk(p, x, z) {
    for (const q of PASSES) if (x * q.dx + z * q.dz > 0 && Math.abs(x * q.dz - z * q.dx) < PASS_W + 2) return false;
    for (const n of nodes) if (n.inner && Math.hypot(n.x - x, n.z - z) < Math.max(1.4, NODE[n.type].col * n.s) + 1.6) return false;
    for (const c of extraCol) if (Math.hypot(c.x - x, c.z - z) < c.r + 1.6) return false;
    if (Math.hypot(SHOP.x - x, SHOP.z - z) < 5) return false; // 道具屋の屋台
    for (const q of pads) {
      if (q === p || !q.inner || q.deco || (q.kind === 'tower' && towerPads.indexOf(q) > towerPads.indexOf(p))) continue;
      if (q.kind === 'deco') { if (Math.hypot(q.x - x, q.z - z) < q.slot.clear + 3) return false; continue; }
      if (Math.hypot(q.x - x, q.z - z) < Math.max(3.6, (KIND[q.kind]?.r || 1) + 2.4) || Math.hypot(q.x - x, q.z + 2.5 - z) < 2.4) return false;
    }
    return true;
  }
  function placeTowers(anim) {
    const R = Math.min(heatR() - 1.3, WORLD_R - 3);
    for (const p of towerPads) {
      let spot = null;
      for (let dr = 0; dr <= 3 && !spot; dr += 1.5) {
        for (let k = 0; k <= 30 && !spot; k++) {
          const a = p.a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3 * DEG, r = R - dr;
          if (towerSpotOk(p, Math.cos(a) * r, Math.sin(a) * r)) spot = { x: Math.cos(a) * r, z: Math.sin(a) * r };
        }
      }
      spot ||= { x: Math.cos(p.a0) * R, z: Math.sin(p.a0) * R };
      if (Math.hypot(spot.x - p.x, spot.z - p.z) < 0.01) continue;
      p.x = spot.x; p.z = spot.z;
      if (p.bld) {
        p.bld.position.set(p.x, 0, p.z);
        if (anim) { popIn(p.bld); burst(p.x, p.z, 0xffffff, 12); }
      }
    }
  }
  const paidOf = (p) => (S.paid[p.id] ||= {});
  // 飾りのマスは、置く物を選ぶまで材料を受け取らない
  const need = (p, t) => { const c = padCost(p); return c && !(p.kind === 'deco' && !decoId(p)) ? (c[t] || 0) - (paidOf(p)[t] || 0) - p.pend[t] : 0; };
  function padProgress(p) {
    const c = padCost(p); if (!c) return 1;
    let tot = 0, got = 0;
    for (const t of TYPES) if (c[t]) { tot += c[t]; got += Math.min(c[t], paidOf(p)[t] || 0); }
    return tot ? got / tot : 1;
  }
  function placeBuilding(p, anim) {
    if (p.bld) return;
    let o;
    if (p.kind === 'pass') { openPass(p, anim); return; }
    if (p.kind === 'gap') { openGap(REG[p.rg || 'coast'], anim); return; }
    if (p.kind === 'cart') { p.bld = buildCart(anim); return; }
    if (p.kind === 'heater' || p.kind === 'outpost') o = makeHeater(p.kind === 'outpost');
    else if (p.kind === 'beacon') o = makeBeacon();
    else if (p.kind === 'lighthouse') { o = makeLighthouse(); o.userData.set(padLevel(p)); }
    else if (p.kind === 'landmark') { o = makeLandmark(p.lm); o.userData.set(padLevel(p)); }
    else if (p.kind === 'deco') { const id = decoId(p); o = makeDeco(id); o.rotation.y = DECO_ROT[id] || 0; } // カメラはいつも南（+z）から見下ろすので、正面（モデルの +z）を南へ向ける
    else if (BLD[p.kind]) o = meshOf(BLD[p.kind]());
    else return;
    o.position.set(p.x, 0, p.z);
    scene.add(o);
    p.bld = o;
    if (p.kind === 'heater' || p.kind === 'outpost' || p.kind === 'beacon' || p.kind === 'lighthouse' || p.kind === 'landmark') p.heat = mkHeat(0.025);
    if (p.kind === 'pile') buildPileItems();
    if (anim) popIn(o);
  }
  // 峠の雪だまり（ひらくまで道をふさぐ）
  const drifts = PASSES.map((q) => {
    const m = meshOf(DRIFT);
    m.position.set(q.dx * 56, 0, q.dz * 56);
    m.rotation.y = Math.atan2(-q.dx, -q.dz);
    m.castShadow = false;
    scene.add(m);
    return m;
  });
  function openPass(p, anim) {
    const m = drifts[p.pass];
    if (!m.visible) return;
    if (!anim) { m.visible = false; return; }
    const q = PASSES[p.pass];
    for (let i = 0; i < 4; i++) burst(q.dx * (52 + i * 2.5), q.dz * (52 + i * 2.5), 0xffffff, 14, 1.2);
    snd.play('gust');
    tween(1.2, (k) => { m.scale.set(1 - k * 0.6, Math.max(0.01, 1 - k), 1 - k * 0.6); }, () => { m.visible = false; });
  }
  function openGap(rg, anim) {
    const m = walls[rg.id];
    if (!m.visible) return;
    if (!anim) { m.visible = false; return; }
    for (let i = 0; i < 5; i++) { const q = fromAxis(rg, OUTER_R + 1.5, -6 + i * 3); burst(q.x, q.z, rg.wall[1], 14, 1.5); }
    snd.play('gust');
    tween(1.2, (k) => { m.scale.set(1 - k * 0.5, Math.max(0.01, 1 - k), 1); }, () => { m.visible = false; });
  }
  // 暖かい範囲（いつも燃えている火）: 前哨キャンプ・のろし台・灯台
  const warmR = (p) => {
    const lv = S.built[p.id] || 0;
    if (!lv) return 0;
    return p.kind === 'outpost' ? OUTPOST_R : p.kind === 'beacon' ? 4.5 : p.kind === 'lighthouse' && lv >= 3 ? 9 : p.kind === 'landmark' && lv >= 2 ? LANDMARKS[p.lm].warm : 0;
  };
  function padTitle(p) {
    const lv = padLevel(p);
    if (p.kind === 'gap') return REG[p.rg || 'coast'].gapTitle;
    // マスの表示名はどれも「名前」か「名前 Lv（いまのレベル）」だけ（「〜をおく」「〜強化」「→次のLv」などは付けない）
    // まだ建てていない建物は名前だけ、装備・道具は Lv0 から。何段階かある名所・灯台も同じ
    const lvT = (n) => (n > 0 ? ` Lv${n}` : '');
    if (p.kind === 'landmark') return LANDMARKS[p.lm].name + lvT(lv);
    if (p.kind === 'deco') { const D = decoOf(p); return D ? `${D.icon} ${D.name}` : '🎀 飾り'; }
    // 灯台は段階の名前（Lv1 = 土台だけ、Lv2 = 塔まで）。「灯台 Lv1」だと建ち終わったように見えるため
    if (p.kind === 'lighthouse') return '🏮 ' + (['灯台', '灯台の土台', '灯台の塔'][lv] || '灯台');
    if (p.title) return `${KIND[p.kind].icon} ${p.title}${p.kind === 'watch' ? lvT(lv) : ''}`;
    if (p.kind === 'up') return `${UPS[p.up].icon} ${UPS[p.up].name} Lv${lv}`;
    if (p.kind === 'vtool') return `${VTOOLS[p.vt].icon} ${VTOOLS[p.vt].name} Lv${lv}`;
    if (p.kind === 'kennel') return '🛷 犬ぞり' + lvT(lv);
    if (p.kind === 'furnace') return `🔥 かまど Lv${flv()}`;
    if (p.kind === 'pass') return `🏔️ ${PASSES[p.pass].name}`;
    return `${KIND[p.kind].icon} ${KIND[p.kind].name}${lvT(lv)}`;
  }
  function padHtml(p) {
    const c = padCost(p), paid = paidOf(p);
    const rows = TYPES.filter((t) => c[t]).map((t) => {
      const left = Math.max(0, c[t] - (paid[t] || 0));
      return `<span class="${left === 0 ? 'ok' : ''}">${ICON[t]}${left === 0 ? '✓' : left}</span>`;
    }).join('');
    return `<b>${padTitle(p)}</b><div class="cost">${rows}</div>`;
  }
  // 残り資材メモ: マスに立つと、そのマスの残りの資材を自動でメモする（最大 MEMO_N 件、古いものから上書き）
  // 建ち終わった（Lv が変わった）マスのメモは消える。数は払った分だけ減っていく
  const MEMO_N = 3;
  const padLeft = (p) => {
    const c = padCost(p);
    if (!c || (p.kind === 'deco' && !decoId(p))) return [];
    const paid = paidOf(p);
    return TYPES.filter((t) => c[t] > (paid[t] || 0)).map((t) => [t, c[t] - (paid[t] || 0)]);
  };
  let memoKey = '';
  function syncMemo(onPad) {
    if (!Array.isArray(S.memo)) S.memo = [];
    S.memo = S.memo.filter(([id, lv]) => padById[id] && padLevel(padById[id]) === lv && padLeft(padById[id]).length);
    if (onPad && padLeft(onPad).length && S.memo[0]?.[0] !== onPad.id) {
      S.memo = [[onPad.id, padLevel(onPad)], ...S.memo.filter(([id]) => id !== onPad.id)].slice(0, MEMO_N);
    }
    const list = S.memo.map(([id]) => {
      const p = padById[id], tt = padTitle(p), sp = tt.indexOf(' ');
      return { id, icon: sp > 0 ? tt.slice(0, sp) : '', name: sp > 0 ? tt.slice(sp + 1) : tt, left: Object.fromEntries(padLeft(p)) };
    });
    const key = JSON.stringify(list);
    if (key !== memoKey) { memoKey = key; ui.memo = list; }
  }
  function completePad(p) {
    const lv = padLevel(p) + 1;
    S.built[p.id] = lv;
    delete S.paid[p.id];
    const pp = { x: p.x, z: p.z };
    if (p.kind === 'furnace') {
      say(`🔥 かまどが Lv${flv()} に！暖かい範囲が広がった`); snd.play('level');
      tween(0.55, (k) => setFurnScale(Math.max(0.01, backOut(k))));
      S.fuel = Math.min(maxFuel(), S.fuel + 40);
      burst(0, 0, 0xffb060, 24, 2);
    } else if (p.kind === 'vtool') {
      const T = VTOOLS[p.vt];
      say(`${T.icon} ${T.name} Lv${lv}！${T.eff}が ${T.at(lv)} になった${lv >= T.cost.length ? '（最大）' : ''}`, 3.5); snd.play('level');
      burst(p.x, p.z, 0xffe27a, 16);
    } else if (p.kind === 'up') {
      const top = lv >= upMax(p.up);
      if (p.up === 'armor') player.hp = Math.min(hpMax(), player.hp + 1);
      say(top && p.up === 'boots' ? '🥾 スノーブーツが最大 Lv10 に！この先は犬ぞりで速くなろう（第3章〜）'
        : top && p.up === 'coat' ? '🧥 毛皮のコートが最大 Lv10 に！次は工房の🛡️鉄のよろいでハートを増やそう'
        : p.up === 'armor' ? `🛡️ 鉄のよろいが Lv${lv} に！ハートが ${hpMax()} 個になった${top ? '（最大）' : ''}`
        : `${UPS[p.up].icon} ${UPS[p.up].name} が Lv${lv} になった！`, 3.5); snd.play('level');
      burst(p.x, p.z, 0xffe27a, 16);
    } else {
      if (lv === 1) placeBuilding(p, true);
      else { p.bld.userData.set?.(lv); popIn(p.bld); }
      const msg = {
        tent: '⛺ テント完成！寝床が増えた', pile: '📦 資材置き場ができた！仲間の集めた資材がここに貯まる',
        lumber: '🪓 木こり小屋！仲間が木を切ってくれる', mine: '⛏️ 炭鉱！仲間が石炭を掘ってくれる',
        heater: '🔥 ストーブ設置！周りが暖かい', stoker: '🛢️ 火夫小屋！かまどへの燃料補給を任せられる',
        hunter: '🏹 狩猟小屋！仲間が肉を獲ってくる', tower: '🗼 見張り台！オオカミを矢で追い払う', workshop: '🔨 工房！装備を強化できる',
        lodge: bedsOf(p) ? `🏠 長屋完成！寝床が${BEDS.lodge}つ増えた` : `🏠 ${p.title}が建った！`, outpost: '🔥 前哨キャンプ！村の火が消えてもここは暖かい',
        ironmine: '⚒️ 採鉄所！仲間が鉄を掘って村まで運ぶ', pass: `🏔️ ${PASSES[p.pass]?.name}がひらけた！`,
        gap: REG[p.rg || 'coast'].gapMsg, beacon: '🔥 のろし台に火が灯った！そばは暖かい',
        quarry: '💎 氷晶採掘場！仲間が氷晶を掘って村まで運ぶ', lighthouse: '🏮 灯台の土台ができた！',
        manor: `🏛️ 大きな館が建った！寝床が${BEDS.manor}増えた。住人が増えるたびに村から贈り物が届くよ`, obsmine: '⚫ 黒曜石の採掘場！仲間が黒曜石を村まで運ぶ',
        gearworks: '⚙️ 歯車工房！仲間ががらくたから歯車を集めて運ぶ', starhut: '🌟 星見小屋！夜になると仲間が星のかけらを拾ってくる',
        landmark: p.lm && LANDMARKS[p.lm].msgs[0], deco: decoOf(p)?.msg,
      }[p.kind];
      const lhMsg = ['', '', '🏮 灯台の塔が建った！あとは火をともすだけ', '🏮 灯台に火がともった！光が凍てつく海を照らす'];
      if (p.kind === 'landmark' && lv > 1) { say(LANDMARKS[p.lm].msgs[1], 4); snd.play('level'); }
      else if (p.kind === 'cart') { say(['', '🛤️ トロッコが直った！採鉄所の鉄を線路で村まで運ぶ', '🛤️ トロッコ Lv2！たくさん積めて速くなった。積み場で荷を降ろせる', '🛤️ トロッコ Lv3！もっと速く、採鉄所の働き手が1人増えた'][lv], 4); if (lv > 1) snd.play('level'); }
      else if (p.kind === 'watch') { say(`🛡️ ${p.title}${lv > 1 ? ` Lv${lv}` : ''}！護衛の仲間${lv}人が、働き場に近づくボスを追い払う（${WATCH_SCARE[lv]}秒）`, 4); if (lv > 1) snd.play('level'); }
      else if (p.kind === 'kennel') say(lv > 1 ? `🛷 犬ぞり Lv${lv}！犬を${lv}匹までつなげる` : dogCount() ? '🛷 犬ぞりができた！村の外では犬が引いてくれる。肉を背中に積んでおこう' : '🛷 犬ぞりができた！各地の迷い犬を探して連れ帰ろう', 4);
      else if (p.kind === 'outpost' && p.title) say(`🔥 ${p.title}！ここで暖まれる。倒れてもここで目覚める`);
      else say(p.kind === 'lighthouse' ? lhMsg[lv] || msg : lv > 1 ? `${KIND[p.kind].icon} ${KIND[p.kind].name} Lv${lv}！働き手が増えた` : msg);
      burst(pp.x, pp.z, 0xffffff, 18);
      snd.play('build');
    }
    if (p.kind === 'furnace') placeTowers(true);
    rebuildColliders();
    save();
  }
  function payPad(p, carrier) {
    const it = carrier.take((t) => need(p, t) > 0);
    if (!it) return false;
    p.pend[it.type]++;
    if (IN_KEY[it.type]) S[IN_KEY[it.type]]++;
    const pp = padPos(p);
    sAt('put', pp.x, pp.z);
    fly(it.mesh, it.wp, new V3(pp.x, 0.3, pp.z), 0.28, () => {
      scene.remove(it.mesh);
      p.pend[it.type]--;
      if (p.deco && !S.decoFree[p.deco]) { S.stock[it.type]++; return; } // 届く前に置くのをやめた
      const paid = paidOf(p);
      paid[it.type] = (paid[it.type] || 0) + 1;
      dbgAdd('spend', p.id, it.type);
      const c = padCost(p);
      if (c && TYPES.every((t) => (paid[t] || 0) >= (c[t] || 0))) completePad(p);
    });
    return true;
  }
  const padAt = (x, z) => {
    for (const p of pads) {
      if (!padActive(p)) continue;
      const pp = padPos(p);
      if (Math.abs(x - pp.x) < 1.3 && Math.abs(z - pp.z) < 1.3) return p;
    }
    return null;
  };

  // 資材置き場の山
  const pileItems = Object.fromEntries(TYPES.map((t) => [t, []]));
  const pileLabels = {}, pileBoards = {};
  const BOARD_COL = { iron: 0x7d7680, crystal: 0x8fb8d0, obsidian: 0x3a3346, gear: 0x8a7a5a, star: 0xd8c87a };
  // その資源の板を出すか（章で解放済み、またはすでに置いてある）
  const pileOpen = (t) => S.stock[t] > 0 || chOf(S.q) >= UNLOCK[t];
  function buildPileItems() {
    for (const t of TYPES) {
      if (BOARD_COL[t]) {
        const b = meshOf(part(Box(1.35, 0.14, 1.9), BOARD_COL[t], [PILE[t].x, 0.07, PILE[t].z]));
        b.visible = pileOpen(t); scene.add(b); pileBoards[t] = b;
      }
      for (let i = 0; i < 24; i++) {
        const m = makeItem(t), c = i % 2, r = Math.floor(i / 2) % 3, l = Math.floor(i / 6);
        m.position.set(PILE[t].x + (c - 0.5) * 0.6, 0.25 + l * 0.24, PILE[t].z + (r - 1) * 0.55);
        if (t === 'wood') m.rotation.y = Math.PI / 2;
        m.visible = false; scene.add(m); pileItems[t].push(m);
      }
      pileLabels[t] = mkLabel('pile');
      pileLabels[t].pos.set(PILE[t].x, 1.9, PILE[t].z);
    }
  }
  const pileTop = (t) => new V3(PILE[t].x, 0.4 + Math.min(4, Math.ceil(S.stock[t] / 6)) * 0.24, PILE[t].z);
  function toPile(it) {
    sAt('put', PILE[it.type].x, PILE[it.type].z, 0.6);
    fly(it.mesh, it.wp, pileTop(it.type), 0.3, () => { scene.remove(it.mesh); S.stock[it.type]++; if (IN_KEY[it.type]) S[IN_KEY[it.type]]++; });
  }
  function takeFromPile(t, carrier) {
    if (S.stock[t] <= 0 || carrier.space() <= 0) return false;
    S.stock[t]--;
    carrier.add(t, pileTop(t));
    sAt('pick', PILE[t].x, PILE[t].z, 0.6);
    return true;
  }
  const pileAt = (x, z) => S.built.pile ? TYPES.find((t) => pileOpen(t) && Math.abs(x - PILE[t].x) < 0.75 && Math.abs(z - PILE[t].z) < 1.05) : null;
  // 「降ろす」で置き場に置かれる範囲: 出ている板のどれかから 2.6 以内
  const nearPileArea = (x, z) => S.built.pile && TYPES.some((t) => pileOpen(t)
    && Math.hypot(Math.max(0, Math.abs(x - PILE[t].x) - 0.68), Math.max(0, Math.abs(z - PILE[t].z) - 0.95)) < 2.6);

  // =====================================================================
  // 鉱山トロッコ: 積み場にたまった荷を、線路で村の終点まで運んで資材置き場に入れる
  // =====================================================================
  const cart = { d: CART_DOCK, mode: 'dock', t: 0, g: null, ore: null, label: null };
  const dropStack = [];
  const cartLv = () => S.built.cart || 0;
  const sumOf = (o) => { let n = 0; for (const t in o) n += o[t] || 0; return n; };
  // 走っている途中でセーブされた荷は、積み場に戻しておく（読み込み時はトロッコが積み場にいる）
  for (const t in S.cartRide) S.cartWait[t] = (S.cartWait[t] || 0) + S.cartRide[t];
  S.cartRide = {};
  // Lv2 からはプレイヤーも積み場で荷を降ろせる
  const nearCart = (x, z) => cartLv() >= 2 && Math.hypot(x - CART_DROP.x, z - CART_DROP.z) < 2.4;
  function buildCart(anim) {
    if (wreckM) wreckM.visible = false;
    // 線路（枕木とレール）、積み場の台、終点の車止め
    const parts = [];
    let d = 0.4;
    while (d < RAIL_LEN) { const r = railAt(d); parts.push(part(Box(1.4, 0.06, 0.18), 0x4a3524, [r.x, 0.03, r.z], [0, r.a, 0])); d += 0.9; }
    RAIL_SEG.forEach((len, i) => {
      const [ax, az] = RAIL[i], [bx, bz] = RAIL[i + 1], a = Math.atan2(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2;
      for (const o of [-0.5, 0.5]) parts.push(part(Box(0.08, 0.08, len + 0.1), 0x555a62, [mx + Math.cos(a) * o, 0.09, mz - Math.sin(a) * o], [0, a, 0]));
    });
    parts.push(part(Box(1.5, 0.16, 1.5), 0x6a4a30, [CART_DROP.x, 0.08, CART_DROP.z]));
    const [ex, ez] = RAIL[RAIL.length - 1];
    parts.push(part(Box(1.6, 0.5, 0.3), 0x7a5536, [ex, 0.25, ez + 0.6]), part(Box(0.2, 0.7, 0.2), 0x4a3524, [ex - 0.7, 0.35, ez + 0.75]), part(Box(0.2, 0.7, 0.2), 0x4a3524, [ex + 0.7, 0.35, ez + 0.75]));
    const rails = meshOf(merged(parts)); rails.castShadow = false; scene.add(rails);
    // トロッコ本体
    const g = new THREE.Group();
    g.add(meshOf(merged([
      part(Box(1.0, 0.55, 1.4), 0x6a4a3a, [0, 0.55, 0]),
      part(Box(1.06, 0.1, 1.46), 0x3a3d45, [0, 0.8, 0]), part(Box(1.06, 0.1, 1.46), 0x3a3d45, [0, 0.35, 0]),
      ...[[-0.5, -0.45], [0.5, -0.45], [-0.5, 0.45], [0.5, 0.45]].map(([x, z]) => part(Cyl(0.2, 0.2, 0.1, 10), 0x2a2b30, [x, 0.2, z], [0, 0, Math.PI / 2])),
    ])));
    cart.ore = meshOf(merged([part(Ico(0.36), 0x6a6470, [-0.15, 0.85, -0.25], [0, 0, 0], [1.2, 0.6, 1]), part(Ico(0.32), 0x6a6470, [0.18, 0.85, 0.25], [0, 0, 0], [1.1, 0.6, 1]), part(Ico(0.12), 0xc0602a, [0.05, 1.02, 0])]));
    cart.ore.visible = false; g.add(cart.ore);
    scene.add(g);
    cart.g = g;
    cart.label = mkLabel('pile');
    // 積み場の台の上の荷（トロッコが出ているあいだは、ここに貯めておく）
    for (let i = 0; i < 27; i++) {
      const m = makeItem('iron'), c = i % 3, r = Math.floor(i / 3) % 3, l = Math.floor(i / 9);
      m.position.set(CART_DROP.x + (c - 1) * 0.42, 0.3 + l * 0.22, CART_DROP.z + (r - 1) * 0.42);
      m.visible = false; scene.add(m); dropStack.push(m);
    }
    placeCart();
    if (anim) burst(g.position.x, g.position.z, 0xffffff, 18);
    return g;
  }
  // トロッコが積み場にいて、まだ積めるか
  const cartRoom = () => cart.mode === 'dock' && sumOf(S.cartWait) < CART_LV[cartLv()].cap;
  // 台の上に見せる荷: トロッコが積み場にいるときは、積みきれない分だけ
  function showDropStack() {
    let skip = cart.mode === 'dock' ? CART_LV[cartLv()].cap : 0, i = 0;
    for (const t of TYPES) {
      for (let n = S.cartWait[t] || 0; n > 0 && i < dropStack.length; n--) {
        if (skip > 0) { skip--; continue; }
        const m = dropStack[i++];
        if (m.geometry !== ITEM_GEO[t]) m.geometry = ITEM_GEO[t];
        m.visible = true;
      }
    }
    for (; i < dropStack.length; i++) dropStack[i].visible = false;
  }
  const dropTop = () => {
    const n = Math.min(dropStack.length - 1, Math.max(0, sumOf(S.cartWait) - (cart.mode === 'dock' ? CART_LV[cartLv()].cap : 0)));
    return new V3(CART_DROP.x, 0.45 + Math.floor(n / 9) * 0.22, CART_DROP.z);
  };
  function placeCart() {
    const r = railAt(cart.d);
    cart.g.position.set(r.x, 0, r.z); cart.g.rotation.y = r.a;
  }
  // 荷を積み場へ（仲間もプレイヤーも）
  function toCart(it) {
    sAt('put', CART_DROP.x, CART_DROP.z, 0.6);
    // トロッコがいなければ（または満杯なら）、手前の台の上に置いておく
    const r = railAt(CART_DOCK), to = cartRoom() ? new V3(r.x, 0.9, r.z) : dropTop();
    S.cartWait[it.type] = (S.cartWait[it.type] || 0) + 1;
    fly(it.mesh, it.wp, to, 0.3, () => scene.remove(it.mesh));
  }
  function updCart(dt) {
    const lv = cartLv();
    if (!lv || !cart.g) return;
    const L = CART_LV[lv];
    if (cart.mode === 'dock') {
      const w = sumOf(S.cartWait);
      if (w > 0) cart.t += dt;
      if (w >= L.cap || (w > 0 && cart.t >= CART_WAIT)) {
        let k = L.cap;
        for (const t of TYPES) {
          const m = Math.min(k, S.cartWait[t] || 0);
          if (m) { S.cartRide[t] = (S.cartRide[t] || 0) + m; S.cartWait[t] -= m; k -= m; }
        }
        cart.mode = 'go'; cart.t = 0;
        sAt('pick', cart.g.position.x, cart.g.position.z, 0.8);
      }
    } else if (cart.mode === 'go') {
      cart.d += L.v * dt;
      if (cart.d >= RAIL_LEN) {
        cart.d = RAIL_LEN;
        for (const t in S.cartRide) { const m = S.cartRide[t]; S.stock[t] += m; if (IN_KEY[t]) S[IN_KEY[t]] += m; }
        S.cartRide = {};
        cart.mode = 'back';
        sAt('put', cart.g.position.x, cart.g.position.z, 0.8);
      }
    } else {
      cart.d -= L.v * dt;
      if (cart.d <= CART_DOCK) { cart.d = CART_DOCK; cart.mode = 'dock'; cart.t = 0; }
    }
    placeCart();
    const ride = sumOf(S.cartRide), wait = sumOf(S.cartWait);
    cart.ore.visible = ride > 0 || (cart.mode === 'dock' && wait > 0);
    if (cart.mode !== 'dock') cart.g.position.y = Math.abs(Math.sin(cart.d * 3)) * 0.03;
    showDropStack();
    const near = Math.hypot(cart.g.position.x - player.x, cart.g.position.z - player.z) < 20;
    cart.label.show = near;
    if (near) {
      cart.label.pos.set(cart.g.position.x, 2.0, cart.g.position.z);
      cart.label.set(cart.mode === 'dock' ? `🛤️ ${Math.min(wait, L.cap)}/${L.cap}` : (cart.mode === 'go' ? `🛤️ 村へ ${ride}` : '🛤️ もどり中') + (wait ? ` ・台に ${wait}` : ''));
    }
  }

  // かまどへ燃料
  let furnPend = 0, coalPend = 0, stokeBudget = 0;
  function feedFurnace(carrier, isPlayer) {
    // 石炭をくべるクエストの分は、燃料が満タンでも入る（火が十分なときに運んでも進むように）
    const questCoal = (t) => isPlayer && t === 'coal' && S.coalFed + coalPend < COAL_Q;
    const it = carrier.take((t) => FUEL[t] && (questCoal(t) || S.fuel + furnPend + FUEL[t] <= maxFuel() + FUEL[t] * 0.5));
    if (!it) return false;
    const pc = isPlayer && it.type === 'coal' ? 1 : 0;
    coalPend += pc;
    if (!isPlayer) stokeBudget -= FUEL[it.type];
    furnPend += FUEL[it.type];
    fly(it.mesh, it.wp, new V3(0, 2.8, 0), 0.32, () => {
      scene.remove(it.mesh);
      furnPend -= FUEL[it.type];
      const was = lit();
      sAt('feed', 0, 0, isPlayer ? 1 : 0.6);
      S.fuel = Math.min(maxFuel(), S.fuel + FUEL[it.type]);
      dbgAdd('spend', isPlayer ? 'fuel_player' : 'fuel_stoker', it.type);
      coalPend -= pc; S.coalFed += pc;
      if (!was) onLit();
    }, 1.6);
    return true;
  }
  function onLit() {
    snd.play('lit');
    burst(0, 0, 0xffb060, 20, 2.5);
    if (!S.everLit) {
      S.everLit = true;
      say('🔥 火がついた！凍えていた仲間が目を覚ました');
      save();
    } else say('🔥 かまどに再び火が灯った');
  }

  // 地面に落ちたアイテム
  const drops = [];
  // mine=true はプレイヤーが降ろした物: 一度離れるまで拾わない・長く残る
  function dropItem(type, x, z, from, mine = false) {
    const m = makeItem(type);
    const a = R() * TAU, r = mine ? 0.7 + R() * 0.8 : R() * 0.7;
    const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
    fly(m, from || new V3(x, 0.6, z), new V3(tx, 0.18, tz), 0.4, null, 1.2);
    m.rotation.y = R() * TAU;
    drops.push({ type, m, x: tx, z: tz, t: 0, mine, away: !mine });
  }

  // =====================================================================
  // プレイヤー
  // =====================================================================
  const pl = makePerson(0x2f6fd6, 0xc23b3b, true);
  scene.add(pl.g);
  const player = { x: 0, z: 4, face: Math.PI, moving: false, warmth: 100, hp: 5, swingCd: 0, depCd: 0, p: pl, carrier: new Carrier(pl.g, Infinity), hurt: 0 }; // プレイヤーは無制限に背負える
  const hpMax = () => HP_BASE + up('armor');
  player.hp = hpMax();
  // 背負っていた荷はセーブに残し、次に開いたときに背負い直す（古いセーブには carry がない）
  carryNow = () => { const c = {}; for (const it of player.carrier.items) c[it.type] = (c[it.type] || 0) + 1; return c; };
  if (S.carry) for (const t in S.carry) if (TYPES.includes(t)) for (let i = 0; i < Math.min(S.carry[t] | 0, 999); i++) player.carrier.add(t);
  const keys = new Set();
  const joy = { x: 0, z: 0 };

  // =====================================================================
  // 飾りで遊ぶ: 建った飾りのそばでその飾りをタップすると主人公が遊ぶ（すべる・つかる・こぐ…）。
  //   飾りの外をタップ（または移動）でやめる。座標は飾りのモデルの中（拡大前）の値
  // =====================================================================
  const lerp = (a, b, k) => a + (b - a) * k;
  // 折れ線の上を u (0..1) だけ進んだ位置と向き
  const along = (pts, u) => {
    const seg = []; let tot = 0;
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); tot += l; }
    let d = Math.max(0, Math.min(1, u)) * tot, i = 0;
    while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
    const a = pts[i], b = pts[i + 1], k = seg[i] ? d / seg[i] : 0;
    return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), face: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  };
  const pose = (P, o = {}) => {
    P.legL.rotation.x = o.legL ?? 0; P.legR.rotation.x = o.legR ?? 0;
    P.armL.rotation.x = o.armL ?? 0; P.armR.rotation.x = o.armR ?? 0;
    P.armL.rotation.z = o.armZ ? -o.armZ : 0; P.armR.rotation.z = o.armZ || 0;
    P.inner.rotation.x = o.lean || 0; P.inner.position.y = o.bob || 0; P.inner.position.z = 0;
  };
  const walkPose = (P, t, sp = 11) => { const s = Math.sin(t * sp) * 0.7; pose(P, { legL: s, legR: -s, armL: -s * 0.7, armR: s * 0.7, bob: Math.abs(Math.sin(t * sp)) * 0.06 }); };
  const SIT = -1.5; // 足を前に出して座る
  // 連れている仲間もいっしょに遊ぶ。c = { i: 何人目か（0 = 主人公）, n: みんなの人数 }
  const C0 = { i: 0, n: 1 };
  // 順番待ちの列: q = 自分の番まであと何人分か。番が進む少し前に一つ前の場所へ詰める（slot(0) = 自分の番が来たら遊びはじめる場所）
  function queueAt(P, t, q, slot) {
    const s = Math.max(1, Math.ceil(q - 1e-6)), u = Math.min(1, Math.max(0, (s - q - 0.6) / 0.4));
    const a = slot(s), b = slot(s - 1), x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u);
    if (u > 0 && u < 1) walkPose(P, t); else pose(P, { bob: Math.sin(t * 2 + s) * 0.02 });
    return { x, z, y: 0, face: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  }
  // まわりで見ている・待っている人（手をたたく）
  const watchPose = (P, t, ph) => { const k = Math.max(0, Math.sin(t * 7 + ph)); pose(P, { armL: -1.1, armR: -1.1, armZ: -0.35 + k * 0.3, bob: Math.abs(Math.sin(t * 2.2 + ph)) * 0.04 }); };
  const ONSEN_AT = [[0.6, 0.95], [-1.25, -0.35], [1.25, 0.1], [-0.35, -1.2], [-0.05, 1.35]];
  const KAMA_AT = [[-1.05, 2.05], [1.0, 2.2], [-1.95, 1.55], [1.95, 2.45], [-2.6, 0.75]];
  const SWING_AT = [[2.3, 0.9], [-2.3, 0.9], [2.0, 1.9], [-2.0, 1.9]];
  // ブランコの座面（角度 a）に座る。座面は支点（高さ 2.55）から下がって rotation.x = a で回るので、z は -sin(a) の側へ動く。
  // 体も足元を中心に同じ角度で傾くので、腰（足元から 0.46）が座面に乗るように、支点から足元まで 2.26 の所に置く
  const swingSit = (P, x, a, t) => {
    const leg = SIT + Math.cos(t * 1.7) * 0.45; // 前へこぐときに足をのばす
    pose(P, { legL: leg, legR: leg, armL: -2.75, armR: -2.75, lean: a });
    return { x, y: 2.55 - 2.26 * Math.cos(a), z: -2.26 * Math.sin(a), face: 0 };
  };
  // 遊び方: door = やめたときに出る場所、at(t, P, st, g, c) = 遊んでいる t 秒目の位置 [x, y, z]・向き・dy（ワールドでの上下のずれ）。ポーズもここでつける
  const PLAYS = {
    slide: {
      door: [1.7, 2.8],
      at(t, P, st, g, c = C0) {
        // みんなで順番にすべる（階段の下に並んで待つ）。人数が多いほど間をつめる
        const T = 5.6, gp = T / c.n, tau = t - c.i * gp;
        if (tau < 0) return queueAt(P, t, -tau / gp, (j) => (j ? [-0.95, -3.75 - 0.7 * (j - 1)] : [0, -3.6]));
        const k = tau % T;
        if (k < 1.5) { // 雪の階段をのぼる
          const u = k / 1.5, z = lerp(-3.6, -1.3, u), y = Math.min(1.7, Math.max(0, (z + 3.3) / 1.65 * 1.7));
          walkPose(P, t, 9); return { x: 0, y, z, face: 0 };
        }
        if (k < 1.9) { pose(P, { legL: SIT, legR: SIT, armL: -0.4, armR: -0.4 }); return { x: 0, y: 1.7, z: -1.2, dy: -0.5, face: 0 }; }
        if (k < 2.75) { // すべりおりる（だんだん速く、ばんざい）
          const u = Math.pow((k - 1.9) / 0.85, 1.7), z = lerp(-1.2, 2.25, u);
          if (!st.whee) { st.whee = 1; snd.play('pick'); }
          pose(P, { legL: SIT, legR: SIT, armL: -2.8, armR: -2.8, armZ: 0.35, lean: -0.35 });
          return { x: 0, y: Math.max(0, 1.7 * (1 - (z + 1.2) / 3.4)) + 0.1, z, dy: -0.5, face: 0 };
        }
        st.whee = 0;
        if (k < 3.3) { const u = (k - 2.75) / 0.55; pose(P, { legL: SIT, legR: SIT, armL: -1.2, armR: -1.2 }); return { x: 0, y: 0, z: lerp(2.25, 2.9, Math.sin(u * Math.PI / 2)), dy: -0.48, face: 0 }; }
        const a = along([[0, 2.9], [1.5, 2.5], [1.5, -3.3], [0, -3.6]], (k - 3.3) / (T - 3.3));
        walkPose(P, t, 11); return { x: a.x, y: 0, z: a.z, face: a.face };
      },
    },
    onsen: {
      door: [0, 3.0], heal: true,
      at(t, P, st, g, c = C0) {
        // みんなでつかる（湯ぶねのまわりに並ぶ）
        const [x, z] = c.i ? ONSEN_AT[(c.i - 1) % ONSEN_AT.length] : [-0.7, 0.55];
        pose(P, { legL: SIT, legR: SIT, armL: -0.3, armR: -0.3, armZ: 0.5, bob: Math.sin(t * 0.9 + c.i) * 0.03 });
        return { x, y: 0, z, dy: -0.62, face: (c.i ? -x * 0.25 : 0.35) + Math.sin(t * 0.3 + c.i * 1.7) * 0.15 };
      },
    },
    kamakura: {
      door: [0, 2.7],
      at(t, P, st, g, c = C0) {
        if (c.i) { // 仲間はかまくらのまわりに座って、いっしょに手をあたためる
          const [x, z] = KAMA_AT[(c.i - 1) % KAMA_AT.length];
          pose(P, { legL: SIT, legR: SIT, armL: -1.1 + Math.sin(t * 2 + c.i) * 0.08, armR: -1.1 - Math.sin(t * 2 + c.i) * 0.08, lean: Math.sin(t * 0.7 + c.i) * 0.05 });
          return { x, y: 0, z, dy: -0.5, face: Math.atan2(x, 1.2) * 0.5 };
        }
        // 入口にちょこんと座って、ろうそくの明かりで手をあたためる（小さめにして、入口におさまるように）
        pose(P, { legL: SIT, legR: SIT, armL: -1.1 + Math.sin(t * 2) * 0.08, armR: -1.1 - Math.sin(t * 2) * 0.08, lean: Math.sin(t * 0.7) * 0.05 });
        return { x: 0, y: 0.25, z: 1.72, dy: -0.42, face: 0, s: 0.8 };
      },
    },
    swing: {
      door: [-0.75, 1.9],
      at(t, P, st, g, c = C0) {
        if (c.i) { // 仲間は8秒ずつ交代でもう一つの座面に乗る。ほかの人はまわりで手をたたいて見ている
          const m = c.n - 1, TURN = 8, turn = m > 1 ? Math.floor(t / TURN) : 0, tt = t - turn * TURN;
          const slot = (tn) => (((c.i - 1 - tn) % m) + m) % m; // 0 = 乗る番
          const spot = (s) => (s ? SWING_AT[(s - 1) % SWING_AT.length] : [0.75, 0.85]);
          const s = slot(turn), ps = turn ? slot(turn - 1) : s, seat = g.userData.seat1;
          if (tt < 0.9 && ps !== s) { // 交代: 次の場所へ歩く
            const a = spot(ps), b = spot(s), u = tt / 0.9;
            if (s === 0 && seat) seat.rotation.x *= 0.9;
            walkPose(P, t); return { x: lerp(a[0], b[0], u), y: 0, z: lerp(a[1], b[1], u), face: Math.atan2(b[0] - a[0], b[1] - a[1]) };
          }
          if (s) { const [x, z] = spot(s); watchPose(P, t, c.i); return { x, y: 0, z, face: Math.atan2(-x, -z) }; }
          const rt = m > 1 ? tt - 0.9 : t, amp = Math.min(0.6, 0.12 + rt * 0.12), a = Math.sin(rt * 1.7) * amp;
          if (seat) seat.rotation.x = a;
          return swingSit(P, 0.75, a, rt);
        }
        const amp = Math.min(0.75, 0.15 + t * 0.12), a = Math.sin(t * 1.7) * amp;
        if (g.userData.seat0) g.userData.seat0.rotation.x = a;
        return swingSit(P, -0.75, a, t);
      },
      ride: true,
    },
    sauna: {
      door: [-0.45, 0.9],
      at(t, P, st, g, c = C0) {
        // みんなで順番に小屋に入る（戸の前に並ぶ）。外気浴のいすは2つを交互に使う
        const T = 13, gp = T / c.n, tau = t - c.i * gp;
        if (tau < 0) return queueAt(P, t, -tau / gp, (j) => (j ? [-0.85 - 0.75 * j, 0.6] : [-0.45, 0.9]));
        const cyc = Math.floor(tau / T), k = tau - cyc * T, chair = (q) => (c.n > 1 && q % 2 ? 0.0 : -1.1), cx = chair(cyc * c.n + c.i);
        if (k < 0.8) { // いすから小屋の戸へ
          const a = along([[cyc ? chair((cyc - 1) * c.n + c.i) : -0.45, cyc ? 1.4 : 0.9], [-0.45, 0.6], [-0.45, 0.1]], k / 0.8);
          P.g.visible = true; walkPose(P, t); return { x: a.x, y: 0, z: a.z, face: Math.PI };
        }
        if (k < 5) { P.g.visible = false; pose(P); return { x: -0.45, y: 0, z: -0.3, face: Math.PI }; }
        P.g.visible = true;
        if (k < 6.0) { const a = along([[-0.45, 0.1], [0.6, 0.9], [1.35, 2.25]], (k - 5) / 1.0); walkPose(P, t); return { x: a.x, y: 0, z: a.z, face: a.face }; }
        if (k < 8.2) { // 水風呂の樽につかる（ぶるぶる）
          pose(P, { legL: SIT, legR: SIT, armL: -0.4, armR: -0.4, armZ: 0.2, bob: Math.sin(t * 40) * 0.012 });
          return { x: 1.35, y: 0, z: 1.5, dy: -0.95, face: 0.3 };
        }
        if (k < 9.0) { const a = along([[1.35, 2.25], [cx + 0.6, 2.6], [cx, 2.0]], (k - 8.2) / 0.8); walkPose(P, t); return { x: a.x, y: 0, z: a.z, face: a.face }; }
        // 外気浴のいすでととのう
        if (!st.said && !c.i) { st.said = 1; say('🧖 ととのった…', 2.2); }
        pose(P, { legL: SIT + 0.25, legR: SIT + 0.25, armL: -0.3, armR: -0.3, armZ: 0.45, lean: -0.75, bob: Math.sin(t * 0.8) * 0.015 });
        return { x: cx, y: 0.42, z: 1.55, dy: -0.47, face: Math.PI };
      },
    },
    rink: {
      door: [0, 3.0],
      at(t, P, st, g, c = C0) {
        // みんなで輪になってすべる（同じ間をあけて）
        const a = Math.PI / 2 + t * 0.85 - (c.i * TAU) / c.n, rx = 2.85, rz = 1.85;
        const s = Math.sin(t * 3.4 + c.i) * 0.45;
        pose(P, { legL: s, legR: -s, armL: -0.25, armR: -0.25, armZ: 1.15, bob: 0.02 });
        return { x: Math.cos(a) * rx, y: 0.1, z: Math.sin(a) * rz, face: Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz) };
      },
    },
    wish: {
      door: [0, 3.5], wishing: true,
      at(t, P, st, g, c = C0) {
        // 星の泉のほとりに並んで、手を合わせてお祈りする（仲間は主人公の左右に並ぶ）
        const j = c.i ? (c.i % 2 ? -1 : 1) * Math.ceil(c.i / 2) : 0, a = j * 0.42, x = Math.sin(a) * 2.95, z = Math.cos(a) * 2.95;
        const k = Math.min(1, t / 0.6);
        pose(P, { armL: -1.3 * k, armR: -1.3 * k, armZ: -0.5 * k, lean: 0.2 * k, bob: Math.sin(t * 1.2 + c.i) * 0.01 });
        if (!c.i) wishFx(t, st);
        return { x, y: 0, z, face: Math.atan2(-x, -z) };
      },
    },
  };
  const playPads = pads.filter((p) => p.kind === 'deco');
  const playOf = (p) => (p?.wish ? (S.found.starpool && p.bld.children[0].visible ? PLAYS.wish : null) : p && S.built[p.id] && p.bld && PLAYS[decoId(p)] ? PLAYS[decoId(p)] : null);
  const playR = (p) => (decoOf(p)?.col || 3.3) * (p.bld.children[0]?.scale.x || 1); // 飾りの大きさ（当たり判定の半径。リンクは歩ける氷なので氷の広さ）
  const playReach = (p) => playOf(p) && Math.hypot(p.x - player.x, p.z - player.z) < playR(p) + 4.2;
  let play = null; // { p, P: 遊び方, t, enter: { x, z, k, n } }
  const playLbl = new Map();
  const _pv = new V3();
  const playWorld = (p, x, y, z) => { const g = p.bld.children[0]; p.bld.updateMatrixWorld(true); return g.localToWorld(_pv.set(x, y, z)); };
  function startPlay(p) {
    const P = playOf(p);
    if (!P || play) return;
    const g = p.bld.children[0];
    if (P.ride) g.userData.ride = true;
    // 連れている仲間（そばにいて戦っていない人）もいっしょに遊ぶ
    const team = allies().filter((o) => o.state === 'ally' && Math.hypot(o.x - player.x, o.z - player.z) < 30);
    const N = team.length + 1;
    const walkN = (x, z, a) => { const w = playWorld(p, a.x, a.y, a.z); return Math.min(1.1, Math.max(0.25, Math.hypot(w.x - x, w.z - z) / 5)); };
    const st = {}, n = walkN(player.x, player.z, P.at(0, pl, st, g, { i: 0, n: N }));
    const crew = team.map((o, k) => {
      const c = { i: k + 1, n: N }, mst = {};
      o.pl = true; o.moving = false; o.cheer = 0; o.carrier.hidden = true; o.carrier.layout();
      return { o, c, st: mst, from: { x: o.x, z: o.z }, n: walkN(o.x, o.z, P.at(0, o.p, mst, g, c)) };
    });
    if (P.ride && crew.length) g.userData.ride1 = true;
    play = { p, P, t: 0, st, from: { x: player.x, z: player.z }, n, N, crew };
    player.vx = player.vz = 0; player.dump = null;
    player.carrier.hidden = true; player.carrier.layout(); // 遊ぶ間は背中の荷物を見た目だけ降ろす
    snd.play('put');
  }
  function stopPlay() {
    if (!play) return;
    const { p, P } = play, g = p.bld.children[0];
    if (P.ride) { g.userData.ride = false; g.userData.ride1 = false; }
    const crew = play.crew;
    play = null; ui.wishPick = null;
    crew.forEach((m, k) => freeCrew(m, p, P, k));
    player.carrier.hidden = false; player.carrier.layout();
    pose(pl); pl.g.visible = true; pl.g.position.y = 0; pl.g.scale.setScalar(1);
    const d = playWorld(p, P.door[0], 0, P.door[1]);
    player.x = d.x; player.z = d.z; player.vx = player.vz = 0;
    pushOut(player, 0.35);
  }
  // 仲間を遊びから外して、飾りの出口のまわりに戻す（このあとはまたついてくる）
  function freeCrew(m, p, P, k) {
    const o = m.o;
    if (!o.pl) return;
    o.pl = false; o.carrier.hidden = false; o.carrier.layout();
    pose(o.p); o.p.g.visible = true; o.p.g.scale.setScalar(1);
    if (o.state !== 'ally') return; // 倒れた・村へ帰る人はその場から
    const d = playWorld(p, P.door[0], 0, P.door[1]), a = k * 1.3 + 0.6;
    o.x = d.x + Math.cos(a) * (1 + (k % 2) * 0.6); o.z = d.z + Math.sin(a) * (1 + (k % 2) * 0.6);
    pushOut(o, 0.35);
  }
  // 遊んでいる人ひとり分の位置とポーズ（主人公も仲間も同じ時計で動くので、順番がずれない）
  function crewAt(p, P, g, P3, st, c, from, n, tc) {
    const a = P.at(tc, P3, st, g, c), w = playWorld(p, a.x, a.y, a.z);
    if (play.t < n) { // 飾りの遊ぶ位置まで歩いていく
      const k = play.t / n;
      P3.g.visible = true; walkPose(P3, play.t);
      return { x: lerp(from.x, w.x, k), y: 0, z: lerp(from.z, w.z, k), face: Math.atan2(w.x - from.x, w.z - from.z), s: 1 };
    }
    return { x: w.x, y: w.y + (a.dy || 0), z: w.z, face: p.bld.rotation.y + a.face, s: a.s || 1 };
  }
  function updPlay(dt) {
    const { p, P, st } = play, g = p.bld.children[0];
    const tc = Math.max(0, play.t - play.n);
    // 魔物が近づいたら、仲間は遊ぶのをやめて戦いに行く
    const foe = play.crew.length && wolves.some((w) => Math.hypot(w.x - player.x, w.z - player.z) < 14);
    play.crew.forEach((m, k) => {
      const o = m.o;
      if (!o.pl) return;
      if (foe || o.state !== 'ally') { freeCrew(m, p, P, k); return; }
      const r = crewAt(p, P, g, o.p, m.st, m.c, m.from, m.n, tc);
      o.x = r.x; o.z = r.z; o.face = r.face; o.moving = false;
      o.p.g.position.set(r.x, r.y, r.z); o.p.g.rotation.y = r.face; o.p.g.scale.setScalar(r.s);
    });
    let x, y, z, face;
    const a = P.at(tc, pl, st, g, { i: 0, n: play.N }), w = playWorld(p, a.x, a.y, a.z);
    const rot = p.bld.rotation.y;
    if (play.t < play.n) { // 飾りの遊ぶ位置まで歩いていく
      const k = play.t / play.n;
      x = lerp(play.from.x, w.x, k); z = lerp(play.from.z, w.z, k); y = 0;
      face = Math.atan2(w.x - play.from.x, w.z - play.from.z);
      pl.g.visible = true; walkPose(pl, play.t);
    } else { x = w.x; y = w.y + (a.dy || 0); z = w.z; face = rot + a.face; }
    pl.g.scale.setScalar(play.t < play.n ? 1 : a.s || 1);
    play.t += dt;
    player.x = x; player.z = z; player.face = face; player.moving = false;
    pl.g.position.set(x, y, z);
    pl.g.rotation.y = face;
  }
  // 画面のタップ（px、ゲーム画面の左上から）。遊んでいる間は飾りの外でやめる。遊んでいないときは、そばの飾りに当たれば遊ぶ
  const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), _gp = new THREE.Plane(new V3(0, 1, 0), 0), _hit = new V3();
  _ray.layers.enableAll(); // まとめ描き（batcher）に回した元のメッシュはレイヤー1にある
  function decoHit(p, sx, sy) {
    if (!p.bld) return false;
    _ndc.set((sx / root.clientWidth) * 2 - 1, -(sy / root.clientHeight) * 2 + 1);
    _ray.setFromCamera(_ndc, camera);
    if (_ray.intersectObject(p.bld, true).length) return true;
    if (_ray.ray.intersectPlane(_gp, _hit) && Math.hypot(_hit.x - p.x, _hit.z - p.z) < playR(p) + 0.3) return true;
    // 頭の上の「あそぶ」の札
    const L = playLbl.get(p.id);
    if (L?.show) { _a.copy(L.pos).project(camera); const lx = ((_a.x + 1) / 2) * root.clientWidth, ly = ((1 - _a.y) / 2) * root.clientHeight; if (Math.hypot(sx - lx, sy - ly + 14 * uiK) < 40 * uiK) return true; }
    return false;
  }
  function tapAt(sx, sy) {
    if (!running || cine || ui.decoForce || ui.scene) return false;
    if (play) { if (!decoHit(play.p, sx, sy)) { stopPlay(); return true; } return false; }
    if (placing) {
      _ndc.set((sx / root.clientWidth) * 2 - 1, -(sy / root.clientHeight) * 2 + 1);
      _ray.setFromCamera(_ndc, camera);
      if (!_ray.ray.intersectPlane(_gp, _hit)) return false;
      const c = placing.cells.find((q) => Math.max(Math.abs(q.x - _hit.x), Math.abs(q.z - _hit.z)) < 2);
      if (c) placeDecoAt(c);
      return !!c;
    }
    const p = playPads.find((q) => playReach(q) && decoHit(q, sx, sy));
    if (p) { startPlay(p); return true; }
    return false;
  }
  function playKey() {
    if (play) { stopPlay(); return; }
    if (placing) return;
    let best = null, bd = 1e9;
    for (const q of playPads) if (playReach(q)) { const d = Math.hypot(q.x - player.x, q.z - player.z); if (d < bd) { bd = d; best = q; } }
    if (best) startPlay(best);
  }
  function updPlayLabels() {
    for (const p of playPads) {
      const near = !play && !placing && playReach(p);
      let L = playLbl.get(p.id);
      if (!L && near) { L = mkLabel('pile play'); L.set(p.wish ? '🙏 願い事をする' : '👆 あそぶ'); playLbl.set(p.id, L); }
      if (!L) continue;
      L.show = near;
      if (near) { if (p.playH == null) { const bx = new THREE.Box3(); p.bld.traverse((o) => { if (o.isMesh && !o.material.transparent) bx.expandByObject(o); }); p.playH = bx.max.y; } L.pos.set(p.x, p.playH + 0.3, p.z); } // 札の高さ: 湯気（半透明）は除いた飾りのてっぺん
    }
  }

  // =====================================================================
  // 生存者
  // =====================================================================
  const people = [];
  function spawnPerson(state, x, z) {
    const p = makePerson(COATS[Math.floor(R() * COATS.length)], [0xeee6d8, 0x6a7a8a, 0xc8a46a, 0x9a4a3a][Math.floor(R() * 4)]);
    scene.add(p.g);
    const o = { p, g: p.g, x, z, face: R() * TAU, state, job: null, carrier: new Carrier(p.g, 4), t: R() * 2, task: '', tx: x, tz: z, node: null, moving: false, pers: pick(PERS_K), act: null, mate: null };
    if (state === 'wild' || state === 'sleep') setLying(p, true);
    if (state === 'wild') { o.at = { x, z }; wildBits(o); }
    people.push(o);
    return o;
  }
  // 雪に埋もれて助けを待つ姿（吹き出しと雪の山）
  function wildBits(o) {
    o.label = mkLabel('bubble');
    o.mound = meshOf(merged([part(Ico(0.7), SNOW, [0, 0, 0], [0, 0, 0], [1.5, 0.5, 1.2])]));
    o.mound.position.set(o.x, 0, o.z + 0.3); scene.add(o.mound);
  }
  // 倒れたら、連れていた人は見つけた場所へ戻って、また助けを待つ
  function folkLost() {
    let n = 0;
    for (const o of people) {
      if (!(o.state === 'follow' || (o.state === 'stun' && o.prev === 'follow')) || !o.at) continue;
      o.state = 'wild'; o.prev = null; o.moving = false; o.warned = false;
      o.x = o.at.x; o.z = o.at.z; o.g.position.set(o.x, 0, o.z);
      setLying(o.p, true); wildBits(o); n++;
    }
    return n;
  }
  // 団体のうち、いま連れて歩いている人数
  const following = (k) => people.filter((o) => o.caravan === k && (o.state === 'follow' || (o.state === 'stun' && o.prev === 'follow'))).length;
  // 団体の課題の n/m: 村へ連れ帰った人数 + 連れて歩いている人数
  const grpProg = (k, n) => [n - Math.max(0, S[k]) + following(k), n];
  function initPeople() {
    // 火が入っている村では、みんな家（テント・長屋・館）で寝ていた想定で、順に出てくる
    const hs = S.everLit ? homes() : [];
    for (let i = 0; i < S.pop; i++) {
      const a = (i / Math.max(2, S.pop)) * TAU + 0.6, r = 3 + (i % 3) * 0.8;
      const o = spawnPerson(S.everLit ? 'idle' : 'sleep', Math.cos(a) * r, Math.sin(a) * r);
      if (hs.length) {
        const b = hs[i % hs.length], d = doorAt(b, (R() - 0.5) * 0.3);
        o.x = d.x; o.z = d.z; o.g.visible = false;
        o.door = { b, dir: 'wait', t: 0.6 + Math.floor(i / hs.length) * 0.9 + R() * 0.8 };
      }
    }
  }
  // ---- 家の出入り: 戸口から入って小さくなって消える／戸口から小さく出てきて歩き出す ----
  const DOOR_Z = { tent: 0.62, lodge: 1.11, manor: 1.31 };
  // 戸口（建物の中）と、その少し外
  const doorAt = (b, dx = 0) => ({ x: b.x + dx, z: b.z + (DOOR_Z[b.kind] || KIND[b.kind].r) - 0.25 });
  const doorOut = (b, dx = 0) => ({ x: b.x + dx, z: b.z + KIND[b.kind].r + 0.5 });
  function enterDoor(o, b) {
    const dx = Math.max(-0.25, Math.min(0.25, o.x - b.x));
    o.door = { b, dir: 'in', t: 0, x0: o.x, z0: o.z, ...(({ x, z }) => ({ x1: x, z1: z }))(doorAt(b, dx)) };
  }
  function exitDoor(o, b) {
    const dx = (R() - 0.5) * 0.3, a = doorAt(b, dx), c = doorOut(b, dx + (R() - 0.5) * 0.6);
    o.x = a.x; o.z = a.z; o.face = 0;
    o.door = { b, dir: 'out', t: 0, x0: a.x, z0: a.z, x1: c.x, z1: c.z };
  }
  const DOOR_T = 0.7;
  function updDoor(o, dt) {
    const d = o.door, g = o.g;
    if (d.dir === 'wait') {
      d.t -= dt; o.moving = false;
      if (d.t <= 0) exitDoor(o, d.b);
      return;
    }
    d.t += dt;
    const k = Math.min(1, d.t / DOOR_T), e = k * k * (3 - 2 * k);
    o.x = d.x0 + (d.x1 - d.x0) * e; o.z = d.z0 + (d.z1 - d.z0) * e;
    o.face = d.dir === 'in' ? Math.PI : 0;
    o.moving = true;
    // 入るときは小さくなって沈み、出るときは小さいところから大きく
    const sc = d.dir === 'in' ? 1 - 0.75 * e : 0.25 + 0.75 * e;
    g.visible = true; g.scale.setScalar(sc);
    if (k >= 1) {
      g.scale.setScalar(1);
      if (d.dir === 'in') { g.visible = false; o.moving = false; }
      if (d.dir === 'out') sAt('step', o.x, o.z, 0.3);
      o.door = null;
    }
  }
  let wildT = 6;
  function spawnWild() {
    let x = 13, z = 13;
    if (S.rescued > 0) {
      // 尾根の外がひらけたら、半分以上は雪原で見つかる
      const far = anyPass() && (R() < 0.6 || heatR() > WORLD_R - 10);
      for (let k = 0; k < 40; k++) {
        const a = R() * TAU, r = far ? RIDGE_OUT + 6 + R() * (OUTER_R - RIDGE_OUT - 12) : Math.min(heatR() + 6, WORLD_R - 6) + R() * Math.max(2, WORLD_R - 3 - Math.min(heatR() + 6, WORLD_R - 6));
        x = Math.cos(a) * r; z = Math.sin(a) * r;
        if (Math.hypot(x - AREAS.lake.x, z - AREAS.lake.z) > LAKE_R && colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + 1)) break;
      }
    }
    spawnPerson('wild', x, z);
  }
  // まとまって助けを待つ人たち（助けるまで毎回そこにいる）
  //  caravan=湖の向こうのキャラバン / wreck=難破船 / travel=灯台の光で来た旅人
  // 第9章: 凍った扉の家（都の家並みから、なるべく散らばった4軒）。扉は広場の側、人は扉の前に出てくる
  const DOORS9 = (() => {
    const camp = W(REG.city, -20, -7), pl = AREAS.plaza, out = [];
    const cand = cityHouses.filter((h) => Math.hypot(h.x - camp.x, h.z - camp.z) > 10);
    while (out.length < 4 && cand.length > out.length) {
      let best = null, bd = -1;
      for (const h of cand) {
        if (out.includes(h)) continue;
        const d = out.length ? Math.min(...out.map((o) => Math.hypot(o.x - h.x, o.z - h.z))) : Math.hypot(h.x - camp.x, h.z - camp.z);
        if (d > bd) { bd = d; best = h; }
      }
      out.push(best);
    }
    return out.map((h) => {
      let dx = Math.sin(h.ry), dz = Math.cos(h.ry);
      if (dx * (pl.x - h.x) + dz * (pl.z - h.z) < 0) { dx = -dx; dz = -dz; }
      return { x: h.x + dx * 1.75, z: h.z + dz * 1.75, ry: Math.atan2(dx, dz), out: { x: h.x + dx * 3.4, z: h.z + dz * 3.4 } };
    });
  })();
  const GROUPS = {
    caravan: { at: CARAVAN, n: 4, r: 2.6, on: () => S.q >= CH2 + 8 },
    wreck: { at: { x: AREAS.wreck.x + 5, z: AREAS.wreck.z - 6 }, n: 6, r: 2.4, on: () => S.q >= CH3 + 1 },
    travel: { at: { x: 0, z: 202 }, n: 5, r: 2.4, on: () => S.built.lighthouse >= 3, msg: '🚶 灯台の光をたよりに、氷の海を人が渡ってきた！' },
    // 第4章〜（spread: ばらばらの場所にいる）
    miners: { at: W(REG.volcano, 16, 14), n: 5, r: 2.4, on: () => S.q >= CH[4] + 1, name: '鉱夫' },
    kids: { spread: [[18, -12], [10, 20], [-2, -22], [22, 8], [-14, 20]].map(([f, s2]) => W(REG.forest, f, s2)), n: 5, on: () => S.q >= CH[5] + 1, name: '迷子の子どもたち' },
    soldiers: { at: W(REG.ruins, 10, 8), n: 6, r: 2.4, on: () => S.q >= CH[6] + 1, name: '砦の兵士' },
    nomads: { at: W(REG.aurora, 16, -14), n: 5, r: 2.4, on: () => S.q >= CH[7] + 1, name: '遊牧の民' },
    // 第8章: 吹雪の山道にのろしを3つ灯すと、吹雪がやんで登山隊が見える
    climbers: { at: W(REG.yeti, 6, -16), n: 5, r: 2.4, on: () => S.q >= CH[8] + 1, name: '登山隊', avail: () => (S.cairns8.length >= 3 || S.q > CH[8] + 6 ? 99 : 0), msg: '🧗 吹雪がやんで、登山隊の姿が見えた！' },
    // 第9章: たいまつで凍った扉をとかすと、1軒に2人ずつ出てくる
    citizens: { spread: DOORS9.flatMap((d) => [d.out, d.out]), n: 8, on: () => S.q >= CH[9] + 1, name: '都の人', avail: () => (S.q > CH[9] + 6 ? 99 : S.citizens - 2 * (DOORS9.length - S.doors9.length)),
      spot: (i) => { const m = S.doors9.length ? S.doors9 : DOORS9.map((_, j) => j), d = DOORS9[m[Math.floor(i / 2) % m.length]].out; return { x: d.x + (i % 2 ? 0.9 : -0.9), z: d.z }; } },
    captives: { at: W(REG.tower, 14, 14), n: 6, r: 2.4, on: () => S.q >= CH[10] + 1, name: '塔の旅人' },
  };
  function spawnCaravan() {
    for (const k in GROUPS) {
      const G = GROUPS[k];
      // avail: 今あらわれていい人数（のろしを灯す・扉をとかすまで出ない団体）
      const n = G.avail ? Math.min(S[k], G.avail()) : S[k];
      if (S[k] <= 0 || n <= 0 || !G.on() || people.some((o) => o.caravan === k)) continue;
      for (let i = 0; i < n; i++) {
        const a = (i / G.n) * TAU + 0.4, sp = G.spot ? G.spot(i) : G.spread && G.spread[(G.n - S[k] + i) % G.spread.length];
        const o = spawnPerson('wild', sp ? sp.x : G.at.x + Math.cos(a) * G.r, sp ? sp.z : G.at.z + Math.sin(a) * G.r);
        o.caravan = k;
      }
      if (G.msg && running) { say(G.msg, 4.5); snd.play('found'); }
    }
  }
  const fuelPop = () => Math.min(S.pop, FUEL_POP_MAX);
  // 村の人数が節目を越えたら、春の妖精が贈り物を資材置き場へ届けに来る（古いセーブで越えていた分もまとめて届く）。
  // 受け取り（S.popGift と在庫）は妖精が杖をふった瞬間。途中でやめても次に遊んだとき届く
  let giftWait = 0, fairy = null;
  const giftDue = () => (S.popGift || 0) < POP_GIFT_AT.length && S.pop >= POP_GIFT_AT[S.popGift || 0];
  function checkPopGift(delay = 1.2) { if (giftDue() && !fairy) giftWait = Math.max(giftWait, delay); }
  function claimGift() {
    const got = {};
    let n = 0;
    while (giftDue()) {
      S.popGift = (S.popGift || 0) + 1; n = POP_GIFT_AT[S.popGift - 1];
      const g = popGift(S.popGift, chOf(S.q));
      for (const t in g) { got[t] = (got[t] || 0) + g[t]; dbgAdd('gain', 'gift', t, g[t]); }
    }
    return { n, got };
  }
  function makeFairy() {
    const g = new THREE.Group();
    const body = meshOf(merged([
      part(Cone(0.32, 0.62, 10), 0xff9ec0, [0, 0.31, 0]), // ふわっとした服
      part(Cyl(0.11, 0.13, 0.22, 8), 0xffe0c8, [0, 0.66, 0]),
      part(Sph(0.2), 0xffe0c8, [0, 0.9, 0]), // 頭
      part(Sph(0.22), 0xffd36e, [0, 0.97, -0.05], [0, 0, 0], [1, 0.85, 1]), // 髪
      part(Sph(0.05, 6, 4), 0xff6f9a, [-0.12, 1.12, 0.06]), part(Sph(0.05, 6, 4), 0xff6f9a, [0.12, 1.12, 0.06]), // 花かざり
      part(Sph(0.025, 6, 4), 0x2a2440, [-0.07, 0.9, 0.18]), part(Sph(0.025, 6, 4), 0x2a2440, [0.07, 0.9, 0.18]), // 目
      part(Cyl(0.04, 0.04, 0.34, 6), 0xffe0c8, [-0.24, 0.5, 0.02], [0, 0, -0.5]), // 左うで
    ]));
    body.castShadow = false;
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xd8f3ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
    const wings = [-1, 1].map((sd) => {
      const w = new THREE.Group(), m = new THREE.Mesh(new THREE.CircleGeometry(0.34, 12), wingMat);
      m.scale.set(1, 1.5, 1); m.position.set(sd * 0.28, 0.12, 0); m.rotation.z = sd * 0.5;
      w.add(m); w.position.set(sd * 0.04, 0.6, -0.12); g.add(w); return w;
    });
    const arm = new THREE.Group(); arm.position.set(0.14, 0.62, 0.02); // 右うで＋杖（肩で回す）
    const armM = meshOf(merged([
      part(Cyl(0.04, 0.04, 0.32, 6), 0xffe0c8, [0.14, -0.08, 0], [0, 0, 1.1]),
      part(Cyl(0.025, 0.025, 0.6, 6), 0xb07a4a, [0.3, 0.1, 0.06]),
    ]));
    armM.castShadow = false;
    const star = new THREE.Mesh(Ico(0.1), new THREE.MeshBasicMaterial({ color: 0xfff2a0 }));
    star.position.set(0.3, 0.44, 0.06); arm.add(armM, star);
    g.add(body, arm);
    g.scale.setScalar(1.25);
    return { g, wings, arm, star };
  }
  const FAIRY_AT = new V3(PILE.coal.x, 2.5, PILE.gear.z + 1.6); // 資材置き場の手前（カメラ側）に浮かぶ
  const FAIRY_LEAD = 1.1;
  const PILE_C = new V3(PILE.coal.x, 1.4, (PILE.wood.z + PILE.gear.z) / 2 + 0.6); // 妖精の場面でカメラが見る所
  function startFairy() {
    const f = makeFairy();
    // 最初の1秒はカメラが資材置き場へ寄るのを待ってから飛んでくる
    f.t = -FAIRY_LEAD; f.from = new V3(FAIRY_AT.x - 10, 9, FAIRY_AT.z - 8); f.sparkT = 0;
    f.g.position.copy(f.from); f.g.visible = false; scene.add(f.g);
    fairy = f;
  }
  function fairyDeliver() {
    const { n, got } = claimGift();
    if (!n) return;
    const tip = new V3(); fairy.star.getWorldPosition(tip);
    for (const t of TYPES) {
      if (!got[t]) continue;
      for (let i = 0; i < Math.min(6, Math.ceil(got[t] / 10)); i++) {
        const m = makeItem(t);
        wait(i * 0.09, () => fly(m, tip, pileTop(t), 0.55, () => scene.remove(m), 1.6));
      }
      wait(0.6, () => { S.stock[t] += got[t]; burst(PILE[t].x, PILE[t].z, 0xffe27a, 10); });
    }
    wait(0.65, () => {
      save();
      const txt = TYPES.filter((t) => got[t]).map((t) => `${ICON[t]}${got[t]}`).join(' ');
      say(`🧚 春の妖精から${n}人のお祝い！ ${txt}`, 5);
    });
    snd.play('rescue');
    burst(tip.x, tip.z, 0xfff2a0, 14, tip.y);
  }
  // 妖精: 空から飛んできて（2.2秒）、杖をふって資材を積み（2.2〜3.4秒）、少し浮かんでから空へ帰る
  function updFairy(dt) {
    if (!fairy) {
      if (!giftDue() || ui.cine || ui.credits || chSafe > 0) return;
      if ((giftWait -= dt) > 0) return;
      if (!S.built.pile) { const { n, got } = claimGift(); for (const t in got) S.stock[t] += got[t]; if (n) { save(); say(`🧚 春の妖精から${n}人のお祝い！`, 4); } return; }
      startFairy();
    }
    const f = fairy; f.t += dt;
    chSafe = Math.max(chSafe, 0.5); // 見ている間は襲われず、寒さも止まる
    if (f.t < 0) return;
    if (!f.g.visible) { f.g.visible = true; snd.play('found'); }
    const t = f.t, bob = Math.sin(t * 4) * 0.12;
    for (const [i, w] of f.wings.entries()) w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 28) * 0.5);
    f.star.rotation.y += dt * 4;
    if (t < 2.2) {
      const k = 1 - (1 - t / 2.2) ** 2;
      f.g.position.lerpVectors(f.from, FAIRY_AT, k); f.g.position.y += Math.sin(k * Math.PI) * 1.5 + bob;
      f.g.rotation.y = Math.atan2(FAIRY_AT.x - f.from.x, FAIRY_AT.z - f.from.z) * (1 - k);
    } else if (t < 5) {
      f.g.position.set(FAIRY_AT.x, FAIRY_AT.y + bob, FAIRY_AT.z); f.g.rotation.y = 0;
      const w = t - 2.2;
      f.arm.rotation.z = w < 1.2 ? Math.sin(w * 14) * 0.6 + 0.3 : 0.3; // 杖をくるくるふる
      if (w >= 0.7 && !f.done) { f.done = true; fairyDeliver(); }
    } else {
      const k = (t - 5) / 1.6;
      f.g.position.set(FAIRY_AT.x + k * 6, FAIRY_AT.y + bob + k * k * 10, FAIRY_AT.z - k * 6);
      f.g.scale.setScalar(1.25 * (1 - k * 0.7));
      if (k >= 1) {
        scene.remove(f.g); f.g.traverse((o) => { o.geometry?.dispose(); });
        fairy = null; if (giftDue()) giftWait = 1.5;
        return;
      }
    }
    if ((f.sparkT -= dt) <= 0) { // きらきらの尾
      f.sparkT = 0.07;
      const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: R() < 0.5 ? 0xfff2a0 : 0xffc3dc, transparent: true, depthWrite: false }));
      const p = new V3(); f.star.getWorldPosition(p); m.position.copy(p); scene.add(m);
      tween(0.8, (k) => { m.position.y = p.y - k * 0.6; m.scale.setScalar(0.35 * (1 - k)); m.material.opacity = 1 - k; }, () => { scene.remove(m); m.material.dispose(); });
    }
  }
  // ---- さすらいの道具屋 ----
  // 買える村の道具があるとき（第2章の Lv1、氷晶が出る第3章の Lv2、黒曜石が出る第4章の Lv3）に南から荷そりを引いて来て、
  // 村のはずれに屋台を出す。その段を買い終わるまでいて、買い終えたら帰る。セーブには何も足さない（いる／いないは道具の Lv から決まる）
  const vtPads = pads.filter((p) => p.kind === 'vtool');
  const shopWant = () => vtPads.some((p) => padActive(p, true));
  // 南東の木のすき間から来る（木の中を通らない道すじ）
  const SHOP_PATH = [[9.5, 38], [9.5, 23.5], [SHOP.x, SHOP.z]];
  const SHOP_SEG = SHOP_PATH.slice(1).map(([x, z], i) => Math.hypot(x - SHOP_PATH[i][0], z - SHOP_PATH[i][1]));
  const SHOP_LEN = SHOP_SEG.reduce((a, b) => a + b, 0), SHOP_SPD = 3;
  const shop = { st: 'away', t: 0, g: null, man: null, sled: null };
  function makeShop() {
    const g = new THREE.Group(), sled = new THREE.Group();
    const RED = 0xc8443c, CREAM = 0xf3e6c8, PLANK = 0x9a6a3e;
    const ps = [
      part(Box(0.12, 0.1, 3.0), 0x5a4030, [-0.85, 0.05, 0]), part(Box(0.12, 0.1, 3.0), 0x5a4030, [0.85, 0.05, 0]), // そりの足
      part(Box(0.12, 0.35, 0.12), 0x5a4030, [-0.85, 0.2, 1.55], [0.6, 0, 0]), part(Box(0.12, 0.35, 0.12), 0x5a4030, [0.85, 0.2, 1.55], [0.6, 0, 0]),
      part(Box(2.0, 0.16, 2.6), PLANK, [0, 0.32, 0]), // 荷台
      part(Box(0.9, 0.7, 0.8), 0xb98a52, [-0.45, 0.75, -0.6]), part(Box(0.7, 0.55, 0.7), 0x8f6a42, [0.5, 0.68, -0.7]), // 木箱
      part(Box(0.5, 0.42, 0.5), 0xb98a52, [0.45, 1.16, -0.7], [0, 0.4, 0]),
      part(Cyl(0.32, 0.32, 1.3, 8), 0x7a8f5a, [0.3, 0.72, 0.45], [0, 0, Math.PI / 2]), // 巻いた布
      part(Box(0.42, 0.42, 0.42), 0xd8c08a, [-0.55, 0.61, 0.55]), // かご
      // 屋根（赤と白のしま）
      part(Cyl(0.05, 0.05, 2.3, 6), 0x5a4030, [-0.95, 1.5, -1.15]), part(Cyl(0.05, 0.05, 2.3, 6), 0x5a4030, [0.95, 1.5, -1.15]),
      part(Cyl(0.05, 0.05, 1.8, 6), 0x5a4030, [-0.95, 1.25, 1.15]), part(Cyl(0.05, 0.05, 1.8, 6), 0x5a4030, [0.95, 1.25, 1.15]),
    ];
    for (let i = 0; i < 5; i++) ps.push(part(Box(0.44, 0.06, 2.6), i % 2 ? CREAM : RED, [-0.88 + i * 0.44, 2.45, 0], [-0.2, 0, 0]));
    for (let i = 0; i < 5; i++) ps.push(part(Box(0.44, 0.28, 0.06), i % 2 ? RED : CREAM, [-0.88 + i * 0.44, 2.07, 1.29])); // 屋根のふち
    const body = meshOf(merged(ps));
    const lamp = new THREE.Mesh(Ico(0.13), new THREE.MeshBasicMaterial({ color: 0xffd27a })); lamp.position.set(0.95, 1.85, 1.3);
    sled.add(body, lamp);
    const man = makePerson(0x6b5a8e, 0x8a5a2c); // 紫のコートに茶色の帽子
    man.g.add(meshOf(merged([part(Box(0.55, 0.65, 0.3), 0x8a6a44, [0, 1.0, -0.3]), part(Box(0.6, 0.12, 0.34), 0x5a4030, [0, 1.36, -0.3])]))); // 背負い箱
    g.add(sled, man.g);
    return { g, sled, man };
  }
  function setShopPose(d) { // d = 屋台からの道のりの残り（0 で屋台の前）
    const { g, sled, man } = shop;
    if (d <= 0) {
      g.position.set(SHOP.x, 0, SHOP.z); g.rotation.y = 0;
      sled.position.set(0, 0, 0); man.g.position.set(1.5, 0, 1.6); man.g.rotation.y = 0;
      return;
    }
    let u = SHOP_LEN - d, i = 0;
    while (i < SHOP_SEG.length - 1 && u > SHOP_SEG[i]) u -= SHOP_SEG[i++];
    const [x0, z0] = SHOP_PATH[i], [x1, z1] = SHOP_PATH[i + 1], k = Math.min(1, u / SHOP_SEG[i]);
    const back = shop.st === 'go';
    g.position.set(x0 + (x1 - x0) * k, 0, z0 + (z1 - z0) * k);
    g.rotation.y = Math.atan2(x1 - x0, z1 - z0) + (back ? Math.PI : 0); // 進む向きが +z
    sled.position.set(0, 0, 0); man.g.position.set(0, 0, 2.2); man.g.rotation.y = 0; // 先に立って、そりを引く
  }
  function placeShop(st) {
    if (!shop.g) { Object.assign(shop, makeShop()); shop.g.position.set(SHOP.x, 0, SHOP.z); scene.add(shop.g); }
    shop.g.visible = true; shop.st = st; shop.t = 0;
    setShopPose(st === 'come' ? SHOP_LEN : 0);
  }
  function updShop(dt) {
    const want = shopWant();
    if (shop.st === 'away') {
      if (!want || ui.cine || ui.credits || chSafe > 0 || fairy) return;
      placeShop('come'); say('🧳 さすらいの道具屋が来た！', 3.5); snd.play('found');
    }
    const { man } = shop; shop.t += dt;
    if (shop.st === 'come') { // 歩いてくる
      const d = Math.max(0, SHOP_LEN - shop.t * SHOP_SPD);
      setShopPose(d); animPerson(man, true, dt);
      if (d <= 0) { shop.st = 'here'; shop.t = 0; setShopPose(0); burst(SHOP.x, SHOP.z + 3, 0xffe27a, 12); }
    } else if (shop.st === 'here') {
      animPerson(man, false, dt);
      shop.w = (shop.w || 0) + dt;
      man.armL.rotation.z = shop.w % 7 < 1.2 ? -2.3 - Math.sin(shop.w * 9) * 0.35 : 0; // ときどき手をふる
      if (want) shop.t = 0;
      else if (shop.t > 3) { shop.st = 'go'; shop.t = 0; man.armL.rotation.z = 0; }
    } else if (shop.st === 'go') { // 来た道を帰っていく
      const d = Math.min(SHOP_LEN, shop.t * SHOP_SPD);
      setShopPose(d); animPerson(man, true, dt);
      if (d >= SHOP_LEN) { shop.st = 'away'; shop.g.visible = false; }
    }
  }
  const freeBeds = () => beds() - S.pop - people.filter((o) => o.state === 'follow').length;
  // あと何人、通りすがりの生存者を迎えられるか（課題の団体のぶんはとっておく。団体の人はついてきている間も S[key] に数えられている）
  const popRoom = () => POP_MAX - S.pop - people.filter((o) => o.state === 'follow' && !o.caravan).length - GROUP_KEYS.reduce((n, k) => n + Math.max(0, S[k] || 0), 0);
  const groupReserve = () => {
    const g = QUESTS[S.q]?.grp;
    return g ? Math.max(0, S[g] - people.filter((o) => o.state === 'follow' && o.caravan === g).length) : 0;
  };

  function jobSlots() {
    const slots = [];
    for (const k of JOBS) for (const p of pads) if (p.kind === k) for (let i = 0; i < padLevel(p) + (k === 'ironmine' && padLevel(p) && cartLv() >= 3 ? 1 : 0); i++) slots.push({ kind: k, pad: p, i });
    return slots;
  }
  // 仲間が足りないときも、どの働き場にもまず1人ずつ入る（村を出た働き場ほど後回しで 0 人、にならないように）
  function assignJobs() {
    if (!lit()) return;
    const slots = jobSlots().sort((a, b) => a.i - b.i); // 1人目の枠を全部 → 2人目の枠を全部 → …
    const workers = people.filter((o) => o.job);
    const has = (s) => workers.find((w) => w.job.pad === s.pad && w.job.i === s.i);
    for (const s of slots) {
      if (has(s)) continue;
      let o = people.find((o) => o.state === 'idle' && !o.job);
      if (!o && s.i === 0) {
        // 暇な人がいない: 2人目以降で働いている人を、まだ誰もいない働き場へ回す
        for (let j = slots.length - 1; j >= 0 && !o; j--) {
          const w = slots[j].i > 0 && has(slots[j]);
          if (w && w.state === 'work') o = w;
        }
        if (!o) break;
        if (o.node) { o.node.res = null; o.node = null; }
        o.job = s; o.task = o.carrier.n && JOB_RES[s.kind] ? 'return' : ''; o.t = 0; o.stuck = null; o.g.visible = true;
        continue;
      }
      if (!o) break;
      endIdle(o);
      o.job = s; o.state = 'work'; o.task = ''; o.t = 0;
      workers.push(o);
    }
  }

  // =====================================================================
  // 暇な村人: 一人ひとりの個性で、暖かい範囲のあちこちで思い思いに過ごす
  // =====================================================================
  // 個性ごとの「やりたいことの重み」
  const PERS = {
    cozy: { warm: 4, coffee: 4, nap: 2, lap: 2, chat: 1, sit: 1 }, // 寒がり
    kid: { snowball: 4, sled: 4, snowman: 3, chase: 3, angel: 2, dance: 1 }, // やんちゃ
    chatty: { chat: 5, coffee: 2, lap: 2, dance: 1, stroll: 1 }, // おしゃべり
    artist: { guitar: 5, snowman: 3, watch: 2, sit: 1 }, // 職人肌
    walker: { stroll: 5, watch: 2, sled: 1, sit: 1 }, // 散歩好き
    sporty: { sled: 3, snowball: 3, exercise: 3, chase: 2, shovel: 1 }, // 体育会系
    dreamer: { sit: 3, lap: 3, guitar: 2, angel: 2, stroll: 1 }, // 夢見がち
    tidy: { shovel: 4, coffee: 3, watch: 2, warm: 1 }, // きれい好き
  };
  const PERS_K = Object.keys(PERS);
  // 夜は暖まる・眠る・弾き語り・コーヒーが増え、寒波の間はみんなかまどに寄る
  const NIGHT_W = { warm: 2, nap: 1.5, sit: 1.5, guitar: 1.5, coffee: 1.5, lap: 1.5, dance: 0.6, exercise: 0.3, snowman: 0.5, snowball: 0.5, chase: 0.5, shovel: 0.4, sled: 0.5 };
  const CAP = { guitar: 2, coffee: 3, sled: 4, warm: 5 }; // 同時にやれる人数（warm はかまど Lv を足す）
  const pick = (a) => a[Math.floor(R() * a.length)];
  const isNight = () => S.time > NIGHT_START && S.time < NIGHT_END;
  const idleR = () => Math.max(5, Math.min(heatR(), WORLD_R - 2) - 2);
  const fwd = (f) => ({ x: Math.sin(f), z: Math.cos(f) });
  const blocked = (x, z, m = 0.9) => Math.hypot(x, z) > idleR() || colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + m);
  // 暖かい範囲の中で、建物にかぶらない場所（面積に比例して散らばる）
  function freeSpot(r0 = 4, r1 = idleR(), cx = 0, cz = 0) {
    let s = null;
    for (let k = 0; k < 10; k++) {
      const a = R() * TAU, r = Math.sqrt(r0 * r0 + R() * (r1 * r1 - r0 * r0));
      s = { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
      if (!blocked(s.x, s.z)) return s;
    }
    return s;
  }

  // ---- 小道具 ----
  const GUITAR = merged([
    part(Box(0.36, 0.34, 0.1), 0xc8783a, [0, -0.12, 0]), part(Box(0.27, 0.24, 0.1), 0xc8783a, [0, 0.15, 0]),
    part(Box(0.1, 0.1, 0.02), DARK, [0, 0.04, 0.055]), part(Box(0.07, 0.56, 0.05), DARK, [0, 0.55, 0]),
    part(Box(0.11, 0.15, 0.05), DARK, [0, 0.9, 0]),
  ]);
  const MUG = merged([part(Cyl(0.075, 0.065, 0.15, 8), 0xd8483c, [0, 0, 0]), part(Cyl(0.06, 0.06, 0.01, 8), 0x5a3820, [0, 0.07, 0])]);
  const KETTLE = merged([
    ...[0, 1, 2, 3, 4, 5].map((i) => part(Ico(0.11), STONE, [Math.cos(i * 1.05) * 0.26, 0.06, Math.sin(i * 1.05) * 0.26])),
    part(Cone(0.13, 0.28, 6), 0xff8a2a, [0, 0.16, 0]),
    part(Box(0.5, 0.04, 0.06), DARK, [0, 0.3, 0]),
    part(Cyl(0.15, 0.19, 0.24, 8), 0x4a5060, [0, 0.44, 0]), part(Cyl(0.06, 0.08, 0.06, 8), 0x2e323c, [0, 0.59, 0]),
    part(Box(0.05, 0.05, 0.2), 0x4a5060, [0, 0.48, 0.2], [0.6, 0, 0]),
  ]);
  const SLED = merged([
    part(Box(0.6, 0.07, 1.05), 0xb0462e, [0, 0.2, 0]),
    part(Box(0.06, 0.06, 1.2), DARK, [-0.25, 0.05, 0]), part(Box(0.06, 0.06, 1.2), DARK, [0.25, 0.05, 0]),
    part(Box(0.05, 0.16, 0.05), DARK, [-0.25, 0.12, 0.3]), part(Box(0.05, 0.16, 0.05), DARK, [0.25, 0.12, 0.3]),
    part(Box(0.05, 0.16, 0.05), DARK, [-0.25, 0.12, -0.3]), part(Box(0.05, 0.16, 0.05), DARK, [0.25, 0.12, -0.3]),
    part(Box(0.6, 0.07, 0.28), 0xb0462e, [0, 0.3, 0.6], [-0.9, 0, 0]),
  ]);
  function addProp(a, geo, par = scene) {
    const m = meshOf(geo); par.add(m);
    (a.props ||= []).push(m);
    return m;
  }
  const puffGeo2 = Ico(0.09);
  function puffSteam(x, y, z) {
    const m = new THREE.Mesh(puffGeo2, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
    const dx = (R() - 0.5) * 0.3, dz = (R() - 0.5) * 0.3;
    m.position.set(x, y, z); scene.add(m);
    tween(1.6, (k) => { m.position.set(x + dx * k, y + k * 1.1, z + dz * k); m.scale.setScalar(1 + k * 1.5); m.material.opacity = 0.6 * (1 - k); },
      () => { scene.remove(m); m.material.dispose(); });
  }

  function resetPose(p) {
    p.inner.rotation.set(0, 0, 0); p.inner.position.set(0, 0, 0);
    p.armL.rotation.z = p.armR.rotation.z = p.legL.rotation.z = p.legR.rotation.z = 0;
    p.legL.rotation.x = p.legR.rotation.x = 0; p.swing = 0;
  }
  const PAIR = ['chat', 'chase', 'lap'];
  const homes = () => pads.filter((p) => padLevel(p) > 0 && bedsOf(p) > 0 && Math.hypot(p.x, p.z) < idleR() + 1);
  // 一番近くで弾き語りしている人の音量
  function guitarVol() {
    let v = 0;
    for (const o of people) if (o.state === 'idle' && o.act?.k === 'guitar' && o.act.ph === 'do') v = Math.max(v, 1 - Math.hypot(o.x - player.x, o.z - player.z) / 18);
    return v;
  }
  function endIdle(o) {
    const a = o.act;
    if (!a) return;
    o.act = null; o.t = 0.5 + R() * 2;
    resetPose(o.p);
    // 家から出てくる（入りかけなら引き返す）
    if (a.inside && a.b) {
      if (o.door?.dir === 'in') { const d = o.door; o.door = { ...d, dir: 'out', t: DOOR_T * (1 - Math.min(1, d.t / DOOR_T)), x0: d.x1, z0: d.z1, x1: d.x0, z1: d.z0 }; }
      else if (!o.door) exitDoor(o, a.b);
    } else o.g.visible = true;
    for (const m of a.props || []) m.parent?.remove(m);
    // いっしょに遊んでいた相手も切り上げる
    const w = a.with;
    if (w && PAIR.includes(a.k) && w.act && w.act.with === o) endIdle(w);
  }
  // 相手を探す（暇で、手のはなせる人）
  const FREE = ['stroll', 'sit', 'watch', 'warm', 'shovel', 'dance', 'exercise'];
  const freeNow = (q) => q.state === 'idle' && !q.job && (!q.act || FREE.includes(q.act.k));
  function partner(o, maxD = 16, pred = () => true) {
    let best = null, bd = maxD;
    for (const q of people) {
      if (q === o || !freeNow(q) || !pred(q)) continue;
      const d = Math.hypot(q.x - o.x, q.z - o.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }
  // 近くで弾き語り・コーヒーをしている人（まだ輪に入れる）
  function hostNear(o, k, maxD, maxG, ready = () => true) {
    let best = null, bd = maxD;
    for (const h of people) {
      const a = h.act;
      if (!a || a.k !== k || a.ph !== 'do' || !ready(a) || h.state !== 'idle') continue;
      const d = Math.hypot(h.x - o.x, h.z - o.z);
      if (d < bd && people.filter((q) => q.act?.host === h).length < maxG) { bd = d; best = h; }
    }
    return best;
  }

  const snowmen = [];
  const SNOWMAN = merged([
    part(Ico(0.46), SNOW, [0, 0.4, 0]), part(Ico(0.34), SNOW, [0, 0.98, 0]), part(Ico(0.25), SNOW, [0, 1.44, 0]),
    part(Cone(0.06, 0.26, 5), 0xff8a3a, [0, 1.42, 0.32], [Math.PI / 2, 0, 0]),
    part(Box(0.06, 0.06, 0.03), 0x222222, [-0.09, 1.52, 0.22]), part(Box(0.06, 0.06, 0.03), 0x222222, [0.09, 1.52, 0.22]),
    part(Box(0.05, 0.05, 0.03), 0x222222, [0, 1.06, 0.33]), part(Box(0.05, 0.05, 0.03), 0x222222, [0, 0.9, 0.33]),
    part(Box(0.05, 0.5, 0.05), WOOD, [-0.48, 1.1, 0], [0, 0, 0.9]), part(Box(0.05, 0.5, 0.05), WOOD, [0.48, 1.1, 0], [0, 0, -0.9]),
    part(Cyl(0.17, 0.19, 0.06, 8), DARK, [0, 1.64, 0]), part(Cyl(0.12, 0.13, 0.24, 8), DARK, [0, 1.78, 0]),
  ]);
  function addSnowman(x, z, face) {
    if (snowmen.length >= 8) snowmen[0].life = Math.min(snowmen[0].life, 1);
    const m = meshOf(SNOWMAN);
    m.position.set(x, 0, z); m.rotation.y = face; m.scale.setScalar(0.05);
    scene.add(m);
    const s = { m, life: 150 + R() * 90, k: 0.05 };
    snowmen.push(s);
    return s;
  }
  function updSnowmen(dt) {
    for (let i = snowmen.length - 1; i >= 0; i--) {
      const s = snowmen[i];
      s.life -= dt * (lit() ? 1 : 0.3);
      if (s.life < 1) {
        // とけて消える
        s.m.scale.set(s.k, s.k * Math.max(0.05, s.life), s.k);
        if (s.life <= 0) { scene.remove(s.m); snowmen.splice(i, 1); }
      } else s.m.scale.setScalar(s.k);
    }
  }
  const sballGeo = Ico(0.13);
  function throwBall(o, t) {
    const m = new THREE.Mesh(sballGeo, lam(SNOW));
    const to = new V3();
    o.p.swing = 0.28;
    fly(m, new V3(o.x, 1.4, o.z), () => to.set(t.x, 1.1, t.z), 0.5, () => {
      scene.remove(m);
      burst(t.x, t.z, 0xffffff, 5, 1.1);
      if (t.state !== 'idle') return;
      tween(0.3, (k) => { t.p.inner.position.y = Math.sin(k * Math.PI) * 0.2; }); // 当たってぴょん
      // 当てられたら、やり返すこともある
      if ((!t.act || FREE.includes(t.act.k)) && R() < (t.pers === 'kid' || t.pers === 'sporty' ? 0.8 : 0.35)) {
        endIdle(t); t.act = { k: 'snowball', ph: 'do', t: 4 + R() * 2, n: 1 + Math.floor(R() * 3), with: o, cd: 0.6 };
      }
    }, 0.9);
  }
  // そりの道: まっすぐ滑れる場所と向き
  function sledRun() {
    for (let k = 0; k < 14; k++) {
      const s = freeSpot(), f = R() * TAU, d = fwd(f);
      let ok = true;
      for (let i = 0; i <= 12 && ok; i += 1.5) ok = !blocked(s.x + d.x * i, s.z + d.z * i, 1.1);
      if (ok) return { s, f };
    }
    return null;
  }

  function startIdle(o) {
    const w = PERS[o.pers], night = isNight(), cnt = (k) => people.filter((q) => q.act?.k === k).length;
    const opts = [];
    for (const k in w) {
      let v = w[k] * (night ? NIGHT_W[k] ?? 1 : 1);
      if (blizz) v *= k === 'warm' ? 6 : k === 'coffee' || k === 'nap' || k === 'lap' ? 1 : 0.2;
      if (CAP[k] && cnt(k) >= CAP[k] + (k === 'warm' ? flv() : 0)) v = 0;
      if (o.lastK === k && k !== 'stroll') v *= 0.4; // 同じことばかりは続けない
      if (v > 0) opts.push([k, v]);
    }
    // ときどき家（テント・長屋・館）に帰る。夜と寒波の間はぐっと増える
    if (homes().length) opts.push(['home', 1.2 * (o.pers === 'cozy' ? 1.5 : 1) * (night ? 5 : 1) * (blizz ? 6 : 1)]);
    // 近くで弾き語りやコーヒーをしていたら、輪に入りたくなる
    const gh = hostNear(o, 'guitar', 16, 5), ch = hostNear(o, 'coffee', 12, 2, (a) => a.sub === 'drink');
    if (gh && !blizz) opts.push(['listen', 4]);
    if (ch) opts.push(['cafe', o.pers === 'cozy' || o.pers === 'chatty' || o.pers === 'tidy' ? 6 : 3]);
    let r = R() * opts.reduce((n, [, v]) => n + v, 0), k = 'stroll';
    for (const [kk, v] of opts) if ((r -= v) <= 0) { k = kk; break; }
    o.lastK = k;
    const A = (extra) => { o.act = { k, ph: 'go', walk: 0, ...extra }; o.act.t = o.act.ph === 'do' ? o.act.dur : 0; };
    const spot = freeSpot();
    switch (k) {
      case 'warm': {
        const a = R() * TAU, r = 2.8 + R() * 0.8;
        return A({ tx: Math.cos(a) * r, tz: Math.sin(a) * r, dur: 10 + R() * 14 });
      }
      case 'listen': case 'cafe': {
        const h = k === 'listen' ? gh : ch, c = k === 'listen' ? h : h.act.st, a = R() * TAU, rr = k === 'listen' ? 1.8 + R() * 1.2 : 1.1 + R() * 0.3;
        const tx = c.x + Math.cos(a) * rr, tz = c.z + Math.sin(a) * rr;
        if (blocked(tx, tz, 0.5)) break;
        // 弾き語りは、座って聴く人と踊りだす人がいる
        return A({ host: h, hostAct: h.act, tx, tz, fx: c.x, fz: c.z, dance: k === 'listen' && (o.pers === 'kid' || o.pers === 'chatty' || R() < 0.25), dur: 25 + R() * 30 });
      }
      case 'chat': case 'chase': {
        const q = partner(o, k === 'chase' ? 12 : 18, (q) => k !== 'chase' || q.pers === 'kid' || q.pers === 'sporty' || R() < 0.3);
        if (!q) break;
        endIdle(q);
        if (k === 'chat') {
          const mx = (o.x + q.x) / 2, mz = (o.z + q.z) / 2, d = Math.hypot(o.x - q.x, o.z - q.z) || 1;
          const ux = (o.x - q.x) / d, uz = (o.z - q.z) / d, dur = 9 + R() * 10;
          A({ with: q, tx: mx + ux * 0.65, tz: mz + uz * 0.65, dur });
          q.act = { k, ph: 'go', t: 0, walk: 0, with: o, tx: mx - ux * 0.65, tz: mz - uz * 0.65, dur };
        } else {
          A({ with: q, ph: 'do', it: true, dur: 12 + R() * 8 });
          q.act = { k, ph: 'do', t: o.act.dur, walk: 0, with: o, it: false, dur: o.act.dur };
        }
        return;
      }
      case 'lap': {
        // 膝枕: 恋人（いなければ、相手のいない人と仲良くなる）
        let q = o.mate;
        if (q && (!people.includes(q) || !freeNow(q))) break;
        if (!q) { q = partner(o, 20, (q) => !q.mate); if (!q) break; o.mate = q; q.mate = o; }
        endIdle(q);
        const f = R() * TAU, lap = { x: spot.x + fwd(f).x * 0.32, z: spot.z + fwd(f).z * 0.32 }, g = f + (R() < 0.5 ? 1 : -1) * Math.PI / 2;
        const L = { x: lap.x + fwd(g).x * 1.23, z: lap.z + fwd(g).z * 1.23 };
        if (blocked(L.x, L.z, 0.6)) break;
        const dur = 20 + R() * 15;
        A({ with: q, role: 'sit', tx: spot.x, tz: spot.z, f, dur });
        q.act = { k, ph: 'go', t: 0, walk: 0, with: o, role: 'lie', tx: L.x, tz: L.z, f: g, dur };
        return;
      }
      case 'snowball': {
        const q = partner(o, 12);
        if (!q) break;
        return A({ with: q, ph: 'do', n: 2 + Math.floor(R() * 3), cd: 0.3, dur: 12 });
      }
      case 'sled': {
        const run = sledRun();
        if (!run) break;
        return A({ tx: run.s.x, tz: run.s.z, sx: run.s.x, sz: run.s.z, f: run.f, runs: 2 + Math.floor(R() * 2), dur: 60 });
      }
      case 'watch': {
        const bs = pads.filter((p) => padLevel(p) > 0 && KIND[p.kind].r && p.kind !== 'up' && Math.hypot(p.x, p.z) < idleR() - 1);
        if (!bs.length) break;
        const b = pick(bs), a = R() * TAU, r = KIND[b.kind].r + 1.6 + R();
        const tx = b.x + Math.cos(a) * r, tz = b.z + Math.sin(a) * r;
        if (Math.hypot(tx, tz) > idleR()) break;
        return A({ tx, tz, fx: b.x, fz: b.z, dur: 5 + R() * 6 });
      }
      case 'home': {
        // 戸口（建物の手前）まで歩いて、中に入る
        const b = pick(homes()), { x: tx, z: tz } = doorOut(b, (R() - 0.5) * 0.6);
        return A({ tx, tz, fx: b.x, fz: b.z, b, dur: (night ? 50 : 20) + R() * 30 });
      }
      case 'nap': {
        const bs = homes();
        const b = bs.length ? pick(bs) : null, r0 = b ? KIND[b.kind].r + 1.2 : 0;
        const s = b ? freeSpot(r0, r0 + 1.8, b.x, b.z) : spot;
        return A({ tx: s.x, tz: s.z, dur: 15 + R() * 20 });
      }
      case 'stroll':
        return A({ tx: spot.x, tz: spot.z, legs: 2 + Math.floor(R() * 3), dur: 1 + R() * 3 });
      default: // その場でやること（雪だるま・弾き語り・コーヒー・踊り・体操・座る・寝転ぶ・雪かき）
        return A({ tx: spot.x, tz: spot.z, dur: { snowman: 9, guitar: 35, coffee: 30, dance: 8, exercise: 10, sit: 14, angel: 9, shovel: 10 }[k] * (0.8 + R() * 0.6) });
    }
    // 相手や場所が見つからなければ散歩
    o.lastK = 'stroll';
    o.act = { k: 'stroll', ph: 'go', t: 0, walk: 0, tx: spot.x, tz: spot.z, legs: 2, dur: 1 + R() * 2 };
  }

  // 着いたときの支度
  function arrive(o, a) {
    const f = fwd(o.face);
    if (a.k === 'snowman') a.sm = addSnowman(o.x + f.x * 0.9, o.z + f.z * 0.9, o.face + Math.PI);
    else if (a.k === 'guitar') { const g = addProp(a, GUITAR, o.p.inner); g.position.set(0.05, 0.82, 0.27); g.rotation.z = 1.1; }
    else if (a.k === 'coffee') {
      const st = addProp(a, KETTLE); st.position.set(o.x + f.x * 0.85, 0, o.z + f.z * 0.85);
      a.st = { x: st.position.x, z: st.position.z }; a.sub = 'brew'; a.c = 4;
    } else if (a.k === 'sled') {
      a.sled = addProp(a, SLED); a.sub = 'push'; a.c = 0; a.v = 0; o.face = a.f;
    }
    if (a.k === 'cafe') addMug(o, a);
  }
  function addMug(o, a) { const m = addProp(a, MUG, o.p.armR); m.position.set(0, -0.5, 0.1); }

  function updIdle(o, dt) {
    if (!o.act) { o.t -= dt; o.moving = false; if (o.t <= 0) startIdle(o); return; }
    const a = o.act, p = o.p, w = a.with;
    // 二人でやること（おしゃべり・鬼ごっこ・膝枕）は、相手が抜けたら終わり。雪合戦は相手がその場にいればよい
    if (w && (w.state !== 'idle' || (a.k !== 'snowball' && (!w.act || w.act.with !== o)))) { endIdle(o); return; }
    // 輪に入っている人は、主がやめたら散る
    if (a.host && (a.host.state !== 'idle' || a.host.act !== a.hostAct)) { endIdle(o); return; }
    if (a.ph === 'go') {
      a.walk += dt;
      const sp = a.k === 'stroll' || a.k === 'nap' ? 1.5 : a.k === 'warm' || a.k === 'lap' ? 1.8 : 2.4;
      if (moveTo(o, a.tx, a.tz, sp, dt, 0.3)) { a.ph = 'do'; a.t = a.dur; arrive(o, a); }
      else if (a.walk > 18) endIdle(o); // 引っかかったらあきらめる
      return;
    }
    o.moving = false;
    a.t -= dt;
    switch (a.k) {
      case 'stroll':
        o.face += Math.sin(performance.now() * 0.001 + p.phase) * dt * 0.6; // きょろきょろ
        if (a.t <= 0) {
          if (--a.legs <= 0) return endIdle(o);
          const s = freeSpot(2, 10, o.x, o.z);
          a.tx = s.x; a.tz = s.z; a.ph = 'go'; a.walk = 0; a.dur = 1 + R() * 3;
        }
        return;
      case 'warm': faceTo(o, 0, 0, dt); break;
      case 'home':
        if (!a.inside) { a.inside = true; enterDoor(o, a.b); }
        // 夜や寒波の間は、なかなか出てこない
        if (a.t <= 0 && (blizz || isNight()) && R() < 0.8) a.t = 10 + R() * 15;
        break;
      case 'watch': case 'listen': case 'cafe': faceTo(o, a.fx, a.fz, dt); break;
      case 'chat': faceTo(o, w.x, w.z, dt); break;
      case 'lap':
        o.face = angLerp(o.face, a.f, Math.min(1, dt * 8));
        if (a.role === 'lie') { const s = w.act; a.down = s.ph === 'do'; if (!a.down) a.t = Math.max(a.t, 1); } // 相手が座ってから横になる
        break;
      case 'snowman': {
        const s = a.sm;
        if (s && s.k < 1) { s.k = Math.min(1, 0.05 + (1 - a.t / a.dur) * 1.6); faceTo(o, s.m.position.x, s.m.position.z, dt); if (p.swing <= 0 && R() < dt * 2.5) p.swing = 0.28; }
        else if (s && !a.done) { a.done = true; burst(s.m.position.x, s.m.position.z, 0xffffff, 6, 1); }
        break;
      }
      case 'coffee':
        faceTo(o, a.st.x, a.st.z, dt);
        if ((a.puff = (a.puff || 0) - dt) <= 0) { a.puff = 0.5 + R() * 0.4; puffSteam(a.st.x, 0.65, a.st.z); }
        if (a.sub === 'brew' && (a.c -= dt) <= 0) { a.sub = 'drink'; addMug(o, a); }
        break;
      case 'sled': {
        const d = fwd(a.f);
        if (a.sub === 'push') {
          // 助走してから飛び乗る
          o.face = a.f; a.v = Math.min(4.5, a.v + dt * 6); a.c += a.v * dt;
          o.x += d.x * a.v * dt; o.z += d.z * a.v * dt; o.moving = true;
          a.sled.position.set(o.x + d.x * 1.0, 0, o.z + d.z * 1.0); a.sled.rotation.y = a.f;
          if (a.c > 2.2) { a.sub = 'glide'; a.v = 6.5; o.x += d.x * 1.0; o.z += d.z * 1.0; }
        } else if (a.sub === 'glide') {
          a.v = Math.max(0, a.v - dt * 2.2);
          o.x += d.x * a.v * dt; o.z += d.z * a.v * dt; pushOut(o, 0.35);
          a.sled.position.set(o.x, 0, o.z);
          if ((a.sp = (a.sp || 0) - dt) <= 0 && a.v > 1) { a.sp = 0.12; burst(o.x - d.x * 0.6, o.z - d.z * 0.6, 0xffffff, 2, 0.15); }
          if (a.v <= 0) { a.sub = 'back'; a.c = 0.6; }
        } else {
          // そりを引いて、スタート地点へもどる
          if (a.c > 0) { a.c -= dt; break; }
          const there = moveTo(o, a.sx, a.sz, 2.2, dt, 0.3), b = fwd(o.face);
          a.sled.position.set(o.x - b.x * 1.3, 0, o.z - b.z * 1.3); a.sled.rotation.y = o.face;
          if (there) { if (--a.runs <= 0) return endIdle(o); a.sub = 'push'; a.c = 0; a.v = 0; o.face = a.f; }
        }
        return;
      }
      case 'shovel':
        if (p.swing <= 0 && (a.c = (a.c || 0) - dt) <= 0) {
          a.c = 0.8 + R() * 0.4; p.swing = 0.28;
          burst(o.x + Math.sin(o.face) * 0.9, o.z + Math.cos(o.face) * 0.9, 0xffffff, 3, 0.3);
          if (R() < 0.3) o.face += (R() - 0.5) * 1.5;
        }
        break;
      case 'snowball': {
        faceTo(o, w.x, w.z, dt);
        if ((a.cd -= dt) <= 0) {
          if (a.n-- <= 0) return endIdle(o);
          throwBall(o, w); a.cd = 1.1 + R() * 1.2;
        }
        // 投げるあいだ、少しずつ距離をとる
        if (Math.hypot(w.x - o.x, w.z - o.z) < 4) { const d = Math.hypot(o.x - w.x, o.z - w.z) || 1; moveTo(o, o.x + (o.x - w.x) / d, o.z + (o.z - w.z) / d, 2.2, dt, 0); }
        if (a.t <= 0) return endIdle(o);
        return;
      }
      case 'chase': {
        // 鬼ごっこ: 鬼は追いかけ、もう一人は逃げる。つかまえたら交代
        const d = Math.hypot(w.x - o.x, w.z - o.z) || 1;
        if (a.it) {
          moveTo(o, w.x, w.z, 3.9, dt, 0);
          if (d < 0.8 && !(a.cool > 0)) { a.it = false; w.act.it = true; w.act.cool = 1.2; }
        } else {
          let tx = o.x + ((o.x - w.x) / d) * 3, tz = o.z + ((o.z - w.z) / d) * 3;
          const r = Math.hypot(tx, tz), R0 = idleR();
          if (r > R0) { tx = (tx / r) * R0 - (o.z / r) * 3; tz = (tz / r) * R0 + (o.x / r) * 3; } // 端では回りこむ
          moveTo(o, tx, tz, a.cool > 0 ? 1 : 3.5, dt, 0);
        }
        a.cool = (a.cool || 0) - dt;
        if (a.t <= 0) return endIdle(o);
        return;
      }
    }
    if (a.t <= 0) endIdle(o);
  }
  // その場の格好（animPerson のあとで上書きする）
  const sitPose = (p, y = -0.42) => {
    p.inner.position.y = y; p.legL.rotation.x = p.legR.rotation.x = -Math.PI / 2;
    p.armL.rotation.x = p.armR.rotation.x = -0.6;
  };
  const liePose = (p, tilt = 0) => { p.inner.rotation.x = -Math.PI / 2 + tilt; p.inner.position.y = 0.2 + tilt; p.inner.position.z = 0.15; };
  function poseIdle(o) {
    const a = o.act, p = o.p;
    if (!a || a.ph !== 'do') return;
    const t = performance.now() * 0.001 + p.phase;
    switch (a.k) {
      case 'warm': {
        const k = Math.sin(t * 6) * 0.12;
        p.armL.rotation.x = -1.25 + k; p.armR.rotation.x = -1.25 - k; break; // 手をかざす
      }
      case 'chat': // 身ぶり手ぶり、ときどきうなずく
        p.armR.rotation.x = -0.5 - Math.max(0, Math.sin(t * 3)) * 0.6;
        p.inner.rotation.x = Math.max(0, Math.sin(t * 1.7)) * 0.12; break;
      case 'guitar': // 座ってかき鳴らす
        sitPose(p);
        p.armL.rotation.x = -1.35; p.armL.rotation.z = -0.35;
        p.armR.rotation.x = -0.75 + Math.sin(t * 14) * 0.22; p.armR.rotation.z = 0.25;
        p.inner.rotation.z = Math.sin(t * 2.2) * 0.06; break;
      case 'listen':
        if (a.dance) { dance(o, p, t); break; }
        sitPose(p); p.inner.rotation.z = Math.sin(t * 2.2) * 0.1; // 体をゆらして聴く
        if (Math.sin(t * 0.7) > 0.6) { p.armL.rotation.x = p.armR.rotation.x = -1.2; p.armL.rotation.z = -0.25 + Math.abs(Math.sin(t * 9)) * 0.2; p.armR.rotation.z = -p.armL.rotation.z; } // 手拍子
        else p.armL.rotation.z = p.armR.rotation.z = 0;
        break;
      case 'coffee': case 'cafe':
        if (a.k === 'coffee' && a.sub === 'brew') { p.armR.rotation.x = -1.0 + Math.sin(t * 3) * 0.25; p.inner.rotation.x = 0.25; break; } // 湯をわかす
        sitPose(p);
        // ときどきマグを口へ
        p.armR.rotation.x = Math.sin(t * 0.9) > 0.75 ? -2.3 : -0.9; break;
      case 'lap':
        if (a.role === 'sit') { sitPose(p); p.armR.rotation.x = -0.75 + Math.sin(t * 1.6) * 0.12; p.armR.rotation.z = 0.2; p.armL.rotation.x = -0.3; }
        else if (a.down) { liePose(p, 0.13); p.armL.rotation.z = -0.15; p.armR.rotation.z = 0.15; p.legL.rotation.x = Math.sin(t * 0.8) * 0.15; }
        break;
      case 'sled':
        if (a.sub === 'glide') { sitPose(p, -0.22); p.armL.rotation.x = p.armR.rotation.x = -1.4; } // そりにつかまる
        else if (a.sub === 'push') { p.armL.rotation.x = p.armR.rotation.x = -1.3; p.inner.rotation.x = 0.3; }
        else p.armR.rotation.x = 0.4; // ひもを引く
        break;
      case 'dance': dance(o, p, t); break;
      case 'exercise': {
        // ジャンピングジャック
        const k = (Math.sin(t * 6) + 1) / 2;
        p.armL.rotation.z = -k * 2.7; p.armR.rotation.z = k * 2.7;
        p.legL.rotation.z = -k * 0.3; p.legR.rotation.z = k * 0.3;
        p.inner.position.y = Math.abs(Math.cos(t * 6)) * 0.12; break;
      }
      case 'sit': sitPose(p); p.inner.rotation.x = isNight() ? -0.35 : 0; break; // 夜は星を見上げる
      case 'angel': case 'nap': {
        liePose(p);
        const k = a.k === 'angel' ? 0.3 + Math.abs(Math.sin(t * 3)) * 1.2 : 0.15;
        p.armL.rotation.z = -k; p.armR.rotation.z = k;
        p.legL.rotation.z = a.k === 'angel' ? -k * 0.3 : 0; p.legR.rotation.z = -p.legL.rotation.z; break;
      }
    }
  }
  function dance(o, p, t) {
    o.face += 0.05; p.inner.position.y = Math.abs(Math.sin(t * 7)) * 0.25;
    p.armL.rotation.x = -2.6 + Math.sin(t * 7) * 0.5; p.armR.rotation.x = -2.6 - Math.sin(t * 7) * 0.5;
    p.legL.rotation.x = Math.sin(t * 7) * 0.4; p.legR.rotation.x = -Math.sin(t * 7) * 0.4;
  }

  function updPerson(o, dt) {
    const p = o.p;
    if (o.pl && play) return; // 主人公といっしょに飾りで遊んでいる（位置とポーズは updPlay がつける）
    if (o.door) {
      updDoor(o, dt);
      p.g.position.set(o.x, 0, o.z); p.g.rotation.y = o.face;
      animPerson(p, o.moving, dt);
      return;
    }
    if (o.state === 'wild') {
      const d = Math.hypot(player.x - o.x, player.z - o.z);
      o.label.pos.set(o.x, 1.4, o.z); o.label.show = true;
      // 団体を迎える課題の間は、その人数ぶんの寝床をとっておく（通りすがりの生存者で埋まらないように）
      // 課題で迎える団体は、寝床が足りなくても詰め合って受け入れる（課題が進められなくならないように）
      const full = !o.caravan && popRoom() <= 0;
      const fb = o.caravan ? true : !full && freeBeds() - groupReserve() > 0;
      o.label.set(fb ? '🥶 たすけて！' : full ? '🏘️ 村は満員' : '🛏️ 寝床が足りない');
      if (d < 2.3 && fb) {
        // 団体はみんなでついてくる
        const group = o.caravan && !GROUPS[o.caravan].spread ? people.filter((q) => q.caravan === o.caravan && q.state === 'wild') : [o];
        for (const q of o.caravan ? group : group.slice(0, Math.max(1, Math.min(freeBeds(), popRoom())))) {
          q.state = 'follow'; setLying(q.p, false); q.label.kill(); q.label = null;
          scene.remove(q.mound); q.mound = null;
          burst(q.x, q.z, 0xffffff, 10);
        }
        const gn = o.caravan && (GROUPS[o.caravan].name || { caravan: 'キャラバンの人', wreck: '難破船の人', travel: '旅の人' }[o.caravan]);
        const more = o.caravan && S[o.caravan] - following(o.caravan) > 0;
        say(!o.caravan ? '🙌 生存者を見つけた！かまどまで連れて帰ろう' : more ? `🙌 ${gn}を見つけた！ほかの人も探そう` : `🙌 ${gn}${GROUPS[o.caravan].spread ? '' : 'たち'}がみんなそろった！かまどまで連れて帰ろう`); snd.play('found');
      } else if (d < 2.3 && !o.warned) { o.warned = true; say(full ? `🏘️ 村はもう${POP_MAX}人で満員。助けを待つ人たちのぶんもとってある` : freeBeds() > 0 ? '🛏️ 空いた寝床は、助けを待つ人たちのためにとってある' : '🛏️ 寝床が足りない…テントを建てよう'); }
      else if (d > 4) o.warned = false;
    } else if (o.state === 'follow') {
      const d = Math.hypot(player.x - o.x, player.z - o.z);
      if (d > 1.7) go(o, player.x, player.z, 6.2 * bootK(up('boots')), dt, 1.6); else o.moving = false;
      if (Math.hypot(o.x, o.z) < Math.max(9, heatR()) && (lit() || Math.hypot(o.x, o.z) < 7)) {
        o.state = 'idle'; S.pop++; S.rescued++;
        if (o.caravan) { S[o.caravan] = Math.max(0, S[o.caravan] - 1); o.caravan = false; }
        say(`🎉 仲間が増えた！`); snd.play('rescue');
        burst(o.x, o.z, 0xffe27a, 14);
        save(); checkPopGift(2.6);
      }
    } else if (o.state === 'sleep') {
      o.moving = false;
      if (lit()) { o.state = 'idle'; setLying(p, false); tween(0.6, (k) => { p.inner.position.y = Math.sin(k * Math.PI) * 0.6; }); }
    } else if (o.state === 'stun') {
      o.moving = false; o.t -= dt;
      if (o.t <= 0) { setLying(p, false); o.state = ['follow', 'ally', 'home'].includes(o.prev) ? o.prev : o.job ? 'work' : 'idle'; o.task = ''; }
    } else if (o.state === 'ally') {
      updAlly(o, dt);
    } else if (o.state === 'home') {
      // 村へ帰る仲間（道に引っかかったら村へ）
      o.homeT = (o.homeT || 0) + dt;
      if (go(o, 0, 3.2, 6, dt, 1.5) || (zoneOf(o.x, o.z) === 0 && Math.hypot(o.x, o.z) < Math.max(8, heatR() - 2)) || o.homeT > 60) {
        if (o.homeT > 60) { o.x = R() * 4 - 2; o.z = 3 + R() * 3; }
        o.state = 'idle'; o.moving = false; o.homeT = 0;
      }
    } else if (!lit() && S.everLit) {
      // 火が消えた: かまどのそばで震える
      endIdle(o);
      const a = Math.atan2(o.z, o.x);
      if (go(o, Math.cos(a) * 3, Math.sin(a) * 3, 3, dt, 0.4)) { faceTo(o, 0, 0, dt); p.inner.position.x = Math.sin(performance.now() * 0.05) * 0.03; }
    } else if (o.state === 'idle') {
      updIdle(o, dt);
    } else if (o.state === 'work') {
      work(o, dt);
    }
    p.g.position.set(o.x, 0, o.z);
    p.g.rotation.y = o.face;
    animPerson(p, o.moving, dt);
    if (o.state === 'idle') poseIdle(o);
    if (o.cheer > 0) cheerPose(p, o.cheer, o.cheerPh || 0);
    o.carrier.update(dt);
  }

  function pickNode(type, o) {
    let best = null, bd = 1e9;
    for (const n of nodes) {
      if (n.give !== type || n.amt <= 0 || (n.res && n.res !== o) || n.inner !== o.job.pad.inner) continue;
      // まだ道がひらいていない地方の資源は取りに行かない（近くを掘りつくすと、行けない所へ向かってしまう）
      if (n.rg === undefined) n.rg = regAt(n.x, n.z);
      if (n.rg && !regOpen(n.rg)) continue;
      const d = Math.hypot(n.x - o.x, n.z - o.z) + Math.hypot(n.x - o.job.pad.x, n.z - o.job.pad.z) * 0.5;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function work(o, dt) {
    const k = o.job.kind;
    if (JOB_RES[k]) {
      const type = JOB_RES[k], far = !o.job.pad.inner;
      o.carrier.cap = 4 + vtLv('basket');
      // トロッコが直っていれば、採鉄所の仲間は鉄を積み場に降ろす
      const viaCart = k === 'ironmine' && cartLv() > 0;
      if (o.task === 'return') {
        const ok = viaCart ? go(o, CART_DROP.x, CART_DROP.z, 3.6, dt, 0.5) : go(o, PILE[type].x, PILE[type].z + 1.3, far ? (k === 'ironmine' ? 4.4 : 5.2) : 3.6, dt, 0.3);
        if (ok) { o.task = 'drop'; o.t = 0; }
      } else if (o.task === 'drop') {
        o.t -= dt;
        if (viaCart) { const r = cartRoom() ? railAt(CART_DOCK) : CART_DROP; faceTo(o, r.x, r.z, dt); } else faceTo(o, PILE[type].x, PILE[type].z, dt);
        if (o.t <= 0) { const it = o.carrier.take(() => true); if (it) { (viaCart ? toCart : toPile)(it); delivered[o.job.pad.id] = (delivered[o.job.pad.id] || 0) + 1; o.t = 0.12; } else o.task = ''; }
      } else {
        let n = o.node;
        if (!n || n.amt <= 0) {
          if (n) n.res = null;
          n = o.node = pickNode(type, o);
          if (!n) { if (o.carrier.n) o.task = 'return'; else go(o, o.job.pad.x, o.job.pad.z + 2.5, 2.5, dt, 0.5); return; }
          n.res = o;
        }
        if (Math.hypot(n.x - o.x, n.z - o.z) > n.r * n.s + 0.85) { go(o, n.x, n.z, far ? (k === 'ironmine' ? 4.4 : 5.2) : 3.6, dt, n.r * n.s + 0.8); o.t = 0.6; }
        else {
          o.moving = false; faceTo(o, n.x, n.z, dt);
          o.t -= dt;
          if (o.t <= 0) {
            o.t = 1.1 / (1 + 0.15 * vtLv('pick')) / (wishOn('work') ? 1.3 : 1); o.p.swing = 0.28;
            hitNode(n, o.carrier, k);
            if (n.amt <= 0) { n.res = null; o.node = null; }
            if (o.carrier.space() <= 0) { o.task = 'return'; if (o.node) { o.node.res = null; o.node = null; } }
          }
        }
      }
    } else if (k === 'stoker') {
      const pad = o.job.pad;
      if (o.task === 'fetch') {
        const t = o.fetchType;
        if (moveTo(o, PILE[t].x, PILE[t].z - 1.3, 3.4, dt, 0.3)) { o.task = 'load'; o.t = 0; }
      } else if (o.task === 'load') {
        o.t -= dt; faceTo(o, PILE[o.fetchType].x, PILE[o.fetchType].z, dt);
        if (o.t <= 0) {
          o.t = 0.1;
          if (!(o.carrier.n < 6 && takeFromPile(o.fetchType, o.carrier))) o.task = o.carrier.n ? 'deliver' : '';
        }
      } else if (o.task === 'deliver') {
        const a = Math.atan2(o.z, o.x);
        if (moveTo(o, Math.cos(a) * 2.7, Math.sin(a) * 2.7, 3.4, dt, 0.35)) { o.task = 'feed'; o.t = 0; }
      } else if (o.task === 'feed') {
        o.t -= dt; faceTo(o, 0, 0, dt);
        if (o.t <= 0) { o.t = 0.15; if (stokeBudget >= FUEL.coal && !feedFurnace(o.carrier, false)) o.task = ''; } // 補給の速さは火夫小屋の Lv で決まる（STOKE_RATE）
      } else {
        if (o.carrier.n && S.fuel < maxFuel() - 25) o.task = 'deliver';
        else if (o.carrier.n < 6 && S.fuel < maxFuel() - 30 && S.stock.coal + S.stock.wood > 0 && S.built.pile) {
          o.fetchType = S.stock.coal > 0 ? 'coal' : 'wood'; o.task = 'fetch';
        } else moveTo(o, pad.x - 0.8, pad.z + 2.0, 2, dt, 0.4);
      }
    } else if (k === 'watch') {
      // 見張り小屋の護衛: ふだんは小屋の前に立ち、ボスが働き場の仲間を襲う・小屋に近づくと駆けつけて追い払う
      const pad = o.job.pad, lv = padLevel(pad);
      const boss = wolves.find((w) => w.boss && w.bid && BOSSES[w.bid].rg === pad.rg);
      // ボスが仲間を襲った・仲間（働き手）や小屋のそば 20m に来たら出動
      //  一度出動したら、追い払うまで（またはボスが遠くへ行くまで）追いかける
      if (boss && !(boss.scared > 0) && (boss.hitWorker || Math.hypot(boss.x - pad.x, boss.z - pad.z) < 20
        || people.some((q) => q.job && q.job.kind !== 'watch' && (q.state === 'work' || q.state === 'stun') && Math.hypot(q.x - boss.x, q.z - boss.z) < 20))) o.alarmT = 15;
      else o.alarmT = (o.alarmT || 0) - dt;
      const alarm = boss && !(boss.scared > 0) && o.alarmT > 0;
      if (alarm) {
        if (Math.hypot(boss.x - o.x, boss.z - o.z) > 3.2) go(o, boss.x, boss.z, 5.6, dt, 3);
        else {
          boss.scared = WATCH_SCARE[lv] || WATCH_SCARE[1]; boss.hitWorker = false;
          o.p.swing = 0.28; faceTo(o, boss.x, boss.z, dt);
          burst(boss.x, boss.z, 0xffe27a, 12, 1.2); sAt('hit', boss.x, boss.z, 0.8);
          if (Math.hypot(player.x - boss.x, player.z - boss.z) < 30) say(`🛡️ 見張りの仲間が${boss.name}を追い払った！`, 3);
        }
      } else go(o, pad.x + (o.job.i - 1) * 1.3, pad.z + 2.3, 2.5, dt, 0.4);
    } else if (k === 'hunter') {
      if (o.task === 'out') {
        // 狩り場の目印に見張り台や岩があって着けないときも、しばらく歩いたらそこで狩りを始める（9章ごろ見張り台が盆地の縁まで来て、狩人が立ち往生していた）
        o.outT = (o.outT || 0) + dt;
        if (moveTo(o, o.tx, o.tz, 3.8, dt, 0.5) || o.outT > 30) { o.task = 'away'; o.t = 14; o.g.visible = false; }
      } else if (o.task === 'away') {
        o.t -= dt;
        if (o.t <= 0) {
          o.g.visible = true; o.task = 'home';
          const n = 2 + padLevel(o.job.pad);
          for (let i = 0; i < n; i++) o.carrier.add('meat');
          dbgAdd('gain', 'hunter', 'meat', n);
        }
      } else if (o.task === 'home') {
        if (!S.built.pile) { if (moveTo(o, o.job.pad.x, o.job.pad.z + 2, 3.8, dt, 0.5)) o.task = 'wait'; }
        else if (moveTo(o, PILE.meat.x, PILE.meat.z + 1.3, 3.8, dt, 0.3)) { o.task = 'drop'; o.t = 0; }
      } else if (o.task === 'drop') {
        o.t -= dt;
        if (o.t <= 0) { const it = o.carrier.take(() => true); if (it) { toPile(it); o.t = 0.12; } else o.task = ''; }
      } else if (o.task === 'wait') {
        if (S.built.pile) o.task = 'home';
      } else {
        const a = Math.PI * (0.5 + R()), r = WORLD_R - 3;
        o.tx = Math.cos(a) * r; o.tz = Math.sin(a) * r; o.task = 'out'; o.outT = 0;
      }
    }
  }
  function stunPerson(o) {
    if (o.state === 'stun') return;
    for (const it of o.carrier.items) dbgAdd('spend', 'lost_worker', it.type); // オオカミに倒された働き手が落とした荷
    o.carrier.clear();
    if (o.node) { o.node.res = null; o.node = null; }
    o.g.visible = true;
    o.prev = o.state;
    o.state = 'stun'; o.t = o.prev === 'ally' ? Math.max(2, 5 - 0.3 * allyLv()) : 6; o.task = ''; // 仲間は修行するほど早く起きる
    setLying(o.p, true);
  }

  // =====================================================================
  // 仲間との共闘と修行
  // =====================================================================
  const allyOpen = () => S.q >= CH3;
  const allyLv = () => Math.min(TRAIN.length, S.ally.lv || 0);
  const allyMax = () => ALLY_N[allyLv()];
  const allies = () => people.filter((o) => o.state === 'ally' || (o.state === 'stun' && o.prev === 'ally'));
  // 村の暇な住人を、連れていける人数まで呼ぶ（村の中でだけ呼べる）
  function callAllies() {
    if (!allyOpen()) return 0;
    if (zoneOf(player.x, player.z) !== 0) { say('🤝 仲間は村の中で呼べる'); return 0; }
    const want = allyMax() - allies().length;
    if (want <= 0) { say(`🤝 いまは ${allyMax()}人まで連れていける（修行で増える）`); return 0; }
    const free = people.filter((o) => o.state === 'idle' && !o.job && o.p)
      .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z)).slice(0, want);
    if (!free.length) { say('🤝 手のあいている住人がいない…'); return 0; }
    for (const o of free) {
      if (o.door) { const c = doorOut(o.door.b); o.x = c.x; o.z = c.z; o.door = null; o.g.scale.setScalar(1); } // 家の中・戸口にいた人は外へ
      endIdle(o); o.state = 'ally'; o.task = ''; o.atk = 0; o.g.visible = true; burst(o.x, o.z, 0xffe27a, 8);
    }
    say(`🤝 ${free.length}人の仲間がついてきた！（${allies().length}/${allyMax()}人）`); snd.play('found');
    return free.length;
  }
  function dismissAllies() {
    const a = allies();
    for (const o of a) { if (o.state === 'stun') o.prev = 'home'; else { o.state = 'home'; o.homeT = 0; } o.cheer = 0; }
    if (a.length) say('🏠 仲間は村へ帰っていった');
    return a.length;
  }
  function updAlly(o, dt) {
    o.atk = (o.atk || 0) - dt;
    // 遠くに離れたら（犬ぞり・倒れて村で目覚めたとき）すぐそばへ駆けつける
    if (Math.hypot(player.x - o.x, player.z - o.z) > 30) {
      const a = R() * TAU; o.x = player.x + Math.cos(a) * 2; o.z = player.z + Math.sin(a) * 2;
      burst(o.x, o.z, 0xffffff, 8);
    }
    if (o.cheer > 0) { o.cheer -= dt; o.moving = false; faceTo(o, player.x, player.z, dt); return; }
    // プレイヤーの近くの魔物と戦う（ボスを優先）
    let tgt = null, bd = 1e9;
    for (const w of wolves) {
      if (Math.hypot(w.x - player.x, w.z - player.z) > 14) continue;
      const d = Math.hypot(w.x - o.x, w.z - o.z) - (w.bid ? 8 : 0);
      if (d < bd) { bd = d; tgt = w; }
    }
    if (tgt) {
      const reach = 1.4 + (tgt.rad || (tgt.boss ? 1.3 : 0)), d = Math.hypot(tgt.x - o.x, tgt.z - o.z);
      if (d > reach) go(o, tgt.x, tgt.z, 6.6, dt, reach - 0.1);
      else {
        o.moving = false; faceTo(o, tgt.x, tgt.z, dt);
        if (o.atk <= 0) { o.atk = 0.9; o.p.swing = 0.28; hurtWolf(tgt, allyDmg(allyLv()), o.x, o.z, false, true); }
      }
      return;
    }
    // プレイヤーのうしろに扇形に並んでついていく
    const team = allies(), i = team.indexOf(o), n = team.length;
    const a = player.face + Math.PI + (i - (n - 1) / 2) * 0.6, r = 2.0 + (i % 2) * 0.6;
    const tx = player.x + Math.sin(a) * r, tz = player.z + Math.cos(a) * r;
    if (Math.hypot(tx - o.x, tz - o.z) > 0.5) go(o, tx, tz, (riding ? 17 : 6.4 * bootK(up('boots'))), dt, 0.3);
    else { o.moving = false; faceTo(o, player.x + Math.sin(player.face) * 6, player.z + Math.cos(player.face) * 6, dt); }
  }
  // ばんざいして跳ねる
  function cheerPose(p, t, ph) {
    const k = performance.now() / 1000;
    p.inner.position.y = Math.abs(Math.sin(k * 6 + ph)) * 0.5;
    p.armL.rotation.x = p.armR.rotation.x = -2.7;
    p.armL.rotation.z = -0.3 - Math.sin(k * 9 + ph) * 0.25; p.armR.rotation.z = -p.armL.rotation.z;
    p.legL.rotation.x = p.legR.rotation.x = 0;
    if (t <= 0.05) p.armL.rotation.z = p.armR.rotation.z = 0;
  }
  // ボスをたおしたら、プレイヤーも仲間もみんなで喜ぶ（花火・ばんざい）
  function celebrate(x, z, secs = 5) {
    const team = allies();
    for (const o of team) { if (o.state === 'stun') o.t = 0; o.cheer = secs; o.cheerPh = R() * TAU; }
    player.cheer = secs;
    for (let i = 0; i < 6; i++) wait(0.3 + i * 0.5, () => firework(x + (R() - 0.5) * 12, z + (R() - 0.5) * 12, FW_COL[Math.floor(R() * FW_COL.length)]));
    snd.play('rescue');
  }
  function updCheer(dt) {
    if (player.cheer > 0) { player.cheer -= dt; if (!player.moving) cheerPose(pl, player.cheer, 0); else if (player.cheer <= 0.05) cheerPose(pl, 0, 0); }
  }
  // 修行: いまの修行の条件を満たしている間、進みがたまる
  const curTrain = () => { const T = TRAIN[allyLv()]; return T && chOf(S.q) >= T.ch ? T : null; };
  const nearAllies = () => allies().filter((o) => o.state === 'ally' && Math.hypot(o.x - player.x, o.z - player.z) < 9);
  let trainPos = null, trainOn = false;
  function trainAdd(v) {
    const T = curTrain();
    if (!T) return;
    S.ally.p = (S.ally.p || 0) + v;
    if (S.ally.p < T.n) return;
    S.ally.lv = allyLv() + 1; S.ally.p = 0;
    const lv = allyLv(), more = ALLY_N[lv] > ALLY_N[lv - 1];
    say(`💪 修行をやりとげた！仲間の力が Lv${lv} に（攻撃 ${allyDmg(lv).toFixed(0)}${more ? `・連れていける仲間 ${ALLY_N[lv]}人` : ''}）`, 4.5);
    snd.play('level');
    for (const o of allies()) { burst(o.x, o.z, 0xffe27a, 10); if (o.state === 'ally') { o.cheer = 2.5; o.cheerPh = R() * TAU; } }
    player.cheer = 2.5;
    save();
  }
  function updTrain(dt, night) {
    const T = curTrain();
    const near = T ? nearAllies() : [];
    trainOn = false;
    if (!T || !near.length) { trainPos = null; return; }
    const inR = (q, A, r) => Math.hypot(q.x - A.x, q.z - A.z) < r;
    let add = 0;
    if (T.k === 'bath') { if (inR(player, AREAS.spring, SPRING_R + 1) && near.some((o) => inR(o, AREAS.spring, SPRING_R + 1))) add = dt; }
    else if (T.k === 'fall') { if (inR(player, AREAS.falls, FALLS_R) && near.some((o) => inR(o, AREAS.falls, FALLS_R + 2))) add = dt; }
    else if (T.k === 'fire') { if (night && lit() && Math.hypot(player.x, player.z) < 7) add = dt; }
    else if (T.k === 'run') {
      if (zoneOf(player.x, player.z) === 2 && trainPos) add = Math.min(riding ? 4 : 2, Math.hypot(player.x - trainPos.x, player.z - trainPos.z));
      trainPos = { x: player.x, z: player.z };
    }
    if (add > 0) { trainOn = true; trainAdd(add); }
  }

  // =====================================================================
  // 採取
  // =====================================================================
  function hitNode(n, carrier, src = 'player') {
    n.amt--; n.shake = 0.25;
    dbgAdd('gain', src, n.give);
    sAt(n.type === 'wood' ? 'chop' : n.type === 'fish' ? 'pick' : 'mine', n.x, n.z, carrier === player.carrier ? 1 : 0.5);
    carrier.add(n.give, new V3(n.x, n.type === 'wood' ? 1.3 : n.type === 'fish' ? 0.5 : 0.9, n.z));
    if (carrier === player.carrier) S.me.got[n.give] = (S.me.got[n.give] || 0) + 1;
    if (n.amt <= 0) deplete(n);
  }
  function nodeInReach(o, reach) {
    let best = null, bd = 1e9;
    for (const n of nodes) {
      if (n.amt <= 0) continue;
      const d = Math.hypot(n.x - o.x, n.z - o.z) - n.r * n.s;
      if (d < reach && d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function nearestNode(type, o, any = false) {
    let best = null, bd = 1e9;
    for (const n of nodes) {
      if (n.type !== type || n.amt <= 0 || (!any && n.inner !== Math.hypot(o.x, o.z) < WORLD_R + 7)) continue;
      const d = Math.hypot(n.x - o.x, n.z - o.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  // =====================================================================
  // オオカミ
  // =====================================================================
  const wolves = [];
  let wolfT = 3;
  const wolvesOn = () => S.q >= 11;
  // kind: 'den'=村を囲む（従来）/ 'wild'=雪原でプレイヤーを狙う / 'boss'=大狼 / 'bear'=海岸の白熊
  // 地方のボス（昼も夜も縄張りをうろつく）。q=出てくるクエスト番号, hp=体力（たおすたびに hpK ずつ増える）
  // sz = 見た目の大きさ（いちばん長い辺の m）。後の章のボスほど大きく、体力も多い（仲間と修行して倒す）
  const BOSSES = {
    bear: { name: '🐻‍❄️ 白熊', home: BEAR_HOME, rg: 'coast', q: BEAR_Q, hp: 250, hpK: 50, sz: 3.6, drop: 'crystal', make: () => makeBear() },
    boar: { name: '🐗 溶岩の大猪', home: W(REG.volcano, 12, 2), rg: 'volcano', q: CH[4] + 9, hp: 600, hpK: 60, sz: 4.4, drop: 'obsidian', speed: 4.7, make: () => makeBear({ color: 0x3a2e2a, tusks: true, eye: 0xff6a2a, mane: 0x5a3a2a, scale: 1.6 }) },
    elk: { name: '🦌 森の主・大ヘラジカ', home: W(REG.forest, 14, -6), rg: 'forest', q: CH[5] + 9, hp: 850, hpK: 80, sz: 5.3, drop: 'wood', speed: 5.4, make: makeElk },
    golem: { name: '🗿 氷のゴーレム', home: W(REG.ruins, 6, 4), rg: 'ruins', q: CH[6] + 9, hp: 1100, hpK: 100, sz: 6.2, drop: 'gear', speed: 3.4, cd: 2, make: () => makeGiant({ color: 0xa9d8ec, rock: true, scale: 2.6, eye: 0x4ad8ff }) },
    fox: { name: '🦊 オーロラの白狐', home: W(REG.aurora, 10, -4), rg: 'aurora', q: CH[7] + 9, hp: 1700, hpK: 150, sz: 7.0, drop: 'star', speed: 6.2, cd: 1.1, make: () => makeWolf(false, { color: 0xfafcff, scale: 1.9, tail: true }) },
    yeti: { name: '❄️ 雪男', home: W(REG.yeti, 16, -4), rg: 'yeti', q: CH[8] + 9, hp: 2100, hpK: 200, sz: 7.4, drop: 'star', speed: 4.6, make: () => makeGiant({ color: 0xf3f6fa, scale: 2.5, face: 0x8a9aa8 }) },
    warden: { name: '⚙️ 鋼の番人', home: W(REG.city, 4, 12), rg: 'city', q: CH[9] + 9, hp: 2600, hpK: 250, sz: 8.1, drop: 'gear', speed: 3.8, make: () => makeGiant({ color: 0x6d7584, scale: 2.6, eye: 0xff5a3a, face: 0x2c3038 }) },
    king: { name: '👑 冬の王', home: W(REG.tower, 10, -10), rg: 'tower', q: REG_BOSS_Q(10), hp: 3300, hpK: 300, sz: 9.0, drop: 'star', speed: 5, cd: 1.2, summon: true, make: makeKing },
  };
  function spawnWolf(kind = 'den', px, pz) {
    if (BOSSES[kind]) {
      const B = BOSSES[kind], w = B.make(), hp = B.hp + (S['k_' + kind] || 0) * B.hpK, { x, z } = B.home;
      // 見た目の大きさを sz にそろえる（モデルごとの元の大きさは1度だけ測る）
      if (!B.box) { const b = new THREE.Box3().setFromObject(w.g), v = b.getSize(new V3()); B.box = { l: Math.max(v.x, v.y, v.z), w: Math.max(v.x, v.z), h: v.y }; }
      const sc = B.sz / B.box.l;
      w.g.scale.setScalar(sc); w.labelY = B.box.h * sc + 0.7;
      const o = { w, kind: 'beast', bid: kind, boss: true, name: B.name, x, z, face: 0, hp, hp0: hp, atk: 0, flash: 0, ang: 0, moving: false, home: { x, z }, rad: (B.box.w / 2) * sc * 0.75 };
      w.g.position.set(x, 0, z); scene.add(w.g); wolves.push(o);
      return o;
    }
    const boss = kind === 'boss', w = makeWolf(boss);
    let a = R() * TAU, x = Math.cos(a) * (WORLD_R - 1), z = Math.sin(a) * (WORLD_R - 1);
    if (kind === 'wild') {
      for (let k = 0; k < 12; k++) {
        a = R() * TAU; x = player.x + Math.cos(a) * 22; z = player.z + Math.sin(a) * 22;
        if (zoneOf(x, z) === 2 && Math.hypot(x, z) < OUTER_R) break;
      }
      if (px != null) { x = px + (R() - 0.5) * 4; z = pz + (R() - 0.5) * 4; }
    } else if (boss) { x = AREAS.den.x; z = AREAS.den.z; }
    const hp = boss ? 45 + S.bossKills * 20 : (4 + S.day * 0.4) * (kind === 'wild' ? 1.3 : 1);
    const o = { w, kind, boss, name: '🐺 白い大狼', x, z, face: a + Math.PI, hp, hp0: hp, atk: 0, flash: 0, ang: a, moving: false, home: boss ? { x, z } : null };
    w.g.position.set(x, 0, z);
    scene.add(w.g);
    wolves.push(o);
    if (boss) { snd.play('howl', 1); }
    else if (R() < 0.35) snd.play('howl', 0.45);
    return o;
  }
  // かまど・ストーブ・前哨キャンプ・温泉のそば
  function inHeat(x, z) { return heatAt(x, z) > 0; }
  // 0: 寒い / 1: かまど以外の暖かい所（いつでも全開）/ 2: かまどの円の中だけ（火の強さで弱まる）
  function heatAt(x, z) {
    if (Math.hypot(x - AREAS.spring.x, z - AREAS.spring.z) < SPRING_R + 1) return 1;
    for (const p of warmPads) { const r = warmR(p); if (r && Math.hypot(x - p.x, z - p.z) < r) return 1; }
    for (const L of lavaPools) if (Math.hypot(x - L.x, z - L.z) < L.r + 3.5) return 1;
    if (!lit()) return 0;
    for (const p of pads) if (p.kind === 'heater' && S.built[p.id] && Math.hypot(x - p.x, z - p.z) < 5) return 1;
    const r = heat.cur;
    if (x * x + z * z < r * r) return 2;
    return 0;
  }
  function removeWolf(o) { scene.remove(o.w.g); o.w.mat.dispose(); wolves.splice(wolves.indexOf(o), 1); if (o.label) o.label.kill(); }
  function hurtWolf(o, dmg, fx, fz, mine = false, byAlly = false) {
    o.hp -= dmg; o.flash = 0.15;
    sAt('hit', o.x, o.z);
    const dx = o.x - fx, dz = o.z - fz, d = Math.hypot(dx, dz) || 1, kb = o.boss ? 0.25 : 0.9;
    o.x += (dx / d) * kb; o.z += (dz / d) * kb;
    if (o.hp <= 0) {
      removeWolf(o);
      const king = o.bid === 'king';
      if (!king) for (let i = 0; i < (o.boss ? 10 : 2); i++) dropItem('meat', o.x, o.z);
      if (o.kind === 'beast') {
        for (let i = 0; i < 10; i++) dropItem(BOSSES[o.bid].drop, o.x, o.z);
        S['k_' + o.bid] = (S['k_' + o.bid] || 0) + 1; S['d_' + o.bid] = S.day;
        say(`🏆 ${o.name.split(' ')[1]}をたおした！${AREAS[BOSSES[o.bid].rg].name}に静けさが戻った`, 4.5); snd.play('level');
        burst(o.x, o.z, 0xffe27a, 30, 1.5);
        save();
      } else if (o.boss) {
        for (let i = 0; i < 8; i++) dropItem('iron', o.x, o.z);
        S.bossKills++; S.bossDay = S.day;
        say('🏆 白い大狼をたおした！雪原に静けさが戻った', 4.5); snd.play('level');
        burst(o.x, o.z, 0xffe27a, 30, 1.5);
        save();
      }
      S.kills++;
      if (mine) { if (o.boss) S.me.boss++; else S.me.kills++; }
      if (king) kingAt = { x: o.x, z: o.z, face: o.face }; // 冬の王は、喜ぶかわりに元の姿へ戻って打ち明ける場面へ
      else if (o.boss) celebrate(o.x, o.z);
      // 修行「オオカミをたおす」: 仲間が倒した分は、プレイヤーから離れていても数える
      else if (curTrain()?.k === 'wolf' && (byAlly || nearAllies().length)) trainAdd(1);
      sAt('yelp', o.x, o.z);
      burst(o.x, o.z, 0xdfe6f0, 10);
    }
  }
  function updWolves(dt, night) {
    for (const o of [...wolves]) {
      let moving = true;
      const pd = Math.hypot(o.x - player.x, o.z - player.z);
      if (o.kind === 'wild' && (pd > 48 || (!night && !o.ice && pd > 26))) { removeWolf(o); continue; }
      if (o.kind === 'boss' && !night) { burst(o.x, o.z, 0xffffff, 14, 1); removeWolf(o); continue; } // 朝には吹雪に消える
      if (o.kind === 'beast') {
        // 地方のボス: 昼も夜も縄張りをうろつき、入ってきた者を襲う（火のそばには来ない）
        const B = BOSSES[o.bid];
        // 見張り小屋の護衛に追い払われている間は、働き場の仲間を襲わない（護衛自身はいつも襲わない）
        if (o.scared > 0) o.scared -= dt;
        let tgt = null, bd = 15;
        for (const c of [player, ...people.filter((p) => ((p.state === 'work' && !(o.scared > 0) && p.job.kind !== 'watch') || p.state === 'follow' || p.state === 'ally') && p.g.visible)]) {
          if ((c === player && (player.down || chSafe > 0)) || inHeat(c.x, c.z) || Math.hypot(c.x - o.home.x, c.z - o.home.z) > 26) continue;
          const d = Math.hypot(c.x - o.x, c.z - o.z);
          if (d < bd) { bd = d; tgt = c; }
        }
        o.hitWorker = !!tgt && tgt !== player && tgt.state === 'work';
        o.atk -= dt;
        const reach = 1.3 + o.rad; // 大きいボスほど遠くまで届く
        if (tgt && bd > reach) moveTo(o, tgt.x, tgt.z, B.speed || 4.3, dt, reach - 0.05);
        else if (tgt) {
          moving = false; faceTo(o, tgt.x, tgt.z, dt);
          if (o.atk <= 0) {
            o.atk = B.cd || 1.6;
            if (tgt === player) { player.hp -= 1; player.hurt = 0.3; ui.hit++; snd.play('hurt'); } else stunPerson(tgt);
            // 冬の王は手下のオオカミを呼ぶ
            if (B.summon && R() < 0.3 && wolves.filter((w) => w.kind === 'wild').length < 6) { snd.play('howl', 0.8); spawnWolf('wild', o.x, o.z).ice = true; }
          }
        } else {
          o.ang += dt * 0.2;
          moveTo(o, o.home.x + Math.cos(o.ang) * 6, o.home.z + Math.sin(o.ang) * 6, 1.8, dt, 0.5);
        }
        if (!o.growl && pd < 18) {
          o.growl = true; snd.play('howl', 0.7);
          if (allyOpen() && !allies().length) allyHint = true; // 🤝 ボタンを光らせて、呼び方を示す
          say(allyOpen() && !allies().length ? `${o.name}だ！ひとりでは手ごわい。村で 🤝 から仲間を呼ぼう` : `${o.name}だ！火のそばまで逃げれば追ってこない`, 3.5);
        }
        else if (pd > 30) o.growl = false;
      } else if (!night && o.kind === 'wild' && !o.ice) {
        // 朝になったら雪原の奥へ去る
        const dx = o.x - player.x, dz = o.z - player.z;
        moveTo(o, o.x + dx, o.z + dz, 5, dt, 0.5);
      } else if (!night) {
        // 朝になったら逃げる
        const a = Math.atan2(o.z, o.x);
        moveTo(o, Math.cos(a) * (WORLD_R + 5), Math.sin(a) * (WORLD_R + 5), 5, dt, 0.5);
        if (Math.hypot(o.x, o.z) > WORLD_R - 0.5) { removeWolf(o); continue; }
      } else {
        let tgt = null, bd = o.boss ? 15 : 18;
        const cands = [player, ...people.filter((p) => (p.state === 'work' || p.state === 'follow' || p.state === 'ally') && p.g.visible)];
        for (const c of cands) {
          if (c === player && (player.down || chSafe > 0)) continue;
          if (inHeat(c.x, c.z)) continue;
          const d = Math.hypot(c.x - o.x, c.z - o.z);
          if (d < bd) { bd = d; tgt = c; }
        }
        // 大狼は巣から離れすぎない
        if (o.boss && tgt && Math.hypot(tgt.x - o.home.x, tgt.z - o.home.z) > 30) tgt = null;
        o.atk -= dt;
        const reach = o.boss ? 2.4 : 1.25;
        if (tgt) {
          if (bd > reach) moveTo(o, tgt.x, tgt.z, o.boss ? 4.8 : 4.4, dt, reach - 0.05);
          else {
            moving = false; faceTo(o, tgt.x, tgt.z, dt);
            if (o.atk <= 0) {
              o.atk = o.boss ? 1.4 : 1.1;
              if (tgt === player) { player.hp -= 1; player.hurt = 0.3; ui.hit++; snd.play('hurt'); }
              else stunPerson(tgt);
              // 大狼はときどき遠吠えで手下を呼ぶ
              if (o.boss && R() < 0.25 && wolves.length < 8) { snd.play('howl', 0.8); spawnWolf('wild'); }
            }
          }
        } else if (o.boss) {
          o.ang += dt * 0.25;
          moveTo(o, o.home.x + Math.cos(o.ang) * 7, o.home.z + Math.sin(o.ang) * 7, 2.4, dt, 0.5);
        } else if (o.kind === 'wild') {
          o.ang += dt * 0.3;
          moveTo(o, player.x + Math.cos(o.ang) * 11, player.z + Math.sin(o.ang) * 11, 3, dt, 0.5);
        } else {
          o.ang += dt * 0.12;
          const r = (lit() ? heat.cur : 6) + 4;
          moveTo(o, Math.cos(o.ang) * r, Math.sin(o.ang) * r, 2.6, dt, 0.5);
        }
        // 火を怖がって暖かい範囲には入らない
        if (lit() && o.kind === 'den') {
          const r = Math.hypot(o.x, o.z), lim = heat.cur + 0.6;
          if (r < lim) { o.x *= lim / r; o.z *= lim / r; }
        }
      }
      const w = o.w;
      w.g.position.set(o.x, 0, o.z); w.g.rotation.y = o.face;
      if (moving && o.moving !== false) w.phase += dt * 13;
      w.legs.forEach((l, i) => { l.rotation.x = Math.sin(w.phase + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.6 : 0)) * 0.6; });
      o.flash = Math.max(0, o.flash - dt);
      if (o.flash > 0) w.mat.emissive.setRGB(0.8, 0, 0); else if (o.kind === 'boss') w.mat.emissive.setRGB(0.22, 0.27, 0.36); else if (w.emi) w.mat.emissive.setRGB(...w.emi); else w.mat.emissive.setRGB(0, 0, 0);
      w.tick?.(dt);
      if (o.boss) {
        if (!o.label) o.label = mkLabel('boss');
        o.label.pos.set(o.x, w.labelY || 3.6, o.z); o.label.show = pd < 30;
        o.label.set(`${o.name}<i><s style="width:${Math.max(0, (o.hp / o.hp0) * 100).toFixed(0)}%"></s></i>`);
      }
    }
  }
  // 見張り台の矢
  const arrowGeo = Box(0.05, 0.05, 0.7);
  const arrowMat = lam(0x5a3d26);
  function updTowers(dt) {
    for (const p of pads) {
      if (p.kind !== 'tower' || !S.built[p.id]) continue;
      p.cd = (p.cd || 0) - dt;
      if (p.cd > 0) continue;
      let tgt = null, bd = 17;
      for (const w of wolves) { const d = Math.hypot(w.x - p.x, w.z - p.z); if (d < bd) { bd = d; tgt = w; } }
      if (!tgt) continue;
      p.cd = 1.1;
      const m = new THREE.Mesh(arrowGeo, arrowMat);
      const from = new V3(p.x, 3.8, p.z);
      sAt('arrow', p.x, p.z, 0.7);
      m.lookAt(tgt.x - p.x, 0, tgt.z - p.z);
      fly(m, from, () => new V3(tgt.x, 0.7, tgt.z), 0.3, () => { scene.remove(m); if (wolves.includes(tgt)) hurtWolf(tgt, 2, p.x, p.z); }, 0.8);
    }
  }

  // =====================================================================
  // 第6〜10章の章ごとの遊び（クエストの数は変えずに中身だけ差しかえ。CH[] はセーブの番号なので数は同じ）
  //  6章 砦: 散らばった部品を探す / 7章 高原: 夜だけ現れる光の道 / 8章 山: 吹雪の山道にのろしを灯す
  //  9章 都: たいまつで凍った扉をとかす / 10章 塔: ただよう灯のかけらを集めて台座へ
  // 寄り道の出来事（第6章〜）: 凍えた小さな動物を村へ連れ帰る / オーロラの夜は星が降ってくる
  // =====================================================================
  const Q6 = CH[6] + 7, Q7 = CH[7] + 3, Q8 = CH[8] + 6, Q9 = CH[9] + 6, Q10 = CH[10] + 7;
  const glowM = (c, op = 0.5) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
  const beamGeo = new THREE.CylinderGeometry(0.3, 0.55, 7, 10, 1, true).translate(0, 3.5, 0);
  // 置き場所: 木の実・岩・建物に重ならないよう、近くの空いた所へずらす
  function clearSpot(q, r = 1.2) {
    for (let k = 0; k < 40; k++) {
      const a = k * 2.4, d = k * 0.45, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d;
      if (colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + r) && pads.every((p) => Math.hypot(p.x - x, p.z - z) > 3.2)) return { x, z };
    }
    return { x: q.x, z: q.z };
  }
  const flameGeo = Cone(0.32, 0.9, 7).translate(0, 0.45, 0);
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.95 });
  const mkFlame = (s = 1) => { const m = new THREE.Mesh(flameGeo, flameM); m.scale.setScalar(s); return m; };
  const flick = (m, t, s = 1, k = 0) => { m.scale.set(s * (0.9 + Math.sin(t * 13 + k) * 0.1), s * (0.85 + Math.sin(t * 17 + k * 2) * 0.2), s * (0.9 + Math.cos(t * 11 + k) * 0.1)); };
  const qOn = (q) => S.q === q;
  // 集め終わったら名所の1段目を資材なしで完成させる（途中まで置いた資材は資材置き場へ返す）
  function lmDone(id) {
    const p = padById[id];
    if (!p) return;
    while ((S.built[id] || 0) < LM_FREE_LV[id]) {
      const pd = S.paid[id];
      if (pd) for (const t of TYPES) if (pd[t]) S.stock[t] = (S.stock[t] || 0) + pd[t];
      completePad(p);
    }
  }

  // ---- 第6章: 砦に散らばった暖房機関の部品（近づくと拾う。光の柱で遠くから見える） ----
  const PARTS6 = [[-16, -18], [20, -12], [-4, 22], [18, 16], [-22, 8]].map(([f, s2]) => W(REG.ruins, f, s2));
  const parts6 = PARTS6.map((q0) => {
    const q = clearSpot(q0), g = new THREE.Group();
    g.add(meshOf(merged([
      part(Box(0.9, 0.5, 0.7), WOOD, [0, 0.25, 0], [0, 0.4, 0]),
      part(Cyl(0.34, 0.34, 0.12, 10), 0xb9c2cc, [0, 0.62, 0], [Math.PI / 2, 0, 0.3]),
      ...[0, 1, 2, 3].map((i) => part(Box(0.12, 0.84, 0.1), 0xb9c2cc, [0, 0.62, 0], [Math.PI / 2, 0, (i / 4) * Math.PI])),
      part(Cyl(0.1, 0.1, 0.16, 8), 0x6d7584, [0, 0.62, 0], [Math.PI / 2, 0, 0]),
    ])));
    const beam = new THREE.Mesh(beamGeo, glowM(0xffd27a, 0.35)); g.add(beam);
    g.position.set(q.x, 0, q.z); g.visible = false; scene.add(g);
    return { ...q, g, beam };
  });
  function updParts6(t) {
    const on = regOpen(REG.ruins) && S.q >= CH[6] + 1 && S.q <= Q6;
    parts6.forEach((p, i) => {
      const has = S.parts6.includes(i);
      p.g.visible = on && !has;
      if (!p.g.visible) return;
      p.g.children[0].rotation.y = Math.sin(t * 1.5 + i) * 0.2;
      p.beam.material.opacity = 0.25 + Math.sin(t * 3 + i) * 0.1;
      if (Math.hypot(player.x - p.x, player.z - p.z) < 1.9) {
        S.parts6.push(i); burst(p.x, p.z, 0xffd27a, 16, 0.8); snd.play('found');
        if (S.parts6.length >= PARTS6.length) lmDone('engine');
        else say(`⚙️ 部品 ${S.parts6.length}/${PARTS6.length}`, 2.5);
        save();
      }
    });
  }

  // ---- 第7章: 夜だけ現れる光の道（キャンプから星の泉まで）。泉に着くと星のかけらがあふれる ----
  const POOL7 = clearSpot(W(REG.aurora, -6, 22), 2.2);
  const PATH7 = (() => {
    const a = W(REG.aurora, -20, -7), out = [], n = 16;
    for (let i = 0; i <= n; i++) {
      const k = i / n, sw = Math.sin(k * Math.PI * 2) * 6; // ゆるく蛇行する
      const x = a.x + (POOL7.x - a.x) * k, z = a.z + (POOL7.z - a.z) * k, dx = POOL7.x - a.x, dz = POOL7.z - a.z, L = Math.hypot(dx, dz) || 1;
      out.push({ x: x - (dz / L) * sw * (1 - k), z: z + (dx / L) * sw * (1 - k) });
    }
    return out;
  })();
  // 道しるべ: 雪に埋もれた光の石（地面の光の輪＋浮かぶ玉）。踏むと強く灯って音が鳴る
  const Oct7Geo = new THREE.OctahedronGeometry(0.12);
  const starM7 = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false }); // 昼の雪の上でも見える（加算合成にしない）
  const stone7Geo = new THREE.RingGeometry(0.35, 0.8, 20).rotateX(-Math.PI / 2), orb7Geo = Sph(0.3, 10, 8);
  const path7 = PATH7.map((q) => {
    const g = new THREE.Group(), ring = new THREE.Mesh(stone7Geo, glowM(0x7affd0, 0)), orb = new THREE.Mesh(orb7Geo, glowM(0xc8fff0, 0));
    const col = new THREE.Mesh(beamGeo, glowM(0x7affd0, 0)); col.scale.set(0.9, 0.3, 0.9);
    ring.position.y = 0.05; g.add(ring, orb, col);
    g.position.set(q.x, 0, q.z); g.visible = false; scene.add(g);
    return { g, ring, orb, col, lit: 0 };
  });
  const pool7 = new THREE.Group();
  {
    const water = new THREE.Mesh(new THREE.CircleGeometry(2, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.8 }));
    water.position.y = 0.03; pool7.add(water);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const st = new THREE.Mesh(Ico(0.32), lam(0x8d96a3)); st.position.set(Math.cos(a) * 2.3, 0.15, Math.sin(a) * 2.3); pool7.add(st); }
    const glow = new THREE.Mesh(beamGeo, glowM(0xb8f0ff, 0.3)); glow.scale.set(3, 0.6, 3); pool7.add(glow);
    pool7.position.set(POOL7.x, 0, POOL7.z); pool7.visible = false; scene.add(pool7);
  }
  // 泉の上でいつもきらめく小さな星
  const twinkle7 = Array.from({ length: 18 }, (_, i) => {
    const m = new THREE.Mesh(Oct7Geo, starM7(i % 3 ? 0xffd23f : 0xfff3b0, 0)), a = R() * TAU, r = Math.sqrt(R()) * 1.8;
    m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); pool7.add(m);
    return { m, ph: R(), sp: 0.18 + R() * 0.15 };
  });
  // 星の泉で願い事（飾りと同じく、そばで札をタップするとみんなでお祈りする）
  const wishHold = new THREE.Group(); scene.add(wishHold); wishHold.add(pool7);
  playPads.push({ id: 'starpool', x: POOL7.x, z: POOL7.z, bld: wishHold, wish: true });
  // 願い事: 3つから選ぶと、1日（DAY_LEN 秒）のあいだ効き目がある。効いている間は選べない（お祈りだけ）
  const WISHES = [
    { id: 'sun', icon: '🌤️', name: '晴れ', desc: '寒波が来ない' },
    { id: 'work', icon: '⛏️', name: '豊作', desc: '働き手がはかどる' },
    { id: 'warm', icon: '🔥', name: 'ぬくもり', desc: '寒さがやわらぐ' },
  ];
  function wishOn(id) { return !!(S.wish && S.wish.t > 0 && (!id || S.wish.id === id)); }
  function pickWish(id) {
    const w = WISHES.find((x) => x.id === id);
    if (!w || !play?.P.wishing || wishOn()) return;
    S.wish = { id, t: DAY_LEN }; ui.wishPick = null;
    play.st.ok = play.t; // ここから星が昇る
    if (id === 'sun' && (blizz || blizzWarn)) { blizz = 0; blizzWarn = false; S.nextBlizz = S.day + 2; }
    say(`🌠 ${w.icon} ${w.name}`, 2.5); save();
  }
  function wishFx(t, st) {
    // 祈りはじめて少しすると泉から星が空へ昇り、流れ星が流れる（祈っている間はくり返す）
    if (st.ok == null) { if (wishOn()) st.ok = 0; else { if (!ui.wishPick) ui.wishPick = WISHES; return; } }
    const n = st.n || 0;
    if (t < Math.max(1.4, st.ok + 0.5) + n * 7) return;
    st.n = n + 1;
    snd.play('chime', 1, 10); setTimeout(() => snd.play('chime', 1, 14), 180); setTimeout(() => snd.play('chime', 1, 16), 360);
    burst(POOL7.x, POOL7.z, 0xfff3a8, 14, 0.4);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(Oct7Geo, starM7(i % 2 ? 0xf5b800 : 0xffd23f, 1)), a = R() * TAU, r = R() * 1.6, d = 0.4 + R() * 0.9, h = 5 + R() * 4;
      m.scale.setScalar(3); scene.add(m);
      tween(2.6, (k) => {
        const u = Math.max(0, Math.min(1, (k * 2.6 - d * 0.5) / 2.2));
        m.position.set(POOL7.x + Math.cos(a) * r * (1 + u), 0.3 + u * h, POOL7.z + Math.sin(a) * r * (1 + u));
        m.material.opacity = u <= 0 ? 0 : Math.min(1, u * 5) * (1 - u); m.rotation.y = k * 8;
      }, () => { scene.remove(m); m.material.dispose(); });
    }
    setTimeout(() => {
      const g = new THREE.Group(), core = new THREE.Mesh(Sph(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const tail = new THREE.Mesh(Sph(0.3, 8, 6), glowM(0xfff3a8, 0.6)); tail.scale.set(1, 1, 6); tail.position.z = -1;
      g.add(core, tail);
      const from = new V3(POOL7.x - 8, 9, POOL7.z - 7), to = new V3(POOL7.x + 8, 6, POOL7.z - 5);
      fly(g, from, to, 1.1, () => scene.remove(g), 0);
      flights[flights.length - 1].spin = 0; g.lookAt(to);
      snd.play('pick');
    }, 1600);
  }
  // 泉の上に立つ高い光の柱（道の行き先が遠くから見える）
  const pool7Beam = new THREE.Mesh(beamGeo, glowM(0xb8f0ff, 0)); pool7Beam.scale.set(2.6, 3.2, 2.6);
  pool7Beam.position.set(POOL7.x, 0, POOL7.z); pool7Beam.visible = false; scene.add(pool7Beam);
  // 光の道が見える強さ（夜と、明けてからしばらく）
  // 1日は DAY_LEN で0に戻るので、明けて20秒は次の日の頭にまたがる
  const pathK = () => (S.time > NIGHT_START - 4 || S.time < NIGHT_END + 20 - DAY_LEN ? 1 : 0);
  let path7K = 0;
  function path7Next() {
    // 道の上で、いちばん先まで来た点の次を指す
    let far = -1;
    PATH7.forEach((q, i) => { if (Math.hypot(player.x - q.x, player.z - q.z) < 4) far = i; });
    return PATH7[Math.min(PATH7.length - 1, far + 1)];
  }
  function updPath7(dt, t) {
    const on = qOn(Q7) && regOpen(REG.aurora);
    path7K += ((on ? pathK() : 0) - path7K) * Math.min(1, dt * 1.5);
    // 光が泉へ向かって流れる（どちらへ進めばいいか分かる）。踏んだ石は明るく灯ったまま
    path7.forEach((p, i) => {
      p.g.visible = path7K > 0.02;
      if (!p.g.visible) return;
      if (!pathK()) p.lit = 0;
      else if (on && !p.lit && Math.hypot(player.x - PATH7[i].x, player.z - PATH7[i].z) < 2.4) {
        p.lit = 1; burst(PATH7[i].x, PATH7[i].z, 0x9fffe0, 10, 0.7); snd.play('chime', 1, i);
      }
      const wave = Math.max(0, Math.cos(t * 3 - i * 0.7)) ** 4, k = p.lit ? 1 : 0.45 + wave * 0.55;
      p.ring.material.opacity = path7K * k * 0.9;
      p.orb.material.opacity = path7K * k;
      p.col.material.opacity = path7K * (p.lit ? 0.35 : wave * 0.3);
      p.orb.position.y = (p.lit ? 1.4 : 0.8) + Math.sin(t * 2 + i * 0.6) * 0.15;
      p.ring.scale.setScalar(p.lit ? 1.25 : 1 + wave * 0.2);
    });
    if (pool7.visible) for (const w of twinkle7) {
      const u = (t * w.sp + w.ph) % 1;
      w.m.position.y = 0.15 + u * 1.6; w.m.rotation.y = t * 2 + w.ph * 9;
      w.m.material.opacity = Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.max(0, Math.sin(t * 9 + w.ph * 40)));
    }
    pool7Beam.visible = !S.found.starpool && path7K > 0.02;
    if (pool7Beam.visible) pool7Beam.material.opacity = path7K * (0.3 + Math.sin(t * 2) * 0.08);
    pool7.visible = !!S.found.starpool || path7K > 0.02;
    if (pool7.visible) pool7.children[pool7.children.length - 1].material.opacity = 0.2 + Math.sin(t * 2) * 0.08;
    if (on && pathK() && Math.hypot(player.x - POOL7.x, player.z - POOL7.z) < 3.6) {
      S.found.starpool = 1; snd.play('found'); burst(POOL7.x, POOL7.z, 0xb8f0ff, 30, 1.2);
      burst(POOL7.x, POOL7.z, 0xfff3a8, 24, 2.4);
      for (let i = 0; i < 12; i++) dropItem('star', POOL7.x, POOL7.z, new V3(POOL7.x, 3.5, POOL7.z));
      say('✨ 星の泉を見つけた！', 3); save();
    }
    if (on && !pathK() && regAt(player.x, player.z) === REG.aurora && !hint7) { hint7 = true; say('🌙 夜になると光の道が現れる', 3); }
    if (on && pathK() && regAt(player.x, player.z) === REG.aurora) { if (!path7Told) { path7Told = true; say('🌌 光の道が現れた！', 3); } } else if (!pathK()) path7Told = false;
  }
  let hint7 = false, path7Told = false;

  // ---- 第8章: 吹雪の山道。のろしを3つ灯すと吹雪がやみ、登山隊が見える ----
  const CAIRN8 = [[-10, -18], [-1, -26], [13, -22]].map(([f, s2]) => clearSpot(W(REG.yeti, f, s2), 1.4));
  const cairns8 = CAIRN8.map((q) => {
    const g = new THREE.Group();
    g.add(meshOf(merged([
      part(Ico(0.6), STONE, [0, 0.35, 0], [0, 0, 0], [1.2, 0.7, 1.2]), part(Ico(0.45), 0x8d96a3, [0, 0.85, 0], [0, 0.5, 0], [1, 0.7, 1]),
      part(Cyl(0.35, 0.4, 0.25, 8), DARK, [0, 1.2, 0]), part(Box(0.6, 0.1, 0.12), WOOD, [0, 1.38, 0], [0, 0.4, 0]), part(Box(0.6, 0.1, 0.12), WOOD, [0, 1.38, 0], [0, -0.6, 0]),
    ])));
    const f = mkFlame(1.1); f.position.y = 1.35; f.visible = false; g.add(f);
    const halo = new THREE.Mesh(beamGeo, glowM(0xffb04a, 0.3)); halo.scale.set(1.2, 0.8, 1.2); halo.visible = false; g.add(halo);
    g.position.set(q.x, 0, q.z); scene.add(g); extraCol.push({ x: q.x, z: q.z, r: 0.8 });
    return { ...q, g, f, halo };
  });
  // 吹雪の濃さ 0..1（山の中・課題のあいだ。灯したのろしのそばは薄い）
  function storm8() {
    if (regAt(player.x, player.z) !== REG.yeti || S.q < CH[8] + 1 || S.q > Q8 || S.cairns8.length >= CAIRN8.length) return 0;
    let k = 1;
    S.cairns8.forEach((i) => { const c = CAIRN8[i]; k = Math.min(k, Math.max(0.35, Math.hypot(player.x - c.x, player.z - c.z) / 14)); });
    return k;
  }
  function updCairns8(t) {
    const show = regOpen(REG.yeti);
    cairns8.forEach((c, i) => {
      c.g.visible = show;
      const lit_ = S.cairns8.includes(i) || S.q > Q8;
      c.f.visible = c.halo.visible = lit_;
      if (lit_) { flick(c.f, t, 1.1, i); c.halo.material.opacity = 0.22 + Math.sin(t * 4 + i) * 0.06; return; }
      if (show && S.q >= CH[8] + 1 && S.q <= Q8 && Math.hypot(player.x - c.x, player.z - c.z) < 2.2) {
        S.cairns8.push(i); burst(c.x, c.z, 0xffb04a, 18, 1.3); snd.play('lit');
        say(`🔥 のろし ${S.cairns8.length}/${CAIRN8.length}`, 2.5); // 3つ目のあとは登山隊の表示が続く
        save();
      }
    });
  }
  const nextCairn = () => nearestOf(CAIRN8.filter((_, i) => !S.cairns8.includes(i)));

  // ---- 第9章: キャンプのかがり火でたいまつに火をつけ、凍った扉をとかす ----
  const BRAZ9 = clearSpot(W(REG.city, -14, -1), 1.4);
  const braz9 = new THREE.Group();
  {
    braz9.add(meshOf(merged([part(Cyl(0.55, 0.35, 0.5, 8), DARK, [0, 0.95, 0]), part(Cyl(0.08, 0.12, 0.8, 6), DARK, [0, 0.4, 0]), part(Cyl(0.4, 0.5, 0.1, 8), DARK, [0, 0.05, 0])])));
    const f = mkFlame(1.2); f.position.y = 1.15; braz9.add(f);
    braz9.position.set(BRAZ9.x, 0, BRAZ9.z); braz9.visible = false; scene.add(braz9); extraCol.push({ x: BRAZ9.x, z: BRAZ9.z, r: 0.6 });
  }
  const doorGeo = Box(1.5, 2.1, 0.5).translate(0, 1.05, 0), doorM = new THREE.MeshPhongMaterial({ color: 0xbfe6f5, shininess: 90, specular: 0xffffff, transparent: true, opacity: 0.85 });
  const doors9 = DOORS9.map((d) => { const m = new THREE.Mesh(doorGeo, doorM); m.position.set(d.x, 0, d.z); m.rotation.y = d.ry; m.visible = false; scene.add(m); return { ...d, m, melt: 0 }; });
  let torchT = 0;
  const torch = mkFlame(0.45);
  const torchG = new THREE.Group();
  { const st = new THREE.Mesh(Cyl(0.04, 0.05, 0.6, 6), lam(WOOD)); st.position.y = -0.3; torchG.add(st); torch.position.y = 0; torchG.add(torch); torchG.position.set(0.38, 1.25, 0.3); torchG.visible = false; pl.g.add(torchG); }
  function updDoors9(dt, t) {
    const on = regOpen(REG.city) && S.q >= CH[9] + 1 && S.q <= Q9;
    braz9.visible = regOpen(REG.city);
    if (braz9.visible) flick(braz9.children[1], t, 1.2);
    if (on && Math.hypot(player.x - BRAZ9.x, player.z - BRAZ9.z) < 2.4 && S.doors9.length < DOORS9.length) {
      if (torchT <= 0) { say('🔥 たいまつで扉をとかそう', 3); snd.play('lit'); }
      torchT = 120;
    }
    if (torchT > 0) { torchT -= dt; if (torchT <= 0 || !on) { torchT = 0; if (on) say('🔥 たいまつが消えた', 2.5); } }
    torchG.visible = torchT > 0;
    if (torchT > 0) flick(torch, t, 0.45);
    doors9.forEach((d, i) => {
      const melted = S.doors9.includes(i) || S.q > Q9;
      if (d.melt > 0) { d.melt -= dt; const k = Math.max(0, d.melt / 1.2); d.m.scale.set(1, k, 1); d.m.visible = k > 0.01; if (R() < 0.3) burst(d.x, d.z, 0xffffff, 2, 1); return; }
      d.m.visible = regOpen(REG.city) && !melted; d.m.scale.set(1, 1, 1);
      if (melted || !on || torchT <= 0) return;
      if (Math.hypot(player.x - d.x, player.z - d.z) < 2.3) {
        S.doors9.push(i); d.melt = 1.2; snd.play('build'); burst(d.x, d.z, 0xffb04a, 16, 1.2);
        for (let k = 0; k < 2; k++) { const o = spawnPerson('wild', d.out.x + (k ? 0.9 : -0.9), d.out.z); o.caravan = 'citizens'; }
        say('🚪 扉の氷がとけた！中に人がいる', 3); save();
      }
    });
  }
  const nextDoor = () => nearestOf(DOORS9.filter((_, i) => !S.doors9.includes(i)));

  // ---- 第10章: 塔のまわりをただよう灯のかけら。ふれると後ろについてきて（少し暖かい）、台座のそばで届く ----
  const WISP10 = [[4, 18], [18, 6], [-4, -20], [16, -20], [-16, 16]].map(([f, s2]) => W(REG.tower, f, s2));
  const wispGeo = Sph(0.28, 10, 8), wispCore = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  const wisps10 = WISP10.map((q, i) => {
    const g = new THREE.Group(); g.add(new THREE.Mesh(wispGeo, wispCore));
    const h = new THREE.Mesh(Sph(0.7, 10, 8), glowM(0xffa23a, 0.35)); g.add(h);
    g.position.set(q.x, 1.2, q.z); g.visible = false; scene.add(g);
    return { home: q, x: q.x, z: q.z, g, st: 'free', ph: i * 1.7 };
  });
  const FLAME10 = padById.flame;
  const wispCarried = () => wisps10.filter((w) => w.st === 'carry').length;
  function updWisps10(dt, t) {
    const on = regOpen(REG.tower) && S.q >= CH[10] + 1 && S.q <= Q10;
    let ci = 0;
    wisps10.forEach((w, i) => {
      const done = i < (S.embers10 || 0);
      w.g.visible = on && !done && w.st !== 'gone';
      if (!w.g.visible) return;
      if (w.st === 'free') {
        w.ph += dt * 0.35;
        const tx = w.home.x + Math.cos(w.ph) * 4.5, tz = w.home.z + Math.sin(w.ph * 1.3) * 4.5;
        w.x += (tx - w.x) * Math.min(1, dt * 0.8); w.z += (tz - w.z) * Math.min(1, dt * 0.8);
        if (Math.hypot(player.x - w.x, player.z - w.z) < 1.8) { w.st = 'carry'; snd.play('pick'); burst(w.x, w.z, 0xffd27a, 10, 1.2); if (wispCarried() === 1) say('✨ 台座へ運ぼう', 2.5); }
      } else if (w.st === 'carry') {
        const a = t * 1.6 + (ci++ / Math.max(1, wispCarried())) * TAU;
        const tx = player.x + Math.cos(a) * 1.1, tz = player.z + Math.sin(a) * 1.1;
        w.x += (tx - w.x) * Math.min(1, dt * 6); w.z += (tz - w.z) * Math.min(1, dt * 6);
        if (Math.hypot(player.x - FLAME10.x, player.z - FLAME10.z) < 5) {
          w.st = 'gone';
          fly(w.g.clone(), new V3(w.x, 1.2, w.z), new V3(FLAME10.x, 1.2, FLAME10.z), 0.6, null, 1.5);
          S.embers10 = (S.embers10 || 0) + 1; snd.play('lit'); burst(FLAME10.x, FLAME10.z, 0xffa23a, 14, 1.2);
          if (S.embers10 >= WISP10.length) lmDone('flame');
          else say(`🔥 灯のかけら ${S.embers10}/${WISP10.length}`, 2.5);
          save();
        }
      }
      w.g.position.set(w.x, 1.2 + Math.sin(t * 2 + i) * 0.25, w.z);
      w.g.children[1].scale.setScalar(1 + Math.sin(t * 5 + i) * 0.15);
    });
    // 届けたぶんは番号の小さいほうから消える（残りはまた漂う）
    if (on) wisps10.forEach((w, i) => { if (w.st === 'gone' && i >= (S.embers10 || 0)) { w.st = 'free'; w.x = w.home.x; w.z = w.home.z; } });
  }
  const nextWisp = () => nearestOf(wisps10.filter((w, i) => w.st === 'free' && i >= (S.embers10 || 0) && w.g.visible));

  // ---- 第10章の最後: 冬の王をたおすと「王の火」を受け取る。頭の上に掲げて塔の中へ運び、てっぺんに灯をともす ----
  // （塔の中は歩けるマップではなく、窓が下から順に明るくなる演出で見せる）
  const QF = CH[11] - 1; // 最後のクエスト
  const TOWER_C = W(REG.tower, 6, 0);
  const TDOOR = (() => {
    const o = { x: FLAME10.x - TOWER_C.x, z: FLAME10.z - TOWER_C.z }, L = Math.hypot(o.x, o.z) || 1;
    return { ox: o.x / L, oz: o.z / L, x: TOWER_C.x + (o.x / L) * 5.45, z: TOWER_C.z + (o.z / L) * 5.45 };
  })();
  const tdoorStand = { x: TDOOR.x + TDOOR.ox * 1.6, z: TDOOR.z + TDOOR.oz * 1.6 };
  const doorGlowM = new THREE.MeshBasicMaterial({ color: 0x1d3448 });
  const _doorWarm = new THREE.Color(0xffb04a);
  const tdoor = new THREE.Group();
  {
    const frame = lam(0xdff2fa);
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.4).translate(0, 1.7, 0), doorGlowM); tdoor.add(dark);
    for (const sx of [-1.25, 1.25]) { const m = new THREE.Mesh(Box(0.4, 3.9, 0.5), frame); m.position.set(sx, 1.95, 0); tdoor.add(m); }
    const top = new THREE.Mesh(Box(2.9, 0.45, 0.55), frame); top.position.set(0, 3.9, 0); tdoor.add(top);
    tdoor.position.set(TDOOR.x, 0, TDOOR.z); tdoor.rotation.y = Math.atan2(TDOOR.ox, TDOOR.oz); scene.add(tdoor);
  }
  // 塔の窓（段ごとに1つ、入り口の側）。中を炎がのぼるにつれて下から明るくなる
  const winM = [], wins = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x5d7f94 }); winM.push(m);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.2), m), r = 5.2 - i * 0.65 + 0.06, a = Math.atan2(TDOOR.ox, TDOOR.oz) + i * 0.4;
    // 段ごとに少しずつ回して、らせん階段をのぼる感じに
    w.position.set(TOWER_C.x + Math.sin(a) * r, 5.4 + i * 7, TOWER_C.z + Math.cos(a) * r); w.rotation.y = a;
    scene.add(w); wins.push(w);
  }
  const kflame = new THREE.Group();
  {
    const core = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffa23a })); kflame.add(core);
    const inner = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xfff2b0 })); inner.scale.setScalar(0.55); inner.position.y = 0.02; kflame.add(inner);
    const halo = new THREE.Mesh(Sph(0.5, 12, 8), glowM(0xffb04a, 0.22)); halo.position.y = 0.4; kflame.add(halo);
    kflame.visible = false; scene.add(kflame);
  }
  const kingFlameOn = () => S.q === QF && (S.built.flame || 0) < 2 && !S.spring;
  let enter = null; // 塔へ入る場面: { t }

  // ---- 冬の王の場面（kc）: 戦う前（meet）と、たおしたあとに元の姿へ戻って打ち明ける（fall） ----
  // このあいだ update() は世界を止めて updKCine だけを進める。文字は ui.talk、タップで先へ進む
  let kc = null, kingAt = null, keeper = null, keeperParty = false, talkK = 0;
  const KING_LINES = ['「わしは 塔の灯で みなを あたためていた」', '「いつしか みな 灯を忘れ だれも 来なくなった」', '「さびしさで 心まで凍り 冬の王に なってしまったのだ」', '「この火を どうか 塔へ…」'];
  const LINE_T = 4.4; // 1行を見せる秒数（タップで早送り）
  const talk = (text) => { ui.talk = { k: ++talkK, text }; };
  function startKC(o) {
    kc = { t: 0, ...o };
    ui.cine = true; talk('');
    joy.x = 0; joy.z = 0; keys.clear(); player.vx = player.vz = 0; player.moving = false;
    if (play) stopPlay();
  }
  function endKC() {
    kc = null; ui.talk = null; ui.cine = false;
    chSafe = Math.max(chSafe, 1.2); // 場面が終わってすぐには襲われない
    save();
  }
  const kcCam = (px, py, pz, lx, ly, lz, sp = 1.6, cut = false) => { kc.tp = new V3(px, py, pz); kc.tl = new V3(lx, ly, lz); kc.sp = sp; kc.cut = cut; };
  // 冬の王に近づくと、はじめの1回だけ
  function updKingMeet() {
    if (S.kingMet || kc || enter || cine || fairy || player.down || chSafe > 0) return;
    const o = wolves.find((w) => w.bid === 'king');
    if (!o || Math.hypot(o.x - player.x, o.z - player.z) > 20) return;
    o.growl = true;
    startKC({ kind: 'meet', o, step: 0 });
  }
  // (x, z) を映すカメラの向き: pref（0 は南）に近いほうから、氷の柱などが手前にかぶらない向きを選ぶ
  function clearView(x, z, L, pref = 0) {
    let best = pref, bs = -1e9;
    for (let i = 0; i < 24; i++) {
      const da = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (TAU / 24), a = pref + da, sx = Math.sin(a), sz = Math.cos(a);
      let gap = 3.5;
      for (const o of colliders) {
        const dx = o.x - x, dz = o.z - z, f = dx * sx + dz * sz;
        if (f > -1 && f < L) gap = Math.min(gap, Math.abs(dx * sz - dz * sx) - o.r);
      }
      const s = gap * 3 - Math.abs(da);
      if (s > bs) { bs = s; best = a; }
    }
    return best;
  }
  function startKingFall() {
    const at = kingAt || { ...BOSSES.king.home, face: 0 };
    const w = makeKing(), b = new THREE.Box3().setFromObject(w.g).getSize(new V3()), sc = BOSSES.king.sz / Math.max(b.x, b.y, b.z);
    w.g.scale.setScalar(sc); w.g.position.set(at.x, 0, at.z); w.g.rotation.y = at.face; scene.add(w.g);
    startKC({ kind: 'fall', w, x: at.x, z: at.z, face: at.face, step: 0, line: -1 });
  }
  function talkNext() {
    if (!kc) return;
    if (kc.kind === 'meet') { if (kc.t > 0.7) kc.t = Math.max(kc.t, kc.step < 2 ? 3 : kc.step < 3 ? 7 : 9.6); }
    else if (kc.line >= 0 && kc.t - kc.lt > 0.5) kc.lt = -99;
  }
  const tearGeo = new THREE.OctahedronGeometry(0.2);
  function updKCine(dt) {
    const c = kc;
    c.t += dt;
    if (c.kind === 'meet') {
      const o = c.o, w = o.w, tx = TOWER_C.x - o.x, tz = TOWER_C.z - o.z, L = Math.hypot(tx, tz) || 1, ux = tx / L, uz = tz / L;
      const toTower = Math.atan2(ux, uz), bow = 1 - smooth(7, 8.2, c.t);
      if (c.step === 0) { c.step = 1; c.f0 = o.face; w.legs.forEach((l) => { l.rotation.x = 0; }); w.mat.emissive.setRGB(...w.emi); kcCam(o.x - ux * 17 - uz * 5, 5, o.z - uz * 17 + ux * 5, o.x + ux * 5, 9, o.z + uz * 5, 1.5, true); }
      // 王の顔に寄る。うつむいて、氷の涙がひとつぶ落ちる
      if (c.step === 1 && c.t >= 3) {
        c.step = 2; w.sad(1);
        const h = w.neck.getWorldPosition(new V3());
        kcCam(h.x + ux * 7.6 - uz * 2.6, h.y + 0.3, h.z + uz * 7.6 + ux * 2.6, h.x, h.y - 0.1, h.z, 1.2, true); talk('冬の王は とても 悲しい顔をしていた');
      }
      if (c.step === 2 && !c.tear && c.t >= 4.2) {
        c.tear = true;
        const m = new THREE.Mesh(tearGeo, new THREE.MeshBasicMaterial({ color: 0xbff4ff })), hp = new V3(); w.neck.getWorldPosition(hp);
        const from = hp.clone().add(new V3(ux * 1.0 - uz * 0.36, 0.55, uz * 1.0 + ux * 0.36)); m.position.copy(from); m.scale.set(0.6, 1.1, 0.6); scene.add(m);
        tween(1.5, (k) => { m.position.y = from.y + (0.2 - from.y) * k * k; }, () => { scene.remove(m); burst(from.x, from.z, 0xbff4ff, 8, 0.3); snd.play('chime', 0.9, 6); });
      }
      // こちらに気づいて、杖をかかげる。吹雪が強まる
      const dx = player.x - o.x, dz = player.z - o.z;
      if (c.step === 2 && c.t >= 7) { c.step = 3; w.sad(0); talk(''); c.storm = true; snd.play('gust'); c.ca = clearView(o.x, o.z, 16, Math.atan2(dx, dz)); kcCam(o.x + Math.sin(c.ca) * 15, 3.2, o.z + Math.cos(c.ca) * 15, o.x, 5.4, o.z, 1.4, true); }
      if (c.step === 3 && !c.roar && c.t >= 8.3) { c.roar = true; snd.play('howl', 0.9); camShake = 0.9; burst(o.x, o.z, 0xbff4ff, 26, 1); }
      const turn = smooth(7, 8.2, c.t), dk = angLerp(c.f0, toTower, smooth(0, 1.2, c.t));
      o.face = angLerp(dk, c.ca ?? toTower, turn);
      w.g.position.set(o.x, 0, o.z); w.g.rotation.y = o.face;
      w.neck.rotation.x = 0.3 * bow * smooth(3.3, 4.4, c.t) - 0.25 * (1 - smooth(3.3, 4.4, c.t));
      w.legs[2].rotation.x = 0.1 * bow; w.legs[3].rotation.x = -2.2 * smooth(8, 8.6, c.t);
      w.tick(dt * (bow > 0.5 ? 0.35 : 1.4));
      player.face = Math.atan2(-dx, -dz);
      if (c.t >= 9.6) { w.neck.rotation.x = 0; w.sad(0); S.kingMet = 1; endKC(); }
      return;
    }
    // ---- たおしたあと ----
    if (c.step === 0) { c.step = 1; c.w.sad(1); c.ca = clearView(c.x, c.z, 16); kcCam(c.x + Math.sin(c.ca + 0.2) * 15, 6, c.z + Math.cos(c.ca + 0.2) * 15, c.x, 3.6, c.z, 1.6); }
    if (c.w) {
      // ひざをついて、氷がひび割れていく
      const k = smooth(0, 1.6, c.t);
      c.w.inner.position.y = -0.95 * k; c.w.inner.rotation.x = 0.22 * k; c.w.neck.rotation.x = 0.6 * k;
      c.w.g.rotation.y = angLerp(c.face, c.ca + 0.2, k);
      c.crT = (c.crT ?? 0.6) - dt;
      if (c.crT <= 0) { c.crT = 0.42; burst(c.x + (R() - 0.5) * 2, c.z + (R() - 0.5) * 2, 0xbff4ff, 7, 1 + R() * 4); snd.play('mine', 0.8); }
      if (c.t > 2.8) {
        // 氷がくだけて、灯守りの王に戻る
        for (let i = 0; i < 4; i++) burst(c.x, c.z, i % 2 ? 0xffe7a0 : 0xd8f6ff, 16, 0.8 + i * 1.6);
        scene.remove(c.w.g); c.w = null; camShake = 0.5; snd.play('found');
        // プレイヤーは王のとなりへ
        const side = Math.sin(Math.atan2(player.x - c.x, player.z - c.z) - c.ca) < 0 ? -1 : 1, a = c.ca + side * 0.95;
        player.x = c.x + Math.sin(a) * 2.7; player.z = c.z + Math.cos(a) * 2.7; player.face = Math.atan2(c.x - player.x, c.z - player.z);
        player.p.g.position.set(player.x, 0, player.z); player.p.g.rotation.y = player.face;
        showKeeper(c.x, c.z, c.ca + side * 0.15);
        kcCam(c.x + Math.sin(c.ca) * 8.2, 3.4, c.z + Math.cos(c.ca) * 8.2, c.x + (player.x - c.x) * 0.5, 1.5, c.z + (player.z - c.z) * 0.5, 2.2);
        c.lt = c.t - LINE_T + 1.3; c.line = 0; c.wait = true;
      }
      return;
    }
    // 1行ずつ打ち明ける。最後の行で火を手わたす
    if (c.t - c.lt >= LINE_T || c.lt < 0) {
      if (c.wait) c.wait = false; else c.line++;
      c.lt = c.t;
      if (c.line < KING_LINES.length) talk(KING_LINES[c.line]);
      if (c.line === KING_LINES.length - 1) {
        const from = new V3(keeper.x, 1.7, keeper.z), m = kflame.clone(); m.visible = true;
        snd.play('lit');
        fly(m, from, new V3(player.x, 2.55, player.z), 1.6, () => { scene.remove(m); S.kflTold = 1; kflame.position.set(player.x, 2.55, player.z); kflame.visible = true; burst(player.x, player.z, 0xffe7a0, 18, 1.6); snd.play('found'); }, 0.15);
        flights.at(-1).spin = 0;
      }
      if (c.line >= KING_LINES.length) { S.kflTold = 1; endKC(); say('🔥 王の火を受け取った！塔の中へ運ぼう', 4); return; }
    }
    keeper.p.armL.rotation.x = keeper.p.armR.rotation.x = c.line === KING_LINES.length - 1 ? -1.4 : -0.25 + Math.sin(c.t * 1.6) * 0.06;
  }
  // 元に戻った灯守りの王は、塔の入り口で待っている。春が来たときは村の輪の中にいる
  function showKeeper(x, z, face) {
    if (!keeper) { keeper = { p: makeKeeper(), x, z }; scene.add(keeper.p.g); }
    keeper.x = x; keeper.z = z; keeper.face = face;
    keeper.p.g.position.set(x, 0, z); keeper.p.g.rotation.y = face;
  }
  // その後の物語を見たあと: 大きくなった子どもたちが、新しい灯守りとして塔の入り口で王のとなりに立つ
  let heirs = null;
  function showHeirs(dt) {
    if (!heirs) {
      const face = Math.atan2(TDOOR.ox, TDOOR.oz);
      heirs = [[0x4a8ad8, 1.3], [0x6aa8e8, 2.6]].map(([col, d]) => {
        const p = makePerson(col, 0xffffff);
        // 塔の陰にかくれないよう、王から見て塔と反対がわにならぶ
        p.g.position.set(keeperHome.x + TDOOR.ox * d, 0, keeperHome.z + TDOOR.oz * d); p.g.rotation.y = face;
        const f = kflame.clone(); f.visible = true; f.scale.multiplyScalar(0.45); f.position.set(0, 1.95, 0.25); p.g.add(f); // 分けてもらった灯
        scene.add(p.g);
        return p;
      });
    }
    for (const p of heirs) { animPerson(p, false, dt); p.armL.rotation.x = p.armR.rotation.x = -2.5; }
  }
  const keeperHome = { x: tdoorStand.x - TDOOR.oz * 2.6, z: tdoorStand.z + TDOOR.ox * 2.6 };
  function updKeeper(dt, t) {
    if (!S.kflTold || kc) return;
    if (keeperParty) {
      showKeeper(1.8, 3.6, 0.35);
      keeper.p.g.position.y = Math.abs(Math.sin(t * 4)) * 0.3; keeper.p.armL.rotation.x = keeper.p.armR.rotation.x = -2.7;
      return;
    }
    if (!keeper) showKeeper(keeperHome.x, keeperHome.z, Math.atan2(TDOOR.ox, TDOOR.oz));
    if (S.epi) showHeirs(dt);
    // 打ち明けたあと、火を運ぶプレイヤーといっしょに入り口へ歩く
    const dx = keeperHome.x - keeper.x, dz = keeperHome.z - keeper.z, d = Math.hypot(dx, dz);
    if (d > 60) { showKeeper(keeperHome.x, keeperHome.z, Math.atan2(TDOOR.ox, TDOOR.oz)); return; }
    if (d > 0.3) {
      const q = { x: keeper.x + (dx / d) * 3.2 * dt, z: keeper.z + (dz / d) * 3.2 * dt }, r = Math.hypot(q.x - TOWER_C.x, q.z - TOWER_C.z);
      if (r < 6.6) { q.x = TOWER_C.x + ((q.x - TOWER_C.x) / r) * 6.6; q.z = TOWER_C.z + ((q.z - TOWER_C.z) / r) * 6.6; } // 塔のまわりをまわる
      keeper.p.armL.rotation.z = keeper.p.armR.rotation.z = 0;
      showKeeper(q.x, q.z, Math.atan2(q.x - keeper.x, q.z - keeper.z)); animPerson(keeper.p, true, dt);
    } else { showKeeper(keeper.x, keeper.z, Math.atan2(TDOOR.ox, TDOOR.oz)); animPerson(keeper.p, false, dt); }
  }
  function updKingFlame(dt, t) {
    const on = kingFlameOn();
    if (on && !S.kflTold && !enter && !kc && !fairy && !player.down) startKingFall();
    updKeeper(dt, t);
    // 頭の上で揺れる炎
    const show = on && S.kflTold && (!enter || enter.t < 1.5);
    kflame.visible = show;
    if (show) { kflame.position.set(player.x, 2.55 + Math.sin(t * 3) * 0.08, player.z); flick(kflame.children[0], t, 1.15); flick(kflame.children[1], t, 0.6, 2); kflame.children[2].scale.setScalar(1 + Math.sin(t * 6) * 0.12); }
    // 炎を持つと入り口がぼんやり光って呼ぶ
    doorGlowM.color.setHex(0x1d3448); if (on) doorGlowM.color.lerp(_doorWarm, 0.45 + 0.3 * Math.sin(t * 2.4));
    if (on && !enter && S.kflTold && !player.down && Math.hypot(player.x - tdoorStand.x, player.z - tdoorStand.z) < 2.4) {
      enter = { t: 0, x0: player.x, z0: player.z, lit: 0 };
      chSafe = Math.max(chSafe, 9);
    }
    if (!enter) return;
    const e = enter;
    e.t += dt;
    chSafe = Math.max(chSafe, 1);
    // 0〜1.4秒: 入り口へ歩いて中へ消える
    if (e.t < 1.5) {
      const k = smooth(0, 1.4, e.t);
      player.x = e.x0 + (TDOOR.x - TDOOR.ox * 0.8 - e.x0) * k; player.z = e.z0 + (TDOOR.z - TDOOR.oz * 0.8 - e.z0) * k;
      player.face = Math.atan2(-TDOOR.ox, -TDOOR.oz); player.vx = player.vz = 0;
    } else player.p.g.visible = false;
    // 1.8秒から窓が下から順に灯る
    while (e.lit < 7 && e.t > 1.8 + e.lit * 0.42) {
      const w = wins[e.lit]; w.visible = true; winM[e.lit].color.setHex(0xffd27a);
      snd.play('lit'); e.lit++;
    }
    // てっぺんに灯がともる → 永遠の灯の完成（資材なし。古いセーブで置いた資材は返す）→ そのまま春の場面へ
    if (e.t > 5.1 && !e.done) {
      e.done = true;
      const top = new V3(TOWER_C.x, 55, TOWER_C.z);
      burst(TOWER_C.x, TOWER_C.z, 0xffe7a0, 40, 50); camShake = 0.8;
      fly(kflame.clone(), top.clone().setY(40), top, 0.4, null, 2);
      const p = padById.flame, pd = S.paid.flame;
      if (pd) for (const tt of TYPES) if (pd[tt]) S.stock[tt] = (S.stock[tt] || 0) + pd[tt];
      while ((S.built.flame || 0) < 2) completePad(p);
    }
    if (e.t > 5.6) { player.p.g.visible = true; player.x = tdoorStand.x; player.z = tdoorStand.z; enter = null; }
  }
  const towerWinsLit = () => wins.forEach((w, i) => { w.visible = true; winM[i].color.setHex(0xffd27a); });
  if (S.spring || (S.built.flame || 0) >= 2) towerWinsLit();

  // ---- 寄り道: 凍えた小さな動物（第6章〜。朝にときどき村のそとに現れ、連れ帰ると村に住みつく） ----
  const PETS = [
    { id: 'fox', name: '子ギツネ', icon: '🦊', make: () => makeWolf(false, { color: 0xe0873a, scale: 0.45, tail: true }) },
    { id: 'arctic', name: '雪ギツネ', icon: '🦊', make: () => makeWolf(false, { color: 0xf4f6fa, scale: 0.42, tail: true }) },
    { id: 'pup', name: '子オオカミ', icon: '🐺', make: () => makeWolf(false, { color: 0x9aa1ab, scale: 0.5 }) },
    { id: 'cub', name: '子グマ', icon: '🐻', make: () => makeBear({ color: 0x7a5a3e, scale: 0.55 }) },
  ];
  const pets = [];
  function addPet(def, state, x, z) {
    const w = def.make(); scene.add(w.g);
    const o = { def, w, x, z, face: R() * TAU, moving: false, state, label: null, wt: 0, tx: x, tz: z };
    pets.push(o); return o;
  }
  function petHomeSpot() { const a = R() * TAU, r = 4 + R() * Math.max(2, heatR() - 6); return { x: Math.cos(a) * r, z: Math.sin(a) * r }; }
  for (const id of S.pets || []) { const def = PETS.find((p) => p.id === id); if (def) { const q = petHomeSpot(); addPet(def, 'home', q.x, q.z); } }
  let lastDay = S.day;
  const PET_GAP = 10, PET_P = 0.1; // 1匹が村に住みついてから最低10日あけ、そのあとは毎朝10%で次が出る
  if (S.pets?.length && S.petDay == null) S.petDay = S.day; // 前のセーブ: 今日から数える
  function trySpawnPet() {
    if (S.q < CH[6] || pets.some((o) => o.state !== 'home')) return;
    if (S.petDay != null && S.day < S.petDay + PET_GAP) return;
    const def = PETS.find((p) => !S.pets.includes(p.id));
    if (!def || (S.pets.length && R() > PET_P)) return;
    for (let k = 0; k < 30; k++) {
      // 盆地の中（尾根の森より内側）に出す。かまどの範囲が広がっても尾根の向こうには出さない
      const r0 = Math.min(heatR() + 6, WORLD_R - 10), a = R() * TAU, r = r0 + R() * (WORLD_R - 4 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - AREAS.lake.x, z - AREAS.lake.z) < LAKE_R + 2 || colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.5) || pads.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue;
      addPet(def, 'wild', x, z);
      say(`🐾 村の${dirName(x, z)}で、小さな鳴き声がする…`, 3.5);
      return;
    }
  }
  function updPets(dt, spd) {
    if (S.day !== lastDay) { lastDay = S.day; trySpawnPet(); }
    for (const o of pets) {
      const w = o.w;
      if (o.state === 'wild') {
        const dd = Math.hypot(player.x - o.x, player.z - o.z);
        if (!o.label) o.label = mkLabel();
        o.label.set(`${o.def.icon} ぷるぷる…`); o.label.pos.set(o.x, 1.1, o.z); o.label.show = dd < 70;
        if (!o.beam) { o.beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xff6fae, transparent: true, opacity: 0.4, depthWrite: false })); o.w.g.add(o.beam); }
        o.beam.material.opacity = 0.32 + Math.sin(performance.now() / 300) * 0.12; // 雪の上でも見える桃色の光の柱
        o.moving = false;
        if (dd < 2.3) { o.state = 'follow'; o.label.kill(); o.label = null; if (o.beam) { o.w.g.remove(o.beam); o.beam = null; } burst(o.x, o.z, 0xffffff, 8); say(`${o.def.icon} ${o.def.name}がついてきた！`, 3); snd.play('found'); }
      } else if (o.state === 'follow') {
        const dd = Math.hypot(player.x - o.x, player.z - o.z);
        if (dd > 1.5) go(o, player.x, player.z, Math.max(7, spd * 1.1), dt, 1.3); else o.moving = false;
        if (Math.hypot(o.x, o.z) < Math.max(9, heatR()) && lit()) {
          o.state = 'home'; if (!S.pets.includes(o.def.id)) S.pets.push(o.def.id); S.petDay = S.day;
          say(`${o.def.icon} ${o.def.name}が村に住みついた！`, 3); snd.play('rescue'); burst(o.x, o.z, 0xffe27a, 12); save();
        }
      } else {
        // 村の中をのんびり歩いて、ときどき休む
        o.wt -= dt;
        if (o.wt <= 0) { o.wt = 4 + R() * 6; const q = R() < 0.35 ? { x: o.x, z: o.z } : petHomeSpot(); o.tx = q.x; o.tz = q.z; }
        moveTo(o, o.tx, o.tz, 1.6, dt, 0.2);
      }
      w.g.position.set(o.x, 0, o.z); w.g.rotation.y = o.face;
      if (o.moving) w.phase += dt * 15;
      w.legs.forEach((l, i) => { l.rotation.x = o.moving ? Math.sin(w.phase + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.6 : 0)) * 0.7 : 0; });
    }
  }

  // ---- 寄り道: オーロラの夜（第6章〜、ときどき）。空にオーロラがかかり、村のまわりに星が降ってくる ----
  let auroraNight = false, aurK = 0, starFallT = 0, starFallN = 0, prevNight = null;
  function updAurora(dt, night) {
    if (prevNight !== null && night && !prevNight && S.q >= CH[6] && !blizz && R() < 0.3) {
      auroraNight = true; starFallT = 3; starFallN = 0;
      say('🌌 オーロラの夜！星が降ってくる', 3.5); snd.play('found');
    }
    if (!night) auroraNight = false;
    prevNight = night;
    if (!auroraNight || starFallN >= 8) return;
    starFallT -= dt;
    if (starFallT > 0) return;
    starFallT = 3 + R() * 3; starFallN++;
    const a = R() * TAU, r = 6 + R() * Math.max(4, heatR() - 4), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const type = chOf(S.q) >= 7 ? 'star' : 'gear';
    // 流れ星: 画面の上（北の空）から光の尾を引いて落ち、地面で光って拾える星になる
    const g = new THREE.Group(), core = new THREE.Mesh(Sph(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const tail = new THREE.Mesh(Sph(0.3, 8, 6), glowM(0x7affd0, 0.6)); tail.scale.set(1, 1, 5); tail.position.z = -0.9;
    g.add(core, tail);
    const from = new V3(x + 3, 14, z - 9), to = new V3(x, 0.3, z);
    fly(g, from, to, 1.3, () => { scene.remove(g); burst(x, z, 0x7affd0, 16, 0.5); sAt('pick', x, z, 0.6); dropItem(type, x, z, new V3(x, 0.6, z)); }, 0);
    flights[flights.length - 1].spin = 0; g.lookAt(to);
  }

  // 倒れたら: ついてきていた動物は元の場所へ、運んでいた灯のかけらは塔へ戻る、たいまつは消える
  // 戻ったもの（倒れた表示に出す）: 動物のアイコンと、かけらの数
  function extrasLost() {
    const pet = [];
    let wisp = 0;
    for (const o of pets) if (o.state === 'follow') { o.state = 'wild'; pet.push(o.def.icon); }
    for (const w of wisps10) if (w.st === 'carry') { w.st = 'free'; w.x = w.home.x; w.z = w.home.z; wisp++; }
    torchT = 0;
    return { pet, wisp };
  }
  // 寒さの減り: たいまつ・灯のかけらを持っていると少し暖かい。王の炎なら凍えない
  const extraWarmK = () => (kingFlameOn() && S.kflTold ? 0 : 1) * (torchT > 0 ? 0.6 : 1) * (1 - 0.08 * wispCarried()); // 王の火を持つ間は凍えない
  function updExtras(dt, night, spd) {
    const t = performance.now() / 1000;
    updParts6(t); updPath7(dt, t); updCairns8(t); updDoors9(dt, t); updWisps10(dt, t); updKingFlame(dt, t);
    updPets(dt, spd); updAurora(dt, night);
  }

  // =====================================================================
  // クエスト
  // =====================================================================
  const padT = (id) => () => { const p = padById[id]; return padActive(p) ? padPos(p) : null; };
  // 団体の課題では、まだ連れていない人がいればその人へ、全員連れたらかまどへ
  const wildT_ = () => {
    const f = people.some((o) => o.state === 'follow');
    const car = QUESTS[S.q]?.grp;
    if (f && !car) return { x: 0, z: 3 };
    let best = null, bd = 1e9;
    for (const o of people) if (o.state === 'wild' && (!car || o.caravan === car)) { const d = Math.hypot(o.x - player.x, o.z - player.z); if (d < bd) { bd = d; best = o; } }
    return best || (f ? { x: 0, z: 3 } : null);
  };
  // 地方のボス: その地方の見張り小屋を建てて、ボスをたおす（どちらが先でもよい）。見張り小屋のない地方はボスをたおすだけ
  function qWatchBoss(t, id, bossT) {
    const wid = 'watch_' + BOSSES[id].rg;
    const w = () => (S.built[wid] || 0) >= 1, k = () => (S['k_' + id] || 0) >= 1;
    if (!PADS.some((p) => p.id === wid)) return { t, done: k, target: () => (k() ? null : bossT()) };
    return { t: '見張り小屋を建てて、' + t, prog: () => [(w() ? 1 : 0) + (k() ? 1 : 0), 2], done: () => w() && k(), target: () => (w() ? (k() ? null : bossT()) : padT(wid)()) };
  }
  const QUESTS = [
    { t: '木を切って薪を集めよう', prog: () => [Math.min(5, player.carrier.count('wood')), 5], done: () => player.carrier.count('wood') >= 5 || S.everLit, target: () => nearestNode('wood', player) },
    { t: 'かまどに薪をくべて火をつけよう', done: () => S.everLit, target: () => (player.carrier.count('wood') ? { x: 0, z: 2.6 } : nearestNode('wood', player)) },
    { t: 'テントを建てて寝床を増やそう', done: () => S.built.tent1 > 0, target: padT('tent1') },
    { t: '雪原で凍えている生存者を助けよう', done: () => S.rescued >= 1, target: wildT_ },
    { t: '資材置き場を建てよう', done: () => S.built.pile > 0, target: padT('pile') },
    { t: '木こり小屋を建てて伐採を任せよう', done: () => S.built.lumber > 0, target: padT('lumber') },
    { t: '北東の岩場で石炭を掘り、かまどへ', prog: () => [Math.min(COAL_Q, S.coalFed), COAL_Q], done: () => S.coalFed >= COAL_Q, target: () => (player.carrier.count('coal') ? { x: 0, z: 2.6 } : nearestNode('coal', player)) },
    { t: '炭鉱を建てよう', done: () => S.built.mine > 0, target: padT('mine') },
    { t: 'かまどを Lv2 に強化しよう', done: () => flv() >= 2, target: padT('furnace') },
    { t: '火夫小屋で燃料補給を自動化しよう', done: () => S.built.stoker > 0, target: padT('stoker') },
    { t: '狩猟小屋を建てよう', done: () => S.built.hunter > 0, target: padT('hunter') },
    // かまどのクエストが続かないように、1段ずつ・あいだに別のクエストをはさむ（寒波のクエストはなくした。寒波そのものは来る）
    { t: '夜に来るオオカミを3匹たおそう', prog: () => [Math.min(3, S.kills), 3], done: () => S.kills >= 3, target: () => nearestOf(wolves) },
    { t: 'かまどを Lv3 に強化しよう', done: () => flv() >= 3, target: padT('furnace') },
    { t: '見張り台を建てて夜に備えよう', done: () => S.built.tower1 > 0, target: padT('tower1') },
    { t: '工房を建てよう', done: () => S.built.workshop > 0, target: padT('workshop') },
    { t: 'かまどを Lv4 に強化しよう', done: () => flv() >= 4, target: padT('furnace') },
    // あいだのクエストは「このクエストが出てから」数える（先に済ませていて、かまどのクエストが続けて出ることがないように）
    { t: '工房で装備を2回強化しよう', base: () => upSum(), prog: () => [Math.min(2, upSum() - qBase()), 2], done: () => upSum() - qBase() >= 2, target: () => nearestOf(pads.filter((p) => p.kind === 'up' && padActive(p)).map(padPos)) },
    { t: 'かまどを Lv5 に強化しよう', done: () => flv() >= 5, target: padT('furnace') },
    { t: '生存者をあと3人増やそう', base: () => S.pop, prog: () => [Math.max(0, Math.min(3, S.pop - qBase())), 3], done: () => S.pop - qBase() >= 3, target: () => (freeBeds() > 0 ? wildT_() : nearestOf(pads.filter((p) => p.kind === 'tent' && padActive(p)).map(padPos))) },
    { t: 'かまどを Lv6 に強化しよう', done: () => flv() >= 6, target: padT('furnace') },
    // ---- 第2章「峠の向こうへ」 ----
    { t: '北の峠の雪をどかそう', done: () => S.built.pass_n > 0, target: padT('pass_n') },
    { t: '峠を越えて、北の廃坑を見つけよう', done: () => !!S.found.mine, target: () => AREAS.mine },
    { t: '鉄鉱石を掘って、村の資材置き場へ', prog: () => [Math.min(10, S.ironIn), 10], done: () => S.ironIn >= 10, target: () => (player.carrier.count('iron') ? { x: PILE.iron.x, z: PILE.iron.z + 0.8 } : nearestNode('iron', player, true) || AREAS.mine) },
    { t: '廃坑に前哨キャンプを建てよう', done: () => S.built.outpost > 0, target: padT('outpost') },
    { t: '採鉄所を建てて、鉄掘りを任せよう', done: () => S.built.ironmine > 0, target: padT('ironmine') },
    { t: 'かまどを Lv7 に強化しよう', done: () => flv() >= 7, target: padT('furnace') },
    { t: '西の雪原にある凍った湖を見つけよう', done: () => !!S.found.lake, target: () => AREAS.lake },
    { t: '西の峠をひらいて近道をつくろう', done: () => S.built.pass_w > 0, target: padT('pass_w') },
    { grp: 'caravan', t: '湖の向こうの遭難キャラバンを助けよう', prog: () => grpProg('caravan', 4), done: () => S.caravan <= 0, target: () => groupT() },
    { t: '南東の雪原にあるという温泉を見つけよう', done: () => !!S.found.spring, target: () => AREAS.spring },
    { get t() { return upQuestT(7); }, prog: () => [Math.min(7, Math.max(...Object.keys(UPS).map(up))), 7], done: () => Object.keys(UPS).some((k) => up(k) >= 7), target: () => nearestOf(pads.filter((p) => p.kind === 'up' && padActive(p)).map(padPos)) },
    { t: 'かまどを Lv8 に強化しよう', done: () => flv() >= 8, target: padT('furnace') },
    { t: '夜、巣に現れる白い大狼をたおそう', done: () => S.bossKills >= 1, target: () => wolves.find((o) => o.kind === 'boss') || AREAS.den },
    { t: '村を40人にしよう', prog: () => [Math.min(40, S.pop), 40], done: () => S.pop >= 40, target: () => (freeBeds() > 0 ? wildT_() : nearestOf(pads.filter((p) => bedsOf(p) > 0 && padActive(p)).map(padPos))) },
    { t: 'かまどを Lv9 に強化しよう', done: () => flv() >= 9, target: padT('furnace') },
    { t: '南東の峠もひらこう', done: () => S.built.pass_se > 0, target: padT('pass_se') },
    { t: 'かまどを Lv10 に強化しよう', done: () => flv() >= 10, target: padT('furnace') },
    // ---- 第3章「凍てつく海へ」 ----
    { t: '雪原の南の果て、氷河の裂け目の氷をくだこう', done: () => S.built.glacier > 0, target: padT('glacier') },
    { t: '冬の王を探して、南の凍った海へ行こう', done: () => !!S.found.coast, target: () => findT('coast') },
    { t: '凍った海にキャンプを建てよう', done: () => S.built.outpost2 > 0, target: padT('outpost2') },
    // 氷晶は氷の塔（第10章）にもあるので、凍った海の中にいるときだけ近くの氷晶を指す（外にいるときは洞窟へ）
    { t: '氷河の洞窟で氷晶を掘って、村の資材置き場へ', prog: () => [Math.min(8, S.crystalIn), 8], done: () => S.crystalIn >= 8, target: () => (player.carrier.count('crystal') ? { x: PILE.crystal.x, z: PILE.crystal.z + 0.8 } : (regAt(player.x, player.z) === REG.coast && nearestNode('crystal', player, true)) || findT('cave')) },
    { t: 'のろし台を2つ建てて、海への道を照らそう', prog: () => [(S.built.beacon1 ? 1 : 0) + (S.built.beacon2 ? 1 : 0), 2], done: () => S.built.beacon1 > 0 && S.built.beacon2 > 0, target: () => nearestOf(['beacon1', 'beacon2'].map((id) => padT(id)()).filter(Boolean)) },
    { t: '氷晶採掘場を建てて、氷晶掘りを任せよう', done: () => S.built.quarry > 0, target: padT('quarry') },
    { t: 'かまどを Lv11 に強化しよう', done: () => flv() >= 11, target: padT('furnace') },
    { grp: 'wreck', t: '氷に閉ざされた難破船の人たちを助けよう', prog: () => grpProg('wreck', 6), done: () => S.wreck <= 0, target: () => groupT() },
    { t: '岬に灯台の土台を築こう', done: () => (S.built.lighthouse || 0) >= 1, target: padT('lighthouse') },
    { get t() { return upQuestT(11); }, prog: () => [Math.min(11, Math.max(...Object.keys(UPS).map(up))), 11], done: () => Object.keys(UPS).some((k) => up(k) >= 11), target: () => nearestOf(pads.filter((p) => p.kind === 'up' && padActive(p)).map(padPos)) },
    qWatchBoss('白熊をたおそう', 'bear', () => wolves.find((o) => o.bid === 'bear') || BEAR_HOME),
    { t: '灯台の塔を建てよう', done: () => (S.built.lighthouse || 0) >= 2, target: padT('lighthouse') },
    { t: '村を60人にしよう', prog: () => [Math.min(60, S.pop), 60], done: () => S.pop >= 60, target: () => (freeBeds() > 0 ? wildT_() : nearestOf(pads.filter((p) => bedsOf(p) > 0 && padActive(p)).map(padPos))) },
    { t: 'かまどを Lv12 に強化しよう', done: () => flv() >= 12, target: padT('furnace') },
    { t: '灯台に火をともそう', done: () => (S.built.lighthouse || 0) >= 3, target: padT('lighthouse') },
    { grp: 'travel', t: '灯台の光をたよりに来た旅人たちを迎えよう', prog: () => grpProg('travel', 5), done: () => S.travel <= 0, target: () => groupT() },
    ...chapterQuests(),
  ];
  if (QUESTS.length !== CH[11]) console.error('quest count', QUESTS.length, CH[11]);
  // 第4章〜第10章: どの章も 道 → 発見 → キャンプ → 2つの課題 → かまど → 救助 → 名所 → 装備 → ボス → 人口 → かまど → 名所の完成
  function findT(key) {
    const A = AREAS[key], rg = regAt(A.x, A.z);
    if (!rg || regAt(player.x, player.z) === rg) return A;
    return rOut(rg);
  }
  // 「装備を Lv○ に」の課題名: その Lv まで上げられる装備が1つしかなければ名前を出す（コート・ブーツは Lv10、よろいは Lv5 が最大）
  function upQuestT(lv) {
    const can = Object.keys(UPS).filter((k) => upMax(k) >= lv);
    if (can.length === 1) return `工房で${UPS[can[0]].name}を Lv${lv} にしよう`;
    return `工房で装備のどれかを Lv${lv} にしよう`;
  }
  function chapterQuests() {
    const qB = (t, id, lv = 1) => ({ t, done: () => (S.built[id] || 0) >= lv, target: padT(id) });
    const qF = (lv) => ({ t: lv >= FURN_MAX ? `かまどを最大 Lv${lv} にしよう` : `かまどを Lv${lv} に強化しよう`, done: () => flv() >= lv, target: padT('furnace') });
    const qU = (lv) => ({ get t() { return upQuestT(lv); }, prog: () => [Math.min(lv, Math.max(...Object.keys(UPS).map(up))), lv], done: () => Object.keys(UPS).some((k) => up(k) >= lv), target: () => nearestOf(pads.filter((p) => p.kind === 'up' && padActive(p)).map(padPos)) });
    // 斧のクエストがない章（第4・6・8章）と、かまどが1段だけの最終章: ボスの前に、その章までにできる修行を仲間とすませる（資材はいらない）
    const qTrain = (c) => {
      const lv = TRAIN.filter((T) => T.ch <= c).length;
      return { train: true, t: `仲間と修行して 💪 Lv${lv} にしよう`, prog: () => [Math.min(lv, allyLv()), lv], done: () => allyLv() >= lv || (c === 10 && !!S.furn26), target: () => trainT() };
    };
    const qFind = (t, key) => ({ t, done: () => !!S.found[key], target: () => findT(key) });
    const qIn = (t, res, node, n, area) => ({
      t, prog: () => [Math.min(n, S[IN_KEY[res]]), n], done: () => S[IN_KEY[res]] >= n,
      target: () => (player.carrier.count(res) ? { x: PILE[res].x, z: PILE[res].z + 0.8 } : (regAt(player.x, player.z) === regAt(AREAS[area].x, AREAS[area].z) && nearestNode(node, player, true)) || findT(area)),
    });
    const qG = (t, key) => ({ grp: key, t, prog: () => grpProg(key, GROUPS[key].n), done: () => S[key] <= 0, target: () => groupT() });
    const qBoss = (t, id) => ({ ...qWatchBoss(t, id, () => wolves.find((o) => o.bid === id) || (regAt(player.x, player.z) === REG[BOSSES[id].rg] ? BOSSES[id].home : rOut(REG[BOSSES[id].rg]))) });
    const qPop = (n) => ({ t: `村を${n}人にしよう`, prog: () => [Math.min(n, S.pop), n], done: () => S.pop >= n, target: () => (freeBeds() > 0 ? wildT_() : nearestOf(pads.filter((p) => bedsOf(p) > 0 && padActive(p)).map(padPos))) });
    const std = (c, gapT, findTxt, a3, a4, grp, lmId, bossT, pop) => {
      const rg = REGIONS.find((r) => r.ch === c), [f1, f2] = chFurn(c);
      const head = [qB(gapT, rg.gap), qFind(findTxt, rg.id), qB(`${AREAS[rg.id].name}にキャンプを建てよう`, 'camp_' + rg.id), a3, a4, qF(f1), grp,
        qB(LANDMARKS[lmId].qs[0], lmId), AXE_Q[c] ? qU(AXE_Q[c]) : qTrain(c)];
      // 最終章は「人数・仲間の修行」を先にして、冬の王をたおしたらすぐ永遠の灯をともす（クライマックスを続けて）。かまどは前半の Lv25 で最大
      return c === 10 ? [...head, qPop(pop), qTrain(c), bossT, qB(LANDMARKS[lmId].qs[1], lmId, 2)]
        : [...head, bossT, qPop(pop), qF(f2), qB(LANDMARKS[lmId].qs[1], lmId, 2)];
    };
    const list = [
      ...std(4, '雪原の東の果て、岩の門をくだこう', '冬の王を探して、火の谷へ行こう',
        qIn('溶岩のそばで黒曜石を掘って、村の資材置き場へ', 'obsidian', 'obsidian', 10, 'lava'), qB('黒曜石の採掘場を建てよう', 'obsmine'),
        qG('火の谷に取り残された鉱夫たちを助けよう', 'miners'), 'forge', qBoss('溶岩の大猪をたおそう', 'boar'), 70),
      ...std(5, '北東の凍った倒木をどかそう', '冬の王を探して、樹氷の森へ行こう',
        qFind('森の奥の千年樹を見つけよう', 'bigtree'), qB('森にも木こり小屋を建てて、伐採を任せよう', 'lumber2'),
        qG('森で迷子になった子どもたちを探そう', 'kids'), 'shrine', qBoss('森の主・大ヘラジカをたおそう', 'elk'), 80),
      ...std(6, '雪原の北の果て、雪崩の跡を掘りかえそう', '冬の王を探して、北の古い砦へ行こう',
        qIn('砦のがらくたの山から歯車を集めて、村の資材置き場へ', 'gear', 'scrap', 10, 'ruins'), qB('歯車工房を建てて、歯車集めを任せよう', 'gearworks'),
        qG('砦に立てこもった兵士たちを助けよう', 'soldiers'), 'engine', qBoss('砦を守る氷のゴーレムをたおそう', 'golem'), 90),
      ...std(7, '北西の氷壁に道をひらこう', '冬の王を探して、オーロラの高原へ行こう',
        qIn('夜にだけ光る星のかけらを集めて、村の資材置き場へ', 'star', 'star', 8, 'aurora'), qB('星見小屋を建てて、星のかけら拾いを任せよう', 'starhut'),
        qG('吹雪で迷った遊牧の民を助けよう', 'nomads'), 'observatory', qBoss('オーロラの白狐をたおそう', 'fox'), 100),
      ...std(8, '雪原の西の果て、雪の壁をくずそう', '冬の王を探して、雪男の山へ行こう',
        qFind('山の奥の、雪男のほら穴を見つけよう', 'cavern'), qB('山小屋を建てよう', 'yhut'),
        qG('雪崩に巻きこまれた登山隊を助けよう', 'climbers'), 'beaconpk', qBoss('雪男をたおそう', 'yeti'), 110),
      ...std(9, '南西の凍った川に橋をかけよう', '冬の王を探して、凍った都へ行こう',
        qFind('都の真ん中の、凍った噴水の広場を見つけよう', 'plaza'), qB('都にも歯車工房を建てよう', 'gearworks2'),
        qG('家に閉じこめられた都の人たちを助けよう', 'citizens'), 'clock', qBoss('都を見張る鋼の番人をたおそう', 'warden'), 125),
      ...std(10, '南東の果て、島への氷の道をひらこう', '冬の王がいる、海のむこうの島へ行こう',
        qFind('氷の塔の入り口を見つけよう', 'gate'), { t: 'のろし台を2つ建てて、塔のまわりを暖めよう', prog: () => [(S.built.beacon3 ? 1 : 0) + (S.built.beacon4 ? 1 : 0), 2], done: () => S.built.beacon3 > 0 && S.built.beacon4 > 0, target: () => nearestOf(['beacon3', 'beacon4'].map((id) => padT(id)()).filter(Boolean)) },
        qG('塔に囚われた旅人たちを助けよう', 'captives'), 'flame', qBoss('塔の主、冬の王をたおそう', 'king'), 140),
    ];
    // 第6〜10章は、同じ並びの中の1つを章ごとの遊びに差しかえる（クエストの数と番号は同じ）
    const at = (q, o) => { list[q - CH[4]] = o; };
    at(Q6, { t: '砦の部品を5つ集めて、暖房機関を直そう', prog: () => [Math.min(5, S.parts6.length), 5],
      done: () => S.parts6.length >= 5 && (lmDone('engine'), true),
      target: () => nearestOf(parts6.filter((_, i) => !S.parts6.includes(i))) });
    at(Q7, { t: '夜の光の道をたどって、星の泉へ行こう', done: () => !!S.found.starpool,
      target: () => (regAt(player.x, player.z) !== REG.aurora ? findT('aurora') : pathK() ? path7Next() : PATH7[0]) });
    at(Q8, { grp: 'climbers', t: 'のろしを3つ灯して、登山隊を助けよう',
      prog: () => (S.cairns8.length < 3 ? [S.cairns8.length, 3, 'のろし '] : [...grpProg('climbers', GROUPS.climbers.n), '登山隊 ']),
      done: () => S.climbers <= 0, target: () => (S.cairns8.length < 3 ? (regAt(player.x, player.z) === REG.yeti ? nextCairn() : findT('yeti')) : groupT()) });
    at(Q9, { grp: 'citizens', t: 'たいまつで扉をとかして、都の人を助けよう', prog: () => grpProg('citizens', GROUPS.citizens.n),
      done: () => S.citizens <= 0,
      target: () => (people.some((o) => o.state === 'wild' && o.caravan === 'citizens') || S.doors9.length >= DOORS9.length ? groupT() : regAt(player.x, player.z) !== REG.city ? findT('city') : torchT > 0 ? nextDoor() : BRAZ9) });
    at(Q10, { t: '灯のかけらを5つ集めて、永遠の灯の台座を築こう', prog: () => [Math.min(5, S.embers10 || 0), 5],
      done: () => (S.embers10 || 0) >= 5 && (lmDone('flame'), true),
      target: () => {
        const left = 5 - (S.embers10 || 0), c = wispCarried();
        if (left <= 0) return null;
        if (c > 0 && (c >= left || !nextWisp())) return { x: FLAME10.x, z: FLAME10.z };
        return regAt(player.x, player.z) === REG.tower ? nextWisp() || { x: FLAME10.x, z: FLAME10.z } : findT('tower');
      } });
    at(QF, { t: '王の火を持って、氷の塔の中へ入ろう', done: () => (S.built.flame || 0) >= 2,
      target: () => (regAt(player.x, player.z) === REG.tower ? tdoorStand : findT('tower')) });
    return list;
  }
  // 修行のクエストの矢印: 仲間がいなければ村（🤝 で呼ぶ）、いれば いまの修行の場所（歩く・オオカミは場所なし）
  function trainT() {
    if (!allies().length) return zoneOf(player.x, player.z) !== 0 ? { x: 0, z: 3 } : null;
    const T = curTrain();
    if (!T) return null;
    if (T.k === 'bath') return AREAS.spring;
    if (T.k === 'fall') return AREAS.falls;
    if (T.k === 'fire') return { x: 0, z: 3 };
    return null;
  }
  // 助けを待つ人たち（団体は寝床が足りなくても詰め合って受け入れるので、いれば必ずその人へ。いなければ建てられる寝床へ）
  function groupT() {
    const t = wildT_();
    if (t) return t;
    return nearestOf(pads.filter((p) => bedsOf(p) > 0 && padActive(p)).map(padPos));
  }
  function nearestOf(list) {
    let best = null, bd = 1e9;
    for (const o of list) { const d = Math.hypot(o.x - player.x, o.z - player.z); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  // ガイド（足元の矢印 + 目的地のマーカー）
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.6); arrowShape.lineTo(0.45, 0); arrowShape.lineTo(0.16, 0.05); arrowShape.lineTo(0.16, -0.45);
  arrowShape.lineTo(-0.16, -0.45); arrowShape.lineTo(-0.16, 0.05); arrowShape.lineTo(-0.45, 0); arrowShape.closePath();
  const guide = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false }));
  guide.renderOrder = 3; scene.add(guide);
  const marker = new THREE.Mesh(Cone(0.35, 0.7, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
  scene.add(marker);

  // =====================================================================
  // 進行
  // =====================================================================
  let toastT = 0;
  function say(msg, s = 2.8) { ui.toast = msg; toastT = s; }


  // ---- 最後: 永遠の灯がともる場面 → 春が来た → エンドロール ----
  // cine: 場面の経過秒と、灯の位置。カメラは灯へ寄ってから、雪原を見わたす高さまで上がる
  let cine = null, springK = S.spring ? 1 : 0;
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0xff9a3a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false });
  const mringMat = new THREE.MeshBasicMaterial({ color: 0xc8ffb0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const waveMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  // ---- 雪解け: 灯から広がる前線（meltR）の内側の地面を、草地と雪解け水の色に変え、花を咲かせる ----
  let melt = null; // { x, z, r, col: 春の地面の色 }
  const FLOWER_N = 900;
  let flowers = null, flowerAt = null;
  function springGround() {
    const pos = groundGeo.attributes.position, out = new Float32Array(groundBase.length), c = new THREE.Color(), hsl = {};
    const grass = new THREE.Color(), water = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), n = Math.sin(x * 0.9 + z * 0.4) * Math.cos(z * 0.7 - x * 0.3) * 0.5 + 0.5, n2 = Math.sin(x * 0.13 - z * 0.21) * 0.5 + 0.5;
      c.setRGB(groundBase[i * 3], groundBase[i * 3 + 1], groundBase[i * 3 + 2]).getHSL(hsl);
      grass.setHSL(0.24 + n2 * 0.07, 0.42 + n * 0.12, 0.5 + n * 0.1);
      if (hsl.s > 0.5 && hsl.h > 0.5 && hsl.h < 0.6) c.lerp(water.setHSL(0.56, 0.62, 0.55 + n * 0.08), 0.85); // 凍った湖や海は、とけて青い水に
      else if (hsl.l > 0.84) c.copy(grass); // 雪原は草地に
      else c.lerp(grass, 0.35); // 岩場や各地方の地面は少しだけ緑に
      out[i * 3] = c.r; out[i * 3 + 1] = c.g; out[i * 3 + 2] = c.b;
    }
    return out;
  }
  function makeFlowers() {
    const geo = Ico(0.16), mat = new THREE.MeshLambertMaterial({ flatShading: true });
    flowers = new THREE.InstancedMesh(geo, mat, FLOWER_N);
    flowerAt = [];
    const FC = [0xff8fb8, 0xffd24a, 0xffffff, 0xc89bff, 0xff7a6a, 0x9ad8ff].map((h) => new THREE.Color(h));
    const rnd = R, T = W(REG.tower, -8, 0);
    for (let i = 0; i < FLOWER_N; i++) {
      // 村と雪原に多め、灯のまわりにも
      const far = i % 5 === 0, a = rnd() * TAU, r = far ? 4 + rnd() * 30 : 6 + Math.sqrt(rnd()) * 110;
      const x = (far ? T.x : 0) + Math.cos(a) * r, z = (far ? T.z : 0) + Math.sin(a) * r;
      flowerAt.push({ x, z, y: groundH(x, z) + 0.12, s: 0.7 + rnd() * 0.8 });
      flowers.setColorAt(i, FC[i % FC.length]);
    }
    scene.add(flowers);
  }
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sc = new V3();
  function setMelt(r) {
    if (!groundGeo) return;
    if (!melt.col) melt.col = springGround();
    if (!flowers) makeFlowers();
    const pos = groundGeo.attributes.position, ca = groundGeo.attributes.color, a = ca.array, b = groundBase, sp = melt.col;
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(pos.getX(i) - melt.x, pos.getZ(i) - melt.z), k = sstep(r, r - 18, d);
      const j = i * 3;
      a[j] = b[j] + (sp[j] - b[j]) * k; a[j + 1] = b[j + 1] + (sp[j + 1] - b[j + 1]) * k; a[j + 2] = b[j + 2] + (sp[j + 2] - b[j + 2]) * k;
    }
    ca.needsUpdate = true;
    for (let i = 0; i < FLOWER_N; i++) {
      const f = flowerAt[i], k = sstep(r - 4, r - 14, Math.hypot(f.x - melt.x, f.z - melt.z));
      _sc.setScalar(Math.max(0.0001, k * f.s));
      _m4.compose(_a.set(f.x, f.y, f.z), _q, _sc);
      flowers.setMatrixAt(i, _m4);
    }
    flowers.instanceMatrix.needsUpdate = true;
  }
  // 住人が喜ぶ: かまどのまわりに集まって、手を上げて跳ねる。ときどき歓声のふきだし
  const CHEERS = ['🎉 春だ！', 'やったー！', '🌸 花が咲いた！', 'あたたかい！', 'ばんざい！', '雪がとけた！', 'ありがとう！', '🎶 ラララ'];
  function startParty(c) {
    const list = people.filter((o) => o.state !== 'wild' && o.p);
    // かまどのまわりに輪になって並ぶ（資材置き場の上はあける）
    const spots = [];
    for (let ring = 0; spots.length < list.length && ring < 30; ring++) {
      const r = 4.6 + ring * 1.25, cap = Math.floor((TAU * r) / 1.1);
      for (let n = 0; n < cap && spots.length < list.length; n++) {
        const a = (n / cap) * TAU + ring * 0.4, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (!nearPileArea(x, z)) spots.push([x, z]);
      }
    }
    c.party = list.map((o, i) => ({ o, fx: o.p.g.position.x, fz: o.p.g.position.z, tx: spots[i][0], tz: spots[i][1], ph: R() * TAU }));
    c.cheers = Array.from({ length: 6 }, () => { const L = mkLabel('cheer'); return { L, who: null, t: R() * 2 }; });
  }
  function updParty(c, dt) {
    const k = smooth(0, 2.5, c.t - c.partyT);
    for (const P of c.party) {
      const g = P.o.p.g, x = P.fx + (P.tx - P.fx) * k, z = P.fz + (P.tz - P.fz) * k;
      const jump = k >= 1 ? Math.abs(Math.sin(c.t * 5 + P.ph)) * 0.55 : 0;
      g.position.set(x, jump, z);
      if (k >= 1) {
        g.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
        const p = P.o.p;
        p.armL.rotation.x = p.armR.rotation.x = -2.7; p.armL.rotation.z = -0.3 - Math.sin(c.t * 8 + P.ph) * 0.25; p.armR.rotation.z = -p.armL.rotation.z;
        p.legL.rotation.x = p.legR.rotation.x = 0;
      }
    }
    if (k < 1 || !c.party.length) return;
    for (const C of c.cheers) {
      C.t -= dt;
      if (C.t <= 0) { C.who = c.party[Math.floor(R() * c.party.length)]; C.L.set(CHEERS[Math.floor(R() * CHEERS.length)]); C.t = 1.6 + R() * 1.4; }
      if (!C.who) continue;
      const g = C.who.o.p.g.position;
      C.L.pos.set(g.x, 2.4, g.z); C.L.show = true;
    }
  }

  function finale() {
    S.spring = true; save();
    // 灯は塔のてっぺんにともる。カメラは塔の入り口の側から見上げる
    const c = TOWER_C;
    cine = { t: 0, x: c.x, z: c.z, ang: Math.atan2(TDOOR.ox, TDOOR.oz), tower: true };
    towerWinsLit();
    melt = { x: c.x, z: c.z, r: 0, col: melt?.col };
    // プレイの記録（まとめ画面）。クリア済みのセーブで場面を見なおすときは上書きしない
    S.chDay = { ...(S.chDay || {}) }; if (S.chDay[10] == null) S.chDay[10] = S.day; if (!S.clearAt) S.clearAt = Date.now();
    springK = 0;
    ui.scene = null;
    ui.cine = true;
    snd.play('ignite');
  }
  function updFinale(dt) {
    if (!cine) return;
    const c = cine;
    c.t += dt;
    player.hp = hpMax(); player.warmth = Math.max(player.warmth, 60);
    if (!c.pillar && c.t > 1.3) {
      c.pillar = new THREE.Mesh(c.tower ? new THREE.CylinderGeometry(1.8, 2.8, 110, 20, 1, true).translate(0, 55, 0) : new THREE.CylinderGeometry(1.1, 1.8, 70, 20, 1, true).translate(0, 35, 0), pillarMat);
      c.pillar.position.set(c.x, c.tower ? 46 : 0, c.z); scene.add(c.pillar); // 塔のときはてっぺんから立ちのぼる
      burst(c.x, c.z, 0xffd27a, 40, c.tower ? 50 : 1.2); camShake = 0.9;
    }
    if (c.pillar) {
      const k = Math.min(1, (c.t - 1.3) / 1.4), fade = c.t > 13 ? Math.max(0.25, 1 - (c.t - 13) / 4) : 1;
      c.pillar.scale.set(1 + 0.12 * Math.sin(c.t * 9), Math.max(0.001, 1 - (1 - k) ** 3), 1 + 0.12 * Math.sin(c.t * 9));
      pillarMat.opacity = 0.6 * k * fade;
      c.pillar.rotation.y += dt * 2;
    }
    if (!c.wave && c.t > 3) {
      c.wave = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2), waveMat);
      c.wave.position.set(c.x, 0.4, c.z); scene.add(c.wave);
      snd.play('chapter');
    }
    if (c.wave) {
      const k = Math.min(1, (c.t - 3) / 6.5);
      c.wave.scale.setScalar(2 + (1 - (1 - k) ** 2) * 300);
      waveMat.opacity = 0.85 * (1 - k);
      springK = Math.max(springK, smooth(0, 1, k));
      if (k >= 1 && c.wave.visible) c.wave.visible = false;
    }
    // 雪解けの前線: 3秒から灯を中心に広がり、村（約190m先）には12秒ごろ届く。0.1秒ごとに地面を塗りかえる
    if (c.t > 3 && melt.r < 340) {
      c.meltT = (c.meltT || 0) - dt;
      if (c.meltT <= 0) { c.meltT = 0.1; melt.r = (c.t - 3) * 21; setMelt(melt.r); }
      if (!c.mring) { c.mring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2), mringMat); c.mring.position.set(c.x, 0.35, c.z); scene.add(c.mring); }
      c.mring.scale.setScalar(Math.max(1, melt.r - 6)); mringMat.opacity = 0.5;
    } else if (c.mring && c.mring.visible) { c.mring.visible = false; }
    if (!c.title && c.t > 9) { c.title = true; chapterFx(11, 10, c); }
    // 13秒から村: 住人がかまどのまわりに集まって喜ぶ。花火も上がる
    if (!c.party && c.t > 13) { c.partyT = c.t; startParty(c); keeperParty = true; }
    if (c.party) {
      updParty(c, dt);
      c.fwT = (c.fwT ?? 1.5) - dt;
      if (c.fwT <= 0 && c.t < 40) { c.fwT = 0.7 + R() * 0.6; const a = R() * TAU, d = 6 + R() * 10; firework(Math.cos(a) * d, Math.sin(a) * d - 4, FW_COL[Math.floor(R() * FW_COL.length)]); }
    }
    // みんなで灯を守っていく場面 → とじたらエンドロール
    if (!c.story && c.t > 25) { c.story = true; playScene(11); return; }
    if (c.story && !c.roll && !ui.scene) { c.roll = true; rollCredits(); }
  }
  // エンドロールに流す記録
  function creditsData() {
    const GN = { caravan: 'キャラバンの人', wreck: '難破船の人', travel: '旅の人' };
    return {
      day: S.day, pop: S.pop, flv: flv(), blizzDone: S.blizzDone, dogs: dogCount(), q: S.q, qmax: QUESTS.length, ended: !!S.ended,
      rescued: Object.entries(GROUPS).map(([k, g]) => [g.name || GN[k], g.n - Math.max(0, S[k] || 0)]),
      bosses: [['🐺 白い大狼', S.bossKills || 0], ...Object.entries(BOSSES).map(([id, B]) => [B.name, S['k_' + id] || 0])],
    };
  }
  function rollCredits() {
    const KAN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'], sm = creditsData();
    const chapters = [`🔥 第一章　はじまりの村`, ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `${CH_ICON[n]} 第${KAN[n]}章　${CH_NAME[n]}`)];
    const folk = sm.rescued.map(([nm, n]) => `${nm}　${n}人`);
    const bosses = sm.bosses.map(([nm, n]) => `${nm}${n > 1 ? `　×${n}` : ''}`);
    const rec = [`📅 ${sm.day}日目に春をむかえた`, `👥 村の住人　${sm.pop}人`, `🔥 かまど　Lv${sm.flv}`, `🌨️ 乗りこえた寒波　${sm.blizzDone}回`];
    if (sm.dogs) rec.push(`🐕 犬ぞりの仲間　${sm.dogs}匹`);
    ui.credits = {
      k: (ui.credits?.k || 0) + 1,
      sections: [
        { h: '旅のあゆみ', rows: chapters },
        { h: '助けた人たち', rows: folk },
        { h: '鎮めたものたち', rows: bosses },
        { h: '村の記録', rows: rec },
        { h: '', rows: [`👑 灯守りの王は、村のみんなと灯を守っている`, `🌸 雪どけの水が川になり、村に春の歌がひびく`] },
      ],
    };
    snd.play('ending');
  }
  // エンドロールを閉じて、春の村で遊びつづける
  function endCredits() {
    if (!cine && !ui.credits) return;
    if (cine) {
      for (const m of [cine.pillar, cine.wave, cine.mring]) if (m) { scene.remove(m); m.geometry.dispose(); }
      for (const C of cine.cheers || []) C.L.kill();
      cine = null;
    }
    if (melt) { melt.r = 1e4; setMelt(1e4); }
    keeperParty = false;
    springK = 1;
    ui.credits = null; ui.cine = false; ui.chapter = null;
    S.ended = true; save();
    ui.summaryOpen = true; // エンドロールのあとは、プレイのまとめ画面へ
  }
  let blizz = 0, blizzWarn = false; // blizz: 残り秒
  let wasNight = null;
  let saveT = 5, uiT = 0, jobT = 0, stepT = 0, bossT = 0;

  // 荷降ろしは資材置き場の近くでだけできる（地面には置かない）
  function dropAll() {
    if (!player.carrier.n || player.dump) return;
    if (nearPileArea(player.x, player.z)) { player.dump = 'pile'; say('📦 資材置き場に降ろした', 2.2); }
    else if (nearCart(player.x, player.z)) { player.dump = 'cart'; say('🛤️ トロッコに積んだ。村の資材置き場へ運ぶよ', 2.6); }
    else return;
    player.noPick = true;
    snd.play('drop');
  }

  function collapse(why) {
    stopPlay();
    // 背中の荷物は失う（何を失ったかを画面に出す）
    const lost = {};
    for (const it of player.carrier.items) { lost[it.type] = (lost[it.type] || 0) + 1; dbgAdd('spend', 'lost_faint', it.type); }
    const dogs = DOGS.filter((d) => d.state === 'follow').length;
    player.carrier.clear(); player.dump = null;
    dogsLost(); const ex = extrasLost();
    const folk = folkLost();
    // 雪原で倒れたら、前哨キャンプがあればそこで目覚める
    const op = zoneOf(player.x, player.z) === 2 ? nearestOf(pads.filter((p) => p.kind === 'outpost' && S.built[p.id])) : null, atOp = !!op;
    if (atOp) { player.x = op.x; player.z = op.z + 2.2; } else { player.x = 0; player.z = 3.2; }
    player.vx = player.vz = 0;
    player.warmth = 70; player.hp = hpMax();
    ui.faint++; S.faints = (S.faints || 0) + 1;
    snd.play('faint');
    const msg = atOp ? why.replace('かまどのそば', op.title || '前哨キャンプ') : why;
    ui.lost = { k: (ui.lost?.k || 0) + 1, why: msg, items: TYPES.filter((t) => lost[t]).map((t) => ({ icon: ICON[t], n: lost[t] })), dogs, pets: ex.pet, wisps: ex.wisp, folk };
  }
  // 今いる場所（名所 / 村 / 峠 / 雪原）
  function areaAt(x, z) {
    for (const k in AREAS) { const A = AREAS[k]; if (Math.hypot(x - A.x, z - A.z) < A.r) return k; }
    return null;
  }
  const onIce = (x, z) => Math.hypot(x - AREAS.lake.x, z - AREAS.lake.z) < LAKE_R - 0.5
    || (z > SEA_Z + 1 && Math.hypot(x - AREAS.cape.x, z - AREAS.cape.z) > 6.5 && Math.hypot(x - AREAS.wreck.x, z - AREAS.wreck.z) > 6) // 凍った海
    || Math.hypot(x - AREAS.plaza.x, z - AREAS.plaza.z) < 7.5; // 凍った都の広場

  // ---- 地方の仕掛け ----
  //  火の谷: 湯気の噴き出し口がときどき噴く / 高原: 横風 / 雪男の山: 雪崩の雪玉 / 氷の塔: 昼も氷のオオカミ
  let iceWolfT = 6;
  function knock(o, fx, fz, k) { const d = Math.hypot(o.x - fx, o.z - fz) || 1; o.x += ((o.x - fx) / d) * k; o.z += ((o.z - fz) / d) * k; pushOut(o, 0.35); }
  function hitPlayer(fx, fz, k = 2.5) {
    if (player.hurtCd > 0 || chSafe > 0) return;
    stopPlay();
    player.hp -= 1; player.hurt = 0.3; player.hurtCd = 1; ui.hit++; snd.play('hurt');
    knock(player, fx, fz, k);
  }
  function updRegions(dt, night) {
    chSafe = Math.max(0, chSafe - dt);
    player.hurtCd = Math.max(0, (player.hurtCd || 0) - dt);
    const rg = regAt(player.x, player.z);
    // 噴き出し口（9 秒周期: 0〜1.4 秒ぼこぼこ、1.4〜3 秒噴く）
    const nearV = Math.hypot(player.x - REG.volcano.cx, player.z - REG.volcano.cz) < 70;
    for (const v of vents) {
      v.ph = (v.ph + dt) % 9;
      const erupt = v.ph > 1.4 && v.ph < 3;
      v.col.visible = nearV && erupt;
      if (!nearV) continue;
      if (v.ph < 1.4 && Math.floor(v.ph * 4) !== Math.floor((v.ph - dt) * 4)) burst(v.x, v.z, 0xdddddd, 3, 0.3);
      if (erupt) {
        const k = Math.sin(((v.ph - 1.4) / 1.6) * Math.PI);
        v.col.scale.set(0.8 + k * 0.4, 0.5 + k * 6, 0.8 + k * 0.4); v.col.material.opacity = 0.4 + k * 0.4;
        if (!v.hit && Math.hypot(player.x - v.x, player.z - v.z) < 1.9) { v.hit = true; hitPlayer(v.x, v.z, 3); say('♨️ 熱い！噴き出し口がぼこぼこしたら離れよう', 2.5); }
        if (v.ph - dt <= 1.4) sAt('gust', v.x, v.z, 0.6);
      } else v.hit = false;
    }
    // 高原の横風（強くなったり弱くなったり）
    if (rg === REG.aurora) {
      const w = (0.6 + 0.6 * Math.sin(S.time * 0.35)) * 2.2;
      player.x += -rg.uz * w * dt; player.z += rg.ux * w * dt; pushOut(player, 0.35);
    }
    // 雪崩の雪玉
    if (rg === REG.yeti && S.q >= CH[8] + 1) {
      avalanche.t -= dt;
      if (avalanche.t <= 0) {
        avalanche.t = 3 + R() * 3;
        const s0 = (R() - 0.5) * 40, from = W(rg, 27, s0), r = 1.1 + R() * 0.7;
        if (inReg(rg, from.x, from.z, r)) {
          const m = new THREE.Mesh(ballGeo, ballMat); m.scale.setScalar(r); m.castShadow = true; scene.add(m);
          avalanche.list.push({ m, x: from.x, z: from.z, r, t: 0 });
          sAt('gust', from.x, from.z, 0.8);
        }
      }
    }
    for (let i = avalanche.list.length - 1; i >= 0; i--) {
      const b = avalanche.list[i], R0 = REG.yeti;
      b.t += dt; b.x -= R0.ux * 7 * dt; b.z -= R0.uz * 7 * dt;
      b.m.position.set(b.x, b.r * 0.9, b.z); b.m.rotation.x -= dt * 6;
      b.m.rotation.y = Math.atan2(R0.ux, R0.uz);
      if (Math.hypot(player.x - b.x, player.z - b.z) < b.r + 0.4) hitPlayer(b.x - R0.ux, b.z - R0.uz, 3);
      if (b.t > 8 || !inReg(R0, b.x, b.z, -1)) { burst(b.x, b.z, 0xffffff, 10, 0.8); scene.remove(b.m); avalanche.list.splice(i, 1); }
    }
    // 氷の塔のまわりは昼でも氷のオオカミが出る
    if (rg === REG.tower && S.q >= CH[10] + 1 && !inHeat(player.x, player.z)) {
      iceWolfT -= dt;
      if (iceWolfT <= 0 && wolves.filter((o) => o.ice).length < 3) {
        iceWolfT = 8 + R() * 5;
        const a = R() * TAU, q = { x: player.x + Math.cos(a) * 16, z: player.z + Math.sin(a) * 16 };
        clampWorld(q, 0.5);
        const o = spawnWolf('wild', q.x, q.z); o.ice = true; o.w.mat?.color.setHex(0xbfe3f2);
      }
    }
  }

  function update(dt) {
    // 冬の王の場面のあいだは、世界を止める（襲われない・寒さも燃料も減らない）
    if (kc) {
      updKCine(dt); updFlights(dt); updTweens(dt);
      return { night: S.time > NIGHT_START && S.time < NIGHT_END };
    }
    // ---- 時間 ----
    S.time += dt;
    if (S.time >= DAY_LEN) {
      S.time -= DAY_LEN; S.day++; S.best = Math.max(S.best, S.day);
      dbgLog();
      say(`☀️ 朝が来た — ${S.day}日目`); snd.play('morning'); save();
    }
    const night = S.time > NIGHT_START && S.time < NIGHT_END;
    if (wasNight !== null && night && !wasNight && wolvesOn()) { say('🌙 夜が来た…オオカミに気をつけて', 3.5); snd.play('howl'); }
    wasNight = night;
    // 寒波
    if (S.q >= 15 && !S.spring) {
      if (!S.nextBlizz) S.nextBlizz = S.day + 1;
      if (!blizz && S.day >= S.nextBlizz && S.time > 14 && S.time < 30 && !blizzWarn && !wishOn('sun')) { blizzWarn = true; say('⚠️ 寒波が来る！かまどに燃料を貯めておこう', 4); snd.play('warn'); }
      if (wishOn('sun')) blizzWarn = false;
      if (!blizz && blizzWarn && S.time >= 30) { blizz = 50; blizzWarn = false; say('🌨️ 寒波！燃料の減りも寒さも2倍', 4); snd.play('gust'); }
    }
    if (blizz > 0) {
      blizz -= dt;
      if (blizz <= 0) { blizz = 0; S.blizzDone++; S.nextBlizz = S.day + 2 + Math.floor(R() * 2); say('🌤️ 寒波を乗りこえた！'); snd.play('calm'); save(); }
    }
    // ---- かまど ----
    stokeBudget = Math.min(FUEL.coal * 2, stokeBudget + dt * STOKE_RATE[S.built.stoker || 0]);
    if (S.fuel > 0) {
      S.fuel -= dt * 0.7 * (1 + fuelPop() * 0.03) * (blizz ? 2 : 1) * (night ? 1.25 : 1);
      if (S.fuel <= 0) { S.fuel = 0; say('⚠️ かまどの火が消えた！みんな凍えている', 4); snd.play('out'); }
    }
    heat.cur += (heatTarget() - heat.cur) * Math.min(1, dt * 2.5);

    // ---- プレイヤー ----
    let jx = joy.x, jz = joy.z;
    if (keys.has('a') || keys.has('arrowleft')) jx -= 1;
    if (keys.has('d') || keys.has('arrowright')) jx += 1;
    if (keys.has('w') || keys.has('arrowup')) jz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) jz += 1;
    if (cine || fairy || enter) jx = jz = 0; // 塔へ入る場面・点火の場面・エンドロール・妖精が贈り物を届ける間は動かない
    if (play && (cine || Math.hypot(jx, jz) > 0.1)) stopPlay(); // 飾りで遊んでいる間に動かしたらやめる
    if (play) { jx = jz = 0; player.vx = player.vz = 0; }
    const jl = Math.hypot(jx, jz);
    if (jl > 1) { jx /= jl; jz /= jl; }
    const cold = player.warmth < 25;
    // 村の外（雪原・各地方）では犬ぞりに乗る。肉が切れると犬がへばってブーツ Lv10 の速さまで落ちる
    const nDog = hitched(), wasRiding = riding;
    riding = nDog > 0 && !S.sledOff && zoneOf(player.x, player.z) === 2;
    if (riding && !wasRiding) { hungry = false; sledHunger = 0; }
    if (hungry && player.carrier.count('meat') > 0) hungry = false;
    const bk = bootK(up('boots')), tK = riding ? (hungry ? Math.max(bk, bootK(UPS.boots.max)) : dogK(nDog)) : bk;
    player.spK = riding ? player.spK + (tK - player.spK) * Math.min(1, dt * (tK > player.spK ? 3 : 0.8)) : bk;
    const spd = 5.6 * player.spK * (cold ? 0.7 : 1);
    player.moving = jl > 0.1;
    if (riding && player.moving) feedDogs(dt, nDog);
    // 氷の上はすべる（入力にゆっくり追いつく）
    const ice = onIce(player.x, player.z), tvx = player.moving ? jx * spd : 0, tvz = player.moving ? jz * spd : 0;
    const ik = ice ? Math.min(1, dt * 1.6) : 1;
    player.vx = (player.vx || 0) + (tvx - (player.vx || 0)) * ik;
    player.vz = (player.vz || 0) + (tvz - (player.vz || 0)) * ik;
    if (Math.hypot(player.vx, player.vz) > 0.05) {
      const ox = player.x, oz = player.z;
      player.x += player.vx * dt; player.z += player.vz * dt;
      pushOut(player, 0.35);
      S.me[riding ? 'sled' : 'walk'] += Math.hypot(player.x - ox, player.z - oz);
      if (ice && dt > 0) { player.vx = (player.x - ox) / dt; player.vz = (player.z - oz) / dt; }
    }
    if (player.moving) {
      player.face = angLerp(player.face, Math.atan2(jx, jz), Math.min(1, dt * 14));
      stepT -= dt;
      if (stepT <= 0) { stepT = (riding ? 0.22 : 0.3) / player.spK; snd.play('step', (riding ? 0.5 : 0.8) + R() * 0.4); }
    }
    const hAt = play ? 1 : heatAt(player.x, player.z), warm = hAt > 0;
    if (warm) {
      player.warmth = Math.min(100, player.warmth + 30 * (hAt === 2 ? 0.4 + 0.6 * fireK() : 1) * dt); // 弱い火だと温まるのもゆっくり
      // 温泉に浸かるとハートが爆速で回復する（1秒で約3個）
      const bath = Math.hypot(player.x - AREAS.spring.x, player.z - AREAS.spring.z) < SPRING_R + 1 || !!(play && play.P.heal && play.t > play.n); // 村の温泉につかっても同じ
      const hp0 = player.hp;
      player.hp = Math.min(hpMax(), player.hp + (bath ? 3 : 0.5) * dt);
      if (bath && !inBath) S.me.baths++;
      inBath = bath;
      if (bath && hp0 < hpMax() && player.hp >= hpMax()) say('♨️ 温泉でハートが全回復した！', 2.5);
    } else {
      inBath = false;
      const shelter = Math.hypot(player.x, player.z) < 9 && !S.everLit ? 0.45 : 1;
      const ar = areaAt(player.x, player.z), wild = zoneOf(player.x, player.z) === 2 ? (ar ? AREAS[ar].cold : 1.25) : 1;
      if (!(chSafe > 0)) player.warmth -= 2.1 * (night ? 1.3 : 1) * (blizz ? 2.2 : 1) * (1 - coatK(up('coat'))) * shelter * wild * extraWarmK() * (S.spring ? 0.4 : 1) * (wishOn('warm') ? 0.5 : 1) * dt;
    }
    // 名所の発見
    {
      const ar = areaAt(player.x, player.z);
      if (ar && !S.found[ar]) {
        S.found[ar] = 1;
        say(`📍 ${AREAS[ar].icon} ${AREAS[ar].name}を見つけた！`, 3.5); snd.play('found');
        save();
      }
    }
    if (player.warmth <= 0) collapse('🥶 凍えて倒れてしまった… かまどのそばで目覚めた');
    if (player.hp <= 0) collapse('🐺 オオカミにやられた… かまどのそばで目覚めた');
    player.hurt = Math.max(0, player.hurt - dt);

    // 攻撃 > 採取
    player.swingCd -= dt;
    if (player.swingCd <= 0 && !play) {
      let tgt = null, bd = 1e9;
      for (const w of wolves) { const d = Math.hypot(w.x - player.x, w.z - player.z) - (w.rad || (w.boss ? 1.3 : 0)); if (d < 2.3 && d < bd) { bd = d; tgt = w; } }
      if (tgt) {
        player.swingCd = 0.45; pl.swing = 0.28;
        if (!player.moving) player.face = Math.atan2(tgt.x - player.x, tgt.z - player.z);
        hurtWolf(tgt, 1 + 0.6 * axeK(up('axe')), player.x, player.z, true);
      } else if (player.carrier.space() > 0) {
        const n = nodeInReach(player, 1.0);
        if (n) {
          player.swingCd = (n.type === 'wood' ? 0.42 : 0.6) / (1 + 0.18 * axeK(up('axe')));
          pl.swing = 0.28;
          if (!player.moving) player.face = Math.atan2(n.x - player.x, n.z - player.z);
          hitNode(n, player.carrier);
        }
      }
    }
    // 支払い・燃料投入・受け取り
    player.depCd -= dt;
    if (player.depCd <= 0) {
      // 続けて積み込む・積み下ろすほど速くなる（最初は 1 個ずつ、だんだん 1 回に何個も）
      const run = player.depRun || 0, n = Math.min(8, 1 + Math.floor(run / 12));
      let did = false;
      for (let k = 0; k < n; k++) {
        let d1 = false;
        const pad = padAt(player.x, player.z);
        const pileNear = pileAt(player.x, player.z);
        if (!pileNear) player.noPick = false;
        if (player.dump) {
          // 「降ろす」: 資材置き場へだけ置く。途中で置き場から離れたら、残りは背負ったまま
          const toC = player.dump === 'cart';
          const it = (toC ? nearCart(player.x, player.z) : nearPileArea(player.x, player.z)) ? player.carrier.take(() => true) : null;
          if (!it) player.dump = null;
          else (toC ? toCart : toPile)(it);
          d1 = !!it;
        } else if (pad) d1 = payPad(pad, player.carrier);
        else if (Math.hypot(player.x, player.z) < 3.2) d1 = feedFurnace(player.carrier, true);
        else if (pileNear && !player.noPick) d1 = takeFromPile(pileNear, player.carrier);
        if (!d1) break;
        did = true;
      }
      player.depRun = did ? run + 1 : 0;
      player.depCd = did ? Math.max(0.025, 0.06 / (1 + run * 0.05)) : 0.1;
    }
    // 落ちている肉を拾う
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.t += dt;
      const dd = Math.hypot(d.x - player.x, d.z - player.z);
      if (!d.away && dd > 3) d.away = true;
      if (d.away && !player.dump && d.t > 0.45 && dd < (d.mine ? 2.4 : 1.8) && player.carrier.space() > 0) {
        scene.remove(d.m); drops.splice(i, 1);
        snd.play('pick');
        player.carrier.add(d.type, d.m.position.clone());
        if (!d.mine) { S.me.got[d.type] = (S.me.got[d.type] || 0) + 1; dbgAdd('gain', 'player_drop', d.type); } // オオカミやボスが落とした物を拾った
      } else if (d.t > (d.mine ? 600 : 90)) { scene.remove(d.m); drops.splice(i, 1); }
    }
    if (S.wish?.t > 0) S.wish.t -= dt;
    if (play) updPlay(dt);
    else {
      pl.g.position.set(player.x, 0, player.z);
      pl.g.rotation.y = player.face;
      animPerson(pl, player.moving && !riding, dt);
      updCheer(dt);
    }
    updPlayLabels();
    player.carrier.update(dt);
    updDogs(dt, spd);

    // ---- 生存者 ----
    if (S.q >= 3) {
      wildT -= dt;
      if (wildT <= 0) { wildT = 25; if (people.filter((o) => o.state === 'wild' && !o.caravan).length < (anyPass() ? 3 : 2) && popRoom() > 0) spawnWild(); }
      spawnCaravan();
    }
    jobT -= dt;
    if (jobT <= 0) { jobT = 1; assignJobs(); }
    for (const o of people) updPerson(o, dt);
    updCart(dt);
    updSnowmen(dt);

    // ---- オオカミ ----
    if (night && wolvesOn()) {
      wolfT -= dt;
      const inReg_ = regAt(player.x, player.z), inWild = zoneOf(player.x, player.z) === 2 && !inReg_;
      const maxW = inWild ? Math.min(3 + Math.floor(S.day / 6), 7) : Math.min(2 + Math.floor(S.day / 2), 10);
      const cnt = wolves.filter((o) => o.kind === (inWild ? 'wild' : 'den')).length;
      if (wolfT <= 0 && cnt < maxW && !inReg_) { wolfT = (inWild ? 7 : 5) + R() * 4; if (!inWild || !inHeat(player.x, player.z)) spawnWolf(inWild ? 'wild' : 'den'); }
      // 白い大狼: クエストが来たら、夜ごとに巣に現れる（倒した夜から2日は出ない）
      if (S.q >= BOSS_Q && !wolves.some((o) => o.kind === 'boss') && S.day > (S.bossDay || 0) + 1) {
        spawnWolf('boss');
        if (Math.hypot(player.x - AREAS.den.x, player.z - AREAS.den.z) < 45) { say('🐺 白い大狼が巣に現れた！', 3.5); burst(AREAS.den.x, AREAS.den.z, 0xffffff, 20, 1.2); }
      }
    } else wolfT = 2;
    // 白熊: 第3章の途中から海岸にすむ（たおすと2日はいない）
    // 地方のボス: 道がひらいていて、クエストが来ていれば。たおすと 2 日はいない
    bossT -= dt;
    if (bossT <= 0) {
      bossT = 1;
      for (const id in BOSSES) {
        const B = BOSSES[id];
        if (id === 'king' && S.k_king) continue; // 元の姿に戻ったので、もう現れない
        if (S.q >= B.q && regOpen(REG[B.rg]) && !wolves.some((o) => o.bid === id) && S.day > (S['d_' + id] || 0) + 1) spawnWolf(id);
      }
    }
    updRegions(dt, night);
    updExtras(dt, night, spd);
    updKingMeet();
    updWolves(dt, night);
    updTowers(dt);
    updTrain(dt, night);

    // ---- 資源の再生 ----
    for (const n of nodes) {
      // 星のかけらは夜にだけ光る（昼は消えて、夜にまた出る）
      if (n.type === 'star') {
        if (!night && n.amt > 0) { n.amt = 0; n.regen = 4; n.full.visible = false; n.stub.visible = true; rebuildColliders(); }
        if (!night) continue;
      }
      if (n.amt <= 0) {
        n.regen -= dt;
        if (n.regen <= 0 && Math.hypot(n.x - player.x, n.z - player.z) > 2) {
          n.amt = n.max; n.full.visible = true; n.stub.visible = false; popIn(n.full, n.s); rebuildColliders();
        }
      }
      if (n.shake > 0) {
        n.shake = Math.max(0, n.shake - dt);
        n.full.rotation.z = Math.sin(n.shake * 60) * n.shake * 0.4;
      }
    }

    // ---- クエスト ----
    while (S.q < QUESTS.length && (markQBase(), QUESTS[S.q].done())) {
      const dq = QUESTS[S.q];
      S.q++;
      ui.questDone++;
      snd.play('quest');
      const nc = CH.indexOf(S.q, 2);
      if (S.q >= QUESTS.length) { S.chSeen = 11; finale(); }
      else if (nc >= 2 && nc <= 10) { if (S.chDay[nc - 1] == null) S.chDay[nc - 1] = S.day; S.chSeen = Math.max(S.chSeen, nc); S.ch2 = true; if (nc >= 3) S.ch3 = true; chapterFx(nc, nc - 1); }
      else say(`✅ 達成！ 次: ${QUESTS[S.q].t}`, 3.5);
      save();
    }

    updEpilogue(dt);
    updFlights(dt);
    updTweens(dt);
    updFairy(dt);
    updShop(dt);
    updFinale(dt);

    saveT -= dt;
    if (saveT <= 0) { saveT = 5; save(); }
    toastT -= dt;
    if (toastT <= 0 && ui.toast) ui.toast = '';
    return { night };
  }

  // =====================================================================
  // 見た目の更新
  // =====================================================================
  const camPos = new V3(0, 20, 18), camLook = new V3();
  let fairyCamK = 0;
  const tmpC = new THREE.Color();
  // 時刻 → 暗さ(0..1)。夕暮れ 84→106、夜明け 136→150 をなめらかにつなぐ
  const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const darkOf = (tm) => (tm < 120 ? smooth(84, 106, tm) : 1 - smooth(136, 150, tm));
  const PETAL = new THREE.Color(0xff9ec0), SPRING_SKY = new THREE.Color(0xffd3e2), DUSK_SKY = new THREE.Color(0xe9a88c), DUSK_SUN = new THREE.Color(0xffa860);
  let nightK = -1, blizK = 0, seaK = 0;
  const decoPads = pads.filter((p) => p.kind === 'deco');
  // 飾りのマスが出たら（住人の節目のご褒美）、置く物を選ぶまでゲームを止めてダイアログで選ばせる（古いセーブで選んでいないマスも）
  function decoForceCheck() {
    const p = ui.cine || ui.credits || ui.scene ? null : decoPads.find((q) => !padLevel(q) && !decoId(q) && padActive(q));
    if ((ui.decoForce?.pad || null) === (p?.id || null)) return;
    ui.decoForce = p ? {
      pad: p.id, pop: p.slot.pop,
      opts: p.slot.opts.map((id) => ({ id, icon: DECO[id].icon, name: DECO[id].name, desc: DECO[id].desc })),
    } : null;
    if (p) { joy.x = 0; joy.z = 0; keys.clear(); snd.play('level'); giftWait = Math.min(giftWait, 0.6); } // 閉じたらすぐ妖精が贈り物を届けに来る
  }
  function visuals(dt, night, t) {
    for (const p of decoPads) p.bld?.userData.tick?.(t);
    const dk = darkOf(S.time);
    nightK = nightK < 0 ? dk : nightK + (dk - nightK) * Math.min(1, dt * 3);
    blizK += ((blizz || kc?.storm ? 1 : 0) - blizK) * Math.min(1, dt * 0.7);
    seaK += ((regAt(player.x, player.z) && alongOf(regAt(player.x, player.z), player.x, player.z) > 134 ? regAt(player.x, player.z).fog : 0) + storm8() * 1.6 - seaK) * Math.min(1, dt * 0.8); // 海の上は霧が濃い。第8章の山道は吹雪
    const tw = 4 * nightK * (1 - nightK) * (1 - blizK); // 夕焼け・朝焼けの強さ
    tmpC.copy(DAY_SKY).lerp(NIGHT_SKY, nightK).lerp(BLIZ_SKY.clone().lerp(NIGHT_SKY, nightK * 0.8), blizK).lerp(DUSK_SKY, tw * 0.55);
    tmpC.lerp(SPRING_SKY, springK * 0.35 * (1 - nightK) * (1 - blizK)); // 春は空がほんのり桜色
    scene.background.copy(tmpC); scene.fog.color.copy(tmpC);
    const far = cine ? 110 * smooth(3, 9, cine.t) : 0; // 点火の場面では遠くまで見わたす
    scene.fog.near = 30 - 22 * blizK - 6 * nightK - 8 * seaK + far * 0.6; scene.fog.far = 90 - 55 * blizK - 20 * nightK - 22 * seaK + far;
    hemi.intensity = 1.7 - 1.25 * nightK - 0.3 * blizK;
    hemi.color.setHex(0xeef4ff).lerp(tmpC.setHex(0x6070a8), nightK);
    // オーロラ（高原の近くの夜と、ときどき来るオーロラの夜）: 空の光の帯は画面の上の端に重ねて（Svelte の .aurora）、地面もほんのり緑に照らす
    {
      const dA = Math.hypot(player.x - REG.aurora.cx, player.z - REG.aurora.cz);
      const op = nightK * (1 - blizK) * Math.max(0, Math.min(1, (90 - dA) / 40)) * (S.q >= CH[7] ? 1 : 0);
      aurK = Math.max(op, auroraNight ? nightK * (1 - blizK) : 0);
      if (aurK > 0.01) hemi.color.lerp(tmpC.setHex(0x5affb8), aurK * 0.45);
      const a = Math.round(aurK * 20) / 20;
      if (ui.aurora !== a) ui.aurora = a;
    }
    sun.intensity = 1.9 - 1.6 * nightK - 0.9 * blizK;
    sun.color.setHex(0xfff6ea).lerp(tmpC.setHex(0x8fa8ff), nightK).lerp(DUSK_SUN, tw * 0.7);
    // 太陽（夜は月）が東から西へ動き、影の向きと長さが変わる
    const th = TAU * (S.time - 50) / DAY_LEN;
    sun.position.set(player.x - Math.sin(th) * 20, 30 - 11 * (1 - Math.cos(th)) / 2, player.z + 12);
    sun.target.position.set(player.x, 0, player.z);

    // 3D のオーロラの帯は使わない（見下ろしのカメラでは画面の上がにごるだけだった）。溶岩のゆらめき
    for (const m of ribbons) m.visible = false;
    for (const L of lavaPools) { const k = 1 + Math.sin(t * 2 + L.x) * 0.08; L.m.scale.set(k, 1, k); }
    // 炎
    const on = lit();
    const fl = Math.sin(t * 13) * 0.06 + Math.sin(t * 7.3) * 0.05;
    for (const f of flames) {
      const fo = on || f.always;
      const s = fo ? f.base * (1 + fl) : 0.001;
      f.f.scale.set(s, fo ? s * (1 + Math.sin(t * 9 + f.base * 7) * 0.12) : 0.001, s);
      f.f.visible = fo;
      f.f.userData.side.forEach((c, k) => { c.scale.y = 0.8 + Math.sin(t * (8 + k * 3) + k) * 0.3; });
      f.f.rotation.y += dt * 0.8;
    }
    updSparks(dt, on);
    const fuelK = Math.min(1, S.fuel / 60);
    const flame = furnace.userData.flame;
    flame.scale.multiplyScalar(0.6 + 0.4 * fuelK + (flv() - 1) * 0.025);
    glowMat.color.copy(coldGlow).lerp(hotGlow, on ? 0.6 + fl * 3 : 0);
    fireLight.intensity = on ? (14 + 26 * nightK) * (1 + fl) * (0.7 + 0.3 * fuelK) : 0;
    fireLight.distance = heat.cur * 2.4 + 6;
    heat.d.scale.set(heat.cur, 1, heat.cur); heat.r.scale.set(heat.cur, 1, heat.cur);
    heat.d.visible = heat.r.visible = heat.cur > 0.3;
    ringMat.opacity = 0.45 + 0.25 * Math.sin(t * 3);
    for (const p of pads) if (p.heat) {
      const r = p.kind === 'heater' ? (on ? 5 : 0) : warmR(p);
      p.heat.cur += (r - p.heat.cur) * Math.min(1, dt * 2.5);
      p.heat.d.position.set(p.x, 0.025, p.z); p.heat.r.position.set(p.x, 0.03, p.z);
      p.heat.d.scale.set(p.heat.cur, 1, p.heat.cur); p.heat.r.scale.set(p.heat.cur, 1, p.heat.cur);
      p.heat.d.visible = p.heat.r.visible = p.heat.cur > 0.3;
    }

    // 灯台の光（夜ほど明るい）
    if (beam && S.built.lighthouse >= 3) {
      beam.rotation.y += dt * 0.7;
      beamMat.opacity = 0.06 + 0.22 * nightK;
      lampMat.color.setHex(0xfff3b0).multiplyScalar(0.85 + 0.15 * Math.sin(t * 5));
    }

    // 温泉の湯気
    const nearSpring = Math.hypot(player.x - AREAS.spring.x, player.z - AREAS.spring.z) < 60;
    for (const m of steam) {
      m.visible = nearSpring;
      if (!nearSpring) continue;
      const u = m.userData;
      if (u.fall) { const k = (t * 1.3 + u.ph) % 1; m.position.set(u.x, 6.4 - k * 5.9, u.z); continue; } // 滝の白いすじ
      const k = ((t * 0.35 + u.ph) % 1.6) / 1.6;
      m.position.set(u.x + Math.sin(t * 0.7 + u.ph) * 0.6 + k * 1.5, 0.3 + k * 5, u.z);
      m.scale.setScalar(0.5 + k * 1.6);
      m.material.opacity = 0.32 * Math.sin(k * Math.PI);
    }

    // 雪
    const n = blizK > 0.05 ? SNOW_N : 1400;
    snowGeo.setDrawRange(0, n);
    const wind = 1.5 + blizK * 9;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      snowPos[j] += wind * dt * (0.6 + (i % 5) * 0.1);
      snowPos[j + 1] -= snowVel[i] * dt * (1 + blizK);
      snowPos[j + 2] += Math.sin(t + i) * dt * 0.4;
      if (snowPos[j + 1] < 0) snowPos[j + 1] += 18;
      if (snowPos[j] - player.x > 25) snowPos[j] -= 50; else if (snowPos[j] - player.x < -25) snowPos[j] += 50;
      if (snowPos[j + 2] - player.z > 25) snowPos[j + 2] -= 50; else if (snowPos[j + 2] - player.z < -25) snowPos[j + 2] += 50;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snowMat.size = 0.13 + blizK * 0.05; snowMat.opacity = 0.9; snowMat.color.setHex(0xffffff).lerp(PETAL, springK); snowMat.size += 0.05 * springK; // 春は雪が花びらに

    // 建設マス
    for (const p of pads) {
      const act = padActive(p);
      p.grp.visible = act;
      p.label.show = act && Math.hypot(p.x - player.x, p.z - player.z) < 26;
      if (!act) continue;
      const pp = padPos(p);
      p.grp.position.set(pp.x, 0.03, pp.z);
      const k = padProgress(p);
      p.fill.scale.set(1, 1, Math.max(0.001, k));
      const onIt = Math.abs(player.x - pp.x) < 1.3 && Math.abs(player.z - pp.z) < 1.3;
      p.plate.material.opacity = onIt ? 1 : 0.75 + Math.sin(t * 4) * 0.15;
      p.label.pos.set(pp.x, 1.3, pp.z);
      p.label.set(padHtml(p));
      p.label.el.classList.toggle('on', onIt);
    }
    if (S.built.pile) {
      for (const t2 of TYPES) {
        const c = S.stock[t2];
        const open = pileOpen(t2);
        if (pileBoards[t2]) pileBoards[t2].visible = open;
        pileItems[t2].forEach((m, i) => { m.visible = i < c; });
        pileLabels[t2].show = Math.hypot(PILE[t2].x - player.x, PILE[t2].z - player.z) < 24 && open;
        pileLabels[t2].set(`${ICON[t2]} ${c}`);
      }
    }

    // ガイド
    const q = curQuest();
    // 飾りを置く場所を選んでいる間は、近くにマスがなければ一番近いマスのほうを指す
    const near = placing?.cells.reduce((a, c) => (!a || Math.hypot(c.x - player.x, c.z - player.z) < Math.hypot(a.x - player.x, a.z - player.z) ? c : a), null);
    const tg = placing ? near && Math.hypot(near.x - player.x, near.z - player.z) > 6 ? near : null : q ? q.target() : null;
    if (tg) {
      const dx = tg.x - player.x, dz = tg.z - player.z, d = Math.hypot(dx, dz);
      marker.visible = true;
      marker.position.set(tg.x, 3.2 + Math.sin(t * 4) * 0.3, tg.z);
      marker.rotation.y = t * 2;
      guide.visible = d > 4 && !kc;
      guide.position.set(player.x + (dx / d) * 1.7, 0.06, player.z + (dz / d) * 1.7);
      guide.rotation.y = Math.atan2(-dx, -dz); // shape の先端は -z 向き
    } else { marker.visible = false; guide.visible = false; }

    // カメラ
    // 横に ±8m ほど見える距離（縦長画面ほど引く）
    const asp = root.clientWidth / Math.max(1, root.clientHeight);
    const dist = Math.min(30, Math.max(18, 8 / (Math.tan((camera.fov * Math.PI) / 360) * asp)));
    camLook.set(player.x, 0.8, player.z);
    placeK += ((placing ? 1 : 0) - placeK) * Math.min(1, dt * 4);
    const cd = dist * (1 + 0.45 * placeK);
    _a.set(player.x, cd * 0.82, player.z + cd * 0.57);
    if (placing) placing.mesh.material.opacity = 0.8 + Math.sin(t * 4) * 0.15;
    if (cine) {
      // 灯へ寄り（〜3秒）、光の波といっしょに高く上がって見わたす。9秒からは雪解けを追って村へ飛び、集まった住人を回りながら映す
      const vil = cine.t > 9, up = smooth(3, 9, cine.t);
      if (!cine.look) { cine.look = camLook.clone(); cine.pos = _a.clone(); }
      if (!vil) {
        // 塔のてっぺんの光の柱を見上げてから、高く上がって雪原を見わたす
        const a = cine.ang + Math.sin(cine.t * 0.06) * 0.5, r = 66 + 10 * up;
        _b.set(cine.x, 40 - 32 * up, cine.z); cine.look.lerp(_b, Math.min(1, dt * 2));
        _b.set(cine.x + Math.sin(a) * r, 26 + 24 * up, cine.z + Math.cos(a) * r); cine.pos.lerp(_b, Math.min(1, dt * 1.6));
      } else {
        const a = 0.35 + Math.sin((cine.t - 9) * 0.07) * 0.6, near = smooth(12, 16, cine.t), r = 40 - 16 * near;
        _b.set(0, 1.2, 0); cine.look.lerp(_b, Math.min(1, dt * 0.9));
        _b.set(Math.sin(a) * r, 30 - 16 * near, Math.cos(a) * r); cine.pos.lerp(_b, Math.min(1, dt * 0.9));
      }
      camLook.copy(cine.look); _a.copy(cine.pos);
    } else if (enter) {
      // 塔へ入る: 入り口に寄ってから、灯っていく窓を追って見上げる
      if (!enter.look) { enter.look = camLook.clone(); enter.pos = _a.clone(); }
      const up = smooth(1.2, 4.2, enter.t);
      _b.set(TOWER_C.x, 2 + 26 * up, TOWER_C.z); enter.look.lerp(_b, Math.min(1, dt * 2.2));
      _b.set(TDOOR.x + TDOOR.ox * (16 + 50 * up), 6 + 20 * up, TDOOR.z + TDOOR.oz * (16 + 50 * up)); enter.pos.lerp(_b, Math.min(1, dt * 1.8));
      camLook.copy(enter.look); _a.copy(enter.pos);
    } else if (kc && kc.tp) {
      // 冬の王の場面: 決めた位置へなめらかに寄る。cut のときは一度で切りかえる
      if (!kc.look) { kc.look = camLook.clone(); kc.pos = _a.clone(); }
      const k = kc.cut ? 1 : Math.min(1, dt * (kc.sp || 1.6));
      kc.look.lerp(kc.tl, k); kc.pos.lerp(kc.tp, k);
      camLook.copy(kc.look); _a.copy(kc.pos);
      if (kc.cut) { camPos.copy(_a); kc.cut = false; }
    }
    // 妖精が贈り物を届ける間は資材置き場を映す（寄って、妖精が帰りはじめたらプレイヤーへ戻る）
    fairyCamK += ((fairy && fairy.t < 5.4 ? 1 : 0) - fairyCamK) * Math.min(1, dt * 2.2);
    if (fairyCamK > 0.001 && !cine) {
      const e = fairyCamK * fairyCamK * (3 - 2 * fairyCamK), fd = Math.min(dist, 20);
      camLook.lerp(PILE_C, e);
      _a.lerp(_b.set(PILE_C.x, PILE_C.y + fd * 0.66, PILE_C.z + fd * 0.6), e);
    }
    // 章の演出: ぐっと寄ってから戻る＋揺れ
    if (camPulse > 0) { camPulse = Math.max(0, camPulse - dt * 0.45); const z = Math.sin(Math.min(1, (1 - camPulse) * 3) * Math.PI) * 0.28 + camPulse * 0.12; _a.lerp(camLook, z); }
    camPos.lerp(_a, Math.min(1, dt * 5));
    camera.position.copy(camPos);
    if (camShake > 0) {
      camShake = Math.max(0, camShake - dt);
      const m = camShake * 0.9;
      camera.position.x += (R() - 0.5) * m; camera.position.y += (R() - 0.5) * m; camera.position.z += (R() - 0.5) * m;
    }
    camera.lookAt(camLook.x, camLook.y, camLook.z - 0.0);
  }

  // ミニマップ（第2章から）: 北が上、雪原の果てまで
  function drawMap() {
    const cv = map();
    if (!cv || S.q < CH2) return;
    const px = Math.round(cv.clientWidth * 2 * uiK) || 240, px1 = px / uiK; // px1 = 倍率をかける前の大きさ
    if (cv.width !== px) { cv.width = cv.height = px; }
    // 第3章からは南の海まで入るように、少し南を中心に広く映す
    const ch3 = S.q >= CH3, wide = S.q >= CH[4], mz = wide ? 8 : ch3 ? 36 : 0, ext = wide ? 214 : ch3 ? 178 : OUTER_R;
    // 拡大表示のときはアイコンが大きくなりすぎないようにする
    const u = (px1 > 300 ? 300 + (px1 - 300) * 0.4 : px1) * uiK;
    const g = cv.getContext('2d'), c = px / 2, k = (c - 4) / ext;
    const X = (x) => c + x * k, Z = (z) => c + (z - mz) * k;
    g.clearRect(0, 0, px, px);
    g.save();
    g.beginPath(); g.arc(c, c, c - 2, 0, TAU); g.clip();
    g.fillStyle = px1 > 300 ? '#141c30' : 'rgba(20,28,48,.82)'; g.fillRect(0, 0, px, px); // 拡大中は下の景色を透かさない
    if (ch3) {
      g.fillStyle = '#7fb3cc'; g.fillRect(0, Z(SEA_Z), px, px); // 凍った海
      if (southOpen()) {
        g.fillStyle = '#c9d7e6'; g.fillRect(X(-GAP_W), Z(120), GAP_W * 2 * k, (COAST.z - 120) * k);
        g.beginPath(); g.arc(X(COAST.x), Z(COAST.z), COAST_R * k, Math.PI, TAU); g.fill();
        g.fillStyle = '#a9d4e8'; g.beginPath(); g.arc(X(COAST.x), Z(COAST.z), COAST_R * k, 0, Math.PI); g.fill();
      }
    }
    // 第4章〜の地方（ひらいた道と盆地）
    for (const rg of REGIONS) {
      if (rg.id === 'coast' || !regOpen(rg)) continue;
      if (rg === ISLE) { g.fillStyle = '#7fb6dc'; g.beginPath(); g.arc(X(rg.cx), Z(rg.cz), (rg.R + 16) * k, 0, TAU); g.fill(); } // 島のまわりの海
      g.strokeStyle = rg.map; g.fillStyle = rg.map; g.lineWidth = GAP_W * 2 * k;
      g.beginPath(); g.moveTo(X(rg.ux * 120), Z(rg.uz * 120)); g.lineTo(X(rg.cx), Z(rg.cz)); g.stroke();
      g.beginPath(); g.arc(X(rg.cx), Z(rg.cz), rg.R * k, 0, TAU); g.fill();
    }
    if (anyPass()) { g.fillStyle = '#c9d7e6'; g.beginPath(); g.arc(X(0), Z(0), OUTER_R * k, 0, TAU); g.fill(); }
    g.fillStyle = '#4d6a62'; g.beginPath(); g.arc(X(0), Z(0), RIDGE_OUT * k, 0, TAU); g.fill();
    g.fillStyle = '#e8f0f8'; g.beginPath(); g.arc(X(0), Z(0), WORLD_R * k, 0, TAU); g.fill();
    g.lineCap = 'butt';
    PASSES.forEach((q, i) => {
      g.strokeStyle = passOpen(i) ? '#e8f0f8' : 'rgba(255,255,255,.25)';
      g.setLineDash(passOpen(i) ? [] : [3, 3]);
      g.lineWidth = PASS_W * 2 * k;
      g.beginPath(); g.moveTo(X(q.dx * (WORLD_R - 1)), Z(q.dz * (WORLD_R - 1))); g.lineTo(X(q.dx * (RIDGE_OUT + 1)), Z(q.dz * (RIDGE_OUT + 1))); g.stroke();
    });
    g.setLineDash([]);
    if (anyPass()) { g.fillStyle = '#9a9ea8'; for (const f of ROCKFIELDS) { g.beginPath(); g.arc(X(f.x), Z(f.z), 9 * k, 0, TAU); g.fill(); } }
    if (cartLv()) { g.strokeStyle = '#8a6a4a'; g.lineWidth = Math.max(1.5, 1.2 * k); g.beginPath(); RAIL.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); }
    if (S.found.lake) { g.fillStyle = '#9fd4ea'; g.beginPath(); g.arc(X(AREAS.lake.x), Z(AREAS.lake.z), LAKE_R * k, 0, TAU); g.fill(); }
    if (lit()) { g.fillStyle = 'rgba(255,150,60,.55)'; g.beginPath(); g.arc(X(0), Z(0), heat.cur * k, 0, TAU); g.fill(); }
    g.font = `${Math.round(u * 0.09)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const key in AREAS) if ((S.found[key] || (key === 'falls' && curTrain()?.k === 'fall')) && key !== 'coast') g.fillText(AREAS[key].icon, X(AREAS[key].x), Z(AREAS[key].z));
    for (const p of warmPads) if (S.built[p.id] && p.kind !== 'lighthouse') g.fillText('🔥', X(p.x), Z(p.z));
    g.fillStyle = '#5fd0ff';
    for (const o of people) if (o.state === 'wild') { g.beginPath(); g.arc(X(o.x), Z(o.z), u * 0.018, 0, TAU); g.fill(); }
    for (const d of DOGS) if (d.state === 'wild' && S.q >= CH[d.ch] + 1 && S.found[d.id]) g.fillText('🐕', X(d.x), Z(d.z));
    for (const o of pets) if (o.state === 'wild') g.fillText(o.def.icon, X(o.x), Z(o.z)); // 凍えた小さな動物
    g.fillStyle = '#ff3b5c';
    for (const bw of wolves) if (bw.boss) { g.beginPath(); g.arc(X(bw.x), Z(bw.z), u * 0.03, 0, TAU); g.fill(); }
    const q = curQuest(), tg = q && q.target();
    if (tg) { g.fillStyle = '#ffd23f'; g.strokeStyle = '#3a2a00'; g.lineWidth = 2; g.beginPath(); g.arc(X(tg.x), Z(tg.z), u * 0.03, 0, TAU); g.fill(); g.stroke(); }
    if (placing) { g.fillStyle = '#ff4f93'; const w = Math.max(3, 2.4 * k); for (const c of placing.cells) g.fillRect(X(c.x) - w / 2, Z(c.z) - w / 2, w, w); } // 飾りを置けるマス
    // 自分（向きつきの三角）
    g.translate(X(player.x), Z(player.z)); g.rotate(-player.face + Math.PI);
    g.fillStyle = '#ff5a3a'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    const sz = u * 0.05;
    g.beginPath(); g.moveTo(0, -sz); g.lineTo(sz * 0.7, sz * 0.7); g.lineTo(-sz * 0.7, sz * 0.7); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  // =====================================================================
  // 犬ぞり: 迷い犬・そり・肉
  // =====================================================================
  const DOGS = [
    { id: 'coast', ch: 3, at: W(REG.coast, -15, 2), col: 0xc8a070, name: '難破船のそり犬' },
    { id: 'volcano', ch: 4, at: W(REG.volcano, 12, 18), col: 0x5a4a44, name: '鉱夫の荷運び犬' },
    { id: 'forest', ch: 5, at: W(REG.forest, 8, -19), col: 0xe8e0d0, name: '森の迷い犬' },
    { id: 'ruins', ch: 6, at: W(REG.ruins, 2, 15), col: 0x8a5a3a, name: '砦の番犬' },
  ];
  const dogCount = () => DOGS.filter((d) => S.dogs[d.id]).length;
  const sledLv = () => S.built.kennel || 0;
  const hitched = () => Math.min(dogCount(), sledLv());
  for (const d of DOGS) {
    const w = makeWolf(false, { color: d.col, scale: 0.72 });
    w.g.visible = false; scene.add(w.g);
    Object.assign(d, { w, x: d.at.x, z: d.at.z, face: R() * TAU, moving: false, state: S.dogs[d.id] ? 'home' : 'wild', label: null, heard: false });
  }
  // そり（プレイヤーの足もと）と引き綱
  const sledRig = new THREE.Group();
  {
    const sled = meshOf(merged([
      part(Box(0.08, 0.06, 1.7), 0x5a3d26, [-0.32, 0.04, 0.15]), part(Box(0.08, 0.06, 1.7), 0x5a3d26, [0.32, 0.04, 0.15]),
      part(Box(0.08, 0.06, 0.3), 0x5a3d26, [-0.32, 0.12, 1.0], [-0.6, 0, 0]), part(Box(0.08, 0.06, 0.3), 0x5a3d26, [0.32, 0.12, 1.0], [-0.6, 0, 0]),
      part(Box(0.72, 0.06, 1.1), WOOD, [0, 0.16, 0.25]),
      part(Box(0.06, 0.75, 0.06), WOOD, [-0.32, 0.5, -0.45]), part(Box(0.06, 0.75, 0.06), WOOD, [0.32, 0.5, -0.45]),
      part(Box(0.7, 0.06, 0.06), WOOD, [0, 0.86, -0.45]),
    ]));
    sled.castShadow = true;
    sledRig.add(sled);
  }
  const rope = new THREE.Mesh(Box(0.035, 0.035, 1), lam(0x3b2a1e));
  rope.position.y = 0.4; sledRig.add(rope);
  sledRig.visible = false; scene.add(sledRig);
  let riding = false, sledHunger = 0, hungry = false, lowWarned = false;
  player.spK = 1;
  // 犬の居場所（村の犬小屋の横・そりの前）
  const kennelSpot = (i) => ({ x: KENNEL.x + 1.9 + (i % 2) * 0.8, z: KENNEL.z - 1 + Math.floor(i / 2) * 0.9 });
  function teamSpot(i, n) {
    const row = Math.floor(i / 2), side = n % 2 && i === n - 1 ? 0 : i % 2 ? 1 : -1;
    const f = 1.55 + row * 0.95, sx = side * 0.3, fx = Math.sin(player.face), fz = Math.cos(player.face);
    return { x: player.x + fx * f + fz * sx, z: player.z + fz * f - fx * sx };
  }
  function dogsLost() {
    // 倒れたら、ついてきていた犬は元の場所へ戻る
    for (const d of DOGS) if (d.state === 'follow') { d.state = 'wild'; d.x = d.at.x; d.z = d.at.z; }
  }
  function updDogs(dt, playerSpeed) {
    const team = DOGS.filter((d) => d.state === 'home').slice(0, hitched());
    let k = 0;
    for (const d of DOGS) {
      const w = d.w, on = S.q >= CH[d.ch] + 1;
      if (d.state === 'wild') {
        w.g.visible = on;
        if (!on) continue;
        const dd = Math.hypot(player.x - d.x, player.z - d.z);
        if (!d.label) d.label = mkLabel();
        d.label.set('🐕 くぅーん'); d.label.pos.set(d.x, 1.1, d.z); d.label.show = dd < 40;
        if (!d.heard && dd < 28) { d.heard = true; say('🐕 近くで犬の鳴き声がする…'); }
        d.moving = false;
        if (dd < 2.3) {
          d.state = 'follow'; d.label.kill(); d.label = null;
          burst(d.x, d.z, 0xffffff, 10);
          say(`🐕 ${d.name}を見つけた！村まで連れて帰ろう`, 3.5); snd.play('found');
        }
      } else if (d.state === 'follow') {
        w.g.visible = true;
        const dd = Math.hypot(player.x - d.x, player.z - d.z);
        if (dd > 1.6) go(d, player.x, player.z, Math.max(8, playerSpeed * 1.15), dt, 1.4); else d.moving = false;
        if (Math.hypot(d.x, d.z) < Math.max(9, heatR())) {
          d.state = 'home'; S.dogs[d.id] = 1;
          const n = dogCount();
          say(sledLv() ? (n > sledLv() ? `🐕 犬が仲間になった！（${n}匹）犬ぞりの Lv を上げればつなげる` : `🐕 犬が仲間になった！（${n}匹）そりにつないだ`) : `🐕 犬が仲間になった！（${n}匹）村で犬ぞりを作ろう`, 3.5);
          snd.play('rescue'); burst(d.x, d.z, 0xffe27a, 14);
          save();
        }
      } else {
        const ti = team.indexOf(d);
        if (riding && ti >= 0) {
          const t = teamSpot(ti, team.length);
          if (!d.inTeam) { d.inTeam = true; d.x = t.x; d.z = t.z; burst(t.x, t.z, 0xffffff, 6, 0.3); }
          const kk = Math.min(1, dt * 14);
          d.x += (t.x - d.x) * kk; d.z += (t.z - d.z) * kk;
          d.face = player.face; d.moving = player.moving;
        } else {
          const t = kennelSpot(k++);
          if (d.inTeam) { d.inTeam = false; d.x = t.x; d.z = t.z; }
          if (moveTo(d, t.x, t.z, 4, dt, 0.1)) { d.face = angLerp(d.face, Math.PI, Math.min(1, dt * 4)); }
        }
        w.g.visible = true;
      }
      w.g.position.set(d.x, 0, d.z); w.g.rotation.y = d.face;
      if (d.moving) w.phase += dt * (d.inTeam ? 18 : 13);
      w.legs.forEach((l, i) => { l.rotation.x = d.moving ? Math.sin(w.phase + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.6 : 0)) * 0.7 : 0; });
    }
    // そりと引き綱
    sledRig.visible = riding;
    if (riding) {
      sledRig.position.set(player.x, 0, player.z); sledRig.rotation.y = player.face;
      const rows = Math.ceil(team.length / 2), len = 0.55 + rows * 0.95;
      rope.scale.z = len; rope.position.z = 0.95 + len / 2 - 0.3;
    }
  }
  // 肉を食べる（走っている間だけ）
  function feedDogs(dt, n) {
    sledHunger += (n * dt) / DOG_EAT;
    while (sledHunger >= 1) {
      const it = player.carrier.take((t) => t === 'meat');
      if (!it) {
        sledHunger = 1;
        if (!hungry) { hungry = true; say('🍖 背中に肉がない…犬たちがへばっている', 3.5); }
        return;
      }
      sledHunger -= 1; hungry = false;
      dbgAdd('spend', 'dogs', 'meat');
      const lead = DOGS.find((d) => d.inTeam) || player;
      fly(it.mesh, it.wp, new V3(lead.x, 0.6, lead.z), 0.3, () => scene.remove(it.mesh), 0.6);
      const left = player.carrier.count('meat');
      if (left <= 5 && !lowWarned) { lowWarned = true; say(left ? `🍖 背中の肉が残りわずか（あと${left}個）` : '🍖 背中の肉を食べきった'); }
    }
    if (player.carrier.count('meat') > 5) lowWarned = false;
  }
  function toggleSled() {
    S.sledOff = !S.sledOff;
    say(S.sledOff ? '🛷 犬ぞりをオフにした（肉を節約して歩く）' : '🛷 犬ぞりをオンにした（村の外で犬が引く）');
    save();
  }

  let allyKey = '', freeKey = '[]';
  let allyHint = false; // ボスに会ったのに仲間がいない → 仲間を呼ぶまで 🤝 ボタンを光らせる
  function syncUI(night) {
    const q = curQuest();
    ui.day = S.day; ui.best = S.best; ui.night = night;
    ui.fuel = Math.round((S.fuel / maxFuel()) * 100); ui.lit = lit(); ui.flv = flv();
    ui.warmth = Math.max(0, Math.round(player.warmth)); ui.hp = Math.ceil(player.hp); ui.hpMax = hpMax();
    ui.bag = player.carrier.n; ui.cap = player.carrier.cap;
    { const c = {}; for (const it of player.carrier.items) c[it.type] = (c[it.type] || 0) + 1; let ch = Object.keys(c).length !== Object.keys(ui.carry || {}).length; if (!ch) for (const k in c) if (ui.carry[k] !== c[k]) { ch = true; break; } if (ch) ui.carry = c; }
    ui.canUnload = player.carrier.n > 0 && !player.dump && (!!nearPileArea(player.x, player.z) || nearCart(player.x, player.z));
    ui.pop = S.pop; ui.beds = beds();
    ui.quest = q ? q.t : `${S.day}日目を生きのびよう（最高 ${S.best}日）`;
    const pr = q?.prog?.();
    ui.qprog = pr ? `${pr[2] || ''}${pr[0]}/${pr[1]}` : '';
    ui.qn = Math.min(S.q + 1, QUESTS.length); ui.qmax = QUESTS.length;
    const ar = areaAt(player.x, player.z), zn = zoneOf(player.x, player.z);
    const spring = ar === 'spring' && Math.hypot(player.x - AREAS.spring.x, player.z - AREAS.spring.z) < SPRING_R + 1;
    const hAt2 = heatAt(player.x, player.z);
    ui.temp = spring ? 38 : hAt2 === 2 ? Math.round(4 + 14 * fireK()) : hAt2 ? 18 : -(22 + Math.round(nightK * 14) + Math.round(blizK * 20) + (zn === 2 ? 8 : 0) - (ar ? AREAS[ar].temp : 0) - (S.spring ? 25 : 0));
    ui.area = S.q >= CH2 ? (ar ? `${AREAS[ar].icon} ${AREAS[ar].name}` : zn === 0 ? '🏘️ 村' : zn === 1 ? '🏔️ 峠' : regAt(player.x, player.z) ? (regAt(player.x, player.z).id === 'coast' ? '🧊 氷河の裂け目' : `🧭 ${regAt(player.x, player.z).gapName}`) : '❄️ 雪原') : '';
    ui.ch = chOf(S.q); ui.spring = !!S.spring;
    // クエスト番号（章ごと）
    const cs = CH[ui.ch], ce = CH[ui.ch + 1];
    ui.qlabel = !q ? '∞' : q === goalQuest ? '🌸' : ui.ch === 1 ? `${S.q + 1}/${CH2}` : `${ui.ch}章 ${S.q - cs + 1}/${ce - cs}`;
    ui.blizz = blizz > 0 ? 'on' : blizzWarn ? 'warn' : '';
    ui.wish = wishOn() ? WISHES.find((w) => w.id === S.wish.id)?.icon || '' : '';
    ui.cold = Math.max(0, 1 - player.warmth / 60);
    ui.stock = { ...S.stock };
    ui.workers = people.filter((o) => o.job).length;
    ui.sled = hitched() > 0; ui.sledOff = !!S.sledOff; ui.riding = riding; ui.dogs = hitched();
    ui.meat = player.carrier.count('meat'); ui.hungry = riding && hungry;
    // 仲間（🤝 ボタンとパネル）
    {
      const T = TRAIN[allyLv()], tt = T && TRAIN_T[T.k];
      if (allyHint && allies().length) allyHint = false;
      if (!allyHint && !allies().length && QUESTS[S.q]?.train) allyHint = true; // 修行のクエストなのに仲間がいない → 🤝 ボタンを光らせる
      const a = allyOpen() ? {
        hint: allyHint, n: allies().length, max: allyMax(), lv: allyLv(), lvMax: TRAIN.length, dmg: Math.round(allyDmg(allyLv())), inVillage: zoneOf(player.x, player.z) === 0,
        train: T ? { icon: tt[0], t: tt[1], cur: Math.floor(S.ally.p || 0), need: T.n, unit: tt[2], lock: chOf(S.q) < T.ch ? T.ch : 0, on: trainOn } : null,
      } : null;
      const key = JSON.stringify(a);
      if (key !== allyKey) { allyKey = key; ui.ally = a; }
    }
    // クリア後の 🎀（村にいるときだけ）
    {
      const inV = running && !cine && !ui.credits && zoneOf(player.x, player.z) === 0;
      if (placing && (!inV || play)) endPlaceDeco();
      const a = inV ? freeList().map((id) => ({ id, icon: DECO[id].icon, name: DECO[id].name, st: S.built['free_' + id] ? 'done' : S.decoFree[id] ? 'wip' : '' })) : [];
      const key = JSON.stringify(a);
      if (key !== freeKey) { freeKey = key; ui.decoFree = a; }
    }
    syncMemo(padAt(player.x, player.z));
    // 飾りのマス（まだ建っていない）に立っているときは、3つの中から選ぶ画面を出す
    {
      const p = padAt(player.x, player.z), dp = p && p.kind === 'deco' && !p.deco && !padLevel(p) ? p : null;
      const key = dp ? dp.id + ':' + (S.decoPick[dp.id] || '') : '';
      if (key !== (ui.deco?.key || '')) {
        ui.deco = dp ? {
          key, pad: dp.id, cur: S.decoPick[dp.id] || '',
          opts: dp.slot.opts.map((id) => ({ id, icon: DECO[id].icon, name: DECO[id].name, desc: DECO[id].desc })),
        } : null;
      }
    }
  }

  // =====================================================================
  // ループ
  // =====================================================================
  let inBath = false; // 温泉に浸かっている（入った回数を数える）
  let running = false, raf = 0, last = performance.now(), mapT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    let night = S.time > NIGHT_START && S.time < NIGHT_END;
    if (running) decoForceCheck();
    if (running && !ui.decoForce && !ui.scene) { night = update(dt).night; if (!document.hidden) S.playSec = (S.playSec || 0) + dt; }
    else { updTweens(dt); updFlights(dt); }
    visuals(dt, night, t);
    scene.updateMatrixWorld();
    batcher.update();
    updLabels();
    uiT -= dt;
    if (uiT <= 0) {
      uiT = 0.1; syncUI(night);
      if ((mapT = (mapT + 1) % 2) === 0) drawMap();
      const fd = Math.hypot(player.x, player.z);
      snd.set({ night, blizz: blizz > 0, playing: running, guitar: guitarVol(), fire: lit() ? Math.max(0, 1 - fd / 14) * (0.5 + 0.5 * Math.min(1, S.fuel / 40)) : 0 });
    }
    renderer.render(scene, camera);
  }
  const resize = () => {
    const w = root.clientWidth, h = root.clientHeight;
    uiK = parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);
  const kd = (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if (running && (k === 'q' || k === ' ') && !e.repeat) { dropAll(); e.preventDefault(); return; } if (running && k === 'enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) { playKey(); e.preventDefault(); return; } if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); } };
  const ku = (e) => keys.delete(e.key.toLowerCase());
  const blur = () => keys.clear(); // 別の窓へ移ると keyup が届かず、歩き続けてしまう
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
  const vis = () => { if (document.hidden) save(); snd.suspend(document.hidden); };
  document.addEventListener('visibilitychange', vis);
  addEventListener('pagehide', save);

  function setup() {
    // 部品を集めて1段目だけできていたセーブ: 暖房機関を「動かす」まで完成させる（途中まで置いた資材は返す）
    if ((S.parts6 || []).length >= PARTS6.length && (S.built.engine || 0) === 1) {
      const pd = S.paid.engine;
      if (pd) for (const t of TYPES) if (pd[t]) S.stock[t] = (S.stock[t] || 0) + pd[t];
      delete S.paid.engine;
      S.built.engine = 2;
    }
    placeTowers(false);
    for (const p of pads) if (S.built[p.id] && p.kind !== 'up' && p.kind !== 'vtool' && p.kind !== 'furnace') placeBuilding(p, false);
    setFurnScale();
    heat.cur = heatTarget();
    initPeople();
    syncDecoTrees(); // 見張り台の場所を決めたあとで（木の有無で見張り台が動かないように）
    if (shopWant()) placeShop('here'); // つづきから: 買える道具があれば道具屋はもう来ている
    syncUI(false);
  }
  setup();
  if (S.ended) { melt = { x: 0, z: 0, r: 1e4 }; setMelt(1e4); } // エンドロールを見たあとは、雪が解けた春の地面のまま
  raf = requestAnimationFrame(frame);

  // =====================================================================
  // バランス調整用のデバッグ書き出し（一般のプレイヤーには見せない。タイトルの 🔥 長押しなどで開く）
  // =====================================================================
  const sumBook = (book) => { const o = Object.fromEntries(TYPES.map((t) => [t, 0])); for (const k in book) for (const t in book[k]) o[t] += book[k][t]; return o; };
  // 朝ごとに記録する（在庫と、そこまでの累計の入手・消費）。古いものから捨てて 400 日分まで
  function dbgLog() {
    S.dbg.log.push({ day: S.day, q: S.q, ch: chOf(S.q), flv: flv(), pop: S.pop, fuel: Math.round(S.fuel), playSec: Math.round(S.playSec || 0), stock: { ...S.stock }, gain: sumBook(S.dbg.gain), spend: sumBook(S.dbg.spend) });
    if (S.dbg.log.length > 400) S.dbg.log.splice(0, S.dbg.log.length - 400);
  }
  function debugDump() {
    const ch = chOf(S.q), q = QUESTS[S.q];
    const workers = {}, perPad = {}, states = {};
    for (const o of people) {
      states[o.state] = (states[o.state] || 0) + 1;
      if (o.state !== 'work' || !o.job) continue;
      workers[o.job.kind] = (workers[o.job.kind] || 0) + 1;
      perPad[o.job.pad.id] = (perPad[o.job.pad.id] || 0) + 1;
    }
    // 残っている資源（種類ごと、行ける場所かどうか）
    const res = {};
    for (const n of nodes) {
      if (n.rg === undefined) n.rg = regAt(n.x, n.z);
      const r = (res[n.give] ||= { open: { nodes: 0, amt: 0 }, locked: { nodes: 0, amt: 0 }, depleted: 0 });
      if (n.amt <= 0) { r.depleted++; continue; }
      const b = !n.rg || regOpen(n.rg) ? r.open : r.locked;
      b.nodes++; b.amt += n.amt;
    }
    const buildings = pads.filter((p) => padLevel(p) > 0 || padActive(p, true) || S.paid[p.id]).map((p) => {
      const c = padCost(p), paid = S.paid[p.id];
      return {
        id: p.id, kind: p.kind, name: padTitle(p), lv: padLevel(p),
        maxLv: p.kind === 'up' ? upMax(p.up) : p.kind === 'vtool' ? VTOOLS[p.vt].cost.length : (p.levels || []).length,
        workers: perPad[p.id] || 0,
        next: c ? { ...c } : null, paid: paid && Object.keys(paid).length ? { ...paid } : undefined,
      };
    });
    const gainTot = sumBook(S.dbg.gain), spendTot = sumBook(S.dbg.spend);
    return {
      kind: 'frost-camp-debug', v: 1, at: new Date().toISOString(), ua: navigator.userAgent,
      progress: {
        day: S.day, time: Math.round(S.time), ch, q: S.q, qmax: QUESTS.length, quest: q?.t || null, qprog: q?.prog ? q.prog() : null,
        flv: flv(), fuel: Math.round(S.fuel), maxFuel: maxFuel(), heatR: heatR(), heatCur: +heat.cur.toFixed(1), stokerRate: STOKE_RATE[S.built.stoker || 0],
        pop: S.pop, beds: beds(), fuelPop: fuelPop(), blizzDone: S.blizzDone, bossKills: S.bossKills, faints: S.faints || 0,
        playMin: Math.round((S.playSec || 0) / 60), chDay: S.chDay, ended: !!S.ended,
      },
      stock: { ...S.stock }, carry: carryNow ? carryNow() : {}, cartWait: { ...S.cartWait },
      equip: Object.fromEntries(Object.keys(UPS).map((k) => [k, up(k)])),
      villageTools: Object.fromEntries(Object.keys(VTOOLS).map((k) => [k, vtLv(k)])),
      ally: { ...S.ally, max: allyMax() }, dogs: dogCount(), sled: S.built.kennel || 0,
      // running=false はタイトル画面（まだ働き手が割り当てられていない）。slots は建物の Lv から決まる働き手の枠
      workers: { running, byKind: workers, slots: jobSlots().reduce((o, j) => { o[j.kind] = (o[j.kind] || 0) + 1; return o; }, {}), states, total: people.length },
      buildings,
      resources: res,
      // 自力で集めた資材（プレイヤーが採った・拾った分）
      player: { ...S.me, got: { ...S.me.got } },
      totals: { gain: gainTot, spend: spendTot, net: Object.fromEntries(TYPES.map((t) => [t, gainTot[t] - spendTot[t]])) },
      // 入手元ごと（player=自分で採取, player_drop=オオカミなどの落とし物, lumber/mine/ironmine/...=働き手, hunter, gift=妖精, refund_*=打ち止めの返却）
      gainBy: S.dbg.gain,
      // 使い道ごと（建物・装備のマス id、fuel_player/fuel_stoker=かまど, dogs=犬ぞりの肉, lost_faint=倒れて失った荷）
      spendBy: S.dbg.spend,
      recFrom: S.dbgFrom || null,
      daily: S.dbg.log,
      save: JSON.parse(JSON.stringify(S)),
    };
  }

  return {
    start() {
      snd.unlock();
      running = true; last = performance.now();
      if (!S.everLit && S.q === 0) say('ドラッグで移動。木のそばに行くと自動で切るよ', 4.5);
      // 第1章をクリア済みのセーブで初めて遊ぶとき
      // 前の章をクリア済みのセーブで、新しい章を初めて遊ぶとき
      const c = chOf(S.q);
      const newCh = c >= 2 && S.q < QUESTS.length && (S.chSeen || 1) < c;
      if (newCh) { S.chSeen = c; S.ch2 = true; if (c >= 3) S.ch3 = true; save(); wait(0.4, () => chapterFx(c, 0)); }
      // 10章までクリア済みで、まだエンドロールを見ていないセーブ: 点火の場面からエンドロールを流す
      if (S.q >= QUESTS.length && !S.ended) wait(1.2, finale);
      if (!S.dbg.log.length) dbgLog(); // デバッグ記録の最初の1行（遊びはじめた時点の在庫）
      checkPopGift((newCh ? 5 : 1) + (upRefund ? upRefund.length * 6.5 : 0.5));
      if (upRefund) {
        const list = upRefund; upRefund = null; save();
        list.forEach(([k, back], i) => {
          const txt = TYPES.filter((t) => back[t]).map((t) => `${ICON[t]}${back[t]}`).join(' ');
          if (k === 'manor') { wait((newCh ? 5 : 1) + i * 6.5, () => say(`🏛️ 住人は${POP_MAX}人までになったので、第8章からの大きな館はなくなりました。払った材料を資材置き場に返しました（${txt}）`, 6)); return; }
          if (k === 'watch') { wait((newCh ? 5 : 1) + i * 6.5, () => say(`🛡️ 雪男の山と氷の塔の見張り小屋はなくなりました。払った材料を資材置き場に返しました（${txt}）`, 6)); return; }
          if (k === 'deco') { wait((newCh ? 5 : 1) + i * 6.5, () => say(`🎀 飾りは場所ごとに3つから選べるようになりました。置きかけ（または同じ場所に重なった）飾りの材料を資材置き場に返しました（${txt}）`, 6)); return; }
          if (k === 'freedeco') { wait((newCh ? 5 : 1) + i * 6.5, () => say(`🎀 飾りの資材を見直しました。多かった分を資材置き場に返しました（${txt}）`, 6)); return; }
          if (k === 'furn6') { wait((newCh ? 5 : 1) + i * 6.5, () => say(`🔥 かまど Lv6 の肉を減らしました。多かった分を資材置き場に返しました（${txt}）`, 6)); return; }
          if (k === 'dyn') { wait((newCh ? 5 : 1) + i * 6.5, () => say(`🧨 ダイナマイトはなくなりました。残っていた分と払った材料を資材置き場に返しました（${txt}）`, 6)); return; }
          const u = k === 'furnace' ? { icon: '🔥', name: 'かまど', max: FURN_MAX } : k === 'sled' ? { icon: '🛷', name: '犬ぞり', max: SLED_MAX } : VT_OLD[k] ? { ...VTOOLS[k], max: VTOOLS[k].cost.length } : UPS[k];
          wait((newCh ? 5 : 1) + i * 6.5, () => say(`${u.icon} ${u.name}は Lv${u.max} が最大になりました。払った材料を資材置き場に返しました（${txt}）`, 6));
        });
      }
    },
    setJoy(x, z) { joy.x = x; joy.z = z; },
    tap: tapAt,
    dropAll,
    pickDeco,
    placeDeco,
    endPlaceDeco,
    removeDeco,
    pickWish,
    toggleSled,
    callAllies,
    dismissAllies,
    closeScene,
    playEpilogue() { if (S.epi && !ui.scene) playScene(EPI[0]); },
    talkNext,
    endCredits,
    // クリア後のプレイサマリ（Summary.svelte が表示・画像化する）
    summary() {
      return {
        day: S.day, playSec: Math.round(S.playSec || 0), faints: S.faints || 0, recFrom: S.recFrom || 0,
        me: { ...S.me, got: { ...S.me.got }, walk: Math.round(S.me.walk), sled: Math.round(S.me.sled) },
        types: TYPES.filter((t) => t !== 'fish'), chDay: { ...S.chDay }, clearAt: S.clearAt || 0, spring: !!S.spring, epi: !!S.epi,
      };
    },
    // 今の画面（3D）を1枚の画像に。サマリ画像の背景に使う
    debugDump,
    snapshot() { renderer.render(scene, camera); try { return canvas.toDataURL('image/jpeg', 0.85); } catch { return null; } },
    audio: snd,
    perf: { batcher, renderer, scene, DPR_MAX },
    debug: { place: () => placing, tapCell: (i) => placeDecoAt(placing.cells[i]), camera, extras: { goal: () => ({ left: goalLeft().map((p) => p.id), prog: goalQuest.prog(), t: goalQuest.t, at: goalTarget() }), heirs: () => heirs, kc: () => kc, keeper: () => keeper, scene: playScene, kingFlame: () => ({ on: kingFlameOn(), told: !!S.kflTold, enter, door: tdoorStand }), parts6, path7: PATH7, pool7: POOL7, cairns8, braz9: BRAZ9, doors9, wisps10, pets, PETS, trySpawnPet, aurora: (v = true) => { auroraNight = v; starFallN = 0; starFallT = 0; }, torch: () => torchT, storm8, Q: { Q6, Q7, Q8, Q9, Q10 } }, S, player, people, wolves, pads, nodes, spawnWolf, allies, allyMax, trainAdd, celebrate, curTrain, BOSSES, setTime: (v) => (S.time = v), blizzard: () => { blizz = 50; }, finish: (id) => completePad(padById[id]), quests: QUESTS, REG, beds: () => beds(), fuelPop: () => fuelPop(), checkPopGift, vtLv, ribbons, chapter: chapterFx, finale, cine: () => cine, dogs: DOGS, sled: () => ({ riding, hungry, spK: player.spK, n: hitched() }), step: (dt) => update(dt), padTitle: (id) => padTitle(padById[id]), padActive: (id) => padActive(padById[id]), delivered, stuckLog, pushOut: (q) => pushOut(q, 0.35), fairy: () => fairy,
      // 自動プレイ（tools/frost-playthrough.mjs）用
      play: () => play && { id: decoId(play.p), t: play.t }, playKey, startPlay: (id) => startPlay(padById[id]), stopPlay,
      bot: { nav: (tx, tz) => { const s = southWay(player, tx, tz); return waypoint(player, s ? s.x : tx, s ? s.z : tz) || s; }, padCost, padPos, need, PILE, nearestNode, inHeat, heatR, flv, up, upMax, nearPileArea, pileAt, padAt, warmPads, warmR, lit, AREAS, zoneOf, regAt, maxFuel, freeBeds, popRoom, hpMax, blizz: () => blizz, UPS, chOf, joy, BOSSES, padById, drops, regOpen, anyPass, VTOOLS, shop: () => shop.st } },
    destroy(wipe) {
      if (wipe) { try { localStorage.removeItem(SAVE_KEY); } catch {} } else save();
      cancelAnimationFrame(raf);
      snd.destroy();
      removeEventListener('resize', resize); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', vis);
      removeEventListener('pagehide', save);
      for (const L of [...labels]) L.kill();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      batcher.dispose();
      renderer.dispose();
    },
  };
}
