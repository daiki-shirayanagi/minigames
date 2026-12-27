// オーロラ氷山の組み立て: 進行（game.js）、3D（scene.js）、音、メダルの出し入れ。画面の文字は ui に渡す
import { createIceberg } from './game.js';
import { createScene } from './scene.js';
import { createAudio } from '../../medal/audio.js';
import { medals, best, addMedals, spendMedals, money, playFor, buyMedals } from '../wallet.js';
import { EARN_YEN } from '../../medal/shop.js';

const KEY = 'arcade-iceberg';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

export function createGame(canvas, ui) {
  let audio = null, raf = 0, dead = false, last = performance.now(), time = 0, secs = 0, slow = 0, frames = 0;
  let shop = null, opening = false, carry = 0; // carry: 買って、まだカップの中にある枚数（保存は済んでいる）
  let scene;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G.save())); } catch {} };
  const emit = () => ui.update({ medals: medals() - carry, best: best(), held: [...G.held.values()], yellow: G.yellow, green: G.green, gems: G.gems, stage: G.stage, rush: G.rush && { ...G.rush }, ...money() });

  // ---------- 音 ----------
  let roll = null;
  function wake() {
    if (!audio) {
      audio = createAudio({ motor: false });
      if (audio) { // ボールが氷の上を転がる音
        const c = audio.ctx, buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0, v = 0; i < d.length; i++) { v = v * 0.94 + (Math.random() * 2 - 1) * 0.06; d[i] = v * 4; }
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.8; g.gain.value = 0;
        s.connect(f).connect(g).connect(c.destination); s.start(); roll = { f, g };
      }
    }
    audio?.resume();
  }
  const notes = (list, base, o = {}) => list.forEach((n, i) => audio?.tone(base * 2 ** (n / 12), { type: 'triangle', vol: 0.1, dec: 0.3, at: i * 0.08, ...o }));
  const SOUND = {
    launch: () => { audio?.noise({ vol: 0.2, dec: 0.12, freq: 1500 }); audio?.tone(300, { type: 'triangle', vol: 0.12, dec: 0.18, slide: 2.4 }); },
    fall({ hole, back }) {
      audio?.tone(240, { vol: 0.25, dec: 0.12, slide: 0.5 });
      if (back) return hole.hold ? notes([7, 12], 660) : audio?.tone(220, { type: 'triangle', vol: 0.08, dec: 0.2, slide: 0.7 });
      if (hole.t === 'up') notes([0, 4, 7, 12, 16], 523);
      else if (hole.t === 'out') notes([3, 0], 262, { dec: 0.22 });
      else if (hole.t === 'end') notes([12, 7, 4, 0], 392);
    },
    climb: () => notes([0, 5, 9, 12, 17, 21], 440),
    hold: () => notes([7, 12, 19], 660),
    rushHit: () => { audio?.boom(); audio?.jackpotHit(false); },
    rush: ({ n }) => notes([0, 7], 440 * 2 ** (Math.min(n, 12) / 12), { dec: 0.15 }),
    win: ({ n, x }) => { audio?.lotteryHit(); for (let i = 0; i < Math.min(12, 2 + n / 6); i++) audio?.clink(7, 1 + Math.random() * 0.5, Math.random() - 0.5, 0.05 + i * 0.055); if (x >= 5) audio?.bonus(true); },
    rushEnd: () => audio?.bonus(true),
    consolation: () => notes([0, 4, 7, 12], 587),
  };

  const G = createIceberg({ saved: load(), on(name, d = {}) {
    if (name === 'save') return save();
    if (name === 'win') addMedals(d.n);
    scene?.on[name]?.(d); SOUND[name]?.(d); ui.event(name, d);
    if (name === 'lottery') for (let i = 0; i < 10; i++) audio?.tone(i % 2 ? 1040 : 1180, { type: 'triangle', vol: 0.06, dec: 0.04, at: (i / 10) ** 1.4 * d.sec * 0.7 });
    if (name === 'fall' || name === 'win') navigator.vibrate?.(name === 'win' ? 25 : 10);
    emit();
  } });
  scene = createScene(canvas, G);

  function fire(bet) {
    wake();
    if (G.stage || shop?.active || opening) return false;
    if (!spendMedals(bet)) return false;
    if (!G.fire(bet)) { addMedals(bet); return false; }
    emit();
    return true;
  }

  // ---------- コイン購入 ----------
  let menu = false, wanted = null; // wanted: 販売機を読み込んでいる間に選んだもの
  async function openShop() {
    if (opening || shop?.active || G.stage) return;
    wake(); opening = true; menu = true; wanted = null;
    ui.shop('menu');
    try {
      shop ??= await scene.makeShop({ audio: () => audio, onPhase: (p) => { if (!dead) ui.shop(p); }, onArrive: arrive });
      if (!dead && menu) shop.open();
    } catch (e) { console.error(e); shop = null; }
    opening = false;
    if (!dead && menu && wanted !== null) buy(wanted);
  }
  function arrive() { const n = carry; carry = 0; if (n) { ui.event('bought', { n }); for (let i = 0; i < 14; i++) audio?.clink(7, 1 + Math.random() * 0.5, 0, i * 0.05); } emit(); }
  function buy(i) {
    if (opening) { wanted = i; return; }
    const n = buyMedals(i);
    if (!n) return;
    carry = n; emit();
    // 演出を読み込めなかった時も、買ったメダルはそのまま渡す
    if (shop?.phase === 'menu') shop.play(i); else { ui.shop(null); arrive(); }
  }
  function closeShop() { menu = false; if (shop?.active) shop.end(); else ui.shop(null); }

  // ---------- 毎フレーム ----------
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real);
    last = now;
    secs += Math.min(1, real);
    if (secs >= 1) { const got = playFor(secs); secs = 0; if (got) { audio?.bonus(false); ui.event('earn', { yen: EARN_YEN }); } emit(); }
    if (shop?.active) { shop.frame(dt); if (roll) roll.g.gain.value = 0; return; }
    time += dt;
    step(dt);
    scene.render();
    if (++frames === 120) { if (slow > 50) scene.lighter(); frames = slow = 0; }
    if (dt > 0.03) slow++;
  }
  function step(dt) {
    ui.frame();
    G.update(dt);
    let speed = 0;
    for (const id in G.T) for (const b of G.T[id].balls) {
      speed = Math.max(speed, Math.hypot(b.vx, b.vy));
      if (b.hit > 1) audio?.tone(900 + Math.random() * 500, { type: 'triangle', vol: Math.min(0.16, b.hit * 0.018), dec: 0.07 });
      b.hit = 0;
    }
    if (roll) { roll.g.gain.setTargetAtTime(Math.min(0.32, speed * 0.028), audio.ctx.currentTime, 0.05); roll.f.frequency.value = 380 + speed * 60; }
    scene.update(dt, time);
  }
  const onHide = () => { if (document.visibilityState === 'hidden' && roll) roll.g.gain.value = 0; };
  document.addEventListener('visibilitychange', onHide);
  G.resume();
  emit();
  raf = requestAnimationFrame(frame);

  return {
    fire, openShop, buy, closeShop,
    skipShop() { if (carry && shop?.active) { shop.end(); arrive(); } },
    resize: scene.resize,
    dispose() {
      dead = true; cancelAnimationFrame(raf); save();
      document.removeEventListener('visibilitychange', onHide);
      audio?.close(); scene.dispose();
    },
    // 動作確認用（?debug）。run は画面を止めて、時間だけを進める
    G, scene, stop() { cancelAnimationFrame(raf); }, run(sec, dt = 1 / 60) { for (let t = 0; t < sec; t += dt) { time += dt; step(dt); } scene.render(); },
    get shop3d() { return shop; },
  };
}
