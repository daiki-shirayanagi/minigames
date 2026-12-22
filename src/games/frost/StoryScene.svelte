<script>
  // 章をクリアしたあとと、春が来たあとに出る、短い物語のアニメ（タップでとじる）。文字は1場面2〜3行だけ
  // n = 新しく始まる章。2: 吹雪の夜 / 3: うわさ / 4: 旅人の話 / 6: 泣き声 / 7: 手がかり / 8: 古い歌 / 9: 小さな光 / 10: 島の塔 / 11: みんなの灯
  // 冬の王の正体（灯守りの王）は、戦いのあとに本人が打ち明けるまで絵にも文字にも出さない
  import { onMount } from 'svelte';

  let { n, onclose } = $props();

  const LINES = {
    2: ['あるとき、とある村を 吹雪がおそった', '平和に暮らしていた人たちは みな 住処を追われた'],
    3: ['助けた人たちが 口をそろえて言う', 'この吹雪は 冬の王のしわざらしい'],
    4: ['旅の人は 冬の王を 見たという', 'ひとりで 吹雪の中を 歩いていた'],
    6: ['森の子どもたちが 聞いたという', '吹雪の夜に だれかの 泣く声を'],
    7: ['ここにも 冬の王は いなかった', '吹雪は 海のほうから 吹いてくる'],
    8: ['遊牧の民に 伝わる 古い歌', 'むかし 海に あたたかい灯が あった'],
    9: ['山頂の のろしに こたえるように', '海のむこうで 小さな光が ゆれた'],
    10: ['海のむこうの島に 氷の塔が見えた', '冬の王は きっと あそこにいる'],
    11: ['王さまは もう ひとりじゃない', 'みんなで 会いに行き いっしょに灯を守っていく', 'めでたし めでたし'],
  };
  const LINE_S = 4.6; // 1行を見せる秒数
  const lines = $derived(LINES[n] || []);
  const total = $derived(lines.length * LINE_S + 0.6);
  const STARS = Array.from({ length: 60 }, (_, i) => ({ x: ((i * 67) % 760) - 200, y: (i * 29) % 110, r: 0.6 + (i % 3) * 0.4, d: (i * 0.37) % 3 }));
  const SNOW = Array.from({ length: 34 }, (_, i) => ({ x: (i * 41) % 100, d: (i * 0.29) % 4, s: 5 + (i % 4) * 1.4, z: 0.6 + (i % 3) * 0.3 }));
  const COATS = ['#ff8a3a', '#7cd8ff', '#9dff7a', '#ff6a8a', '#ffd24a'];
  const HOUSES = [[128, 164, 1], [168, 158, 1.15], [214, 161, 1.05], [254, 167, 0.95]];
  const TREES = [[84, 160, 1.1], [116, 154, 0.85], [214, 156, 1], [246, 160, 1.25], [300, 158, 1.05], [40, 158, 1.2], [-10, 160, 1], [-70, 162, 1.2], [350, 160, 1.2], [410, 162, 1], [470, 164, 1.2]];
  const FLOWERS = Array.from({ length: 48 }, (_, i) => ({ x: ((i * 53) % 700) - 170, y: 176 + (i * 7) % 20, c: ['#ff8fb8', '#ffd24a', '#ffffff', '#c89bff'][i % 4], d: (i * 0.11) % 1.6 }));

  // 縦長の画面では、まん中のあたりだけを、絵全体が入る大きさで下寄せに出す（上は空の色）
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
    const t = setTimeout(close, total * 1000);
    return () => clearTimeout(t);
  });
</script>

<svelte:window onkeydown={key} onresize={() => (tall = innerHeight > innerWidth * 1.1)} />

