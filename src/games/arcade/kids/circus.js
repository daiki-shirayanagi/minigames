// ドキドキピエロくん式の1人用プッシャーのルール。DOM / three に依存しない。
//   入れたメダルは、台の上を右から左へ飛び、左のレールを回って、ピエロの足元の回る円盤にのる。
//   円盤の穴に入るとキックゲーム。ピエロがけったボールが止まった枚数（90、50、10、5、2）が、プッシャーに出る。
//   穴に入らなかったメダルは、円盤の手前からプッシャーに落ちる
import { createBonus, ODDS, HOPPER } from './bonus.js';
export { ODDS, HOPPER };

const TAU = Math.PI * 2;
export const HOLES = 5, SPIN = TAU / 6;          // 円盤の穴の数 / 回る速さ（約6秒で1周）
export const DISC = { x: -0.3, y: 3.3, z: 0.4, r: 1.5, ring: 1.12 }; // 円盤の中心、半径、穴の位置
export const ENTER = Math.PI * 0.86;             // レールの出口の角度（0 = 右、π/2 = 手前、π = 左）
export const TRAVEL = 1.25, FIT = 0.11;          // 入れてから円盤にのるまでの秒数 / 穴に入る、ずれの角度
const WOBBLE = 0.26, GAP = 0.28;                  // 転がる時間のばらつき / 続けて入れられる間隔
export const SLIDE = 0.55, SINK = 0.3;           // 円盤から落ちるまで / 穴に沈むまで
export const KICK = 2.4;

export function createCircus({ R, saved = null, on = () => {}, rnd = Math.random } = {}) {
  const B = createBonus(R, { saved, on, rnd, show: KICK });
  let gap = 0;
  const S = {
    B, angle: rnd() * TAU,
    coins: [],   // 台に落ちる前のメダル { t, arrive, state: 'roll' | 'sink' | 'slide', hole }
    get ready() { return gap <= 0; },
    drop() {
      if (!S.ready) return false;
      gap = GAP; B.paid();
      const c = { t: 0, arrive: TRAVEL + (rnd() + rnd() - 1) * WOBBLE, state: 'roll' };
      S.coins.push(c); on('drop', c);
      return true;
    },
    update(dt) {
      gap -= dt; S.angle = (S.angle + SPIN * dt) % TAU;
      for (const c of [...S.coins]) {
        c.t += dt;
        if (c.state === 'roll' && c.t >= c.arrive) {
          const u = ((ENTER - S.angle) / TAU) * HOLES, off = ((u - Math.round(u)) / HOLES) * TAU;
          c.t = 0; c.a = ENTER - S.angle; // 円盤の上での角度
          if (Math.abs(off) < FIT) { c.state = 'sink'; c.a -= off; on('fit'); B.win(); }
          else { c.state = 'slide'; on('miss', { near: Math.abs(off) < FIT * 2.2 }); }
        } else if (c.state === 'sink' && c.t >= SINK) S.coins.splice(S.coins.indexOf(c), 1);
        else if (c.state === 'slide' && c.t >= SLIDE) {
          S.coins.splice(S.coins.indexOf(c), 1);
          const p = S.place(c); B.pusher.drop(p.x, p.y, p.z, { x: rnd() * 1.6, y: 0, z: 0.8 + rnd() });
        }
      }
      B.update(dt);
    },
    // 円盤の上のメダルの位置。手前へすべっていき、ふちから落ちる
    place(c) {
      const k = Math.min(1, c.t / SLIDE), a = ENTER - (ENTER - Math.PI * 0.55) * k, r = DISC.ring + (DISC.r + 0.35 - DISC.ring) * k * k;
      return { x: DISC.x + Math.cos(a) * r, y: DISC.y + 0.1 - Math.max(0, k - 0.7) * 0.6, z: DISC.z + Math.sin(a) * r };
    },
    // まだ台にのっていないメダルは、次に開いた時に返す
    flying: () => S.coins.filter((c) => c.state !== 'sink').length,
    busy: () => S.coins.length > 0 || B.queue > 0 || !!B.draw || B.owed > 0,
    save: () => B.save(),
  };
  return S;
}
