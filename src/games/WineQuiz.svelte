<script>
  // ワインクイズ。一覧から問題を選ぶ → 答えと解説を見る、だけ。即解答（最初の設定）と四択を切り替えられる。問題は wine/questions.js
  import { tick } from 'svelte';
  import { askAtHome } from '../pwa.svelte.js';
  import ShareButton from '../ShareButton.svelte';
  import Visual from './wine/Visual.svelte';
  import { VISUALS, WINES } from './wine/visuals.js';
  import { GENRES, QUESTIONS } from './wine/questions.js';

  let { game } = $props();

  let genre = $state('all');
  const MODE_KEY = 'mg:wine-quiz:mode';
  let choice = $state((() => { try { return localStorage.getItem(MODE_KEY) === 'choice'; } catch { return false; } })()); // true は四択モード
  function setMode(on) { choice = on; try { localStorage.setItem(MODE_KEY, on ? 'choice' : 'instant'); } catch { /* 保存できなくても遊べる */ } }
  let word = $state(''); // 検索の言葉
  let id = $state(null); // 開いている問題。null は一覧
  let order = $state([0, 1, 2, 3]);
  let picked = $state(null); // 選んだ答え
  let open = $state(false); // 答えを表示中
  let listY = 0;

  // 検索は、全角半角・ひらがなカタカナ・大文字小文字の違いと、中黒や空白を無視する。空白で区切ると「すべて含む」
  const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[・･=＝\-]/g, '');
  const TEXT = new Map(QUESTIONS.map((q) => { const w = WINES[VISUALS[q.id]?.w]; return [q.id, norm([q.q, q.c[0], q.e, q.src.quote, w?.[3], w?.[4]].join('\n'))]; }));
  const words = $derived(norm(word).split(/\s+/).filter(Boolean));
  const hits = $derived(words.length ? QUESTIONS.filter((q) => words.every((w) => TEXT.get(q.id).includes(w))) : QUESTIONS);
  const shown = $derived(genre === 'all' ? hits : hits.filter((q) => q.g === genre));
  const at = $derived(shown.findIndex((q) => q.id === id));
  const q = $derived(shown[at]);
  const label = (g) => GENRES.find((x) => x.id === g).label;
  askAtHome(() => !q);

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  async function show(next, y = 0) {
    id = next; picked = null; open = !choice; order = shuffle([0, 1, 2, 3]);
    await tick();
    window.scrollTo(0, y);
  }
  // 端末の「戻る」でも一覧に戻れるよう、問題を開いたら履歴を1つ積む
  function choose(next) { listY = window.scrollY; history.pushState({ wine: next }, ''); show(next); }
  function move(d) { const next = shown[at + d].id; history.replaceState({ wine: next }, ''); show(next); }
  const onpopstate = (e) => { const next = e.state?.wine ?? null; show(next, next ? 0 : listY); };
  function answer(o) { if (!open) { picked = o; open = true; } }
</script>

<svelte:window {onpopstate} />

