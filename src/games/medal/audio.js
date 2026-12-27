// WebAudio で全部合成する効果音（音声ファイル不要＝オフラインでも鳴る）
// motor: 押し台のモーター音を鳴らし続けるか
export function createAudio({ motor = true } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  master.connect(comp).connect(ctx.destination);

  // ゲーセンの箱っぽい短い残響
  const verb = ctx.createConvolver();
  {
    const len = ctx.sampleRate * 1.1, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    verb.buffer = buf;
  }
  const verbGain = ctx.createGain();
  verbGain.gain.value = 0.16;
  verb.connect(verbGain).connect(master);
  const bus = ctx.createGain();
  bus.connect(master); bus.connect(verb);

  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  let voices = 0;
  const MAX_VOICES = 28;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function tone(freq, { type = 'sine', vol = 0.2, dec = 0.2, at = 0, attack = 0.002, pan = 0, slide = 0 } = {}) {
    if (voices > MAX_VOICES) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dec);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dec);
    let out = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    o.connect(g); out.connect(bus);
    o.start(t); o.stop(t + attack + dec + 0.02);
    voices++; o.onended = () => voices--;
  }
  function noise({ vol = 0.2, dec = 0.05, at = 0, type = 'bandpass', freq = 3000, q = 1, pan = 0 } = {}) {
    if (voices > MAX_VOICES) return;
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    s.playbackRate.value = rnd(0.8, 1.2);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    let out = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    s.connect(f).connect(g); out.connect(bus);
    s.start(t, Math.random() * 0.3); s.stop(t + dec + 0.02);
    voices++; s.onended = () => voices--;
  }

  // 金属コインの「チン」：非整数倍音の減衰
  function clink(v, pitch = 1, pan = 0, at = 0) {
    const f = 2350 * pitch * rnd(0.97, 1.03);
    const vol = Math.min(0.22, 0.05 + v * 0.018);
    tone(f, { vol, dec: 0.16, at, pan });
    tone(f * 2.41, { vol: vol * 0.55, dec: 0.1, at, pan });
    tone(f * 3.93, { vol: vol * 0.3, dec: 0.06, at, pan });
    tone(f * 5.8, { vol: vol * 0.18, dec: 0.035, at, pan });
    noise({ vol: vol * 0.6, dec: 0.012, freq: 6000, at, pan });
  }

  const A = {
    ctx, tone, noise,
    resume() { if (ctx.state !== 'running') ctx.resume(); },
    clink,
    // コインがテーブル / 山に落ちた音
    land(v, pitch, pan) {
      clink(v * 0.8, pitch * 0.92, pan);
      noise({ vol: Math.min(0.12, 0.02 + v * 0.01), dec: 0.05, type: 'lowpass', freq: 900, pan });
    },
    pin(v, pitch = 1, pan = 0) {
      const f = 1650 * pitch;
      const vol = Math.min(0.16, 0.03 + v * 0.012);
      tone(f, { vol, dec: 0.32, pan, type: 'triangle' });
      tone(f * 2.76, { vol: vol * 0.4, dec: 0.12, pan });
    },
    bar(v, pan = 0) {
      const vol = Math.min(0.2, 0.05 + v * 0.015);
      tone(520, { type: 'triangle', vol, dec: 0.07, slide: 0.6, pan });
      noise({ vol: vol * 0.6, dec: 0.03, freq: 1800, q: 2, pan });
    },
    ballHit(v, big, pan = 0) {
      const vol = Math.min(0.3, 0.06 + v * 0.02);
      tone(big ? 150 : 230, { vol, dec: 0.16, slide: 0.55, pan });
      tone(big ? 900 : 1300, { type: 'triangle', vol: vol * 0.35, dec: 0.12, pan });
    },
    dispense() {
      noise({ vol: 0.22, dec: 0.035, freq: 2400, q: 3 });
      tone(170, { type: 'square', vol: 0.05, dec: 0.04, slide: 0.5 });
      noise({ vol: 0.12, dec: 0.03, freq: 5200, q: 4, at: 0.045 });
    },
    // 払い出し：チャリン（連続すると音程が上がる）
    payout(combo = 0, pan = 0) {
      const p = 1 + Math.min(combo, 12) * 0.045;
      clink(9, 1.18 * p, pan);
      clink(7, 1.32 * p, pan, 0.055);
      noise({ vol: 0.08, dec: 0.18, freq: 1600, q: 0.8, at: 0.09, pan });
    },
    ballSpawn(big) {
      const base = big ? 523 : 784;
      [0, 1, 4, 5, 7].forEach((s, i) =>
        tone(base * Math.pow(2, s / 12), { type: 'square', vol: 0.05, dec: 0.1, at: i * 0.06 }));
    },
    // アラビア風の音階（ダブルハーモニック: 0 1 4 5 7 8 11）
    bonus(big) {
      const seq = big ? [0, 1, 4, 5, 7, 8, 11, 12, 13, 12, 16, 12] : [0, 1, 4, 7];
      const base = big ? 523 : 659;
      seq.forEach((s, i) => {
        const f = base * Math.pow(2, s / 12);
        tone(f, { type: 'square', vol: 0.07, dec: 0.16, at: i * 0.085 });
        tone(f * 2, { type: 'triangle', vol: 0.05, dec: 0.2, at: i * 0.085 });
      });
      for (let i = 0; i < (big ? 14 : 6); i++) clink(6, rnd(1.1, 1.6), rnd(-0.6, 0.6), 0.1 + i * 0.07);
    },
    // ジュエルが落ちた時の、ガラスのような響き
    jewelOut(big) {
      [0, 7, 12, 19].forEach((n, i) => tone((big ? 880 : 1320) * Math.pow(2, n / 12), { vol: 0.08, dec: 0.5, at: i * 0.05 }));
    },
    // ビッグジュエルが落ちた: ルビーは爆発、サファイアは水と鈴、トパーズは金の鈴
    bigDrop(kind) {
      const f = { ruby: 440, sapphire: 988, topaz: 740 }[kind];
      if (kind === 'ruby') { A.boom(); noise({ vol: 0.25, dec: 0.45, type: 'lowpass', freq: 1200 }); }
      else noise({ vol: 0.14, dec: 0.45, type: 'highpass', freq: 5000 });
      [0, 4, 7, 11, 12, 16].forEach((n, i) => tone(f * Math.pow(2, n / 12), { type: kind === 'ruby' ? 'sawtooth' : 'sine', vol: kind === 'ruby' ? 0.05 : 0.09, dec: 0.7, at: i * 0.06 }));
    },
    boom() { tone(120, { vol: 0.5, dec: 0.8, slide: 0.25 }); tone(62, { type: 'triangle', vol: 0.35, dec: 1.1, slide: 0.5 }); noise({ vol: 0.3, dec: 0.4, type: 'lowpass', freq: 500 }); },
    jackpotIntro(red) {
      (red ? [0, 0, 0, 1, 4] : [0, 4, 7, 11, 12]).forEach((n, i) => tone((red ? 220 : 523) * Math.pow(2, n / 12), { type: red ? 'sawtooth' : 'triangle', vol: 0.1, dec: red ? 0.22 : 0.8, at: i * 0.14 }));
    },
    // だんだん強くなる小太鼓
    drumroll(dur) { const n = Math.floor(dur * 16); for (let i = 0; i < n; i++) noise({ vol: 0.04 + (i / n) * 0.14, dec: 0.05, freq: 420, q: 0.7, at: (i / n) * dur }); },
    // 賞が開く瞬間のファンファーレ。赤は太く、青はきらきらと
    jackpotHit(red) {
      const seq = red ? [[0, 0], [0, 0.13], [0, 0.26], [4, 0.39], [7, 0.62], [12, 0.85], [11, 1.1], [12, 1.25], [16, 1.5]] : [[12, 0], [16, 0.12], [19, 0.24], [23, 0.36], [24, 0.48], [19, 0.7], [23, 0.9], [28, 1.1]];
      for (const [n, at] of seq) {
        const f = (red ? 392 : 440) * Math.pow(2, n / 12);
        tone(f, { type: red ? 'sawtooth' : 'triangle', vol: red ? 0.08 : 0.11, dec: red ? 0.3 : 0.7, at });
        if (red) tone(f / 2, { type: 'square', vol: 0.05, dec: 0.3, at }); else tone(f * 2, { vol: 0.04, dec: 0.9, at: at + 0.04 });
      }
    },
    shimmer() { for (let i = 0; i < 10; i++) tone(1200 * Math.pow(2, i / 7), { vol: 0.05, dec: 0.35, at: i * 0.065 }); },
    // 💰からメダルがあふれる、ざあっという音
    pour(dur) { noise({ vol: 0.16, dec: dur, type: 'highpass', freq: 4200 }); for (let i = 0; i < 4; i++) clink(8, rnd(0.8, 1.5), rnd(-0.7, 0.7), rnd(0, dur)); },
    tick(left) { tone(left % 2 ? 1040 : 1108, { type: 'triangle', vol: 0.09, dec: 0.04 }); },
    // メダルがチャッカーを通った音（さいころがたまるほど高く）
    chucker(n = 0, pan = 0) {
      const f = 660 * Math.pow(2, Math.min(n, 20) / 24);
      tone(f, { type: 'square', vol: 0.06, dec: 0.12, pan }); tone(f * 1.5, { type: 'square', vol: 0.06, dec: 0.22, at: 0.07, pan });
      tone(f * 3, { vol: 0.05, dec: 0.3, at: 0.07, pan });
    },
    // らくだが1マス進む音（だんだん高く）
    hop(i = 0) {
      const f = 392 * Math.pow(2, [0, 1, 4, 5, 7][i % 5] / 12);
      tone(f, { type: 'triangle', vol: 0.13, dec: 0.16 }); tone(f * 2, { vol: 0.05, dec: 0.1, at: 0.03 });
    },
    lotteryHit() { tone(1318, { type: 'triangle', vol: 0.14, dec: 0.4 }); tone(1976, { vol: 0.08, dec: 0.5, at: 0.05 }); },
    // カギを手に入れた音 / はずれ
    key(got) {
      (got ? [12, 16, 19] : [5, 4, 1, 0]).forEach((n, i) => tone(523 * Math.pow(2, n / 12), { type: 'triangle', vol: 0.1, dec: got ? 0.3 : 0.18, at: i * 0.09 }));
    },
    push() { tone(110, { type: 'sawtooth', vol: 0.09, dec: 1.2, slide: 2.2 }); noise({ vol: 0.12, dec: 0.5, type: 'lowpass', freq: 500 }); },
    bonusCoin(pan) { tone(rnd(2600, 3400), { vol: 0.04, dec: 0.08, pan }); },
    towerLayer(i) { clink(7, 0.95 + i * 0.035, 0.6); },
    rumble(dur = 2) {
      if (voices > MAX_VOICES) return;
      const t = ctx.currentTime;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.35, t + 0.25);
      g.gain.setValueAtTime(0.35, t + dur - 0.3);
      g.gain.linearRampToValueAtTime(0, t + dur);
      s.connect(f).connect(g).connect(bus);
      s.start(t); s.stop(t + dur + 0.05);
      tone(55, { type: 'sawtooth', vol: 0.05, dec: dur, attack: 0.2 });
    },
    door() { tone(90, { type: 'sawtooth', vol: 0.08, dec: 0.5, slide: 1.6 }); noise({ vol: 0.1, dec: 0.4, type: 'lowpass', freq: 400 }); },
    // コイン購入: 硬貨が落ちる / 紙幣が吸い込まれる / カップを置く / 足音
    payCoin() { clink(8, 0.75); clink(5, 0.6, 0, 0.14); clink(4, 0.52, 0, 0.24); noise({ vol: 0.12, dec: 0.06, freq: 1400, at: 0.3 }); },
    payBill(dur) {
      for (let i = 0; i < 9; i++) noise({ vol: 0.07, dec: 0.06, freq: 2600 + i * 120, q: 2, at: (i / 9) * dur });
      tone(190, { type: 'sawtooth', vol: 0.035, dec: dur, slide: 1.4, attack: 0.03 });
    },
    cupSet() { tone(330, { type: 'triangle', vol: 0.2, dec: 0.08, slide: 0.5 }); noise({ vol: 0.18, dec: 0.05, type: 'lowpass', freq: 1400 }); },
    step() { tone(85, { vol: 0.2, dec: 0.09, slide: 0.6 }); noise({ vol: 0.05, dec: 0.05, type: 'lowpass', freq: 700 }); },
  };

  // プッシャーのモーター音（ごく小さく）
  const hum = ctx.createOscillator(), humF = ctx.createBiquadFilter(), humG = ctx.createGain();
  hum.type = 'sawtooth'; hum.frequency.value = 48;
  humF.type = 'lowpass'; humF.frequency.value = 180;
  humG.gain.value = 0.012;
  if (motor) { hum.connect(humF).connect(humG).connect(master); hum.start(); }
  A.motor = (speed) => { hum.frequency.setTargetAtTime(44 + speed * 6, ctx.currentTime, 0.05); };
  A.close = () => ctx.close();
  return A;
}
