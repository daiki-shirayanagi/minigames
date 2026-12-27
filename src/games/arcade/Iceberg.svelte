<script>
  // オーロラ氷山の画面。onback でゲームセンターの入口へ戻る
  import { onMount } from 'svelte';
  import CoinShop from '../medal/CoinShop.svelte';
  import { ITEMS, EARN_YEN } from '../medal/shop.js';
  import { MAX_BET, TORCHES, GEMS, GEM_PAY, BALLS, RUSH_DOUBLE, RUSH_MAX } from './iceberg/rules.js';

  let { onback } = $props();

  let canvas, wrap, api = $state.raw(null), guide;
  let error = $state('');
  let s = $state.raw({ medals: 0, best: 0, held: [], yellow: 0, green: 0, gems: 0, stage: null, rush: null, yen: 0, next: 30 });
  let bet = $state(5);
  let holding = false;
  let shop = $state(null);
  let say = $state('BETを決めて、ボールを発射！');
  let pop = $state.raw(null), popKey = $state(0);   // 出た枚数
  let reel = $state.raw(null);                      // 小さな抽選 { kind, text, done }
  let banner = $state.raw(null);
  let up = $state.raw(null), upKey = $state(0);    // UP の大きな文字
  let popT, reelT, bannerT, upT;
  const NAMES = { yellow: 'きいろトーチ', green: 'みどりトーチ' };
  const face = (kind, v) => (kind === 'q' ? `×${v}` : kind === 'gem' ? (v ? `💎${v}個` : 'はずれ') : v ? NAMES[v] : 'はずれ');

  const EVENT = {
    stage({ stage, balls, won }) {
      if (stage === 't1') say = 'ゆらゆら… UPのゲートに入れば上の段へ！';
      else if (stage === 't2') say = 'HOLDでボールをためて、UPをねらおう';
      else if (stage === 't3') say = balls > 1 ? `${balls}球で頂上に挑戦！ ★に入ればオーロララッシュ` : '頂上に挑戦！ ★に入ればオーロララッシュ';
      else if (stage === 'back') say = 'もどり抽選。HOLDに入ったボールは、また残る';
      else if (stage === 'rush') { say = 'ENDに入るまで、ずっと続く！'; show('オーロララッシュ', 'おめでとう！', 3000); }
      else if (stage === null) say = won ? `${won.toLocaleString()}枚 獲得！` : 'もう一度！';
    },
    fall({ hole, back, id }) {
      if (back) return;
      if (hole.t === 'up') say = id === 't1' ? 'UP！ 2段目へ' : 'UP！ 頂上へ！';
      if (hole.t === 'torch') say = 'OUT… でも、トーチチャンス！';
      if (hole.t === 'gem') say = 'ダイヤチャンス！';
    },
    climb({ from, balls }) {
      upKey++; up = { text: from === 't1' ? 'UP!!' : 'UP!!!', sub: from === 't1' ? 'オーロラロードで2段目へ' : balls > 1 ? `オーロラクジラと${balls}球で頂上へ` : 'オーロラクジラと頂上へ' };
      clearTimeout(upT); upT = setTimeout(() => (up = null), 1900);
    },
    win({ n, kind, double }) { pop = { n, note: kind === 'gems' ? `ダイヤボーナス${double ? ' 2倍' : ''}` : '' }; popKey++; clearTimeout(popT); popT = setTimeout(() => (pop = null), 1400); },
    lottery({ kind, value, table, sec }) {
      clearInterval(reelT);
      let i = 0; const steps = Math.floor((sec * 700) / 70);
      reel = { kind, text: face(kind, table[0]), done: false };
      reelT = setInterval(() => {
        if (++i < steps) { reel = { kind, text: face(kind, table[i % table.length]), done: false }; return; }
        clearInterval(reelT); reel = { kind, text: face(kind, value), done: true, miss: !value };
        reelT = setTimeout(() => (reel = null), sec * 300 + 350);
      }, 70);
    },
    hold({ balls }) { say = balls === BALLS - 1 ? 'HOLDが満タン！ 次のUPで4球チャレンジ' : `HOLD！ 今${balls}球`; },
    rushEnd({ n, win }) { show(`${win.toLocaleString()}枚`, `オーロララッシュ ${n}連`, 3300); },
    consolation() { show('トーチ全点灯', 'HOLDが残らなかったお返し', 2200); },
    earn({ yen }) { show(`+${yen}円`, '30分遊んだごほうび', 2000); },
    bought({ n }) { show(`+${n.toLocaleString()}枚`, '', 1600); },
  };
  function show(title, sub, ms) { banner = { title, sub }; clearTimeout(bannerT); bannerT = setTimeout(() => (banner = null), ms); }

  onMount(() => {
    let ro, dead = false;
    import('./iceberg/engine.js').then(({ createGame }) => {
      if (dead) return;
      api = createGame(canvas, {
        update(v) { s = v; if (!v.stage && v.medals > 0 && bet > v.medals) bet = v.medals; },
        event(name, d) { EVENT[name]?.(d); },
        shop(p) { shop = p; if (p) { release(); banner = null; } },
        frame() { if (holding && !s.stage) api?.fire(bet); },
      });
      ro = new ResizeObserver(([e]) => api.resize(e.contentRect.width, e.contentRect.height));
      ro.observe(wrap);
      if (new URLSearchParams(location.search).has('debug')) window.__iceberg = api;
    }).catch((e) => { console.error(e); error = String(e?.message || e); });
    return () => { dead = true; ro?.disconnect(); api?.dispose(); clearTimeout(popT); clearInterval(reelT); clearTimeout(reelT); clearTimeout(bannerT); clearTimeout(upT); clearTimeout(rep); };
  });

  // 押し続けると、続けて発射する。UP の演出中に押すと早送り
  function press(e) { e.preventDefault(); holding = true; api?.hurry(); api?.fire(bet); e.currentTarget.setPointerCapture?.(e.pointerId); }
  function release() { holding = false; }
  // BET は押し続けると早く変わる
  let rep;
  const setBet = (v) => (bet = Math.max(1, Math.min(MAX_BET, Math.max(1, s.medals), v)));
  function step(d) { let n = 0; const go = () => { setBet(bet + d); n++; rep = setTimeout(go, n === 1 ? 380 : n < 10 ? 110 : 40); }; clearTimeout(rep); go(); }
  const stepEnd = () => clearTimeout(rep);
  const stepKey = (d) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setBet(bet + d); } };

  function onkeydown(e) {
    if (guide?.open || shop || e.target.closest?.('button:not(.fire), a')) return;
    if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) { holding = true; api?.hurry(); api?.fire(bet); } }
  }
  function onkeyup(e) { if (e.code === 'Space' || e.key === 'Enter') release(); }
  const broke = $derived(api && s.medals === 0 && !s.stage && !shop);
