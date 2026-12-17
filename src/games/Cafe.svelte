<script>
  import { onMount } from 'svelte';
  import { pwa } from '../pwa.svelte.js';
  import { SHOP_NAMES } from './cafe/data.js';
  import { yen, man, durationText } from './cafe/sim.js';
  import * as T from './cafe/truckSim.js';

  let { game } = $props();

  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  let canvas, wrap, overlay;
  let engine = null;
  let loading = $state(true);
  let error = $state('');
  let muted = $state(ls.get('cafe-muted') === true);

  // 経営データ（truckSim が直接書き換えるので、変えたら rev を進めて画面に知らせる）
  let g = null;
  let rev = $state(0);
  // g は同じオブジェクトのまま中身だけ書き換わるので、rev が進むたびに浅いコピーを作って画面を更新させる
  const G = $derived((rev, g && { ...g }));
  const touch = () => rev++;
  let records = $state(ls.get(T.RECORDS_KEY) || []);

  let screen = $state('title'); // title / setup / play / records / closed
  let hud = $state(null);
  let paused = $state(false);
  let shopOpen = $state(false);
  let lastRecord = $state(null);
  let confirmClose = $state(false);
  let confirmNew = $state(false);
  let bought = $state(null); // 買ったばかりのもの（ひとこと出す）
  let hintUntil = 0;
  let shopName = $state(SHOP_NAMES[Math.floor(Math.random() * SHOP_NAMES.length)]);

  $effect(() => { pwa.atGameTitle = screen === 'title' || screen === 'records'; });

  onMount(() => {
    let ro, dead = false, tick = 0;
    import('./cafe/truck.js')
      .then(({ createTruck }) => {
        if (dead) return;
        engine = createTruck({
          canvas, overlay,
          hooks: {
            hud: (h) => (hud = h),
            sale: (id) => { const p = T.sell(g, id); touch(); return p; },
            served: (sc) => { T.served(g, sc); touch(); },
            angry: (sc) => { T.angry(g, sc); touch(); },
            lost: () => { T.lost(g); touch(); },
          },
        });
        engine.setMuted(muted);
        const r = wrap.getBoundingClientRect();
        engine.resize(r.width, r.height);
        ro = new ResizeObserver(([e]) => engine.resize(e.contentRect.width, e.contentRect.height));
        ro.observe(wrap);
        g = ls.get(T.SAVE_KEY);
        if (g && g.v !== 3) g = null; // 日ごとに区切っていた前の版のセーブは読まない
        if (new URLSearchParams(location.search).has('debug')) window.__cafe = { engine, get g() { return g; } };
        touch();
        loading = false;
        // 1秒ごと：遊んだ時間・お客さんの来るペース・ヒント・ときどきセーブ
        tick = setInterval(() => {
          if (screen !== 'play' || !g || !engine) return;
          if (!paused && !shopOpen) g.playSec += 1;
          engine.setRate(T.arrivalRate(g));
          engine.setHints(g.totals.cups < 5 || Date.now() < hintUntil);
          if (Math.floor(g.playSec) % 5 === 0) save();
        }, 1000);
      })
      .catch((e) => { console.error(e); error = String(e?.message || e); loading = false; });
    const vis = () => { if (document.hidden && screen === 'play') { setPause(true); save(); } };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; clearInterval(tick); save(); ro?.disconnect(); engine?.dispose(); document.removeEventListener('visibilitychange', vis); pwa.atGameTitle = false; };
  });

  const save = () => { if (g && !g.closed) ls.set(T.SAVE_KEY, g); };
  function toggleMute() { muted = !muted; ls.set('cafe-muted', muted); engine?.setMuted(muted); }
  function addRecord(r) { records = [r, ...records].slice(0, 100); ls.set(T.RECORDS_KEY, records); }

  // ---- 画面遷移 ----
  function newGameFlow() { if (g) { confirmNew = true; return; } screen = 'setup'; }
  function closeAndNew() {
    addRecord(T.makeRecord(g));
    ls.del(T.SAVE_KEY); g = null; touch();
    confirmNew = false;
    screen = 'setup';
  }
  function openStand() {
    g = T.newStand(shopName.trim() || 'ほそぼそ珈琲');
    save(); touch();
    play();
  }
  function play() {
    engine.audio.unlock();
    engine.setOwned(g.owned, T.menuOf(g));
    engine.setRate(T.arrivalRate(g));
    engine.start({ menu: T.menuOf(g), hints: g.totals.cups < 5 });
    hud = null; shopOpen = false;
    setPause(false);
    screen = 'play';
  }
  function setPause(v) { paused = v; engine?.setPaused(v || shopOpen); }
  function setShop(v) { shopOpen = v; engine?.setPaused(v || paused); if (!v) bought = null; }
  function toTitle() { save(); engine.stop(); setPause(false); shopOpen = false; screen = 'title'; }
  function closeStand() {
    lastRecord = T.makeRecord(g);
    addRecord(lastRecord);
    ls.del(T.SAVE_KEY);
    g.closed = true; g = null; touch();
    confirmClose = false;
    engine.stop(); setPause(false);
    screen = 'closed';
  }
  function buy(id) {
    if (!T.buy(g, id)) return;
    engine.setOwned(g.owned, T.menuOf(g));
    engine.setRate(T.arrivalRate(g));
    hintUntil = Date.now() + 40_000; // 新しいものを手に入れたら、しばらく操作のヒントを出す
    bought = T.ITEMS.find((x) => x.id === id);
    save(); touch();
  }

  // ---- 操作 ----
  function act(k) { if (engine?.act(k)) navigator.vibrate?.(8); }
  function onkeydown(e) {
    if (screen !== 'play' || paused || shopOpen) return;
    const k = { 1: 'order', 2: 'hot', 3: 'iced', 4: 'espresso', 5: 'hand' }[e.key];
    if (k) { e.preventDefault(); act(k); }
  }

  const rating = $derived(G ? T.rating(G) : null);
  const stars = (r) => '★★★★★'.slice(0, Math.round(r)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r));
  const shop = $derived(G ? T.shopList(G) : []);
  const affordable = $derived(G && shop[0] && G.cash >= shop[0].cost);
  const playText = (sec) => (sec < 3600 ? `${Math.max(1, Math.round(sec / 60))}分` : `${Math.floor(sec / 3600)}時間${Math.round((sec % 3600) / 60)}分`);
