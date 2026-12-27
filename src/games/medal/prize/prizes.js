// 景品の一覧と、持っている景品・棚の並びの保存。DOM / 描画に依存しない。
//   medal-prizes   { owned: { 景品の id: 個数 }, shelf: [棚の場所ごとの景品の id か null] }
import { loadCredits, spendCredits } from '../save.js';

export const COLS = 4, ROWS = 4, SLOTS = COLS * ROWS;

// 並び順は値段の順。いちばん安い景品は 1000枚
export const PRIZES = [
  { id: 'duck', name: 'おふろのアヒル', price: 1000, text: 'つやつやのゴム製。棚の上でも、いつもごきげん。' },
  { id: 'star', name: 'おほしさまクッション', price: 1200, text: 'ふかふかの流れ星。抱えるとよく眠れるらしい。' },
  { id: 'cactus', name: 'はなさきサボテン', price: 1500, text: '砂漠から来た小さな鉢。水やりはいらない。' },
  { id: 'cat', name: '夜色ねこのぬいぐるみ', price: 1800, text: '宮殿の屋根に住む黒ねこ。鈴は本物の真ちゅう。' },
  { id: 'camel', name: 'ラクダのぬいぐるみ', price: 2000, text: 'すごろくの旅の相棒が、ふわふわになった。' },
  { id: 'lantern', name: '星あかりのランタン', price: 2500, text: '色ガラスの窓から、やわらかい光がこぼれる。' },
  { id: 'hourglass', name: '砂漠の砂時計', price: 3000, text: '金色の砂が、さらさらと落ち続ける。' },
  { id: 'globe', name: '宮殿のスノードーム', price: 3500, text: '砂漠の宮殿に、めずらしく雪がふる夜。' },
  { id: 'gacha', name: 'カプセルマシン', price: 4000, text: '色とりどりのカプセル入り。回すのは飾ってから。' },
  { id: 'robot', name: 'ブリキのロボット', price: 4500, text: '背中のゼンマイで動く、昔なつかしいおもちゃ。' },
  { id: 'arcade', name: 'ミニチュアゲーム機', price: 5000, text: '手のひらサイズの筐体。画面もちゃんと光る。' },
  { id: 'carpet', name: '空とぶじゅうたん', price: 6000, text: '棚の上でも、ふわりと浮いている。' },
  { id: 'lamp', name: '魔法のランプ', price: 8000, text: 'こすると何かが起きる、とうわさの一品。' },
  { id: 'chest', name: '盗賊の宝箱', price: 10000, text: 'ふたが閉まらないほどの金貨と宝石。' },
  { id: 'gem', name: '王家のサファイア', price: 15000, text: '夜空をとじこめた、宮殿の秘宝。' },
  { id: 'pusher', name: '黄金のメダルプッシャー', price: 30000, text: '純金色の特別な1台。押し台も本当に動く。' },
];
export const prizeOf = (id) => PRIZES.find((p) => p.id === id);

const KEY = 'medal-prizes';

export function loadRoom() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
  const owned = {}, left = {};
  for (const { id } of PRIZES) {
    const n = saved?.owned?.[id];
    if (Number.isInteger(n) && n > 0) owned[id] = left[id] = n;
  }
  // 持っている数より多くは飾れない
  const shelf = Array.from({ length: SLOTS }, (_, i) => {
    const id = saved?.shelf?.[i];
    if (!left[id]) return null;
    left[id]--;
    return id;
  });
  return { owned, shelf };
}
function saveRoom(room) {
  try { localStorage.setItem(KEY, JSON.stringify(room)); return true; } catch { return false; }
}

// メダルを払って景品をもらう。枚数が足りない時や保存できない時は、何も変えずに false を返す
export function exchange(id) {
  const prize = prizeOf(id);
  if (!prize || loadCredits() < prize.price) return false;
  const room = loadRoom();
  room.owned[id] = (room.owned[id] ?? 0) + 1;
  if (!saveRoom(room)) return false;
  spendCredits(prize.price);
  return true;
}

// 飾らずにしまってある景品 [{ ...景品, n: 個数 }]
export function stored(room) {
  return PRIZES
    .map((p) => ({ ...p, n: (room.owned[p.id] ?? 0) - room.shelf.filter((id) => id === p.id).length }))
    .filter((p) => p.n > 0);
}

// 景品を棚の to に置く。from は元の場所で、しまってあった物は null。先に物があれば、棚どうしなら入れかえ、しまってあった物とならしまう
export function place(room, id, from, to) {
  const shelf = [...room.shelf];
  if (from !== null) shelf[from] = shelf[to];
  shelf[to] = id;
  const next = { ...room, shelf };
  saveRoom(next);
  return next;
}
export function putAway(room, slot) {
  const next = { ...room, shelf: room.shelf.map((id, i) => (i === slot ? null : id)) };
  saveRoom(next);
  return next;
}
