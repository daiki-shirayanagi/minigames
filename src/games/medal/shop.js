// お金とコイン購入のルール。DOM / 物理に依存しない。お金はゲームの中だけのもので、実際の課金はない。
export const EARN_YEN = 500, EARN_SEC = 30 * 60; // 遊んだ時間でもらえるお金
const START_YEN = 500;                           // 最初から持っているお金。始めてすぐ詰んでも1回は復活できる

// 高いものほど1円あたりの枚数が増える
export const ITEMS = [
  { yen: 500, medals: 100 },
  { yen: 1000, medals: 250 },
  { yen: 2000, medals: 600 },
  { yen: 3000, medals: 1000 },
  { yen: 5000, medals: 2000 },
];
// いちばん安いものと比べて、何%多くもらえるか
export const extra = (it) => Math.round(((it.medals / it.yen) / (ITEMS[0].medals / ITEMS[0].yen) - 1) * 100);

export function newPurse(saved) {
  const { yen, played } = saved ?? {};
  return {
    yen: Number.isInteger(yen) && yen >= 0 && yen <= 1e9 ? yen : START_YEN,
    played: played >= 0 && played < EARN_SEC ? played : 0, // 前にお金をもらってから遊んだ秒数
  };
}
// 遊んだ時間を足し、もらえたお金を返す
export function earn(purse, sec) {
  purse.played += sec;
  if (purse.played < EARN_SEC) return 0;
  purse.played -= EARN_SEC;
  purse.yen += EARN_YEN;
  return EARN_YEN;
}
export const nextMinutes = (purse) => Math.max(1, Math.ceil((EARN_SEC - purse.played) / 60));
