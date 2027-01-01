<script>
  // カギが全部そろった時の文字。進行と3Dの演出は cascade.js と treasure.js が決め、ここは見せるだけ
  let { show } = $props();
  const falling = $derived(show.phase === 'fall');
  const loot = $derived(show.phase === 'loot');
</script>

<div class="show" class:loot role="status" aria-label={loot ? `財宝 ${show.n} 枚` : falling ? '黄金の滝' : 'カギがそろった'}>
  {#if show.phase !== 'back' && show.phase !== 'join'}<div class="edge"></div>{/if}
  {#if loot}<div class="flash"></div>{/if}
  {#if show.phase === 'keys'}
    <div class="text" aria-hidden="true"><strong>カギがそろった!</strong></div>
  {:else if falling}
    <div class="text" aria-hidden="true"><strong>黄金の滝</strong></div>
  {:else if loot}
    <div class="text" aria-hidden="true"><strong>財宝 獲得!!</strong></div>
  {/if}
  {#if falling && show.fell}
    <div class="count" aria-hidden="true"><b>{show.fell}<em>枚</em></b></div>
  {:else if loot}
    <div class="count" aria-hidden="true"><b class:full={show.done}>+{show.count}<em>枚</em></b></div>
  {/if}
</div>

<style>
  .show { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
  .edge { position: absolute; inset: 0; box-shadow: inset 0 0 70px 6px #ffae1e; opacity: .55; animation: in .5s ease-out; }
  .flash { position: absolute; inset: 0; background: radial-gradient(circle at 50% 60%, #fff, #ffe28a 35%, #ffae1e); opacity: 0; animation: flash .8s ease-out; }
  @keyframes flash { from { opacity: .8; } }
  @keyframes in { from { opacity: 0; } }
  .text, .count { position: absolute; left: 0; right: 0; top: 4%; text-align: center; white-space: nowrap; font-weight: 900; line-height: 1; }
  .count { top: auto; bottom: 3%; }
  strong, b {
    display: inline-block; font-weight: 900; color: #ffe28a; -webkit-text-stroke: .09em #4a2000; paint-order: stroke fill;
    text-shadow: 0 .06em 0 #4a2000, 0 0 .35em #ff9a1e, 0 0 .7em #ff9a1e;
  }
  strong { font-size: min(60px, 11.5cqw, 12cqh); letter-spacing: .03em; animation: slam .35s cubic-bezier(.2, .8, .3, 1.2) both; }
  b { font-size: min(64px, 13cqw, 12cqh); color: #fff; font-variant-numeric: tabular-nums; }
  .loot b { font-size: min(84px, 17cqw, 15cqh); }
  b.full { color: #ffe28a; animation: land .5s ease-out; }
  em { font-style: normal; font-size: .45em; margin-left: .1em; }
  @keyframes slam { from { transform: scale(2.6); opacity: 0; } }
  @keyframes land { 35% { transform: scale(1.35); } }
  @media (prefers-reduced-motion: reduce) { .flash, strong, b { animation: none !important; } }
</style>
