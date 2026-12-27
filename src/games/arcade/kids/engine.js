// 子供向けの3台の組み立て: ルール、3D、音。画面の文字は ui に渡す
import { createCabinet } from '../cabinet.js';
import { createFrog } from './frog.js';
import { createCircus } from './circus.js';
import { createCrow } from './crow.js';
import { createFrogStage } from './frogStage.js';
import { createCircusStage } from './circusStage.js';
import { createCrowStage } from './crowStage.js';

const tone = (cab, ...a) => cab.audio?.tone(...a);
// ピエロとカラスで同じ、抽選とプッシャーの音
const pusherSound = (cab) => ({
  drop() { cab.audio?.dispense(); },
  odds({ n }) { if (n >= 50) { cab.audio?.jackpotHit(true); } else if (n >= 10) cab.audio?.bonus(true); else cab.audio?.lotteryHit(); },
  eject() { cab.audio?.clink(4, 1.2 + Math.random() * 0.3, -0.5); },
  land() { cab.audio?.clink(3, 0.9 + Math.random() * 0.4); },
  pay() { cab.audio?.payout(0); },
});
const oddsText = ({ n }) => ({ say: `${n}枚が台に落ちてくるよ！`, big: n >= 10 ? `${n}枚！` : '', plain: true });
const pusherKind = { state: (S) => ({ queue: S.B.queue, calm: !S.busy() }), press: (S, cab) => { if (S.ready && cab.spend(1)) S.drop(); } };
const KINDS = {
  frog: {
    make: createFrog, stage: createFrogStage,
    sound: (cab) => ({
      insert() { cab.audio?.dispense(); tone(cab, 880, { type: 'square', vol: 0.05, dec: 0.07, at: 0.2 }); },
      hit({ p }) { tone(cab, 150 + p * 60, { type: 'triangle', vol: 0.3, dec: 0.14, slide: 0.5 }); cab.audio?.noise({ vol: 0.14, dec: 0.06, type: 'lowpass', freq: 900 }); },
      shoot({ p }) { tone(cab, 300, { type: 'triangle', vol: 0.14, dec: 0.25, slide: 2 + p * 2 }); },
      tap(c) { cab.audio?.clink(6, 1.3, c.x * 0.2); }, wall() { cab.audio?.clink(3, 0.7); }, slip() { tone(cab, 700, { vol: 0.08, dec: 0.2, slide: 0.5 }); }, fall() { cab.audio?.clink(5, 0.8); },
      win({ n }) { cab.audio?.bonus(true); cab.coins(12); if (n >= 20) cab.audio?.jackpotHit(true); }, miss() { cab.notes([5, 0], 330, { dec: 0.2, at: 0.1 }); },
    }),
    text: {
      insert: ({ odds }) => ({ say: `のっけたら ${odds}枚！ パッドでとばそう` }),
      hit: ({ empty }) => empty ? { say: '先に、メダルを入れてね' } : null,
      win: ({ n }) => ({ say: `のった！ ${n}枚もらえるよ`, big: 'のっかった！', n }),
      miss: ({ over }) => ({ say: over ? 'とびすぎた！ もう少し短くおそう' : 'おしい！ もう少しで のりそう' }),
    },
    state: (S) => ({ charging: S.charge !== null, loaded: S.loaded, full: !S.ready, last: S.last, calm: !S.loaded && !S.coins.length }),
    insert: (S, cab) => { if (S.ready && cab.spend(1)) S.insert(); },
    press: (S) => S.press(), release: (S) => S.release(),
  },
  circus: {
    ...pusherKind, make: createCircus, stage: createCircusStage,
    sound: (cab) => ({
      ...pusherSound(cab),
      roll() { cab.audio?.clink(3, 1.4, -0.2); }, fit() { cab.notes([0, 4, 7, 12], 659); cab.audio?.cupSet(); }, miss() { cab.audio?.clink(4, 0.7); },
      // けってから、ボールが数字まで飛んでいく音
      draw() { tone(cab, 130, { type: 'square', vol: 0.12, dec: 0.12, at: 0.45, slide: 0.5 }); for (let i = 0; i < 6; i++) tone(cab, 520 * 1.12 ** i, { type: 'square', vol: 0.045, dec: 0.09, at: 0.47 + i * 0.25 }); },
    }),
    text: { fit: () => ({ say: 'スキマに入った！ キックゲーム！' }), miss: ({ near }) => ({ say: near ? 'おしい！ スキマの上を通ったよ' : '落ちたメダルが、台のメダルをおすよ' }), odds: oddsText, pay: () => ({ n: 1, add: true }) },
  },
  crow: {
    ...pusherKind, make: createCrow, stage: createCrowStage,
    sound: (cab) => ({
      ...pusherSound(cab),
      caw() { for (const at of [0, 0.32]) for (const d of [0, 0.03]) tone(cab, 520 + d * 900, { type: 'sawtooth', vol: 0.03, dec: 0.2, slide: 0.72, at: at + d }); },
      snap() { tone(cab, 1100, { type: 'square', vol: 0.05, dec: 0.04 }); cab.audio?.noise({ vol: 0.12, dec: 0.03, freq: 2600 }); },
      catch() { cab.notes([0, 4, 7, 12], 587); cab.audio?.clink(8, 1.1); }, tick() { tone(cab, 990, { type: 'square', vol: 0.04, dec: 0.04 }); },
    }),
    text: { catch: () => ({ say: 'パクッ！ くわえた！ ルーレット！' }), snap: ({ near }) => near ? { say: 'おしい！ 箱に来た時に、パクッとするよ' } : null, odds: oddsText, pay: () => ({ n: 1, add: true }) },
  },
};
// この出来事では保存しない（たくさん起きるため）。盤面は SAVE 秒ごとにまとめて保存する
const QUIET = new Set(['pay', 'side', 'land', 'eject', 'caw', 'snap', 'tap', 'wall', 'slip', 'draw', 'roll']), SAVE = 3;

// R: 物理エンジン（ピエロとカラスだけ。medal/rapier.js）
export function createKids(kind, canvas, ui, R) {
  const D = KINDS[kind];
  return createCabinet(canvas, ui, `arcade-${kind}`, (cab) => {
    let stage, since = 0; const sound = D.sound(cab);
    const S = D.make({ R, saved: cab.saved, on(name, d = {}) {
      const t = D.text[name]?.(d);
      if (t?.n) { cab.pay(t.n); navigator.vibrate?.(t.big ? [30, 40, 60] : 15); }
      stage?.on[name]?.(d); sound[name]?.(d);
      if (t) cab.event('say', t);
      if (!QUIET.has(name)) cab.save();
      if (t) cab.emit();
    } });
    // 前に閉じた時、まだ結果が出ていなかったメダルを返す
    if (cab.saved?.back > 0 && cab.saved.back <= 100) cab.pay(cab.saved.back);
    stage = D.stage(canvas, S);
    stage.on.tick = () => sound.tick?.();
    return {
      stage, S, busy: () => false, state: () => D.state(S),
      save: () => ({ ...S.save(), back: S.flying() }),
      start: () => cab.save(),
      insert() { cab.wake(); if (!cab.shopping) { D.insert?.(S, cab); cab.save(); cab.emit(); } },
      press() { cab.wake(); if (!cab.shopping) { D.press(S, cab); cab.emit(); } },
      release() { D.release?.(S, cab); cab.emit(); },
      cancel() { S.cancel?.(); cab.emit(); },
      update(dt, time) { S.update(dt); stage.tick(dt, time); ui.power?.(S.power ?? 0); if ((since += dt) > SAVE) { since = 0; cab.save(); } },
    };
  });
}
