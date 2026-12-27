// 子供向けの3台の組み立て: ルール、3D、音。画面の文字は ui に渡す
import { createCabinet } from '../cabinet.js';
import { createFrog } from './frog.js';
import { createCircus, SET_PAY } from './circus.js';
import { createCrow, COMBO } from './crow.js';
import { createFrogStage } from './frogStage.js';
import { createCircusStage } from './circusStage.js';
import { createCrowStage } from './crowStage.js';

const tone = (cab, ...a) => cab.audio?.tone(...a);
const KINDS = {
  frog: {
    make: createFrog, stage: createFrogStage,
    sound: (cab) => ({
      shoot() { tone(cab, 260, { type: 'triangle', vol: 0.16, dec: 0.3, slide: 3 }); cab.audio?.noise({ vol: 0.12, dec: 0.1, freq: 1800 }); },
      eat({ i, full, n }) { const b = [196, 262, 147][i]; tone(cab, b, { type: 'square', vol: 0.09, dec: 0.12, slide: 1.5 }); tone(cab, b * 1.2, { type: 'square', vol: 0.09, dec: 0.16, at: 0.14, slide: 1.4 }); cab.coins(n * 2); if (full) { cab.audio?.bonus(true); tone(cab, 95, { type: 'sawtooth', vol: 0.14, dec: 0.6, at: 0.3, slide: 0.6 }); } else cab.notes([4, 7, 12], 523); },
      bonk() { tone(cab, 420, { type: 'triangle', vol: 0.2, dec: 0.1, slide: 0.5 }); },
      splash() { cab.audio?.noise({ vol: 0.16, dec: 0.3, type: 'lowpass', freq: 1100 }); tone(cab, 700, { vol: 0.1, dec: 0.16, slide: 0.4 }); },
    }),
    text: {
      eat: ({ full, name, n }) => ({ say: full ? `${name}がおなかいっぱい！` : `パクッ！ ${name}が食べた`, big: full && 'おなかいっぱい！', n }),
      bonk: () => ({ say: 'おしい！ 口があいた時にいれよう' }), splash: () => ({ say: 'ぽちゃん。もういちど！' }),
    },
    state: (S) => ({ charging: S.charge !== null }), busy: () => false,
    press: (S) => S.press(),
    release: (S, cab) => { if (S.charge === null) return; if (cab.spend(1)) S.release(); else S.cancel(); },
  },
  circus: {
    make: createCircus, stage: createCircusStage,
    sound: (cab) => ({
      drop() { cab.audio?.dispense(); },
      fit({ set, parade, n }) { cab.audio?.clink(9, 0.8); cab.audio?.cupSet(); if (parade) { cab.audio?.jackpotHit(true); cab.coins(12); } else if (set) { cab.audio?.bonus(true); cab.coins(n * 2); } else cab.notes([0, 4, 7], 659); },
      miss() { cab.audio?.clink(5, 0.6); cab.notes([5, 0], 330, { dec: 0.2, at: 0.1 }); },
      turn() { cab.notes([0, 5], 880, { vol: 0.04 }); },
    }),
    text: {
      fit: ({ set, parade, n }) => ({ say: parade ? '4色ぜんぶそろった！' : set ? `3つそろって +${SET_PAY}枚！` : 'はいった！', big: parade ? 'サーカスパレード！' : set ? 'そろった！' : '', n }),
      miss: ({ full }) => ({ say: full ? 'そこは、もう入っているよ' : 'おしい！ すき間が下に来る少し前に押そう' }),
      turn: () => ({ say: 'くるりん！ 向きが変わるよ' }),
    },
    state: (S) => ({ done: [...S.done] }), busy: (S) => S.flying() > 0 || S.hold > 0,
    press: (S, cab) => { if (S.ready && cab.spend(1)) S.drop(); },
  },
  crow: {
    make: createCrow, stage: createCrowStage,
    sound: (cab) => ({
      caw() { for (const at of [0, 0.03]) tone(cab, 520 + at * 900, { type: 'sawtooth', vol: 0.035, dec: 0.17, slide: 0.72, at }); },
      snap() { tone(cab, 1100, { type: 'square', vol: 0.05, dec: 0.04 }); cab.audio?.noise({ vol: 0.14, dec: 0.03, freq: 2600 }); },
      drop() { cab.audio?.dispense(); }, lost() { cab.notes([5, 0], 330, { dec: 0.2 }); },
      catch() { cab.notes([0, 4, 7, 12], 587); cab.audio?.clink(8, 1.1); },
      open({ n, extra }) { cab.coins(2 + n * 2); cab.audio?.[n >= 5 || extra ? 'bonus' : 'lotteryHit'](true); },
    }),
    text: {
      catch: ({ combo }) => ({ say: combo > 1 ? `パクッ！ ${combo}回つづけて成功` : 'パクッ！ どの宝箱かな？' }),
      open: ({ n, extra }) => ({ say: extra ? `${COMBO}回つづけて成功！ おまけ +${extra}枚` : `宝箱から ${n}枚！`, big: extra ? 'れんぞく成功！' : n >= 5 ? '大あたり！' : '', n: n + extra }),
      lost: () => ({ say: 'おしい！ 「カー、カー、パクッ」に合わせよう' }),
    },
    state: (S) => ({ combo: S.combo }), busy: (S) => !S.ready,
    press: (S, cab) => { if (S.ready && cab.spend(1)) S.drop(); },
  },
};

export function createKids(kind, canvas, ui) {
  const D = KINDS[kind];
  return createCabinet(canvas, ui, `arcade-${kind}`, (cab) => {
    let stage; const sound = D.sound(cab);
    const S = D.make({ saved: cab.saved, on(name, d = {}) {
      const t = D.text[name]?.(d);
      if (t?.n) { cab.pay(t.n); navigator.vibrate?.(t.big ? [30, 40, 60] : 20); }
      stage?.on[name]?.(d); sound[name]?.(d);
      if (t) cab.event('say', t);
      if (name !== 'caw' && name !== 'snap') { cab.save(); cab.emit(); }
    } });
    // 前に閉じた時、まだ結果が出ていなかったメダルを返す
    if (cab.saved?.back > 0 && cab.saved.back <= 100) cab.pay(cab.saved.back);
    stage = D.stage(canvas, S);
    return {
      stage, S, busy: () => D.busy(S), state: () => D.state(S),
      save: () => ({ ...S.save(), back: S.flying() + (S.owed?.() ?? 0) }),
      start: () => cab.save(),
      press() { cab.wake(); if (!cab.shopping) { D.press(S, cab); cab.save(); cab.emit(); } },
      release() { D.release?.(S, cab); cab.save(); cab.emit(); },
      cancel() { S.cancel?.(); cab.emit(); },
      update(dt, time) { S.update(dt); stage.tick(dt, time); ui.power?.(S.power ?? 0); },
    };
  });
}
