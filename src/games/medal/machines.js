// 4台の設定。盤面の形、メダルの動き、当たりやすさ、色を台ごとに変える。DOM / three / 物理に依存しない。
//
//   pins    ピン [x, y, 半径]。省いた半径は C.pinR。壁やとなりのピンとの間は、メダル1枚（直径1）より広く空ける。
//           すき間なく並べて坂にする時は、メダルが入らないよう 0.8 以下の間隔にする
//   board   physics.js の C を上書きする値。押し台は pusherC + pusherA を 1.5 以下（タワーの昇降口の手前）、pusherC - pusherA を -0.3 以上にする
//   chucker チャッカーの動き。省いた値は physics.js の C.chucker。どの台でも、投入したメダルの7%前後が通るように決める
//   hole    横穴の奥行き。省いた時は physics.js の C.hole.len。長いほど吐き出し率が下がる。balance.js の補正だけで目標に届くように決める
//   stage   はじめて遊ぶ時に置いておくメダル、小ジュエル、タワーの数
//   weights 小ジュエルの色の出やすさ。省いた色は jewels.js の値
//   purples 左右の台を合わせて、紫のジュエルを同時に何個まで置くか。省くと1個
//   keys    タワーが出るまでのカギの数
//   red / blue  ジャックポット。start から始まり、メダル1枚ごとに rate ずつ max まで増える
//   pal     theme.js の PAL を上書きする色

const grid = (rows, pitch) => rows.flatMap((y, i) => (i % 2 ? [-1.5, -0.5, 0.5, 1.5] : [-1, 0, 1]).map((k) => [k * pitch, y]));
const mirror = (list) => list.flatMap(([x, y, r]) => (x ? [[-x, y, r], [x, y, r]] : [[x, y, r]]));

export const MACHINES = [
  {
    id: 'palace', name: '王宮の台', sign: 'ROYAL PALACE',
    lead: '基本の台。ピンが均等に並び、メダルが台全体に広がる。',
    pins: grid([7.0, 5.9, 4.8, 3.7], 2.1),
    board: {}, stage: { coins: 170, jewels: 4, tower: 0 }, weights: {}, keys: 7, chucker: { swing: 3 },
    red: { start: 100, max: 500, rate: 0.15 }, blue: { start: 50, max: 300, rate: 0.06 },
    pal: {},
  },
  {
    id: 'oasis', name: '泉の台', sign: 'OASIS',
    lead: '真ん中の大玉がメダルを左右に分ける。すごろくに進むジュエルが出やすい。',
    pins: [[0, 5.4, 0.7], ...mirror([[2.2, 5.4], [1.2, 7.2], [1.2, 3.6], [3.6, 6.4], [3.6, 4.2]])],
    board: { pusherT: 5.0, barPeriod: 3.4, barSwing: 0.4 },
    stage: { coins: 150, jewels: 6, tower: 0 }, weights: { pink: 28, yellow: 22, green: 38, purple: 10 }, keys: 7, chucker: { swing: 3.9, half: 0.4 }, hole: 2.9,
    red: { start: 80, max: 400, rate: 0.1 }, blue: { start: 80, max: 400, rate: 0.11 },
    pal: {
      lapis: '#0b6a6e', lapisDark: '#063a44', teal: '#1a5fae', crimson: '#0d8f7a', inner: '#0a3d5c', sign: '#0a4fa0',
      pusher: ['#7a4a12', '#d9912f', '#a8641a'], sky: ['#04203a', '#0c4a6e', '#1f8f8a', '#ffd98a'], far: '#1d6a66', bg: ['#03141f', '#07303f', '#0f5a55', '#082a2c'],
    },
  },
  {
    id: 'canyon', name: '盗賊の谷の台', sign: 'THIEVES VALLEY',
    lead: '坂がメダルを中央に集め、押し台も速い。RED JP が大きく育つ。',
    pins: [...mirror([[3.7, 6.7], [3.15, 6.15], [2.6, 5.6], [2.05, 5.05], [1.5, 4.5], [3.6, 3.9]]), [0, 3.5]],
    board: { pusherC: 0.75, pusherA: 0.75, pusherT: 2.9, barPeriod: 2.0, barSwing: 0.55 },
    stage: { coins: 190, jewels: 3, tower: 0 }, weights: { pink: 44, yellow: 28, green: 12, purple: 12 }, keys: 8, chucker: { swing: 3.9, half: 0.45 },
    red: { start: 200, max: 800, rate: 0.25 }, blue: { start: 30, max: 200, rate: 0.04 },
    pal: {
      lapis: '#8a2413', lapisDark: '#4a1009', teal: '#5a2a1a', crimson: '#c4581c', inner: '#3a140c', sign: '#3d1f6e',
      pusher: ['#5a0f1e', '#c22a3a', '#8a1626'], sky: ['#2a0820', '#6a1430', '#c9402e', '#ffb35c'], far: '#6d1f35', bg: ['#17060f', '#3a0d1e', '#7a2a1e', '#3a120c'],
    },
  },
  {
    id: 'moon', name: '月の塔の台', sign: 'MOON TOWER',
    lead: '月の屋根がメダルを両端へ流す。カギ5本でタワーが出て、紫のジュエルも多い。',
    pins: [
      ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (0.5 + (i - 4) * 0.088); return [+(Math.cos(a) * 2.4).toFixed(3), +(4.6 + Math.sin(a) * 2.4).toFixed(3)]; }),
      ...mirror([[1.05, 4.5], [3.4, 4.6], [2.2, 3.5]]), [0, 3.4],
    ],
    board: { pusherT: 4.4, barPeriod: 2.4, barSwing: 0.6 },
    stage: { coins: 110, jewels: 4, tower: 1 }, weights: { pink: 42, yellow: 24, green: 12, purple: 20 }, purples: 2, keys: 5, chucker: { swing: 4.1, half: 0.5 },
    red: { start: 100, max: 400, rate: 0.1 }, blue: { start: 60, max: 300, rate: 0.06 },
    pal: {
      lapis: '#3c4a78', lapisDark: '#1a2347', teal: '#2a2f6a', crimson: '#6c7ec2', inner: '#141a44', sign: '#23306e',
      pusher: ['#3a1f6e', '#8f7ae0', '#5a3fae'], sky: ['#02040f', '#0c1a4a', '#33539a', '#cfe0ff'], far: '#33457f', bg: ['#02030c', '#0a1233', '#22346a', '#0c1434'],
    },
  },
];
export const machineOf = (id) => MACHINES.find((m) => m.id === id) ?? MACHINES[0];
