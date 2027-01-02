<script>
  // グラスとびんの絵。fill は注がれた量（0〜1）
  let { kind = 'glass', color = '#a31535', rim = undefined, fill = 0.6, bubbles = false, size = 64 } = $props();
  const uid = $props.id();
  // ボウルの内側は y=8（ふち）〜62（底）。ふちまでは注がない
  const top = $derived(62 - 46 * Math.max(0, Math.min(1, fill)));
  const BOTTLES = {
    bordeaux: 'M25 4h10v30c0 5 11 5 11 14v64c0 3-2 5-5 5H19c-3 0-5-2-5-5V48c0-9 11-9 11-14z',
    burgundy: 'M25 4h10v24c0 14 14 22 14 40v44c0 3-2 5-5 5H16c-3 0-5-2-5-5V68c0-18 14-26 14-40z',
  };
</script>

{#if BOTTLES[kind]}
  <svg viewBox="0 0 60 121" height={size} role="img" aria-label="ワインのびんのシルエット">
    <path d={BOTTLES[kind]} fill="#3f7a55" stroke="#9fd8b4" stroke-width="2" />
    <path d="M24 3h12v17H24z" fill="#8a1c3a" />
    <rect x="17" y="74" width="26" height="28" rx="2" fill="#f4ead6" />
    <path d="M21 82h18M23 88h14M25 94h10" stroke="#8b7a5e" stroke-width="2" />
  </svg>
{:else}
  <svg viewBox="0 0 60 104" height={size} role="img" aria-label="ワイングラス">
    <defs>
      <clipPath id="{uid}c"><path d="M14 8C8 34 12 62 30 62S52 34 46 8z" /></clipPath>
      <linearGradient id="{uid}g" x1="0" x2="1"><stop offset="0" stop-color={rim ?? color} /><stop offset=".3" stop-color={color} /><stop offset=".7" stop-color={color} /><stop offset="1" stop-color={rim ?? color} /></linearGradient>
    </defs>
    <g clip-path="url(#{uid}c)">
      <rect x="0" y="0" width="60" height="64" fill="#fff" opacity=".1" />
      <g class="wine" style="transform: translateY({top}px)">
        <rect x="0" y="0" width="60" height="64" fill="url(#{uid}g)" />
        <rect x="0" y="0" width="60" height="2.5" fill="#fff" opacity=".35" />
        {#if bubbles}
          {#each [[22, 0], [30, .7], [37, .3], [27, 1.1]] as [x, d]}
            <circle class="bub" cx={x} cy="34" r="1.5" fill="#fff" style="animation-delay: {d}s" />
          {/each}
        {/if}
      </g>
    </g>
    <path d="M14 8C8 34 12 62 30 62S52 34 46 8M30 62v34M16 98c4-3 24-3 28 0z" fill="none" stroke="#f6f4ff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M17 20c-2 12-1 22 3 29" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".5" />
  </svg>
{/if}

<style>
  svg { display: block; flex: none; }
  .wine { transition: transform .7s cubic-bezier(.3, 1.2, .5, 1); }
  .bub { animation: rise 1.6s linear infinite; }
  @keyframes rise { from { transform: translateY(8px); opacity: 0; } 30% { opacity: .9; } to { transform: translateY(-32px); opacity: .9; } }
</style>
