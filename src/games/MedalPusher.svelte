<script>
  import ShareButton from '../ShareButton.svelte';
  import { onMount, tick } from 'svelte';

  import { JEWELS } from './medal/jewels.js';
  import { CHAPTERS, LAST, DICE_MAX, squareLabel } from './medal/story.js';
  import RoadMap from './medal/RoadMap.svelte';
  import JackpotShow from './medal/JackpotShow.svelte';
  import PushShow from './medal/PushShow.svelte';
  import Caravan from './medal/Caravan.svelte';
  import MachineSelect from './medal/MachineSelect.svelte';
  import { machineOf } from './medal/machines.js';
  import { setLastMachine } from './medal/save.js';
  import CoinShop from './medal/CoinShop.svelte';
  import Guide from './medal/Guide.svelte';
  import { ITEMS, EARN_YEN } from './medal/shop.js';

  let { game } = $props();

  let canvas = $state(), wrap = $state();
  let machine = $state.raw(null);      // 遊んでいる台。null なら台えらび
  let api = null;
  let loading = $state(true);
  let error = $state('');
  let credits = $state(0);
  let best = $state(0);
  let won = $state(0);
  let over = $state(false);
  let bumping = $state(false);
  let banner = $state(null);
  let bannerKey = $state(0);
  let holding = $state(false);
  let red = $state(0), blue = $state(0), tower = $state(0), keys = $state(0), pos = $state(0);
  let lottery = $state(null);
  let chapter = $state(0), tours = $state(0);
  let roll = $state.raw(null);         // さいころを振っている様子。終わっても、次に振るまで最後の様子を残す
  let dice = $state(0), wide = $state(0); // たまっているさいころ / チャッカーが広がっている残りの秒数
  let trip = $state.raw(null);         // すごろくの物語とミニゲーム（Caravan.svelte が進める）
  let push = $state.raw(null);         // ボーナスプッシュの演出
  let jackpot = $state.raw(null);      // ビッグジュエルの落下とジャックポットの演出
  let guard = $state(0);               // 横穴が塞がっている残りの秒数
  let reward = $state.raw(null);       // 台に出ている途中のごほうび { from, medals }
  let supply = $state({ jewels: 0, coins: 0, full: false }); // 左の台へ届く途中のごほうび
  let bookDialog, mapDialog = $state();
  let mapOpen = $state(false);
  const read = (d) => { release(); api?.setReading(true); d.showModal(); };
  const readEnd = () => { mapOpen = false; api?.setReading(false); };
  let bannerTimer, bumpTimer;
  let yen = $state(0), nextMin = $state(30); // 持っているお金と、次にもらえるまでの分
  let shop = $state(null);             // コイン購入の進み具合（menu / pay / cup / pour / lift / fade / walk）

  const ui = {
    update(s) { credits = s.credits; best = s.best; won = s.won; over = s.over; red = s.red; blue = s.blue; tower = s.tower; keys = s.keys; pos = s.pos; chapter = s.chapter; tours = s.tours; supply = s.supply; dice = s.dice; wide = s.wide; guard = s.guard; reward = s.reward; },
    roll(r) { roll = r; },
    push(p) { push = p; if (p) banner = null; },
    jackpot(j) { jackpot = j; if (j) banner = null; },
    trip(t) { trip = t; if (t) banner = null; },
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

  // 選んだ台を動かす。台えらびに戻る時と画面を離れる時は stop で保存して片づける
  let stop = () => {};
  async function play(id) {
    machine = machineOf(id);
    setLastMachine(id);
    loading = true; error = '';
    await tick(); // canvas ができるのを待つ
    let ro, dead = false;
    stop = () => {
      dead = true; stop = () => {};
      ro?.disconnect(); api?.dispose(); api = null;
      clearTimeout(bannerTimer);
      trip = push = jackpot = roll = lottery = banner = shop = null; holding = false;
    };
    import('./medal/engine.js')
      .then(({ createGame }) => createGame(canvas, { ...ui, cancelled: () => dead }, id))
      .then((g) => {
        if (dead) return g?.dispose();
        api = g;
        const r = wrap.getBoundingClientRect();
        api.resize(r.width, r.height);
        ro = new ResizeObserver(([e]) => api.resize(e.contentRect.width, e.contentRect.height));
        ro.observe(wrap);
        if (new URLSearchParams(location.search).has('debug')) window.__medal = api;
        loading = false;
      })
      .catch((e) => { if (dead) return; console.error(e); error = String(e?.message || e); loading = false; });
  }
  // 盤面の上のマスの列は、らくだの近くだけを大きく見せる
  const SHOWN = 10;
  const rolling = $derived(roll && roll.phase !== 'done');
  const here = $derived(rolling ? roll.here : pos);
  const left = $derived(Math.max(0, Math.min(LAST + 1 - SHOWN, here - 2)));
  function choose() { stop(); machine = null; }
  onMount(() => () => stop());

  function press(e) {
    e.preventDefault();
    holding = true;
    api?.drop();
    api?.setHold(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function release() { holding = false; api?.setHold(false); }

  function onkeydown(e) {
    if (!machine || bookDialog.open || mapDialog.open) return; // ダイアログのボタンの操作に使う
    if (e.target.closest?.('button:not(.drop), a')) return; // ほかのボタンの操作に使う
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) { api?.drop(); api?.setHold(true); holding = true; }
    }
  }
  function onkeyup(e) { if (e.code === 'Space' || e.key === 'Enter') release(); }
</script>

<svelte:window {onkeydown} {onkeyup} />

<div class="game" class:choosing={!machine} class:shopping={shop} style="--accent:{game.color}">
  <div class="topbar">
    <a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>
    <ShareButton {game} />
    {#if machine}
    <div class="score">
      <span class="pill credits" class:bump={bumping}>🪙 <b>{credits}</b></span>
      <span class="pill">最高 <b>{best}</b></span>
    </div>
    <button class="btn change" onclick={choose} aria-label="台をかえる。今は{machine.name}"><span>🎰</span>台をかえる</button>
    {/if}
  </div>

  {#if !machine}
    <MachineSelect onplay={play} />
  {:else}

  <div class="board">
    <div class="jps">
      <span class="jp red">RED JP <b>{red}</b></span>
      <span class="jp blue">BLUE JP <b>{blue}</b></span>
      <span class="jp tower">TOWER <b>{tower}</b></span>
      <span class="keys" role="img" aria-label="カギ {keys} / {machine.keys}">
        🗝️<b>{keys}</b>/{machine.keys}
      </span>
    </div>
    <div class="road">
      <button class="book" onclick={() => read(bookDialog)} aria-label="遊び方を見る">📖</button>
      <button class="track" disabled={!!trip || !!shop || loading} onclick={() => { mapOpen = true; read(mapDialog); }} aria-label="すごろくの全体マップを開く。第{chapter + 1}章 {CHAPTERS[chapter].title}、ゴールまであと{LAST - pos}マス">
        <span class="rail" style:width="{((LAST + 1) / SHOWN) * 100}%" style:transform="translateX({(-left / (LAST + 1)) * 100}%)">
        {#each CHAPTERS[chapter].squares as sq, i}
          <span class="cell" class:here={i === here} class:push={sq.push} class:mini={sq.game} class:goal={sq.goal}>
            {#if i === here}<span class="camel">🐪</span>{/if}
            <span class="sq">{squareLabel(sq)}</span>
          </span>
        {/each}
        </span>
      </button>
    </div>
    <div class="dice">
      <span class="die" class:spin={roll?.phase === 'spin'} class:hit={roll?.phase === 'hit'} aria-hidden="true">{roll?.face ?? '🎲'}</span>
      <p class="say" aria-live="polite">{roll?.text || (roll?.phase === 'intro' ? '物語がはじまる…' : rolling ? 'さいころを振っています…' : 'メダルがチャッカーを通ると、さいころを振れる')}</p>
      <span class="stock" class:full={dice === DICE_MAX} style:--fill="{(dice / DICE_MAX) * 100}%" role="img" aria-label="たまっているさいころ {dice} / {DICE_MAX}回">🎲<b>{dice}</b>/{DICE_MAX}</span>
    </div>
  </div>

  <div class="stage" class:touring={trip || push} bind:this={wrap}>
    <canvas bind:this={canvas}></canvas>
    {#if loading}<div class="cover"><p>宮殿の扉をひらいています…</p></div>{/if}
    {#if error}<div class="cover"><p>読み込みに失敗しました<br /><small>{error}</small></p></div>{/if}
    {#if (wide || guard) && !trip && !push}
      <div class="timers">
        {#if wide}<div>チャッカー拡大<b>{wide}</b>秒</div>{/if}
        {#if guard}<div>横穴ガード<b>{guard}</b>秒</div>{/if}
      </div>
    {/if}
    {#if jackpot}{#key jackpot.type + jackpot.kind}<JackpotShow show={jackpot} />{/key}{/if}
    {#if push}<PushShow show={push} />{/if}
    {#if reward && !trip && !push && !lottery && (reward.from || reward.medals)}
      <div class="reward" role="status">{reward.from || 'ごほうび'}{#if reward.medals}<span>🪙 あと<b>{reward.medals}</b>枚</span>{/if}</div>
    {/if}
    {#if !trip && !push && (supply.coins || (supply.jewels && !supply.full))}
      <div class="supply" role="status">
        <b>ごほうび</b>
        {#if supply.jewels && !supply.full}<span>💎{supply.jewels}</span>{/if}{#if supply.coins}<span>🪙{supply.coins}</span>{/if}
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
  </div>

  <dialog class="book-page" bind:this={bookDialog} aria-labelledby="book-title" onclose={readEnd}>
    <h2 id="book-title">遊び方</h2>
    <Guide {machine} />
    <div class="book-act"><button class="btn" onclick={() => bookDialog.close()}>閉じる</button></div>
  </dialog>

  <dialog class="map-page" bind:this={mapDialog} aria-label="すごろくの全体マップ" onclose={readEnd} onclick={(e) => e.target === mapDialog && mapDialog.close()}>
    {#if mapOpen}<RoadMap {chapter} {pos} {tours} close={() => mapDialog.close()} />{/if}
  </dialog>
  {/if}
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
  .change { flex: none; min-height: 44px; padding: 0 var(--s-3); background: var(--surface); color: var(--text); font-size: var(--fs-xs); white-space: nowrap; }
  /* スマホ幅で、4桁になっても1段に収める */
  @media (max-width: 480px) {
    .topbar > .btn--icon { width: 40px; }
    .topbar .score b { font-size: 1rem; }
  }
  /* 幅が足りない画面では、絵文字の下に小さく文字を置く */
  @media (max-width: 480px), (orientation: landscape) and (max-height: 560px) {
    .change { flex-direction: column; gap: 3px; padding: 0 var(--s-2); font-size: 11px; }
    .change span { font-size: 16px; }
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
  .jp { padding: 2px 8px; border-radius: var(--r-pill); color: #fff; }
  .jp b { font-size: var(--fs-md); font-weight: 900; color: #ffe9a3; font-variant-numeric: tabular-nums; }
  .jp.red { background: #b3122f; }
  .jp.blue { background: #1a49c4; }
  .jp.tower { background: #a85a00; }
  .keys b { margin-left: 2px; font-size: var(--fs-md); font-weight: 900; color: #ffe9a3; }
  .road { display: flex; align-items: center; gap: 6px; }
  .book { width: 34px; height: 32px; margin: -6px 0; flex: none; padding: 0; border: 0; background: none; font-size: 20px; cursor: pointer; }
  /* 横だけを切り取り、上にはみ出すらくだは見せる */
  .track { flex: 1; min-width: 0; overflow-x: clip; margin: -8px 0; padding: 8px 0; border: 0; background: none; font: inherit; cursor: pointer; }
  .track:disabled { cursor: default; }
  .rail { display: flex; transition: transform .3s; }
  .track .cell {
    position: relative; flex: 1; min-width: 0; height: 26px; margin: 0 1px; display: grid; place-items: center;
    border-radius: 6px; background: #14206b; color: #ffe9a3; font-size: 13px; letter-spacing: -.03em; font-weight: 900;
    box-shadow: inset 0 0 0 1px rgba(240, 190, 74, .45);
  }
  .track .cell.mini { background: #0b7f86; }
  .track .cell.push { background: #6a2bc0; color: #fff; }
  .track .cell.goal { background: #f0be4a; color: #3a0d1e; }
  .track .cell.here { box-shadow: 0 0 0 2px #ffe9a3, 0 0 12px #ffd23f; }
  .dice { display: flex; align-items: center; gap: 8px; margin-top: -6px; }
  .die {
    width: 30px; height: 30px; flex: none; display: grid; place-items: center; border-radius: 8px; border: 2px solid #c98f2c;
    background: linear-gradient(135deg, #fff7e0, #ffd98a); color: #a8125f; font-size: 18px; font-weight: 900; line-height: 1;
  }
  .die.spin { animation: shake .16s linear infinite; }
  .die.hit { animation: land .3s ease-out; box-shadow: 0 0 14px #ffd23f; }
  @keyframes shake { 25% { transform: rotate(-16deg) translateY(-2px); } 75% { transform: rotate(16deg) translateY(2px); } }
  @keyframes land { 40% { transform: scale(1.35); } }
  .say {
    flex: 1; min-width: 0; margin: 0; color: #fff; font-size: 12px; font-weight: 700; line-height: 1.25;
    height: 2.5em; display: grid; align-items: center; overflow: hidden;
  }
  .stock {
    flex: none; padding: 3px 9px; border-radius: var(--r-pill); font-size: var(--fs-xs); font-weight: 800; white-space: nowrap;
    background: linear-gradient(90deg, #a8125f var(--fill), #14206b var(--fill)); box-shadow: inset 0 0 0 1px rgba(240, 190, 74, .6);
  }
  .stock b { display: inline-block; min-width: 2ch; margin-left: 2px; text-align: right; font-size: var(--fs-md); font-weight: 900; color: #ffe9a3; font-variant-numeric: tabular-nums; }
  .stock.full { box-shadow: 0 0 0 2px #ffd23f; }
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
    width: min(210px, 40cqh); aspect-ratio: 1; margin-top: -3px; border: 3px solid #f0be4a; border-radius: 6px;
    box-shadow: 0 0 22px var(--jewel); pointer-events: none;
  }
  .done .at { animation: hit .18s steps(2) infinite; }
  @keyframes hit { 50% { filter: brightness(1.7); } }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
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
    font-size: min(3.5rem, 9cqw); font-weight: 900; letter-spacing: .04em;
    color: #fff; -webkit-text-stroke: 2px #3a0d1e;
    text-shadow: 0 0 18px var(--glow), 0 4px 0 #3a0d1e;
  }
  .banner span { font-weight: 800; font-size: var(--fs-md); color: #fff; background: rgba(15,13,43,.7); padding: 2px 12px; border-radius: var(--r-pill); }
  /* 左の台の上に、これから届くごほうびを出す */
  .supply {
    position: absolute; left: 8px; top: 42%; display: flex; gap: 6px; padding: 4px 10px; pointer-events: none;
    border-radius: var(--r-pill); border: 2px solid #f0be4a; background: rgba(77, 16, 51, .92); color: #fff; font-size: 13px; font-weight: 900;
  }
  /* チャッカーが広がっている時間と、横穴が塞がっている時間の残り */
  /* 台やメダルに重ならないよう、夜空の左上に小さく出す。上の端は .reward が使う */
  .timers {
    position: absolute; left: 12px; top: 40px; pointer-events: none;
    font-size: 11px; line-height: 1.6; color: rgba(255, 255, 255, .7); text-shadow: 0 1px 2px #000;
  }
  .timers b { margin: 0 1px 0 5px; font-variant-numeric: tabular-nums; }
  /* 台に出ている途中のごほうび。落ちるメダルを隠さないよう、上の端に細く出す */
  .reward {
    position: absolute; left: 50%; top: 8px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 4px 16px; white-space: nowrap; pointer-events: none;
    border-radius: var(--r-pill); border: 2px solid #f0be4a; background: rgba(77, 16, 51, .92); color: #ffe9a3; font-size: 14px; font-weight: 900;
  }
  .reward span { color: #fff; }
  .reward b { display: inline-block; min-width: 2ch; margin: 0 3px; text-align: center; font-size: 19px; color: #ffd23f; font-variant-numeric: tabular-nums; }
  .supply b { color: #ffe9a3; }
  /* すごろくの画面と重ならないよう、下に出す */
  .touring .banner { top: 84%; }
  .banner.small { --glow: #ffb52e; }
  .banner.big { --glow: #ff2f55; animation-duration: 2.6s; }
  .banner.big strong { color: #ffd23f; font-size: min(4.5rem, 9.5cqw); }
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
  .book-page {
    margin: auto; width: min(420px, calc(100% - 2 * var(--s-3))); padding: var(--s-4) var(--s-5); text-align: center;
    border-radius: var(--r-lg); border: 2px solid var(--line); background: var(--surface); color: var(--text);
  }
  .map-page {
    margin: auto; width: min(460px, calc(100% - 16px)); max-height: calc(100dvh - 16px); padding: 0; overflow: hidden auto; touch-action: pan-y;
    border-radius: var(--r-md); border: 3px solid #f0be4a; background: #2a0d3f; color: #fff;
  }
  .book-page::backdrop, .map-page::backdrop { background: rgb(15 13 43 / .75); }
  .book-page h2 { font-size: var(--fs-lg); font-weight: 900; }
  .book-act { display: flex; gap: var(--s-3); justify-content: center; margin-top: var(--s-3); }
  .book-page[open] { display: flex; flex-direction: column; max-height: 86dvh; }
  /* 横持ちのスマホ: 台を左いっぱい、表示と操作を右に寄せる */
  @media (orientation: landscape) and (max-height: 560px) {
    .map-page { width: min(700px, calc(100% - 16px)); }
    .game { display: grid; grid-template: auto auto 1fr / minmax(0, 1fr) minmax(0, 380px); }
    .game.choosing { display: flex; }
    .stage { grid-area: 1 / 1 / -1 / 2; }
    .topbar, .board, .controls { grid-column: 2; }
    .controls { align-self: end; }
    .topbar { gap: 6px; }
    .book-page { width: min(600px, calc(100% - 2 * var(--s-4))); padding: var(--s-3) var(--s-5); }
    .book-page[open] { max-height: 94dvh; }
    .book-act { margin-top: var(--s-2); }
    .topbar .score { gap: 4px; }
    .topbar .pill { padding: 0 var(--s-2); white-space: nowrap; }
  }
</style>
