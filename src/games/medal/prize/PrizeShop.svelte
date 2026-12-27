<script>
  // 景品交換所。保有メダルを景品と交換する。onback で前の画面へ、ongo(景品の id) で家の棚へ移る
  import { onMount } from 'svelte';
  import { PRIZES, loadRoom, exchange } from './prizes.js';
  import { loadCredits } from '../save.js';
  import { createAudio } from '../audio.js';

  let { onback, ongo } = $props();

  let credits = $state(loadCredits());
  let owned = $state.raw(loadRoom().owned);
  let pics = $state({});
  let pick = $state.raw(null), got = $state(false), failed = $state(false);
  let dialog, canvas, scene, show, audio, gotAt = 0;
  const kinds = $derived(Object.keys(owned).length);
  const num = (n) => n.toLocaleString();

  onMount(() => {
    let stop, dead = false;
    import('./scene.js').then((m) => { if (!dead) { scene = m; stop = m.thumbnails(PRIZES.map((p) => p.id), (id, src) => (pics[id] = src)); if (pick) stage(); } }).catch((e) => console.error(e));
    return () => { dead = true; stop?.(); show?.dispose(); audio?.close(); };
  });
  function stage() { if (!scene) return; show ??= scene.createShowcase(canvas); show.show(pick.id); }
  function open(p) { pick = p; got = failed = false; dialog.showModal(); stage(); }
  // 「交換する」の2度押しで、同じ場所に出た次のボタンまで押してしまわないようにする
  const after = (fn) => () => { if (performance.now() - gotAt > 600) fn(); };
  function buy() {
    if (got) return;
    if (!exchange(pick.id)) { failed = true; credits = loadCredits(); return; }
    got = true; gotAt = performance.now(); credits = loadCredits(); owned = loadRoom().owned;
    audio ??= createAudio(); audio?.resume(); audio?.bonus(true);
    show?.cheer();
  }
</script>

