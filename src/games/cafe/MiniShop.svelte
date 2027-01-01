<script>
  // パン屋・花屋・洋食屋・本屋の1日。遊びの決まりは shops/*.js、並べ方は shop3d.js。ここは指の操作と、上に重ねる文字
  import { onMount, untrack } from 'svelte';
  import * as C from './shops/core.js';
  import { DEFS, SHOP_OF } from './story.js';
  import { orderOf as bakeOrder, MENU as BM } from './shops/bakery.js';
  import { orderOf as grillOrder, special as todays, MENU as GM } from './shops/grill.js';
  import { orderOf as flowerOrder, MENU as FM, orderIcon, event as flowerEvent, recipes } from './shops/flower.js';
  import { SCENES } from './shops/custom.js';
  import { tidyBubbles } from './bubbles.js';
  import Bouquet from './Bouquet.svelte';
  import FlowerGuide from './FlowerGuide.svelte';
  import { GENRE, MOOD, LEN } from './shops/book.js';
  import { createShopScene, shopIcons, loadFiles } from './shop3d.js';
  import { ICONS } from './icons.svelte.js';
  import { CAST } from './people.js';
  import Person from './Person.svelte';
  import Bar from './Bar.svelte';
  import PracticeBar from './PracticeBar.svelte';
  import PracticeFoot from './PracticeFoot.svelte';
  import { tell } from './practice.js';

  let { S, day, goal, ui, stop = false, dishes = [] } = $props();
  const { audio, say } = ui;
  const D = DEFS[S.id], yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
  let how = $state(!S.seenHow), card = $state(null), hint = $state(null);
  let special = $state(null), book = $state(false); // 特注の相談 / 花図鑑。どちらも時計が止まる
  let text = $state(''); // 練習のお手本の文
  let fx = $state([]), drags = $state([]);
  let root, stageEl = $state(), canvas = $state(), scene = $state.raw(null), frame = $state(0);
  let now = 0, lastAct = 0, sndAt = 0;
  let opening = $state(false); // 開店の看板を裏返している間。時計もお客さんも止めておく
  const asking = $derived(!stop && !how && !!D.askSpecial?.(S)); // 洋食屋: 今日のおすすめを選ぶ間。時計は止まる
  const spec = $derived(S.id === 'grill' ? todays(S) : null);
  const running = $derived(!stop && !how && !card && !special && !book && !opening && !asking && S.phase === 'open');
  const canBuy = $derived(C.shopList(D, S).some((x) => S.coins >= x.price));
  const orderOf = { bakery: bakeOrder, grill: grillOrder, flower: flowerOrder }[S.id];
  const KEYS = S.id === 'bakery' ? Object.fromEntries(Object.keys(BM).map((k) => [k, 'bread:' + k])) : S.id === 'grill' ? Object.fromEntries(Object.keys(GM).map((k) => ['g_' + k, 'dish:' + k])) : S.id === 'flower' ? Object.fromEntries(Object.keys(FM).map((k) => ['fl_' + k, orderIcon(k)])) : {};
  const pre = { grill: 'g_', flower: 'fl_' }[S.id] || '', M = { grill: GM, flower: FM }[S.id] || BM;
  const ev = $derived(S.id === 'flower' ? flowerEvent(S) : null);
  const icon = (k) => ICONS[pre + k];
  const items = $derived((frame, scene ? D.view(S) : []));
  const isMenu = (x) => x.cat === 'メニュー';
  const hows = $derived([...(D.first ? [D.first] : []), ...D.SHOP.filter((x) => x.how && C.has(S, x.id)).sort((a, b) => isMenu(b) - isMenu(a))]); // はじめからある料理と、買った物の作り方・使い方。作り方が先
  const worker = $derived(D.SHOP.find((x) => x.id === 'staff'));
  const patColor = (r) => (r > 0.5 ? '#5ccf7a' : r > 0.25 ? '#ffc43d' : '#ff5d5d');
  const pr = (k) => (frame, scene?.project(k));
  function ois(c) { const o = orderOf(c), l = [...o.left], m = [...o.coming]; return o.all.map((k) => { let i = l.indexOf(k); if (i >= 0) { l.splice(i, 1); return { k, s: '' }; } i = m.indexOf(k); if (i >= 0) { m.splice(i, 1); return { k, s: 'coming' }; } return { k, s: 'got' }; }); }
  const TAG = { g: (v) => GENRE[v].join(''), m: (v) => MOOD[v].join(''), l: (v) => LEN[v][1] };

  // ---------- 指 ----------
  const local = (x, y) => { const r = stageEl.getBoundingClientRect(); return { x: x - r.left, y: y - r.top }; };
  const okTo = (src, id) => C.check(D, S, src, id).ok;
  function stageDown(e) {
    if (!scene || !running || e.button > 0 || drags.length >= 2) return;
    const l = local(e.clientX, e.clientY), src = e.target.closest?.('.bub')?.dataset.src || scene.pick(l.x, l.y); // 吹き出しの「タップで聞く」も、お客さんと同じ
    if (!src || drags.some((d) => d.src === src)) return;
    e.preventDefault(); audio.unlock(); stageEl.setPointerCapture?.(e.pointerId);
    drags.push({ id: e.pointerId, src, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, over: null, live: C.canDrag(D, S, src), holding: false });
  }
  // 花屋: 束ねる台の花は、バケツのほうへ動かすだけで、元のバケツへ戻る（ぴったり重ねなくてよい）
  function homeward(src, l, z) {
    const h = D.home?.(S, src); if (!h || (z[0] && !/^(f|vat):/.test(z[0]))) return null;
    const a = scene.project('src:' + src), b = scene.project('drop:' + h);
    return a && b && l.y < a.y + (b.y - a.y) * 0.35 ? h : null;
  }
  function move(e) {
    const d = drags.find((x) => x.id === e.pointerId); if (!d) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.moved && Math.hypot(d.x - d.sx, d.y - d.sy) > 8) d.moved = true;
    if (d.moved && d.live) { const l = local(d.x, d.y), z = scene.zoneAt(l.x, l.y, d.src); d.over = z.find((id) => okTo(d.src, id)) || homeward(d.src, l, z) || z[0] || null; }
  }
  function up(e) {
    const d = drags.find((x) => x.id === e.pointerId); if (!d) return;
    drags = drags.filter((x) => x !== d); lastAct = now; hint = null;
    if (e.type === 'pointercancel') return; // 通知などで指が途切れたときは、何もしない
    let r;
    if (!d.moved) {
      r = D.tap?.(S, d.src, emit);
      if (r?.card) { card = r.card; audio.play('tap'); return; }
      if (r?.special) { consult(r.special); return; }
      if (!r && d.live) say('ドラッグして運ぼう');
    } else if (d.live && d.over && !d.held && C.canDrag(D, S, d.src)) { r = C.drop(D, S, d.src, d.over, emit); if (r?.hold) return; }
    if (r && !r.ok && r.msg) { say(r.msg); audio.play('no'); }
  }

  function undo(id) { if (!running || drags.length) return; audio.unlock(); D.undo(S, id, emit); lastAct = now; hint = null; } // 花屋: 水切り台の花を戻す
  function consult(id) { special = S.cust.find((c) => c.id === id && !c.leave) || null; hint = null; audio.play('arrive'); }
  function endConsult() {
    const left = S.practice && special.leave && !special.mood; // 練習で断ったら、つぎの相談のお客さんに替える
    special = null; lastAct = now; ui.save(); if (left) ui.practice.again();
  }

  // ---------- できごと ----------
  let fxId = 0, signT = 0;
  function addFx(cid, text, kind) { const id = ++fxId; fx = [...fx, { id, cid, text, kind }]; setTimeout(() => (fx = fx.filter((f) => f.id !== id)), 1500); }
  function emit(e, x) {
    if (e === 'pay' && S.practice) { const h = S.cust.find((c) => c.id === x.cid)?.hearts; addFx(x.cid, h != null ? '♥'.repeat(h) || 'うーん…' : 'できた！', 'tip'); ui.practice.done(h); audio.play('pay'); return; }
    if (e === 'pay') { const c = S.cust.find((c) => c.id === x.cid); addFx(x.cid, (c?.hearts != null ? '♥'.repeat(c.hearts) + ' ' : '') + '+' + yen(x.amount), x.tip > 0 ? 'tip' : ''); audio.play('pay'); return; }
    if (e === 'open') {
      audio.play('arrive');
      if (S.id !== 'grill') { say('開店！ いらっしゃいませ'); return; }
      drags = []; opening = true; signT = setTimeout(() => { opening = false; lastAct = now; }, 2100); return;
    }
    if (e === 'allout') { say(x.noVeg ? '切った野菜がなくなった。今日は早めに閉店' : '全部売り切れ。今日は早めに閉店'); audio.play('no'); return; }
    if (e === 'soldout') { say(`${x.noVeg ? '切った野菜がなくなった。' : ''}${x.names}は、本日売り切れ`); audio.play('no'); return; }
    if (e === 'swap') { say(x); audio.play('no'); return; }
    if (e === 'angry') addFx(x, '帰っちゃった…', 'bad');
    if (e === 'close') { ui.end(); }
    audio.play({ staffServe: 'give', angry0: 'no', stale: 'no' }[e] || e);
  }
  function pick(k) { D.pickSpecial(S, k); audio.unlock(); audio.play('set'); lastAct = now; ui.save(); }
  function closeHow() { how = false; S.seenHow = true; audio.unlock(); lastAct = now; ui.save(); }

  onMount(() => {
    window.__cafeAdv = () => (running ? D.advise(S) : null); // 自動テスト用
    window.__cafeAt = (k) => { const p = scene?.project(k), r = stageEl?.getBoundingClientRect(); return p && r ? [r.left + p.x, r.top + p.y] : null; };
    let raf, last = performance.now(), hintT = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      if (t - last < (running || drags.length ? 1000 / 75 : 1000 / 15)) return;
      const dt = Math.min(0.1, (t - last) / 1000); last = t; now = t / 1000;
      if (running) {
        C.tick(D, S, dt, emit);
        for (const d of drags) {
          d.holding = !!(d.live && d.moved && d.over && D.hold && C.check(D, S, d.src, d.over).hold && D.hold(S, dt, d.src, d.over, emit));
          if (d.holding) { d.held = true; if (now - sndAt > 0.45) { sndAt = now; audio.play(typeof D.holdSnd === 'function' ? D.holdSnd(d.src) : D.holdSnd); } }
        }
        // はじめの3人までと、手が止まったとき: つぎの操作を指で見せる
        if ((hintT -= dt) <= 0) {
          hintT = 0.3;
          const guide = S.practice && ui.practice.guide, adv = guide ? D.advise(S) : null;
          if (S.practice) text = guide ? tell(S, adv) : '';
          const a = drags.length ? null : S.practice ? adv : now - lastAct > (S.served < 3 ? 0.8 : 14) ? D.advise(S) : null;
          const key = a && (a.tap || a.from + a.to);
          if (!a) hint = null;
          else if (hint?.key !== key) {
            const p1 = scene?.project('src:' + (a.tap || a.from)), p2 = a.to ? scene?.project('drop:' + a.to) : p1;
            hint = p1 && p2 ? { key, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, tap: !!a.tap, hold: !!a.hold } : null;
          }
        }
      } else hint = null;
      if (scene) {
        scene.sync(S, { drags: drags.filter((d) => d.moved && d.live).map((d) => ({ ...d, ...local(d.x, d.y) })), can: okTo }, dt);
        scene.render(); frame++;
      }
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { if (document.hidden) drags = []; };
    document.addEventListener('visibilitychange', vis);
    return () => { clearTimeout(signT); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); delete window.__cafeAdv; delete window.__cafeAt; };
  });
  $effect(() => {
    if (!canvas || !stageEl) return;
    const sc = createShopScene(canvas, D), fit = () => sc.resize(stageEl.clientWidth, stageEl.clientHeight);
    fit(); const ro = new ResizeObserver(fit); ro.observe(stageEl); scene = sc;
    // S は読まない: 練習のやり直しで S が替わっても、3D を作り直さないように
    const files = { bakery: ['bread_shoku', 'bread_anpan', 'bread_croi', 'bread_melon'], grill: ['dish_hamb', 'dish_omu', 'dish_napo'], flower: [] }[D.id];
    // 注文の絵は、モデルが読めてから作る（読めるまでは文字）
    if (files && !untrack(() => icon(Object.keys(M)[0]))) loadFiles(files).then(() => shopIcons(KEYS)).then((x) => Object.assign(ICONS, x), () => {});
    return () => { ro.disconnect(); sc.destroy(); scene = null; };
  });
  const nameOf = (k) => M[k].name;
  $effect(() => { frame; if (stageEl) tidyBubbles(stageEl); }); // 位置が決まったあと、描かれる前にずらす
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} />

