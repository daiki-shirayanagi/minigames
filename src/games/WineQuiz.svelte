<script>
  // みんなのワインクイズ。1台を囲んで遊ぶ: 読み上げ →「せーの」で指の本数で答える → 答え合わせで正解した人をタップ。
  // ひとりのときは選択肢を直接タップする。問題は wine/questions.js
  import { askAtHome } from '../pwa.svelte.js';
  import { countPlay } from '../stats.js';
  import ShareButton from '../ShareButton.svelte';
  import Picture from './wine/Picture.svelte';
  import { COURSES, QUESTIONS } from './wine/questions.js';

  let { game } = $props();

  const NAMES_KEY = 'wine-quiz-names', SEEN_KEY = 'wine-quiz-seen', RUN_KEY = 'wine-quiz-run';
  const MAX_PLAYERS = 8;
  // per: 1皿あたりの問題数
  const MENUS = [
    { id: 'full', label: 'フルコース', note: `やさしい順に${COURSES.length}皿`, dishes: COURSES.map((_, i) => i), per: 3 },
    { id: 'long', label: 'たっぷりフルコース', note: `やさしい順に${COURSES.length}皿`, dishes: COURSES.map((_, i) => i), per: 5 },
    ...COURSES.map((c, i) => ({ id: c.id, label: c.dish, note: c.title, dishes: [i], per: 10 })),
  ];

  const load = (key, ok) => { try { const v = JSON.parse(localStorage.getItem(key)); return ok(v) ? v : null; } catch { return null; } };
  const save = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
  const isNames = (v) => Array.isArray(v) && v.length >= 1 && v.length <= MAX_PLAYERS && v.every((n) => typeof n === 'string');

  let names = $state(load(NAMES_KEY, isNames) ?? ['', '']);
  let menuId = $state('full');
  // 進行中のゲーム。途中で閉じても「つづきから」で戻れるよう保存する
  // { names, qs: [{ id, order }], i, half, right: [正解した人], log: [{ id, pt, right }], phase: ask|point|answer|break|result }
  let run = $state(load(RUN_KEY, (r) => r && isNames(r.names) && Array.isArray(r.log) && r.qs?.length > r.i && r.qs.every((x) => QUESTIONS[x.id])));
  let playing = $state(false);
  let count = $state(0); // 「せーの」のカウント中は 3〜1
  let picked = $state(null); // ひとりのとき選んだ答え
  let timer;

  const phase = $derived(playing && run ? run.phase : 'menu');
  askAtHome(() => phase === 'menu');
  $effect(() => save(NAMES_KEY, names));
  $effect(() => {
    if (run && run.phase !== 'result') save(RUN_KEY, run);
    else { try { localStorage.removeItem(RUN_KEY); } catch {} }
  });
  $effect(() => () => clearTimeout(timer));
  // 場面が変わったら上から読めるように
  $effect(() => { phase; run?.i; window.scrollTo(0, 0); });

  const q = $derived(run ? QUESTIONS[run.qs[run.i].id] : null);
  const course = $derived(COURSES[q?.lv ?? 0]);
  const solo = $derived(run?.names.length === 1);
  const pt = $derived(run?.half ? 1 : (q?.lv ?? 0) + 1);
  // 2択にしたときは、正解（0）と、並び順で先にある不正解だけを残す
  const keep = $derived(run ? [0, run.qs[run.i].order.find((o) => o !== 0)] : []);
  const inDish = $derived(run ? run.qs.filter((x) => QUESTIONS[x.id].lv === q.lv) : []);
  const dishNo = $derived(inDish.findIndex((x) => x.id === q?.id) + 1);
  const scores = $derived(run ? run.names.map((_, p) => run.log.reduce((s, l) => s + (l.right.includes(p) ? l.pt : 0), 0)) : []);
  const ranking = $derived(scores.map((s, p) => ({ p, s, rank: scores.filter((x) => x > s).length + 1, hit: run.log.filter((l) => l.right.includes(p)).length })).sort((a, b) => b.s - a.s));
  const missed = $derived(run ? run.log.filter((l) => !l.right.length).map((l) => QUESTIONS[l.id]) : []);
  const winners = $derived(ranking.filter((r) => r.rank === 1 && r.s > 0).map((r) => run.names[r.p]));
  const talk = $derived(run ? course.talks[run.talk % course.talks.length] : '');

  const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // まだ出していない問題を先に、足りなければ前に出したのが古い順に選ぶ
  function choose(lv, n) {
    const seen = load(SEEN_KEY, Array.isArray) ?? [];
    return shuffle(shuffle(COURSES[lv].qs).sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id)).slice(0, n))
      .map(({ id }) => ({ id, order: shuffle([0, 1, 2, 3]) }));
  }
  function markSeen() {
    const id = run.qs[run.i].id;
    save(SEEN_KEY, [...(load(SEEN_KEY, Array.isArray) ?? []).filter((x) => x !== id), id]);
  }

  function start() {
    const m = MENUS.find((x) => x.id === menuId);
    run = {
      names: names.map((n, i) => n.trim() || (names.length === 1 ? 'あなた' : `${i + 1}番さん`)),
      qs: m.dishes.flatMap((d) => choose(d, m.per)),
      i: 0, half: false, right: [], log: [], phase: 'ask', talk: (Math.random() * 3) | 0,
    };
    picked = null;
    playing = true;
    countPlay(game);
  }
  function resume() { picked = null; playing = true; }
  function toMenu() {
    clearTimeout(timer); count = 0;
    if (run?.phase === 'result') run = null;
    playing = false;
  }

  function ready() {
    count = 3;
    const tick = () => {
      if (--count > 0) timer = setTimeout(tick, 750);
      else run.phase = 'point';
    };
    timer = setTimeout(tick, 750);
  }
  function reveal() { run.phase = 'answer'; markSeen(); }
  function pick(o) {
    if (!solo || phase !== 'ask') return;
    picked = o;
    run.right = o === 0 ? [0] : [];
    reveal();
  }
  function toggle(p) { run.right = run.right.includes(p) ? run.right.filter((x) => x !== p) : [...run.right, p]; }

  function next() {
    run.log.push({ id: q.id, pt, right: run.right });
    run.right = []; run.half = false; picked = null;
    const following = run.qs[run.i + 1];
    if (!following || QUESTIONS[following.id].lv !== q.lv) run.phase = 'break';
    else { run.i++; run.phase = 'ask'; }
  }
  function nextDish() {
    if (run.i + 1 >= run.qs.length) run.phase = 'result';
    else { run.i++; run.talk++; run.phase = 'ask'; }
  }
