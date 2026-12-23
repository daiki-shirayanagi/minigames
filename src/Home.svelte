<script>
  import ShareButton from './ShareButton.svelte';
  import { checkForUpdate } from './pwa.svelte.js';
  import { games, genres } from './games/index.js';
  import { install, promptInstall } from './frost-app/install.svelte.js';
  import InstallDialog from './InstallDialog.svelte';
  import { statsOn } from './stats.js';
  import { COPYRIGHT, HOME_URL, unofficial } from './copyright.js';

  const originals = games.filter((g) => g.original);
  const classics = games.filter((g) => !g.original);
  const sections = genres
    .map((gn) => ({ ...gn, items: classics.filter((g) => g.genre === gn.id) }))
    .filter((sec) => sec.items.length);
  // 定番ゲームは通常折りたたみ（開閉状態はセッション中のみ保持）
  let showClassics = $state(sessionStorage.getItem('home-classics') === '1');
  $effect(() => sessionStorage.setItem('home-classics', showClassics ? '1' : '0'));
  let filter = $state(sessionStorage.getItem('home-genre') ?? 'all');
  $effect(() => sessionStorage.setItem('home-genre', filter));
  const shown = $derived(filter === 'all' ? sections : sections.filter((sec) => sec.id === filter));

  // インストール: ブラウザの画面を出せればそれを、出せなければ手順を出す
  let instOpen = $state(false);
  async function onInstall() { if (!(await promptInstall())) instOpen = true; }

  // 手動の更新確認（控えめに一番下）。新しい版があればいつもの確認ダイアログが出る
  let upd = $state('idle'); // idle | busy | latest | offline | error | found
  let updTimer;
  async function onCheck() {
    if (upd === 'busy') return;
    clearTimeout(updTimer);
    upd = 'busy';
    upd = await checkForUpdate();
    updTimer = setTimeout(() => (upd = 'idle'), 3000);
  }
  const updLabel = $derived({ idle: '↻ 更新を確認', busy: '確認中…', latest: '最新版です', offline: 'オフラインのため確認できません',
    error: '確認できませんでした', found: '↻ 更新を確認' }[upd]);
</script>

<main class="wrap">
  <header class="head">
    <div>
      <h1>Mini Games</h1>
      <p>暇つぶし用の自作ミニゲーム集</p>
    </div>
    <ShareButton />
  </header>
  {#if !install.installed && !unofficial}
    <button class="btn inst" onclick={onInstall}>📲 アプリをインストール</button>
  {/if}
{#snippet cart(g)}
  <a class="cart" href="#/{g.id}" style="--accent:{g.color}">
    <div class="cart__art" aria-hidden="true">{g.emoji}</div>
    <div class="cart__body">
      <h3 class="cart__title">{g.title}</h3>
      <p class="cart__desc">{g.desc}</p>
    </div>
  </a>
{/snippet}
  <section class="genre">
    <h2 class="genre__title"><span aria-hidden="true">⭐</span> オリジナル</h2>
    <div class="list">
      {#each originals as g (g.id)}{@render cart(g)}{/each}
    </div>
  </section>
  <button class="more" aria-expanded={showClassics} onclick={() => (showClassics = !showClassics)}>
    {showClassics ? '▲ 定番ゲームを隠す' : '▼ 定番ゲームを表示'} <small>{classics.length}</small>
  </button>
  {#if showClassics}
    <nav class="chips" aria-label="ジャンル">
      <button class="chip" class:is-on={filter === 'all'} onclick={() => (filter = 'all')}>すべて <small>{classics.length}</small></button>
      {#each sections as sec (sec.id)}
        <button class="chip" class:is-on={filter === sec.id} onclick={() => (filter = sec.id)}>{sec.emoji} {sec.label} <small>{sec.items.length}</small></button>
      {/each}
    </nav>
    {#each shown as sec (sec.id)}
      <section class="genre">
        <h2 class="genre__title"><span aria-hidden="true">{sec.emoji}</span> {sec.label}</h2>
        <div class="list">
          {#each sec.items as g (g.id)}{@render cart(g)}{/each}
        </div>
      </section>
    {/each}
  {/if}
  <footer>
    <a href="#/design">デザインシステム</a>
    <button class="upd" onclick={onCheck} disabled={upd === 'busy'} aria-live="polite">{updLabel}</button>
    <small class="copy">{#if unofficial}<a href={HOME_URL}>公式版はこちら</a>　{/if}{COPYRIGHT}{#if statsOn}　<a href="./stats.html">プレイ数の記録について</a>{/if}</small>
  </footer>
</main>
{#if instOpen}<InstallDialog name="ゲーム集" onclose={() => (instOpen = false)} />{/if}

<style>
  .wrap { max-width: 720px; margin: 0 auto; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); padding: var(--s-6) 0 var(--s-4); }
  .head h1 { font-size: var(--fs-xl); font-weight: 900; line-height: 1.1; letter-spacing: -.01em; }
  .head p { margin-top: var(--s-2); color: var(--text-dim); }
  .inst { margin-bottom: var(--s-5); }
  .chips { display: flex; gap: var(--s-2); overflow-x: auto; padding: var(--s-1) 0 var(--s-3); margin-bottom: var(--s-2);
    position: sticky; top: 0; z-index: 2; background: var(--bg); scrollbar-width: none; }
  .chips::-webkit-scrollbar { display: none; }
  .chip { flex: none; min-height: 40px; padding: 0 var(--s-4); border: 2px solid var(--line); border-radius: var(--r-pill);
    background: var(--surface); color: var(--text-dim); font: inherit; font-size: var(--fs-sm); font-weight: 700; cursor: pointer; white-space: nowrap; }
  .chip small { margin-left: 2px; font-size: var(--fs-xs); opacity: .7; }
  .chip.is-on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .more { display: block; width: 100%; min-height: 48px; margin: var(--s-6) 0 var(--s-4); border: 2px dashed var(--line);
    border-radius: var(--r-pill); background: transparent; color: var(--text-dim); font: inherit; font-size: var(--fs-sm); font-weight: 700; cursor: pointer; }
  .more small { margin-left: 2px; font-size: var(--fs-xs); opacity: .7; }
  .genre + .genre { margin-top: var(--s-6); }
  .genre__title { font-size: var(--fs-lg); font-weight: 900; margin-bottom: var(--s-3); }
  .list { display: grid; gap: var(--s-4); grid-template-columns: 1fr; }
  @media (min-width: 600px) { .list { grid-template-columns: 1fr 1fr; } }
  footer { margin-top: var(--s-6); font-size: var(--fs-sm); display: flex; flex-wrap: wrap; align-items: center;
    justify-content: space-between; gap: var(--s-3); }
  .upd { min-height: 40px; padding: 0; border: 0; background: none; color: var(--text-dim); font: inherit; cursor: pointer; }
  .upd:disabled { cursor: default; opacity: .7; }
  footer a { color: var(--text-dim); }
  .copy { flex-basis: 100%; color: var(--text-dim); font-size: var(--fs-xs); }
</style>
