// 子供向けの台の戻り率を測る。ねらった瞬間から、押すのがどれだけずれるかで上手さを表す。
//   node tools/kids-balance.mjs [枚数]
import { createFrog, FROGS, powerFor } from '../src/games/arcade/kids/frog.js';
import { createCircus, FALL, SLOTS, R } from '../src/games/arcade/kids/circus.js';
import { createCrow, ROLL } from '../src/games/arcade/kids/crow.js';

const N = +process.argv[2] || 4000, DT = 1 / 60, TAU = Math.PI * 2;
const gauss = () => { let s = 0; for (let i = 0; i < 12; i++) s += Math.random(); return s - 6; };
const PLAYERS = { 'でたらめ': null, '小さい子（ずれ±0.15秒）': 0.15, 'ふつう（±0.09秒）': 0.09, '上手（±0.045秒）': 0.045, '達人（±0.02秒）': 0.02 };

function frog(sd) {
  let got = 0, sec = 0; const S = createFrog({ on: (e, d) => { if (e === 'eat') got += d.n; } });
  for (let i = 0; i < N; i++) {
    const a = S.frogs[Math.floor(Math.random() * 3)], p = powerFor(a.f.z);
    // 口が開いてすぐ押し、メーターが上がっていく時にねらう
    if (sd !== null) while (a.open < 0.9 || a.t > a.f.cycle * 0.2) { S.update(DT); sec += DT; }
    S.press();
    const stop = sd === null ? Math.random() * 2.4 : Math.max(0.05, p * 1.25 + gauss() * sd * S.pace);
    let t = 0; while (sd === null ? t < stop : S.charge < stop) { S.update(DT); t += DT; }
    S.release(); sec += t;
    for (let k = 0; k < 0.8; k += DT) { S.update(DT); sec += DT; }
  }
  return [got / N, sec / N, S.pace];
}
function circus(sd) {
  let got = 0, sec = 0; const S = createCircus({ on: (e, d) => { if (e === 'fit') got += d.n; } });
  const step = () => { S.update(DT); sec += DT; };
  for (let i = 0; i < N; i++) {
    while (!S.ready) step();
    if (sd === null) for (let k = Math.random() * 1; k > 0; k -= DT) step();
    else {
      // 空いたすき間が、落ちた時にちょうど下へ来る瞬間を待つ
      for (;;) {
        const u = ((Math.PI / 2 - (S.angle + S.speed * FALL)) / TAU) * SLOTS, j = ((Math.round(u) % SLOTS) + SLOTS) % SLOTS;
        if (!S.hold && !S.filled[j] && Math.abs(u - Math.round(u)) * (TAU / SLOTS) * R < 0.06) break;
        step();
      }
      // 早すぎる押しも表せるよう、ずれは「すき間1つ分」ではなく遅れの分布で入れる
      const late = gauss() * sd; if (late > 0) for (let k = 0; k < late; k += DT) step(); else S.angle += S.speed * late;
    }
    while (!S.drop()) step();
    for (let k = 0; k < 0.7; k += DT) step();
  }
  return [got / N, sec / N, S.pace];
}
function crow(sd) {
  let got = 0, sec = 0; const S = createCrow({ on: (e, d) => { if (e === 'open') got += d.n + d.extra; } });
  const step = () => { S.update(DT); sec += DT; };
  for (let i = 0; i < N; i++) {
    while (!S.ready) step();
    if (sd === null) for (let k = Math.random() * 2.2; k > 0; k -= DT) step();
    else {
      const at = S.snapAt - ROLL; // 拍の中で、転がし始めるとちょうど合う時
      let g = 0; const aim = ((at + gauss() * sd * S.pace) + S.cycle) % S.cycle;
      while (Math.abs(S.t - aim) > DT * S.pace && g++ < 600) step();
    }
    S.drop(); while (S.coin) step();
  }
  return [got / N, sec / N, S.pace];
}
for (const [name, f] of Object.entries({ 'ぱっくんガエル': frog, 'くるくるサーカス': circus, 'カラスのカーくん': crow }))
  console.log(name + '\n' + Object.entries(PLAYERS).map(([p, sd]) => { const [r, s, v] = f(sd); return `  ${p}: ${(r * 100).toFixed(0)}%（1枚 ${s.toFixed(1)}秒、終わりの速さ ${v.toFixed(2)}）`; }).join('\n'));
