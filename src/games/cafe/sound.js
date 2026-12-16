// ほそぼそ珈琲の効果音。録音素材は使わず、WebAudio でその場で合成する。
// 金属音は非整数倍の倍音、液体や氷や紙コップはフィルタをかけたノイズで作り、軽い残響で屋外の広場らしくする。

const MASTER = 1.8;

export function createSound() {
  let ctx = null, muted = false, out = null, dry = null, wet = null;
  let white = null, brown = null;
  let amb = null; // 環境音（ざわめき）

  function init() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ctx = new C();
    out = ctx.createGain(); out.gain.value = muted ? 0 : MASTER;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 12; comp.attack.value = 0.001; comp.release.value = 0.2;
    out.connect(comp).connect(ctx.destination);
    // 短い残響（屋外なので控えめ）
    const verb = ctx.createConvolver();
    verb.buffer = impulse(1.1, 3.2);
    wet = ctx.createGain(); wet.gain.value = 0.18;
    dry = ctx.createGain(); dry.gain.value = 1;
    dry.connect(out);
    wet.connect(verb).connect(out);
    white = noiseBuf('white', 2);
    brown = noiseBuf('brown', 4);
  }
  function impulse(sec, decay) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 200 ? i / 200 : 1);
    }
    return b;
  }
  function noiseBuf(kind, sec) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }
  // 出力先：dry と wet の両方へ（rev = 残響の量）
  function bus(rev = 0.5) {
    const g = ctx.createGain();
    g.connect(dry);
    if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; g.connect(s).connect(wet); }
    return g;
  }
  const now = () => ctx.currentTime;
  const ok = () => ctx && !muted;

  // 減衰する正弦波（ベルや金属の倍音1本分）
  function partial(dest, f, t, dur, v, attack = 0.002) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  // 金属のベル：非整数倍の倍音を重ねる
  function bellAt(dest, f, t, dur, v, ratios = [1, 2.76, 5.4, 8.93], amps = [1, 0.5, 0.25, 0.12]) {
    ratios.forEach((r, i) => partial(dest, f * r, t, dur / (1 + i * 0.6), v * amps[i]));
  }
  // フィルタをかけたノイズのひと吹き
  function burst(dest, t, dur, { type = 'bandpass', f = 2000, q = 1, v = 0.2, f2 = null, attack = 0.002, buf = white, curve = 'exp' } = {}) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    else { g.gain.setValueAtTime(v, t + dur * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
    s.connect(fl).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    return { s, fl, g };
  }
  // 低い「コトッ」
  function thump(dest, t, f = 140, v = 0.35, dur = 0.12) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  // 液体の泡（ポコッと上がる短いチャープ）
  function bubble(dest, t, f, v) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.04);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(dest); o.start(t); o.stop(t + 0.08);
  }
  // 硬いもの同士が当たる「カチッ」「カラン」（氷・小銭）
  function clink(dest, t, f, v, dur = 0.12) {
    partial(dest, f, t, dur, v, 0.001);
    partial(dest, f * 1.73, t, dur * 0.7, v * 0.6, 0.001);
    partial(dest, f * 2.91, t, dur * 0.4, v * 0.3, 0.001);
    burst(dest, t, 0.01, { type: 'highpass', f: 5000, v: v * 0.8, q: 0.7 });
  }
  const r = (a, b) => a + Math.random() * (b - a);

  // 注ぐ音：細い水流のノイズに、カップが満ちるにつれ上がっていく共鳴を重ねる
  function pour(dest, t, dur, { base = 500, top = 1500, v = 0.22, gurgle = true } = {}) {
    const s = ctx.createBufferSource(); s.buffer = white; s.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6;
    bp.frequency.setValueAtTime(base, t); bp.frequency.exponentialRampToValueAtTime(top, t + dur);
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.Q.value = 1.2; bp2.frequency.value = 3200;
    const g = ctx.createGain(), g2 = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.06);
    g.gain.setValueAtTime(v, t + dur - 0.12); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(v * 0.25, t + 0.06);
    g2.gain.setValueAtTime(v * 0.25, t + dur - 0.12); g2.gain.linearRampToValueAtTime(0.0001, t + dur);
    // 水流のゆらぎ
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 9; lg.gain.value = v * 0.35;
    lfo.connect(lg).connect(g.gain);
    s.connect(hp); hp.connect(bp).connect(g).connect(dest); hp.connect(bp2).connect(g2).connect(dest);
    s.start(t, Math.random()); s.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
    if (gurgle) {
      for (let k = t + 0.1; k < t + dur - 0.1; k += r(0.04, 0.13)) {
        const p = (k - t) / dur;
        bubble(dest, k, base * 0.9 + (top - base) * p * 0.7 + r(-60, 60), v * r(0.12, 0.3));
      }
    }
  }

  function ambStart() {
    if (!ctx || amb) return;
    const t = now();
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(muted ? 0.0001 : 1, t + 1.5);
    g.connect(out);
    // 街のざわめき：低いノイズ＋人の話し声の帯域をゆっくり揺らす
    const s1 = ctx.createBufferSource(); s1.buffer = brown; s1.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 350;
    const g1 = ctx.createGain(); g1.gain.value = 0.05;
    s1.connect(lp).connect(g1).connect(g);
    const s2 = ctx.createBufferSource(); s2.buffer = white; s2.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 1.4;
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'peaking'; bp2.frequency.value = 1300; bp2.Q.value = 2; bp2.gain.value = 6;
    const g2 = ctx.createGain(); g2.gain.value = 0.012;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.23; lg.gain.value = 0.006;
    const lfo2 = ctx.createOscillator(), lg2 = ctx.createGain(); lfo2.frequency.value = 3.1; lg2.gain.value = 0.004;
    lfo.connect(lg).connect(g2.gain); lfo2.connect(lg2).connect(g2.gain);
    const f2 = ctx.createOscillator(), fg = ctx.createGain(); f2.frequency.value = 0.37; fg.gain.value = 180;
    f2.connect(fg).connect(bp.frequency);
    s2.connect(bp).connect(bp2).connect(g2).connect(g);
    for (const n of [s1, s2, lfo, lfo2, f2]) n.start(t, n.buffer ? Math.random() * 2 : 0);
    amb = { g, nodes: [s1, s2, lfo, lfo2, f2], birds: 0 };
    // ときどき小鳥
    const birds = () => {
      if (!amb) return;
      if (ok() && ctx.state === 'running' && Math.random() < 0.55) chirp();
      amb.birds = setTimeout(birds, r(4000, 11000));
    };
    amb.birds = setTimeout(birds, r(2000, 6000));
  }
  function chirp() {
    const d = bus(0.6), t = now(), n = 2 + Math.floor(Math.random() * 3), f = r(3200, 4600);
    d.gain.value = 0.25;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), k = t + i * r(0.09, 0.14);
      o.frequency.setValueAtTime(f, k); o.frequency.exponentialRampToValueAtTime(f * r(1.2, 1.5), k + 0.05); o.frequency.exponentialRampToValueAtTime(f * 0.9, k + 0.08);
      g.gain.setValueAtTime(0.0001, k); g.gain.linearRampToValueAtTime(0.025, k + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, k + 0.08);
      o.connect(g).connect(d); o.start(k); o.stop(k + 0.1);
    }
  }
  function ambStop() {
    if (!amb) return;
    const a = amb; amb = null;
    clearTimeout(a.birds);
    const t = now();
    a.g.gain.cancelScheduledValues(t); a.g.gain.setValueAtTime(a.g.gain.value, t); a.g.gain.linearRampToValueAtTime(0.0001, t + 1);
    for (const n of a.nodes) n.stop(t + 1.1);
  }

  return {
    unlock() {
      if (!ctx) { try { init(); } catch { ctx = null; } }
      ctx?.resume?.();
    },
    setMuted(m) {
      muted = m;
      if (!ctx) return;
      out.gain.setTargetAtTime(m ? 0 : MASTER, now(), 0.05);
    },
    setPaused(p) { if (!ctx) return; if (p) ctx.suspend?.(); else ctx.resume?.(); },
    ambient(on) { if (on) ambStart(); else ambStop(); },
    dispose() { ambStop(); try { ctx?.close(); } catch {} ctx = null; },

    // ボタンを押した手応え（小さなクリック）
    tap() {
      if (!ok()) return; const d = bus(0), t = now();
      burst(d, t, 0.025, { type: 'bandpass', f: 3500, q: 1.5, v: 0.25 });
      thump(d, t, 420, 0.1, 0.03);
    },
    // 何もできなかった（作業台を軽くたたく鈍い音）
    noop() {
      if (!ok()) return; const d = bus(0.2), t = now();
      thump(d, t, 180, 0.35, 0.09);
      burst(d, t, 0.04, { type: 'bandpass', f: 900, q: 2, v: 0.16 });
    },
    // 会計：キーを打つ → レジの「チーン」 → ドロワーが開く → 小銭
    pay() {
      if (!ok()) return; const d = bus(0.5), t = now();
      for (let i = 0; i < 3; i++) { const k = t + i * 0.07; burst(d, k, 0.03, { type: 'bandpass', f: 2600, q: 3, v: 0.1 }); thump(d, k, 300, 0.05, 0.03); }
      const b = t + 0.24;
      bellAt(d, 2093, b, 1.2, 0.07, [1, 2.4, 3.9, 5.6], [1, 0.45, 0.2, 0.1]);
      burst(d, b + 0.02, 0.25, { type: 'bandpass', f: 1400, q: 0.8, v: 0.1, f2: 700 }); // ドロワーの滑る音
      thump(d, b + 0.25, 110, 0.3, 0.15); // ドロワーが止まる
      burst(d, b + 0.25, 0.05, { type: 'highpass', f: 2500, v: 0.05 });
      for (let i = 0; i < 5; i++) clink(d, b + 0.32 + i * r(0.03, 0.07), r(3800, 6200), 0.012, 0.15); // 小銭
    },
    // ホット：ポットからカップへ注ぐ（durは秒。店主が動けない時間とそろえる）
    brewHot(dur) {
      if (!ok()) return; const d = bus(0.35), t = now();
      thump(d, t, 220, 0.12, 0.08); // カップを置く
      burst(d, t, 0.03, { type: 'bandpass', f: 1800, q: 2, v: 0.08 });
      pour(d, t + 0.15, Math.max(0.4, dur - 0.3), { base: 420, top: 1300, v: 0.3 });
      // 湯気の「シュー」が少し
      burst(d, t + 0.2, dur - 0.3, { type: 'highpass', f: 6000, v: 0.015, curve: 'lin', attack: 0.3 });
    },
    // アイス：氷をすくってカップへ（カラカラ）→ コーヒーを注ぐ（氷に当たってパチパチ）
    brewIced(dur) {
      if (!ok()) return; const d = bus(0.35), t = now();
      burst(d, t, 0.18, { type: 'bandpass', f: 2500, q: 0.7, v: 0.07 }); // スコップが氷に入る
      for (let i = 0; i < 9; i++) clink(d, t + 0.1 + i * r(0.025, 0.06), r(2200, 4200), r(0.04, 0.08), r(0.06, 0.14));
      const p = t + 0.55;
      pour(d, p, Math.max(0.4, dur - 0.65), { base: 600, top: 1500, v: 0.16 });
      for (let k = p + 0.1; k < t + dur - 0.1; k += r(0.06, 0.16)) clink(d, k, r(2600, 4800), r(0.015, 0.035), 0.08); // 氷が鳴る
    },
    // エスプレッソ：ポンプのうなり → 抽出 → ミルクスチーム
    brewEspresso() {
      if (!ok()) return; const d = bus(0.3), t = now();
      thump(d, t, 160, 0.2, 0.1); burst(d, t, 0.05, { type: 'bandpass', f: 1200, q: 2, v: 0.1 }); // ポルタフィルターをはめる
      const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = 52; lp.type = 'lowpass'; lp.frequency.value = 260;
      g.gain.setValueAtTime(0.0001, t + 0.15); g.gain.linearRampToValueAtTime(0.06, t + 0.3); g.gain.setValueAtTime(0.06, t + 1.0); g.gain.linearRampToValueAtTime(0.0001, t + 1.15);
      o.connect(lp).connect(g).connect(d); o.start(t + 0.15); o.stop(t + 1.2);
      pour(d, t + 0.35, 0.8, { base: 900, top: 1300, v: 0.08, gurgle: false });
      const st = burst(d, t + 1.25, 0.9, { type: 'bandpass', f: 5200, q: 0.9, v: 0.06, curve: 'lin', attack: 0.05 }); // スチーム
      st.fl.frequency.setValueAtTime(5200, t + 1.25); st.fl.frequency.linearRampToValueAtTime(3800, t + 2.1);
    },
    // できあがり：カウンターにカップを置く
    ready() {
      if (!ok()) return; const d = bus(0.3), t = now();
      thump(d, t, 260, 0.4, 0.08);
      burst(d, t, 0.035, { type: 'bandpass', f: 2200, q: 2.5, v: 0.25 });
    },
    // 渡す：紙コップが手から手へ ＋ 小さなベル
    hand() {
      if (!ok()) return; const d = bus(0.45), t = now();
      burst(d, t, 0.12, { type: 'bandpass', f: 1500, q: 0.8, v: 0.06, f2: 2600 }); // こすれる音
      thump(d, t + 0.05, 200, 0.1, 0.06);
      bellAt(d, 1568, t + 0.1, 0.9, 0.035);
    },
    // 待ちきれずに帰る：不機嫌なため息と足音
    angry() {
      if (!ok()) return; const d = bus(0.3), t = now();
      const s = burst(d, t, 0.55, { type: 'bandpass', f: 900, q: 3, v: 0.12, f2: 450, attack: 0.04 }); // 「はぁ…」
      s.fl.Q.value = 4;
      const o = ctx.createOscillator(), g = ctx.createGain(), bp = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(115, t + 0.4);
      bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 5;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(bp).connect(g).connect(d); o.start(t); o.stop(t + 0.45);
      for (let i = 0; i < 3; i++) thump(d, t + 0.5 + i * 0.28, 90, 0.12, 0.08);
    },
    // 開店：ドアベル（カランコロン）
    bell() {
      if (!ok()) return; const d = bus(0.7), t = now();
      [[1318, 0], [1046, 0.13], [1318, 0.29], [880, 0.43]].forEach(([f, k]) => bellAt(d, f * r(0.99, 1.01), t + k, 1.4, 0.05));
    },
  };
}
