<script>
  // ビッグジュエルの落下とジャックポットの文字と光。進行と3Dの演出は jackpot.js が決め、ここは見せるだけ
  let { show } = $props();
  const DROP = { ruby: ['ルビー', 'RED JACKPOT CHANCE'], sapphire: ['サファイア', 'BLUE JACKPOT 確定!'], topaz: ['トパーズ', 'TOWER CHANCE'] };
</script>

<div class="show {show.kind} {show.type}" class:open={show.open} role="status" aria-label={show.type === 'drop' ? `${DROP[show.kind][0]} ${DROP[show.kind][1]}` : `ジャックポット ${show.n} 枚`}>
  <div class="edge"></div>
  <div class="flash"></div>
  {#if show.open}<div class="flash"></div>{/if}
  <div class="text" aria-hidden="true">
    {#if show.type === 'drop'}
      <strong>{DROP[show.kind][0]}</strong><small>{DROP[show.kind][1]}</small>
    {:else}
      <small>{show.half ? 'HALF' : show.type === 'red' ? 'RED' : 'BLUE'}</small>
      <strong>{#each 'JACKPOT' as c, i}<i style:animation-delay="{i * 0.06}s">{c}</i>{/each}</strong>
    {/if}
  </div>
  {#if show.open}<div class="count" aria-hidden="true"><b class:full={show.count === show.n}>{show.count}<em>枚</em></b></div>{/if}
</div>

<style>
  .show { --a: #ff2a10; --b: #ffd23f; --ink: #4a0410; position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
  .sapphire { --a: #1f6bff; --b: #a8e6ff; --ink: #041a5a; }
  .topaz { --a: #ff8a00; --b: #fff0a0; --ink: #4a2000; }
  .edge { position: absolute; inset: 0; box-shadow: inset 0 0 70px 8px var(--a); opacity: .8; animation: in .4s ease-out; }
  .flash { position: absolute; inset: 0; background: radial-gradient(circle at 50% 60%, #fff, var(--b) 35%, var(--a)); opacity: 0; animation: flash .7s ease-out; }
  @keyframes flash { from { opacity: .85; } }
  @keyframes in { from { opacity: 0; } }
  .text, .count { position: absolute; left: 0; right: 0; top: 4%; display: flex; flex-direction: column; align-items: center; text-align: center; white-space: nowrap; font-weight: 900; line-height: 1; }
  .count { top: auto; bottom: 3%; }
  strong, b {
    font-weight: 900; color: var(--b); -webkit-text-stroke: .09em var(--ink); paint-order: stroke fill;
    text-shadow: 0 .06em 0 var(--ink), 0 0 .35em var(--a), 0 0 .7em var(--a);
  }
  strong { font-size: min(76px, 15cqw, 14cqh); letter-spacing: .03em; }
  strong i { display: inline-block; font-style: normal; }
  small { margin-bottom: 2px; font-size: min(34px, 7cqw, 7cqh); letter-spacing: .14em; color: #fff; -webkit-text-stroke: .12em var(--ink); paint-order: stroke fill; text-shadow: 0 0 .5em var(--a); }
  b { font-size: min(84px, 17cqw, 15cqh); font-variant-numeric: tabular-nums; color: #fff; }
  em { font-style: normal; font-size: .45em; margin-left: .1em; }
  .drop .text { top: 14%; animation: out .35s ease-in 1.8s forwards; }
  .drop small { margin-top: 8px; font-size: min(26px, 5.6cqw, 6cqh); letter-spacing: .06em; }
  @keyframes out { to { opacity: 0; } }

  /* 赤: 大きい文字が叩きつけられて、熱く脈打つ */
  .ruby strong, .topaz strong { animation: slam .32s cubic-bezier(.2, .8, .3, 1.2) both; }
  .red strong { animation: none; }
  .red strong i { animation: slam .3s cubic-bezier(.2, .8, .3, 1.2) both; }
  @keyframes slam { from { transform: scale(3.4) rotate(-6deg); opacity: 0; } }
  .red.open strong { animation: throb .5s ease-in-out infinite; }
  @keyframes throb { 50% { transform: scale(1.06); } }
  .red b { animation: slam .3s ease-out both; }
  .red b.full { animation: land .5s ease-out; color: var(--b); }
  @keyframes land { 35% { transform: scale(1.35); } }
  /* 青: 文字が下から浮かび、水面のようにゆれる */
  .sapphire strong { animation: float .7s cubic-bezier(.2, .8, .3, 1) both; }
  .blue strong { animation: none; }
  .blue strong i { animation: float .7s cubic-bezier(.2, .8, .3, 1) both; }
  .blue.open strong i { animation: wave 1.6s ease-in-out infinite; }
  @keyframes float { from { transform: translateY(.9em) scale(.8); opacity: 0; filter: blur(8px); } }
  @keyframes wave { 50% { transform: translateY(-.1em); } }
  .blue b { animation: float .5s ease-out both; }
  .blue .text { animation: in .4s; }
  @media (prefers-reduced-motion: reduce) { .flash, strong, strong i, b { animation: none !important; } }
</style>