<div class="prize-shop">
  <header>
    <button class="btn btn--icon" onclick={onback} aria-label="戻る">←</button>
    <h1>景品交換所</h1>
    <span class="pill">🪙 <b>{num(credits)}</b></span>
  </header>
  <div class="sub">
    <span>集めた景品 <b>{kinds}</b> / {PRIZES.length}種類</span>
    <button class="btn go" onclick={() => ongo()}>家の棚を見る</button>
  </div>

  <ul>
    {#each PRIZES as p (p.id)}
      <li>
        <button class="card" class:far={credits < p.price} onclick={() => open(p)}>
          <span class="pic">{#if pics[p.id]}<img src={pics[p.id]} alt="" />{/if}</span>
          {#if owned[p.id]}<span class="have">{owned[p.id]}個</span>{/if}
          <strong>{p.name}</strong>
          <span class="price">🪙{num(p.price)}枚</span>
        </button>
      </li>
    {/each}
  </ul>

  <dialog bind:this={dialog} aria-labelledby="prize-name" onclose={() => { show?.show(null); pick = null; }} onclick={(e) => e.target === dialog && dialog.close()}>
    <div class="in" class:got>
      <canvas bind:this={canvas} aria-hidden="true"></canvas>
      {#if pick}
        {#if got}<p class="hit" role="status">景品ゲット！</p>{/if}
        <h2 id="prize-name">{pick.name}</h2>
        <p class="text">{pick.text}</p>
        {#if got}
          <button class="btn" onclick={after(() => ongo(pick.id))}>家の棚に飾る</button>
          <button class="btn sub-btn" onclick={after(() => dialog.close())}>ほかの景品を見る</button>
        {:else}
          <dl>
            <div><dt>必要なメダル</dt><dd>{num(pick.price)}枚</dd></div>
            <div><dt>持っているメダル</dt><dd>{num(credits)}枚</dd></div>
            {#if credits >= pick.price}<div><dt>交換した後</dt><dd>{num(credits - pick.price)}枚</dd></div>{/if}
          </dl>
          {#if failed}<p class="err" role="alert">交換できませんでした。メダルは減っていません。</p>{/if}
          <button class="btn" disabled={credits < pick.price} onclick={buy}>{credits < pick.price ? `あと${num(pick.price - credits)}枚` : '交換する'}</button>
          <button class="btn sub-btn" onclick={() => dialog.close()}>やめる</button>
        {/if}
      {/if}
    </div>
  </dialog>
</div>

<style>
  .prize-shop { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--s-3); width: min(100%, 760px); margin: 0 auto; }
  header { display: flex; align-items: center; gap: var(--s-3); }
  h1 { flex: 1; margin: 0; font-size: var(--fs-lg); font-weight: 900; }
  .pill { min-height: 44px; }
  .pill b { font-size: var(--fs-lg); font-weight: 900; }
  .sub { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); color: var(--text-dim); font-size: var(--fs-sm); font-weight: 700; }
  .sub b { color: var(--text); }
  .go { min-height: 44px; padding: 0 var(--s-4); background: var(--surface-2); color: var(--text); font-size: var(--fs-sm); }
  ul {
    flex: 1; min-height: 0; margin: 0; padding: 3px 3px var(--s-3); list-style: none; overflow-y: auto; touch-action: pan-y;
    display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--s-3); align-content: start;
  }
  .card {
    position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 0 0 var(--s-3); overflow: hidden;
    border: 0; border-radius: var(--r-md); background: var(--surface); color: var(--text); font: inherit; cursor: pointer; box-shadow: var(--lift);
  }
  .card:active { transform: translateY(3px); box-shadow: none; }
  .pic { width: 100%; aspect-ratio: 1.15; margin-bottom: var(--s-2); position: relative; background: radial-gradient(circle at 50% 42%, #7a3a9a, #35195f 72%); }
  .pic img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
  .card strong { padding: 0 6px; font-size: var(--fs-sm); font-weight: 800; line-height: 1.35; }
  .price { color: #ffd23f; font-size: var(--fs-md); font-weight: 900; font-variant-numeric: tabular-nums; }
  .far .price { color: var(--text-dim); }
  .have { position: absolute; top: 8px; right: 8px; padding: 1px 10px; border-radius: var(--r-pill); background: #ffd23f; color: #17143a; font-size: var(--fs-xs); font-weight: 900; }
  dialog {
    margin: auto; width: min(380px, calc(100% - 24px)); max-height: calc(100dvh - 16px); padding: 0; overflow: hidden auto; touch-action: pan-y;
    border: 0; border-radius: var(--r-lg); background: var(--surface); color: var(--text);
  }
  dialog::backdrop { background: rgb(15 13 43 / .8); }
  .in { position: relative; display: flex; flex-direction: column; align-items: stretch; gap: var(--s-2); padding: 0 var(--s-5) var(--s-5); text-align: center; }
  canvas { align-self: center; width: min(280px, 38dvh); aspect-ratio: 1; }
  .in::before { content: ''; position: absolute; z-index: -1; inset: 0 0 auto; height: min(280px, 38dvh); background: radial-gradient(circle at 50% 50%, #8a45ac, #35195f 75%); }
  .in { z-index: 0; }
  .got::before { background: radial-gradient(circle at 50% 50%, #ffd98a, #c2512e 48%, #4a1748 82%); }
  .hit { position: absolute; left: 0; right: 0; top: 10px; font-size: 1.75rem; font-weight: 900; color: #fff; text-shadow: 0 3px 0 #5a1030; animation: hit .4s ease-out; }
  @keyframes hit { from { transform: scale(.4); opacity: 0; } 70% { transform: scale(1.15); } }
  h2 { margin-top: var(--s-2); font-size: var(--fs-lg); font-weight: 900; line-height: 1.3; }
  .text { font-size: var(--fs-sm); color: var(--text-dim); }
  dl { margin: var(--s-2) 0; }
  dl div { display: flex; justify-content: space-between; font-size: var(--fs-sm); }
  dt { color: var(--text-dim); }
  dd { margin: 0; font-weight: 900; font-variant-numeric: tabular-nums; }
  .err { font-size: var(--fs-sm); color: var(--danger); }
  dialog .btn { flex: none; }
  dialog .btn:disabled { opacity: .55; cursor: default; }
  .sub-btn { background: var(--surface-2); color: var(--text); }
  @media (orientation: landscape) and (max-height: 560px) {
    dialog { width: min(640px, calc(100% - 24px)); }
    .in { display: grid; grid-template-columns: 240px 1fr; align-content: center; column-gap: var(--s-5); padding: var(--s-3) var(--s-5) var(--s-3) 0; min-height: 260px; }
    .in > :global(*) { grid-column: 2; }
    .in > canvas { grid-column: 1; grid-row: 1 / span 8; width: 240px; }
    .in::before { inset: 0 auto 0 0; width: 240px; height: auto; }
    .hit { right: auto; width: 240px; }
  }
</style>
