// ピエロの台で、入れるタイミングごとに、メダルがスキマに落ちる割合を物理で測る。
//   node tools/circus-slots.mjs [タイミングごとの枚数] [スキマの角度 幅 レールを出る速さ]（省くと circus.js の値）
//   F = 入った、n = スキマの上を通った、. = はずれ。左の数字は、入れた時の台の角度（スキマの間隔に対する割合）
import RAPIER from '@dimforge/rapier3d-simd-compat';
import { createCircus, DISC, EXIT, HOLES } from '../src/games/arcade/kids/circus.js';

await RAPIER.init();
const N = +process.argv[2] || 12, [open, slot, v] = process.argv.slice(3).map(Number), P = (Math.PI * 2) / HOLES, STEPS = 20, DT = 1 / 60, took = [];
if (open) { DISC.open = open; DISC.slot = slot; EXIT.v = v; }
let got = '', fits = 0;
const S = createCircus({ R: RAPIER, on: (e, d) => { if (e === 'fit') got = 'F'; if (e === 'miss') got = d.near ? 'n' : '.'; } });
for (let k = 0; k < STEPS; k++) {
  let row = '';
  for (let j = 0; j < N; j++) {
    while (!S.ready || S.coins.length) S.update(DT);
    // 抽選と払い出しは止めて、台のメダルが増えすぎないようにする
    S.B.queue = S.B.owed = 0; S.B.draw = null; got = '';
    while (S.B.pusher.coins.length > 60) S.B.pusher.world.removeRigidBody(S.B.pusher.coins.pop().b);
    S.angle = (k / STEPS + Math.floor(Math.random() * HOLES)) * P; S.drop();
    let t = 0; for (; !got; t += DT) S.update(DT);
    took.push(t); row += got; if (got === 'F') fits++;
  }
  console.log((k / STEPS).toFixed(2), row);
}
took.sort((a, b) => a - b);
console.log(`${process.argv.slice(3).join(' ')} 全体 ${((fits / took.length) * 100).toFixed(0)}%、結果が出るまで 中央 ${took[took.length >> 1].toFixed(1)}秒、最長 ${took.at(-1).toFixed(1)}秒`);
