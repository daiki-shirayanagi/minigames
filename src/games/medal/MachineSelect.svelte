<script>
  // 台えらび。前回遊んだ台を選んだ状態で開く
  import { MACHINES } from './machines.js';
  import { newProgress } from './jewels.js';
  import { CHAPTERS } from './story.js';
  import { lastMachine, loadCredits, loadMachine } from './save.js';

  let { onplay, onroom } = $props();

  const credits = loadCredits();
  const list = MACHINES.map((m) => {
    const saved = loadMachine(m.id);
    return { ...m, played: !!saved, p: newProgress(saved, m), medals: Array.isArray(saved?.board?.coins) ? saved.board.coins.length / 8 : 0 };
  });
  const last = list.find((m) => m.id === lastMachine() && m.played)?.id;
  let picked = $state(last ?? list[0].id);
  const now = $derived(list.find((m) => m.id === picked));
  const color = (m, k, base) => m.pal[k] ?? base;
</script>

<div class="select">
  <header>
    <h1>台をえらぶ</h1>
    <span class="pill">🪙 <b>{credits}</b></span>
  </header>
  <nav>
    <button class="btn" onclick={() => onroom('shop')}>🎁 景品交換所</button>
    <button class="btn" onclick={() => onroom('home')}>🏠 家の棚</button>
  </nav>

  <div class="list" role="radiogroup" aria-label="台">
    {#each list as m (m.id)}
      {@const body = color(m, 'lapis', '#3d1a94')}
      {@const sky = m.pal.sky ?? ['#0a0a34', '#2a1a70', '#8a2f7c', '#f08a4b']}
      <label class="card" class:on={m.id === picked}>
        <input type="radio" name="machine" value={m.id} bind:group={picked} />
        <!-- 台の正面。ピンは実際の配置（x -5.15〜5.15、y 2.75〜8） -->
        <svg viewBox="0 0 120 92" aria-hidden="true">
          <defs><linearGradient id="sky-{m.id}" x1="0" y1="0" x2="0" y2="1">{#each sky as c, i}<stop offset={[0, 0.45, 0.78, 1][i]} stop-color={c} />{/each}</linearGradient></defs>
          <path d="M10 92V18Q34 16 60 4Q86 16 110 18V92Z" fill={body} stroke="#f0be4a" stroke-width="2" />
          <rect x="18" y="20" width="84" height="48" rx="3" fill="url(#sky-{m.id})" stroke="#f0be4a" stroke-width="1.5" />
          {#each m.pins as [x, y, r = 0.12]}<circle cx={60 + x * 7.9} cy={24 + (7.4 - y) * 8.6} r={Math.max(1.5, r * 7.9)} fill="#ffe9a3" />{/each}
          <path d="M18 68H102L108 86H12Z" fill={color(m, 'crimson', '#8c1230')} />
          <rect x="20" y="66" width="80" height="6" rx="1.5" fill={m.pal.pusher?.[1] ?? '#12a3a8'} />
          {#each [24, 35, 47, 58, 70, 81, 93] as x, i}<ellipse cx={x} cy={80 - (i % 3) * 2.5} rx="5" ry="2" fill="#f2c14e" stroke="#a5711a" stroke-width=".7" />{/each}
        </svg>
        <strong>{m.name}</strong>
        {#if m.id === last}<span class="last">前回の台</span>{/if}
      </label>
    {/each}
  </div>

  <section class="info" aria-live="polite">
    <p>{now.lead}</p>
    <dl>
      <div><dt>RED JP</dt><dd>{Math.floor(now.p.red)}</dd></div>
      <div><dt>BLUE JP</dt><dd>{Math.floor(now.p.blue)}</dd></div>
      <div><dt>カギ</dt><dd>{now.p.keys} / {now.keys}</dd></div>
      <div><dt>すごろく</dt><dd>第{now.p.chapter + 1}章</dd></div>
    </dl>
    <small>{now.played ? (now.medals ? '盤面は、前回離れた時のまま残っています' : 'JP やすごろくは、前回の続きです') : 'まだ遊んでいない台です'}</small>
  </section>

  <button class="btn play" onclick={() => onplay(picked)}>この台で遊ぶ</button>
</div>

<style>
  .select { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--s-3); width: min(100%, 560px); margin: 0 auto; overflow-y: auto; touch-action: pan-y; }
  header { display: flex; align-items: center; justify-content: space-between; }
  h1 { margin: 0; font-size: var(--fs-lg); font-weight: 900; }
  nav { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); padding: 0 3px; }
  nav .btn { min-height: 44px; padding: 0 var(--s-2); background: var(--surface-2); color: var(--text); font-size: var(--fs-sm); }
  .list { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); padding: 3px; }
  .card {
    position: relative; display: flex; flex-direction: column; align-items: center; gap: var(--s-1); padding: var(--s-2) var(--s-2) var(--s-3);
    border-radius: var(--r-md); background: var(--surface); cursor: pointer;
  }
  .card.on { background: var(--surface-2); box-shadow: 0 0 0 3px var(--accent); }
  .card:focus-within { outline: 3px solid #fff; outline-offset: 3px; }
  .card:not(:has(:focus-visible)) { outline: none; }
  .card input { position: absolute; opacity: 0; pointer-events: none; }
  .card svg { width: 100%; max-height: 16dvh; }
  .card strong { font-size: var(--fs-md); font-weight: 900; text-align: center; }
  .last { position: absolute; top: 6px; left: 6px; padding: 2px 10px; border-radius: var(--r-pill); background: var(--accent); color: var(--on-accent); font-size: var(--fs-xs); font-weight: 900; }
  .info { padding: var(--s-3) var(--s-4); border-radius: var(--r-md); background: var(--surface); }
  .info p { min-height: 3em; font-size: var(--fs-sm); }
  dl { display: grid; grid-template-columns: repeat(4, auto); justify-content: space-between; margin: var(--s-2) 0; }
  dt { color: var(--text-dim); font-size: var(--fs-xs); }
  dd { margin: 0; font-weight: 900; font-variant-numeric: tabular-nums; }
  small { color: var(--text-dim); font-size: var(--fs-xs); }
  /* 低い画面でも、いつも押せるように下に残す */
  .play { position: sticky; bottom: 4px; flex: none; align-self: center; width: min(100%, 360px); min-height: 60px; margin-bottom: 4px; font-size: var(--fs-lg); }
  @media (orientation: landscape) and (max-height: 560px) {
    .select { position: relative; width: 100%; }
    .play { position: absolute; top: 0; bottom: auto; right: 100px; align-self: start; width: 200px; min-height: 40px; font-size: var(--fs-md); }
    nav { position: absolute; top: 0; left: 120px; right: 312px; gap: var(--s-2); }
    nav .btn { min-height: 40px; }
    .list { grid-template-columns: repeat(4, 1fr); }
    .info p { min-height: 0; }
  }
</style>