<div class="game" style="--accent:{game.color}">
  <div class="topbar">
    {#if q}
      <button class="btn btn--icon" onclick={() => history.back()} aria-label="問題一覧へ戻る">←</button>
    {:else}
      <a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>
    {/if}
    <ShareButton {game} />
    {#if q}<span class="pill">{label(q.g)}</span>{/if}
  </div>

  {#if q}
    <h1 class="q">{q.q}</h1>
    {#if choice}
    <ol class="choices">
      {#each order as o, n (o)}
        <li>
          <button class="choice" class:good={open && o === 0} class:off={open && o !== 0} class:mine={open && picked === o && o !== 0} disabled={open} onclick={() => answer(o)}>
            <i>{n + 1}</i><span>{q.c[o]}</span>{#if open && o === 0}<em>正解</em>{/if}
          </button>
        </li>
      {/each}
    </ol>
    {:else}
      <p class="answer"><small>答え</small>{q.c[0]}</p>
    {/if}
    {#if open}
      <section class="explain" role="status">
        <h2>解説</h2>
        {#if VISUALS[q.id]}<Visual id={q.id} />{/if}
        <figure>
          <blockquote cite={q.src.url}>{q.src.quote}</blockquote>
          <figcaption>引用：<a href={q.src.url} target="_blank" rel="noopener">{q.src.shop}「{q.src.title}」</a></figcaption>
        </figure>
        <p class="note"><b>補足</b> {q.e}</p>
      </section>
    {:else}
      <button class="btn wide" onclick={() => (open = true)}>答えを見る</button>
    {/if}
    <nav class="nav" aria-label="問題の移動">
      <button class="btn sub" disabled={at === 0} onclick={() => move(-1)}>前の問題</button>
      <button class="btn sub" disabled={at === shown.length - 1} onclick={() => move(1)}>次の問題</button>
    </nav>
  {:else}
    <h1>{game.title}</h1>
    <div class="modes" role="group" aria-label="答えの出し方">
      <button aria-pressed={!choice} onclick={() => setMode(false)}>即解答</button>
      <button aria-pressed={choice} onclick={() => setMode(true)}>四択</button>
    </div>
    <input class="search" type="search" bind:value={word} placeholder="キーワードで探す（例：シャブリ）" aria-label="キーワードで探す" autocomplete="off" enterkeyhint="search" onkeydown={(e) => e.key === 'Enter' && !e.isComposing && e.target.blur()} />
    <div class="chips" role="group" aria-label="ジャンルで絞り込む">
      {#each [{ id: 'all', label: 'すべて' }, ...GENRES] as g (g.id)}
        <button class="chip" aria-pressed={genre === g.id} onclick={() => (genre = g.id)}>
          {g.label} <small>{g.id === 'all' ? hits.length : hits.filter((x) => x.g === g.id).length}</small>
        </button>
      {/each}
    </div>
    {#if !shown.length}
      <p class="none" role="status">「{word.trim()}」の問題は{genre === 'all' ? '' : 'このジャンルには'}ありません。</p>
      <button class="btn sub" onclick={() => { word = ''; genre = 'all'; }}>すべての問題を見る</button>
    {/if}
    <ul class="list">
      {#each shown as x (x.id)}
        <li><button class="row" onclick={() => choose(x.id)}>{#if genre === 'all'}<small>{label(x.g)}</small>{/if}{x.q}</button></li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .game { --on-accent: #1d0f22; display: flex; flex-direction: column; gap: var(--s-4); max-width: 560px; margin: 0 auto; touch-action: manipulation; word-break: auto-phrase; overflow-wrap: anywhere; }
  h1 { font-size: 1.5rem; font-weight: 900; line-height: 1.5; }
  .wide { width: 100%; min-height: 56px; }
  .sub { background: var(--surface-2); color: var(--text); }
  .topbar .pill { min-height: 40px; }

  .modes { display: grid; grid-template-columns: 1fr 1fr; padding: 4px; background: var(--surface); border-radius: var(--r-pill); }
  .modes button { min-height: 44px; border: 0; border-radius: var(--r-pill); background: none; color: var(--text-dim); font: 900 1rem var(--font); cursor: pointer; }
  .modes button[aria-pressed='true'] { background: var(--accent); color: var(--on-accent); }
  .answer { margin: 0; padding: var(--s-3) var(--s-4); background: var(--accent); border-radius: var(--r-sm); color: var(--on-accent); font-size: 1.25rem; font-weight: 900; line-height: 1.5; }
  .answer small { display: block; font-size: var(--fs-sm); }
  .search { width: 100%; min-height: 48px; padding: 0 var(--s-4); border: 2px solid var(--line); border-radius: var(--r-pill); background: var(--surface); color: var(--text); font: 700 1rem var(--font); }
  .search::placeholder { color: var(--text-dim); }
  .search:focus { border-color: var(--accent); outline: none; }
  .none { margin: var(--s-2) 0 0; }
  .chips { display: flex; flex-wrap: wrap; gap: var(--s-2); position: sticky; top: 0; z-index: 2; padding: var(--s-2) 0; background: var(--bg); }
  .chip { min-height: 44px; padding: 0 var(--s-3); border: 2px solid var(--line); border-radius: var(--r-pill); background: var(--surface); color: var(--text); font: 700 var(--fs-sm) var(--font); cursor: pointer; white-space: nowrap; }
  .chip small { color: var(--text-dim); font-size: var(--fs-xs); }
  .chip[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .chip[aria-pressed='true'] small { color: inherit; }

  .list { list-style: none; margin: 0; padding: 0; background: var(--surface); border-radius: var(--r-md); overflow: hidden; }
  .list li + li { border-top: 1px solid var(--line); }
  .row { display: block; width: 100%; min-height: 56px; padding: var(--s-3) var(--s-4); border: 0; background: none; color: var(--text); font: 700 1rem/1.55 var(--font); text-align: left; cursor: pointer; }
  .row:active { background: var(--surface-2); }
  .row:focus-visible { outline-offset: -3px; }
  .row small { display: block; color: var(--accent); font-size: var(--fs-xs); }

  .choices { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-2); }
  .choice { width: 100%; min-height: 56px; display: flex; align-items: center; gap: var(--s-3); padding: var(--s-2) var(--s-3); border: 2px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--text); font: 700 1.0625rem/1.4 var(--font); text-align: left; cursor: pointer; }
  .choice:disabled { cursor: default; }
  .choice i { flex: none; width: 1.2em; color: var(--accent); font-style: normal; font-weight: 900; text-align: center; }
  .choice span { flex: 1; }
  .choice em { flex: none; font-style: normal; font-size: var(--fs-sm); font-weight: 900; }
  .choice.good { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .choice.good i { color: inherit; }
  .choice.off { opacity: .6; }
  .choice.mine { opacity: 1; border-color: var(--danger); }

  .explain { font-size: 1.0625rem; line-height: 1.75; }
  .explain h2 { font-size: var(--fs-md); font-weight: 900; color: var(--accent); }
  figure { margin: var(--s-2) 0 var(--s-4); padding: var(--s-4); background: var(--surface); border-left: 4px solid var(--accent); border-radius: 4px var(--r-sm) var(--r-sm) 4px; }
  .note b { color: var(--accent); font-size: var(--fs-sm); }
  blockquote { margin: 0; }
  figcaption { margin-top: var(--s-2); color: var(--text-dim); font-size: var(--fs-sm); }
  .nav { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); }
  .nav .btn:disabled { opacity: .4; cursor: default; }
</style>
