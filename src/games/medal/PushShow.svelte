<script>
  // ボーナスプッシュの演出。獲得したメダルを見せる（show）→ 台の奥へ落とす（drop）→ 押しながら連チャン抽選（push）→ 結果（result）
  // 進行は engine.js の updatePush が決め、ここは見せるだけ
  let { show } = $props();
  const COINS = Array.from({ length: 14 }, (_, i) => ({ x: Math.round(Math.cos(i * 2.4) * (60 + (i % 4) * 28)), y: -50 - (i % 5) * 16, d: 1.25 + i * 0.05 }));
  let count = $state(0);
  $effect(() => {
    if (show.phase !== 'show') return;
    count = 0;
    let id;
    const start = setTimeout(() => { id = setInterval(() => { if (++count >= show.n) clearInterval(id); }, 45); }, show.again ? 300 : 1350);
    return () => { clearTimeout(start); clearInterval(id); };
  });
</script>

{#if show.phase === 'show'}
  <div class="show" class:again={show.again} role="status" aria-label="ボーナスプッシュ メダル {show.n} 枚">
    <div class="rays"></div>
    <svg viewBox="0 0 320 170" aria-hidden="true">
      <g class="lamp" transform="translate(4 74)">
        <path d="M34 40q-26-10-26 10t34 14M42 44q38-22 76 0q14-14 34-18q-8 30-38 36q-12 14-34 14T46 62q-10-8-4-18z" fill="#f0be4a" stroke="#8a4f10" stroke-width="3" />
        <path d="M60 34q20-16 40 0z" fill="#a855ff" stroke="#8a4f10" stroke-width="3" /><circle cx="80" cy="20" r="5" fill="#f0be4a" /><path d="M58 78h44l6 8H52z" fill="#f0be4a" stroke="#8a4f10" stroke-width="3" />
      </g>
      {#if !show.again}
        <g class="gem"><path d="M-16 -8 L-8 -18 H8 L16 -8 L0 18Z" fill="#7a22ff" stroke="#fff" stroke-width="2" stroke-linejoin="round" /><path d="M-16 -8 H16 M-8 -18 L-5 -8 L0 18 L5 -8 L8 -18" stroke="#fff9" fill="none" /></g>
      {/if}
      <g class="smoke">{#each [[150, 84, 13], [138, 66, 17], [118, 48, 21], [90, 40, 25]] as [cx, cy, r]}<circle {cx} {cy} {r} fill="#b98bff" />{/each}</g>
    </svg>
    <span class="genie">🧞</span>
    {#each COINS as c}<span class="coin" style="--x:{c.x}px; --y:{c.y}px; animation-delay:{show.again ? c.d - 1.1 : c.d}s">🪙</span>{/each}
    <div class="get"><small>{show.again ? `${show.chain}連チャン!` : show.rescue ? 'ランプの精の助け!' : 'BONUS PUSH!'}</small><b>{count}<i>枚</i></b></div>
  </div>
{:else}
  <div class="strip {show.phase}ing" class:win={show.phase === 'result' && show.win} role="status">
    {#if show.phase === 'drop'}<b>🪙 {show.left}</b>台の奥へ
    {:else if show.phase === 'push'}連チャン抽選<span class="roll"><i>もう1回</i><i>おわり</i></span>
    {:else}<b>{show.win ? 'もう1回!' : 'おわり'}</b>{#if !show.win && show.chain > 1}{show.chain}連チャン{/if}{/if}
  </div>
{/if}

<style>
  .show {
    position: absolute; left: 50%; top: 6px; transform: translateX(-50%); width: min(calc(100% - 12px), 420px); height: min(44cqh, 220px);
    overflow: hidden; pointer-events: none; border-radius: var(--r-md); border: 3px solid #f0be4a;
    background: radial-gradient(circle at 50% 60%, #7a2bd6, #2a0d5f 70%); box-shadow: 0 0 34px #a855ff; animation: open .3s cubic-bezier(.2, .9, .3, 1.1);
  }
  @keyframes open { from { transform: translateX(-50%) scale(.3); opacity: 0; } }
  .rays { position: absolute; inset: -60%; background: repeating-conic-gradient(#ffd23f30 0 10deg, transparent 10deg 24deg); animation: spin 14s linear infinite; }
  @keyframes spin { to { transform: rotate(1turn); } }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .lamp { transform-box: fill-box; }
  .show:not(.again) .lamp path { animation: shake .12s linear .75s 5; }
  @keyframes shake { 50% { transform: translate(2px, -3px); } }
  /* 紫のジュエルがランプに吸いこまれる */
  .gem { animation: fly .85s ease-in both; }
  @keyframes fly { 0% { transform: translate(290px, 10px) scale(1.6); } 60% { transform: translate(200px, 30px) scale(1.5) rotate(200deg); } 100% { transform: translate(84px, 96px) scale(.1) rotate(420deg); opacity: 0; } }
  .smoke circle { opacity: 0; transform-box: fill-box; transform-origin: center; animation: puff .8s ease-out 1s both; }
  .again .smoke circle { animation-delay: 0s; }
  .smoke circle:nth-child(2) { animation-delay: 1.08s; } .smoke circle:nth-child(3) { animation-delay: 1.16s; } .smoke circle:nth-child(4) { animation-delay: 1.24s; }
  .again .smoke circle:nth-child(n) { animation-delay: 0s; }
  @keyframes puff { 0% { transform: scale(.1); opacity: 0; } 40% { opacity: .85; } 100% { transform: scale(1.5); opacity: 0; } }
  .genie { position: absolute; left: 28%; top: 7%; font-size: clamp(48px, 20cqh, 84px); line-height: 1; animation: genie .5s cubic-bezier(.2, .9, .3, 1.3) 1.15s both; }
  .again .genie { animation-delay: 0s; }
  @keyframes genie { from { transform: translate(60%, 80%) scale(.1); opacity: 0; } to { transform: translate(-50%, 0); } }
  .coin { position: absolute; left: 40%; top: 58%; font-size: 24px; line-height: 1; opacity: 0; animation: coin .95s cubic-bezier(.2, .7, .5, 1) both; }
  @keyframes coin { 0% { transform: translate(-50%, 0) scale(.4); opacity: 0; } 15% { opacity: 1; } 50% { transform: translate(calc(var(--x) * .7), var(--y)) rotate(240deg); opacity: 1; } 100% { transform: translate(var(--x), 90px) rotate(520deg); opacity: 0; } }
  .get { position: absolute; left: 50%; right: 4px; top: 50%; margin-top: -40px; text-align: center; font-weight: 900; line-height: 1; color: #ffd23f; text-shadow: 0 0 14px #ff2f9a, 0 3px 0 #3a0d1e; animation: pop .35s cubic-bezier(.2, .9, .3, 1.4) 1.3s both; }
  .again .get { animation-delay: .1s; }
  @keyframes pop { from { transform: scale(.2); opacity: 0; } }
  .get small { display: block; font-size: 16px; color: #fff; letter-spacing: .06em; }
  .get b { font-size: 54px; font-variant-numeric: tabular-nums; } .get i { font-style: normal; font-size: 24px; margin-left: 2px; }

  .strip {
    position: absolute; left: 50%; top: 8px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 4px 18px; white-space: nowrap; pointer-events: none;
    border-radius: var(--r-pill); border: 3px solid #f0be4a; background: #3d1478; color: #fff; font-weight: 900; box-shadow: 0 0 20px #a855ff;
  }
  .strip b { color: #ffd23f; font-size: 20px; }
  .roll { display: inline-block; height: 1.6em; line-height: 1.6em; overflow: hidden; color: #ffd23f; }
  .roll i { display: block; font-style: normal; text-align: center; animation: roll .22s steps(2, jump-none) infinite; }
  @keyframes roll { to { transform: translateY(-100%); } }
  .win { background: #c2185b; animation: win .2s steps(2) 5; }
  @keyframes win { 50% { filter: brightness(1.7); } }
  @media (prefers-reduced-motion: reduce) { .rays { animation: none; } }
</style>
