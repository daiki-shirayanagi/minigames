// ハラペコQちゃん式の1人用プッシャーのルール。DOM / three に依存しない。
//   カラスが腕ごと下りてきて、レールの先の「チャンス」の箱でくちばしを閉じる。その時に箱の中にあるメダルをくわえると、ルーレット。
//   止まった枚数（90、50、10、5、2）が、プッシャーに出る。同時に2枚くわえても1回。くわえられなかったメダルは、プッシャーに落ちる
import { createBonus, ODDS, HOPPER } from './bonus.js';
export { ODDS, HOPPER };

export const CYCLE = 7.2, BITE = 3.6;            // 腕が1往復する秒数 / そのうち、くちばしを閉じる時
const DOWN = 1.5, STAY = 0.7;                    // 下りる、上がるのにかかる秒数 / 下で待つ秒数（BITE の前後）
export const ROLL = 1.5, INBOX = 0.32;           // 入れてから箱に入るまで / 箱を通りぬけるまでの秒数
const WOBBLE = 0.4, GAP = 0.28;
export const EXIT = { x: 1.0, y: 2.7, z: 1.75 };  // レールの終わり
const smooth = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };

export function createCrow({ R, saved = null, on = () => {}, rnd = Math.random } = {}) {
  const B = createBonus(R, { saved, on, rnd, show: 2.6 });
  let gap = 0;
  const S = {
    B, t: 0,
    coins: [],       // レールの上のメダル { t, arrive }
    held: 0,         // くわえているメダルの枚数
    // 腕の高さ。0 = 上、1 = 箱の中
    get low() { return smooth((S.t - (BITE - STAY - DOWN)) / DOWN) * (1 - smooth((S.t - BITE - STAY) / DOWN)); },
    // くちばしを閉じるまでの秒数。マイナスは閉じた後
    get biteIn() { return BITE - S.t; },
    get ready() { return gap <= 0; },
    drop() {
      if (!S.ready) return false;
      gap = GAP; B.paid();
      S.coins.push({ t: 0, arrive: ROLL + (rnd() + rnd() - 1) * WOBBLE }); on('drop');
      return true;
    },
    update(dt) {
      gap -= dt;
      const t0 = S.t; S.t += dt;
      for (const c of S.coins) c.t += dt;
      if (t0 < BITE - STAY - DOWN && S.t >= BITE - STAY - DOWN) on('caw');
      if (t0 < BITE && S.t >= BITE) bite();
      if (S.held && S.t > BITE + STAY + DOWN) { S.held = 0; on('swallow'); }
      if (S.t >= CYCLE) S.t -= CYCLE;
      for (const c of [...S.coins]) if (c.t > c.arrive + INBOX) {
        S.coins.splice(S.coins.indexOf(c), 1);
        B.pusher.drop(EXIT.x, EXIT.y, EXIT.z, { x: -1.6 + rnd() * 2, y: 0, z: -0.4 + rnd() * 0.6 });
      }
      B.update(dt);
    },
    flying: () => S.coins.length,
    busy: () => S.coins.length > 0 || B.queue > 0 || !!B.draw || B.owed > 0,
    save: () => B.save(),
  };
  function bite() {
    const got = S.coins.filter((c) => c.t >= c.arrive && c.t <= c.arrive + INBOX);
    if (!got.length) return on('snap', { near: S.coins.length > 0 });
    S.coins = S.coins.filter((c) => !got.includes(c));
    S.held = got.length; B.win(); on('catch', { n: got.length });
  }
  return S;
}
