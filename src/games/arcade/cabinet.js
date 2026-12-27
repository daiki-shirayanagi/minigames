// どのゲーム機にも共通の土台: メダルの出し入れ、コイン購入、遊んだ時間のお金、音、毎フレームの進行、保存。
//
//   createCabinet(canvas, ui, key, make)
//     key   台の続きを保存する localStorage のキー
//     make  台を作る関数。cab を受け取り、次を返す:
//             stage          { render, resize, burst, makeShop, lighter, dispose }（stage3d.js の形）
//             update(dt, t)  1フレーム進める
//             state()        画面に渡す値
//             save()         保存する値
//             busy()         true の間は、コイン購入を開かない
import { createAudio } from '../medal/audio.js';
import { medals, best, addMedals, spendMedals, money, playFor, buyMedals } from './wallet.js';
import { EARN_YEN } from '../medal/shop.js';

export function createCabinet(canvas, ui, key, make) {
  let audio = null, raf = 0, dead = false, last = performance.now(), time = 0, secs = 0, slow = 0, frames = 0;
  let shop = null, opening = false, menu = false, wanted = null; // wanted: 販売機を読み込んでいる間に選んだもの
  let carry = 0;                                                  // 買って、まだカップの中にある枚数（保存は済んでいる）
  let M = null;
  const saved = (() => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } })();

  const cab = {
    saved,
    get audio() { return audio; },
    save() { if (M) try { localStorage.setItem(key, JSON.stringify(M.save())); } catch {} },
    emit() { if (M) ui.update({ medals: medals() - carry, best: best(), ...M.state(), ...money() }); },
    event(name, d) { ui.event(name, d ?? {}); },
    pay(n) { addMedals(n); },
    spend: (n) => !shop?.active && !opening && spendMedals(n),
    // 音は、最初に触った時に作る
    wake() {
      if (!audio) { audio = createAudio({ motor: false }); if (audio) M?.onaudio?.(audio); }
      audio?.resume();
    },
    notes(list, base, o = {}) { list.forEach((n, i) => audio?.tone(base * 2 ** (n / 12), { type: 'triangle', vol: 0.1, dec: 0.3, at: i * 0.08, ...o })); },
    coins(n) { for (let i = 0; i < Math.min(12, n); i++) audio?.clink(7, 1 + Math.random() * 0.5, Math.random() - 0.5, 0.05 + i * 0.055); },
    get shopping() { return !!shop?.active || opening; },
  };
  M = make(cab);

  // ---------- コイン購入 ----------
  async function openShop() {
    if (cab.shopping || M.busy()) return;
    cab.wake(); opening = true; menu = true; wanted = null;
    ui.shop('menu');
    try {
      shop ??= await M.stage.makeShop({ audio: () => audio, onPhase: (p) => { if (!dead) ui.shop(p); }, onArrive: arrive });
      if (!dead && menu) shop.open();
    } catch (e) { console.error(e); shop = null; }
    opening = false;
    if (!dead && menu && wanted !== null) buy(wanted);
  }
  function arrive() { const n = carry; carry = 0; if (n) { cab.event('bought', { n }); cab.coins(12); } cab.emit(); }
  function buy(i) {
    if (opening) { wanted = i; return; }
    const n = buyMedals(i);
    if (!n) return;
    carry = n; cab.emit();
    // 演出を読み込めなかった時も、買ったメダルはそのまま渡す
    if (shop?.phase === 'menu') shop.play(i); else { ui.shop(null); arrive(); }
  }
  function closeShop() { menu = false; if (shop?.active) shop.end(); else ui.shop(null); }

  // ---------- 毎フレーム ----------
  function step(dt) { time += dt; M.update(dt, time); }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real);
    last = now;
    secs += Math.min(1, real);
    if (secs >= 1) { const got = playFor(secs); secs = 0; if (got) { audio?.bonus(false); cab.event('earn', { yen: EARN_YEN }); } cab.emit(); }
    if (shop?.active) { M.paused?.(); shop.frame(dt); return; }
    step(dt);
    M.stage.render();
    if (dt > 0.03) slow++;
    if (++frames === 120) { if (slow > 50) M.stage.lighter(); frames = slow = 0; }
  }
  const onHide = () => { if (document.visibilityState === 'hidden') { M.paused?.(); cab.save(); } };
  document.addEventListener('visibilitychange', onHide);
  M.start?.();
  cab.emit();
  raf = requestAnimationFrame(frame);

  return {
    openShop, buy, closeShop, machine: M,
    skipShop() { if (carry && shop?.active) { shop.end(); arrive(); } },
    resize: M.stage.resize,
    dispose() {
      dead = true; cancelAnimationFrame(raf); cab.save();
      document.removeEventListener('visibilitychange', onHide);
      audio?.close(); M.stage.dispose();
    },
    // 動作確認用（?debug）。run は画面を止めて、時間だけを進める
    stop() { cancelAnimationFrame(raf); },
    run(sec, dt = 1 / 60) { for (let t = 0; t < sec; t += dt) step(dt); M.stage.render(); },
    get shop3d() { return shop; },
  };
}
