<script>
  // 物語の場面: 通りの 3D の上に、人物と言葉。タップで進む
  import { parse, SCENE_IDS } from './script.js';
  import { CAST } from './people.js';
  import Person from './Person.svelte';
  let { id, onend, onplace, play } = $props();
  const lines = parse(id);
  let i = $state(lines[0]?.place ? 1 : 0), n = $state(0), place = $state(lines[0]?.place || '');
  const L = $derived(lines[i]), text = $derived(L?.text || ''), who = $derived(L?.who);
  // 直前に話していた人も、うすく残しておく
  const other = $derived.by(() => { for (let k = i - 1; k >= 0 && !lines[k].place; k--) if (lines[k].who && lines[k].who !== 'me' && lines[k].who !== who) return lines[k]; return null; });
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
  <div class="cast">
    {#if who === 'me' ? other : who}
      {@const w = who === 'me' ? other.who : who}
      {#key w}<div class="ch r" class:dim={who === 'me' || !who}><Person look={CAST[w].look} mood={who === 'me' ? 'ok' : L.mood} size={150} /></div>{/key}
    {:else if other}<div class="ch r dim"><Person look={CAST[other.who].look} mood={other.mood} size={150} /></div>{/if}
    {#if who === 'me' || other}<div class="ch l" class:dim={who !== 'me'}><Person look={CAST.me.look} mood={who === 'me' ? L.mood : 'ok'} size={128} /></div>{/if}
  </div>
  <div class="tbox" class:nar={!who}>
    {#if who}<b class="nm">{CAST[who].name}</b>{/if}
    <p>{text.slice(0, n)}<span class="rest">{text.slice(n)}</span></p>
    {#if n >= text.length}<i class="tri">▼</i>{/if}
  </div>
</div>
