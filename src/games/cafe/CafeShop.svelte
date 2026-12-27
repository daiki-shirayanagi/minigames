<script>
  // カフェの1日: 豆を挽いて一杯ずつ淹れる店（engine.js）。物語の最後の日（finale）もここで
  import { onMount, untrack } from 'svelte';
  import * as G from './engine.js';
  import { tidyBubbles } from './bubbles.js';
  import Cup from './Cup.svelte';
  import Bar from './Bar.svelte';
  import PracticeBar from './PracticeBar.svelte';
  import PracticeFoot from './PracticeFoot.svelte';
  import { tell } from './practice.js';
  import { recipe, NOTE, demoState } from './recipes.js';
  import { createScene, makeIcons } from './scene3d.js';
  import { ICONS } from './icons.svelte.js';
  import Person from './Person.svelte';
  import { makeLook, seeded, STAFF_LOOK } from './people.js';

  // S: 店の状態 / ui: { audio, say, grow, pause, save, end } / stop: 重ね表示が出ていて時間が止まっている
  let { S, day, goal, ui, stop = false } = $props();
  const { audio, say } = ui;
  let fx = $state([]); // お客さんの上に浮かぶ「+¥520」など
  let pop = $state({}); // 仕上がったときのぴょこん
  let now = $state(0), lastAct = 0;
  let root, stageEl = $state(), canvas = $state();
  let scene = $state.raw(null);
  let frame = $state(0);
  let hint = $state(null), text = $state(''); // 練習のお手本: 指と文
  let book = $state(null); // 作り方の画面（開いているメニュー）
  const running = $derived(!stop && !book && S.phase === 'open');

  // ---------- 表示用 ----------
  const lay = $derived(G.layout(S));
  const cap = $derived(G.slotCap(S));
  const canBuy = $derived(!S.finale && G.shopList(S).some((x) => S.coins >= x.price));
  const menu = $derived(G.menuOf(S));
  // 作り方: まだ見ていないメニューがあれば、営業の前に開く（見ている間は時間が止まる）
  const unseen = $derived(menu.filter((k) => !S.seen.includes(k)));
  $effect(() => { if (!book && !stop && S.phase === 'open' && unseen.length) openBook(unseen[0]); });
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
  function markSeen(k) { if (k && !S.seen.includes(k)) { S.seen.push(k); ui.save(); } }
  const STAFF = [
    { id: 'hall', name: 'ホール', busy: () => S.fly.length > 0 },
    { id: 'dripStaff', name: 'ドリップ', busy: () => !!S.staff.drip || (G.machIds(S).some((m) => S.st[m].busy > 0) && G.lv(S, 'dripStaff') > 0) },
    { id: 'patissier', name: 'パティシエ', busy: () => S.st.oven.busy > 0 },
  ];
  const staff = $derived(STAFF.filter((x) => G.lv(S, x.id) > 0));

  const yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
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
    if (e.type === 'pointercancel') return; // 通知などで指が途切れたときは、何もしない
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
    // マシンのカップを取ると、右のカップの番号がつまる。もう片方の指が持っている物も合わせる
    if (r.ok && G.outIdx(src) >= 0) for (const d of drags) if (G.outIdx(d.src) > G.outIdx(src)) d.src = G.outSrc(G.outIdx(d.src) - 1);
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
      bread: S.st.basket.bread ? '' : 'つぎのパンが届くのを待とう', veg: S.st.basket.veg ? '' : 'つぎの野菜が届くのを待とう',
      toaster: S.st.toaster.n ? '' : S.st.toaster.busy ? '焼いているところ' : 'パンをトースターへ入れると焼ける',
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
    if (id === 'toaster') return prog(st.toaster, 'busy', G.T.toast);
    return null;
  }
  const pr = (k) => (frame, scene?.project(k)); // 3D の位置を画面の位置に（毎フレーム追う）

  // ---------- 操作の結果 ----------
  function emit(e, x) {
    if (e === 'pay' && S.practice) { addFx(x.cid, 'できた！', 'tip'); ui.practice.done(); audio.play('pay'); return; }
    if (e === 'pay') { addFx(x.cid, `+${yen(x.amount)}`, x.tip > 0 ? 'tip' : ''); audio.play('pay'); return; }
    if (e === 'open') { say('開店！ いらっしゃいませ'); audio.play('arrive'); return; }
    if (e === 'group') { say(`${x}人組のお客さん！`); audio.play('arrive'); return; }
    if (e === 'big') { say('たくさん注文するお客さん！ ていねいに出すとチップが多い'); return; }
    if (e === 'peak') { say(`${x.name}のピーク！ ${G.ITEM_NAME[x.k]}の注文が多くなりそう`); return; }
    if (e === 'refill') { addFx(x, '本を読んで、おかわり！', 'tip'); audio.play('arrive'); return; }
    if (e === 'angry') addFx(x, '帰っちゃった…', 'bad');
    if (e === 'done' || e === 'brew') pop = { ...pop, [x]: (pop[x] || 0) + 1 };
    if (e === 'close') ui.end();
    audio.play(e === 'staffServe' ? 'give' : e);
  }
  let fxId = 0;
  function addFx(cid, text, kind) {
    const id = ++fxId;
    fx = [...fx, { id, cid, text, kind }];
    setTimeout(() => (fx = fx.filter((f) => f.id !== id)), 1300);
  }

  onMount(() => {
    // 自動テスト用
    window.__cafeAdv = () => { const a = running ? G.advise(S) : null; return a && a.to === 'slots' ? { ...a, to: 'slot:' + G.freeSpot(S) } : a && a.to === 'counter' ? { ...a, to: 'slot:' + G.freeSpot(S, true) } : a; };
    window.__cafeAt = (k) => { const p = scene?.project(k), r = stageEl?.getBoundingClientRect(); return p && r ? [r.left + p.x, r.top + p.y] : null; };
    let raf, last = performance.now(), hintT = 0;
    const guide = () => {
      const a = ui.practice.guide ? G.advise(S) : null;
      text = ui.practice.guide ? tell(S, a) : '';
      if (!a || drags.length) { hint = null; return; }
      const to = a.to === 'slots' ? 'slot:' + G.freeSpot(S) : a.to === 'counter' ? 'slot:' + G.freeSpot(S, true) : a.to, key = a.from + to;
      if (hint?.key === key) return;
      const p1 = scene?.project('src:' + a.from), p2 = scene?.project('drop:' + to);
      hint = p1 && p2 ? { key, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, hold: !!a.hold } : null;
    };
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      // 120Hz の画面でも 60fps まで。止まっている間は 15fps に落として電池を減らさない
      const gap = running || book || drags.length ? 1000 / 75 : 1000 / 15; // 60Hz は毎回、120Hz は1回おき
      if (t - last < gap) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t; now = t / 1000;
      if (book) placeDemo(dt);
      if (!running) hint = null;
      else if (S.practice && (hintT -= dt) <= 0) { hintT = 0.3; guide(); }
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
      if (scene) {
        const view = { drags: drags.filter((d) => d.moved).map((d) => ({ ...d, ...local(d.x, d.y) })), can: (src, id) => G.check(S, src, id).ok, pop };
        scene.sync(book && demoS ? demoS : S, view, running || book ? dt : dt * 0.3);
        scene.render();
        frame++;
      }
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { if (document.hidden) { drags = []; S.dragKettle = false; } };
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); S.dragKettle = false; delete window.__cafeAdv; delete window.__cafeAt; };
  });
  $effect(() => {
    if (!canvas || !stageEl) return;
    const sc = createScene(canvas);
    if (!untrack(() => ICONS.toast)) try { Object.assign(ICONS, makeIcons(Object.keys(G.MENU))); } catch {}
    const fit = () => sc.resize(stageEl.clientWidth, stageEl.clientHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stageEl);
    scene = sc;
    return () => { ro.disconnect(); sc.destroy(); scene = null; };
  });
  $effect(() => { frame; if (stageEl) tidyBubbles(stageEl); }); // 位置が決まったあと、描かれる前にずらす
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} />

