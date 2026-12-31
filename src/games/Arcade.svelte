<script>
  // ゲームセンターの入口。ゲーム機、景品交換所、家の棚を選ぶ。
  // 端末の「戻る」でも入口に戻れるよう、開いた場所をブラウザの履歴に積む
  import { askAtHome } from '../pwa.svelte.js';
  import ShareButton from '../ShareButton.svelte';
  import { tick } from 'svelte';
  import { medals, money } from './arcade/wallet.js';
  import { MACHINES } from './arcade/machines.js';

  let { game } = $props();

  const ROOMS = { shop: () => import('./medal/prize/PrizeShop.svelte'), home: () => import('./medal/prize/PrizeHome.svelte') };
  const known = (id) => (ROOMS[id] || MACHINES.some((m) => m.id === id) ? id : null);
  let place = $state(known(history.state?.arcade));
  askAtHome(() => !place);
  let fresh = $state(null);  // 交換したばかりで、棚に飾る景品
  let purse = $state.raw({ medals: medals(), yen: money().yen });
  let info = $state.raw({});
  const look = () => { purse = { medals: medals(), yen: money().yen }; info = Object.fromEntries(MACHINES.map((m) => [m.id, m.status?.()])); };
  look();

  function open(id) { history.pushState({ arcade: id }, ''); place = id; }
  // 交換所と棚の間は、履歴を増やさずに入れかわる
  function swap(id, item = null) { fresh = item; history.replaceState({ arcade: id }, ''); place = id; }
  function back() { if (history.state?.arcade) history.back(); else place = null; }
  async function onpopstate() {
    place = known(history.state?.arcade);
    if (!place) { fresh = null; await tick(); look(); } // 遊んでいた台が保存を終えてから読む
  }
</script>

<svelte:window {onpopstate} />

