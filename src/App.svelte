<script>
  import Home from './Home.svelte';
  import DesignSystem from './DesignSystem.svelte';
  import UpdatePrompt from './UpdatePrompt.svelte';
  import { games } from './games/index.js';
  import { countPlay } from './stats.js';
  import { pwa, askOnOpen, askOnLaunch } from './pwa.svelte.js';

  let hash = $state(location.hash);
  const game = $derived(games.find((g) => hash === `#/${g.id}`));

  askOnLaunch(games.find((g) => location.hash === `#/${g.id}`));

  // 遊ばれた回数。タイトル画面があるゲーム（titled）は、始めたときにゲーム側で数える
  $effect(() => { if (game && !game.titled) countPlay(game); });

  // 画面切替時にスクロール位置を引き継がない（一覧を下までスクロールしてから開くと
  // 高さ固定のゲーム画面が上にずれて上部が隠れるため）。一覧へ戻ったら元の位置を復元。
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  let homeY = 0;
  function onhashchange() {
    const wasHome = !games.some((g) => hash === `#/${g.id}`) && hash !== '#/design';
    if (wasHome) homeY = window.scrollY;
    hash = location.hash;
    askOnOpen(game);
    const toHome = !games.some((g) => hash === `#/${g.id}`) && hash !== '#/design';
    const y = toHome ? homeY : 0;
    window.scrollTo(0, y);
    requestAnimationFrame(() => window.scrollTo(0, y)); // 描画（非同期ロード）後にも念のため
  }
</script>

<svelte:window {onhashchange} />

{#if hash === '#/design'}
  <DesignSystem />
{:else if game && pwa.gate}
  <!-- アップデートの確認に答えるまで、ゲームを始めない -->
{:else if game}
  {#await game.load() then mod}
    {@const Game = mod.default}
    <Game {game} />
  {/await}
{:else}
  <Home />
{/if}

<UpdatePrompt {hash} />
