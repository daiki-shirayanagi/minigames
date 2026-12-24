<script>
  // すごろくの全体マップ。左上のスタートから、列ごとに下と上へ折り返しながら、右上のゴールへ進む（列の数は偶数にする）
  import { CHAPTERS, LAST, squareLabel, squareName } from './story.js';
  import { JEWELS } from './jewels.js';
  import Scene from './Scene.svelte';

  let { chapter, pos, tours, close } = $props();
  // 開いた時は今いる章を見せる
  // svelte-ignore state_referenced_locally
  let shown = $state(chapter);
  const ch = $derived(CHAPTERS[shown]), goal = $derived(ch.squares[LAST]);
  const gem = $derived(ch.gem === 'all' ? '3種類のビッグジュエル' : `ビッグ${JEWELS[ch.gem].name}`);
  const known = (i) => i <= chapter || tours > 0;

  let vw = $state(0), vh = $state(0);
  const cols = $derived(vw > vh && vh <= 560 ? 8 : 4);
  const rows = $derived((LAST + 1) / cols), W = $derived(cols * 86 + 12), H = $derived(rows * 96 + 26);
  const nodes = $derived(ch.squares.map((_, i) => {
    const k = Math.floor(i / rows), r = k % 2 ? rows - 1 - (i % rows) : i % rows;
    return { x: 49 + k * 86, y: 58 + r * 96 };
  }));
  const road = $derived(nodes.map((n, i) => `${i ? 'L' : 'M'}${n.x} ${n.y}`).join(' '));
</script>

<svelte:window bind:innerWidth={vw} bind:innerHeight={vh} />

<header>
  <h2>第{shown + 1}章 {ch.title}</h2>
  <button class="x" onclick={close} aria-label="閉じる">✕</button>
</header>
<nav aria-label="章">
  {#each CHAPTERS as c, i}
    <button class:on={i === shown} aria-pressed={i === shown} disabled={!known(i)} onclick={() => (shown = i)}>{#if i === chapter}📍{/if}{known(i) ? `${i + 1}章` : '🔒'}</button>
  {/each}
</nav>
<div class="map" style:aspect-ratio="{W} / {H}">
  <div class="bg"><Scene scene={ch.scene} /></div>
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={ch.squares.map((s, i) => `${i}: ${squareName(s)}`).join('、')}>
    <path d={road} class="edge" /><path d={road} class="line" />
    {#each ch.squares as sq, i}
      <g transform="translate({nodes[i].x} {nodes[i].y})" class:past={shown === chapter && i < pos}>
        <circle r={i === LAST ? 29 : 25} class="node" class:here={shown === chapter && i === pos} class:game={sq.game} class:push={sq.push} class:goal={sq.goal} />
        <text y="1" class="icon">{squareLabel(sq)}</text>
        <rect x="-41" y="29" width="82" height="18" rx="9" class="plate" />
        <text y="42" class="name">{squareName(sq)}</text>
      </g>
    {/each}
    {#if shown === chapter}
      <g transform="translate({nodes[pos].x} {nodes[pos].y - 24})"><text class="camel" transform="scale(-1 1)">🐪</text></g>
    {/if}
  </svg>
</div>
<footer>
  {#if shown === chapter}<p>ゴールまで あと<b>{LAST - pos}</b>マス</p>{/if}
  <p>👑 メダル{goal.coins}枚 ＋ {gem}</p>
</footer>

<style>
  header { display: flex; align-items: center; justify-content: space-between; padding: 4px 4px 4px 14px; background: linear-gradient(90deg, #a8125f, #4d1033); }
  h2 { font-size: var(--fs-md); font-weight: 900; color: #ffe9a3; }
  .x { width: 44px; height: 44px; border: 0; background: none; color: #fff; font-size: 20px; cursor: pointer; }
  nav { display: flex; gap: 6px; padding: 8px 10px; }
  nav button { flex: 1; min-height: 40px; border: 2px solid #f0be4a88; border-radius: var(--r-pill); background: #14206b; color: #fff; font: 800 14px/1 var(--font); cursor: pointer; }
  nav .on { background: #f0be4a; color: #3a0d1e; }
  nav button:disabled { opacity: .5; cursor: default; }
  .map { position: relative; overflow: hidden; }
  .bg { position: absolute; inset: 0; filter: brightness(.6); }
  svg { position: relative; display: block; width: 100%; height: 100%; }
  path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .edge { stroke: #3a0d1e; stroke-opacity: .7; stroke-width: 20; }
  .line { stroke: #ffe9a3; stroke-width: 3; stroke-dasharray: 2 9; }
  .node { fill: #14206b; stroke: #f0be4a; stroke-width: 3; }
  .node.game { fill: #0b7f86; } .node.push { fill: #6a2bc0; } .node.goal { fill: #a8125f; stroke-width: 4; }
  .node.here { stroke: #fff; stroke-width: 5; }
  .past { filter: brightness(.6); }
  text { text-anchor: middle; font-weight: 900; fill: #ffe9a3; }
  .icon { font-size: 21px; dominant-baseline: central; }
  .plate { fill: #2a0d3f; opacity: .9; } /* 縦の道の点線が、名前に重ならないように */
  .name { font-size: 12.5px; fill: #fff; }
  .camel { font-size: 36px; }
  footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 14px; padding: 8px 14px 10px; font-size: var(--fs-sm); font-weight: 800; }
  footer p { margin: 0; }
  footer b { margin: 0 3px; font-size: 19px; color: #ffd23f; }
</style>
