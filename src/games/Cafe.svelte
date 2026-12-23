<script>
  import ShareButton from '../ShareButton.svelte';
  import { onMount } from 'svelte';
  import * as G from './cafe/engine.js';
  import Cup from './cafe/Cup.svelte';
  import { recipe, NOTE, demoState } from './cafe/recipes.js';
  import { createScene, makeIcons } from './cafe/scene3d.js';
  import { ICONS } from './cafe/icons.svelte.js';
  import Person from './cafe/Person.svelte';
  import { makeLook, seeded, STAFF_LOOK } from './cafe/people.js';
  import { createAudio } from './cafe/audio.js';
  import { pwa } from '../pwa.svelte.js';
  import { countPlay } from '../stats.js';

  let { game } = $props();

  let S = $state(G.newState());
  let saved = null;
  let started = $state(false);
  let saveInfo = $state(null);
  let resetArm = $state(false);
  let paused = $state(false);
  let shopOpen = $state(false);
  let news = $state(null); // 買った物の使い方カード
  let toast = $state(''), toastT;
  let fx = $state([]); // お客さんの上に浮かぶ「+¥520」など
  let pop = $state({}); // 仕上がったときのぴょこん
  let now = $state(0), lastAct = 0;
  let muted = $state(false);
  let root, stageEl = $state(), canvas = $state();
  let scene = $state.raw(null);
  let frame = $state(0);
  const audio = createAudio();
  muted = audio.muted;
  let bgmOn = $state(audio.bgm);
  let hidden = $state(false);
  // BGM はお店にいる間ずっと（タイトル画面と、アプリを閉じている間は止める）
  $effect(() => { audio.music(started && !hidden); });

  let book = $state(null); // 作り方の画面（開いているメニュー）
  const running = $derived(started && !paused && !shopOpen && !news && !book && S.phase === 'open');

  // ---------- 表示用 ----------
  const lay = $derived(G.layout(S));
  const cap = $derived(G.slotCap(S));
  const nSeats = $derived(G.seats(S));
  const shop = $derived(G.shopList(S));
  const shopAll = $derived(G.shopPreview(S));
  const canBuy = $derived(shop.some((x) => S.coins >= x.price));
  const total = G.SHOP.filter((x) => !x.max).length;
  const menu = $derived(G.menuOf(S));
  // 作り方: まだ見ていないメニューがあれば、営業の前に開く（見ている間は時間が止まる）
  const unseen = $derived(menu.filter((k) => !S.seen.includes(k)));
  $effect(() => {
    if (started && !book && !paused && !shopOpen && !news && S.phase === 'open' && unseen.length) openBook(unseen[0]);
  });
  function openBook(k) { book = k || book || menu[0]; setStep(0); markSeen(book); }
  function pickBook(k) { book = k; setStep(0); markSeen(k); }
  function goStep(d) { const n = recipe(S, book).length; setStep((bstep + d + n) % n); }
  // 作り方を見せるお店（その手順の手前まで進めた、見せるだけの状態）
  const demoLook = makeLook(seeded(7));
  let demoS = $state.raw(null);
  function setStep(n) { bstep = n; bT = 0; demoS = book ? demoState($state.snapshot(S), book, n, demoLook) : null; }
  function closeBook() {
    const k = menu.find((x) => !S.seen.includes(x));
    if (k) { pickBook(k); return; }
    book = null; demoF = null; demoS = null; audio.unlock(); lastAct = now;
  }
  // 作り方の指: いまの手順の操作を、お店の上で見せる
  let bstep = $state(0), bT = 0, demoF = $state(null);
  function placeDemo(dt) {
    const steps = recipe(S, book), st = steps[Math.min(bstep, steps.length - 1)];
    if ((bT += dt) > (st?.a?.[2] ? 3.6 : 3.0)) setStep((bstep + 1) % steps.length);
    const a = st?.a;
    if (!a || !scene || !root) { demoF = null; return; }
    const p1 = scene.project('src:' + a[0]) || scene.project('drop:' + a[0]);
    const p2 = a[1] ? scene.project('drop:' + a[1]) || scene.project('src:' + a[1]) : p1;
    if (!p1 || !p2) { demoF = null; return; }
    const r0 = root.getBoundingClientRect(), r1 = stageEl.getBoundingClientRect();
    const ox = r1.left - r0.left, oy = r1.top - r0.top;
    demoF = { x1: p1.x + ox, y1: p1.y + oy, x2: p2.x + ox, y2: p2.y + oy, hold: !!a[2], tap: !a[1], key: book + bstep };
  }
  function markSeen(k) { if (k && !S.seen.includes(k)) { S.seen.push(k); save(); } }
  const STAFF = [
    { id: 'hall', name: 'ホール', busy: () => S.fly.length > 0 },
    { id: 'dripStaff', name: 'ドリップ', busy: () => !!S.staff.drip || (G.machIds(S).some((m) => S.st[m].busy > 0) && G.lv(S, 'dripStaff') > 0) },
    { id: 'patissier', name: 'パティシエ', busy: () => S.st.oven.busy > 0 },
  ];
  const staff = $derived(STAFF.filter((x) => G.lv(S, x.id) > 0));

  const goal = $derived.by(() => {
    const next = [...shop].filter((x) => !x.max).sort((a, b) => a.price - b.price)[0] || shop[0];
    if (!next) return { text: '全部そろった！ のんびり営業しよう' };
    return { item: next, text: `${next.icon} ${G.itemName(next, next.lv + 1)}`, p: Math.min(1, S.coins / next.price) };
  });

  const yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
  const sky = $derived.by(() => {
    const p = G.dayProgress(S);
    if (p < 0.15) return 'linear-gradient(#ffd9a8, #ffefd6)';
    if (p < 0.7) return 'linear-gradient(#9fd4ff, #dff1ff)';
    if (p < 0.88) return 'linear-gradient(#ff9e6b, #ffd3a1)';
    return 'linear-gradient(#3b3f78, #8a6a9c)';
  });
  function orderView(c) {
    const got = [...c.got], com = [...c.coming];
    return c.order.map((k) => {
      let i = got.indexOf(k);
      if (i >= 0) { got.splice(i, 1); return { k, s: 'got' }; }
      i = com.indexOf(k);
      if (i >= 0) { com.splice(i, 1); return { k, s: 'coming' }; }
      return { k, s: '' };
    });
  }
  const lookOf = (c) => c.look || makeLook(seeded(c.id));
  const moodOf = (c) => {
    if (c.mood === 'angry') return 'angry';
    if (c.mood) return 'happy';
    const r = c.pat / c.patMax;
    return r > 0.5 ? 'ok' : r > 0.25 ? 'meh' : 'bad';
  };
  const patColor = (r) => (r > 0.5 ? '#5ccf7a' : r > 0.25 ? '#ffc43d' : '#ff5d5d');
  const prog = (o, k, total) => (o[k] > 0 ? 1 - o[k] / total : null);

  // ---------- ドラッグ ----------
  // 指ごとのドラッグ（左右の親指で2つまで同時に持てる）: { src, x, y, sx, sy, moved, over, pouring, id }
  let drags = $state([]);
  const dragOf = (id) => drags.find((d) => d.id === id);
  let pourMsgAt = 0;
  // ドラッグ中、置ける場所を光らせる
  const can = (tgt) => drags.some((d) => d.moved && G.check(S, d.src, tgt).ok);
  const isOver = (tgt) => drags.some((d) => d.over === tgt);
  function down(e, src) {
    if (!running || e.button > 0 || dragOf(e.pointerId) || drags.length >= 2) return;
    if (drags.some((d) => d.src === src)) return; // もう片方の指が持っている物は持てない
    audio.unlock();
    e.preventDefault();
    if (!G.canDrag(S, src)) { idleTip(src); return; }
    drags.push({ src, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, over: null, pouring: false, id: e.pointerId });
    if (src === 'kettle') S.dragKettle = true;
  }
  // 指の下の置き場所（重なっていたら、置ける方を優先）
  function targetAt(drag, x, y) {
    if (!scene) return null;
    const l = local(x, y);
    const ids = scene.zoneAt(l.x, l.y, drag.src);
    const hit = ids.find((id) => G.check(S, drag.src, id).ok || (drag.src === 'kettle' && (id === 'dripper' || id === 'server')));
    // サーバーで注ぐときは判定を広めに: 近くの注げるカップ・グラスへ。注いでいる間は少し離れても外れない
    if (G.isSrv(drag.src) && !(hit && !hit.startsWith('slot:'))) {
      const dist = (id) => { const p = scene.project('drop:' + id); return p ? Math.hypot(p.x - l.x, p.y - l.y) : Infinity; };
      const keep = drag.over?.startsWith('slot:') && G.check(S, drag.src, drag.over).ok ? drag.over : null;
      if (ids.some((id) => id.startsWith('slot:'))) return hit || ids[0]; // 器の真上なら、その器（となりへ吸いつかない）
      if (keep && G.srvOf(S, drag.src).cupT > 0.3 && dist(keep) < 100) return keep; // 注ぎはじめていたら、少し離れても外れない
      // 注ぎ終わった直後は、少し動かすまでとなりへ吸いつかない
      if (drag.doneAt && Math.hypot(drag.x - drag.doneAt[0], drag.y - drag.doneAt[1]) < 40) return hit || ids[0] || null;
      drag.doneAt = null;
      let best = null, bd = 85;
      for (const i of G.slotIdxs(S)) {
        const id = 'slot:' + i;
        if (!G.check(S, drag.src, id).ok) continue;
        const dd = dist(id);
        if (dd < bd) { bd = dd; best = id; }
      }
      if (best) return best;
    }
    return hit || ids[0] || null;
  }
  function local(x, y) {
    const r = stageEl.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  }
  function stageDown(e) {
    if (!scene || !running) return;
    const l = local(e.clientX, e.clientY);
    const src = scene.pick(l.x, l.y);
    if (!src) return;
    if (src.startsWith('slot:') && !S.slots[+src.slice(5)]) return;
    stageEl.setPointerCapture?.(e.pointerId);
    down(e, src);
  }
  function move(e) {
    const drag = dragOf(e.pointerId);
    if (!drag) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.moved && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 6) drag.moved = true;
    drag.over = drag.moved ? targetAt(drag, drag.x, drag.y) : null;
  }
  function up(e) {
    const drag = dragOf(e.pointerId);
    if (!drag) return;
    const { src, over, moved, dumped, laid } = drag;
    drags = drags.filter((d) => d !== drag);
    S.dragKettle = drags.some((d) => d.src === 'kettle');
    if (G.isSrv(src)) G.srvOf(S, src).cupT = 0;
    lastAct = now;
    if (!moved) {
      // カップ・グラスはタップするだけで、受け渡し台の空いている所へ順に置ける
      if (src === 'cups' || src === 'glasses' || src === 'ice') {
        const r = G.drop(S, src, 'slots', emit);
        if (!r.ok && r.msg) { say(r.msg); audio.play('no'); }
        return;
      }
      // 作業台のできあがった物はタップで受け渡し台へ
      if (src.startsWith('slot:') && G.isWorkI(+src.slice(5))) {
        const r = G.drop(S, src, 'counter', emit);
        if (!r.ok && r.msg) { say(r.msg); audio.play('no'); }
        return;
      }
      idleTip(src); return;
    }
    if (over && G.isHold(src, over)) { const c = G.check(S, src, over); if (!c.ok && c.msg) { say(c.msg); audio.play('no'); } return; }
    if (!over || (dumped && over === 'trash') || (laid && over.startsWith('slot:'))) return;
    const r = G.drop(S, src, over, emit);
    if (!r.ok && r.msg) { say(r.msg); audio.play('no'); }
  }
  function idleTip(src) {
    const msg = {
      kettle: S.st.kettle.heat ? 'お湯を沸かしているところ' : 'ケトルを持ってドリッパーの上へ。持っている間お湯が注がれる',
      dose: '豆をグラインダーへ入れると粉ができる',
      server: S.st.dripper.at === 'server' ? 'ドリッパーをどけてから' : 'サーバーを空のカップの上へ持っていくと注げる',
      shotOut: 'まだ抽出していないよ', shotOut2: 'まだ抽出していないよ', shotOut3: 'まだ抽出していないよ', shotOut4: 'まだ抽出していないよ',
      pitcher: 'ミルクをスチームノズルへドラッグして泡立てよう', pitcher2: 'ミルクをスチームノズルへドラッグして泡立てよう',
      case: 'オーブンでケーキを焼こう',
      dripper: 'ドリップ中は動かせないよ',
    }[src] || (G.isSrv(src) ? (G.srvAt(S, src) ? 'いま抽出中' : '空っぽだよ') : '') || `${G.LABEL[src] || 'カップ'}をドラッグして運ぼう`;
    say(msg);
  }
  // 台の下の文字・進み具合
  function labelOf(id) {
    const st = S.st;
    if (G.isSrv(id)) { const s = G.srvOf(S, id); const m = G.srvAt(S, id); if (m && S.st[m].busy) return '抽出中'; return s.n ? `×${s.n}` : G.has(S, 'machine') ? '空' : 'サーバー'; }
    if (id === 'case') return `ケーキ ×${st.case.n}`;
    if (G.isMach(id)) return 'コーヒーマシン';
    if (id === 'rack') return lay.row1.length > 3 ? '' : 'サーバー置き';
    if (id === 'stand') return 'ドリッパー';
    if (id === 'stove') return 'ケトル';
    if (id === 'wand' || id === 'wand2') return 'スチーム';
    if (id === 'espresso') return 'エスプレッソ';
    return G.LABEL[id];
  }
  const AUTO = { grinder: 'grinder', machine: 'dripStaff', espresso: 'autoEsp', wand: 'steamer', wand2: 'steamer', oven: 'patissier' };
  const autoOf = (id) => AUTO[id] && G.has(S, AUTO[id]);
  function barOf(id) {
    const st = S.st;
    if (id === 'grinder') return prog(st.grinder, 'busy', G.T.grind);
    if (id === 'server') { const d = st.dripper; return d.at === 'server' && d.step === 'bloom' ? 1 - d.t / G.T.bloom : d.at === 'server' && d.step === 'drip' ? 1 - d.t / G.T.drip : null; }
    if (id === 'stove') return prog(st.kettle, 'heat', G.T.kettleHeat);
    if (G.isMach(id)) return prog(st[id], 'busy', G.T.machine);
    if (id === 'espresso') return prog(st.espresso, 'busy', G.T.esp);
    if (id === 'wand' || id === 'wand2') return prog(st[id === 'wand' ? 'pitcher' : 'pitcher2'], 'busy', G.T.steam);
    if (id === 'oven') return prog(st.oven, 'busy', G.T.oven);
    return null;
  }
  const pr = (k) => (frame, scene?.project(k)); // 3D の位置を画面の位置に（毎フレーム追う）
  const cntOf = () => [
  ].filter(Boolean);

  // ---------- 操作の結果 ----------
  function say(msg) {
    toast = msg; clearTimeout(toastT);
    toastT = setTimeout(() => (toast = ''), 1800);
  }
  function emit(e, x) {
    if (e === 'pay') {
      const c = S.cust.find((c) => c.id === x.cid);
      addFx(x.cid, `+${yen(x.amount)}`, x.tip > 0 ? 'tip' : '');
      audio.play('pay');
      return;
    }
    if (e === 'open') { say('開店！ いらっしゃいませ'); audio.play('arrive'); return; }
    if (e === 'group') { say(`${x}人組のお客さん！`); audio.play('arrive'); return; }
    if (e === 'big') { say('たくさん注文するお客さん！ ていねいに出すとチップが多い'); return; }
    if (e === 'peak') { say(`${x.name}のピーク！ ${G.ITEM_NAME[x.k]}の注文が多くなりそう`); return; }
    if (e === 'angry') addFx(x, '帰っちゃった…', 'bad');
    if (e === 'done' || e === 'brew') pop = { ...pop, [x]: (pop[x] || 0) + 1 };
    if (e === 'close') save();
    audio.play(e === 'staffServe' ? 'give' : e);
  }
  let fxId = 0;
  function addFx(cid, text, kind) {
    const id = ++fxId;
    fx = [...fx, { id, cid, text, kind }];
    setTimeout(() => (fx = fx.filter((f) => f.id !== id)), 1300);
  }
  function doBuy(it) {
    audio.unlock();
    const r = G.buy(S, it.id, emit);
    if (!r.ok) { if (r.msg) say(r.msg); return; }
    save();
    if (it.cat === 'メニュー') { shopOpen = false; } // 新メニューは、営業にもどるときに作り方を開く
    else if (it.how) { news = it; shopOpen = false; }
    else say(`${STAFF_LOOK[it.id] ? '' : it.icon + ' '}${G.itemName(it, G.lv(S, it.id))} を入れた！`);
  }
  function nextDay() { G.nextDay(S); save(); }

  // ---------- 保存 ----------
  function save() {
    if (!started) return;
    try { const s = $state.snapshot(S); delete s.dragKettle; localStorage.setItem(G.SAVE_KEY, JSON.stringify(s)); } catch {}
  }
  function start(reset) {
    audio.unlock();
    if (reset || !saved) { S = G.newState(); try { localStorage.removeItem(G.SAVE_KEY); } catch {} }
    else S = G.fixState(saved);
    started = true; paused = false; lastAct = now;
    save();
    countPlay(game);
  }
  function setMute(m) { muted = m; audio.setMuted(m); }

  onMount(() => {
    window.__cafeAdv = () => { const a = running ? G.advise(S) : null; return a && a.to === 'slots' ? { ...a, to: 'slot:' + G.freeSpot(S) } : a && a.to === 'counter' ? { ...a, to: 'slot:' + G.freeSpot(S, true) } : a; }; // 自動テスト用
    window.__cafeSlots = () => [...S.slots];
    window.__cafeInfo = () => scene?.info();
    window.__cafeDrag = () => { const drag = drags[0]; return drag && { ...drag, cupT: G.isSrv(drag.src) ? G.srvOf(S, drag.src).cupT : 0, slots: [...S.slots] }; };
    window.__cafeS = () => $state.snapshot(S);
    window.__cafeTarget = (x, y) => { const drag = drags[0]; return drag ? { t: targetAt(drag, x, y), src: drag.src, cap, l: local(x, y), p0: scene.project('drop:slot:0'), ok0: G.check(S, drag.src, 'slot:0'), doneAt: drag.doneAt, over: drag.over } : null; };
    window.__cafeAt = (k) => { const p = scene?.project(k), r = stageEl?.getBoundingClientRect(); return p && r ? [r.left + p.x, r.top + p.y] : null; };
    try {
      saved = JSON.parse(localStorage.getItem(G.SAVE_KEY));
      if (saved) saveInfo = { day: saved.day, coins: saved.coins, served: saved.served };
    } catch {}
    let raf, last = performance.now();
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      // 120Hz の画面でも 60fps まで。止まっている間（一時停止・ショップ・日の終わり）は 15fps に落として電池を減らさない
      const gap = running || book || drags.length ? 1000 / 75 : 1000 / 15; // 60Hz は毎回、120Hz は1回おき
      if (t - last < gap) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t; now = t / 1000;
      if (book && started) placeDemo(dt);
      if (running) {
        G.tick(S, dt, emit);
        // ケトルをドリッパー（サーバー）の上で持っている間は注ぐ
        for (const drag of drags) {
          // カップ・グラスを持ったまま受け渡し台の空いた場所を通ると、そこへ次々に置いていく
          if ((drag?.src === 'cups' || drag?.src === 'glasses') && drag.moved && drag.over?.startsWith('slot:') && !S.slots[+drag.over.slice(5)]) {
            if (G.drop(S, drag.src, drag.over, emit).ok) drag.laid = (drag.laid || 0) + 1;
          }
          // 氷を持ったまま受け渡し台を通ると、氷の入っていないグラスへ次々に入れていく
          if (drag?.src === 'ice' && drag.moved && drag.over?.startsWith('slot:') && S.slots[+drag.over.slice(5)] === 'glass') {
            if (G.drop(S, 'ice', drag.over, emit).ok) drag.laid = (drag.laid || 0) + 1;
          }
          // ミルク・チョコを持ったまま台を通ると、入れられるカップ・グラスへ次々に入れていく
          if ((drag?.src === 'milk' || drag?.src === 'choco') && drag.moved && drag.over?.startsWith('slot:') && G.check(S, drag.src, drag.over).ok) {
            if (G.drop(S, drag.src, drag.over, emit).ok) drag.laid = (drag.laid || 0) + 1;
          }
          // ドリッパーをゴミ箱にかざすと、中身（ペーパーと粉）だけ捨てる。持ったまま置き台かサーバーへ戻せる
          if (drag?.src === 'dripper' && drag.moved && drag.over === 'trash' && G.check(S, 'dripper', 'trash').ok) {
            G.drop(S, 'dripper', 'trash', emit);
            drag.dumped = true;
            say('ポイッ！ 置き台かサーバーへ戻そう');
          }
          if (G.isSrv(drag?.src) && drag.moved && drag.over?.startsWith('slot:')) {
            const r = G.pourCup(S, dt, +drag.over.slice(5), emit, drag.src);
            drag.pouring = r.ok && !r.done;
            if (r.ok && now - pourMsgAt > 0.5) { pourMsgAt = now; audio.play('pour'); }
            if (r.done) { lastAct = now; drag.doneAt = [drag.x, drag.y]; }
          } else if (drag?.src === 'kettle' && drag.moved && (drag.over === 'dripper' || drag.over === 'server')) {
            const r = G.pour(S, dt, emit);
            drag.pouring = r.ok;
            if (!r.ok && r.msg && now - pourMsgAt > 1.5) { pourMsgAt = now; say(r.msg); }
            if (r.ok && now - pourMsgAt > 0.6) { pourMsgAt = now; audio.play('pour'); }
          } else { drag.pouring = false; if (G.isSrv(drag.src)) G.srvOf(S, drag.src).cupT = 0; }
        }
      }
      if (scene && started) {
        const view = { drags: drags.filter((d) => d.moved).map((d) => ({ ...d, ...local(d.x, d.y) })), can: (src, id) => G.check(S, src, id).ok, pop };
        scene.sync(book && demoS ? demoS : S, view, running ? dt : book ? dt : dt * 0.3);
        scene.render();
        frame++;
      }
    };
    raf = requestAnimationFrame(loop);
    const iv = setInterval(() => { if (running) save(); }, 3000);
    const vis = () => { hidden = document.hidden; if (document.hidden) { if (started && S.phase === 'open') paused = true; drags = []; S.dragKettle = false; save(); } };
    document.addEventListener('visibilitychange', vis);
    addEventListener('pagehide', save);
    return () => {
      cancelAnimationFrame(raf); clearInterval(iv); save();
      document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', save);
      pwa.atGameTitle = false;
    };
  });
  $effect(() => { pwa.atGameTitle = !started; });
  // 3D の舞台
  $effect(() => {
    if (!canvas || !stageEl) return;
    const sc = createScene(canvas);
    if (!ICONS.hot) try { Object.assign(ICONS, makeIcons(Object.keys(G.MENU))); } catch {}
    const fit = () => sc.resize(stageEl.clientWidth, stageEl.clientHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stageEl);
    scene = sc;
    return () => { ro.disconnect(); sc.destroy(); scene = null; };
  });

  function key(e) {
    if (!started || e.repeat) return;
    if (e.key === 'Escape' || e.key === 'p') {
      if (news) news = null; else if (book) book = null; else if (shopOpen) shopOpen = false; else if (S.phase === 'open') paused = !paused;
      e.preventDefault();
    }
  }
