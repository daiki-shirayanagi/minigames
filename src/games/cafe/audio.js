// ひだまりカフェの効果音と BGM（Web Audio でその場で合成。音源ファイルなし）
export function createAudio() {
  let ctx = null, out = null, noise = null;
  const st = { muted: false, bgm: true, want: false };
  try { st.muted = localStorage.getItem('cafe-mute') === '1'; st.bgm = localStorage.getItem('cafe-bgm') !== '0'; } catch {}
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
    music(st.want);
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
      case 'flip': hiss(t, 0.18, 0.05, 1600, 1.2); tone(150, t + 0.5, 0.1, 0.12, 'sine', 80); hiss(t + 0.5, 0.6, 0.11, 4800, 0.6); break; // すくって、着地でジュッ（shop3d.js の FLIP に合わせる）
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

  // ---------- BGM: ゆったりしたボサノバ風のカフェの音楽（8小節をくり返し、メロディは毎回少し変わる） ----------
  const BPM = 88, EIGHTH = 60 / BPM / 2;
  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  // 1小節に1コード: [ベースの根音, 和音（MIDI）]
  const SONG = [
    [41, [57, 60, 64, 69]], // Fmaj7
    [40, [55, 59, 62, 67]], // Em7
    [38, [57, 60, 65, 69]], // Dm7(9)
    [43, [55, 59, 65, 69]], // G7(9)
    [36, [55, 59, 64, 67]], // Cmaj7
    [45, [55, 60, 64, 67]], // Am7
    [38, [57, 60, 64, 65]], // Dm9
    [43, [53, 57, 59, 64]], // G13
  ];
  const SCALE = [72, 74, 76, 79, 81, 84]; // メロディ用（Cメジャー・ペンタトニック）
  let bus = null, timer = null, step = 0, nextT = 0;
  function makeBus() {
    bus = ctx.createGain(); bus.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    bus.connect(lp).connect(ctx.destination);
  }
  function note(f, t0, dur, vol, type = 'sine', att = 0.015) { // やわらかいエレピ／ビブラフォン風
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + att); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(bus); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function brush(t0, vol, freq = 6000, dur = 0.08) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(bus); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
  }
  function schedule() {
    while (nextT < ctx.currentTime + 0.3) {
      const bar = Math.floor(step / 8) % SONG.length, e = step % 8, t = nextT;
      const [root, chord] = SONG[bar];
      // ベース: 1拍目と3拍目の手前（ボサノバのリズム）
      if (e === 0 || e === 4) note(mtof(root), t, EIGHTH * 2.6, 0.22, 'triangle', 0.01);
      if (e === 3 || e === 7) note(mtof(root + 7), t, EIGHTH * 1.4, 0.15, 'triangle', 0.01);
      // 和音: シンコペーションで短く
      if (e === 0 || e === 3 || e === 6) for (const m of chord) { note(mtof(m), t, e === 0 ? 1.1 : 0.45, 0.035, 'sine', 0.02); note(mtof(m + 12), t, 0.3, 0.008, 'triangle', 0.02); }
      // ブラシとリムショット
      brush(t, e % 2 ? 0.02 : 0.035);
      if (e === 2 || e === 5) brush(t, 0.05, 1800, 0.04);
      // メロディ（ときどき）
      if ((e === 0 || e === 2 || e === 5) && Math.random() < (e === 0 ? 0.55 : 0.3)) {
        const cands = SCALE.filter((m) => chord.some((c) => (m - c) % 12 === 0)), pool = cands.length ? cands : SCALE;
        note(mtof(pool[Math.floor(Math.random() * pool.length)]), t, 1.4, 0.05, 'sine', 0.01);
      }
      step++; nextT += EIGHTH * (e % 2 ? 0.92 : 1.08); // 少し跳ねる
    }
  }
  // 流す／止める（ゆっくりフェード）。ctx ができる前に呼ばれたら、unlock で始める
  function music(on) {
    st.want = on;
    if (!ctx) return;
    if (!bus) makeBus();
    const play = on && st.bgm;
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(play ? 0.55 : 0, t + (play ? 1.5 : 0.6));
    if (play && !timer) { nextT = t + 0.1; timer = setInterval(schedule, 100); }
    if (!play && timer) { const tm = timer; timer = null; setTimeout(() => { if (!timer) clearInterval(tm); }, 700); }
  }
  function setBgm(on) { st.bgm = on; try { localStorage.setItem('cafe-bgm', on ? '1' : '0'); } catch {} music(st.want); }
  return { unlock, play, setMuted, music, setBgm, get muted() { return st.muted; }, get bgm() { return st.bgm; } };
}
