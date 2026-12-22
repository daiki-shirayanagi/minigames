<script>
  // 節目の章をクリアしたあとに出る、短い物語のアニメ（約9秒・タップでとじる）。文字は1場面2行だけ
  // n = 新しく始まる章。2: 灯が消えた / 5: 灯守りの王 / 8: オーロラ / 10: 冬の王
  import { onMount } from 'svelte';

  let { n, onclose } = $props();

  const LINES = {
    2: ['むかし、塔の灯が この地をあたためていた', '灯が消えて、冬が終わらなくなった'],
    5: ['灯守りの王は 最後の火をかかえて', 'ひとり 塔にこもった'],
    8: ['オーロラは 灯のなごり', '塔の火は まだ消えていない'],
    10: ['王は 冬の王になってしまった', 'みんなで 塔へ むかおう'],
  };
  const lines = $derived(LINES[n] || []);
  const STARS = Array.from({ length: 28 }, (_, i) => ({ x: (i * 67) % 360, y: (i * 29) % 110, r: 0.6 + (i % 3) * 0.4, d: (i * 0.37) % 3 }));
  const SNOW = Array.from({ length: 34 }, (_, i) => ({ x: (i * 41) % 100, d: (i * 0.29) % 4, s: 5 + (i % 4) * 1.4, z: 0.6 + (i % 3) * 0.3 }));
  const FOLK = [0, 1, 2, 3, 4];

  // 縦長の画面では、王と塔のあたりだけを、絵全体が入る大きさで下寄せに出す（上は夜空の色）
  let tall = $state(typeof innerWidth === 'number' && innerHeight > innerWidth * 1.1);
  let closing = $state(false);
  let born = 0;
  function close() {
    if (closing) return;
    closing = true;
    setTimeout(() => onclose?.(), 450);
  }
  function tap(e) {
    e.stopPropagation(); e.preventDefault();
    if (performance.now() - born > 700) close();
  }
  function key(e) { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(); }
  onMount(() => {
    born = performance.now();
    const t = setTimeout(close, 9800);
    return () => clearTimeout(t);
  });
</script>

<svelte:window onkeydown={key} onresize={() => (tall = innerHeight > innerWidth * 1.1)} />

