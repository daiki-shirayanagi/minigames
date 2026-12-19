// ひだまりカフェの効果音（Web Audio でその場で合成。音源ファイルなし）
export function createAudio() {
  let ctx = null, out = null, noise = null;
  const st = { muted: false };
  try { st.muted = localStorage.getItem('cafe-mute') === '1'; } catch {}
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch { return; }
      out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function tone(f, t0, dur, vol = 0.2, type = 'sine', f2) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function hiss(t0, dur, vol = 0.12, freq = 2500, q = 0.8) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(out); s.start(t0); s.stop(t0 + dur + 0.05);
  }
  function play(name) {
    if (st.muted || !ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'tap': tone(660, t, 0.06, 0.08, 'triangle'); break;
      case 'grind': hiss(t, 0.5, 0.08, 900, 2); tone(120, t, 0.4, 0.05, 'sawtooth'); break;
      case 'crunch': hiss(t, 0.12, 0.07, 700, 3); tone(140 + Math.random() * 60, t, 0.08, 0.04, 'sawtooth'); break;
      case 'kettle': hiss(t, 0.35, 0.05, 3000); break;
      case 'set': tone(330, t, 0.08, 0.1, 'triangle'); break;
      case 'pour': case 'pourCup': hiss(t, 0.45, 0.07, 1400, 1.5); break;
      case 'machine': case 'espresso': tone(90, t, 0.5, 0.06, 'sawtooth'); hiss(t, 0.4, 0.04, 600); break;
      case 'steam': case 'foam': hiss(t, 0.6, 0.1, 4500, 0.6); break;
      case 'ice': tone(1800, t, 0.05, 0.08, 'square'); tone(2300, t + 0.06, 0.05, 0.06, 'square'); break;
      case 'milk': hiss(t, 0.3, 0.05, 1100, 1); break;
      case 'oven': tone(520, t, 0.1, 0.08, 'triangle'); break;
      case 'done': tone(1320, t, 0.12, 0.06); break;
      case 'brew': tone(880, t, 0.12, 0.08); tone(1175, t + 0.1, 0.18, 0.08); break;
      case 'give': tone(784, t, 0.1, 0.1, 'triangle'); break;
      case 'pay': tone(1568, t, 0.09, 0.1, 'square'); tone(2093, t + 0.08, 0.22, 0.09, 'square'); break;
      case 'angry': tone(220, t, 0.25, 0.1, 'sawtooth', 150); break;
      case 'arrive': tone(1760, t, 0.35, 0.06); tone(2349, t + 0.12, 0.45, 0.05); break;
      case 'trash': tone(300, t, 0.12, 0.08, 'triangle', 160); break;
      case 'no': tone(200, t, 0.08, 0.07, 'square'); break;
      case 'buy': [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.08, 0.25, 0.08, 'triangle')); break;
      case 'close': [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.14, 0.5, 0.07)); break;
    }
  }
  function setMuted(m) { st.muted = m; try { localStorage.setItem('cafe-mute', m ? '1' : '0'); } catch {} }
  return { unlock, play, setMuted, get muted() { return st.muted; } };
}