</script>

<div class="game" style="--accent:{phase === 'menu' || phase === 'result' ? game.color : course.color}">
  <div class="topbar">
    {#if phase === 'menu'}
      <a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>
    {:else}
      <button class="btn btn--icon" onclick={toMenu} aria-label="クイズのメニューへ戻る">←</button>
    {/if}
    <ShareButton {game} />
    {#if ['ask', 'point', 'answer'].includes(phase)}
      <div class="score">
        <span class="pill">{course.dish} <b>{dishNo}</b>/{inDish.length}</span>
        <span class="pill"><b>{pt}</b>点</span>
      </div>
    {/if}
  </div>

  {#if phase === 'menu'}
    <header class="hero">
      <Picture color="#a31535" fill={0.55} size={112} />
      <div>
        <h1>{game.title}</h1>
        <p class="dim">1台を囲んで、せーので答えよう。飲みながら、味のちがいがわかるようになるクイズ。</p>
      </div>
    </header>

    {#if run}
      <button class="btn wide" onclick={resume}>つづきから（{run.log.length}/{run.qs.length}問）</button>
    {/if}

    <section class="panel">
      <h2>遊ぶ人</h2>
      <ul class="names">
        {#each names as _, i}
          <li>
            <input bind:value={names[i]} maxlength="8" placeholder={names.length === 1 ? 'あなた' : `${i + 1}番さん`} aria-label="{i + 1}人目の名前" autocomplete="off" enterkeyhint="done" />
            {#if names.length > 1}<button class="x" onclick={() => names.splice(i, 1)} aria-label="{i + 1}人目を外す">×</button>{/if}
          </li>
        {/each}
        {#if names.length < MAX_PLAYERS}
          <li><button class="add" onclick={() => names.push('')}>＋ 人を増やす</button></li>
        {/if}
      </ul>
      <p class="dim small">名前は空のままでも遊べます。ひとりなら、選択肢をタップして答えます。</p>
    </section>

    <section class="panel">
      <h2 id="menu-h">コース</h2>
      <div class="menus" role="radiogroup" aria-labelledby="menu-h">
        {#each MENUS as m, i}
          <label class="menu" class:sep={i === 2} style={m.dishes.length === 1 ? `--accent:${COURSES[m.dishes[0]].color}` : ''}>
            <input type="radio" name="wine-menu" value={m.id} bind:group={menuId} />
            <span class="menu__name"><b>{m.label}</b><small>{m.note}</small></span>
            <span class="menu__n">{m.dishes.length * m.per}問</span>
          </label>
        {/each}
      </div>
    </section>

    <div class="actions"><button class="btn wide" class:sub={run} onclick={start}>{run ? '新しくはじめる' : 'はじめる'}</button></div>
    <p class="dim small center">お酒は20歳になってから。飲まない人も一緒に遊べます。</p>

  {:else if phase === 'ask' || phase === 'point' || phase === 'answer'}
    <section class="qbox">
      <div class="qhead">
        <div>
          <p class="dish">{course.title}</p>
          {#if !solo}<p class="dim small">読み上げ：{run.names[run.i % run.names.length]}</p>{/if}
        </div>
        <Picture color={course.wine} bubbles={course.bubbles} fill={(dishNo - (phase === 'answer' ? 0 : 1)) / inDish.length} size={64} />
      </div>
      {#if q.glass}<div class="pic"><Picture {...q.glass} fill={0.5} size={120} /></div>{/if}
      <h2 class="q">{q.q}</h2>
      <ol class="choices">
        {#each run.qs[run.i].order as o, n (o)}
          {@const gone = run.half && !keep.includes(o)}
          <li>
            <button class="choice" disabled={!solo || phase !== 'ask' || gone} class:gone class:good={phase === 'answer' && o === 0}
              class:off={phase === 'answer' && o !== 0} class:mine={picked === o && o !== 0} onclick={() => pick(o)}>
              <i>{n + 1}</i><span>{q.c[o]}</span>{#if phase === 'answer' && o === 0}<em>正解</em>{:else if picked === o && phase === 'answer'}<em>あなた</em>{/if}
            </button>
          </li>
        {/each}
      </ol>
    </section>

    {#if phase === 'answer'}
      <section class="explain" role="status">
        {#if solo}<b class="judge">{run.right.length ? `正解！ +${pt}点` : 'おしい！'}</b>{/if}
        <p>{q.e}</p>
        {#if q.t}
          <div class="tastes">
            {#each Object.entries(q.t) as [name, v] (name)}
              <dl><dt>{name}</dt>
                {#each ['酸味', '渋み', '重さ'] as axis, a}
                  <dd><span>{axis}</span><span class="bar" role="img" aria-label="5段階の{v[a]}">{#each [1, 2, 3, 4, 5] as k}<i class:on={k <= v[a]}></i>{/each}</span></dd>
                {/each}
              </dl>
            {/each}
          </div>
          <p class="dim small">味の目安（5段階）</p>
        {/if}
      </section>
      {#if !solo}
        <section>
          <h3 class="who">正解した人をタップ</h3>
          <div class="players">
            {#each run.names as n, p}
              <button class="player" aria-pressed={run.right.includes(p)} onclick={() => toggle(p)}>
                <span>{n}</span><small>{scores[p] + (run.right.includes(p) ? pt : 0)}点</small>
              </button>
            {/each}
          </div>
        </section>
      {/if}
    {/if}

    <div class="actions">
      {#if phase === 'answer'}
        <button class="btn wide" onclick={next}>{dishNo === inDish.length ? 'ひと休みへ' : '次の問題'}</button>
      {:else}
        {#if phase === 'point'}<p class="point" role="status">答えの番号を、指で出そう！</p>{/if}
        {#if solo}
          <p class="dim center">答えをタップ</p>
        {:else if phase === 'ask'}
          <button class="btn wide" onclick={ready}>せーの！で答える</button>
        {:else}
          <button class="btn wide" onclick={reveal}>答えを見る</button>
        {/if}
        {#if phase === 'ask' && q.lv > 0 && !run.half}
          <button class="link" onclick={() => (run.half = true)}>2択にする（1点になります）</button>
        {/if}
      {/if}
    </div>
    {#if count}<div class="count" role="status"><span>せーの</span>{#key count}<b>{count}</b>{/key}</div>{/if}

  {:else if phase === 'break'}
    <section class="qbox">
      <div class="qhead">
        <div><p class="dish">{course.dish}のまとめ</p><h2 class="q">{course.title}</h2></div>
        <Picture color={course.wine} bubbles={course.bubbles} fill={1} size={80} />
      </div>
      <ul class="points">{#each course.points as t}<li>{t}</li>{/each}</ul>
    </section>
    <section class="talk">
      <h3>{solo ? '飲んでたしかめる' : 'みんなで飲みくらべ'}</h3>
      <p>{talk}</p>
      <button class="link" onclick={() => run.talk++}>別のお題にする</button>
    </section>
    {#if !solo}{@render board()}{/if}
    <div class="actions">
      <button class="btn wide" onclick={nextDish}>
        {run.i + 1 >= run.qs.length ? '結果発表' : `次は「${COURSES[QUESTIONS[run.qs[run.i + 1].id].lv].dish}」へ`}
      </button>
    </div>

  {:else}
    <section class="qbox center">
      <div class="pic"><Picture color="#a31535" fill={1} size={112} /></div>
      {#if solo}
        <h2 class="q">{run.log.length}問中 {ranking[0].hit}問 正解</h2><p class="dim">{scores[0]}点</p>
      {:else if winners.length}
        <p class="dish">今夜のソムリエ</p><h2 class="win">{winners.join('・')}</h2>
      {:else}
        <h2 class="q">全員0点。のびしろに乾杯！</h2>
      {/if}
    </section>
    {#if !solo}{@render board(true)}{/if}
    {#if missed.length}
      <section class="panel">
        <h2>{solo ? 'まちがえた問題' : '全員まちがえた問題'}</h2>
        {#each missed as m (m.id)}
          <details><summary>{m.q}</summary><p><b>{m.c[0]}</b><br />{m.e}</p></details>
        {/each}
      </section>
    {/if}
    <div class="actions">
      <button class="btn wide" onclick={start}>同じコースでもう一回</button>
      <button class="link" onclick={toMenu}>メニューへ戻る</button>
    </div>
  {/if}
</div>

{#snippet board(final = false)}
  <ol class="board">
    {#each ranking as r (r.p)}
      <li class:top={r.rank === 1 && r.s > 0}><i>{r.rank}</i><span>{run.names[r.p]}</span>{#if final}<small>{r.hit}問正解</small>{/if}<b>{r.s}点</b></li>
    {/each}
  </ol>
{/snippet}

<style>
  .game {
    --on-accent: #1d0f22;
    display: flex; flex-direction: column; gap: var(--s-4); max-width: 560px; margin: 0 auto;
    min-height: calc(100dvh - var(--safe-t) - var(--safe-b) - var(--s-4) - var(--s-5));
    touch-action: manipulation; user-select: none; -webkit-user-select: none; word-break: auto-phrase; overflow-wrap: anywhere;
  }
  h3 { margin: 0; }
  .dim { color: var(--text-dim); }
  .small { font-size: var(--fs-sm); }
  .center { text-align: center; }
  .wide { width: 100%; min-height: 56px; font-size: 1.125rem; }
  .sub { background: var(--surface-2); color: var(--text); }
  .score { display: flex; gap: var(--s-2); }
  .score .pill { min-height: 40px; }
  .link { align-self: center; min-height: 44px; padding: 0 var(--s-3); border: 0; background: none; color: var(--text-dim); font: inherit; font-size: var(--fs-sm); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .actions { display: flex; flex-direction: column; gap: var(--s-2); margin-top: auto; }

  .hero { display: flex; align-items: center; gap: var(--s-4); }
  .hero h1 { font-size: 1.75rem; font-weight: 900; line-height: 1.25; margin-bottom: var(--s-2); }
  .panel, .qbox { padding: var(--s-4); background: var(--surface); border-radius: var(--r-md); box-shadow: var(--lift); }
  .panel h2 { font-size: var(--fs-md); font-weight: 900; margin-bottom: var(--s-3); }

  .names { list-style: none; margin: 0 0 var(--s-3); padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-2); }
  .names li { position: relative; }
  .names input { width: 100%; height: 48px; padding: 0 40px 0 var(--s-3); border: 2px solid var(--line); border-radius: var(--r-sm); background: var(--bg-deep); color: var(--text); font: 700 1rem var(--font); user-select: text; -webkit-user-select: text; }
  .names input::placeholder { color: var(--text-dim); opacity: 1; font-weight: 500; }
  .x { position: absolute; right: 0; top: 0; width: 44px; height: 48px; border: 0; background: none; color: var(--text-dim); font: 700 1.25rem var(--font); cursor: pointer; }
  .add { width: 100%; height: 48px; border: 2px dashed var(--line); border-radius: var(--r-sm); background: none; color: var(--text); font: 700 var(--fs-sm) var(--font); cursor: pointer; }

  .menus { display: grid; gap: var(--s-2); }
  .menu { display: flex; align-items: center; gap: var(--s-3); min-height: 56px; padding: var(--s-2) var(--s-3); border: 2px solid var(--line); border-radius: var(--r-sm); cursor: pointer; }
  .menu.sep { margin-top: var(--s-3); }
  .menu:has(:checked) { border-color: var(--accent); background: var(--surface-2); }
  .menu:has(:focus-visible) { outline: 3px solid var(--accent); outline-offset: 2px; }
  .menu input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--accent); outline: none; }
  .menu__name { flex: 1; display: flex; flex-direction: column; line-height: 1.35; }
  .menu__name small { color: var(--text-dim); font-size: var(--fs-sm); }
  .menu__n { color: var(--text-dim); font-size: var(--fs-sm); font-weight: 700; white-space: nowrap; }

  .qhead { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--s-3); }
  .dish { color: var(--accent); font-weight: 900; }
  .pic { display: flex; justify-content: center; margin-bottom: var(--s-3); }
  .q { font-size: 1.375rem; font-weight: 900; line-height: 1.5; }
  .choices { list-style: none; margin: var(--s-4) 0 0; padding: 0; display: grid; gap: var(--s-2); }
  .choice { width: 100%; min-height: 56px; display: flex; align-items: center; gap: var(--s-3); padding: var(--s-2) var(--s-3); border: 2px solid var(--line); border-radius: var(--r-sm); background: var(--surface-2); color: var(--text); font: 700 1.0625rem/1.4 var(--font); text-align: left; cursor: pointer; }
  .choice:disabled { cursor: default; }
  .choice span { flex: 1; }
  .choice i { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--accent); color: var(--on-accent); font-style: normal; font-weight: 900; }
  .choice em { flex: none; font-style: normal; font-size: var(--fs-sm); font-weight: 900; }
  .choice.good { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .choice.good i { background: var(--on-accent); color: var(--accent); }
  .choice.off { opacity: .55; }
  .choice.mine { opacity: 1; border-color: var(--danger); }
  .choice.gone { visibility: hidden; }
  li:has(> .gone) { display: none; }

  .explain { padding: 0 var(--s-1); font-size: 1.0625rem; line-height: 1.7; }
  .tastes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-2); margin: var(--s-3) 0 var(--s-1); }
  .tastes dl { margin: 0; padding: var(--s-3); background: var(--surface); border-radius: var(--r-sm); }
  .tastes dt { font-size: var(--fs-sm); font-weight: 900; line-height: 1.4; margin-bottom: var(--s-1); }
  .tastes dd { margin: 0; display: flex; align-items: center; gap: var(--s-2); font-size: var(--fs-sm); color: var(--text-dim); }
  .tastes dd > span:first-child { flex: none; }
  .bar { flex: 1; display: flex; gap: 3px; }
  .bar i { flex: 1; height: 8px; border-radius: 4px; background: var(--line); }
  .bar i.on { background: var(--accent); }
  .judge { display: block; font-size: var(--fs-lg); color: var(--accent); }
  .who { font-size: var(--fs-md); font-weight: 900; margin-bottom: var(--s-2); }
  .players { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-2); }
  .player { min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); padding: 0 var(--s-3); border: 2px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--text); font: 700 1rem/1.3 var(--font); text-align: left; cursor: pointer; }
  .player small { flex: none; color: var(--text-dim); font-size: var(--fs-sm); }
  .player[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .player[aria-pressed='true'] small { color: inherit; }
  .point { text-align: center; color: var(--accent); font-size: var(--fs-lg); font-weight: 900; }
  .count { position: fixed; inset: 0; z-index: 20; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(15, 13, 43, .9); font-size: var(--fs-xl); font-weight: 900; }
  .count b { font-size: 9rem; line-height: 1.1; color: var(--accent); animation: pop .4s ease-out; }
  @keyframes pop { from { transform: scale(1.6); opacity: 0; } }

  .points { margin: var(--s-4) 0 0; padding-left: 1.2em; display: grid; gap: var(--s-2); }
  .points li::marker { color: var(--accent); }
  .talk { padding: var(--s-4); border-radius: var(--r-md); background: var(--accent); color: var(--on-accent); text-align: center; }
  .talk h3 { font-size: var(--fs-sm); font-weight: 900; margin-bottom: var(--s-2); }
  .talk p { font-size: 1.1875rem; font-weight: 800; line-height: 1.6; }
  .talk .link { color: inherit; }
  .board { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-2); }
  .board li { display: flex; align-items: center; gap: var(--s-3); min-height: 48px; padding: 0 var(--s-4); background: var(--surface); border-radius: var(--r-sm); font-weight: 700; }
  .board i { font-style: normal; font-weight: 900; color: var(--text-dim); min-width: 1em; }
  .board span { flex: 1; }
  .board small { color: var(--text-dim); }
  .board b { font-variant-numeric: tabular-nums; }
  .board .top { box-shadow: inset 0 0 0 2px var(--accent); }
  .board .top i, .board .top b { color: var(--accent); }
  .win { font-size: var(--fs-xl); font-weight: 900; line-height: 1.3; }
  details { border-top: 1px solid var(--line); }
  summary { padding: var(--s-3) 0; font-weight: 700; cursor: pointer; }
  details p { padding-bottom: var(--s-3); color: var(--text-dim); }
  details b { color: var(--accent); }
</style>
