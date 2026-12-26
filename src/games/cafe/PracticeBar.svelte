<script>
  // 練習中の上の帯: おわる・作る物の切りかえ・お手本の文。ui.practice は Cafe.svelte の練習の操作
  import { SHOP_OF } from './story.js';
  import { drills } from './practice.js';
  let { S, ui, text = '' } = $props();
  const P = ui.practice, list = $derived(drills(S));
</script>

<div class="top">
  <button class="btn btn--icon back" aria-label="練習をおわる" onclick={P.end}>✕</button>
  <div class="clock"><span>🔰 <b>{SHOP_OF[S.id].kind}の練習</b></span><small class="pnote">お金と日数は変わりません</small></div>
</div>
{#if list.length > 1}
  <div class="drills" role="group" aria-label="練習する物">{#each list as x (x.k)}<button class:on={S.practice === x.k} aria-pressed={S.practice === x.k} onclick={() => P.pick(x.k)}>{x.name}</button>{/each}</div>
{/if}
<div class="goal ptell" aria-live="polite"><span class="gt">{P.guide ? text || '…' : 'お手本なしで作ってみよう'}</span></div>