{#snippet bar(p)}
  <div class="bar" class:show={p !== null}><i style="transform:scaleX({p ?? 0})"></i></div>
{/snippet}

<div class="shop" bind:this={root} class:dragging={drags.length > 0}>
  <div class="col">
    {#if S.practice}<PracticeBar {S} {ui} {text} />{:else}<Bar {S} {day} {goal} {ui} time={G.clockText(S)} p={G.dayProgress(S)}>
      {#if G.peakOf(S)}{@const pk = G.peakOf(S)}<span class="pk" title="{pk.name}のピーク: {G.ITEM_NAME[pk.k]}が人気"><Cup k={pk.k} size={18} chip /><small>人気</small></span>{/if}
    </Bar>{/if}
    <!-- お店（3D） -->
    <div class="stage" bind:this={stageEl} role="application" aria-label="カウンター" onpointerdown={stageDown}>
        <canvas bind:this={canvas}></canvas>
        {#if scene && frame >= 0 && !book}
          {#if G.lastOrder(S) && S.phase === 'open'}<div class="lo">ラストオーダー</div>{/if}
          {#if G.isPrep(S)}<div class="lo prep">仕込み時間<small>開店まで あと{G.prepLeft(S)}分</small></div>{/if}
          {#each S.cust as c (c.id)}
            {@const p = pr('cust:' + c.id)}
            {#if p && !c.leave}
              <div class="bub" class:big={c.big} class:can={can('cust:' + c.id)} class:over={isOver('cust:' + c.id)} style="left:{p.x}px;top:{S.practice ? Math.max(p.y, 66) : p.y}px">
                {#if c.big}<b class="bigt">たくさん</b>{/if}
                <div class="ois" class:many={c.order.length > 3} class:tall={c.order.length === 3 && G.seats(S) > 3}>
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
            {@const info = id === 'case' ? `×${S.st.case.n}` : id === 'toaster' && S.st.toaster.n ? `×${S.st.toaster.n}` : ''}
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
        {/if}
        {#if hint && !book}{#key hint.key}<div class="finger" class:hold={hint.hold} style="--x1:{hint.x1}px;--y1:{hint.y1}px;--x2:{hint.x2}px;--y2:{hint.y2}px"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 30 C8 26 5 21 5 18 c0 -2 3 -2 4 0 l2 3 V5 c0 -3 4 -3 4 0 v9 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v7 c0 4 -2 7 -4 9 Z" fill="#fff" stroke="#3b2416" stroke-width="1.6" stroke-linejoin="round" /></svg></div>{/key}{/if}
        {#if staff.length}<div class="crew">{#each staff as s (s.id)}<span class="sf" class:busy={s.busy()} title={s.name}><Person look={STAFF_LOOK[s.id]} mood={s.busy() ? 'ok' : 'happy'} size={30} /></span>{/each}</div>{/if}
      </div>
    <div class="foot">
      {#if S.practice}<PracticeFoot {ui} book={() => openBook(S.practice)} bookLabel="作り方" />{:else}
      {#if !S.finale}<button class="btn shopbtn" class:glow={canBuy} onclick={ui.grow}>🛒 お店を育てる{#if canBuy}<span class="dot"></span>{/if}</button>{/if}
      <button class="btn recbtn" class:glow={unseen.length > 0} onclick={() => openBook()}>📖 作り方</button>
      {/if}
    </div>
  </div>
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
          <button class="btn go" onclick={closeBook}>{unseen.length ? 'つぎの新メニューへ' : S.practice ? '練習する' : '営業する'}</button>
          {#if !S.practice && !S.finale}<button class="btn ghost" onclick={() => ui.startPractice(book)}>🔰 これを練習する</button>{/if}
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
</div>
