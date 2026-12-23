<script>
  // 物語の背景（章ごとの景色）。stars: 空にもどった星の割合 / walking: 砂丘が流れて旅をしている見せ方 / gem: 大宝石が浮かぶ
  let { scene, stars = 1, walking = false, gem = null, children } = $props();
  const LOOK = {
    dunes: { sky: ['#2b1055', '#b0407a', '#ffb35c'], back: '#8d3b63', mid: '#c9743f', front: '#e6a54e' },
    oasis: { sky: ['#071540', '#1b3f86', '#4aa0a8'], back: '#1a3a6e', mid: '#1d6a66', front: '#2f8d69' },
    canyon: { sky: ['#3a0d2e', '#a22a3c', '#ff9a56'], back: '#6d1f35', mid: '#94322f', front: '#bd5638' },
    palace: { sky: ['#0c0a3c', '#4a2a9a', '#e58fd0'], back: '#6a4bb8', mid: '#a98be0', front: '#ece0ff' },
  };
  const GEM = { topaz: '#ff8a00', sapphire: '#2a6dff', ruby: '#ff1f40' };
  const id = $props.id();
  const look = $derived(LOOK[scene]);
  const gemColors = $derived(!gem ? [] : gem === 'all' ? Object.values(GEM) : [GEM[gem]]);
  const STARS = Array.from({ length: 34 }, (_, i) => ({ x: (i * 131) % 360, y: (i * 53) % 92, r: 0.6 + (i % 3) * 0.45, d: (i % 7) * 0.4 }));
  // 横に2つ並べて流すので、左右の端の高さをそろえてある
  const BACK = 'M0 128 Q45 92 90 118 T180 112 T270 116 T360 128 V200 H0Z';
  const MID = 'M0 146 Q60 112 130 142 T250 134 T360 146 V200 H0Z';
  const FRONT = 'M0 172 Q90 148 180 170 T360 172 V200 H0Z';
  const ROCKS = 'M0 128 V84 h26 l6 14 h22 V70 h34 l5 22 h20 v22 h46 V78 h30 l8 18 h24 V62 h30 l6 30 h28 v14 h36 V84 h39 V200 H0Z';
  const CLOUDS = 'M0 172 q14-24 40-14 q18-26 48-10 q26-22 52 4 q30-22 56-2 q26-24 54 0 q30-20 52 4 q34-14 58 18 V200 H0Z';
</script>

<svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" class:walking aria-hidden="true">
  <defs>
    <linearGradient id="{id}s" x1="0" y1="0" x2="0" y2="1">
      {#each look.sky as c, i}<stop offset={[0, 0.5, 0.85][i]} stop-color={c} />{/each}
    </linearGradient>
    <radialGradient id="{id}g"><stop offset="0" stop-color="#fff" stop-opacity=".9" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
  </defs>
  <rect width="360" height="200" fill="url(#{id}s)" />
  {#each STARS.slice(0, Math.round(STARS.length * stars)) as s}<circle class="star" cx={s.x} cy={s.y} r={s.r} fill="#fff6d0" style:animation-delay="-{s.d}s" />{/each}
  <path d="M292 22 a18 18 0 1 0 14 30 a15 15 0 1 1 -14 -30Z" fill="#ffe9a3" />

  <g class="far">
    {#each [0, 360] as x}
      <g transform="translate({x} 0)">
        <path d={scene === 'canyon' ? ROCKS : BACK} fill={look.back} />
        {#if scene === 'palace'}
          <g fill="#ffd98a" stroke="#c98f2c" stroke-width="1">
            {#each [[150, 104, 1], [180, 92, 1.5], [214, 104, 1]] as [cx, cy, k]}
              <path d="M{cx - 9 * k} 134 V{cy} q{-3 * k} {-9 * k} {9 * k} {-20 * k} q{12 * k} {11 * k} {9 * k} {20 * k} V134Z" />
            {/each}
          </g>
        {/if}
      </g>
    {/each}
  </g>
  <g class="mid">
    {#each [0, 360] as x}
      <g transform="translate({x} 0)">
        <path d={MID} fill={look.mid} />
        {#if scene === 'oasis'}
          {#each [[60, 128], [82, 132], [226, 138], [318, 140]] as [px, py]}
            <path d="M{px} {py} q5 -18 1 -34" stroke="#3b2416" stroke-width="3.5" fill="none" />
            <path d="M{px + 1} {py - 34} q-16 -9 -22 5 q12 -5 22 -5 q-6 -15 -17 -14 q11 4 17 14 q5 -15 17 -12 q-11 3 -17 12 q15 -8 21 7 q-10 -7 -21 -7Z" fill="#0f4d3b" />
          {/each}
          <ellipse cx="150" cy="156" rx="54" ry="8" fill="#8fe6ff" opacity=".75" />
        {/if}
      </g>
    {/each}
  </g>
  <g class="near">
    {#each [0, 360] as x}<path transform="translate({x} 0)" d={scene === 'palace' ? CLOUDS : FRONT} fill={look.front} />{/each}
  </g>

  {#if walking}
    <g class="walker"><text transform="translate(150 180) scale(-1 1)" text-anchor="middle" font-size="46">🐪</text></g>
  {/if}
  {#each gemColors as c, i}
    <g transform="translate({180 + (i - (gemColors.length - 1) / 2) * 74} 82)">
      <g class="gem" style:animation-delay="{i * 0.25}s">
        <circle r="52" fill="url(#{id}g)" opacity=".7" />
        <path d="M-20 -10 L-10 -22 H10 L20 -10 L0 22Z" fill={c} stroke="#fff" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M-20 -10 H20 M-10 -22 L-6 -10 L0 22 L6 -10 L10 -22" stroke="#fff" stroke-opacity=".6" fill="none" />
      </g>
    </g>
  {/each}
  {@render children?.()}
</svg>

<style>
  svg { width: 100%; height: 100%; display: block; }
  .star { animation: twinkle 2.8s ease-in-out infinite; }
  @keyframes twinkle { 50% { opacity: .25; } }
  .walking .far { animation: flow 40s linear infinite; }
  .walking .mid { animation: flow 18s linear infinite; }
  .walking .near { animation: flow 7s linear infinite; }
  @keyframes flow { to { transform: translateX(-360px); } }
  .walker { animation: bob .5s ease-in-out infinite alternate; }
  @keyframes bob { from { transform: translateY(1px); } to { transform: translateY(-4px); } }
  .gem { animation: rise 1.4s cubic-bezier(.2, .9, .3, 1.2) both; }
  @keyframes rise { from { transform: translateY(90px) scale(.2); opacity: 0; } to { transform: none; opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .star, .far, .mid, .near, .walker { animation: none !important; } }
</style>