{#snippet oi(k, size)}{#if icon(k)}<img src={icon(k)} width={size} height={size} alt={nameOf(k)} draggable="false" />{:else}<small class="oin">{nameOf(k)}</small>{/if}{/snippet}

<div class="shop mini" bind:this={root} class:dragging={drags.some((d) => d.moved)}>
  <div class="col">
    {#if S.practice}<PracticeBar {S} {ui} {text} />{:else}<Bar {S} {day} {goal} {ui} time={C.clockText(S)} p={C.dayProgress(S)}><span class="pk">{SHOP_OF[S.id].icon}</span></Bar>{/if}
    <div class="stage" bind:this={stageEl} role="application" aria-label={D.name} onpointerdown={stageDown}>
      <canvas bind:this={canvas}></canvas>
      {#if scene && frame >= 0}
        {#if S.st.all && S.phase === 'open'}<div class="lo">{S.st.all === 'veg' ? '野菜切れ' : '全品売り切れ'}・まもなく閉店</div>{:else if C.lastOrder(S) && S.phase === 'open'}<div class="lo">ラストオーダー</div>{/if}
        {#if C.isPrep(S)}<div class="lo prep">仕込み時間<small>開店まで あと{C.prepLeft(S)}分</small></div>{/if}
        {#if C.canOpen(D, S)}<button class="btn openbtn" onpointerdown={(e) => e.stopPropagation()} onclick={() => { C.openNow(D, S); lastAct = now; }}>もう開店する</button>{/if}
        {#if opening}<div class="osign" role="status"><div class="rope"></div><div class="plate"><b class="cl">CLOSED<small>仕込み中</small></b><b class="op">OPEN<small>いらっしゃいませ</small></b></div></div>{/if}
        {#if ev}<div class="lo ev" class:pre={C.isPrep(S)}>🎏 {ev.name}<small>{ev.say}がよく売れる日</small></div>{/if}
        {#if spec}<div class="lo ev osu">📋 本日のおすすめ<small>{nameOf(spec.k)}</small></div>{/if}
        {#if (S.id === 'bakery' || S.id === 'flower') && S.next.length && !C.lastOrder(S)}
          <div class="fore"><b>このあと</b>{#each S.next.slice(0, 3) as n, i (i)}<span>{#if n.sp}<b class="spn">📝</b>{/if}{#each n.want as k}{@render oi(k, 22)}{/each}</span>{/each}</div>
        {/if}
        {#each S.cust as c (c.id)}
          {@const p = pr('cust:' + c.id)}
          {#if p && !c.leave}
            {@const n = D.seats(S)}
            {#if c.sp}<button class="bub sp" style="left:{p.x}px;top:{p.y}px" onclick={() => running && consult(c.id)}><b>📝 特注の相談</b><span>{SCENES[c.sp.scene].name}</span><em>タップで聞く</em><div class="pat"><i style="transform:scaleX({Math.max(0, c.pat / c.patMax)});background:{patColor(c.pat / c.patMax)}"></i></div></button>
            {:else}<div class="bub" data-src={orderOf ? null : 'cust:' + c.id} class:say={!orderOf} class:can={drags.some((d) => d.moved && d.live && okTo(d.src, 'cust:' + c.id))} class:over={drags.some((d) => d.over === 'cust:' + c.id)} style="left:{p.x}px;top:{p.y}px;{orderOf ? '' : `width:min(${n > 3 ? 88 : n > 2 ? 116 : 150}px, calc(${100 / n}% - 5px))`}">
              {#if orderOf}
                <div class="ois" class:many={c.want.length > 3 && n < 4} class:tall={c.want.length > 2 && n > 3}>{#each ois(c) as o}<span class="oi {o.s}">{@render oi(o.k, 34)}{#if o.s === 'got'}<i>✓</i>{:else if o.s === 'coming'}<i class="run">…</i>{/if}</span>{/each}</div>
              {:else}
                <!-- 背の低い画面では、聞き終わったらまとめだけにして、本棚を隠さない -->
                {#each c.heard > 2 && stageEl.clientHeight < 480 ? [] : c.say.slice(0, c.heard) as [k, text]}<p class="hk">{text}</p>{/each}
                {#if c.heard < 3}<em>タップで聞く {c.heard}/3</em>{:else}<div class="ktags">{#each ['g', 'm', 'l'] as k}<span>{TAG[k](c.want[k])}</span>{/each}</div>{/if}
              {/if}
              <div class="pat"><i style="transform:scaleX({Math.max(0, c.pat / c.patMax)});background:{patColor(c.pat / c.patMax)}"></i></div>
            </div>{/if}
          {:else if p && c.mood !== 'angry' && c.mood}
            <svg class="emo" style="left:{p.x}px;top:{p.y}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 C4 15 1 11 3.5 6.8 C5.6 3.4 10 4 12 7.4 C14 4 18.4 3.4 20.5 6.8 C23 11 20 15 12 21 Z" fill={c.mood === 'love' ? '#ff5a7a' : c.mood === 'meh' ? '#b9aea4' : '#ffb13b'} stroke="#fff" stroke-width="1.5" /></svg>
          {/if}
        {/each}
        {#each fx as f (f.id)}{@const p = pr('cust:' + f.cid)}{#if p}<div class="fx {f.kind}" style="left:{p.x}px;top:{p.y}px">{f.text}</div>{/if}{/each}
        {#each items as v (v.id)}
          {@const p = v.label || v.sub || v.undo || v.bar != null || v.warn != null || v.cold != null ? pr('lab:' + v.id) : null}
          {#if p}
            <div class="sl" style="left:{p.x}px;top:{p.y}px">
              {#if v.bar != null}<div class="bar show"><i style="transform:scaleX({v.bar})"></i></div>{:else if v.cold != null}<div class="bar show cold"><i style="transform:scaleX({Math.min(1, v.cold)})"></i></div>{:else if v.warn != null}<div class="bar show warn"><i style="transform:scaleX({Math.min(1, v.warn)})"></i></div>{/if}
              {#if v.label}<span class={v.chip || ''}>{v.label}</span>{/if}{#if v.undo}<button class="undo" onpointerdown={(e) => e.stopPropagation()} onclick={() => undo(v.id)}>{v.undo}</button>{/if}{#if v.sub}<span class="sub2" class:hot={v.hot}>{v.sub}</span>{/if}
            </div>
          {/if}
          {#if v.tag}{@const q = pr('tag:' + v.id)}{#if q}<div class="tag" class:hot={v.hot || /！|焼けた|下げる|ふくらんだ|包もう|おけへ/.test(v.tag)} class:hr={v.tag[0] === '♥'} style="left:{q.x}px;top:{q.y}px">{v.tag}</div>{/if}{/if}
        {/each}
        {#if hint}
          {#key hint.key}<div class="finger" class:tap={hint.tap} class:hold={hint.hold} style="--x1:{hint.x1}px;--y1:{hint.y1}px;--x2:{hint.x2}px;--y2:{hint.y2}px"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 30 C8 26 5 21 5 18 c0 -2 3 -2 4 0 l2 3 V5 c0 -3 4 -3 4 0 v9 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v7 c0 4 -2 7 -4 9 Z" fill="#fff" stroke="#3b2416" stroke-width="1.6" stroke-linejoin="round" /></svg></div>{/key}
        {/if}
      {/if}
      {#if C.has(S, 'staff')}<div class="crew"><span class="sf" class:busy={S.fly.length > 0}><Person look={CAST[worker.look].look} mood="happy" size={30} /></span></div>{/if}
    </div>
    <div class="foot">
      {#if S.practice}<PracticeFoot {ui} book={() => (how = true)} bookLabel="やり方" />{:else}
        <button class="btn shopbtn" class:glow={canBuy} onclick={ui.grow}>🛒 お店を育てる{#if canBuy}<span class="dot"></span>{/if}</button>
        {#if S.id === 'flower'}<button class="btn recbtn" onclick={() => (book = true)}>📒 花図鑑</button>{/if}
        <button class="btn recbtn" onclick={() => (how = true)}>📖 やり方</button>
      {/if}
    </div>
  </div>

  {#if how}
    <div class="ov" role="dialog" aria-label="やり方">
      <div class="card news">
        <div class="big">{SHOP_OF[S.id].icon}</div>
        <h2>{SHOP_OF[S.id].kind}のやり方</h2>
        <div class="hows">
          {#if D.mixHow}<h3>🌷 花の用意と売り方</h3>{/if}
          {#if D.prepHow}
            <section class="hsec">
              <h3>🔪 開店前の仕込み</h3>
              <p>{D.prepHow.text}</p>
              {#each D.prepHow.list(S) as x (x.name)}<h4>{x.icon} {x.name} <small>{x.use}</small></h4><p>{x.how}</p>{/each}
            </section>
            <section class="hsec">
              <h3>🍳 メニュー別の作り方</h3>
              {#each hows.filter(isMenu) as x (x.id)}<h4>{x.icon} {x.name}</h4><ol>{#each x.how as h}<li>{h}</li>{/each}</ol>{/each}
            </section>
            <h3>🍽️ 盛りつけと片付け</h3>
          {/if}
          <ol>{#each D.how as h}<li>{h}</li>{/each}</ol>
          {#if D.mixHow}
            <section class="mixes" class:first={S.seenHow}>
              <h3>💐 ブーケの作り方</h3>
              <p>{D.mixHow(S)}</p>
              <ul>{#each recipes(S) as r (r.k)}
                <li class:shut={r.lack.length}>
                  {@render oi(r.k, 40)}
                  <div><b>{nameOf(r.k)} <small>{yen(M[r.k].price)}</small></b>
                    <span class="mixp">{#each r.parts as p (p.f)}<span>{@render oi(p.f, 24)}{nameOf(p.f)}<em>×{p.n}</em></span>{/each}</span>
                    {#if r.lack.length}<small class="lack">🔒 「お店を育てる」で{r.lack.map(nameOf).join('と')}を仕入れると作れる</small>{:else if r.off}<small class="lack">今日は花が並ばないので、お休み</small>{/if}</div>
                </li>{/each}</ul>
            </section>
          {/if}
          {#if D.how2}<h3>📝 特注アレンジ</h3><ol>{#each D.how2 as h}<li>{h}</li>{/each}</ol>{/if}
          {#each D.prepHow ? hows.filter((x) => !isMenu(x)) : hows as x (x.id)}
            <h3>{x.icon} {x.name}の{isMenu(x) ? '作り方' : '使い方'}</h3>
            <ol>{#each x.how as h}<li>{h}</li>{/each}</ol>
          {/each}
        </div>
        <p class="think">💡 {D.think}</p>
        <button class="btn go" onclick={closeHow}>{S.practice ? '練習する' : '営業する'}</button>
        {#if !S.practice}<button class="btn ghost" onclick={() => ui.startPractice()}>🔰 練習してみる</button>{/if}
      </div>
    </div>
  {/if}
  {#if asking}
    <div class="ov" role="dialog" aria-label="今日のおすすめを選ぶ">
      <div class="card osusume">
        <h2>今日のおすすめは？</h2>
        <p>選んだ料理の注文が増える。<br />材料を多めに仕込もう</p>
        <div class="osl">{#each D.specials(S) as x (x.k)}
          <button onclick={() => pick(x.k)}>{@render oi(x.k, 46)}<span><b>{nameOf(x.k)}{#if dishes.includes(x.k)}<i>目標</i>{/if}</b><small>{x.use}</small></span><em>注文の約{x.part}割{#if x.again}<small>前回と同じ</small>{/if}</em></button>
        {/each}</div>
        {#if S.prev}<p class="osp">前の営業日は{S.prev.served}人<br />残り: {S.prev.left.map(([n, v]) => n + v).join('、')}</p>{/if}
      </div>
    </div>
  {/if}
  {#if special}<Bouquet {S} c={special} {emit} play={audio.play} {say} onclose={endConsult} />{/if}
  {#if book}<FlowerGuide {S} onclose={() => (book = false)} />{/if}
  {#if card}
    <div class="ov" role="dialog" aria-label={card.title}>
      <button class="ovbg" aria-label="閉じる" tabindex="-1" onclick={() => (card = null)}></button>
      <div class="card">
        <div class="cover" style="background:#{card.color.toString(16).padStart(6, '0')}"><span>{GENRE[card.g][0]}</span><b>{card.title}</b></div>
        <p>{card.note}</p>
        <div class="ktags">{#each ['g', 'm', 'l'] as k}<span>{TAG[k](card[k])}</span>{/each}</div>
        <button class="btn go" onclick={() => { card = null; lastAct = now; }}>棚にもどす</button>
      </div>
    </div>
  {/if}
</div>
