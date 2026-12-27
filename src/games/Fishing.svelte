<script>
  import { askAtHome } from '../pwa.svelte.js';
  import ShareButton from '../ShareButton.svelte';
  import { onMount } from 'svelte';
  import { createHandTracker, palm, HAND_LINKS } from './fishing/hand.js';
  import { initSound, sfx, buzz } from './fishing/sound.js';

  let { game } = $props();

  // スマホを机に平らに置き、前面カメラで画面の上にかざした手を認識して遊ぶ釣り堀。
  // 画面は池を真上から見たところ。画面の下の辺が岸（自分の座っている側）。
  //   キャスト … 手を画面の上（奥）の方へサッと振る
  //   アワセ   … ウキが沈んだら手を手前へサッと引く（または手を上へ持ち上げる）
  //   リール   … 手をくるくる回す。糸のゲージが赤なら止めて、魚と反対側へ手（竿）を倒す
  // 両手をかざすと「左手で竿・右手でリール」になる（画面の左にある手が竿。左利き設定で逆）
  // カメラが無い・使いたくないときは指で同じ操作ができる（フリック / タップ / 指でくるくる）

  const DEX_KEY = 'fishing-dex', SET_KEY = 'fishing-settings';

  // w: 出やすさ, str: 引きの強さ, eager: エサへの食いつき, win: アワセの猶予(秒), pt: 1cmあたりの点
  const SPECIES = [
    { id: 'gill', name: 'ブルーギル', min: 10, max: 22, str: 0.3, eager: 0.55, win: 0.85, w: 26, color: '#8aa3c8', pt: 2 },
    { id: 'funa', name: 'フナ', min: 15, max: 32, str: 0.38, eager: 0.45, win: 0.9, w: 28, color: '#a8a56a', pt: 2 },
    { id: 'trout', name: 'ニジマス', min: 25, max: 50, str: 0.6, eager: 0.4, win: 0.65, w: 16, color: '#d6a8bd', pt: 3 },
    { id: 'bass', name: 'ブラックバス', min: 30, max: 55, str: 0.72, eager: 0.35, win: 0.55, w: 12, color: '#7a9c58', pt: 4 },
    { id: 'koi', name: 'コイ', min: 40, max: 80, str: 0.8, eager: 0.25, win: 0.7, w: 10, color: '#e8a24a', pt: 4 },
    { id: 'namazu', name: 'ナマズ', min: 40, max: 75, str: 0.88, eager: 0.22, win: 0.75, w: 6, color: '#6b6650', pt: 6 },
    { id: 'gold', name: '金のコイ', min: 60, max: 95, str: 1, eager: 0.15, win: 0.5, w: 1.5, color: '#ffd23f', pt: 15 },
  ];

  const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
  let settings = $state(load(SET_KEY, { flipX: false, flipY: false, gain: 1.6, preview: true, lefty: false }));
  let dex = $state(load(DEX_KEY, { total: 0, count: 0, fish: {} }));
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 保存できない環境でも遊べる */ } };
  const saveSettings = () => store(SET_KEY, settings);
  const saveDex = () => store(DEX_KEY, dex);

  let screen = $state('menu'); // menu | loading | play
  askAtHome(() => screen === 'menu');
  let mode = $state('touch');  // hand | touch
  let loadMsg = $state('');
  let loadErr = $state('');
  let toast = $state('');
  let result = $state(null);
  let panel = $state('');      // '' | dex | settings
  let handSeen = $state(false);
  let phase = $state('ready'); // ready | fly | wait | fight | result

  let canvas, stage, video, ctx, raf, tracker = null;
  let W = 1, H = 1, AH = 1, dpr = 1;
  const SHORE = 0.15;

  // ---------- 入力（手 or 指） ----------
  const inp = { x: 0.5, y: 0.9, size: 0.15, present: false, src: '' }; // 竿を持つ手（キャスト・アワセ・竿先）
  const rin = { x: 0.5, y: 0.9, present: false }; // リールを回す手（両手のとき）。片手なら竿の手で回す
  let hist = [];
  let lastHands = []; // プレビュー用 [{ l: 21点, role: 'rod' | 'reel' }]
  let twoT = -9;      // 最後に両手が見えた時刻
  let ptr = null; // { id, t0, x0, y0, moved }
  let ptr2 = null; // 2本目の指 = リール（指で遊ぶときも左右の指で竿とリールを分けられる）
  let tapped = false;

  function pushSample(t) {
    hist.push({ t, x: inp.x, y: inp.y, s: inp.size });
    while (hist.length && t - hist[0].t > 0.3) hist.shift();
  }
  function vel(win = 0.13) {
    const n = hist.length;
    if (n < 2) return { vx: 0, vy: 0, vs: 0 };
    const b = hist[n - 1];
    let a = hist[0];
    for (let i = n - 2; i >= 0; i--) { a = hist[i]; if (b.t - hist[i].t >= win) break; }
    const dt = b.t - a.t;
    if (dt < 0.04) return { vx: 0, vy: 0, vs: 0 };
    return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt, vs: (Math.log(b.s) - Math.log(a.s)) / dt };
  }

  function mapHand(lms) {
    const p = palm(lms, video.videoWidth || 640, video.videoHeight || 480);
    let nx = settings.flipX ? p.x : 1 - p.x; // 前面カメラは鏡写しが自然
    let ny = settings.flipY ? 1 - p.y : p.y;
    const g = settings.gain;
    nx = clamp((nx - 0.5) * g + 0.5, 0, 1);
    ny = clamp((ny - 0.5) * g + 0.5, 0, 1);
    return { l: lms, x: nx, y: ny * AH, size: p.size };
  }
  function feedRod(h, t) {
    if (!inp.present || inp.src !== 'hand') { inp.x = h.x; inp.y = h.y; inp.size = h.size; hist = []; resetReel(); }
    else { inp.x += (h.x - inp.x) * 0.6; inp.y += (h.y - inp.y) * 0.6; inp.size += (h.size - inp.size) * 0.6; }
    inp.present = true; inp.src = 'hand';
    pushSample(t);
  }
  function feedReel(h) {
    if (!rin.present) { rin.x = h.x; rin.y = h.y; resetReel(); }
    else { rin.x += (h.x - rin.x) * 0.6; rin.y += (h.y - rin.y) * 0.6; }
    rin.present = true;
  }
  // 見えている手（0〜2本）を竿とリールに振り分ける
  function onHands(list, t) {
    const hs = list.map(mapHand);
    if (hs.length >= 2) {
      hs.sort((a, b) => a.x - b.x); // 画面の左にある手が竿（左利きなら右）
      const [rod, rl] = settings.lefty ? [hs[1], hs[0]] : [hs[0], hs[1]];
      feedRod(rod, t); feedReel(rl);
      twoT = t;
      lastHands = [{ l: rod.l, role: 'rod' }, { l: rl.l, role: 'reel' }];
    } else {
      const h = hs[0];
      // 直前まで両手が見えていたら、近い方の手が一時的に見えなくなっただけとみなす
      if (t - twoT < 1 && rin.present && Math.hypot(h.x - rin.x, h.y - rin.y) < Math.hypot(h.x - inp.x, h.y - inp.y)) {
        feedReel(h); inp.present = false;
        lastHands = [{ l: h.l, role: 'reel' }];
      } else {
        feedRod(h, t);
        if (t - twoT > 0.4) rin.present = false;
        lastHands = [{ l: h.l, role: 'rod' }];
      }
    }
  }

  function ptrPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / W, y: (e.clientY - r.top) / W };
  }
  function onpointerdown(e) {
    if (screen !== 'play' || panel) return;
    initSound();
    const p = ptrPos(e);
    if (ptr && e.pointerId !== ptr.id) {
      if (ptr2) return;
      ptr2 = { id: e.pointerId };
      canvas.setPointerCapture?.(e.pointerId);
      rin.present = false; feedReel(p);
      return;
    }
    ptr = { id: e.pointerId, t0: performance.now(), x0: p.x, y0: p.y, moved: 0 };
    canvas.setPointerCapture?.(e.pointerId);
    inp.x = p.x; inp.y = p.y; inp.present = true; inp.src = 'touch'; inp.size = 0.15;
    hist = []; resetReel();
    pushSample(performance.now() / 1000);
  }
  function onpointermove(e) {
    if (ptr2 && e.pointerId === ptr2.id) { const p = ptrPos(e); rin.x = p.x; rin.y = p.y; return; }
    if (!ptr || e.pointerId !== ptr.id) return;
    const p = ptrPos(e);
    ptr.moved = Math.max(ptr.moved, Math.hypot(p.x - ptr.x0, p.y - ptr.y0));
    inp.x = p.x; inp.y = p.y;
    pushSample(performance.now() / 1000);
  }
  function onpointerup(e) {
    if (ptr2 && e.pointerId === ptr2.id) { ptr2 = null; rin.present = false; return; }
    if (!ptr || e.pointerId !== ptr.id) return;
    if (performance.now() - ptr.t0 < 280 && ptr.moved < 0.03) tapped = true;
    ptr = null;
    // 指を離した直後のフリックを判定できるよう、少しだけ「いる」ことにする
    setTimeout(() => { if (!ptr && inp.src === 'touch') inp.present = false; }, 60);
  }

  // くるくる回す動きの検出（中心を追いかけ、角速度を積分。往復運動は打ち消し合う）
  const reel = { cx: 0, cy: 0, a: null, rate: 0, init: false, sign: 0, src: null };
  function resetReel() { reel.init = false; reel.a = null; }
  function updReel(dt) {
    const R = rin.present ? rin : inp; // 両手ならリールの手、片手なら竿の手で回す
    if (R !== reel.src) { reel.src = R; resetReel(); }
    if (!R.present) { reel.init = false; reel.rate *= Math.exp(-dt * 8); reel.sign *= Math.exp(-dt * 8); return; }
    if (!reel.init) { reel.cx = R.x; reel.cy = R.y; reel.a = null; reel.init = true; }
    const k = 1 - Math.exp(-dt / 0.4);
    reel.cx += (R.x - reel.cx) * k; reel.cy += (R.y - reel.cy) * k;
    const dx = R.x - reel.cx, dy = R.y - reel.cy, r = Math.hypot(dx, dy);
    let inst = 0;
    if (r > 0.012) { // 小さな円でも回せる
      const a = Math.atan2(dy, dx);
      if (reel.a !== null) {
        let da = a - reel.a;
        da = ((da + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        if (Math.abs(da) < 2.2) inst = da / dt;
      }
      reel.a = a;
    } else reel.a = null;
    inst = clamp(inst, -30, 30);
    reel.sign += (inst - reel.sign) * (1 - Math.exp(-dt * 4));
    reel.rate = Math.abs(reel.sign);
  }

  // ---------- 池と魚 ----------
  let fish = [], ripples = [], splashes = [], pads = [];
  let lure = { x: 0.5, y: 0.5, dip: 0, z: 0 };
  // 竿は根元（画面の下の真ん中）が固定で、手の左右の位置で向き（角度）だけが変わる
  let tip = { x: 0.5, y: 0.8 };
  let rodAng = 0, rodKick = 0;
  const ROD_L = 0.45;
  let fly = null, biter = null, hooked = null;
  let gestCool = 0, twitch = 0, phaseT = 0, reelTick = 0, waitCalm = 0;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const waterBottom = () => AH - SHORE;

  function pickSpecies() {
    const tot = SPECIES.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * tot;
    for (const s of SPECIES) { if ((r -= s.w) < 0) return s; }
    return SPECIES[0];
  }
  function spawnFish(fade = true) {
    const sp = pickSpecies();
    const size = Math.round(rand(sp.min, sp.max) * 10) / 10;
    const f = {
      sp, size, len: 0.05 + size * 0.0022,
      x: rand(0.1, 0.9), y: rand(0.08, waterBottom() - 0.08), ang: rand(0, Math.PI * 2),
      spd: 0, st: 'wander', t: 0, tx: 0, ty: 0, alpha: fade ? 0 : 1, wig: rand(0, 9), scared: 0, n: 0,
    };
    newTarget(f);
    fish.push(f);
  }
  function newTarget(f) {
    f.tx = rand(0.08, 0.92); f.ty = rand(0.06, waterBottom() - 0.06); f.t = rand(3, 7);
  }
  function initPond() {
    fish = []; ripples = []; splashes = [];
    pads = Array.from({ length: 6 }, () => ({ x: Math.random() < 0.5 ? rand(0.02, 0.22) : rand(0.78, 0.98), y: rand(0.05, waterBottom() - 0.1), r: rand(0.035, 0.06), a: rand(0, 6.28), flower: Math.random() < 0.3 }));
    for (let i = 0; i < 7; i++) spawnFish(false);
    toReady();
  }

  function say(text, sec = 1.8) {
    toast = text;
    clearTimeout(say.t);
    say.t = setTimeout(() => (toast = ''), sec * 1000);
  }
  function ripple(x, y, max = 0.08, life = 1.2) { ripples.push({ x, y, t: 0, max, life }); }

  function setPhase(p) { phase = p; phaseT = 0; }
  function toReady() { setPhase('ready'); biter = null; hooked = null; fly = null; }

  function steer(f, tx, ty, spd, dt, turn = 3) {
    const want = Math.atan2(ty - f.y, tx - f.x);
    let d = want - f.ang;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    f.ang += clamp(d, -turn * dt, turn * dt);
    f.spd += (spd - f.spd) * Math.min(1, dt * 2);
    f.x += Math.cos(f.ang) * f.spd * dt;
    f.y += Math.sin(f.ang) * f.spd * dt;
    f.x = clamp(f.x, 0.02, 0.98); f.y = clamp(f.y, 0.03, waterBottom() - 0.03);
  }

  function scareAround(x, y, r, why) {
    let any = false;
    for (const f of fish) {
      if (f === hooked) continue;
      if (Math.hypot(f.x - x, f.y - y) < r && f.st !== 'flee') {
        f.st = 'flee'; f.t = 1.6; f.scared = 6; any = true;
        if (f === biter) biter = null;
      }
    }
    if (any && why) say(why);
  }

  function updFish(dt) {
    const waiting = phase === 'wait';
    for (const f of fish) {
      if (f === hooked) continue;
      f.alpha = Math.min(1, f.alpha + dt * 0.5);
      f.wig += dt * (4 + f.spd * 40);
      f.scared = Math.max(0, f.scared - dt);
      const head = { x: f.x + Math.cos(f.ang) * f.len * 0.45, y: f.y + Math.sin(f.ang) * f.len * 0.45 };
      if (f.st === 'wander') {
        f.t -= dt;
        if (f.t < 0 || Math.hypot(f.tx - f.x, f.ty - f.y) < 0.03) newTarget(f);
        steer(f, f.tx, f.ty, 0.035, dt, 1.5);
        // エサに気づく
        if (waiting && !biter && f.scared <= 0) {
          const d = Math.hypot(lure.x - head.x, lure.y - head.y);
          const sight = 0.22 + f.len * 0.8;
          if (d < sight && Math.random() < dt * f.sp.eager * (0.5 + twitch * 1.5 + Math.min(1, waitCalm / 4))) {
            f.st = 'approach'; biter = f;
          }
        }
      } else if (f.st === 'approach') {
        if (!waiting) { f.st = 'wander'; biter = null; continue; }
        const bx = lure.x - Math.cos(f.ang) * f.len * 0.45, by = lure.y - Math.sin(f.ang) * f.len * 0.45;
        steer(f, bx, by, 0.03, dt, 2);
        if (Math.hypot(lure.x - head.x, lure.y - head.y) < 0.015) {
          f.st = 'nibble'; f.n = Math.floor(rand(0, 3.99)); f.t = rand(0.6, 1.4); f.spd = 0;
        }
      } else if (f.st === 'nibble') {
        if (!waiting) { f.st = 'wander'; biter = null; continue; }
        f.t -= dt;
        if (f.t < 0) {
          if (f.n > 0) {
            f.n--; f.t = rand(0.6, 1.5);
            lure.dip = 0.45; ripple(lure.x, lure.y, 0.04, 0.6); sfx.tick(); buzz(25);
          } else {
            f.st = 'bite'; f.t = f.sp.win;
            lure.dip = 1; ripple(lure.x, lure.y, 0.1, 1); sfx.bite(); buzz([120, 40, 120]);
          }
        }
        // 頭をエサに向けたまま、少し揺れる
        f.x += (lure.x - Math.cos(f.ang) * f.len * 0.45 - f.x) * Math.min(1, dt * 3);
        f.y += (lure.y - Math.sin(f.ang) * f.len * 0.45 - f.y) * Math.min(1, dt * 3);
      } else if (f.st === 'bite') {
        f.t -= dt;
        lure.dip = 1;
        f.x += (lure.x - Math.cos(f.ang) * f.len * 0.3 - f.x) * Math.min(1, dt * 4);
        f.y += (lure.y - Math.sin(f.ang) * f.len * 0.3 - f.y) * Math.min(1, dt * 4);
        if (f.t < 0) {
          f.st = 'flee'; f.t = 1.6; f.scared = 8; biter = null;
          say('エサだけ取られた…'); sfx.miss();
        }
      } else if (f.st === 'flee') {
        f.t -= dt;
        steer(f, f.x + Math.cos(f.ang) * 0.3 + (f.x - lure.x), f.y + Math.sin(f.ang) * 0.3 + (f.y - lure.y), 0.22, dt, 5);
        if (f.t < 0) { f.st = 'wander'; newTarget(f); }
      }
    }
    // 常に7匹前後
    if (fish.length < 7 && Math.random() < dt * 0.3) spawnFish();
  }

  // ---------- 状態ごとの処理 ----------
  function gestures(dt) {
    gestCool = Math.max(0, gestCool - dt);
    const v = inp.present ? vel() : { vx: 0, vy: 0, vs: 0 };
    const out = { up: false, down: false, v };
    if (gestCool > 0 || !inp.present) return out;
    const sp = inp.src === 'touch' ? 1.4 : 1.6;
    if (v.vy < -sp && -v.vy > Math.abs(v.vx) * 0.8) out.up = true;
    else if ((v.vy > sp * 0.9 && v.vy > Math.abs(v.vx) * 0.8) || (inp.src === 'hand' && v.vs < -2.2)) out.down = true;
    if (out.up || out.down) gestCool = 0.6;
    return out;
  }

  function step(dt) {
    phaseT += dt;
    updReel(dt);
    const g = gestures(dt);
    const tap = tapped; tapped = false;
    const speed = Math.hypot(g.v.vx, g.v.vy);
    // 手の左右で竿の向きを決める。両手のときは竿の手が左（左利きは右）に寄るので、その辺りを真っすぐとする
    if (inp.present) {
      const neutral = rin.present ? (settings.lefty ? 0.72 : 0.28) : 0.5;
      const want = clamp((inp.x - neutral) * 2.2, -0.85, 0.85);
      rodAng += (want - rodAng) * Math.min(1, dt * 12);
    }
    rodKick = Math.max(0, rodKick - dt * 3);
    const B = rodBase(), L = ROD_L * (1 - 0.22 * rodKick);
    tip.x = B.x + Math.sin(rodAng) * L; tip.y = B.y - Math.cos(rodAng) * L;
    twitch = Math.max(0, twitch - dt * 0.6);
    lure.dip = Math.max(0, lure.dip - dt * (phase === 'wait' && biter?.st === 'bite' ? 0 : 2.5));

    if (phase === 'ready') {
      lure.x = tip.x; lure.y = tip.y + 0.04; lure.z = 0;
      if (g.up && phaseT > 0.4) cast(g.v);
    } else if (phase === 'fly') {
      fly.t += dt;
      const k = Math.min(1, fly.t / fly.dur);
      lure.x = fly.x0 + (fly.x1 - fly.x0) * k;
      lure.y = fly.y0 + (fly.y1 - fly.y0) * k;
      lure.z = Math.sin(k * Math.PI) * 0.12;
      if (k >= 1) {
        lure.z = 0; setPhase('wait'); waitCalm = 0;
        ripple(lure.x, lure.y, 0.12, 1.4); splash(lure.x, lure.y, 8); sfx.splash(); buzz(30);
        scareAround(lure.x, lure.y, 0.08);
      }
    } else if (phase === 'wait') {
      waitCalm += dt;
      if (g.down || tap) return strike();
      if (g.up && phaseT > 0.5) return cast(g.v);
      // 手の小さな動き＝誘い（ウキが少し手前に寄って魚が気づきやすくなる）。大きく動かすと近くの魚が逃げる
      if (speed > 1.0 && biter?.st === 'approach') scareAround(lure.x, lure.y, 0.25, '魚が驚いて逃げた');
      if (speed > 0.2 && speed < 1.2) {
        twitch = Math.min(1, twitch + dt * 2); waitCalm = 0;
        if (!biter || biter.st === 'approach') pullLure(speed * 0.012 * dt * 10);
      }
      // くるくる回すと巻き戻し
      if (reel.rate > 1.5 && (!biter || biter.st === 'approach')) {
        pullLure(Math.min(reel.rate, 7) * 0.02 * dt);
        reelSound(dt);
        if (lure.y > waterBottom() - 0.01 || Math.hypot(lure.x - tip.x, lure.y - tip.y) < 0.05) { toReady(); say('仕掛けを回収'); }
      }
    } else if (phase === 'fight') {
      fight(dt);
    } else if (phase === 'result') {
      lure.x = tip.x; lure.y = tip.y + 0.04;
      if ((g.up || tap) && phaseT > 1.2) closeResult();
    }
    updFish(dt);
  }

  function pullLure(d) {
    const dx = tip.x - lure.x, dy = tip.y - lure.y, l = Math.hypot(dx, dy) || 1;
    lure.x += (dx / l) * d; lure.y += (dy / l) * d;
    if (Math.random() < 0.15) ripple(lure.x, lure.y, 0.03, 0.6);
  }

  function cast(v) {
    const x0 = tip.x, y0 = tip.y;
    const power = clamp(-v.vy / 3, 0.5, 1.4);
    const reach = 0.25 + power * 0.45; // 竿の向きの延長線上へ飛ぶ
    const x1 = clamp(x0 + Math.sin(rodAng) * reach + v.vx * 0.05, 0.08, 0.92);
    const y1 = clamp(y0 - Math.cos(rodAng) * reach, 0.08, waterBottom() - 0.12);
    fly = { x0, y0, x1, y1, t: 0, dur: 0.45 + power * 0.2 };
    biter = null;
    setPhase('fly'); sfx.whoosh();
  }

  function strike() {
    if (biter && biter.st === 'bite') {
      hooked = biter; biter = null;
      const B = rodBase();
      const d = Math.hypot(hooked.x - B.x, hooked.y - B.y);
      const sz = (hooked.size - hooked.sp.min) / (hooked.sp.max - hooked.sp.min);
      Object.assign(hooked, {
        st: 'hooked', d, phi: Math.atan2(hooked.x - B.x, B.y - hooked.y), phiT: 0,
        str: Math.min(1, hooked.sp.str * (0.8 + 0.4 * sz)), stam: 1, run: true, runT: rand(1, 2), T: 0.3, over: 0, slack: 0,
      });
      hooked.phiT = hooked.phi + rand(-0.5, 0.5);
      setPhase('fight'); sfx.hook(); buzz(80); rodKick = 1;
      say('ヒット！ くるくる回して巻け！', 1.5);
      splash(hooked.x, hooked.y, 12);
    } else if (biter && biter.st === 'nibble') {
      scareAround(lure.x, lure.y, 0.3, '早すぎた！ まだつついていただけ');
      sfx.miss();
    } else {
      pullLure(0.06); rodKick = 0.6;
      ripple(lure.x, lure.y, 0.05, 0.8);
      scareAround(lure.x, lure.y, 0.12);
      say('空振り…', 1);
    }
  }

  const rodBase = () => ({ x: 0.5, y: AH + 0.03 });

  function fight(dt) {
    const f = hooked;
    const B = rodBase();
    f.runT -= dt;
    if (f.runT < 0) {
      f.run = !f.run;
      f.runT = f.run ? rand(0.9, 2.2) * (0.6 + f.str * 0.6) * (0.5 + 0.5 * f.stam) : rand(1.2, 2.6);
      if (f.run) { f.phiT = clamp(f.phi + rand(-0.9, 0.9), -1.1, 1.1); splash(f.x, f.y, 6); sfx.splash(); buzz(60); }
    }
    const reelN = Math.min(reel.rate / 4.5, 1.4); // ゆっくり回しても巻ける
    const pull = f.run ? f.str * (0.45 + 0.45 * f.stam) : f.str * 0.12;
    // 竿さばき: 魚が走る向きと反対へ手（竿先）を倒すと糸の負担が減る
    const side = Math.sign(f.phi) || 1;
    const lean = rodAng * 0.45;
    const rodF = lean * side < 0 ? 1 - Math.min(0.45, Math.abs(lean) * 1.3) : 1 + Math.min(0.25, Math.abs(lean) * 0.7);
    const Tt = pull * rodF + reelN * (f.run ? 0.5 : 0.17);
    f.T += (Tt - f.T) * Math.min(1, dt * 6);
    const give = f.run ? f.str * 0.15 * (0.5 + 0.5 * f.stam) * (1 - 0.4 * Math.min(1, reelN)) : 0;
    const gain = reelN * (f.run ? 0.04 : 0.19);
    f.d = clamp(f.d + (give - gain) * dt, 0, 1.7);
    f.phi += (f.phiT - f.phi) * dt * (f.run ? 1.2 : 0.3);
    f.stam = Math.max(0, f.stam - dt * (0.025 + 0.12 * f.T) / (0.5 + f.str));
    f.x = clamp(B.x + Math.sin(f.phi) * f.d, 0.03, 0.97);
    f.y = Math.min(B.y - Math.cos(f.phi) * f.d, waterBottom() + 0.02);
    f.ang = Math.atan2(f.y - B.y, f.x - B.x) + (f.run ? 0 : Math.PI) + Math.sin(phaseT * 9) * 0.25;
    f.wig += dt * (f.run ? 30 : 12);
    lure.x = f.x; lure.y = f.y;
    if (reelN > 0.2) reelSound(dt);
    if (f.run && Math.random() < dt * 3) ripple(f.x, f.y, 0.06, 0.8);

    if (f.T > 1) f.over += dt; else f.over = Math.max(0, f.over - dt * 0.6);
    if (f.T < 0.06) f.slack += dt; else f.slack = 0;
    if (f.T > 0.9 && Math.random() < dt * 8) buzz(15);

    if (f.over > 0.6) return lose('プツン！ 糸が切れた…', true);
    if (f.slack > 3) return lose('糸がゆるんで逃げられた…');
    if (f.d < 0.1 || f.y > waterBottom() - 0.005 && f.d < 0.25) return landed();
  }

  function lose(text, snap = false) {
    const f = hooked;
    if (snap) sfx.snap(); else sfx.miss();
    buzz(200);
    say(text, 2.2);
    f.st = 'flee'; f.t = 2; f.scared = 10; f.spd = 0.1;
    hooked = null;
    toReady();
  }

  function landed() {
    const f = hooked;
    fish = fish.filter((x) => x !== f);
    hooked = null;
    const rec = dex.fish[f.sp.id] || { n: 0, max: 0 };
    const isNew = rec.n === 0, isRecord = !isNew && f.size > rec.max;
    const points = Math.round(f.size * f.sp.pt);
    dex.fish[f.sp.id] = { n: rec.n + 1, max: Math.max(rec.max, f.size) };
    dex.total += points; dex.count += 1;
    saveDex();
    result = { sp: f.sp, size: f.size, points, isNew, isRecord };
    setPhase('result');
    sfx.catch(); buzz([60, 60, 60, 60, 200]);
    splash(0.5, waterBottom(), 14);
  }

  function closeResult() { result = null; toReady(); }

  function reelSound(dt) {
    reelTick -= dt * reel.rate;
    if (reelTick < 0) { reelTick = 1.4; sfx.reel(); }
  }

  function splash(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.05, 0.25);
      splashes.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rand(0.3, 0.7) });
    }
  }

  // ---------- 描画 ----------
  function draw(time) {
    const c = ctx;
    c.setTransform(dpr * W, 0, 0, dpr * W, 0, 0); // 1単位 = 画面の横幅
    const wb = waterBottom();
    // 水
    const gr = c.createLinearGradient(0, 0, 0, wb);
    gr.addColorStop(0, '#0d3f5c'); gr.addColorStop(1, '#1f6f86');
    c.fillStyle = gr; c.fillRect(0, 0, 1, AH);
    // ゆらめく光
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const x = 0.5 + Math.sin(time * 0.00011 * (i + 1) + i * 2) * 0.45;
      const y = wb * (0.5 + Math.cos(time * 0.00009 * (i + 2) + i) * 0.45);
      const rg = c.createRadialGradient(x, y, 0, x, y, 0.35);
      rg.addColorStop(0, 'rgba(90,200,220,0.07)'); rg.addColorStop(1, 'rgba(90,200,220,0)');
      c.fillStyle = rg; c.fillRect(x - 0.35, y - 0.35, 0.7, 0.7);
    }
    c.globalCompositeOperation = 'source-over';

    // 魚影（水中）
    for (const f of fish) drawFish(f, time);

    // 波紋
    for (const r of ripples) {
      const k = r.t / r.life;
      c.strokeStyle = `rgba(210,240,255,${0.5 * (1 - k)})`;
      c.lineWidth = 0.004;
      c.beginPath(); c.ellipse(r.x, r.y, r.max * k + 0.005, (r.max * k + 0.005) * 0.85, 0, 0, Math.PI * 2); c.stroke();
    }
    // 睡蓮の葉
    for (const p of pads) {
      c.fillStyle = 'rgba(0,0,0,0.18)';
      c.beginPath(); c.arc(p.x + 0.006, p.y + 0.008, p.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3f8f4a';
      c.beginPath(); c.moveTo(p.x, p.y); c.arc(p.x, p.y, p.r, p.a + 0.35, p.a + Math.PI * 2 - 0.05); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(160,220,140,0.35)'; c.lineWidth = 0.002;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.cos(p.a + 3.3) * p.r * 0.8, p.y + Math.sin(p.a + 3.3) * p.r * 0.8); c.stroke();
      if (p.flower) {
        c.fillStyle = '#ffb3d1';
        for (let i = 0; i < 6; i++) { const a = i * 1.05 + time * 0.0002; c.beginPath(); c.arc(p.x + Math.cos(a) * 0.012, p.y + Math.sin(a) * 0.012, 0.009, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(p.x, p.y, 0.007, 0, Math.PI * 2); c.fill();
      }
    }
    // しぶき
    c.fillStyle = 'rgba(230,248,255,0.85)';
    for (const s of splashes) { const k = 1 - s.t / s.life; c.beginPath(); c.arc(s.x, s.y, 0.006 * k + 0.002, 0, Math.PI * 2); c.fill(); }

    // 岸
    c.fillStyle = '#c9b27a';
    c.beginPath(); c.moveTo(0, AH);
    for (let i = 0; i <= 20; i++) c.lineTo(i / 20, wb + Math.sin(i * 1.7) * 0.008 - 0.004);
    c.lineTo(1, AH); c.closePath(); c.fill();
    c.fillStyle = '#6fae4f';
    c.beginPath(); c.moveTo(0, AH);
    for (let i = 0; i <= 20; i++) c.lineTo(i / 20, wb + 0.03 + Math.sin(i * 2.3 + 1) * 0.01);
    c.lineTo(1, AH); c.closePath(); c.fill();
    c.strokeStyle = '#4f8f3a'; c.lineWidth = 0.004;
    for (let i = 0; i < 14; i++) {
      const x = i < 7 ? 0.01 + i * 0.022 : 0.86 + (i - 7) * 0.02, y = wb + 0.02;
      const sw = Math.sin(time * 0.0012 + i) * 0.01;
      c.beginPath(); c.moveTo(x, y + 0.03); c.quadraticCurveTo(x, y - 0.03, x + sw, y - 0.07 - (i % 3) * 0.015); c.stroke();
    }

    drawTackle(time);
    drawReelHand();
    if (hooked) drawTension();
    if (settings.preview && mode === 'hand' && video?.videoWidth) drawPreview();
    if (mode === 'hand' && screen === 'play' && !handSeen && inp.src !== 'touch') {
      c.fillStyle = 'rgba(15,13,43,0.55)'; c.fillRect(0, AH * 0.42, 1, 0.12);
      c.fillStyle = '#fff'; c.font = '900 0.045px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('✋ 画面の上に手をかざしてね', 0.5, AH * 0.42 + 0.06);
    }
  }

  function drawFish(f, time) {
    const c = ctx, L = f.len, Wd = L * 0.32;
    const hookedF = f === hooked;
    c.save();
    c.translate(f.x, f.y); c.rotate(f.ang);
    c.globalAlpha = f.alpha * (hookedF ? 0.95 : 0.7);
    const w = Math.sin(f.wig) * 0.25;
    // 影
    c.fillStyle = 'rgba(0,10,20,0.35)';
    c.beginPath(); c.ellipse(0.01, 0.012, L * 0.5, Wd * 0.5, 0, 0, Math.PI * 2); c.fill();
    // 尾
    c.fillStyle = f.sp.color;
    c.save(); c.translate(-L * 0.42, 0); c.rotate(w);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(-L * 0.25, -Wd * 0.55); c.lineTo(-L * 0.2, 0); c.lineTo(-L * 0.25, Wd * 0.55); c.closePath(); c.fill();
    c.restore();
    // 体（水中なので色を少し沈める）
    const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
    g.addColorStop(0, f.sp.color); g.addColorStop(0.5, shade(f.sp.color, -0.35)); g.addColorStop(1, f.sp.color);
    c.fillStyle = g;
    c.beginPath(); c.ellipse(0, 0, L * 0.5, Wd * 0.5, w * 0.15, 0, Math.PI * 2); c.fill();
    // 胸びれ
    c.fillStyle = shade(f.sp.color, 0.15);
    c.beginPath(); c.ellipse(L * 0.15, -Wd * 0.45, L * 0.1, Wd * 0.18, -0.6 + w, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(L * 0.15, Wd * 0.45, L * 0.1, Wd * 0.18, 0.6 - w, 0, Math.PI * 2); c.fill();
    if (f.sp.id === 'namazu' || f.sp.id === 'koi' || f.sp.id === 'gold') {
      c.strokeStyle = shade(f.sp.color, -0.3); c.lineWidth = 0.002;
      c.beginPath(); c.moveTo(L * 0.48, -Wd * 0.15); c.quadraticCurveTo(L * 0.6, -Wd * 0.5, L * 0.55, -Wd * 0.8); c.stroke();
      c.beginPath(); c.moveTo(L * 0.48, Wd * 0.15); c.quadraticCurveTo(L * 0.6, Wd * 0.5, L * 0.55, Wd * 0.8); c.stroke();
    }
    if (f.sp.id === 'gold') {
      c.globalAlpha = 0.4 + Math.sin(time * 0.006) * 0.3;
      c.fillStyle = '#fff6c0';
      c.beginPath(); c.ellipse(L * 0.1, 0, L * 0.12, Wd * 0.12, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.round(clamp(k < 0 ? v * (1 + k) : v + (255 - v) * k, 0, 255));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  function drawTackle(time) {
    const c = ctx;
    const B = rodBase();
    // 竿（魚が掛かると糸の張りに応じて魚の方へしなる）
    const T0 = hooked ? clamp(hooked.T, 0, 1.2) : 0;
    const lx = lure.x - tip.x, ly = lure.y - tip.y, ll = Math.hypot(lx, ly) || 1;
    const bend = T0 * 0.07;
    const cx = (B.x + tip.x) / 2 + (lx / ll) * bend, cy = (B.y + tip.y) / 2 + (ly / ll) * bend;
    const tx = tip.x + (lx / ll) * bend * 1.2, ty = tip.y + (ly / ll) * bend * 1.2;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 0.016;
    c.beginPath(); c.moveTo(B.x + 0.012, B.y + 0.015); c.quadraticCurveTo(cx + 0.012, cy + 0.015, tx + 0.012, ty + 0.015); c.stroke();
    const rg = c.createLinearGradient(B.x, B.y, tx, ty);
    rg.addColorStop(0, '#5a3a1e'); rg.addColorStop(1, '#c9945a');
    c.strokeStyle = rg; c.lineWidth = 0.014;
    c.beginPath(); c.moveTo(B.x, B.y); c.quadraticCurveTo(cx, cy, tx, ty); c.stroke();
    c.lineWidth = 0.007;
    c.beginPath(); c.moveTo(B.x + (cx - B.x) * 1.6, B.y + (cy - B.y) * 1.6); c.lineTo(tx, ty); c.stroke();
    // リール（回した分だけハンドルが回る）
    const rx = B.x + (tip.x - B.x) * 0.26, ry = B.y + (tip.y - B.y) * 0.26;
    c.strokeStyle = '#2a2a2a'; c.lineWidth = 0.004;
    c.fillStyle = '#d8d8e0'; c.beginPath(); c.arc(rx, ry, 0.028, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#9a9aa8'; c.beginPath(); c.arc(rx, ry, 0.014, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(rx, ry); c.rotate(-(reelAngle += reel.sign * 0.016));
    c.lineWidth = 0.006; c.beginPath(); c.moveTo(0, 0); c.lineTo(0.04, 0); c.stroke();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0.04, 0, 0.01, 0, Math.PI * 2); c.fill(); c.stroke();
    c.restore();

    // 糸
    const T = hooked ? hooked.T : 0;
    c.strokeStyle = hooked ? `rgba(255,${Math.round(255 - clamp(T, 0, 1) * 200)},${Math.round(255 - clamp(T, 0, 1) * 220)},0.9)` : 'rgba(255,255,255,0.75)';
    c.lineWidth = hooked ? 0.002 + clamp(T, 0, 1.2) * 0.002 : 0.0018;
    const mx = (tx + lure.x) / 2, my = (ty + lure.y) / 2;
    const sag = hooked ? Math.max(0, 0.04 - T * 0.06) : phase === 'wait' ? 0.03 : 0.01;
    c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(mx + sag, my + sag, lure.x, lure.y - lure.z); c.stroke();

    // ウキ
    if (phase !== 'fight' && phase !== 'result') {
      const bob = phase === 'wait' ? Math.sin(time * 0.003) * 0.002 : 0;
      const sink = lure.dip;
      const r = 0.016 * (1 + lure.z * 3) * (1 - sink * 0.55);
      const x = lure.x, y = lure.y - lure.z + bob;
      if (lure.z > 0) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(lure.x + 0.01, lure.y + 0.012, 0.012, 0, Math.PI * 2); c.fill(); }
      c.globalAlpha = 1 - sink * 0.6;
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ff4b4b'; c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.fill();
      c.fillStyle = '#222'; c.beginPath(); c.arc(x, y, r * 0.25, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    }
    // 竿の手の位置（認識できているかの目安。小さな点だけ）
    if (inp.present && inp.src === 'hand') {
      c.fillStyle = 'rgba(255,210,63,0.45)';
      c.beginPath(); c.arc(inp.x, inp.y, 0.012, 0, Math.PI * 2); c.fill();
    }
  }
  let reelAngle = 0;

  // リールを回す手の位置（両手のとき）
  function drawReelHand() {
    if (!rin.present) return;
    const c = ctx;
    c.fillStyle = 'rgba(94,200,230,0.45)';
    c.beginPath(); c.arc(rin.x, rin.y, 0.012, 0, Math.PI * 2); c.fill();
  }

  function drawTension() {
    const c = ctx, f = hooked;
    const x = 0.93, y0 = 0.16, h = Math.min(0.5, AH * 0.4);
    c.fillStyle = 'rgba(15,13,43,0.6)';
    c.beginPath(); c.roundRect(x - 0.025, y0 - 0.02, 0.05, h + 0.04, 0.02); c.fill();
    const g = c.createLinearGradient(0, y0 + h, 0, y0);
    g.addColorStop(0, '#5ef0b0'); g.addColorStop(0.65, '#ffd23f'); g.addColorStop(0.85, '#ff5d5d');
    const k = clamp(f.T, 0, 1.05);
    c.fillStyle = g; c.fillRect(x - 0.012, y0 + h * (1 - k / 1.05), 0.024, (h * k) / 1.05);
    c.strokeStyle = '#fff'; c.lineWidth = 0.003;
    c.beginPath(); c.moveTo(x - 0.02, y0 + h * (1 - 1 / 1.05)); c.lineTo(x + 0.02, y0 + h * (1 - 1 / 1.05)); c.stroke();
    c.fillStyle = '#fff'; c.font = '900 0.03px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top';
    c.fillText('糸', x, y0 + h + 0.03);
    c.font = '900 0.026px sans-serif';
    c.fillText(`${Math.max(0, f.d * 20).toFixed(0)}m`, x, y0 + h + 0.075);
    // かかっている魚の目印
    c.strokeStyle = `rgba(255,210,63,${0.5 + Math.sin(performance.now() * 0.01) * 0.3})`; c.lineWidth = 0.004;
    c.beginPath(); c.arc(f.x, f.y, f.len * 0.7 + 0.02, 0, Math.PI * 2); c.stroke();
    // 魚の体力
    c.fillStyle = 'rgba(15,13,43,0.6)'; c.beginPath(); c.roundRect(0.05, 0.13, 0.3, 0.03, 0.015); c.fill();
    c.fillStyle = '#ff9ecb'; c.beginPath(); c.roundRect(0.055, 0.135, 0.29 * f.stam, 0.02, 0.01); c.fill();
    if (f.run && f.T > 0.75) {
      c.fillStyle = '#fff'; c.font = '900 0.04px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(f.phi > 0 ? '← 竿を左へ倒せ！' : '竿を右へ倒せ！ →', 0.5, AH * 0.36);
    }
  }

  function drawPreview() {
    const c = ctx;
    const vw = video.videoWidth, vh = video.videoHeight;
    const pw = 0.26, ph = (pw * vh) / vw, px = 0.03, py = 0.13;
    c.save();
    c.globalAlpha = 0.85;
    c.beginPath(); c.roundRect(px, py, pw, ph, 0.015); c.clip();
    c.translate(px, py);
    if (!settings.flipX) { c.translate(pw, 0); c.scale(-1, 1); }
    if (settings.flipY) { c.translate(0, ph); c.scale(1, -1); }
    c.drawImage(video, 0, 0, pw, ph);
    for (const { l, role } of lastHands) {
      c.strokeStyle = role === 'rod' ? '#ffd23f' : '#5ec8e6'; c.lineWidth = 0.003;
      c.beginPath();
      for (const [a, b] of HAND_LINKS) { c.moveTo(l[a].x * pw, l[a].y * ph); c.lineTo(l[b].x * pw, l[b].y * ph); }
      c.stroke();
    }
    c.restore();
    c.strokeStyle = handSeen ? '#5ef0b0' : 'rgba(255,255,255,0.4)'; c.lineWidth = 0.004;
    c.beginPath(); c.roundRect(px, py, pw, ph, 0.015); c.stroke();
  }

  // ---------- ループ ----------
  let last = 0, lostT = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (tracker && !ptr) {
      try {
        const r = tracker.detect(now);
        if (r) {
          if (r.hands.length) { onHands(r.hands, now / 1000); lostT = 0; handSeen = true; }
          else { lostT += 1; if (lostT > 4) { if (inp.src === 'hand') inp.present = false; rin.present = false; lastHands = []; handSeen = false; } }
        }
      } catch (e) { console.warn(e); }
    }
    if (screen === 'play' && !panel) step(dt);
    else updFish(dt);
    for (const r of ripples) r.t += dt;
    ripples = ripples.filter((r) => r.t < r.life);
    for (const s of splashes) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    splashes = splashes.filter((s) => s.t < s.life);
    draw(now);
    raf = requestAnimationFrame(loop);
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    AH = H / W;
  }

  async function startHand() {
    initSound();
    screen = 'loading'; loadErr = ''; loadMsg = '準備中…';
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('このブラウザはカメラに対応していません');
      tracker = await createHandTracker(video, (m) => (loadMsg = m));
      mode = 'hand';
      screen = 'play';
      initPond();
      say('手を奥へサッと振ってキャスト！', 3);
    } catch (e) {
      console.warn(e);
      loadErr = e?.name === 'NotAllowedError' ? 'カメラの使用が許可されませんでした。ブラウザの設定でカメラを許可してください。'
        : `手の認識を始められませんでした（${e?.message || e}）。初回はネット接続が必要です。`;
    }
  }
  function startTouch() {
    initSound();
    mode = 'touch'; screen = 'play';
    initPond();
    say('上へフリックしてキャスト！', 3);
  }
  function toMenu() {
    tracker?.stop(); tracker = null; handSeen = false; lastHands = []; inp.present = false; rin.present = false;
    screen = 'menu'; result = null; panel = '';
  }

  const hints = {
    hand: {
      ready: '手を左右に動かして竿の向きを決め、奥へサッと振ってキャスト',
      fly: '',
      wait: 'ウキが沈んだら竿の手を手前へサッと引く ／ 小さく動かすと誘い・くるくるで回収',
      fight: 'リールの手（右手）をくるくる回して巻く。ゲージが赤なら止めて、竿を魚と反対へ向ける',
      result: '手を奥へ振るか、タップで次へ',
    },
    touch: {
      ready: '指を左右に動かして竿の向きを決め、上へフリックでキャスト',
      fly: '',
      wait: 'ウキが沈んだらタップ！ ／ 指でくるくるで回収',
      fight: '指でくるくる円を描いて巻く（2本目の指で回してもOK）。ゲージが赤なら止めて、竿を魚と反対へ向ける',
      result: 'タップで次へ',
    },
  };

  // 自動テスト用（URL に ?debug を付けたときだけ）
  if (location.search.includes('debug')) window.__fishing = { get biter() { return biter; }, get hooked() { return hooked; }, get phase() { return phase; }, get reel() { return reel; }, onHands, rin, inp };

  onMount(() => {
    ctx = canvas.getContext('2d');
    const ro = new ResizeObserver(() => { resize(); if (!pads.length) initPond(); });
    ro.observe(stage);
    resize();
    initPond();
    last = performance.now();
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); tracker?.stop(); tracker = null; };
  });

  const caught = $derived(SPECIES.filter((s) => dex.fish[s.id]?.n).length);
</script>

<div class="game" style="--accent:{game.color}">
  <div class="topbar">
    <a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>
    <ShareButton {game} />
    <div class="score">
      <span class="pill">釣果 <b>{dex.count}</b></span>
      <span class="pill"><b>{dex.total}</b> pt</span>
    </div>
    <button class="btn btn--icon" aria-label="図鑑" onclick={() => (panel = panel === 'dex' ? '' : 'dex')}>📖</button>
    <button class="btn btn--icon" aria-label="設定" onclick={() => (panel = panel === 'settings' ? '' : 'settings')}>⚙️</button>
  </div>

  <div class="stage" bind:this={stage}>
    <canvas bind:this={canvas} {onpointerdown} {onpointermove} {onpointerup} onpointercancel={onpointerup}></canvas>
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={video} playsinline muted class="cam"></video>

    {#if toast}<div class="toast">{toast}</div>{/if}

    {#if screen === 'menu'}
      <div class="overlay">
        <div class="card">
          <h2>🎣 てのひら釣り堀</h2>
          <p class="lead">スマホを机に<b>画面を上にして平らに</b>置き、画面の上 20〜30cm に手をかざして釣ろう。</p>
          <ol class="how">
            <li><b>キャスト</b>：手を奥へサッと振る</li>
            <li><b>アワセ</b>：ウキがグッと沈んだら手前へサッと引く</li>
            <li><b>リール</b>：手をくるくる回す。糸が赤いときは止めて、魚と反対へ手を倒す</li>
          </ol>
          <p class="lead">両手をかざせば<b>左手で竿・右手でリール</b>。片手だけなら同じ手で回して巻けます。</p>
          <button class="btn big" onclick={startHand}>✋ 手で遊ぶ（カメラ）</button>
          <button class="btn ghost" onclick={startTouch}>👆 指で遊ぶ</button>
          <p class="note">カメラ映像は端末の中だけで処理し、保存も送信もしません。初回は手の認識データ（約20MB）をダウンロードします。</p>
        </div>
      </div>
    {:else if screen === 'loading'}
      <div class="overlay">
        <div class="card">
          {#if loadErr}
            <p>{loadErr}</p>
            <button class="btn" onclick={startHand}>もう一度</button>
            <button class="btn ghost" onclick={startTouch}>👆 指で遊ぶ</button>
          {:else}
            <div class="spinner"></div>
            <p>{loadMsg}</p>
          {/if}
        </div>
      </div>
    {/if}

    {#if result}
      <div class="overlay">
        <div class="card result">
          {#if result.isNew}<span class="tag">NEW!</span>{:else if result.isRecord}<span class="tag">記録更新!</span>{/if}
          <div class="fishicon" style="--c:{result.sp.color}">🐟</div>
          <h2>{result.sp.name}</h2>
          <p class="size"><b>{result.size.toFixed(1)}</b> cm</p>
          <p>+{result.points} pt</p>
          <button class="btn" onclick={closeResult}>つぎへ</button>
        </div>
      </div>
    {/if}

    {#if panel === 'dex'}
      <div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && (panel = '')}>
        <div class="card">
          <h2>📖 図鑑 {caught}/{SPECIES.length}</h2>
          <ul class="dex">
            {#each SPECIES as s (s.id)}
              {@const r = dex.fish[s.id]}
              <li class:unknown={!r}>
                <span class="dot" style="background:{r ? s.color : 'var(--line)'}"></span>
                <span class="nm">{r ? s.name : '？？？'}</span>
                <span class="st">{r ? `${r.n}匹 ／ 最大 ${r.max.toFixed(1)}cm` : ''}</span>
              </li>
            {/each}
          </ul>
          <button class="btn" onclick={() => (panel = '')}>とじる</button>
        </div>
      </div>
    {:else if panel === 'settings'}
      <div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && (panel = '')}>
        <div class="card">
          <h2>⚙️ 手の認識</h2>
          <label class="row"><input type="checkbox" bind:checked={settings.preview} onchange={saveSettings} /> カメラ映像を表示</label>
          <label class="row"><input type="checkbox" bind:checked={settings.flipX} onchange={saveSettings} /> 左右を反転（手と竿先が逆に動くとき）</label>
          <label class="row"><input type="checkbox" bind:checked={settings.flipY} onchange={saveSettings} /> 上下を反転（スマホを逆向きに置いたとき）</label>
          <label class="row"><input type="checkbox" bind:checked={settings.lefty} onchange={saveSettings} /> 左利き（右手で竿・左手でリール）</label>
          <label class="row col">感度（手の小さな動きで大きく動く） {settings.gain.toFixed(1)}
            <input type="range" min="1" max="2.5" step="0.1" bind:value={settings.gain} onchange={saveSettings} />
          </label>
          {#if screen === 'play'}<button class="btn ghost" onclick={toMenu}>はじめの画面へ</button>{/if}
          <button class="btn" onclick={() => (panel = '')}>とじる</button>
        </div>
      </div>
    {/if}
  </div>
  <p class="hint">{screen === 'play' ? hints[mode][phase] : '池をのぞきこむように遊ぶ釣りゲーム'}</p>
</div>

<style>
  .game {
    --on-accent: #0f0d2b;
    display: flex; flex-direction: column; gap: var(--s-3);
    height: calc(100dvh - var(--safe-t) - var(--safe-b) - var(--s-4) - var(--s-5));
    touch-action: none; user-select: none; -webkit-user-select: none;
  }
  .topbar { gap: var(--s-2); }
  .score { display: flex; gap: var(--s-2); flex: 1; justify-content: center; }
  .score b { font-weight: 900; }
  .stage { position: relative; flex: 1; min-height: 0; border-radius: var(--r-md); overflow: hidden; box-shadow: var(--lift), 0 0 0 3px var(--line); }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .cam { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .toast {
    position: absolute; top: var(--s-4); left: 50%; transform: translateX(-50%);
    background: rgba(15, 13, 43, .85); padding: var(--s-2) var(--s-4); border-radius: var(--r-pill);
    font-weight: 900; white-space: nowrap; pointer-events: none; max-width: 92%; overflow: hidden; text-overflow: ellipsis;
  }
  .overlay {
    position: absolute; inset: 0; display: grid; place-items: center; padding: var(--s-4);
    background: rgba(15, 13, 43, .55); overflow: auto;
  }
  .card {
    background: var(--surface); border-radius: var(--r-lg); padding: var(--s-5); max-width: 380px; width: 100%;
    display: flex; flex-direction: column; gap: var(--s-3); box-shadow: var(--lift), 0 0 0 3px var(--line);
  }
  .card h2 { font-size: var(--fs-lg); font-weight: 900; text-align: center; }
  .lead { font-size: var(--fs-sm); }
  .how { font-size: var(--fs-sm); color: var(--text-dim); padding-left: 1.2em; display: grid; gap: var(--s-1); }
  .how b { color: var(--text); }
  .note { font-size: var(--fs-xs); color: var(--text-dim); }
  .big { font-size: var(--fs-md); }
  .ghost { background: var(--surface-2); color: var(--text); }
  .spinner { width: 40px; height: 40px; margin: 0 auto; border-radius: 50%; border: 4px solid var(--line); border-top-color: var(--accent); animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .card > p { text-align: center; }
  .result { align-items: center; text-align: center; }
  .result .size b { font-size: var(--fs-score); font-weight: 900; color: var(--accent); }
  .tag { background: var(--danger); color: #fff; font-weight: 900; padding: 2px var(--s-3); border-radius: var(--r-pill); font-size: var(--fs-sm); }
  .fishicon { font-size: 64px; filter: drop-shadow(0 0 12px var(--c)); }
  .dex { list-style: none; display: grid; gap: var(--s-2); }
  .dex li { display: flex; align-items: center; gap: var(--s-2); }
  .dex .dot { width: 14px; height: 14px; border-radius: 50%; flex: none; }
  .dex .nm { font-weight: 900; }
  .dex .st { margin-left: auto; font-size: var(--fs-sm); color: var(--text-dim); }
  .dex .unknown .nm { color: var(--text-dim); }
  .row { display: flex; align-items: center; gap: var(--s-2); font-size: var(--fs-sm); }
  .row.col { flex-direction: column; align-items: stretch; }
  .row input[type='checkbox'] { width: 22px; height: 22px; accent-color: var(--accent); }
  .hint { text-align: center; color: var(--text-dim); font-size: var(--fs-sm); min-height: 2.6em; }
</style>
