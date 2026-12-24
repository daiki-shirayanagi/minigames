<script>
  // 物語の場面: 通りの 3D の上に、人物と言葉。タップで進む
  import { parse, castOf } from './script.js';
  import { CAST } from './people.js';
  import { createTalk } from './talk3d.js';
  let { id, onend, onplace, play } = $props();
  const lines = parse(id);
  let i = $state(lines[0]?.place ? 1 : 0), n = $state(0), place = $state(lines[0]?.place || '');
  const L = $derived(lines[i]), text = $derived(L?.text || ''), who = $derived(L?.who);
  // 直前に話していた人も、うすく残しておく
  const other = $derived.by(() => { for (let k = i - 1; k >= 0 && !lines[k].place; k--) if (lines[k].who && lines[k].who !== 'me' && lines[k].who !== who) return lines[k]; return null; });
  // 立っている人: 右に話し相手、左に店長
  const now = $derived.by(() => {
    const r = who && who !== 'me' ? { who, mood: L.mood, lit: true } : other ? { who: other.who, mood: who ? 'ok' : other.mood, lit: false } : null;
    const a = r ? [{ ...r, side: 1 }] : [];
    if (who === 'me' || other) a.push({ who: 'me', side: -1, mood: who === 'me' ? L.mood : 'ok', lit: who === 'me' });
    return a;
  });
  let el = $state(), canvas = $state();
  $effect(() => {
    if (!canvas || !el) return;
    const sc = createTalk(canvas, [...castOf(id)]), fit = () => sc.resize(el.clientWidth, el.clientHeight);
    fit(); const ro = new ResizeObserver(fit); ro.observe(el);
    let last = performance.now(), raf;
    const loop = (t) => { raf = requestAnimationFrame(loop); if (t - last < 1000 / 45) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (!document.hidden) sc.draw(now, n < text.length, dt); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); sc.destroy(); };
  });
  $effect(() => { onplace?.(place); });
  $effect(() => { const len = text.length; n = 0; const t = setInterval(() => { n++; if (n >= len) clearInterval(t); }, 28); return () => clearInterval(t); });
  function next() {
    if (n < text.length) { n = text.length; return; }
    play?.('tap');
    let k = i + 1;
    if (lines[k]?.place) { place = lines[k].place; k++; }
    if (k >= lines.length) onend(); else i = k;
  }
  const key = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); next(); } };
</script>

<svelte:window onkeydown={key} />
<div class="talk">
  <button class="tnext" aria-label="つぎへ" onclick={next}></button>
  {#key place}<div class="place">{place}</div>{/key}
  <button class="btn skip" onclick={onend}>とばす ▶▶</button>
  <div class="cast" bind:this={el}><canvas bind:this={canvas}></canvas></div>
  <div class="tbox" class:nar={!who}>
    {#if who}<b class="nm">{CAST[who].name}</b>{/if}
    <p>{text.slice(0, n)}<span class="rest">{text.slice(n)}</span></p>
    {#if n >= text.length}<i class="tri">▼</i>{/if}
  </div>
</div>
