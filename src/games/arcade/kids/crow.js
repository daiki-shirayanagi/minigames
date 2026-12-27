// カラスのカーくんのルール。DOM / three に依存しない。
//   カーくんは「カー、カー、パクッ」のリズムでくちばしを閉じる。ボタンでメダルを転がし、
//   閉じる瞬間にくちばしの前へ来れば、つかんで宝箱へ運んでくれる。続けて成功すると、良い宝箱が開く
import { createMeter, pick, int } from './meter.js';

// 宝箱の中身。w 出やすさ
export const CHESTS = [{ n: 1, w: 58 }, { n: 2, w: 26 }, { n: 3, w: 10 }, { n: 5, w: 4 }, { n: 10, w: 2 }];
export const COMBO = 5, COMBO_PAY = 3;            // 続けて COMBO 回つかむと、おまけ
export const RAIL = [[-4.6, 4.5], [0, 2.15], [4.4, 0.7]]; // メダルが転がる坂 [x, y]。まんなかがくちばしの前
export const ROLL = 1.15;                          // 坂の上から、くちばしの前に来るまでの秒数
const BEAT = 0.62, REST = 0.9, CATCH = 0.115;      // 拍の長さ / パクッの後の休み / つかめるずれ（速さ1の時の秒数）
export const CARRY = 2.3;                          // つかんでから宝箱が開くまで

export function createCrow({ saved = null, on = () => {}, rnd = Math.random } = {}) {
  const meter = createMeter(saved?.meter);
  const S = {
    get pace() { return meter.pace(); }, // 動きの速さ
    t: 0,            // 拍の中の時間（パクッの瞬間が BEAT * 2）
    combo: int(saved?.combo, 0, COMBO - 1, 0),
    coin: null,      // 転がっているメダル { t }
    carry: null,     // 運んでいる { t, chest, n }
    get cycle() { return BEAT * 2 + REST; },
    snapAt: BEAT * 2,
    // メダルの位置。坂を下るほど速くなる
    place(t) {
      const k = (t / ROLL) ** 1.35, x = RAIL[0][0] + (RAIL[1][0] - RAIL[0][0]) * k;
      const [a, b] = x < 0 ? [RAIL[0], RAIL[1]] : [RAIL[1], RAIL[2]];
      return { x, y: a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]) };
    },
    get ready() { return !S.coin && !S.carry; },
    drop() {
      if (!S.ready) return false;
      S.coin = { t: 0 }; meter.in(); on('drop');
      return true;
    },
    update(dt) {
      if (S.carry) {
        S.carry.t += dt;
        if (S.carry.t >= CARRY && !S.carry.open) { S.carry.open = true; const { n, chest, extra } = S.carry; on('open', { n, chest, extra }); }
        if (S.carry.t >= CARRY + 1.1) { S.carry = null; S.t = 0; on('home'); }
        return;
      }
      const t0 = S.t, d = dt * meter.pace();
      S.t += d;
      if (S.coin) S.coin.t += d;
      for (const b of [0, BEAT]) if (t0 <= b && S.t > b) on('caw');
      if (t0 < S.snapAt && S.t >= S.snapAt) snap();
      if (S.t >= S.cycle) S.t -= S.cycle;
      if (S.coin && S.coin.t > ROLL * 1.62) { S.coin = null; S.combo = 0; on('lost'); }
    },
    save: () => ({ combo: S.combo, meter: meter.save() }),
    flying: () => (S.coin ? 1 : 0),
    owed: () => (S.carry && !S.carry.open ? S.carry.n + S.carry.extra : 0),
  };
  function snap() {
    const off = S.coin ? S.coin.t - ROLL : null;
    if (off === null || Math.abs(off) > CATCH) return on('snap', { off });
    S.coin = null; S.combo++;
    const best = S.combo >= COMBO, list = CHESTS.map((c, chest) => ({ ...c, chest })), c = pick(list, rnd);
    S.carry = { t: 0, chest: c.chest, n: c.n, extra: best ? COMBO_PAY : 0 };
    if (best) S.combo = 0;
    meter.out(c.n + S.carry.extra);
    on('catch', { combo: best ? COMBO : S.combo });
  }
  return S;
}
