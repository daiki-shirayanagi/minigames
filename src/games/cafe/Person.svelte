<script>
  // 人物（胸から上）の絵。look は people.js、mood: happy / ok / meh / bad / angry
  let { look: L, mood = 'ok', size = 64 } = $props();
  const longBack = $derived(L.style === 'long' ? 'M13 24 C10.5 36 11 45 14 50 L46 50 C49 45 49.5 36 47 24 Z'
    : L.style === 'bob' ? 'M13.5 24 C11.5 34 12 40 15 43 L45 43 C48 40 48.5 34 46.5 24 Z' : '');
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
    return '#' + [c(n >> 16), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const dark = $derived(shade(L.color, 0.78));
  const hairD = $derived(shade(L.hair, 0.8));
  const uid = $props.id();
  // ヘッドホンのバンドの高さ: 髪のボリュームに合わせて、上に乗るように
  const bandY = $derived({ spiky: 9, curly: -1.5 }[L.style] ?? 5);
  const blinkDelay = (Math.random() * 4).toFixed(2);
</script>

<svg class="p {mood}" width={size} height={size * 64 / 60} viewBox="0 0 60 64" aria-hidden="true" style="--bd:{blinkDelay}s">
  <g class="body">
    {#if longBack}<path d={longBack} fill={L.hair} />{/if}
    {#if L.style === 'pony'}<ellipse cx="47" cy="34" rx="4.5" ry="10" fill={L.hair} transform="rotate(-12 47 34)" />{/if}
    <!-- 体 -->
    {#if L.top === 'hoodie'}<path d="M17 48 C20 42 40 42 43 48 Z" fill={dark} />{/if}
    <path d="M7 64 C7 50 15 45 30 45 C45 45 53 50 53 64 Z" fill={L.top === 'apron' || L.top === 'chef' ? '#fbfbf8' : L.color} />
    <rect x="26" y="38" width="8" height="9" rx="3" fill={shade(L.skin, 0.9)} />
    {#if L.top === 'shirt'}
      <path d="M24 45 L30 51 L27 54 Z M36 45 L30 51 L33 54 Z" fill="#fff" />
    {:else if L.top === 'suit'}
      <path d="M24 45 L30 54 L36 45 Z" fill="#fff" /><path d="M29 47 h2 l1 9 l-2 3 l-2 -3 Z" fill="#c0392b" />
      <path d="M22 46 L30 58 L25 64 L14 64 Z M38 46 L30 58 L35 64 L46 64 Z" fill={dark} />
    {:else if L.top === 'hoodie'}
      <path d="M26.5 48 v7 M33.5 48 v7" stroke="#fff" stroke-width="1.2" stroke-linecap="round" />
    {:else if L.top === 'knit'}
      <path d="M23 46 C26 50 34 50 37 46" fill="none" stroke={dark} stroke-width="3" />
      <path d="M14 51 V64 M18 50 V64 M22 51 V64 M26 52 V64 M30 52.5 V64 M34 52 V64 M38 51 V64 M42 50 V64 M46 51 V64" stroke={dark} stroke-width="1.1" />
    {:else if L.top === 'apron'}
      <path d="M19 64 L19 52 Q30 49.5 41 52 L41 64 Z" fill={L.color} />
      <path d="M20 52 L25 45 M40 52 L35 45" stroke={L.color} stroke-width="1.6" />
      <rect x="26" y="56" width="8" height="5" rx="1" fill={dark} />
    {:else if L.top === 'chef'}
      <circle cx="27" cy="53" r="1.2" fill="#d9a520" /><circle cx="27" cy="59" r="1.2" fill="#d9a520" /><circle cx="33" cy="53" r="1.2" fill="#d9a520" /><circle cx="33" cy="59" r="1.2" fill="#d9a520" />
      <path d="M24 45 L30 49 L36 45" fill="none" stroke="#e5e5e0" stroke-width="2" />
    {:else}
      <path d="M25 45.5 C27 49 33 49 35 45.5" fill="none" stroke={dark} stroke-width="1.6" />
    {/if}
  </g>
  <g class="head">
    {#if L.acc === 'phones'}<path d="M12.8 27 C10.5 {bandY} 49.5 {bandY} 47.2 27 Z" fill={L.hair} />{/if}<!-- バンドと髪のすき間を埋める -->
    <!-- 頭 -->
    <circle cx="14.5" cy="29.5" r="3" fill={L.skin} /><circle cx="45.5" cy="29.5" r="3" fill={L.skin} />
    <ellipse cx="30" cy="27" rx="15.5" ry="14.8" fill={L.skin} />
    <!-- 髪（帽子のときは、かぶっている所の髪を出さない） -->
    <clipPath id="{uid}-h"><rect x="0" y="18" width="60" height="46" /></clipPath>
    <g clip-path={['cap', 'beret'].includes(L.acc) ? `url(#${uid}-h)` : undefined}>
    {#if L.style === 'spiky'}
      <path d="M14 28 L12.5 17 L18 18.5 L18.5 10.5 L24 14 L28 7 L31.5 13 L36.5 8 L38 14.5 L44 11 L42.5 18.5 L47.5 17.5 L46 28 C44 21 38 18.5 30 18.5 C22 18.5 16 21 14 28 Z" fill={L.hair} />
    {:else if L.style === 'bald'}
      <ellipse cx="15.5" cy="25" rx="3.2" ry="5.5" fill={L.hair} /><ellipse cx="44.5" cy="25" rx="3.2" ry="5.5" fill={L.hair} />
      <path d="M24 15 q3 -2 6 -1" stroke="#fff" stroke-opacity=".6" stroke-width="1.6" fill="none" stroke-linecap="round" />
    {:else if L.style === 'curly'}
      {#each [[16, 22, 5], [19, 15.5, 5.5], [26, 11.5, 6], [34, 11.5, 6], [41, 15.5, 5.5], [44, 22, 5]] as [x, y, r]}<circle cx={x} cy={y} {r} fill={L.hair} />{/each}
      <path d="M13.5 27 C14 21 20 17.5 30 17.5 C40 17.5 46 21 46.5 27 C42 21 36 20.5 30 20.5 C24 20.5 18 21 13.5 27 Z" fill={L.hair} />
    {:else if L.style === 'bob' || L.style === 'long'}
      <path d="M13.6 28 C12 14 21.5 10.5 30 10.5 C38.5 10.5 48 14 46.4 28 L45 38 C43 34 42.8 28 42.4 23.2 L38 24 L34 23.4 L30 24 L26 23.4 L22 24 L17.6 23.2 C17.2 28 17 34 15 38 Z" fill={L.hair} />
      <path d="M26 23.4 L26.6 18 M34 23.4 L33.4 18" stroke={hairD} stroke-width="1" fill="none" stroke-linecap="round" />
    {:else}
      <g transform="translate(60 0) scale(-1 1)">
      <path d="M13.8 29 C12 14 21.5 10.5 30 10.5 C38.5 10.5 48 14 46.2 29 C44.5 22 41 19.5 36 19 C32 22.5 23 23 16 25 Z" fill={L.hair} />
      <path d="M36 19 C33 21 29 22 26 22.4" stroke={hairD} stroke-width="1" fill="none" /></g>
      {#if L.style === 'bun'}<circle cx="30" cy="8.5" r="5.8" fill={L.hair} /><path d="M25 11.5 h10" stroke={hairD} stroke-width="1" />{/if}
    {/if}
    </g>
    {#if L.beard}<path d="M18 34.5 C19.5 42.5 25.5 44.8 30 44.8 C34.5 44.8 40.5 42.5 42 34.5 C39.5 39.5 34.5 40.2 30 40.2 C25.5 40.2 20.5 39.5 18 34.5 Z M30 33.6 C27.5 32.2 24.8 33 23.8 35 C26 35.6 28.4 35.4 30 34.6 C31.6 35.4 34 35.6 36.2 35 C35.2 33 32.5 32.2 30 33.6 Z" fill={L.hair} />{/if}

    <!-- 顔 -->
    {#if mood === 'happy'}
      <path d="M22.5 30 q2.2 -3 4.4 0 M33.1 30 q2.2 -3 4.4 0" stroke="#2b1d16" stroke-width="1.6" fill="none" stroke-linecap="round" />
    {:else}
      <g class="eyes"><ellipse cx="24.7" cy="29.6" rx="1.8" ry="2.2" fill="#2b1d16" /><ellipse cx="35.3" cy="29.6" rx="1.8" ry="2.2" fill="#2b1d16" />
        <circle cx="25.3" cy="28.8" r=".6" fill="#fff" /><circle cx="35.9" cy="28.8" r=".6" fill="#fff" /></g>
    {/if}
    {#if mood === 'angry'}
      <path d="M21.5 24.2 L27.5 26.4 M38.5 24.2 L32.5 26.4" stroke="#2b1d16" stroke-width="1.6" stroke-linecap="round" />
    {:else if mood === 'bad'}
      <path d="M21.8 25.8 L27.2 24.6 M38.2 25.8 L32.8 24.6" stroke="#2b1d16" stroke-width="1.3" stroke-linecap="round" />
    {:else}
      <path d="M22.3 25 q2.4 -1.4 4.8 0 M32.9 25 q2.4 -1.4 4.8 0" stroke={hairD} stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".8" />
    {/if}
    <ellipse cx="20.6" cy="33.6" rx="2.6" ry="1.5" fill="#ff7b7b" opacity={mood === 'happy' ? 0.55 : 0.25} />
    <ellipse cx="39.4" cy="33.6" rx="2.6" ry="1.5" fill="#ff7b7b" opacity={mood === 'happy' ? 0.55 : 0.25} />
    {#if mood === 'happy'}
      <path d="M26 34.2 Q30 40.5 34 34.2 Z" fill="#9b3b32" /><path d="M27.6 36.6 Q30 38.6 32.4 36.6 Q30 35.6 27.6 36.6 Z" fill="#ff8f8f" />
    {:else if mood === 'meh'}
      <path d="M27.4 35.6 h5.2" stroke="#7a3a2c" stroke-width="1.4" stroke-linecap="round" />
    {:else if mood === 'bad'}
      <path d="M27 36.6 q3 -2.2 6 0" stroke="#7a3a2c" stroke-width="1.4" fill="none" stroke-linecap="round" />
    {:else if mood === 'angry'}
      <path d="M26.5 37.2 q3.5 -3.6 7 0" stroke="#7a3a2c" stroke-width="1.6" fill="none" stroke-linecap="round" />
    {:else}
      <path d="M27 34.8 q3 2.6 6 0" stroke="#7a3a2c" stroke-width="1.4" fill="none" stroke-linecap="round" />
    {/if}

    <!-- 小物 -->
    {#if L.acc === 'glasses'}
      <g fill="#fff" fill-opacity=".18" stroke="#3a3330" stroke-width="1.2"><circle cx="24.7" cy="29.6" r="4.2" /><circle cx="35.3" cy="29.6" r="4.2" /></g>
      <path d="M28.9 29.3 q1.1 -.8 2.2 0" stroke="#3a3330" stroke-width="1.1" fill="none" />
    {:else if L.acc === 'beret'}
      <g transform="rotate(-9 30 14)" fill={L.beretColor || '#3d405b'}><path d="M12.5 17.5 C11 9 24 4.5 30 4.5 C36 4.5 49 9 47.5 17.5 C46 20.5 14 20.5 12.5 17.5 Z" /><rect x="29.1" y="1.5" width="1.8" height="4" rx=".9" /></g>
    {:else if L.acc === 'cap'}
      <path d="M12.6 21.5 C11.5 3.5 48.5 3.5 47.4 21.5 C38 17.5 22 17.5 12.6 21.5 Z" fill={L.capColor || L.color} /><circle cx="30" cy="7.8" r="1.4" fill={shade(L.capColor || L.color, 0.75)} />
      <path d="M13.5 20 C20 15.8 40 15.8 46.5 20 C48.6 22.6 47 24.4 44.6 23.7 C36 20.8 24 20.8 15.4 23.7 C13 24.4 11.4 22.6 13.5 20 Z" fill={shade(L.capColor || L.color, 0.75)} />
    {:else if L.acc === 'phones'}
      <path d="M12.8 27 C10.5 {bandY} 49.5 {bandY} 47.2 27" fill="none" stroke="#5b606b" stroke-width="2.8" />
      <rect x="9.6" y="23.8" width="6.6" height="11.4" rx="3" fill="#e0892f" /><rect x="43.8" y="23.8" width="6.6" height="11.4" rx="3" fill="#e0892f" />
    {:else if L.acc === 'ribbon'}
      <path d="M40 13 l-5 -3.5 v7 Z M40 13 l5 -3.5 v7 Z" fill="#ff6f91" /><circle cx="40" cy="13" r="1.8" fill="#e0436c" />
    {:else if L.acc === 'toque'}
      <path d="M19 5 h22 l.6 11.5 q-11.6 -2.4 -23.2 0 Z" fill="#f3efe8" />
      <path d="M17.5 6 C12.5 5 13.5 -1 19 -1 C21 -4.5 27 -4.8 30 -3 C33 -4.8 39 -4.5 41 -1 C46.5 -1 47.5 5 42.5 6 Q30 8.4 17.5 6 Z" fill="#fff" stroke="#e5e0d6" stroke-width=".8" />
    {/if}

    {#if mood === 'bad'}<path class="sweat" d="M46 17 q-2.6 4 0 5.4 q2.6 -1.4 0 -5.4 Z" fill="#7cc4ff" />{/if}
    {#if mood === 'angry'}<g stroke="#e0352b" stroke-width="1.8" fill="none" stroke-linecap="round"><path d="M44 9 q2 2 4 0 M44 13 q2 -2 4 0 M43 10 q2 1 0 3 M49 10 q-2 1 0 3" /></g>{/if}
  </g>
</svg>

<style>
  svg { display: block; overflow: visible; }
  .head { animation: breathe 3.2s ease-in-out infinite; }
  @keyframes breathe { 50% { transform: translateY(.7px); } }
  .eyes { transform-box: fill-box; transform-origin: center; animation: blink 4.5s infinite; animation-delay: var(--bd); }
  @keyframes blink { 0%, 94%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.1); } }
  .bad .head { animation: fidget .5s ease-in-out infinite; }
  @keyframes fidget { 25% { transform: translateX(-.6px); } 75% { transform: translateX(.6px); } }
  .angry .head { animation: fidget .18s linear infinite; }
  .happy .head { animation: hop .5s ease-out 2; }
  @keyframes hop { 50% { transform: translateY(-3px); } }
  .sweat { animation: sweat 1.2s ease-in infinite; }
  @keyframes sweat { from { transform: translateY(-1px); opacity: 1; } to { transform: translateY(4px); opacity: 0; } }
</style>