</script>

<svelte:window {onkeydown} {onkeyup} onblur={release} />

<div class="ice" class:shopping={shop}>
  <div class="topbar">
    <button class="btn btn--icon" onclick={onback} aria-label="ゲームセンターへ戻る">←</button>
    <h1>オーロラ氷山</h1>
    <span class="pill">🪙 <b>{s.medals.toLocaleString()}</b></span>
    <button class="btn btn--icon" onclick={() => { release(); guide.showModal(); }} aria-label="遊び方を見る">📖</button>
  </div>

  <div class="board">
    <div class="cell hold" role="img" aria-label="HOLDのボール {s.held.length}球">
      <span>HOLD</span>
      <i>{#each { length: BALLS - 1 } as _, i}<b class:on={i < s.held.length}></b>{/each}</i>
    </div>
    <div class="cell" role="img" aria-label="きいろトーチ {s.yellow}本、みどりトーチ {s.green}本">
      <span>トーチ</span>
      <i class="torch">{#each { length: TORCHES } as _, i}<b class="y" class:on={i < s.yellow}></b>{/each}{#each { length: TORCHES } as _, i}<b class="g" class:on={i < s.green}></b>{/each}</i>
    </div>
    <div class="cell" role="img" aria-label="ダイヤ {s.gems} / {GEMS}個">
      <span>ダイヤ</span>
      <i class="gems">{#each { length: GEMS } as _, i}<b class:on={i < s.gems}></b>{/each}</i>
    </div>
  </div>

  <div class="stage" bind:this={wrap}>
    <canvas bind:this={canvas}></canvas>
    {#if !api && !error}<div class="cover"><p>氷山へ向かっています…</p></div>{/if}
    {#if error}<div class="cover"><p>読み込みに失敗しました<br /><small>{error}</small></p></div>{/if}
    <p class="say" aria-live="polite">{say}</p>
    {#if s.stage === 'rush' && s.rush?.n}
      <div class="rush"><strong>{s.rush.n}<small>連</small></strong><span>{s.rush.win.toLocaleString()}枚</span>{#if s.rush.n >= RUSH_DOUBLE}<em>配当2倍</em>{/if}</div>
    {/if}
    {#if reel}<div class="reel {reel.kind}" class:done={reel.done} class:miss={reel.miss}>{reel.text}</div>{/if}
    {#if pop}{#key popKey}<div class="pop"><strong>+{pop.n.toLocaleString()}</strong>{#if pop.note}<span>{pop.note}</span>{/if}</div>{/key}{/if}
    {#if up}{#key upKey}<div class="upshow"><strong>{up.text}</strong><span>{up.sub}</span></div>{/key}{/if}
    {#if banner}<div class="banner"><strong>{banner.title}</strong>{#if banner.sub}<span>{banner.sub}</span>{/if}</div>{/if}
    {#if broke}
      <div class="cover">
        <h2>メダルがなくなった</h2>
        {#if s.yen >= ITEMS[0].yen}
          <button class="btn" onclick={() => api.openShop()}>コインを買って復活</button><p>所持金 {s.yen.toLocaleString()}円</p>
        {:else}
          <p><b>あと{s.next}分で{EARN_YEN}円もらえます</b><br /><small>この画面を開いている間に時間が進みます</small></p><p>所持金 {s.yen}円</p>
        {/if}
      </div>
    {/if}
    {#if shop}<CoinShop phase={shop} yen={s.yen} nextMin={s.next} buy={(i) => api.buy(i)} close={() => api.closeShop()} skip={() => api.skipShop()} />{/if}
  </div>

  <div class="controls">
    <button class="btn buy" disabled={!api || !!s.stage || !!shop} onclick={() => api.openShop()} aria-label="コインを買う。所持金 {s.yen}円"><span>コインを買う</span><b>{s.yen.toLocaleString()}円</b></button>
    <div class="bet" role="group" aria-label="BET">
      <button aria-label="BETを減らす" disabled={!!shop} onpointerdown={() => step(-1)} onpointerup={stepEnd} onpointerleave={stepEnd} onpointercancel={stepEnd} onkeydown={stepKey(-1)}>−</button>
      <span>BET<b>{bet}</b></span>
      <button aria-label="BETを増やす" disabled={!!shop} onpointerdown={() => step(1)} onpointerup={stepEnd} onpointerleave={stepEnd} onpointercancel={stepEnd} onkeydown={stepKey(1)}>＋</button>
    </div>
    <button class="btn fire" class:busy={s.stage && !s.climbing} disabled={!api || !!shop || s.medals < 1} onpointerdown={press} onpointerup={release} onpointercancel={release} onlostpointercapture={release} oncontextmenu={(e) => e.preventDefault()}>{s.climbing ? '早送り' : '発射'}</button>
  </div>

  <dialog bind:this={guide} aria-labelledby="ice-guide" onclick={(e) => e.target === guide && guide.close()}>
    <h2 id="ice-guide">遊び方</h2>
    <div class="text">
      <p>メダルを賭けてボールを打ち、3段の氷山を登らせるゲーム。どこに入るかは、ボールの転がり方しだい。</p>
      <h3>1段目：回るゲート</h3>
      <p>ボールは手前のレールをゆらゆらして、遅くなると回っているゲートに入る。銀色の<b class="up">UP</b>なら2段目へ。打つタイミングで、入りやすさが変わる。<br />OUTでも、🔥はトーチ、💎はダイヤの抽選がある。</p>
      <h3>2段目：ゆれる流氷</h3>
      <p>流氷が左右に傾き、まん中の溝が閉じると、手前か奥の穴に入る。×の数字だけ、BETしたメダルがもらえる。<b class="ho">HOLD</b>に入ったボールは、その場に残る。<b class="up">UP</b>に入ると、残っているボールも一緒に頂上へ（最大{BALLS}球）。</p>
      <h3>3段目：★で大当たり</h3>
      <p><b class="ru">★</b>に入ると「オーロララッシュ」。ENDに入るまで何度でももらえて、{RUSH_DOUBLE}連目からは配当が2倍。最高{RUSH_MAX}連。</p>
      <p>頂上に登ったボールは、最後に2段目へもどる。HOLDに入れば、また次に使える。</p>
      <h3>トーチとダイヤ</h3>
      <p>きいろ{TORCHES}本：次の3段目は、必ず×3以上。<br />みどり{TORCHES}本：次のダイヤボーナスが2倍。<br />ダイヤ{GEMS}個：集めた時の平均BETの{GEM_PAY}倍がもらえる。</p>
      <p class="note">※「発射」を押し続けると、続けて打てる<br />※UPの演出中に「早送り」を押すと、すぐ次へ進む<br />※HOLDのボールは、打った時のBETを覚えている<br />※メダルとお金は、ゲームセンターのどの台でも共通。途中でやめても、HOLD、トーチ、ダイヤは残る</p>
    </div>
    <button class="btn" onclick={() => guide.close()}>閉じる</button>
  </dialog>
</div>

<style>
  .ice { --accent: #6fe3ff; --on-accent: #06243f; display: flex; flex-direction: column; gap: var(--s-3); flex: 1; min-height: 0; touch-action: none; user-select: none; -webkit-user-select: none; }
  h1 { flex: 1; min-width: 0; font-size: 1.125rem; font-weight: 900; white-space: nowrap; }
  .topbar { gap: var(--s-2); }
  .topbar .pill { min-height: 44px; white-space: nowrap; }
  .topbar .pill b { font-size: var(--fs-md); font-weight: 900; }
  .board { display: grid; grid-template-columns: auto auto 1fr; gap: 6px; padding: 8px; border-radius: var(--r-md); background: linear-gradient(#103a66, #0a2247); box-shadow: inset 0 0 0 2px #7fd4ff66; }
  .cell { display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 0 6px; font-size: 11px; font-weight: 800; color: #bfe6ff; }
  .cell i { display: flex; gap: 4px; height: 18px; align-items: center; }
  .cell b { width: 15px; height: 15px; border-radius: 50%; background: #061a36; box-shadow: inset 0 0 0 1.5px #3f77a8; }
  .cell b.on { background: radial-gradient(circle at 35% 30%, #fff, #ff8a3c 45%, #d8480a); box-shadow: 0 0 9px #ff8a3c; }
  .torch b { width: 9px; height: 17px; border-radius: 50% 50% 45% 45% / 70% 70% 30% 30%; }
  .torch b.y.on { background: linear-gradient(#fff6b0, #ffc21f); box-shadow: 0 0 9px #ffc21f; }
  .torch b.g.on { background: linear-gradient(#d6ffe0, #2fdc78); box-shadow: 0 0 9px #2fdc78; }
  .torch b.y:nth-child(3) { margin-right: 5px; }
  .gems b { width: 12px; height: 12px; border-radius: 2px; transform: rotate(45deg) scale(.85); }
  .gems b.on { background: linear-gradient(135deg, #fff, #4fe0ff); box-shadow: 0 0 8px #4fe0ff; }
  .stage { position: relative; flex: 1; min-height: 0; container-type: size; border-radius: var(--r-md); overflow: hidden; background: #061226; box-shadow: var(--lift), 0 0 0 3px #7fd4ff; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .say { position: absolute; left: 8px; right: 8px; top: 8px; margin: 0; text-align: center; color: #fff; font-size: var(--fs-sm); font-weight: 800; text-shadow: 0 0 6px #04122b, 0 1px 3px #04122b, 0 0 12px #04122b; pointer-events: none; }
  .reel { position: absolute; left: 50%; top: 17%; transform: translate(-50%, -50%); min-width: 150px; padding: 8px 18px; text-align: center; border-radius: 16px; background: #0a1c40ee; border: 3px solid #c58cff; color: #fff; font-size: 1.75rem; line-height: 1.3; font-weight: 900; white-space: nowrap; pointer-events: none; }
  .reel.gem { border-color: #5fe6ff; } .reel.torch { border-color: #ffb347; }
  .reel.done:not(.miss) { animation: hit .3s ease-out; background: #fff; color: #17244f; }
  .reel.miss { color: #8fa8c8; }
  @keyframes hit { 40% { transform: translate(-50%, -50%) scale(1.25); } }
  .pop, .banner { position: absolute; left: 50%; display: flex; flex-direction: column; align-items: center; white-space: nowrap; pointer-events: none; text-align: center; }
  .pop { top: 34%; transform: translate(-50%, -50%); animation: pop 1.4s ease-out both; }
  .pop strong { font-size: min(4rem, 15cqw); line-height: 1; font-weight: 900; color: #ffe14a; -webkit-text-stroke: 6px #5a2500; paint-order: stroke fill; }
  .pop span, .banner span { padding: 2px 12px; margin-top: 6px; border-radius: 99px; background: #06162fcc; color: #fff; font-weight: 800; font-size: var(--fs-sm); }
  @keyframes pop { 0% { transform: translate(-50%, 0) scale(.3); opacity: 0; } 18% { transform: translate(-50%, -50%) scale(1.15); opacity: 1; } 28% { transform: translate(-50%, -50%); } 75% { opacity: 1; } 100% { transform: translate(-50%, -90%); opacity: 0; } }
  .upshow { position: absolute; left: 50%; top: 24%; display: flex; flex-direction: column; align-items: center; white-space: nowrap; pointer-events: none; animation: up 1.9s ease-out both; }
  .upshow strong { font-size: min(7rem, 27cqw); line-height: 1; font-weight: 900; font-style: italic; color: #fff; -webkit-text-stroke: 12px #d3156f; paint-order: stroke fill; filter: drop-shadow(0 0 14px #ff7cc0); }
  .upshow span { padding: 3px 14px; margin-top: 8px; border-radius: 99px; background: #06162fdd; color: #fff; font-weight: 800; font-size: var(--fs-sm); }
  @keyframes up { 0% { transform: translate(-50%, 60%) scale(.2); opacity: 0; } 14% { transform: translate(-50%, -50%) scale(1.25); opacity: 1; } 24%, 78% { transform: translate(-50%, -50%); opacity: 1; } 100% { transform: translate(-50%, -190%) scale(.8); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .upshow { animation: none; transform: translate(-50%, -50%); } }
  .banner { top: 84%; transform: translate(-50%, -50%); animation: come .35s ease-out; }
  .banner strong { font-size: min(3rem, 10.5cqw); line-height: 1.15; font-weight: 900; color: #fff; -webkit-text-stroke: 7px #0b6f77; paint-order: stroke fill; }
  @keyframes come { from { transform: translate(-50%, -50%) scale(1.6); opacity: 0; } }
  .rush { position: absolute; left: 10px; top: 36px; display: flex; flex-direction: column; color: #fff; font-weight: 900; pointer-events: none; text-shadow: 0 2px 6px #04122b; }
  .rush strong { font-size: 2.75rem; line-height: 1; color: #a8ffe0; } .rush small { font-size: .45em; margin-left: 2px; }
  .rush span { font-size: var(--fs-lg); color: #ffe14a; }
  .rush em { align-self: flex-start; padding: 0 10px; border-radius: 99px; background: #ff4f9a; font-style: normal; font-size: var(--fs-sm); text-shadow: none; }
  .cover { position: absolute; inset: 0; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--s-3); padding: var(--s-4); text-align: center; background: rgb(6 18 38 / .8); color: #cfe6ff; }
  .cover h2 { font-size: var(--fs-xl); font-weight: 900; color: #fff; }
  .shopping .stage > :global(:not(canvas, .coin-shop)) { visibility: hidden; }
  .controls { display: grid; grid-template-columns: auto auto minmax(0, 1fr); gap: var(--s-2); width: min(100%, 520px); margin: 0 auto; }
  .buy { flex-direction: column; gap: 4px; padding: 0 var(--s-3); background: var(--surface); color: var(--text); font-size: 11px; white-space: nowrap; }
  .buy b { color: #ffd23f; font-size: var(--fs-md); font-variant-numeric: tabular-nums; }
  .btn:disabled { opacity: .5; }
  .bet { display: flex; align-items: center; border-radius: var(--r-pill); background: var(--surface); box-shadow: var(--lift); }
  .bet button { width: 44px; height: 100%; min-height: 60px; border: 0; padding: 0; background: none; color: var(--accent); font: 900 1.5rem/1 var(--font); cursor: pointer; touch-action: none; }
  .bet span { display: flex; flex-direction: column; align-items: center; width: 34px; font-size: 11px; font-weight: 800; color: var(--text-dim); }
  .bet b { font-size: 1.375rem; line-height: 1.1; font-weight: 900; color: var(--text); font-variant-numeric: tabular-nums; }
  .fire { min-height: 64px; padding: 0; font-size: var(--fs-lg); background: #ffd23f; color: #3a1d00; touch-action: none; }
  .fire.busy { filter: saturate(.45) brightness(.75); }
  dialog { margin: auto; width: min(420px, calc(100% - 24px)); max-height: 86dvh; padding: var(--s-4) var(--s-5); border: 2px solid var(--line); border-radius: var(--r-lg); background: var(--surface); color: var(--text); }
  dialog[open] { display: flex; flex-direction: column; gap: var(--s-3); }
  dialog::backdrop { background: rgb(6 18 38 / .75); }
  dialog h2 { text-align: center; font-size: var(--fs-lg); font-weight: 900; }
  .text { overflow-y: auto; touch-action: pan-y; font-size: var(--fs-sm); }
  .text p { margin-bottom: var(--s-2); }
  .text h3 { margin: var(--s-3) 0 2px; font-size: var(--fs-md); font-weight: 900; color: var(--accent); }
  .text b { padding: 0 6px; border-radius: 6px; color: #fff; } .up { background: #d3156f; } .ho { background: #a87a00; } .ru { background: #04926a; }
  .note { color: var(--text-dim); font-size: var(--fs-xs); }
  dialog > .btn { flex: none; align-self: center; }
  @media (orientation: landscape) and (max-height: 560px) {
    .ice { display: grid; grid-template: auto auto 1fr / minmax(0, 1fr) minmax(0, 380px); }
    .stage { grid-area: 1 / 1 / -1 / 2; }
    .topbar, .board, .controls { grid-column: 2; }
    .controls { align-self: end; }
  }
</style>
