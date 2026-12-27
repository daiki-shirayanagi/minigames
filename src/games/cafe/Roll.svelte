<script>
  // 思い出の場面を、順に流す（エンドロール。アルバムで1つだけ見返すときも同じ）。タップで先へ
  import { untrack } from 'svelte';
  import { createMemory, isGift } from './memory3d.js';
  import { createGift } from './gift3d.js';
  import { tellOf } from './memoryText.js';
  import { joy, bowOf } from './shops/custom.js';
  // list: 流す思い出 / decoOf: 店 → 内装のレベル / once: アルバムから1つだけ（自動で終わらない）
  let { list, decoOf, onend, play, once = false } = $props();
  let i = $state(0), out = $state(false), el = $state(), cv = $state(), giftEl = $state(), giftCv = $state(), view = $state.raw(null);
  const m = $derived(list[i]), T = $derived(tellOf(m));
  const SEC = (m) => (isGift(m) ? 10 : m.sales != null ? 4.5 : m.say ? 7.5 : 5.5); // 読む量に合わせる
  let at = 0, ended = false; // at: いまの場面が始まってからの秒数

  function run(v, box) {
    const fit = () => v.resize(box.clientWidth, box.clientHeight), ro = new ResizeObserver(fit); fit(); ro.observe(box);
    let raf, last = performance.now();
    const loop = (t) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (!document.hidden) v.render(dt); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); v.destroy(); };
  }
  function next() {
    if (out || ended) return;
    if (i >= list.length - 1) { ended = true; onend(); return; }
    out = true; setTimeout(() => { if (!ended) { i++; at = 0; out = false; } }, 420); // 暗くしてから、つぎへ
  }
  function skip() { ended = true; onend(); }
  $effect(() => {
    if (!cv || !el) return;
    const v = createMemory(cv); view = v;
    const end = run({ ...v, render(dt) { v.render(dt); at += dt; if (!once && at > SEC(m)) next(); } }, el);
    return () => { ended = true; end(); view = null; };
  });
  $effect(() => { const x = m; if (view) untrack(() => { view.show(x, decoOf(x.shop)); play('arrive'); }); });
  // 花屋の特注: 花束をわたす場面を、もう一度
  $effect(() => {
    if (!giftCv || !giftEl) return;
    const x = m;
    return untrack(() => run(createGift(giftCv, { items: x.B.items, paper: x.B.paper, bow: bowOf(x.B.paper, x.sp.scene), look: x.look, joy: joy(x.total), quiet: x.sp.scene === 'sonae', danger: x.sp.cat && x.B.items.some(([f]) => f === 'lily'), calm: true }), giftEl));
  });
</script>

<div class="mroll" class:out role="dialog" aria-label="思い出">
  <div class="mpic" bind:this={el}>
    <canvas bind:this={cv}></canvas>
    {#if isGift(m)}{#key i}<div class="mgift" bind:this={giftEl}><canvas bind:this={giftCv}></canvas></div>{/key}{/if}
  </div>
  <button class="tnext" aria-label={once ? '閉じる' : 'つぎの思い出へ'} onclick={next}></button>
  {#key i}
    <div class="mtext" aria-live="polite">
      <small>{T.icon} {T.when}</small>
      <h2>{#each T.titles as x}<span>{x}</span>{/each}</h2>
      {#each T.quote as q}<p class="mq">「{q}」</p>{/each}
      {#each T.body as b}<p>{#each b.split(/(?<=、)/) as x}<span>{x}</span>{/each}</p>{/each}
      {#if T.thanks}<p class="mq mth">「{T.thanks}」</p>{/if}
    </div>
  {/key}
  {#if once}<button class="btn skip" onclick={skip}>とじる</button>{:else}<span class="mnum">思い出 {i + 1}/{list.length}</span><button class="btn skip" onclick={skip}>とばす ▶▶</button>{/if}
</div>
