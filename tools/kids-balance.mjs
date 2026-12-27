// 子供向けの台の戻り率を測る。ねらった瞬間から、押すのがどれだけずれるかで上手さを表す。
//   node tools/kids-balance.mjs [台 frog,circus,crow] [枚数] [上手さの番号 0〜4]
import RAPIER from '@dimforge/rapier3d-simd-compat';
import { createFrog, SPOTS, powerFor, holdFor } from '../src/games/arcade/kids/frog.js';
import { createCircus, HOLES, SPIN } from '../src/games/arcade/kids/circus.js';
import { createCrow, BITE, CYCLE, ROLL, INBOX } from '../src/games/arcade/kids/crow.js';

const kinds = (process.argv[2] || 'frog,circus,crow').split(','), N = +process.argv[3] || 1200, DT = 1 / 60, TAU = Math.PI * 2;
const gauss = () => { let s = 0; for (let i = 0; i < 12; i++) s += Math.random(); return s - 6; };
const PLAYERS = { 'でたらめ': null, '小さい子（ずれ±0.15秒）': 0.15, 'ふつう（±0.09秒）': 0.09, '上手（±0.045秒）': 0.045, '達人（±0.02秒）': 0.02 };
const AIM = 0.1; // ピエロの台で、入れるのにいちばん良い時の台の角度（スキマの間隔に対する割合）。circus.js の寸法を変えたら tools/circus-slots.mjs で測り直す
const wrap = (a) => ((a % TAU) + TAU) % TAU;

const RUN = {
  frog(sd) {
    let got = 0, sec = 0, hit = 0, top = 0; const n = N * 10, S = createFrog({ on: (e, d) => { if (e === 'win') { got += d.n; hit++; top = Math.max(top, d.n); } } });
    const step = () => { S.update(DT); sec += DT; };
    for (let i = 0; i < n; i++) {
      while (!S.ready) step();
      S.insert(); for (let k = 0; k < 0.7; k += DT) step();
      const hold = sd === null ? Math.random() * 1.2 : Math.max(0, holdFor(powerFor(SPOTS[S.spot] + 0.25)) + gauss() * sd);
      S.press(); for (let k = 0; k < hold; k += DT) step();
      S.release();
    }
    while (S.coins.length) step();
    return [got / n, hit / n, sec / n, `最高 ${top}枚`];
  },
  pusher(make, wait) {
    let got = 0, sec = 0, hit = 0, side = 0; const count = {};
    const S = make({ R: RAPIER, on: (e, d) => { if (e === 'pay') got++; if (e === 'side') side++; if (e === 'fit' || e === 'catch') hit++; if (e === 'odds') count[d.n] = (count[d.n] || 0) + 1; } });
    const step = () => { S.update(DT); sec += DT; }, b0 = S.B.pusher.coins.length;
    for (let i = 0; i < N; i++) { while (!S.ready) step(); wait(S, step); S.drop(); }
    const t = sec; while (S.busy()) step(); for (let k = 0; k < 8; k += DT) step();
    return [got / N, hit / N, t / N, `台 ${b0}→${S.B.pusher.coins.length}枚、横へ ${(side / (side + got) * 100).toFixed(0)}%、${JSON.stringify(count)}`];
  },
  circus: (sd) => RUN.pusher(createCircus, (S, step) => {
    let k = Math.random() * 1.2;
    if (sd !== null) { const p = TAU / HOLES; k = (wrap(AIM * p - S.angle) % p) / SPIN + p / SPIN + gauss() * sd; } // 1つ先のスキマを待つ
    for (; k > 0; k -= DT) step();
  }),
  crow: (sd) => RUN.pusher(createCrow, (S, step) => {
    let k = Math.random() * 1.6;
    if (sd !== null) k = (((BITE - ROLL - INBOX / 2 - S.t) % CYCLE) + CYCLE) % CYCLE + gauss() * sd;
    for (; k > 0; k -= DT) step();
  }),
};
await RAPIER.init();
const only = process.argv[4];
for (const k of kinds) for (const [p, sd] of Object.entries(PLAYERS).filter((_, i) => only === undefined || i === +only)) {
  const [r, h, s, note] = RUN[k](sd);
  console.log(`${k} ${p}: 戻り率 ${(r * 100).toFixed(0)}%、当たり ${(h * 100).toFixed(0)}%、1枚 ${s.toFixed(1)}秒、${note}`);
}
