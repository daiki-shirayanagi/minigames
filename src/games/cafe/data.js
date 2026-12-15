// ほそぼそ珈琲：ゲームの数字（相場は都市部の個人カフェを想定）

export const START_CAPITAL = 5_000_000; // 自己資金
export const START_DATE = Date.UTC(2027, 3, 1); // 2027-04-01（木）
export const CLOSED_DOW = 3; // 定休日（水曜）
export const DOW = ['日', '月', '火', '水', '木', '金', '土'];

// 営業時間 8:00〜19:00 を現実の 60 秒で
export const OPEN_MIN = 8 * 60;
export const CLOSE_MIN = 19 * 60;
export const DAY_SEC = 60;

// 物件。tables: [2人席の数, 4人席の数]。base: 知名度100%・★4 のときの1日の来店組数の目安
// curve: 時間帯ごとの来店の重み（8時台〜18時台の11本）
export const PROPERTIES = [
  {
    id: 'home', name: '住宅街の居抜き', area: '住宅街', tsubo: 8, rent: 120_000, depositMonths: 6, fitout: 1_200_000,
    tables: [3, 1], w: 5.2, utilities: 35_000, base: 15, aware: 1.0,
    dow: [1.25, 0.9, 0.9, 1, 0.95, 1.0, 1.3],
    curve: [1.0, 1.3, 1.1, 0.8, 0.9, 0.9, 1.2, 1.3, 0.8, 0.5, 0.3],
    sizes: [0.5, 0.38, 0.12],
    note: '前のカフェの設備がそのまま使える小さな店。家賃は安いが、来るのは近所の人くらい。',
  },
  {
    id: 'shotengai', name: '商店街の2階', area: '商店街', tsubo: 12, rent: 140_000, depositMonths: 6, fitout: 2_500_000,
    tables: [4, 2], w: 6.2, utilities: 45_000, base: 15, aware: 0.65,
    dow: [1.2, 0.9, 0.9, 1, 0.9, 1.0, 1.3],
    curve: [0.4, 0.8, 1.0, 1.1, 1.0, 1.0, 1.3, 1.3, 0.9, 0.6, 0.4],
    sizes: [0.45, 0.4, 0.15],
    note: '広さのわりに家賃は手ごろ。ただ2階なので見つけてもらいにくく、知名度が上がるのが遅い。',
  },
  {
    id: 'univ', name: '大学近くの路面店', area: '大学近く', tsubo: 15, rent: 220_000, depositMonths: 6, fitout: 3_500_000,
    tables: [6, 2], w: 7.2, utilities: 55_000, base: 24, aware: 1.1,
    dow: [0.55, 1.1, 1.1, 1, 1.1, 1.0, 0.6],
    curve: [0.3, 0.6, 0.9, 1.0, 1.3, 1.2, 1.4, 1.4, 1.2, 1.0, 0.8],
    sizes: [0.45, 0.4, 0.15],
    note: '学生がよく通る。平日は昼すぎから混むが、土日はがらんとする。',
  },
  {
    id: 'station', name: '駅前の1階', area: '駅前', tsubo: 20, rent: 450_000, depositMonths: 10, fitout: 6_500_000,
    tables: [7, 3], w: 8.4, utilities: 75_000, base: 38, aware: 1.4,
    dow: [0.75, 1.1, 1.1, 1, 1.1, 1.1, 0.8],
    curve: [2.0, 1.6, 0.9, 0.8, 1.4, 1.2, 0.8, 0.9, 1.0, 1.1, 0.8],
    sizes: [0.65, 0.28, 0.07],
    note: '人通りは抜群。そのぶん家賃も保証金も桁が違う。1人で回せる客の数には限りがある。',
  },
];
export const propById = (id) => PROPERTIES.find((p) => p.id === id);
export const seatsOf = (p) => p.tables[0] * 2 + p.tables[1] * 4;

export const LOAN_OPTIONS = [0, 3_000_000, 5_000_000, 10_000_000];
export const LOAN_RATE = 0.02; // 年利
export const LOAN_MONTHS = 84; // 7年・元金均等
export const MISC_MONTHLY = 15_000; // 通信・保険・雑費
export const DEPRECIATION_MONTHS = 60; // 内装・設備は5年で償却

// 材料。unit は在庫の単位、pack は発注の単位、price は1unitの仕入れ値、life は日持ち（日）
export const INGREDIENTS = {
  beans: { name: 'コーヒー豆', unit: 'g', pack: 500, price: 1.8, life: 30, step: 500, disp: (q) => `${(q / 1000).toFixed(1)}kg`, def: 1500 },
  milk: { name: '牛乳', unit: 'ml', pack: 1000, price: 0.23, life: 7, step: 1000, disp: (q) => `${(q / 1000).toFixed(1)}L`, def: 3000 },
  bread: { name: '食パン', unit: '枚', pack: 6, price: 60, life: 3, step: 6, disp: (q) => `${q}枚`, def: 12 },
  cake: { name: 'ケーキ', unit: '個', pack: 1, price: 240, life: 2, step: 1, disp: (q) => `${q}個`, def: 5 },
};

// メニュー。misc はカップ・ナプキン・バターなど1品ごとの消耗品
export const MENU = {
  blend: { name: 'ブレンド', icon: '☕', price: 480, kind: 'drink', station: 'coffee', make: 1.8, recipe: { beans: 15 }, misc: 10, w: 36 },
  latte: { name: 'カフェラテ', icon: '🥛', price: 550, kind: 'drink', station: 'espresso', make: 2.5, recipe: { beans: 18, milk: 200 }, misc: 10, w: 32 },
  iced: { name: 'アイスコーヒー', icon: '🧊', price: 500, kind: 'drink', station: 'coffee', make: 1.8, recipe: { beans: 20 }, misc: 15, w: 22 },
  toast: { name: 'トースト', icon: '🍞', price: 450, kind: 'food', station: 'toaster', make: 3.0, recipe: { bread: 1 }, misc: 40, w: 50 },
  cake: { name: 'ケーキ', icon: '🍰', price: 520, kind: 'food', station: 'showcase', make: 0, recipe: { cake: 1 }, misc: 5, w: 50 },
};
export const FOOD_RATE = 0.5; // 1人がフードも頼む確率

export const unitCost = (id) => {
  const m = MENU[id];
  let c = m.misc;
  for (const [k, q] of Object.entries(m.recipe)) c += INGREDIENTS[k].price * q;
  return c;
};

export const SHOP_NAMES = [
  '喫茶ほそぼそ', 'こもれび珈琲', 'まめのき', '珈琲ひなた', 'Cafe Yururi', 'ねこやなぎ珈琲',
  '喫茶ぽつり', 'あさがお珈琲店', 'Coffee Nokoso', 'すみっこ珈琲', '喫茶いつもの', 'ことこと珈琲',
];
