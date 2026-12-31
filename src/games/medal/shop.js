// おこづかいとコイン交換のルール。DOM / 物理に依存しない。
// おこづかいはゲームの中だけのもので、実際の課金はない。画面では「お金」「買う」「所持金」と書かず、本物のお金が要ると思わせない
export const DAILY_YEN = 100;  // 1日1回、台を開くともらえるおこづかい
const START_YEN = 500;         // 最初から持っているおこづかい

// 高いものほど1円あたりの枚数が増える。いちばん安いものは DAILY_YEN 以下にする（詰んでも、その日のうちに再開できる）
export const ITEMS = [
  { yen: 100, medals: 20 },
  { yen: 500, medals: 100 },
  { yen: 1000, medals: 250 },
  { yen: 2000, medals: 600 },
  { yen: 3000, medals: 1000 },
  { yen: 5000, medals: 2000 },
];
// いちばん安いものと比べて、何%多くもらえるか
export const extra = (it) => Math.round(((it.medals / it.yen) / (ITEMS[0].medals / ITEMS[0].yen) - 1) * 100);

export function newPurse(saved) {
  const { yen, day } = saved ?? {};
  return {
    yen: Number.isInteger(yen) && yen >= 0 && yen <= 1e9 ? yen : START_YEN,
    day: typeof day === 'string' ? day : '', // 最後におこづかいをもらった日（端末の日付）
  };
}
// 今日の分をまだもらっていなければ足し、もらえた額を返す
export function claimDaily(purse, now = new Date()) {
  const day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (purse.day === day) return 0;
  purse.day = day;
  purse.yen += DAILY_YEN;
  return DAILY_YEN;
}
