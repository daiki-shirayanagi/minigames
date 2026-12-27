// ピエロとカラスの台に共通の仕組み: ハズレなしの抽選（90、50、10、5、2枚）、当たった枚数を台へ出す払い出し口、プッシャー、吐き出し率の調整。
//   枚数の並びは実機と同じ。当たりやすさは公開されていないので、W と g はこのゲームで決めた値
import { newMeter, countIn, countOut, countBoard, payRate, TARGET } from '../../medal/balance.js';
import { createPusher } from './pusher.js';
import { pick, int } from './meter.js';

export const ODDS = [90, 50, 10, 5, 2];
const W = [0.7, 2, 8, 26, 64], g = [1, 1, 0.5, 0, -1]; // 出やすさ / 出ていない時に増え、出すぎの時に減る度合い
const FORCE = 6, SPAN = 0.04, EVERY = 0.13;             // EVERY: 払い出し口からメダルが出る間隔 秒
export const HOPPER = { x: -3.1, y: 5.2, z: 1.9, out: 0.6, dz: 0, push: [2.5, 7] }; // 払い出し口（左上）。out: 筒からメダルが出る所までの右への距離、dz: 手前への距離 / push: 右へ出る勢い

// show: 抽選の演出の秒数 / size: 台の寸法（pusher.js の BASE から変える所） / hopper: 払い出し口 / step: 物理の1刻みごとに呼ぶ
export function createBonus(R, { saved, on, rnd, show, size, hopper = HOPPER, step }) {
  const meter = newMeter(saved?.meter);
  let wait = 0;
  const B = {
    queue: int(saved?.queue, 0, 20, 0), // まだ抽選していない当たりの数
    draw: null,                          // 演出中の抽選 { i, t }
    last: null,                          // 前の抽選の結果（ランプがついたままになる）
    hopper,
    owed: int(saved?.owed, 0, 2000, 0),  // これから台に出る枚数
    pusher: createPusher(R, { saved: saved?.board, size, on: { step, pay() { countOut(meter); on('pay', { n: 1 }); }, lost: () => on('side'), hit: (p) => on('land', p) } }),
    get rate() { return payRate(meter); },
    paid() { countIn(meter); },
    win() { B.queue++; },
    update(dt) {
      if (!B.draw && B.queue) {
        const luck = Math.max(-1, Math.min(1, (TARGET - payRate(meter)) / SPAN));
        const c = pick(ODDS.map((n, i) => ({ i, w: W[i] * FORCE ** (luck * g[i]) })), rnd);
        B.queue--; B.last = null; B.draw = { i: c.i, t: 0 }; on('draw', { i: c.i });
      }
      if (B.draw && (B.draw.t += dt) >= show) { const { i } = B.draw; B.draw = null; B.last = i; B.owed += ODDS[i]; on('odds', { i, n: ODDS[i] }); }
      wait -= dt;
      if (B.owed && wait <= 0 && B.pusher.coins.length < B.pusher.P.max - 5) {
        wait = EVERY; B.owed--;
        B.pusher.drop(hopper.x + hopper.out, hopper.y, hopper.z + hopper.dz + (rnd() - 0.5) * 0.3, { x: hopper.push[0] + rnd() * (hopper.push[1] - hopper.push[0]), y: 1 + rnd(), z: -0.8 + rnd() * 2.2 });
        on('eject');
      }
      B.pusher.update(dt);
      countBoard(meter, B.pusher.coins.length + B.owed);
    },
    // 演出の途中で閉じた当たりは、結果の枚数を次に払い出す
    save: () => ({ meter, queue: B.queue, owed: B.owed + (B.draw ? ODDS[B.draw.i] : 0), board: B.pusher.snapshot() }),
  };
  return B;
}
