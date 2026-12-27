// オーロラ氷山の組み立て: 進行（game.js）、3D（scene.js）、音。画面の文字は ui に渡す
import { createIceberg } from './game.js';
import { createScene } from './scene.js';
import { createCabinet } from '../cabinet.js';

const KEY = 'arcade-iceberg';

export function createGame(canvas, ui) {
  let roll = null; // ボールが氷の上を転がる音
  const api = createCabinet(canvas, ui, KEY, (cab) => {
    const notes = cab.notes;
    const SOUND = {
      launch: () => { cab.audio?.noise({ vol: 0.2, dec: 0.12, freq: 1500 }); cab.audio?.tone(300, { type: 'triangle', vol: 0.12, dec: 0.18, slide: 2.4 }); },
      fall({ hole, back }) {
        cab.audio?.tone(240, { vol: 0.25, dec: 0.12, slide: 0.5 });
        if (back) return hole.hold ? notes([7, 12], 660) : cab.audio?.tone(220, { type: 'triangle', vol: 0.08, dec: 0.2, slide: 0.7 });
        if (hole.t === 'up') notes([0, 4, 7, 12, 16], 523);
        else if (hole.t === 'torch' || hole.t === 'gem') notes([3, 0], 262, { dec: 0.22 });
        else if (hole.t === 'end') notes([12, 7, 4, 0], 392);
      },
      // 1段目からは虹の道をかけ上がる音、2段目からは水しぶきとクジラの声
      climb({ from }) {
        cab.audio?.boom();
        if (from === 't1') return [0, 4, 7, 11, 12, 16, 19, 23, 24, 28, 31, 36].forEach((n, i) => cab.audio?.tone(330 * 2 ** (n / 12), { type: 'triangle', vol: 0.1, dec: 0.35, at: 0.5 + i * 0.24 }));
        cab.audio?.noise({ vol: 0.3, dec: 1.1, freq: 700, q: 0.5, at: 0.95 });
        cab.audio?.tone(210, { vol: 0.2, dec: 1.3, slide: 2.6, at: 1.2, attack: 0.15 }); cab.audio?.tone(520, { vol: 0.13, dec: 1.0, slide: 0.45, at: 2.1, attack: 0.1 });
        cab.audio?.noise({ vol: 0.22, dec: 0.9, freq: 2600, q: 0.6, at: 3 });
        [0, 5, 9, 12, 17, 21, 24].forEach((n, i) => cab.audio?.tone(440 * 2 ** (n / 12), { type: 'triangle', vol: 0.1, dec: 0.35, at: 3.1 + i * 0.1 }));
      },
      hold: () => notes([7, 12, 19], 660),
      rushHit: () => { cab.audio?.boom(); cab.audio?.jackpotHit(false); },
      rush: ({ n }) => notes([0, 7], 440 * 2 ** (Math.min(n, 12) / 12), { dec: 0.15 }),
      win: ({ n, x }) => { cab.audio?.lotteryHit(); cab.coins(2 + n / 6); if (x >= 5) cab.audio?.bonus(true); },
      rushEnd: () => cab.audio?.bonus(true),
      consolation: () => notes([0, 4, 7, 12], 587),
      lottery: ({ sec }) => { for (let i = 0; i < 10; i++) cab.audio?.tone(i % 2 ? 1040 : 1180, { type: 'triangle', vol: 0.06, dec: 0.04, at: (i / 10) ** 1.4 * sec * 0.7 }); },
    };
    let stage;
    const G = createIceberg({ saved: cab.saved, on(name, d = {}) {
      if (name === 'save') return cab.save();
      if (name === 'win') cab.pay(d.n);
      stage?.on[name]?.(d); SOUND[name]?.(d); cab.event(name, d);
      if (name === 'fall' || name === 'win') navigator.vibrate?.(name === 'win' ? 25 : 10);
      cab.emit();
    } });
    stage = createScene(canvas, G);
    return {
      stage, G,
      busy: () => !!G.stage,
      save: G.save,
      state: () => ({ held: [...G.held.values()], yellow: G.yellow, green: G.green, gems: G.gems, stage: G.stage, climbing: !!G.climb, rush: G.rush && { ...G.rush } }),
      start: () => G.resume(),
      paused() { if (roll) roll.g.gain.value = 0; },
      onaudio({ ctx: c }) {
        const buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0, v = 0; i < d.length; i++) { v = v * 0.94 + (Math.random() * 2 - 1) * 0.06; d[i] = v * 4; }
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.8; g.gain.value = 0;
        s.connect(f).connect(g).connect(c.destination); s.start(); roll = { f, g };
      },
      fire(bet) {
        cab.wake();
        if (G.stage || !cab.spend(bet)) return false;
        if (!G.fire(bet)) { cab.pay(bet); return false; }
        cab.emit();
        return true;
      },
      // UP の演出を早送りする
      hurry() { G.hurry(); },
      update(dt, time) {
        ui.frame();
        G.update(dt);
        let speed = 0;
        for (const id in G.T) for (const b of G.T[id].balls) {
          speed = Math.max(speed, Math.hypot(b.vx, b.vy));
          if (b.hit > 1) cab.audio?.tone(900 + Math.random() * 500, { type: 'triangle', vol: Math.min(0.16, b.hit * 0.018), dec: 0.07 });
          b.hit = 0;
        }
        if (roll) { roll.g.gain.setTargetAtTime(Math.min(0.32, speed * 0.028), cab.audio.ctx.currentTime, 0.05); roll.f.frequency.value = 380 + speed * 60; }
        stage.update(dt, time);
      },
    };
  });
  return Object.assign(api, { fire: api.machine.fire, hurry: api.machine.hurry, G: api.machine.G, scene: api.machine.stage });
}
