// エンジン音とタイヤのスキール音（WebAudio で合成）。最初のタップで start() する。
export function createAudio() {
  let ctx = null, master, eng, eng2, engGain, lp, squealGain, squealBp, hitGain, windGain;
  let muted = false;
  try { muted = localStorage.getItem('touge-mute') === '1'; } catch {}

  function start() {
    if (ctx) { ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // エンジン: のこぎり波2つ（少しずらす）→ ローパス
    eng = ctx.createOscillator(); eng.type = 'sawtooth';
    eng2 = ctx.createOscillator(); eng2.type = 'square';
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 3;
    engGain = ctx.createGain(); engGain.gain.value = 0.0;
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    eng.connect(lp); eng2.connect(g2); g2.connect(lp); lp.connect(engGain); engGain.connect(master);
    eng.start(); eng2.start();
    // ノイズ（スキール・風・衝突で共用）
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    squealBp = ctx.createBiquadFilter(); squealBp.type = 'bandpass'; squealBp.frequency.value = 1400; squealBp.Q.value = 9;
    squealGain = ctx.createGain(); squealGain.gain.value = 0;
    noise().connect(squealBp); squealBp.connect(squealGain); squealGain.connect(master);
    const wlp = ctx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 500;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise().connect(wlp); wlp.connect(windGain); windGain.connect(master);
    const hlp = ctx.createBiquadFilter(); hlp.type = 'lowpass'; hlp.frequency.value = 260;
    hitGain = ctx.createGain(); hitGain.gain.value = 0;
    noise().connect(hlp); hlp.connect(hitGain); hitGain.connect(master);
  }

  // 速度からギアと回転数を決める
  const GEARS = [0, 9, 16, 23, 31, 40, 99];
  let gear = 1;
  function update({ speed, throttle, slip, hit, running }) {
    if (!ctx) return;
    const t = ctx.currentTime;
    while (gear < 5 && speed > GEARS[gear + 1]) gear++;
    while (gear > 1 && speed < GEARS[gear] - 2) gear--;
    const lo = GEARS[gear], hi = GEARS[gear + 1] === 99 ? 52 : GEARS[gear + 1];
    const f = Math.min(1.1, Math.max(0, (speed - lo) / (hi - lo)));
    const rpm = 1100 + (gear === 1 ? speed / 9 : 0.35 + 0.65 * f) * 6200;
    const base = rpm / 60 * 2; // 4気筒: 回転の2倍が基本周波数
    eng.frequency.setTargetAtTime(base, t, 0.03);
    eng2.frequency.setTargetAtTime(base * 0.5 * 1.006, t, 0.03);
    lp.frequency.setTargetAtTime(300 + rpm * 0.25 * (0.55 + 0.45 * throttle), t, 0.05);
    engGain.gain.setTargetAtTime(running ? 0.08 + 0.1 * throttle : 0.06, t, 0.06);
    squealGain.gain.setTargetAtTime(Math.min(0.22, slip * 0.012), t, 0.04);
    squealBp.frequency.setTargetAtTime(1200 + Math.min(600, slip * 20), t, 0.05);
    windGain.gain.setTargetAtTime(Math.min(0.12, speed * speed * 0.00006), t, 0.1);
    if (hit > 0.05) hitGain.gain.setTargetAtTime(hit * 0.6, t, 0.01);
    else hitGain.gain.setTargetAtTime(0, t, 0.08);
  }

  return {
    start, update,
    get muted() { return muted; },
    setMuted(m) {
      muted = m;
      try { localStorage.setItem('touge-mute', m ? '1' : '0'); } catch {}
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.05);
    },
    suspend() { ctx?.suspend?.(); },
    dispose() { ctx?.close?.(); ctx = null; },
  };
}