<div class="arcade" style="--accent:{game.color}">
  {#if place === 'shop' || place === 'home'}
    {#await ROOMS[place]() then { default: Room }}
      {#if place === 'shop'}<Room onback={back} ongo={(id = null) => swap('home', id)} />
      {:else}<Room {fresh} onback={back} ongo={() => swap('shop')} />{/if}
    {/await}
  {:else if place}
    {#await MACHINES.find((m) => m.id === place).load() then { default: Machine }}{#key place}<Machine {game} onback={back} {...MACHINES.find((m) => m.id === place).props} />{/key}{/await}
  {:else}
    <div class="topbar">
      <a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>
      <ShareButton {game} />
      <div class="score"><span class="pill">🪙 <b>{purse.medals.toLocaleString()}</b></span><span class="pill allowance">おこづかい <b>{purse.yen.toLocaleString()}円</b></span></div>
    </div>
    <main class="hall">
      <h1><span>MEDAL</span> <span>ARCADE</span></h1>
      {#snippet unit(m)}
        <button class="unit" style="--neon:{m.neon}" onclick={() => open(m.id)}>
          <svg viewBox="0 0 200 250" aria-hidden="true">{@html m.art}</svg>
          <strong>{m.name}</strong>
          <span>{m.lead}</span>
          {#if info[m.id]}<em>{info[m.id]}</em>{/if}
        </button>
      {/snippet}
      <div class="floor">{#each MACHINES.filter((m) => !m.kids) as m (m.id)}{@render unit(m)}{/each}</div>
      <section class="kids" aria-labelledby="kids-corner">
        <h2 id="kids-corner">キッズコーナー</h2>
        <div class="floor">{#each MACHINES.filter((m) => m.kids) as m (m.id)}{@render unit(m)}{/each}</div>
      </section>
      <div class="rooms">
        <button style="--c:#ff5fa8" onclick={() => open('shop')}><i aria-hidden="true">🎁</i><b>景品交換所</b><small>メダルを景品と交換</small></button>
        <button style="--c:#5fd0ff" onclick={() => open('home')}><i aria-hidden="true">🏠</i><b>家の棚</b><small>もらった景品を飾る</small></button>
      </div>
    </main>
  {/if}
</div>

<style>
  .arcade { display: flex; flex-direction: column; gap: var(--s-3); height: calc(100dvh - var(--safe-t) - var(--safe-b) - var(--s-4) - var(--s-5)); }
  .score { display: flex; gap: var(--s-2); }
  .score .pill { min-height: 44px; white-space: nowrap; }
  .hall {
    flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--s-4); padding: var(--s-4) var(--s-3); overflow-y: auto;
    width: min(100%, 720px); margin: 0 auto; border-radius: var(--r-md); box-shadow: var(--lift);
    /* 天井の照明、壁、光る床 */
    background:
      radial-gradient(60% 90px at 25% 0, #ff4fa055, transparent), radial-gradient(60% 90px at 75% 0, #3fc8ff55, transparent),
      repeating-linear-gradient(90deg, #ffffff08 0 2px, transparent 2px 64px),
      linear-gradient(#150c3a, #2a1560 58%, #3c1a72 60%, #12092e);
  }
  h1 { flex: none; text-align: center; font-size: min(2.6rem, 10vw); line-height: 1.1; font-weight: 900; letter-spacing: .06em; }
  h1 span:first-child { color: #fff; text-shadow: 0 0 6px #ff5fa8, 0 0 18px #ff2f8c, 0 0 40px #ff2f8c; }
  h1 span:last-child { color: #fff; text-shadow: 0 0 6px #5fd8ff, 0 0 18px #18a8ff, 0 0 40px #18a8ff; }
  .floor { flex: 1 0 auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: var(--s-3); align-items: start; align-content: center; }
  .unit { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 0 0 var(--s-2); border: 0; background: none; color: #fff; font: inherit; cursor: pointer; transition: transform .12s; }
  .unit:active { transform: scale(.97); }
  .unit svg { width: 100%; max-height: 30dvh; filter: drop-shadow(0 0 14px color-mix(in srgb, var(--neon) 55%, transparent)); }
  .unit strong { font-size: 1.125rem; line-height: 1.3; font-weight: 900; }
  .unit span { min-height: 2.8em; font-size: var(--fs-xs); line-height: 1.4; color: #d9cff5; }
  .unit em { padding: 2px 10px; border-radius: 99px; background: var(--neon); color: #160a30; font-style: normal; font-size: var(--fs-xs); font-weight: 900; }
  .kids { flex: none; padding: 0 4px var(--s-2); border-radius: 20px; background: linear-gradient(#ffcf5a26, #ff7fae26); box-shadow: inset 0 0 0 2px #ffd97a80; }
  h2 { width: max-content; margin: -10px auto var(--s-2); padding: 2px 18px; border-radius: 99px; background: #ffd23f; color: #3a1d00; font-size: var(--fs-sm); font-weight: 900; }
  .kids .floor { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; }
  .kids .unit strong { font-size: 13px; letter-spacing: -.04em; white-space: nowrap; } .kids .unit span { min-height: 0; font-size: 10.5px; }
  .rooms { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); }
  .rooms button { display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: 10px; padding: 10px 12px; border: 2px solid var(--c); border-radius: 16px; background: #140a33cc; color: #fff; font: inherit; text-align: left; cursor: pointer; box-shadow: 0 0 14px color-mix(in srgb, var(--c) 40%, transparent), 0 4px 0 #0b0620; }
  .rooms button:active { transform: translateY(3px); }
  .rooms i { grid-row: span 2; font-size: 1.75rem; font-style: normal; }
  .rooms b { font-weight: 900; line-height: 1.3; } .rooms small { color: #cfc4ee; font-size: 11px; line-height: 1.3; }
  @media (orientation: landscape) and (max-height: 560px) {
    .hall { display: grid; grid-template: auto auto / 170px 1fr 1.4fr; align-items: start; width: 100%; padding: var(--s-3); gap: var(--s-2) var(--s-4); }
    h1 { font-size: 1.75rem; } h1 span { display: block; }
    .hall > .floor { grid-area: 1 / 2 / -1 / 3; } .kids { grid-area: 1 / 3 / -1 / 4; margin-top: 10px; } .kids .unit strong { font-size: 11.5px; } .rooms { grid-template-columns: 1fr; align-content: end; }
    .unit svg { max-height: 46dvh; }
  }
</style>