<div class="scene s{n}" class:closing role="presentation" onpointerdown={tap}>
  <svg viewBox={tall ? '90 0 230 200' : '0 0 360 200'} preserveAspectRatio={tall ? 'xMidYMax meet' : 'xMidYMid slice'} aria-hidden="true">
    <defs>
      <linearGradient id="sky{n}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0b0a22" />
        <stop offset="1" stop-color="#24306a" />
      </linearGradient>
      <radialGradient id="glow{n}">
        <stop offset="0" stop-color="#fff3c0" />
        <stop offset=".35" stop-color="#ffb24a" stop-opacity=".8" />
        <stop offset="1" stop-color="#ff8a3a" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="ice{n}">
        <stop offset="0" stop-color="#e8fbff" />
        <stop offset=".4" stop-color="#7cd8ff" stop-opacity=".6" />
        <stop offset="1" stop-color="#7cd8ff" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="aur{n}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9dff7a" stop-opacity="0" />
        <stop offset=".5" stop-color="#7cf0c0" stop-opacity=".55" />
        <stop offset="1" stop-color="#c89bff" stop-opacity="0" />
      </linearGradient>
    </defs>

    <rect width="360" height="200" fill="url(#sky{n})" />
    <rect class="warm" width="360" height="200" fill="#ff9a4a" />
    {#each STARS as s}<circle class="star" cx={s.x} cy={s.y} r={s.r} style="animation-delay:{s.d}s" />{/each}

    {#if n === 8}
      <g class="aurora">
        <path class="a1" d="M-20 70 C 60 20, 120 90, 200 40 S 330 60, 380 30 L 380 80 C 300 110, 230 70, 180 100 S 40 100, -20 110 Z" fill="url(#aur{n})" />
        <path class="a2" d="M-20 50 C 80 10, 150 70, 230 30 S 340 40, 380 20 L 380 55 C 300 80, 240 50, 190 75 S 50 80, -20 85 Z" fill="url(#aur{n})" />
      </g>
    {/if}

    <!-- 遠くの山と、塔 -->
    <path d="M0 150 L50 112 L95 140 L150 98 L205 138 L250 110 L300 135 L360 104 L360 200 L0 200 Z" fill="#2c3d78" />
    <g class="tower">
      <polygon points="262,150 270,62 276,62 284,150" fill="#a9d6f2" />
      <polygon points="273,62 273,150 284,150 276,62" fill="#7fb2d8" />
      <polygon points="266,64 273,44 280,64" fill="#d8f2ff" />
      <rect x="270" y="96" width="6" height="9" rx="3" fill="#2c3d78" />
      <circle class="flame" cx="273" cy="40" r={n === 2 ? 40 : 16} fill="url(#glow{n})" />
      <circle class="core" cx="273" cy="41" r="3.2" fill="#fff6d0" />
    </g>
    <path d="M0 170 C 80 150, 160 165, 230 152 S 330 150, 360 158 L360 200 L0 200 Z" fill="#e6f1ff" />
    <path d="M0 184 C 90 172, 200 186, 360 174 L360 200 L0 200 Z" fill="#cfe2fa" />

    {#if n === 5 || n === 10}
      <!-- 灯守りの王 -->
      <g class="king">
        <polygon points="150,168 160,118 170,118 180,168" fill={n === 10 ? '#5aa8e0' : '#2f5fb8'} />
        <rect x="159" y="112" width="12" height="20" rx="4" fill={n === 10 ? '#cfefff' : '#f2e3c8'} />
        <circle cx="165" cy="104" r="8" fill={n === 10 ? '#dff6ff' : '#f6d9b8'} />
        <polyline points="157,97 159,90 162,95 165,88 168,95 171,90 173,97" fill={n === 10 ? '#bfeaff' : '#ffd24a'} stroke={n === 10 ? '#8fd0ff' : '#c8901a'} stroke-width="1" />
        {#if n === 10}
          <circle cx="162" cy="104" r="1.2" fill="#7cf0ff" /><circle cx="168" cy="104" r="1.2" fill="#7cf0ff" />
          <g class="shards">
            <polygon points="142,130 146,120 150,130" fill="#bfeaff" /><polygon points="180,124 184,112 188,124" fill="#bfeaff" />
            <polygon points="148,150 151,142 154,150" fill="#9fdcff" /><polygon points="176,150 179,140 182,150" fill="#9fdcff" />
          </g>
        {/if}
        <circle class="ember" cx="165" cy="124" r="11" fill="url(#glow{n})" />
        <circle cx="165" cy="124" r="2.4" fill="#fff6d0" />
      </g>
    {/if}

    {#if n === 10}
      <g class="folk">
        {#each FOLK as i}
          <g class="p" style="animation-delay:{i * 0.12}s">
            <g transform="translate({i * -14} {i % 2 ? 2 : 0})">
              <rect x="-4" y="160" width="8" height="10" rx="3" fill={['#ff8a3a', '#7cd8ff', '#9dff7a', '#ff6a8a', '#ffd24a'][i]} />
              <circle cx="0" cy="156" r="3.6" fill="#f6d9b8" />
            </g>
          </g>
        {/each}
      </g>
    {/if}
  </svg>

  <div class="snow">{#each SNOW as f}<i style="left:{f.x}%;animation-delay:{f.d}s;animation-duration:{f.s}s;--z:{f.z}"></i>{/each}</div>
  <div class="bars"><div class="bar top"></div><div class="bar bot"></div></div>
  <div class="cap">
    {#each lines as l, i}<p class="l{i}">{l}</p>{/each}
  </div>
</div>

<style>
  .scene {
    position: absolute; inset: 0; z-index: 12; overflow: hidden; background: #0b0a22; cursor: pointer;
    animation: scin .6s ease-out both;
  }
  .scene.closing { animation: scout .45s ease-in forwards; }
  @keyframes scin { from { opacity: 0; } }
  @keyframes scout { to { opacity: 0; } }
  svg { position: absolute; left: 0; right: 0; top: 0; bottom: max(calc(var(--caph, 1vh) * 16), 64px); width: 100%; height: calc(100% - max(calc(var(--caph, 1vh) * 16), 64px)); }
  svg * { transform-box: fill-box; transform-origin: center; }

  .warm { opacity: 0; mix-blend-mode: soft-light; }
  .star { fill: #fff; animation: tw 2.4s ease-in-out infinite alternate; }
  @keyframes tw { from { opacity: .25; } to { opacity: 1; } }
  .flame { animation: flick 1.6s ease-in-out infinite alternate; }
  @keyframes flick { from { transform: scale(.88); } to { transform: scale(1.08); } }

  /* 2: 灯があたためていた → 消えて、冬が来る */
  .s2 .warm { animation: warm 9s linear forwards; }
  @keyframes warm { 0%, 30% { opacity: .55; } 50%, 100% { opacity: 0; } }
  .s2 .flame { animation: flick 1.2s ease-in-out infinite alternate, out2 9s ease-in forwards; }
  .s2 .core { animation: out2 9s ease-in forwards; }
  @keyframes out2 { 0%, 34% { opacity: 1; } 48%, 100% { opacity: 0; } }
  .s2 .snow { animation: snowin 9s linear both; }
  @keyframes snowin { 0%, 44% { opacity: 0; } 60%, 100% { opacity: 1; } }

  /* 5: 王が火をかかえて、塔へ歩いていく */
  .s5 .king { animation: walk5 9s ease-in-out forwards; }
  @keyframes walk5 {
    0%, 22% { transform: translate(-60px, 0); opacity: 1; }
    80% { transform: translate(104px, -20px) scale(.35); opacity: 1; }
    92%, 100% { transform: translate(108px, -22px) scale(.3); opacity: 0; }
  }
  .ember { animation: flick 1s ease-in-out infinite alternate; }
  .s5 .flame { opacity: .35; }
  .s5 .core { opacity: .5; }

  /* 8: オーロラがゆれて、塔の火がまた少し強くなる */
  .aurora { animation: aurin 2s ease-out both; }
  .a1 { animation: wave 6s ease-in-out infinite alternate; }
  .a2 { animation: wave 5s ease-in-out -2s infinite alternate; }
  @keyframes aurin { from { opacity: 0; } }
  @keyframes wave { from { transform: translateX(-12px) scaleY(.9); } to { transform: translateX(12px) scaleY(1.15); } }
  .s8 .flame { animation: grow8 9s ease-in-out forwards, flick 1.3s ease-in-out infinite alternate; }
  @keyframes grow8 { 0%, 40% { opacity: .25; } 75%, 100% { opacity: 1; } }

  /* 10: 冬の王（氷のかけらがまわる）→ みんなが塔へ歩きだす */
  .s10 .king { animation: kingin 1.4s ease-out both; }
  @keyframes kingin { from { opacity: 0; transform: translateY(8px); } }
  .shards { animation: spin 6s linear infinite; transform-origin: 50% 50%; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .s10 .flame { opacity: .3; }
  .folk { animation: folk 9s ease-in-out forwards; }
  @keyframes folk { 0%, 40% { transform: translateX(-80px); opacity: 0; } 46% { opacity: 1; } 100% { transform: translateX(190px); opacity: 1; } }
  .folk .p { animation: hop .45s ease-in-out infinite alternate; }
  @keyframes hop { to { transform: translateY(-2px); } }

  .snow { position: absolute; inset: 0; pointer-events: none; }
  .snow i {
    position: absolute; top: -10px; width: 5px; height: 5px; border-radius: 50%; background: #fff; opacity: .85;
    transform: scale(var(--z)); animation: fall linear infinite;
  }
  @keyframes fall { to { transform: translate(18px, 105vh) scale(var(--z)); } }

  .bars { position: absolute; inset: 0; pointer-events: none; }
  .bar { position: absolute; left: 0; right: 0; height: calc(var(--caph, 1vh) * 10); background: #000; }
  .bar.bot { height: calc(var(--caph, 1vh) * 16 + env(safe-area-inset-bottom, 0px)); min-height: 64px; }
  .bar.top { top: 0; } .bar.bot { bottom: 0; }

  .cap {
    position: absolute; left: 0; right: 0; bottom: env(safe-area-inset-bottom, 0px); height: max(calc(var(--caph, 1vh) * 16), 64px);
    display: grid; place-items: center; pointer-events: none;
  }
  .cap p {
    grid-area: 1 / 1; margin: 0; padding: 0 16px; text-align: center; color: #fff;
    font: 800 clamp(16px, 4.6vw, calc(24px * var(--ui, 1)))/1.5 var(--font, system-ui); letter-spacing: .06em;
    text-shadow: 0 2px 10px rgba(0, 0, 0, .8); opacity: 0;
  }
  .cap .l0 { animation: cap0 9.4s ease-in-out forwards; }
  .cap .l1 { animation: cap1 9.4s ease-in-out forwards; }
  @keyframes cap0 { 0%, 6% { opacity: 0; transform: translateY(6px); } 12%, 40% { opacity: 1; transform: none; } 46%, 100% { opacity: 0; } }
  @keyframes cap1 { 0%, 50% { opacity: 0; transform: translateY(6px); } 56%, 100% { opacity: 1; transform: none; } }
</style>
