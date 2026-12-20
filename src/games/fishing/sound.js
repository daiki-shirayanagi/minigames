// 効果音（WebAudio で合成。音声ファイルなし）
let ac = null;

export function initSound() {
  if (ac) { ac.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) ac = new AC();
}

function tone(type, f0, f1, dur, vol = 0.2, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, freq, vol = 0.3) {
  if (!ac) return;
  const t = ac.currentTime;
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf;
  f.type = 'lowpass';
  f.frequency.value = freq;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(ac.destination);
  s.start(t);
}

export const sfx = {
  whoosh: () => noise(0.25, 2500, 0.15),
  splash: () => { noise(0.35, 900, 0.35); tone('sine', 500, 150, 0.12, 0.08); },
  tick: () => tone('sine', 900, 600, 0.05, 0.12),
  bite: () => { tone('sine', 320, 70, 0.22, 0.3); noise(0.2, 600, 0.2); },
  hook: () => tone('square', 220, 440, 0.08, 0.1),
  reel: () => tone('square', 1800, 1500, 0.015, 0.04),
  snap: () => { tone('sawtooth', 260, 50, 0.35, 0.15); noise(0.1, 4000, 0.2); },
  miss: () => tone('triangle', 300, 150, 0.25, 0.15),
  catch: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.15, i * 0.1)),
};

export const buzz = (p) => navigator.vibrate?.(p);
