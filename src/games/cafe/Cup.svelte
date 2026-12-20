<script>
  // ドリンクの絵（SVG）。k: hot / iced / latte / ilatte / mocha / imocha / cake / shot / shotChoco / 途中の氷のグラス（〜Ice）
  import { ICONS } from './icons.svelte.js';
  import Cup from './Cup.svelte';
  let { k, size = 36, chip = false } = $props();
  // メニューの見分け用の丸い下地（chip=true のとき）: エスプレッソ系は黄、モカ系は紫、他は白
  const CHIP = { shot: 'esp', latte: 'esp', ilatte: 'esp', mocha: 'moc', imocha: 'moc' };
  const MUG = { hot: '#5a3420', latte: '#c9a077', mocha: '#7a472b', shotChoco: '#4a2614' };
</script>

{#if chip}
<span class="chip {CHIP[k] || 'wh'}" style="width:{size + 6}px;height:{size + 6}px"><Cup {k} size={size - 2} /></span>
{:else if ICONS[k]}
<img src={ICONS[k]} width={size} height={size} alt="" draggable="false" />
{:else}
<svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
  {#if k === 'cake'}
    <ellipse cx="20" cy="33" rx="15" ry="3" fill="#0002" />
    <path d="M6 30 L34 30 L34 22 L12 14 Z" fill="#f6d9a6" />
    <path d="M6 30 L34 30 L34 27 L6 27 Z" fill="#f6d9a6" stroke="#e7bf80" stroke-width=".6" />
    <path d="M6 25 L34 25 L34 23 L6 23 Z" fill="#fff" />
    <path d="M12 14 L34 22 L34 20 L13 12.5 Z" fill="#fff" />
    <circle cx="16" cy="11.5" r="3.4" fill="#ff4d5e" /><path d="M16 8.6 l1.5 -2 M16 8.6 l-1.4 -1.8" stroke="#3a9a4a" stroke-width="1.2" stroke-linecap="round" />
  {:else if k === 'shot'}
    <ellipse cx="20" cy="32" rx="14" ry="3.5" fill="#e9e2da" stroke="#cbbfb2" stroke-width=".8" />
    <path d="M11 20 h18 l-2 10 a3 3 0 0 1 -3 2 h-8 a3 3 0 0 1 -3 -2 Z" fill="#fff" stroke="#cbbfb2" stroke-width=".8" />
    <path d="M29 22 a3.5 3.5 0 0 1 0 6" fill="none" stroke="#fff" stroke-width="2.4" />
    <ellipse cx="20" cy="20.5" rx="9" ry="2" fill="#7a431d" /><ellipse cx="20" cy="20.3" rx="6" ry="1.1" fill="#b97838" />
  {:else if k === 'iced' || k === 'ilatte' || k === 'imocha' || /Ice$/.test(k)}
    <!-- グラス -->
    {#if !/Ice$/.test(k)}<path d="M24 3 l-3 10" stroke="#ff7a59" stroke-width="2.2" stroke-linecap="round" />{/if}
    {#if k === 'iced'}
      <path d="M10.6 13 h18.8 l-2 21 h-14.8 Z" fill="#4a2716" />
    {:else if k === 'ilatte'}
      <path d="M11 17 h18 l-1.7 17 h-14.6 Z" fill="#efe1cc" />
      <path d="M10.6 13 h18.8 l-.4 4.5 h-18 Z" fill="#8a5330" />
    {:else if k === 'imocha'}
      <path d="M11 17 h18 l-1.7 17 h-14.6 Z" fill="#c79a76" />
      <path d="M12.4 30.5 h15.2 l-.4 3.5 h-14.4 Z" fill="#2e140a" />
      <path d="M10.6 13 h18.8 l-.4 4.5 h-18 Z" fill="#5a2e15" />
    {:else}
      <!-- 途中のグラス: 底からチョコ・エスプレッソ・泡ミルク -->
      {#if /hoco/.test(k)}<path d="M12.6 31 h14.8 l-.4 3 h-14 Z" fill="#2e140a" />{/if}
      {#if k.startsWith('shot')}<path d="M12.3 26 h15.4 l-.5 5 h-14.4 Z" fill="#4a2716" />{/if}
      {#if k.startsWith('milk')}<path d="M11.8 21 h16.4 l-.9 10 h-14.6 Z" fill={/Choco/.test(k) ? '#d9c2a8' : '#f4ede2'} />{/if}
    {/if}
    <g fill="#fff" fill-opacity=".75" stroke="#cfe8ff" stroke-width=".6">
      <rect x="13" y="15" width="6" height="6" rx="1.2" transform="rotate(-12 16 18)" />
      <rect x="20" y="18" width="6" height="6" rx="1.2" transform="rotate(14 23 21)" />
      <rect x="15" y="23" width="5.5" height="5.5" rx="1.2" transform="rotate(8 17.7 25.7)" />
    </g>
    <path d="M9.5 9 h21 l-2.6 26.5 a1.5 1.5 0 0 1 -1.5 1.3 h-12.8 a1.5 1.5 0 0 1 -1.5 -1.3 Z" fill="#dff1ff" fill-opacity=".22" stroke="#e8f6ff" stroke-width="1.3" />
  {:else}
    <!-- マグ -->
    <path d="M28 16 a6 6 0 0 1 0 12" fill="none" stroke="#fff" stroke-width="3.4" />
    <path d="M8 12 h21 v15 a8 8 0 0 1 -8 8 h-5 a8 8 0 0 1 -8 -8 Z" fill="#fff" stroke="#d9cfc4" stroke-width=".9" />
    <ellipse cx="18.5" cy="12.5" rx="10" ry="2.8" fill={MUG[k] || MUG.hot} />
    {#if k === 'latte' || k === 'mocha'}
      <ellipse cx="18.5" cy="12.5" rx="7.4" ry="1.9" fill="#fbf3e6" />
      <path d="M18.5 14 c-2.6 -1.4 -2.8 -3 -1.3 -3.3 c.8 -.2 1.2 .4 1.3 .7 c.1 -.3 .5 -.9 1.3 -.7 c1.5 .3 1.3 1.9 -1.3 3.3 Z" fill={k === 'mocha' ? '#7a472b' : '#c9a077'} />
    {/if}
    {#if k === 'mocha' || k === 'shotChoco'}
      <path d="M11 17 q3 3 6 0 t6 0 t5 0" fill="none" stroke="#5a2e15" stroke-width="1.4" stroke-linecap="round" opacity=".8" />
    {/if}
    {#if k === 'hot' || k === 'latte' || k === 'mocha'}
      <g class="steam" stroke="#fff" stroke-opacity=".7" stroke-width="1.4" fill="none" stroke-linecap="round">
        <path d="M15 8 q-2 -2 0 -4 t0 -4" /><path d="M22 8 q-2 -2 0 -4 t0 -4" />
      </g>
    {/if}
  {/if}
</svg>
{/if}

<style>
  svg { display: block; overflow: visible; }
  img { display: block; pointer-events: none; }
  .chip { display: grid; place-items: center; box-sizing: border-box; border-radius: 50%; border: 2px solid #e6ddd2; background: #fff; flex: none; }
  .chip.esp { background: #fff0bf; border-color: #ecd27a; }
  .chip.moc { background: #e9dff7; border-color: #c8b5e6; }
  .steam { animation: steam 2.4s ease-in-out infinite; }
  @keyframes steam { 0%, 100% { opacity: .2; transform: translateY(1px); } 50% { opacity: 1; transform: translateY(-1.5px); } }
</style>
