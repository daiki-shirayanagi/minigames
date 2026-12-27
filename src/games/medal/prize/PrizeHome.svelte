<script>
  // 家の棚。景品を選び、置く場所を押して飾る。onback で前の画面へ、ongo で交換所へ移る。fresh は交換したばかりの景品で、手に持った状態で開く
  import { onMount } from 'svelte';
  import { COLS, loadRoom, prizeOf, stored, place, putAway } from './prizes.js';

  let { onback, ongo, fresh = null } = $props();

  let room = $state.raw(loadRoom());
  const box = $derived(stored(room));
  // 手に持っている景品 { id, from }。from は棚の場所で、しまってあった物は null
  let hand = $state.raw(null);
  // svelte-ignore state_referenced_locally
  if (fresh && stored(room).some((p) => p.id === fresh)) hand = { id: fresh, from: null };
  let slots = $state.raw([]), pics = $state({}), error = $state(false);
  let canvas, wrap, view = $state.raw(null), scene = $state.raw(null);

  onMount(() => {
    let ro, dead = false;
    import('./scene.js').then((m) => {
      if (dead) return;
      view = m.createRoom(canvas); scene = m;
      ro = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width && height) slots = view.resize(width, height); });
      ro.observe(wrap);
    }).catch((e) => { console.error(e); error = true; });
    return () => { dead = true; ro?.disconnect(); view?.dispose(); };
  });
  $effect(() => { view?.set(room.shelf, hand?.from ?? null); });
  $effect(() => scene?.thumbnails(Object.keys(room.owned), (id, src) => (pics[id] = src)));

  function tap(i) {
    const id = room.shelf[i];
    if (!hand) { if (id) hand = { id, from: i }; return; }
    if (hand.from !== i) room = place(room, hand.id, hand.from, i);
    hand = null;
  }
  const take = (id) => (hand = hand?.id === id && hand.from === null ? null : { id, from: null });
  const spot = (i) => `${Math.floor(i / COLS) + 1}段目の左から${(i % COLS) + 1}番目`;
  const label = (i) => {
    const p = prizeOf(room.shelf[i]);
    if (!hand) return p ? `${spot(i)}、${p.name}。選ぶ` : `${spot(i)}、空き`;
    return `${prizeOf(hand.id).name}を${spot(i)}に置く${p && hand.from !== i ? `。今は${p.name}` : ''}`;
  };
</script>

<div class="prize-home">
  <header>
    <button class="btn btn--icon" onclick={onback} aria-label="戻る">←</button>
    <h1>家の棚</h1>
    <button class="btn go" onclick={() => ongo()}>景品交換所へ</button>
  </header>

  <div class="view" bind:this={wrap}>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
    {#if error}<p class="load">棚を表示できませんでした</p>{:else if !slots.length}<p class="load">部屋の明かりをつけています…</p>{/if}
    {#each slots as s, i}
      <button class="slot" class:open={hand && !room.shelf[i]} class:swap={hand && room.shelf[i] && hand.from !== i} class:held={hand?.from === i}
        style="left:{s.left}%;top:{s.top}%;width:{s.width}%;height:{s.height}%" disabled={!hand && !room.shelf[i]} onclick={() => tap(i)} aria-label={label(i)}></button>
    {/each}
  </div>

  <section>
    <div class="say" aria-live="polite">
      {#if hand}
        <p><b>{prizeOf(hand.id).name}</b>を置く場所を押す</p>
        {#if hand.from !== null}<button class="btn" onclick={() => { room = putAway(room, hand.from); hand = null; }}>しまう</button>{/if}
        <button class="btn" onclick={() => (hand = null)}>やめる</button>
      {:else if !Object.keys(room.owned).length}
        <p>まだ景品がない。メダルをためて、交換所で景品をもらおう。</p>
      {:else}
        <p>{box.length ? '飾りたい景品を押す。飾った景品は、押すと動かせる。' : '景品はすべて飾ってある。押すと動かせる。'}</p>
      {/if}
    </div>
    {#if box.length}
      <ul aria-label="しまってある景品">
        {#each box as p (p.id)}
          <li><button class="item" aria-pressed={hand?.id === p.id && hand.from === null} onclick={() => take(p.id)} aria-label="{p.name}、{p.n}個">
            {#if pics[p.id]}<img src={pics[p.id]} alt="" />{/if}
            {#if p.n > 1}<span>×{p.n}</span>{/if}
          </button></li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<style>
  .prize-home { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--s-3); }
  header { display: flex; align-items: center; gap: var(--s-3); }
  h1 { flex: 1; margin: 0; font-size: var(--fs-lg); font-weight: 900; }
  .go { min-height: 44px; padding: 0 var(--s-4); background: var(--surface-2); color: var(--text); font-size: var(--fs-sm); }
  .view { position: relative; flex: 1; min-height: 0; overflow: hidden; border-radius: var(--r-md); background: #1d3c46; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .load { position: absolute; inset: 0; display: grid; place-items: center; background: #1d3c46; font-weight: 700; }
  .slot { position: absolute; padding: 0; border: 0; border-radius: 10px; background: none; cursor: pointer; }
  .slot:disabled { cursor: default; }
  .slot.open { box-shadow: inset 0 0 0 2px #ffe9a3; background: rgba(255, 233, 163, .2); }
  .slot.swap { box-shadow: inset 0 0 0 2px rgba(255, 255, 255, .45); }
  .slot.held { box-shadow: inset 0 0 0 3px #ffd23f; }
  .slot:focus-visible { outline: 3px solid #fff; outline-offset: -3px; }
  section { flex: none; width: min(100%, 620px); margin: 0 auto; display: flex; flex-direction: column; gap: var(--s-2); }
  .say { min-height: 44px; display: flex; align-items: center; gap: var(--s-2); font-size: var(--fs-sm); }
  .say p { flex: 1; line-height: 1.4; }
  .say .btn { flex: none; min-height: 44px; padding: 0 var(--s-4); background: var(--surface-2); color: var(--text); font-size: var(--fs-sm); }
  ul { margin: 0; padding: 3px; display: flex; gap: var(--s-2); list-style: none; overflow-x: auto; touch-action: pan-x; }
  li { flex: none; }
  .item { position: relative; width: 72px; height: 72px; padding: 0; overflow: hidden; border: 0; border-radius: var(--r-sm); background: radial-gradient(circle, #7a3a9a, #35195f 80%); cursor: pointer; }
  .item[aria-pressed='true'] { box-shadow: 0 0 0 3px #ffd23f; }
  .item img { display: block; width: 100%; height: 100%; }
  .item span { position: absolute; right: 4px; bottom: 3px; padding: 0 6px; border-radius: var(--r-pill); background: rgba(15, 13, 43, .8); color: #fff; font-size: var(--fs-xs); font-weight: 800; }
  /* 横持ちのスマホ: 部屋を左いっぱい、操作を右に寄せる */
  @media (orientation: landscape) and (max-height: 560px) {
    .prize-home { display: grid; grid-template: auto 1fr / minmax(0, 1fr) 300px; }
    .view { grid-area: 1 / 1 / -1 / 2; }
    header, section { grid-column: 2; width: 100%; }
    header { gap: var(--s-2); }
    section { min-height: 0; }
    .say { flex-wrap: wrap; }
    .say p { flex-basis: 100%; }
    ul { flex-wrap: wrap; overflow: hidden auto; touch-action: pan-y; }
  }
</style>