</script>

<svelte:window onkeydown={key} onpointermove={move} onpointerup={up} onpointercancel={up} />

{#snippet bar(p)}
  <div class="bar" class:show={p !== null}><i style="transform:scaleX({p ?? 0})"></i></div>
{/snippet}

<div class="game" bind:this={root} style="--accent:{game.color}" class:dragging={drags.length > 0}>
  {#if !started}
    <div class="title">
      <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
      <ShareButton {game} class="tshare" />
      <div class="tart"><Cup k="latte" size={120} /></div>
      <h1>ひだまりカフェ</h1>
      <p class="sub">豆を挽いて、ハンドドリップで一杯ずつ。<br />道具をドラッグして、お店を育てよう。</p>
      <div class="tbtns">
        {#if saveInfo}
          <button class="btn go" onclick={() => start(false)}>つづきから<small>{saveInfo.day}日目・{yen(saveInfo.coins)}</small></button>
          {#if resetArm}
            <button class="btn danger" onclick={() => start(true)}>本当に最初から？</button>
          {:else}
            <button class="btn ghost" onclick={() => (resetArm = true)}>はじめから</button>
          {/if}
        {:else}
          <button class="btn go" onclick={() => start(true)}>開店する</button>
        {/if}
      </div>
      <p class="tnote">いつでも ⏸ で休憩。進みは自動で保存されます</p>
    </div>
  {:else}
    <div class="col">
      <div class="top">
        <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
        <div class="clock">
          <span>{G.dayProgress(S) > 0.88 ? '🌙' : '☀️'} <b>{S.day}</b>日目 <b class="tm">{G.clockText(S)}</b>{#if G.peakOf(S)}{@const pk = G.peakOf(S)}<span class="pk" title="{pk.name}のピーク: {G.ITEM_NAME[pk.k]}が人気"><Cup k={pk.k} size={18} chip />人気</span>{/if}</span>
          <div class="cbar"><i style="transform:scaleX({G.dayProgress(S)})"></i></div>
        </div>
        <span class="coins">🪙 <b>{yen(S.coins)}</b></span>
        <button class="btn btn--icon pz" aria-label="休憩（P）" onclick={() => (paused = true)}>⏸</button>
      </div>
      <button class="goal" onclick={() => (shopOpen = true)}>
        {#if goal.item}
          <span class="gk">つぎ</span><span class="gt">{goal.text}</span>
          <span class="gp"><i style="transform:scaleX({goal.p})"></i></span><b class:ok={goal.p >= 1}>{yen(goal.item.price)}</b>
        {:else}
          <span class="gt">{goal.text}</span>
        {/if}
      </button>

      <!-- お店（3D） -->
      <div class="stage" bind:this={stageEl} role="application" aria-label="カウンター" onpointerdown={stageDown}>
        <canvas bind:this={canvas}></canvas>
        {#if scene && frame >= 0 && !book}
          {#if G.lastOrder(S) && S.phase === 'open'}<div class="lo">ラストオーダー</div>{/if}
          {#if G.isPrep(S)}<div class="lo prep">仕込み時間<small>開店まで あと{G.prepLeft(S)}分</small></div>{/if}
          {#each S.cust as c (c.id)}
            {@const p = pr('cust:' + c.id)}
            {#if p && !c.leave}
              <div class="bub" class:big={c.big} class:can={can('cust:' + c.id)} class:over={isOver('cust:' + c.id)} style="left:{p.x}px;top:{p.y}px">
                {#if c.big}<b class="bigt">たくさん</b>{/if}
                <div class="ois" class:many={c.order.length > 3}>
                  {#each orderView(c) as o}
                    <span class="oi {o.s}" role="button" tabindex="-1" onpointerdown={(e) => e.stopPropagation()} onclick={() => openBook(o.k)}><Cup k={o.k} size={c.order.length > 3 ? 24 : 34} chip />{#if o.s === 'got'}<i>✓</i>{:else if o.s === 'coming'}<i class="run">…</i>{/if}</span>
                  {/each}
                </div>
                <div class="pat"><i style="transform:scaleX({Math.max(0, c.pat / c.patMax)});background:{patColor(c.pat / c.patMax)}"></i></div>
              </div>
            {:else if p && (c.mood === 'love' || c.mood === 'happy')}
              <svg class="emo" style="left:{p.x}px;top:{p.y}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 C4 15 1 11 3.5 6.8 C5.6 3.4 10 4 12 7.4 C14 4 18.4 3.4 20.5 6.8 C23 11 20 15 12 21 Z" fill={c.mood === 'love' ? '#ff5a7a' : '#ffb13b'} stroke="#fff" stroke-width="1.5" /></svg>
            {/if}
          {/each}
          {#each fx as f (f.id)}
            {@const p = pr('cust:' + f.cid)}
            {#if p}<div class="fx {f.kind}" style="left:{p.x}px;top:{p.y}px">{f.text}</div>{/if}
          {/each}
          {#each [...lay.row1, ...lay.row2] as id (id)}
            {@const p = pr('lab:' + id)}
            {@const info = id === 'case' ? `×${S.st.case.n}` : ''}
            {#if p && (barOf(id) != null || autoOf(id) || info)}
              <div class="sl" style="left:{p.x}px;top:{p.y}px">
                {@render bar(barOf(id))}
                {#if autoOf(id) || info}<span>{#if autoOf(id)}<em title="自動"></em>{/if}{info}</span>{/if}
              </div>
            {/if}
          {/each}
          {#each lay.srv as id (id)}
            {@const p = pr('lab:' + id)}
            {@const sv = G.srvOf(S, id)}
            {#if p && (sv.n > 0 || labelOf(id) === '抽出中')}<div class="svl" class:hot={sv.n > 0} style="left:{p.x}px;top:{p.y}px">{labelOf(id)}</div>{/if}
          {/each}
          {#if S.st.dripper.at === 'server' && S.st.dripper.grounds && !G.has(S, 'machine')}
            {@const p = pr('src:dripper')}
            {@const d = S.st.dripper}
            {#if p}
              <div class="gauge" style="left:{p.x}px;top:{p.y}px"><i style="height:{Math.min(1, d.water) * 100}%"></i><b style="bottom:{G.T.bloomAt * 100}%"></b></div>
              {#if d.step === 'bloom' || d.step === 'drip'}<div class="dstep" style="left:{p.x}px;top:{p.y}px">{d.step === 'bloom' ? '蒸らし中' : 'ぽたぽた'}</div>{/if}
            {/if}
          {/if}
          <!-- 受け渡し台のできあがった物: おいしく出せる残り時間 -->
          {#each S.slots as k, i}
            {#if k && G.T.fresh[k]}
              {@const p = pr('src:slot:' + i)}
              {@const r = Math.max(0, (S.fresh[i] ?? 0) / G.T.fresh[k])}
              {#if p}
                {#if r > 0}
                  <div class="fresh" style="left:{p.x}px;top:{p.y}px"><i style="transform:scaleX({r});background:{patColor(r)}"></i></div>
                {:else}
                  <div class="stale" style="left:{p.x}px;top:{p.y}px">時間切れ</div>
                {/if}
              {/if}
            {/if}
          {/each}
          <!-- マシンに出ているエスプレッソ・泡ミルク・サーバーの鮮度（自動化したものは出さない） -->
          {#each [...S.st.espresso.fr.map((f, i) => !G.has(S, 'autoEsp') && { k: 'src:' + G.outSrc(i), r: G.outR(S, i) }), ...G.pitIds(S).map((id) => S.st[id].foam && !G.has(S, 'steamer') && { k: 'src:' + id, r: G.foamR(S, id) }), ...G.srvIds(S).map((id) => G.srvOf(S, id).n > 0 && !G.has(S, 'dripStaff') && { k: 'src:' + id, r: G.srvR(G.srvOf(S, id)) })].filter(Boolean) as g (g.k)}
            {@const p = pr(g.k)}
            {#if p}
              {#if g.r > 0}
                <div class="fresh" style="left:{p.x}px;top:{p.y}px"><i style="transform:scaleX({g.r});background:{patColor(g.r)}"></i></div>
              {:else}
                <div class="stale" style="left:{p.x}px;top:{p.y}px">時間切れ</div>
              {/if}
            {/if}
          {/each}
          {#each cntOf() as c (c.k)}
            {@const p = pr(c.k)}
            {#if p}<b class="cnt" style="left:{p.x}px;top:{p.y}px">×{c.n}</b>{/if}
          {/each}
        {/if}
        {#if staff.length}<div class="crew">{#each staff as s (s.id)}<span class="sf" class:busy={s.busy()} title={s.name}><Person look={STAFF_LOOK[s.id]} mood={s.busy() ? 'ok' : 'happy'} size={30} /></span>{/each}</div>{/if}
      </div>

      <div class="foot">
        <button class="btn shopbtn" class:glow={canBuy} onclick={() => (shopOpen = true)}>🛒 お店を育てる{#if canBuy}<span class="dot"></span>{/if}</button>
        <button class="btn recbtn" class:glow={unseen.length > 0} onclick={() => openBook()}>📖 作り方</button>
      </div>
    </div>

    {#if toast}<div class="toast">{toast}</div>{/if}

    {#if paused && S.phase === 'open'}
      <div class="ov" role="dialog" aria-label="休憩中">
        <div class="card">
          <div class="big">☕</div>
          <h2>休憩中</h2>
          <p>{S.day}日目 {G.clockText(S)}・{yen(S.coins)}</p>
          <button class="btn go" onclick={() => { paused = false; audio.unlock(); lastAct = now; }}>営業にもどる</button>
          <button class="btn ghost" onclick={() => setMute(!muted)}>{muted ? '🔇 効果音: オフ' : '🔊 効果音: オン'}</button>
          <button class="btn ghost" onclick={() => { bgmOn = !bgmOn; audio.setBgm(bgmOn); }}>{bgmOn ? '🎵 BGM: オン' : '🎵 BGM: オフ'}</button>
          <a class="btn ghost" href="#/">一覧へ（保存済み）</a>
        </div>
      </div>
    {/if}

    {#if S.phase === 'closed' && !shopOpen && !news}
      <div class="ov" role="dialog" aria-label="閉店">
        <div class="card result">
          <div class="big">🌙</div>
          <h2>{S.day}日目 おつかれさま</h2>
          <dl>
            <dt>売上</dt><dd>{yen(S.dayStats.sales)}</dd>
            <dt>うちチップ</dt><dd>{yen(S.dayStats.tips)}</dd>
            <dt>お客さん</dt><dd>{S.dayStats.served}人{#if S.dayStats.lost}<small>（帰った {S.dayStats.lost}人）</small>{/if}</dd>
            <dt>いちばん売れた日</dt><dd>{yen(S.best)}</dd>
          </dl>
          <button class="btn go" onclick={nextDay}>☀️ {S.day + 1}日目の営業をはじめる</button>
          <button class="btn shopbtn" class:glow={canBuy} onclick={() => (shopOpen = true)}>🛒 お店を育てる</button>
        </div>
      </div>
    {/if}

    {#if shopOpen}
      <div class="ov" role="dialog" aria-label="お店を育てる">
        <button class="ovbg" aria-label="閉じる" tabindex="-1" onclick={() => (shopOpen = false)}></button>
        <div class="sheet">
          <div class="sh">
            <h2>🛒 お店を育てる</h2>
            <span class="coins">🪙 <b>{yen(S.coins)}</b></span>
            <button class="x" aria-label="閉じる" onclick={() => (shopOpen = false)}>✕</button>
          </div>
          <p class="own">そろえた設備 <b>{G.storeLevel(S)}</b> / {total}{#if G.lv(S, 'deco')}・内装 Lv{G.lv(S, 'deco')}{/if}</p>
          {#if !shop.length}
            <p class="empty">{S.served < 3 ? 'まずはお客さんに3杯出してみよう' : 'いまは買える物がないよ'}</p>
          {/if}
          {#each shopAll as it (it.id)}
            <div class="item" class:locked={it.locked}>
              <span class="ii">{#if STAFF_LOOK[it.id]}<Person look={STAFF_LOOK[it.id]} size={40} />{:else}{it.icon}{/if}</span>
              <div class="id"><span class="cat">{it.cat}</span><b>{G.itemName(it, it.lv + 1)}</b><small>{it.desc}</small>{#if it.locked}<small class="why">🔒 {it.why}</small>{/if}</div>
              {#if it.locked}
                <span class="lockp">{yen(it.price)}</span>
              {:else}
                <button class="btn buy" disabled={S.coins < it.price} onclick={() => doBuy(it)}>{yen(it.price)}</button>
              {/if}
            </div>
          {/each}
          <p class="note">※ 買い物中はお店の時間が止まります</p>
        </div>
      </div>
    {/if}

    {#if book}
      {@const steps = recipe(S, book)}
      {@const st = steps[Math.min(bstep, steps.length - 1)]}
      <div class="demo" role="dialog" aria-label="作り方">
        <div class="dpan">
          <div class="tabs">
            <b class="dt">📖 作り方</b>
            {#each menu as k (k)}
              <button class="tab" class:on={book === k} onclick={() => pickBook(k)} aria-label={G.MENU[k].name}>
                <Cup {k} size={28} chip />{#if !S.seen.includes(k)}<i class="nw">NEW</i>{/if}
              </button>
            {/each}
          </div>
          <div class="dname"><b>{G.MENU[book].name}</b><small>{yen(G.MENU[book].price)}</small>{#if NOTE[book]}<span class="rnote">{NOTE[book]}</span>{/if}</div>
          {#if st}
            <div class="dstep2">
              <button class="nav" aria-label="前へ" onclick={() => goStep(-1)}>◀</button>
              <p><span class="no">{bstep + 1}/{steps.length}</span>{st.t}</p>
              <button class="nav" aria-label="次へ" onclick={() => goStep(1)}>▶</button>
            </div>
          {/if}
          <button class="btn go" onclick={closeBook}>{unseen.length ? 'つぎの新メニューへ' : '営業する'}</button>
        </div>
      </div>
      {#if demoF}
        {#key demoF.key}
          <div class="finger" class:hold={demoF.hold} class:tap={demoF.tap} style="--x1:{demoF.x1}px;--y1:{demoF.y1}px;--x2:{demoF.x2}px;--y2:{demoF.y2}px">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 30 C8 26 5 21 5 18 c0 -2 3 -2 4 0 l2 3 V5 c0 -3 4 -3 4 0 v9 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v7 c0 4 -2 7 -4 9 Z" fill="#fff" stroke="#3b2416" stroke-width="1.6" stroke-linejoin="round" /></svg>
          </div>
        {/key}
      {/if}
    {/if}

    {#if news}
      <div class="ov" role="dialog" aria-label="新しい設備">
        <div class="card news">
          <div class="nnew">NEW!</div>
          <div class="big">{#if STAFF_LOOK[news.id]}<Person look={STAFF_LOOK[news.id]} mood="happy" size={72} />{:else}{news.icon}{/if}</div>
          <h2>{news.name}</h2>
          <ol>{#each news.how as h}<li>{h}</li>{/each}</ol>
          <button class="btn go" onclick={() => { news = null; lastAct = now; }}>やってみる</button>
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .game {
    position: fixed; inset: 0; z-index: 10; overflow: hidden;
    background: #4a2e1d; color: #3b2416;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; touch-action: manipulation;
    --cream: #fff6e8; --ink: #3b2416; --wood: #7a4b2c; --wood-d: #5b361e; --ok: #5ccf7a;
  }
  button { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; }
  .col {
    height: 100%; max-width: 560px; margin: 0 auto; display: flex; flex-direction: column; gap: 6px;
    padding: calc(var(--safe-t) + 8px) calc(var(--safe-r) + 8px) calc(var(--safe-b) + 8px) calc(var(--safe-l) + 8px);
  }
  .back { flex: none; width: 40px; min-height: 40px; background: #0003; color: #fff; box-shadow: none; }

  /* 上の帯 */
  .top { display: flex; align-items: center; gap: 8px; color: var(--cream); }
  .clock { flex: 1; min-width: 0; font-size: 13px; font-weight: 700; }
  .pk { display: inline-flex; align-items: center; gap: 1px; margin-left: 6px; padding: 0 6px 0 3px; border-radius: 9px; background: #ffe1c4; color: #a4471a; font-size: 11px; font-weight: 800; vertical-align: middle; }
  .clock b { font-size: 16px; } .clock .tm { font-variant-numeric: tabular-nums; margin-left: 4px; }
  .cbar { height: 5px; background: #0004; border-radius: 3px; overflow: hidden; margin-top: 2px; }
  .cbar i { display: block; height: 100%; background: #ffd27a; transform-origin: left; }
  .coins { background: #0003; border-radius: 999px; padding: 4px 10px; font-weight: 800; white-space: nowrap; color: #ffe08a; font-size: 14px; }
  .coins b { font-variant-numeric: tabular-nums; color: #fff; }
  .pz { width: 40px; min-height: 40px; background: #0003; color: #fff; box-shadow: none; font-size: 16px; }
  .goal {
    display: flex; align-items: center; gap: 8px; border: 0; border-radius: 12px; padding: 6px 10px;
    background: #fff6e8; text-align: left; font-size: 13px; cursor: pointer; min-height: 36px;
  }
  .goal.tut { background: #ffe9a8; animation: tutp 1.6s ease-in-out infinite; }
  @keyframes tutp { 50% { background: #fff3cc; } }
  .gk { background: var(--wood); color: #fff; border-radius: 6px; padding: 1px 6px; font-size: 11px; font-weight: 800; white-space: nowrap; }
  .gt { flex: 1; font-weight: 800; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gp { width: 60px; height: 6px; background: #0001; border-radius: 3px; overflow: hidden; }
  .gp i { display: block; height: 100%; background: var(--ok); transform-origin: left; }
  .goal b { font-variant-numeric: tabular-nums; } .goal b.ok { color: #1f9a46; }

  /* お店（3D） */
  .stage { position: relative; flex: 1; min-height: 0; border-radius: 16px; overflow: hidden; touch-action: none; cursor: grab; background: #f3e1c6; }
  .stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .stage > :not(canvas) { pointer-events: none; }
  .stage > .bub { pointer-events: auto; cursor: pointer; } /* 注文の吹き出しはタップで作り方 */
  .lo.prep { left: 50%; right: auto; transform: translateX(-50%); background: #2f7d5b; font-size: 14px; padding: 4px 14px; display: flex; flex-direction: column; align-items: center; line-height: 1.2; }
  .lo.prep small { font-size: 10px; font-weight: 700; opacity: .9; }
  .lo { position: absolute; top: 10px; right: 10px; background: #c0392b; color: #fff; font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: 999px; z-index: 2; }
  .bub { position: absolute; transform: translate(-50%, -100%); background: #fffaf0; border-radius: 12px; padding: 3px 5px 4px; box-shadow: 0 2px 0 #0002; animation: bin .35s cubic-bezier(.3, 1.6, .5, 1); }
  .bub::after { content: ''; position: absolute; left: 50%; bottom: -5px; border: 5px solid transparent; border-top-color: #fffaf0; border-bottom: 0; transform: translateX(-50%); }
  @keyframes bin { from { transform: translate(-50%, -100%) scale(.3); } }
  .bub.can { outline: 3px solid #ffe08a; }
  .bub.over { outline: 4px solid #5ccf7a; }
  .ois { display: flex; gap: 1px; }
  .ois.many { display: grid; grid-template-columns: repeat(3, auto); gap: 1px; } /* 4つ以上は3つずつ並べる */
  .bub.big { background: #fff3d6; box-shadow: 0 2px 0 #0002, 0 0 0 2px #f0b44c; }
  .bub.big { margin-top: -50px; } /* 横の席の吹き出しに重ならないよう、1段上に */
  .bub.big::after { border-top-color: #fff3d6; bottom: -50px; height: 45px; width: 3px; border: 0; background: #f0b44c; border-radius: 2px; }
  .bigt { position: absolute; top: -9px; left: 50%; transform: translateX(-50%); background: #e8892b; color: #fff; font-size: 9px; font-weight: 900; line-height: 14px; padding: 0 6px; border-radius: 999px; white-space: nowrap; }
  .oi { position: relative; display: block; }
  .oi.got { opacity: .35; }
  .oi i { position: absolute; right: -2px; bottom: -2px; font-style: normal; font-weight: 900; color: #1f9a46; font-size: 14px; }
  .oi.coming { animation: bob .6s ease-in-out infinite alternate; }
  .oi i.run { font-size: 11px; }
  @keyframes bob { to { transform: translateY(-2px); } }
  .pat { height: 4px; background: #0002; border-radius: 3px; overflow: hidden; margin-top: 2px; }
  .pat i { display: block; height: 100%; transform-origin: left; transition: background .5s; }
  .emo { position: absolute; width: 24px; height: 24px; transform: translate(-50%, -100%); animation: emo .5s cubic-bezier(.3, 1.6, .5, 1); }
  @keyframes emo { from { transform: translate(-50%, -100%) scale(0); } }
  .fx { position: absolute; transform: translateX(-50%); font-weight: 900; font-size: 18px; color: #1f9a46; text-shadow: 0 2px 0 #fff; animation: fxup 1.3s ease-out forwards; white-space: nowrap; z-index: 3; }
  .fx.tip { color: #e08a00; }
  .fx.bad { color: #c0392b; font-size: 14px; }
  @keyframes fxup { from { transform: translate(-50%, 10px) scale(.7); opacity: 0; } 15% { transform: translate(-50%, 0) scale(1.1); opacity: 1; } to { transform: translate(-50%, -40px); opacity: 0; } }
  .sl { position: absolute; transform: translate(-50%, -2px); display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .sl span { font-size: 10px; font-weight: 800; color: #fff; background: #5b361ecc; border-radius: 999px; padding: 0 7px; white-space: nowrap; line-height: 16px; }
  .sl.sh span { background: #5b361e99; font-size: 9px; line-height: 14px; }
  .sl em { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #5ce08a; box-shadow: 0 0 4px #5ce08a; margin-right: 4px; vertical-align: 1px; animation: blink 1.2s ease-in-out infinite; }
  @keyframes blink { 50% { opacity: .4; } }
  .bar { width: 52px; height: 5px; border-radius: 3px; background: #0003; overflow: hidden; opacity: 0; }
  .bar.show { opacity: 1; }
  .bar i { display: block; height: 100%; background: #ffc23d; transform-origin: left; }
  .gauge { position: absolute; width: 8px; height: 46px; transform: translate(-46px, -30px); border-radius: 4px; background: #0003; overflow: hidden; border: 1.5px solid #fff; }
  .gauge i { position: absolute; left: 0; right: 0; bottom: 0; background: #7cc4ff; }
  .gauge b { position: absolute; left: 0; right: 0; height: 2px; background: #fff; }
  .dstep { position: absolute; transform: translate(-50%, -48px); font-size: 10px; font-weight: 800; color: #5b361e; background: #fffaf0; border-radius: 999px; padding: 0 6px; white-space: nowrap; }
  .svl { position: absolute; transform: translate(-50%, -100%); padding: 1px 7px; border-radius: 9px; font-size: 11px; font-weight: 800; background: #fffdf8e6; color: #7a6a5a; box-shadow: 0 1px 3px #0003; pointer-events: none; white-space: nowrap; }
  .svl.hot { background: #ffe1c4; color: #8a3f12; }
  .fresh { position: absolute; width: 40px; height: 5px; transform: translate(-50%, 26px); border-radius: 3px; background: #0003; overflow: hidden; box-shadow: 0 0 0 1.5px #fff; }
  .fresh i { display: block; height: 100%; transform-origin: left; transition: background .5s; }
  .stale { position: absolute; transform: translate(-50%, 20px); font-size: 10px; font-weight: 800; color: #fff; background: #8a7f78; border-radius: 999px; padding: 0 6px; white-space: nowrap; }
  .cnt { position: absolute; transform: translate(4px, -20px); background: #e0892f; color: #fff; font-size: 11px; border-radius: 999px; padding: 0 5px; }
  .crew { position: absolute; left: 6px; top: 6px; display: flex; gap: 2px; background: #fff6e8cc; border-radius: 12px; padding: 2px 4px; }
  .sf { display: block; }
  .sf.busy { animation: work .35s ease-in-out infinite alternate; }
  @keyframes work { to { transform: translateY(-3px) rotate(-5deg); } }

  /* ドラッグ中: 置ける所を光らせる */
  .dragging * { cursor: grabbing; }
  .finger { position: absolute; z-index: 45; width: 40px; height: 40px; pointer-events: none; left: 0; top: 0;
    animation: fing 1.8s ease-in-out infinite; filter: drop-shadow(0 3px 2px #0005); }
  @keyframes fing {
    0% { transform: translate(calc(var(--x1) - 12px), var(--y1)) scale(1); opacity: 0; }
    12% { opacity: 1; transform: translate(calc(var(--x1) - 12px), var(--y1)) scale(.85); }
    70% { transform: translate(calc(var(--x2) - 12px), var(--y2)) scale(.85); opacity: 1; }
    100% { transform: translate(calc(var(--x2) - 12px), var(--y2)) scale(1); opacity: 0; }
  }
  .finger.hold { animation: fingh 2.6s ease-in-out infinite; }
  @keyframes fingh {
    0% { transform: translate(calc(var(--x1) - 12px), var(--y1)); opacity: 0; }
    10% { opacity: 1; }
    40%, 85% { transform: translate(calc(var(--x2) - 12px), calc(var(--y2) - 20px)); opacity: 1; }
    100% { transform: translate(calc(var(--x2) - 12px), calc(var(--y2) - 20px)); opacity: 0; }
  }
  .foot { display: flex; align-items: center; gap: 8px; flex: none; }
  .shopbtn { flex: 1; min-height: 46px; background: #ffd27a; color: var(--ink); position: relative; box-shadow: 0 4px 0 #2e1b10; }
  .shopbtn.glow { background: #ffc23d; animation: sglow 1.4s ease-in-out infinite; }
  @keyframes sglow { 50% { background: #ffe08a; } }
  .dot { position: absolute; top: 6px; right: 12px; width: 10px; height: 10px; border-radius: 50%; background: #e74c3c; }
  .recbtn { white-space: nowrap; font-weight: 800; min-height: 46px; background: #fff3dc; color: var(--ink); box-shadow: 0 4px 0 #2e1b10; }
  .recbtn.glow { background: #ffe1a8; animation: sglow 1.4s ease-in-out infinite; }
  .demo { position: absolute; inset: 0; z-index: 40; pointer-events: none; }
  .dpan { pointer-events: auto; position: absolute; left: 8px; right: 8px; top: 8px; background: var(--cream); border-radius: 18px; padding: 10px; box-shadow: 0 5px 0 #2e1b10; display: flex; flex-direction: column; gap: 6px; animation: cin .3s cubic-bezier(.3, 1.4, .5, 1); }
  .dpan .btn.go { min-height: 40px; padding: 6px; }
  .dt { font-size: 14px; white-space: nowrap; margin-right: 2px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; justify-content: center; }
  .tab { position: relative; border: 2px solid #e6d3b8; background: #fffaf2; border-radius: 10px; padding: 2px; cursor: pointer; line-height: 0; }
  .tab.on { border-color: #c0703a; background: #ffe9cc; }
  .tab .nw { position: absolute; top: -7px; right: -8px; background: #e74c3c; color: #fff; font-style: normal; font-size: 9px; font-weight: 900; line-height: 14px; padding: 0 5px; border-radius: 999px; }
  .dname { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; justify-content: center; }
  .dname b { font-size: 16px; } .dname small { color: #8a6a4a; font-weight: 700; }
  .rnote { font-size: 11px; font-weight: 800; color: #a0502a; background: #fff1e0; border-radius: 8px; padding: 2px 8px; }
  .dstep2 { display: flex; align-items: center; gap: 6px; }
  .dstep2 p { flex: 1; margin: 0; font-size: 14px; font-weight: 800; line-height: 1.4; min-height: 3.6em; display: flex; flex-direction: column; justify-content: center; }
  .dstep2 .no { font-size: 11px; color: #a0703c; }
  .nav { flex: none; width: 34px; height: 34px; border-radius: 50%; border: none; background: #f0dcc0; color: var(--ink); font-size: 14px; cursor: pointer; }
  .finger { z-index: 50; }
  .finger.tap { animation: fingt 1.2s ease-in-out infinite; }
  @keyframes fingt { 0%, 100% { transform: translate(calc(var(--x1) - 12px), var(--y1)) scale(1); } 50% { transform: translate(calc(var(--x1) - 12px), var(--y1)) scale(.8); } }
  .rep { color: #ffe08a; font-weight: 800; background: #0003; border-radius: 999px; padding: 8px 12px; white-space: nowrap; }

  .toast { position: absolute; left: 50%; top: 42%; transform: translateX(-50%); background: #2b1a10ee; color: #fff; padding: 10px 16px; border-radius: 12px; font-weight: 800; font-size: 14px; z-index: 30; pointer-events: none; animation: tin .2s ease-out; white-space: nowrap; }
  @keyframes tin { from { opacity: 0; transform: translate(-50%, 8px); } }

  /* 重ね表示 */
  .ov { position: absolute; inset: 0; z-index: 40; background: #1b0f08aa; display: grid; place-items: center; padding: 16px; animation: fade .2s; }
  @keyframes fade { from { opacity: 0; } }
  .card { background: var(--cream); border-radius: 22px; padding: 22px 20px; width: min(340px, 100%); display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; box-shadow: 0 6px 0 #2e1b10; animation: cin .3s cubic-bezier(.3, 1.4, .5, 1); }
  @keyframes cin { from { transform: scale(.85); opacity: 0; } }
  .card h2 { font-size: 20px; }
  .card .btn, .title .btn { width: 100%; }
  .big { font-size: 48px; line-height: 1; }
  .go { background: #e0892f; color: #fff; box-shadow: 0 4px 0 #8a4f17; }
  .ghost { background: #0000000f; color: var(--ink); box-shadow: none; }
  .danger { background: #c0392b; color: #fff; box-shadow: 0 4px 0 #7a2219; }
  .result dl { display: grid; grid-template-columns: auto auto; gap: 4px 14px; margin: 4px 0 6px; text-align: left; }
  .result dt { color: var(--wood); font-weight: 700; font-size: 13px; }
  .result dd { margin: 0; font-weight: 900; text-align: right; font-variant-numeric: tabular-nums; }
  .result dd small { font-weight: 600; font-size: 11px; color: #a33; }
  .news .nnew { background: #e74c3c; color: #fff; font-weight: 900; border-radius: 999px; padding: 2px 12px; font-size: 12px; letter-spacing: 1px; }
  .news ol { text-align: left; margin: 0; padding-left: 22px; font-weight: 700; font-size: 14px; display: flex; flex-direction: column; gap: 4px; }
  .ovbg { position: absolute; inset: 0; border: 0; background: none; cursor: default; }
  .sheet { position: relative; background: var(--cream); border-radius: 22px; width: min(460px, 100%); max-height: 86dvh; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; animation: cin .25s; }
  .sh { display: flex; align-items: center; gap: 8px; }
  .sh h2 { flex: 1; font-size: 18px; }
  .sh .coins { background: var(--wood); }
  .x { border: 0; background: #0000000f; width: 36px; height: 36px; border-radius: 50%; font-size: 16px; cursor: pointer; }
  .own { font-size: 12px; color: var(--wood); font-weight: 700; }
  .empty { padding: 16px 0; text-align: center; color: var(--wood); font-weight: 700; }
  .item { display: flex; align-items: center; gap: 10px; background: #fff; border-radius: 14px; padding: 10px; box-shadow: 0 2px 0 #0001; }
  .ii { font-size: 30px; width: 40px; text-align: center; }
  .id { flex: 1; display: flex; flex-direction: column; min-width: 0; }
  .id b { font-size: 15px; } .id small { font-size: 12px; color: #7a5a44; line-height: 1.35; }
  .cat { font-size: 10px; font-weight: 800; color: #fff; background: var(--wood); align-self: flex-start; padding: 0 6px; border-radius: 4px; }
  .buy { min-height: 40px; padding: 0 12px; background: #e0892f; color: #fff; box-shadow: 0 3px 0 #8a4f17; font-size: 14px; white-space: nowrap; }
  .item.locked { background: #f4ede4; box-shadow: none; }
  .item.locked .ii, .item.locked b { opacity: 0.55; }
  .why { color: #a0703c !important; font-weight: 700; }
  .lockp { font-size: 13px; font-weight: 800; color: #a89a8a; white-space: nowrap; padding: 0 6px; }
  .buy:disabled { background: #d8cbbb; color: #fff; box-shadow: 0 3px 0 #b5a796; }
  .note { font-size: 11px; color: #9a7a64; text-align: center; }

  /* タイトル */
  .title { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 24px; color: var(--cream); text-align: center;
    background: radial-gradient(circle at 50% 30%, #8a5530, #3a2012 70%); }
  .title .back.btn { width: 40px; position: absolute; top: calc(var(--safe-t) + 10px); left: calc(var(--safe-l) + 10px); }
  .title :global(.tshare) { position: absolute; top: calc(var(--safe-t) + 10px); right: calc(var(--safe-r) + 10px); width: 40px; min-height: 40px; background: #0003; color: #fff; box-shadow: none; }
  .tart { animation: float 3s ease-in-out infinite; filter: drop-shadow(0 8px 0 #0003); }
  @keyframes float { 50% { transform: translateY(-8px); } }
  .title h1 { font-size: 36px; letter-spacing: 2px; text-shadow: 0 3px 0 #0005; }
  .sub { font-size: 14px; opacity: .9; line-height: 1.7; }
  .tbtns { display: flex; flex-direction: column; gap: 14px; width: min(280px, 100%); margin-top: 8px; }
  .tbtns .btn { flex-direction: column; gap: 0; min-height: 56px; font-size: 18px; }
  .tbtns small { font-size: 11px; font-weight: 700; opacity: .85; }
  .tbtns .ghost { color: var(--cream); background: #ffffff1a; min-height: 44px; font-size: 15px; }
  .tnote { font-size: 12px; opacity: .7; }
</style>
