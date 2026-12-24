<script>
  import ShareButton from '../ShareButton.svelte';
  import { onMount } from 'svelte';
  import { leave } from '../leave-guard.js';

  import { JEWELS, KEYS_MAX } from './medal/jewels.js';
  import { CHAPTERS, QUESTS, STAMPS, squareLabel } from './medal/story.js';
  import Caravan from './medal/Caravan.svelte';
  import CoinShop from './medal/CoinShop.svelte';
  import { ITEMS, EARN_YEN } from './medal/shop.js';

  let { game } = $props();

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

  let canvas, wrap;
  let api = null;
  let loading = $state(true);
  let error = $state('');
  let credits = $state(0);
  let best = $state(0);
  let won = $state(0);
  let over = $state(false);
  let muted = $state(store.get('medal-muted') === '1');
  let bumping = $state(false);
  let banner = $state(null);
  let bannerKey = $state(0);
  let holding = $state(false);
  let dbg = $state(false);
  let red = $state(0), blue = $state(0), keys = $state(0), pos = $state(0);
  let lottery = $state(null);
  let chapter = $state(0), tours = $state(0), stamps = $state(0), quest = $state({ type: 0, n: 0, left: 0 });
  let trip = $state.raw(null);         // すごろくの旅（Caravan.svelte が進める）
  let supply = $state({ jewels: 0, coins: 0, full: false }); // 左の台へ届く途中のごほうび
  let questMsg = $state('');           // 依頼を達成した時の知らせ
  let questTimer, bookDialog;
  let bannerTimer, bumpTimer;
  let yen = $state(0), nextMin = $state(30); // 持っているお金と、次にもらえるまでの分
  let shop = $state(null);             // コイン購入の進み具合（menu / pay / cup / pour / lift / fade / walk）
  let leaveDialog;

  const ui = {
    update(s) { credits = s.credits; best = s.best; won = s.won; over = s.over; red = s.red; blue = s.blue; keys = s.keys; pos = s.pos; chapter = s.chapter; tours = s.tours; stamps = s.stamps; quest = s.quest; supply = s.supply; },
    trip(t) { trip = t; if (t) banner = null; },
    questClear(got) {
      questMsg = got.bigs.length ? '達成! ビッグジュエル＋プッシュ' : '達成! 左の台にジュエル1個';
      clearTimeout(questTimer);
      questTimer = setTimeout(() => (questMsg = ''), 2200);
    },
    lottery(l) { lottery = l; if (l) banner = null; },
    purse(p) { yen = p.yen; nextMin = p.next; },
    shop(phase) { shop = phase; if (phase) banner = null; },
    bump() { bumping = true; clearTimeout(bumpTimer); bumpTimer = setTimeout(() => (bumping = false), 120); },
    banner(title, kind, sub = '') {
      banner = { title, kind, sub }; bannerKey++;
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => (banner = null), kind === 'big' ? 2600 : 1800);
    },
  };

  onMount(() => {
    let ro, dead = false;
    import('./medal/engine.js')
      .then(({ createGame }) => createGame(canvas, ui))
      .then((g) => {
        if (dead) return g.dispose();
        api = g;
        api.setMuted(muted);
        const r = wrap.getBoundingClientRect();
        api.resize(r.width, r.height);
        ro = new ResizeObserver(([e]) => api.resize(e.contentRect.width, e.contentRect.height));
        ro.observe(wrap);
        if (new URLSearchParams(location.search).has('debug')) window.__medal = api;
        loading = false;
      })
      .catch((e) => { console.error(e); error = String(e?.message || e); loading = false; });
    leave.guard = askLeave;
    return () => { dead = true; leave.guard = null; ro?.disconnect(); api?.dispose(); clearTimeout(bannerTimer); clearTimeout(questTimer); };
  });

  function press(e) {
    e.preventDefault();
    holding = true;
    api?.drop();
    api?.setHold(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function release() { holding = false; api?.setHold(false); }

  // 離脱の確認。画面内の移動は自前のダイアログ、タブを閉じる・再読み込みはブラウザの確認を出す
  const playing = () => !loading && !error;
  function askLeave() {
    if (!playing()) return false;
    release();
    if (!leaveDialog.open) leaveDialog.showModal();
    return true;
  }
  function onback(e) { if (askLeave()) e.preventDefault(); }
  function leaveNow() { leave.guard = null; leaveDialog.close(); location.hash = '#/'; }
  function onbeforeunload(e) { if (playing()) { e.preventDefault(); e.returnValue = ''; } }

  function toggleMute() { muted = !muted; store.set('medal-muted', muted ? '1' : '0'); api?.setMuted(muted); }

  function onkeydown(e) {
    if (leaveDialog.open || bookDialog.open) return; // ダイアログのボタンの操作に使う
    if (e.target.closest?.('.stage button')) return; // すごろくのボタンの操作に使う
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) { api?.drop(); api?.setHold(true); holding = true; }
    }
  }
  function onkeyup(e) { if (e.code === 'Space' || e.key === 'Enter') release(); }
