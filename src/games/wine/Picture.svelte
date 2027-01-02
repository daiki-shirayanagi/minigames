<script>
  // ワイングラスの絵。fill は注がれた量（0〜1）
  let { color = '#a31535', rim = undefined, fill = 0.6, bubbles = false, size = 64 } = $props();
  const uid = $props.id();
  // ボウルの内側は y=8（ふち）〜62（底）。ふちまでは注がない
  const top = $derived(62 - 46 * Math.max(0, Math.min(1, fill)));
</script>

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

<style>
  svg { display: block; flex: none; }
  .wine { transition: transform .7s cubic-bezier(.3, 1.2, .5, 1); }
  .bub { animation: rise 1.6s linear infinite; }
  @keyframes rise { from { transform: translateY(8px); opacity: 0; } 30% { opacity: .9; } to { transform: translateY(-32px); opacity: .9; } }
</style>