</script>

<svelte:window {onkeydown} />

<div class="game" style="--accent:{game.color}">
  <div class="topbar">
    {#if !game.standalone}<a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>{/if}
    {#if screen === 'play' && G}
      <div class="hudbar">
        <span class="pill cash"><b>{yen(G.cash)}</b></span>
        <button class="btn shopbtn" class:ready={affordable} onclick={() => setShop(true)} aria-label="ショップ">🛒</button>
      </div>
      <button class="btn btn--icon" onclick={() => setPause(true)} aria-label="一時停止">Ⅱ</button>
    {:else}
      <h1 class="title">ほそぼそ珈琲</h1>
    {/if}
    <button class="btn btn--icon" onclick={toggleMute} aria-label={muted ? '音を出す' : 'ミュート'}>{muted ? '🔇' : '🔊'}</button>
  </div>

  <div class="stage" bind:this={wrap}>
    <canvas bind:this={canvas}></canvas>
    <div class="overlay" bind:this={overlay}></div>
    {#if loading}<div class="cover"><p>キッチンカーを準備中…</p></div>{/if}
    {#if error}<div class="cover"><p>読み込みに失敗しました<br /><small>{error}</small></p></div>{/if}

    {#if screen === 'play' && hud && G}
      <div class="sales">{G.name}<span>{rating ? stars(rating) : '評価まだなし'}</span></div>
      {#if hud.hint && !shopOpen}<div class="hint">{hud.hint}</div>{/if}
      {#if affordable && !shopOpen && !paused}<button class="buynote" onclick={() => setShop(true)}>{shop[0].icon} {shop[0].title}が買えるよ</button>{/if}
      {#if paused && !shopOpen}
        <div class="cover">
          <h2>休憩中</h2>
          <button class="btn big" onclick={() => setPause(false)}>営業に戻る</button>
          <div class="stats mini">
            <div><span>売上の合計</span><b>{man(G.totals.sales)}</b></div>
            <div><span>売れた</span><b>{G.totals.cups.toLocaleString()}杯</b></div>
            <div><span>待ちきれず帰った</span><b>{G.totals.angry}人</b></div>
            <div><span>行列を見て帰った</span><b>{G.totals.lost}人</b></div>
          </div>
          <button class="btn btn--sub" onclick={toTitle}>タイトルへ（セーブされます）</button>
          <button class="link" onclick={() => (confirmClose = true)}>店をたたむ…</button>
          {#if confirmClose}
            <div class="confirm">
              <p>「{G.name}」をたたんで記録に残します。この店の続きは遊べなくなります。</p>
              <div class="row2"><button class="btn btn--danger" onclick={closeStand}>たたむ</button><button class="btn btn--sub" onclick={() => (confirmClose = false)}>やめる</button></div>
            </div>
          {/if}
        </div>
      {/if}
    {/if}

    {#if screen === 'play' && shopOpen && G}
      <div class="panel-wrap">
        <div class="panel">
          <div class="shoph"><h2>ショップ</h2><span class="pill">手持ち <b>{yen(G.cash)}</b></span></div>
          {#if bought}
            <div class="unlock">
              <p class="new">🎉 手に入れた！</p>
              <p class="ut">{bought.icon} {bought.title}</p>
              <p class="dim">{bought.desc}</p>
            </div>
          {/if}
          {#each shop as it, i}
            <div class="item" class:next={i > 0}>
              <div class="ih"><span class="ic">{it.icon}</span><div><small>{it.kind}</small><b>{it.title}</b></div></div>
              <p class="dim">{it.desc}</p>
              {#if i === 0}
                <button class="btn wide" disabled={G.cash < it.cost} onclick={() => buy(it.id)}>{yen(it.cost)}で買う</button>
                {#if G.cash < it.cost}
                  <i class="gbar"><i style="width:{Math.min(100, (G.cash / it.cost) * 100)}%"></i></i>
                  <small class="dim">あと {yen(it.cost - G.cash)}</small>
                {/if}
              {:else}
                <small class="dim">↑ を買うと買えるようになる（{yen(it.cost)}）</small>
              {/if}
            </div>
          {/each}
          {#if !shop.length}<p class="dim">いま買えるものは全部そろいました。</p>{/if}
          <button class="btn wide go" onclick={() => setShop(false)}>営業に戻る</button>
        </div>
      </div>
    {/if}

    {#if !loading && !error && screen !== 'play'}
      <div class="panel-wrap">
        <div class="panel">
          {#if screen === 'title'}
            <h2 class="big">☕ ほそぼそ珈琲</h2>
            <p class="lead">キッチンカー1台から始めるコーヒー屋さん。注文を受けて、淹れて、渡す。稼いだお金で機械や人手を増やして、もっとたくさんのお客さんをさばこう。</p>
            {#if G}<button class="btn wide" onclick={play}>続きから<small>{G.name}・手持ち {yen(G.cash)}</small></button>{/if}
            <button class="btn wide {G ? 'btn--sub' : ''}" onclick={newGameFlow}>新しく始める</button>
            <button class="btn wide btn--sub" onclick={() => (screen = 'records')}>経営の記録{records.length ? `（${records.length}）` : ''}</button>
            {#if confirmNew}
              <div class="confirm">
                <p>今の「{G.name}」をたたんで記録に残し、新しく始めます。</p>
                <div class="row2"><button class="btn btn--danger" onclick={closeAndNew}>たたんで始める</button><button class="btn btn--sub" onclick={() => (confirmNew = false)}>やめる</button></div>
              </div>
            {/if}

          {:else if screen === 'records'}
            <h2>経営の記録</h2>
            {#if !records.length}<p class="dim">まだ記録はありません。</p>{/if}
            {#each records as r}
              <div class="rec">
                <div class="rec-h"><b>{r.name}</b><span class="tag {r.reason}">{r.reason === 'bankrupt' ? '倒産' : '閉店'}</span></div>
                {#if r.v === 3}
                  <div class="dim">遊んだ時間 {playText(r.playSec)}・そろえたもの {r.items}/{r.itemsAll}</div>
                  <div class="rec-n"><span>売上の合計 <b>{man(r.totalSales)}</b></span><span>売れた <b>{r.cups.toLocaleString()}杯</b></span></div>
                {:else}
                  <div class="dim">{durationText(r.days)}（{r.opened}〜）</div>
                  <div class="rec-n"><span>売上の合計 <b>{man(r.totalSales)}</b></span><span>お客さん <b>{r.customers.toLocaleString()}人</b></span></div>
                {/if}
              </div>
            {/each}
            <button class="btn wide btn--sub" onclick={() => (screen = 'title')}>もどる</button>

          {:else if screen === 'setup'}
            <h2>新しく始める</h2>
            <label class="field">お店の名前<input bind:value={shopName} maxlength="16" /></label>
            <div class="sum">
              <div><span>手持ち</span><b>{yen(T.START_CASH)}</b></div>
              <div><span>1杯の原価（豆・カップなど）</span><b>{yen(T.CUP_COST)}</b></div>
              <div><span>メニュー</span><b>☕ ホットコーヒー {yen(T.DRINKS.hot.price)}</b></div>
            </div>
            <p class="dim">オフィス街の広場に、キッチンカーで出店します。売れた分から原価を引いたお金がたまっていきます。</p>
            <button class="btn wide" onclick={openStand}>開業する</button>
            <button class="btn wide btn--sub" onclick={() => (screen = 'title')}>もどる</button>

          {:else if screen === 'closed' && lastRecord}
            <h2 class="big">おしまい</h2>
            <p class="lead">のれんを下ろした。</p>
            <div class="rec">
              <div class="rec-h"><b>{lastRecord.name}</b><span class="tag closed">閉店</span></div>
              <div class="dim">遊んだ時間 {playText(lastRecord.playSec)}・そろえたもの {lastRecord.items}/{lastRecord.itemsAll}</div>
              <div class="rec-n"><span>売上の合計 <b>{man(lastRecord.totalSales)}</b></span><span>売れた <b>{lastRecord.cups.toLocaleString()}杯</b></span></div>
            </div>
            <button class="btn wide" onclick={() => (screen = 'setup')}>新しく始める</button>
            <button class="btn wide btn--sub" onclick={() => (screen = 'records')}>経営の記録</button>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  {#if screen === 'play' && hud}
    <div class="acts" class:busy={hud.busy}>
      <button class="act" class:staffing={hud.staff} onclick={() => act('order')}>
        <span class="ic">{hud.staff ? '🙋' : '🧾'}</span><span class="lb">{#if hud.staff}バイト<br />おまかせ{:else}注文<br />会計{/if}</span>
        {#if hud.front !== null && !hud.staff}<i class="meter" style="--p:{hud.front}"></i>{/if}
      </button>
      {#each [['hot', '☕', 'ホット'], ['iced', '🧊', 'アイス'], ['espresso', '🥛', 'ラテ']].filter(([k]) => k === 'hot' || (k === 'iced' && G?.owned?.iced) || (k === 'espresso' && G?.owned?.espresso)) as [k, ic, lb]}
        {@const s = hud[k]}
        <button class="act" class:hot={s.done?.length} onclick={() => act(k)}>
          <span class="ic">{ic}</span><span class="lb">{lb}</span>
          <span class="st">
            {#each s.done ?? [] as x}<span class="ready">{x.icon}</span>{/each}
            {#each s.jobs as j}<span class="job" style="--p:{j.p}">{j.icon}</span>{/each}
            {#each s.pend.slice(0, 3) as x}<span class="pend">{x.icon}</span>{/each}{#if !s.pend.length && !s.jobs.length && !s.done?.length}—{/if}
          </span>
        </button>
      {/each}
      <button class="act" class:hot={hud.ready.length} onclick={() => act('hand')}>
        <span class="ic">🤲</span><span class="lb">渡す</span>
        <span class="st">{#if hud.ready.length}{#each hud.ready.slice(0, 3) as r}<span>{r.icon}</span>{/each}{:else}—{/if}</span>
      </button>
    </div>
  {/if}
</div>

<style>
  .game {
    --on-accent: #2a1a10;
    display: flex; flex-direction: column; gap: var(--s-2);
    height: calc(100dvh - var(--safe-t) - var(--safe-b) - var(--s-4) - var(--s-5));
    user-select: none; -webkit-user-select: none;
  }
  .title { font-size: var(--fs-lg); font-weight: 900; flex: 1; text-align: center; }
  .hudbar { flex: 1; display: flex; gap: 6px; justify-content: center; min-width: 0; }
  .hudbar .pill { min-height: 44px; font-size: var(--fs-md); white-space: nowrap; }
  .neg { color: var(--danger) !important; }
  .stage {
    position: relative; flex: 1; min-height: 0;
    border-radius: var(--r-md); overflow: hidden;
    background: #bfe0ee; box-shadow: var(--lift), 0 0 0 3px var(--line);
  }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .overlay { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .cover {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: var(--s-3); text-align: center; padding: var(--s-4);
    background: rgba(15, 13, 43, .8); color: var(--text-dim); z-index: 5;
  }
  .cover h2 { font-size: var(--fs-xl); font-weight: 900; color: var(--text); }
  .sales {
    position: absolute; right: 10px; top: 10px; z-index: 3; pointer-events: none;
    background: rgba(255, 250, 240, .92); color: #3a2618; border-radius: var(--r-pill); padding: 4px 14px; font-weight: 800;
    box-shadow: 0 3px 0 rgba(0,0,0,.2);
  }
  .sales { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.2; font-size: .9rem; }
  .sales span { font-size: .8rem; color: #b07a2a; letter-spacing: 1px; }
  .cash { padding: 0 12px; flex-shrink: 0; }
  .cash b { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
  .shopbtn { min-height: 44px; min-width: 52px; padding: 0 10px; font-size: 1.4rem; flex-shrink: 0; font-weight: 900; white-space: nowrap; background: var(--surface-2); color: var(--text); }
  .shopbtn.ready { background: #ffe27a; color: #3a2618; box-shadow: 0 4px 0 #c9a33a; animation: pulse .7s ease-in-out infinite alternate; }
  .buynote {
    position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 3;
    background: #ffe27a; color: #3a2618; border: 0; font: inherit; font-weight: 900; font-size: 1rem;
    padding: 10px 18px; border-radius: var(--r-pill); box-shadow: 0 4px 0 #c9a33a; cursor: pointer; white-space: nowrap;
  }
  .shoph { display: flex; justify-content: space-between; align-items: center; gap: var(--s-2); }
  .shoph .pill { font-size: 1rem; }
  .item { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3) var(--s-4); display: flex; flex-direction: column; gap: 8px; }
  .item.next { opacity: .55; }
  .ih { display: flex; gap: 12px; align-items: center; }
  .ih .ic { font-size: 2.2rem; }
  .ih div { display: flex; flex-direction: column; }
  .ih small { color: var(--accent); font-weight: 900; font-size: .8rem; }
  .ih b { font-size: 1.25rem; }
  .stats.mini { width: min(100%, 360px); }
  .hint {
    position: absolute; left: 50%; top: 56px; transform: translateX(-50%); z-index: 3;
    background: #3a2618; color: #fffaf0; font-weight: 800; font-size: 1.05rem;
    padding: 8px 18px; border-radius: var(--r-md); width: max-content; max-width: 92%; text-align: center; pointer-events: none;
    box-shadow: 0 3px 0 rgba(0,0,0,.3);
  }

  /* 操作ボタン */
  .acts { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 8px; }
  .act {
    position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px;
    min-height: 104px; padding: 8px 4px 10px; border: 0; border-radius: var(--r-md);
    background: #fffaf0; color: #3a2618; font: inherit; cursor: pointer;
    box-shadow: 0 5px 0 #b9a58a; touch-action: manipulation;
    transition: transform .06s, box-shadow .06s;
  }
  .acts.busy .act { opacity: .55; }
  .act:active { transform: translateY(5px); box-shadow: 0 0 0 #b9a58a; }
  .act .ic { font-size: 2rem; line-height: 1.1; }
  .act .lb { font-weight: 900; font-size: .95rem; white-space: nowrap; line-height: 1.15; text-align: center; }
  .act .st { font-size: .9rem; font-weight: 700; color: #7a6450; display: flex; gap: 2px; align-items: center; flex-wrap: wrap; justify-content: center; min-height: 1.4em; }
  .act .st small { font-size: .7rem; font-weight: 900; }
  .act.hot { background: #ffe27a; box-shadow: 0 5px 0 #c9a33a; animation: pulse .7s ease-in-out infinite alternate; }
  @keyframes pulse { from { filter: brightness(1); } to { filter: brightness(1.08); } }
  .act .job { position: relative; opacity: .6; }
  .act .job::after { content: ''; position: absolute; left: 0; bottom: -3px; height: 4px; width: calc(var(--p) * 100%); background: #e08a2e; border-radius: 2px; }
  .act .pend { opacity: .45; }
  .act .meter { position: absolute; left: 10px; right: 10px; bottom: 5px; height: 4px; border-radius: 2px; background: #e8dcc8; overflow: hidden; }
  .act .meter::after { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: #5ec27a; }

  /* パネル */
  .panel-wrap {
    position: absolute; inset: 0; z-index: 4; overflow-y: auto; -webkit-overflow-scrolling: touch;
    display: flex; justify-content: center; align-items: flex-start; padding: var(--s-4) var(--s-3);
    background: rgba(15,13,43,.35);
  }
  .panel {
    width: min(100%, 460px); background: rgba(35, 31, 85, .96); border-radius: var(--r-lg); padding: var(--s-5) var(--s-4);
    display: flex; flex-direction: column; gap: var(--s-3); box-shadow: var(--lift), 0 0 0 2px var(--line); margin: auto 0;
    font-size: 1.05rem;
  }
  .panel h2 { font-size: 1.6rem; font-weight: 900; }
  .panel h2.big { font-size: 2.2rem; text-align: center; }
  .lead { color: var(--text-dim); font-size: 1.05rem; }
  .dim { color: var(--text-dim); font-size: .95rem; }
  .wide { width: 100%; flex-direction: column; gap: 2px; min-height: 58px; font-size: 1.1rem; }
  .wide small { font-size: .85rem; font-weight: 600; opacity: .8; }
  .go { min-height: 64px; font-size: 1.3rem; }
  .big { min-height: 60px; font-size: 1.2rem; padding: 0 var(--s-6); }
  .btn--sub { background: var(--surface-2); color: var(--text); }
  .btn--danger { background: var(--danger); color: #fff; }
  .btn:disabled { opacity: .45; pointer-events: none; }
  .link { background: none; border: 0; color: var(--text-dim); font: inherit; text-decoration: underline; cursor: pointer; align-self: center; padding: 8px; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-2); }
  .confirm { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: var(--s-2); }
  .field { display: flex; flex-direction: column; gap: 6px; font-weight: 800; }
  .field input { font: inherit; font-size: 1.15rem; padding: 12px 14px; border-radius: var(--r-sm); border: 2px solid var(--line); background: var(--bg-deep); color: var(--text); }
  .sum { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3) var(--s-4); display: flex; flex-direction: column; gap: 8px; }
  .sum > div { display: flex; justify-content: space-between; gap: var(--s-3); }
  .sum span { color: var(--text-dim); }
  .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .stats > div { background: var(--bg-deep); border-radius: var(--r-sm); padding: 10px 12px; display: flex; flex-direction: column; }
  .stats span { font-size: .85rem; color: var(--text-dim); }
  .stats b { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
  .act.staffing { opacity: .7; }
  .unlock { border: 2px solid var(--accent); border-radius: var(--r-md); padding: var(--s-3) var(--s-4); display: flex; flex-direction: column; gap: 6px; background: var(--bg-deep); }
  .unlock .new { color: var(--accent); font-weight: 900; font-size: .9rem; }
  .unlock .ut { font-size: 1.3rem; font-weight: 900; }
  .gbar { display: block; height: 8px; border-radius: 4px; background: var(--surface); overflow: hidden; }
  .gbar > i { display: block; height: 100%; background: var(--accent); }
  .rv { background: var(--bg-deep); border-radius: var(--r-sm); padding: 8px 12px; }
  .stars { color: var(--accent); margin-right: 8px; }
  .rec { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: 4px; }
  .rec-h { display: flex; justify-content: space-between; align-items: center; font-size: 1.1rem; }
  .rec-n { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--text-dim); font-size: .95rem; }
  .rec-n b { color: var(--text); }
  .tag { font-size: .8rem; font-weight: 900; padding: 2px 10px; border-radius: var(--r-pill); }
  .tag.bankrupt { background: var(--danger); color: #fff; }
  .tag.closed { background: var(--surface-2); color: var(--text); }

  /* 3D の上に重ねるラベル（truck.js が作る） */
  .overlay :global(.cafe-lbl) { position: absolute; left: 0; top: 0; display: flex; flex-direction: column; align-items: center; will-change: transform; }
  .overlay :global(.bub) { padding: 4px; border-radius: 24px; background: conic-gradient(var(--c) calc(var(--p) * 360deg), rgba(58,38,24,.35) 0); box-shadow: 0 3px 0 rgba(0,0,0,.25); }
  .overlay :global(.bub > span) { min-width: 38px; height: 38px; padding: 0 8px; border-radius: 19px; display: flex; align-items: center; justify-content: center; gap: 2px; background: #fffaf0; color: #3a2618; font-size: 22px; font-weight: 900; line-height: 1; }
  .overlay :global(.bub b) { font-size: 18px; }
  .overlay :global(.bub.calm) { background: #fffaf0; }
  .overlay :global(.bub.small > span) { min-width: 30px; height: 30px; font-size: 16px; }
  .overlay :global(.plan) { background: #3a2618; color: #fffaf0; border-radius: 12px; padding: 2px 8px; font-size: 18px; letter-spacing: 1px; margin-bottom: 3px; white-space: nowrap; }
  .overlay :global(.busy) { width: 40px; height: 6px; border-radius: 3px; background: rgba(0,0,0,.4); overflow: hidden; position: relative; }
  .overlay :global(.busy)::after { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: #ffd23f; }
  .overlay :global(.cafe-float) { position: absolute; left: 0; top: 0; font-weight: 900; font-size: 20px; white-space: nowrap; pointer-events: none; }
  .overlay :global(.cafe-float.money) { color: #ffe066; text-shadow: 0 2px 0 #3a2618, 0 0 6px rgba(0,0,0,.5); font-size: 24px; }
  .overlay :global(.cafe-float.noop) { color: #fff; text-shadow: 0 2px 0 #000; }
</style>