{#snippet person(x, y, c, extra = '')}
  <g transform="translate({x} {y})"><rect x="-4" y="-10" width="8" height="10" rx="3" fill={c} /><circle cx="0" cy="-14" r="3.6" fill="#f6d9b8" />{#if extra === 'crown'}<polygon points="-4,-16 -4,-21 -2,-18 0,-22 2,-18 4,-21 4,-16" fill="#ffd24a" /><path d="M-3 -13 h6 l-3 6 z" fill="#fff" />{/if}</g>
{/snippet}

{#snippet tower(x, y, k)}
  <g transform="translate({x} {y}) scale({k})">
    <polygon points="-11,0 -3,-88 3,-88 11,0" fill="#a9d6f2" /><polygon points="0,-88 0,0 11,0 3,-88" fill="#7fb2d8" />
    <polygon points="-7,-86 0,-106 7,-86" fill="#d8f2ff" /><rect x="-3" y="-54" width="6" height="9" rx="3" fill="#2c3d78" />
  </g>
{/snippet}

<div class="scene s{n}" class:closing role="presentation" onpointerdown={tap}>
  <svg viewBox={tall ? '75 0 230 200' : '0 0 360 200'} preserveAspectRatio={tall ? 'xMidYMax meet' : 'xMidYMax meet'} aria-hidden="true">
    <defs>
      <linearGradient id="sky{n}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color={n === 11 ? '#7cc4f0' : '#0b0a22'} />
        <stop offset="1" stop-color={n === 11 ? '#ffe3ec' : '#24306a'} />
      </linearGradient>
      <radialGradient id="glow{n}">
        <stop offset="0" stop-color="#fff3c0" />
        <stop offset=".35" stop-color="#ffb24a" stop-opacity=".8" />
        <stop offset="1" stop-color="#ff8a3a" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="ice{n}">
        <stop offset="0" stop-color="#7cd8ff" stop-opacity=".55" />
        <stop offset="1" stop-color="#7cd8ff" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="aur{n}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9dff7a" stop-opacity="0" />
        <stop offset=".5" stop-color="#7cf0c0" stop-opacity=".55" />
        <stop offset="1" stop-color="#c89bff" stop-opacity="0" />
      </linearGradient>
    </defs>

    <rect x="-300" width="960" height="200" fill="url(#sky{n})" />
    {#if n !== 11}{#each STARS as s}<circle class="star" cx={s.x} cy={s.y} r={s.r} style="animation-delay:{s.d}s" />{/each}{/if}

    {#if n === 2}
      <!-- 明かりのともる村が吹雪にのまれ、人々がちりぢりになる -->
      {#each [-360, 0, 360] as dx}<path transform="translate({dx} 0)" d="M0 134 L50 112 L95 140 L150 98 L205 138 L250 110 L300 135 L330 112 L361 134 L361 200 L0 200 Z" fill="#2c3d78" />{/each}
      <path d="M-300 168 C 0 146, 360 146, 660 168 V200 H-300 Z" fill="#dfeafa" />
      {#each HOUSES as [x, y, k]}
        <g transform="translate({x} {y}) scale({k})">
          <rect x="-13" y="-16" width="26" height="17" fill="#7a5536" /><polygon points="-17,-15 0,-31 17,-15" fill="#f4f8ff" />
          <rect x="-4" y="-9" width="8" height="10" fill="#4a3020" />
          <g class="lamp"><circle cx="8" cy="-9" r="13" fill="url(#glow{n})" /><rect x="5.5" y="-12" width="5" height="5" fill="#ffe27a" /></g>
        </g>
      {/each}
      {#each COATS as c, i}
        <g class="flee" style="--dx:{(i % 2 ? 1 : -1) * (110 + i * 22)}px;animation-delay:{4.2 + i * 0.16}s"><g class="hop">{@render person(140 + i * 22, 182 + (i % 2) * 5, c)}</g></g>
      {/each}
      <rect class="white" x="-300" y="-600" width="960" height="800" fill="#dbe8f6" />
    {:else if n === 3}
      <!-- かまどを囲む人たちの上に、王の影がうかぶ -->
      <g class="shadow">
        <circle cx="190" cy="74" r="78" fill="url(#ice{n})" />
        <path d="M150 128 C 154 92, 168 82, 176 78 L204 78 C 212 82, 226 92, 230 128 Z" fill="#101a44" />
        <circle cx="190" cy="64" r="15" fill="#101a44" />
        <polygon points="174,54 173,32 181,44 190,26 199,44 207,32 206,54" fill="#101a44" />
        <circle class="eye" cx="184" cy="64" r="2.2" fill="#7cf0ff" /><circle class="eye" cx="196" cy="64" r="2.2" fill="#7cf0ff" />
      </g>
      <path d="M-300 172 C 20 143, 360 143, 660 172 V200 H-300 Z" fill="#cfdcf2" />
      <circle class="flame" cx="190" cy="166" r="44" fill="url(#glow{n})" />
      <path d="M178 178 h24 l-4 -14 h-16 z" fill="#5a4a44" /><path class="flame" d="M184 166 q-4 -10 6 -18 q10 8 6 18 z" fill="#ffb24a" />
      {#each [138, 158, 222, 244] as x, i}{@render person(x, 180 + (i % 3) * 3, COATS[i])}{/each}
      {@render person(178, 194, COATS[4])}{@render person(206, 195, '#b48aff')}
    {:else if n === 4}
      <!-- 灯台の光のむこうを、王の影がひとりで歩いていく -->
      <circle cx="205" cy="104" r="62" fill="url(#ice{n})" />
      <rect x="-300" y="132" width="960" height="68" fill="#5f97c4" />
      <path d="M-300 132 h960 v3 h-960 z" fill="#bfe3f6" />
      <polygon class="beam" points="106,78 330,40 330,116" fill="#fff3b0" />
      <g class="alone"><g class="hop slow">
        <path d="M192 134 C 194 112, 200 106, 205 105 L213 105 C 218 107, 224 112, 226 134 Z" fill="#101a44" />
        <circle cx="207" cy="99" r="7" fill="#101a44" /><polygon points="199,94 199,84 203,90 207,81 211,90 215,84 215,94" fill="#101a44" />
        <path d="M190 134 L194 92" stroke="#101a44" stroke-width="2.4" stroke-linecap="round" />
      </g></g>
      <path d="M-300 200 V160 C -100 152, 40 150, 130 166 C 160 172, 170 186, 172 200 Z" fill="#dfeafa" />
      <polygon points="92,160 97,84 109,84 114,160" fill="#f4f8ff" /><path d="M94.4 124 L95.8 104 H110.2 L111.6 124 Z" fill="#c8443c" /><rect x="96" y="72" width="14" height="12" fill="#ffe27a" /><polygon points="93,72 103,60 113,72" fill="#c8443c" />
      <circle class="flame" cx="103" cy="78" r="20" fill="url(#glow{n})" />
      {@render person(126, 176, COATS[1])}{@render person(142, 181, COATS[0])}{@render person(108, 182, COATS[4])}
    {:else if n === 6}
      <!-- 樹氷の森で、子どもたちが泣き声に耳をすます -->
      {#each TREES as [x, y, k]}
        <g transform="translate({x} {y}) scale({k})"><rect x="-3" y="-10" width="6" height="12" fill="#4a3a34" /><polygon points="-20,-8 0,-44 20,-8" fill="#7f9cc4" /><polygon points="-16,-26 0,-58 16,-26" fill="#a9c2e2" /><polygon points="-11,-44 0,-72 11,-44" fill="#e6f1ff" /></g>
      {/each}
      <path d="M-300 172 C 20 152, 340 152, 660 172 V200 H-300 Z" fill="#cfdcf2" />
      <g class="cry">{#each [0, 1, 2] as i}<path style="animation-delay:{i * 0.7}s" d="M{262 - i * 16} {58 - i * 3} q{-10 - i * 4} {20 + i * 4} 0 {40 + i * 8}" fill="none" stroke="#9fe0ff" stroke-width="2.6" stroke-linecap="round" />{/each}</g>
      <path class="drop" d="M286 70 q-7 12 0 17 q7 -5 0 -17 z" fill="#bff4ff" />
      {#each [150, 172, 194] as x, i}<g transform="translate({x} {184 + (i % 2) * 4}) scale(.82)">{@render person(0, 0, COATS[i + 1])}</g>{/each}
    {:else if n === 8}
      <!-- オーロラの下で歌う人たちと、歌の中の灯 -->
      <g class="aurora">
        <path class="a1" d="M-300 60 C -160 10, -60 90, 60 44 S 240 90, 360 36 S 560 70, 660 40 V90 C 560 116, 440 80, 340 96 S 160 130, 40 98 S -200 116, -300 104 Z" fill="url(#aur{n})" />
        <path class="a2" d="M-300 36 C -140 0, -40 66, 90 26 S 270 60, 400 18 S 580 44, 660 20 V58 C 540 84, 420 56, 320 72 S 120 92, 10 70 S -200 84, -300 76 Z" fill="url(#aur{n})" />
      </g>
      <g class="song">
        <circle cx="190" cy="92" r="40" fill="url(#glow{n})" /><path d="M160 112 h60" stroke="#ffe7b0" stroke-width="2" stroke-linecap="round" />
        <polygon points="184,112 187,90 193,90 196,112" fill="#fff3d0" /><path class="flame" d="M187 90 q-4 -9 4 -17 q7 8 3 17 z" fill="#ffb24a" />
      </g>
      <path d="M-300 176 C 20 152, 360 152, 660 176 V200 H-300 Z" fill="#cfd6f2" />
      {#each [140, 160, 180, 201, 222, 242] as x, i}<g class="hop" style="animation-delay:{i * 0.12}s">{@render person(x, 182 + (i % 2) * 5, COATS[i % 5])}</g>{/each}
      {#each [[150, 150], [214, 146], [238, 156]] as [x, y], i}<text class="note" {x} {y} style="animation-delay:{i * 0.8}s">♪</text>{/each}
    {:else if n === 9}
      <!-- 山頂ののろしに、海の光がこたえる -->
      <rect x="-300" y="126" width="960" height="74" fill="#2f5688" />
      <path d="M-300 126 h960 v2 h-960 z" fill="#7fb0d8" />
      <g class="answer"><circle cx="262" cy="118" r="26" fill="url(#glow{n})" /><circle cx="262" cy="118" r="2.6" fill="#fff6d0" /><path d="M256 130 h12 M253 137 h18 M258 144 h8" stroke="#ffd27a" stroke-width="2" stroke-linecap="round" opacity=".7" /></g>
      <path d="M-300 200 V150 L-160 118 L-60 146 L40 116 L112 146 L150 154 L196 178 L230 200 Z" fill="#e6f1ff" />
      <path d="M40 116 L112 146 L150 154 L196 178 L230 200 H120 L70 156 Z" fill="#c3d6f0" />
      <circle class="flame" cx="112" cy="128" r="40" fill="url(#glow{n})" />
      <path d="M103 148 h18 l-3 -8 h-12 z" fill="#5a4a44" /><path class="flame" d="M106 141 q-5 -13 7 -24 q11 11 5 24 z" fill="#ffb24a" />
      {@render person(134, 160, COATS[0])}{@render person(150, 167, COATS[1])}{@render person(166, 175, COATS[3])}
    {:else if n === 7}
      <!-- 砦の上から、吹雪の来る遠くの海を見る -->
      <rect x="-300" y="118" width="960" height="82" fill="#5f97c4" />
      <path d="M-300 118 h960 v3 h-960 z" fill="#bfe3f6" />
      {#each [[40, 126], [96, 138], [300, 128], [250, 142], [180, 126]] as [x, y]}<polygon points="{x - 12},{y} {x - 3},{y - 10} {x + 4},{y - 5} {x + 14},{y}" fill="#e2f3fb" />{/each}
      <g class="wind">{#each [40, 62, 84, 104] as y, i}<path d="M{250 - i * 20} {y} q30 -9 60 0 t60 0" fill="none" stroke="#dff0ff" stroke-width="2.4" stroke-linecap="round" opacity=".55" />{/each}</g>
      <path d="M-300 200 V166 h370 v-9 h12 v9 h12 v-9 h12 v9 h12 v-9 h12 v9 h12 v-9 h12 v9 h12 v-9 h12 v9 h12 v-9 h12 v9 h12 v-9 h12 v9 h12 v-9 h12 v9 h410 V200 Z" fill="#6d7584" />
      <path d="M-300 200 V180 h960 V200 Z" fill="#525a69" />
      {#each [150, 172, 196] as x, i}{@render person(x, 167, COATS[i])}{/each}
    {:else if n === 10}
      <!-- 凍った海にうかぶ島と塔。みんなが氷の上を歩きだす -->
      <circle cx="235" cy="62" r="80" fill="url(#ice{n})" />
      <rect x="-300" y="128" width="960" height="72" fill="#5f97c4" />
      <path d="M176 134 C 190 118, 212 112, 236 113 S 284 122, 296 134 Z" fill="#f4f9fd" />
      <ellipse cx="236" cy="134" rx="60" ry="5" fill="#d6ebf6" />
      {@render tower(238, 122, 0.92)}
      {#each [[110, 140], [70, 134], [318, 142], [150, 134]] as [x, y]}<polygon points="{x - 12},{y} {x - 3},{y - 12} {x + 4},{y - 6} {x + 14},{y}" fill="#d6eef8" />{/each}
      <path d="M60 200 L214 137 L240 137 L190 200 Z" fill="#e6f3fb" />
      <g class="folk">{#each COATS as c, i}<g class="hop" style="animation-delay:{i * 0.12}s">{@render person(150 - i * 11, 182 + i * 4, c)}</g>{/each}</g>
    {:else if n === 11}
      <!-- 春。塔の灯を囲む王と村の人たち -->
      {#each [-360, 0, 360] as dx}<path transform="translate({dx} 0)" d="M0 136 L50 118 L95 142 L150 108 L205 140 L250 116 L300 138 L330 116 L361 136 L361 200 L0 200 Z" fill="#8fc49a" />{/each}
      <circle class="flame" cx="190" cy="36" r="56" fill="url(#glow{n})" />
      {@render tower(190, 164, 1.15)}
      <path class="flame" d="M182 44 q-6 -14 8 -26 q14 12 8 26 z" fill="#ff9a3a" /><path class="flame" d="M186 44 q-3 -8 4 -15 q7 7 4 15 z" fill="#fff2b0" />
      <path d="M-300 200 V166 C 20 149, 340 149, 660 166 V200 Z" fill="#7fbf6a" />
      {#each FLOWERS as f}<circle class="flower" cx={f.x} cy={f.y} r="2.2" fill={f.c} style="animation-delay:{f.d}s" />{/each}
      {@render person(190, 182, '#2f5fb8', 'crown')}
      {#each [[-1, 0], [-1, 1], [-1, 2], [1, 0], [1, 1], [1, 2]] as [d, i], j}
        <g class="join" style="--dx:{d * 120}px;animation-delay:{1 + i * 0.3}s"><g class="hop" style="animation-delay:{j * 0.1}s">{@render person(190 + d * (20 + i * 18), 183 + (i % 2) * 5, COATS[j % 5])}</g></g>
      {/each}
    {/if}
  </svg>

  {#if n !== 11}<div class="snow">{#each SNOW as f}<i style="left:{f.x}%;animation-delay:{f.d}s;animation-duration:{f.s}s;--z:{f.z}"></i>{/each}</div>{/if}
  <div class="bars"><div class="bar top"></div><div class="bar bot"></div></div>
  <div class="cap">
    {#each lines as l, i}<p class:last={i === lines.length - 1} style="animation-delay:{0.5 + i * LINE_S}s;animation-duration:{LINE_S}s">{l}</p>{/each}
  </div>
</div>

<style>
  .scene {
    position: absolute; inset: 0; z-index: 12; overflow: hidden; background: #0b0a22; cursor: pointer;
    animation: scin .6s ease-out both;
  }
  .scene.s11 { background: #7cc4f0; }
  .scene.closing { animation: scout .45s ease-in forwards; }
  @keyframes scin { from { opacity: 0; } }
  @keyframes scout { to { opacity: 0; } }
  svg { position: absolute; left: 0; right: 0; top: 0; bottom: max(16vh, 64px); width: 100%; height: calc(100% - max(16vh, 64px)); }
  .flame, .flower { transform-box: fill-box; transform-origin: center; }

  .star { fill: #fff; animation: tw 2.4s ease-in-out infinite alternate; }
  @keyframes tw { from { opacity: .25; } to { opacity: 1; } }
  .flame { animation: flick 1.6s ease-in-out infinite alternate; }
  @keyframes flick { from { transform: scale(.9); } to { transform: scale(1.08); } }
  .hop { animation: hop .45s ease-in-out infinite alternate; }
  @keyframes hop { to { transform: translateY(-2px); } }

  /* 2: 明かりが消えて、吹雪が来る */
  .lamp { animation: lampout 9s linear forwards; }
  @keyframes lampout { 0%, 28% { opacity: 1; } 40%, 100% { opacity: 0; } }
  .flee { animation: flee 4.6s ease-in both; }
  @keyframes flee { from { transform: none; opacity: 1; } 80% { opacity: 1; } to { transform: translateX(var(--dx)); opacity: 0; } }
  .white { animation: white 9s linear forwards; }
  @keyframes white { 0%, 22% { opacity: 0; } 48% { opacity: .3; } 100% { opacity: .5; } }
  .s2 .snow { animation: snowin 9s linear both; }
  .s2 .snow i { width: 7px; height: 7px; animation-duration: 1.7s !important; animation-name: storm; }
  @keyframes snowin { 0%, 18% { opacity: 0; } 40%, 100% { opacity: 1; } }
  @keyframes storm { from { transform: translateX(40vw) scale(var(--z)); } to { transform: translate(-50vw, 105vh) scale(var(--z)); } }

  /* 3: 王の影がうかびあがる */
  .shadow { animation: shadow 9s ease-out both; }
  @keyframes shadow { 0%, 45% { opacity: 0; transform: translateY(10px); } 68%, 100% { opacity: 1; transform: none; } }
  .eye { animation: tw 1.2s ease-in-out infinite alternate; }

  /* 4: 灯台の光がゆれ、王がひとりで歩いていく */
  .beam { opacity: .28; transform-origin: 106px 78px; animation: beam 5s ease-in-out infinite alternate; }
  @keyframes beam { from { transform: rotate(-7deg); } to { transform: rotate(9deg); } }
  .alone { animation: alone 9.4s linear both; }
  @keyframes alone { 0%, 12% { transform: translateX(-12px); opacity: 0; } 30% { opacity: 1; } 100% { transform: translateX(62px); opacity: 1; } }
  .hop.slow { animation-duration: 1.1s; }

  /* 6: 泣き声 */
  .cry path { opacity: 0; animation: cry 2.8s ease-out infinite; }
  @keyframes cry { 0% { opacity: 0; transform: translateX(10px); } 40% { opacity: .9; } 100% { opacity: 0; transform: translateX(-16px); } }
  .drop { animation: drop 2.8s ease-in infinite; }
  @keyframes drop { 0% { transform: none; opacity: 0; } 20% { opacity: 1; } 80% { opacity: 1; } 100% { transform: translateY(46px); opacity: 0; } }

  /* 8: オーロラと、歌の中の灯 */
  .a1 { animation: wave 6s ease-in-out infinite alternate; }
  .a2 { animation: wave 5s ease-in-out -2s infinite alternate; }
  @keyframes wave { from { transform: translateX(-14px); } to { transform: translateX(14px); } }
  .song { animation: song 9.4s ease-out both; }
  @keyframes song { 0%, 44% { opacity: 0; transform: translateY(8px); } 66%, 100% { opacity: 1; transform: none; } }
  .note { fill: #fff; font-size: 13px; animation: note 2.6s ease-out infinite both; }
  @keyframes note { 0% { opacity: 0; transform: none; } 30% { opacity: .9; } 100% { opacity: 0; transform: translateY(-22px); } }

  /* 9: 海のむこうの小さな光 */
  .answer { animation: answer 9.4s ease-in-out both; }
  @keyframes answer { 0%, 46% { opacity: 0; } 58% { opacity: 1; } 68% { opacity: .35; } 80%, 100% { opacity: 1; } }

  /* 7: 海からの風 */
  .wind { animation: wind 2.4s ease-in-out infinite alternate; }
  @keyframes wind { from { transform: translateX(24px); opacity: .5; } to { transform: translateX(-34px); opacity: 1; } }

  /* 10: 島へ歩きだす */
  .folk { animation: folk 9.4s ease-in-out both; }
  @keyframes folk { 0%, 25% { transform: translate(-60px, 24px); opacity: 0; } 34% { opacity: 1; } 100% { transform: translate(34px, -14px); opacity: 1; } }

  /* 11: 王のまわりに集まる */
  .join { animation: join 3.4s ease-out both; }
  @keyframes join { from { transform: translateX(var(--dx)); opacity: 0; } 30% { opacity: 1; } to { transform: none; } }
  .flower { animation: bloom 1s ease-out both; }
  @keyframes bloom { from { transform: scale(0); } }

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
    font: 800 clamp(16px, 4.6vw, 24px)/1.5 var(--font, system-ui); letter-spacing: .06em; text-wrap: balance; word-break: keep-all; overflow-wrap: anywhere;
    text-shadow: 0 2px 10px rgba(0, 0, 0, .8); animation: capio 4.6s ease-in-out both;
  }
  .cap p.last { animation-name: capin; }
  @keyframes capio { 0% { opacity: 0; transform: translateY(6px); } 12%, 86% { opacity: 1; transform: none; } 100% { opacity: 0; } }
  @keyframes capin { 0% { opacity: 0; transform: translateY(6px); } 12%, 100% { opacity: 1; transform: none; } }
</style>
