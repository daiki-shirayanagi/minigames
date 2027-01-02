<script>
  // ボトルとグラスの絵。産地ごとのびんの形と、ワインの色を見て覚える（銘柄のラベルは描かない）
  let { shape, glass, wine, name } = $props();
  const uid = $props.id();
  const D = {
    bordeaux: 'M25 4h10v31c0 6 10 6 10 16v62c0 4-2 6-5 6H20c-3 0-5-2-5-6V51c0-10 10-10 10-16z',
    burgundy: 'M25 4h10v22c0 15 12 23 12 41v46c0 4-2 6-5 6H18c-3 0-5-2-5-6V67c0-18 12-26 12-41z',
    flute: 'M26 2h8v30c0 15 8 23 8 42v39c0 4-2 6-4 6H22c-2 0-4-2-4-6V74c0-19 8-27 8-42z',
    sparkling: 'M24 8h12v20c0 14 12 21 12 38v46c0 5-2 7-6 7H18c-4 0-6-2-6-7V66c0-17 12-24 12-38z',
    half: 'M26 20h8v24c0 5 8 5 8 13v56c0 4-2 6-4 6H22c-2 0-4-2-4-6V57c0-8 8-8 8-13z',
  };
  const top = { flute: 2, half: 20, sparkling: 8 };
  const white = $derived(/^#[d-f]/.test(wine));
</script>

<svg viewBox="0 0 118 122" role="img" aria-label="{name}のボトルとグラスの絵">
  <clipPath id="{uid}b"><path d={D[shape]} /></clipPath>
  <clipPath id="{uid}g"><path d="M73 42h32c3 22-3 36-16 36s-19-14-16-36z" /></clipPath>
  <g clip-path="url(#{uid}b)">
    <rect width="60" height="122" fill={glass ?? '#dfe6ea'} />
    {#if !glass}<rect y="48" width="60" height="74" fill={wine} />{/if}
    <rect y={top[shape] ?? 4} width="60" height={shape === 'sparkling' ? 26 : 17} fill={white ? '#d8b45a' : '#8c2338'} />
    <rect x={shape === 'flute' || shape === 'half' ? 21 : 18} y="50" width="3" height="66" rx="1.5" fill="#fff" opacity=".22" />
    <rect y="74" width="60" height="30" fill="#f6efdf" />
    <path d="M24 81h12M22 87h16M25 97h10" stroke="#8a7a5c" stroke-width="1.6" /><path d="M0 76.500h60M0 101.500h60" stroke={white ? '#d8b45a' : '#8c2338'} stroke-width="1.2" />
  </g>
  {#if shape === 'sparkling'}<path d="M25 8c-1-6 11-6 10 0z" fill="#d9b98a" />{/if}
  <path d={D[shape]} fill="none" stroke="#fff" stroke-opacity=".4" />
  {#if shape === 'sparkling'}
    <path d="M82 30h14c2 28 0 48-7 48s-9-20-7-48z" fill="#fff" opacity=".12" />
    <path d="M81.600 42h14.800c.6 22-1.400 36-7.400 36s-8-14-7.400-36z" fill={wine} />
    {#each [[87, 70], [91, 64], [88, 57], [92, 52], [87, 47]] as [x, y] (y)}<circle cx={x} cy={y} r="1.300" fill="#fff" />{/each}
    <path d="M82 30h14c2 28 0 48-7 48s-9-20-7-48zM89 78v36M79 116h20" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-linecap="round" />
  {:else}
    <path d="M75 30h28c6 28 1 48-14 48s-20-20-14-48z" fill="#fff" opacity=".12" />
    <g clip-path="url(#{uid}g)"><rect x="66" y="54" width="46" height="30" fill={wine} /><ellipse cx="89" cy="54" rx="18" ry="3" fill="#fff" opacity=".22" /></g>
    <path d="M75 30h28c6 28 1 48-14 48s-20-20-14-48zM89 78v36M76 116h26" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-linecap="round" />
  {/if}
</svg>

<style>
  svg { display: block; width: 100%; }
</style>