</script>

<svelte:window {onkeydown} {onkeyup} {onbeforeunload} />

<div class="game" class:shopping={shop} style="--accent:{game.color}">
  <div class="topbar">
    <a class="btn btn--icon" href="#/" onclick={onback} aria-label="一覧へ戻る">←</a>
    <ShareButton {game} />
    <div class="score">
      <span class="pill credits" class:bump={bumping}>🪙 <b>{credits}</b></span>
      <span class="pill">最高 <b>{best}</b></span>
    </div>
    <button class="btn btn--icon" class:on={dbg} onclick={() => (dbg = !dbg)} aria-label="デバッグ">🛠</button>
    <button class="btn btn--icon" onclick={toggleMute} aria-label={muted ? '音を出す' : 'ミュート'}>{muted ? '🔇' : '🔊'}</button>
  </div>

  <div class="board">
    <div class="jps">
      <span class="jp red">RED JP <b>{red}</b></span>
      <span class="jp blue">BLUE JP <b>{blue}</b></span>
      <span class="keys" role="img" aria-label="カギ {keys} / {KEYS_MAX}">
        {#each { length: KEYS_MAX } as _, i}<i class:got={i < keys}>🗝️</i>{/each}
      </span>
    </div>
    <div class="road">
      <button class="book" onclick={() => bookDialog.showModal()} aria-label="物語を読む">📖</button>
      <ol class="track" aria-label="キャラバンすごろく 第{chapter + 1}章 {CHAPTERS[chapter].title}">
        {#each CHAPTERS[chapter].squares as sq, i}
          <li class:here={i === pos} class:push={sq.push} class:mini={sq.game} class:goal={sq.goal}>
            {#if i === pos}<span class="camel">🐪</span>{/if}
            <span class="sq">{squareLabel(sq)}</span>
          </li>
        {/each}
      </ol>
    </div>
    <div class="quest" class:clear={questMsg}>
      {#if questMsg}<b>{questMsg}</b>
      {:else if quest.rest}<span class="q wait">次の依頼を待っています…</span>
      {:else}
        <span class="q">依頼: {QUESTS[quest.type].text}</span>
        <span class="bar"><i style:transform="scaleX({Math.min(1, quest.n / QUESTS[quest.type].goal)})"></i></span>
        <b>{#if quest.left}{quest.left}秒{:else}{Math.min(quest.n, QUESTS[quest.type].goal)}/{QUESTS[quest.type].goal}{/if}</b>
      {/if}
      <span class="stamps" role="img" aria-label="達成 {stamps} / {STAMPS}。{STAMPS}回でビッグジュエル">{#each { length: STAMPS } as _, i}<i class:got={i < stamps}>★</i>{/each}</span>
    </div>
  </div>

  <div class="stage" class:touring={trip} bind:this={wrap}>
    <canvas bind:this={canvas}></canvas>
    {#if loading}<div class="cover"><p>宮殿の扉をひらいています…</p></div>{/if}
    {#if error}<div class="cover"><p>読み込みに失敗しました<br /><small>{error}</small></p></div>{/if}
    {#if dbg}
      <div class="debug">
        <button onclick={() => api?.debug.tower()}>タワー</button>
        <button onclick={() => api?.debug.push()}>プッシュ</button>
        {#each Object.entries(JEWELS) as [kind, j]}
          <button style="border-color:{j.color}" onclick={() => api?.debug.win(kind)}>{kind}</button>
        {/each}
        <button onclick={() => api?.debug.bonus(50)}>コイン×50</button>
        <button onclick={() => api?.debug.credits(100)}>+100枚</button>
        <button onclick={() => api?.debug.yen(5000)}>+5000円</button>
        <button onclick={() => api?.debug.broke()}>詰み</button>
        <button onclick={() => api?.debug.supply()}>補充</button>
        <button onclick={() => api?.debug.goto((chapter + 1) % CHAPTERS.length, 0)}>次の章</button>
      </div>
    {/if}
    {#if !trip && (supply.jewels || supply.coins)}
      <div class="supply" role="status">
        <b>{supply.jewels && supply.full && !supply.coins ? 'プッシュ待ち' : 'ごほうび'}</b>
        {#if supply.jewels}<span>💎{supply.jewels}</span>{/if}{#if supply.coins}<span>🪙{supply.coins}</span>{/if}
      </div>
    {/if}
    {#if trip}{#key trip}<Caravan {trip} {credits} />{/key}{/if}
    {#if lottery}
      <div class="lottery" class:done={lottery.done} style="--jewel:{lottery.color}">
        <strong>{lottery.title}</strong>
        <div class="cells">
          {#each lottery.cells as c, i}<span class:at={i === lottery.at} style:background={lottery.colors?.[i]}>{c}</span>{/each}
        </div>
      </div>
    {/if}
    {#if lottery?.disc}<div class="lens" style="--jewel:{lottery.color}"></div>{/if}
    {#if banner}
      {#key bannerKey}
        <div class="banner {banner.kind}">
          <strong>{banner.title}</strong>
          {#if banner.sub}<span>{banner.sub}</span>{/if}
        </div>
      {/key}
    {/if}
    {#if over}
      <div class="cover">
        <h2>メダルがなくなった</h2>
        <p>今回の払い出し {won} 枚 ／ 最高 {best} 枚</p>
        {#if yen >= ITEMS[0].yen}
          <button class="btn" onclick={() => api?.openShop()}>コインを買って復活</button>
          <p>所持金 {yen.toLocaleString()}円</p>
        {:else}
          <p><b>あと{nextMin}分で{EARN_YEN}円もらえます</b><br /><small>この画面を開いている間に時間が進みます</small></p>
          <p>所持金 {yen}円</p>
        {/if}
      </div>
    {/if}
    {#if shop}<CoinShop phase={shop} {yen} {nextMin} buy={(i) => api?.buy(i)} close={() => api?.closeShop()} skip={() => api?.skipShop()} />{/if}
  </div>

  <div class="controls">
    <button class="btn buy" disabled={loading || !!error || !!trip || !!shop} onclick={() => { release(); api?.openShop(); }} aria-label="コインを買う。所持金 {yen}円">
      <span>コインを買う</span><b>{yen.toLocaleString()}円</b>
    </button>
    <button
      class="btn drop" class:holding
      disabled={loading || !!error || !!shop}
      onpointerdown={press} onpointerup={release} onpointercancel={release} onlostpointercapture={release}
      oncontextmenu={(e) => e.preventDefault()}
    >メダル投入</button>
    <p class="hint">長押しで連続投入 ／ 依頼とすごろくでジュエル補充<br />コインは自動保存。離れると盤面はリセットされます</p>
  </div>

  <dialog class="leave book-page" bind:this={bookDialog} aria-labelledby="book-title">
    <h2 id="book-title">ライラとクーの旅</h2>
    <div class="pages">
      {#each CHAPTERS as c, i}
        {#if i <= chapter || tours}
          <h3>第{i + 1}章 {c.title}</h3>
          <p>{c.intro.join('')}</p>
          {#if i < chapter || tours}<p>{c.outro.join('')}</p>{/if}
        {:else}<h3>第{i + 1}章 ？？？</h3>{/if}
      {/each}
      {#if tours}<p><small>旅を終えた回数 {tours}</small></p>{/if}
    </div>
    <div class="leave-act"><button class="btn" onclick={() => bookDialog.close()}>閉じる</button></div>
  </dialog>

  <dialog class="leave" bind:this={leaveDialog} aria-labelledby="leave-title">
    <h2 id="leave-title">ゲームを離れますか？</h2>
    <p>盤面のメダルとジュエルはリセットされます。<br /><small>持っているコイン（{credits} 枚）、お金、JP、カギ、すごろくの位置は保存されます。</small></p>
    <div class="leave-act">
      <button class="btn" onclick={() => leaveDialog.close()}>続ける</button>
      <button class="btn btn--icon quit" onclick={leaveNow}>離れる</button>
    </div>
  </dialog>
</div>

<style>
  .game {
    --on-accent: #17143a;
    display: flex; flex-direction: column; gap: var(--s-3);
    height: calc(100dvh - var(--safe-t) - var(--safe-b) - var(--s-4) - var(--s-5));
    touch-action: none; user-select: none; -webkit-user-select: none;
  }
  .score { display: flex; gap: var(--s-2); }
  .score .pill { min-height: 44px; padding: 0 var(--s-4); }
  .score b { font-size: var(--fs-lg); font-weight: 900; }
  /* スマホ幅で、4桁になっても1段に収める */
  @media (max-width: 480px) {
    .topbar > .btn--icon { width: 40px; }
    .topbar .score b { font-size: 1rem; }
  }
  .credits { transition: transform .12s; }
  .credits.bump { transform: scale(1.12); }
  .credits.bump b { color: var(--accent); }
  .stage {
    position: relative; flex: 1; min-height: 0; container-type: size;
    border-radius: var(--r-md); overflow: hidden;
    background: var(--bg-deep); box-shadow: var(--lift), 0 0 0 3px #c98f2c, 0 0 0 5px #5a1030;
  }
  /* ジャックポット・カギ・すごろく */
  .board {
    display: flex; flex-direction: column; gap: 14px; padding: 6px 8px 8px;
    border-radius: var(--r-md); border: 2px solid #c98f2c;
    background: linear-gradient(#4d1033, #2a0d3f);
  }
  .jps { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: var(--fs-xs); font-weight: 800; white-space: nowrap; }
  .jp { padding: 2px 10px; border-radius: var(--r-pill); color: #fff; }
  .jp b { font-size: var(--fs-md); font-weight: 900; color: #ffe9a3; font-variant-numeric: tabular-nums; }
  .jp.red { background: #b3122f; }
  .jp.blue { background: #1a49c4; }
  .keys { display: flex; font-size: 13px; }
  .keys i { font-style: normal; opacity: .28; filter: grayscale(1); }
  .keys i.got { opacity: 1; filter: none; }
  .road { display: flex; align-items: center; gap: 6px; }
  .book { width: 34px; height: 32px; margin: -6px 0; flex: none; padding: 0; border: 0; background: none; font-size: 20px; cursor: pointer; }
  .quest { display: flex; align-items: center; gap: 8px; min-height: 20px; margin-top: -6px; font-size: 12px; font-weight: 800; color: #fff; white-space: nowrap; }
  .quest b { color: #ffe9a3; font-variant-numeric: tabular-nums; }
  .quest .bar { flex: 1; height: 8px; border-radius: 4px; background: #0007; overflow: hidden; }
  .quest .bar i { display: block; height: 100%; background: #ffd23f; transform-origin: left; transition: transform .2s; }
  .quest .wait { flex: 1; opacity: .7; }
  .quest.clear b { flex: 1; color: #ffd23f; font-size: 14px; animation: hit .2s steps(2) 5; }
  .stamps { letter-spacing: 1px; }
  .stamps i { font-style: normal; color: #fff4; }
  .stamps i.got { color: #ffd23f; }
  .track { flex: 1; min-width: 0; display: flex; gap: 3px; margin: 0; padding: 0; list-style: none; }
  .track li {
    position: relative; flex: 1; min-width: 0; height: 26px; display: grid; place-items: center;
    border-radius: 6px; background: #14206b; color: #ffe9a3; font-size: 12px; font-weight: 900;
    box-shadow: inset 0 0 0 1px rgba(240, 190, 74, .45);
  }
  .track li.mini { background: #0b7f86; }
  .track li.push { background: #6a2bc0; color: #fff; }
  .track li.goal { background: #f0be4a; color: #3a0d1e; }
  .track li.here { box-shadow: 0 0 0 2px #ffe9a3, 0 0 12px #ffd23f; }
  .camel { position: absolute; top: -13px; left: 50%; transform: translateX(-50%) scaleX(-1); font-size: 17px; line-height: 1; }
  .lottery {
    position: absolute; left: 50%; top: 6px; transform: translateX(-50%);
    width: min(94%, 420px); padding: 6px 10px 8px; display: flex; flex-direction: column; align-items: center; gap: 5px;
    border-radius: var(--r-md); border: 3px solid #f0be4a; background: rgba(38, 10, 48, .92);
    box-shadow: 0 0 28px var(--jewel); pointer-events: none;
  }
  .lottery strong { font-weight: 900; font-size: var(--fs-md); color: #ffe9a3; }
  .cells { display: flex; gap: 5px; width: 100%; }
  .cells span {
    flex: 1; min-width: 0; height: 34px; display: grid; place-items: center; white-space: nowrap;
    border-radius: 10px; background: #14206b; color: #fff; font-weight: 900; font-size: 14px;
  }
  .cells span { transition: background .12s, box-shadow .12s; }
  .cells .at { background: var(--jewel); box-shadow: 0 0 0 3px #fff; color: #fff; text-shadow: 0 1px 3px #000; }
  /* 円盤の拡大表示の枠。中身は engine.js の renderDiscView が同じ位置に描く */
  .lens {
    position: absolute; left: 50%; top: 88px; transform: translateX(-50%); box-sizing: content-box;
    width: min(170px, 40cqh); aspect-ratio: 1; margin-top: -3px; border: 3px solid #f0be4a; border-radius: 6px;
    box-shadow: 0 0 22px var(--jewel); pointer-events: none;
  }
  .done .at { animation: hit .18s steps(2) infinite; }
  @keyframes hit { 50% { filter: brightness(1.7); } }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .debug {
    position: absolute; top: 8px; left: 8px; right: 8px; z-index: 2;
    display: flex; flex-wrap: wrap; gap: 6px; pointer-events: none;
  }
  .debug button {
    pointer-events: auto; font: inherit; font-size: var(--fs-xs); font-weight: 800;
    padding: 6px 10px; border-radius: var(--r-pill); border: 2px solid var(--accent);
    background: rgba(15, 13, 43, .82); color: #fff; cursor: pointer;
  }
  .debug button:active { transform: translateY(2px); }
  .on { filter: brightness(1.3); box-shadow: 0 0 0 2px var(--accent); }
  .cover {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: var(--s-3); text-align: center; padding: var(--s-4);
    background: rgba(15, 13, 43, .8); color: var(--text-dim);
  }
  .cover h2 { font-size: var(--fs-xl); font-weight: 900; color: var(--text); }
  .banner {
    position: absolute; left: 50%; top: 30%; transform: translate(-50%, -50%);
    display: flex; flex-direction: column; align-items: center; gap: var(--s-1);
    pointer-events: none; text-align: center; white-space: nowrap;
    animation: pop 1.8s ease-out forwards;
  }
  .banner strong {
    font-size: clamp(2rem, 9vw, 3.5rem); font-weight: 900; letter-spacing: .04em;
    color: #fff; -webkit-text-stroke: 2px #3a0d1e;
    text-shadow: 0 0 18px var(--glow), 0 4px 0 #3a0d1e;
  }
  .banner span { font-weight: 800; font-size: var(--fs-md); color: #fff; background: rgba(15,13,43,.7); padding: 2px 12px; border-radius: var(--r-pill); }
  /* 左の台の上に、これから届くごほうびを出す */
  .supply {
    position: absolute; left: 8px; top: 42%; display: flex; gap: 6px; padding: 4px 10px; pointer-events: none;
    border-radius: var(--r-pill); border: 2px solid #f0be4a; background: rgba(77, 16, 51, .92); color: #fff; font-size: 13px; font-weight: 900;
  }
  .supply b { color: #ffe9a3; }
  /* すごろくの画面と重ならないよう、下に出す */
  .touring .banner { top: 84%; }
  .banner.small { --glow: #ffb52e; }
  .banner.big { --glow: #ff2f55; animation-duration: 2.6s; }
  .banner.big strong { color: #ffd23f; font-size: clamp(2rem, 9.5vw, 4.5rem); }
  @keyframes pop {
    0% { transform: translate(-50%, -50%) scale(.3); opacity: 0; }
    12% { transform: translate(-50%, -50%) scale(1.15); opacity: 1; }
    20% { transform: translate(-50%, -50%) scale(1); }
    80% { opacity: 1; }
    100% { transform: translate(-50%, -70%) scale(1); opacity: 0; }
  }
  .controls { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--s-2); width: min(100%, 480px); margin: 0 auto; }
  .buy { flex-direction: column; gap: 4px; padding: 0 var(--s-4); background: var(--surface); color: var(--text); font-size: var(--fs-xs); }
  .buy b { color: var(--accent); font-size: var(--fs-md); font-variant-numeric: tabular-nums; }
  .buy:disabled { opacity: .5; }
  /* 購入の画面の間は、台に重ねた表示を隠す */
  .shopping .stage > :global(:not(canvas, .coin-shop)) { visibility: hidden; }
  .drop {
    min-height: 64px; font-size: var(--fs-lg);
    touch-action: none;
  }
  .drop.holding { transform: translateY(4px); box-shadow: 0 0 0 var(--bg-deep); filter: brightness(1.1); }
  .drop:disabled { opacity: .5; }
  .hint { grid-column: 1 / -1; text-align: center; color: var(--text-dim); font-size: var(--fs-xs); }
  .leave {
    margin: auto; width: min(360px, calc(100% - 2 * var(--s-4))); padding: var(--s-5); text-align: center;
    border-radius: var(--r-lg); border: 2px solid var(--line); background: var(--surface); color: var(--text);
  }
  .leave::backdrop { background: rgb(15 13 43 / .75); }
  .leave h2 { font-size: var(--fs-lg); font-weight: 900; }
  .leave p { margin-top: var(--s-3); }
  .leave small { display: inline-block; margin-top: var(--s-2); color: var(--text-dim); font-size: var(--fs-sm); line-height: 1.5; }
  .leave-act { display: flex; gap: var(--s-3); justify-content: center; margin-top: var(--s-5); }
  .book-page { max-height: 80dvh; overflow: auto; touch-action: pan-y; }
  .book-page .pages { text-align: left; }
  .book-page h3 { margin-top: var(--s-4); font-size: var(--fs-md); font-weight: 900; color: var(--accent); }
  .book-page p { margin-top: var(--s-2); font-size: var(--fs-sm); line-height: 1.7; }
  .quit { width: auto; padding: 0 var(--s-5); }
  /* 横持ちのスマホ: 台を左いっぱい、表示と操作を右に寄せる */
  @media (orientation: landscape) and (max-height: 560px) {
    .game { display: grid; grid-template: auto auto 1fr / minmax(0, 1fr) minmax(0, 380px); }
    .stage { grid-area: 1 / 1 / -1 / 2; }
    .topbar, .board, .controls { grid-column: 2; }
    .controls { align-self: end; }
    .topbar { gap: 6px; }
    .topbar .score { gap: 4px; }
    .topbar .pill { padding: 0 var(--s-2); white-space: nowrap; }
  }
</style>
