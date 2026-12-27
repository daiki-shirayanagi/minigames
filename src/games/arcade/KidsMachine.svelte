<script>
  // 子供向けの台の画面（カエル、ピエロ、カラスで共通）。大きなボタン1つで遊ぶ。漢字は少なくする
  import { onMount } from 'svelte';
  import CoinShop from '../medal/CoinShop.svelte';
  import { ITEMS, EARN_YEN } from '../medal/shop.js';
  import { loadPhysics } from '../medal/rapier.js';
  import { ODDS } from './kids/bonus.js';
  import { MAX_ODDS, LOAD } from './kids/frog.js';

  let { kind, onback } = $props();
  const TEXT = {
    frog: { name: 'のせてピョン', button: 'たたく', hold: 'はなす！', first: 'メダルを入れてから、赤いパッドをたたこう', color: '#ff5f6e', ink: '#3a0510' },
    circus: { name: 'くるくるサーカス', button: 'メダルを入れる', first: '回る台のスキマに、メダルを落とそう', color: '#ff9a3f', ink: '#3a1500' },
    crow: { name: 'カラスのカーくん', button: 'メダルを入れる', first: 'カーくんに、メダルをくわえさせよう', color: '#ffc02e', ink: '#3a1d00' },
  };
  // svelte-ignore state_referenced_locally
  const T = TEXT[kind];

  let canvas, wrap, api = $state.raw(null), guide, gauge = $state();
  let error = $state(''), shop = $state(null), down = $state(false);
  let s = $state.raw({ medals: 0, yen: 0, next: 30, loaded: 0, calm: true });
  let say = $state(T.first), pop = $state.raw(null), popKey = $state(0), banner = $state.raw(null);
  let popT, bannerT, idleT;
  let idle = $state(false); // メダルが動き終わって、もう出てこない
  function show(title, sub, ms) { banner = { title, sub }; clearTimeout(bannerT); bannerT = setTimeout(() => (banner = null), ms); }
  const EVENT = {
    say(t) {
      if (t.say) say = t.say;
      // 1枚ずつ落ちるメダルは、続けて落ちた分を足して見せる
      if (t.n) { pop = t.add && pop ? pop + t.n : t.n; popKey++; clearTimeout(popT); popT = setTimeout(() => (pop = null), 1300); }
      if (t.big) show(t.big, '', 1900);
    },
    earn({ yen }) { show(`+${yen}円`, '30分遊んだごほうび', 2000); },
    bought({ n }) { show(`+${n.toLocaleString()}枚`, '', 1600); },
  };
  onMount(() => {
    let ro, dead = false;
    Promise.all([import('./kids/engine.js'), kind === 'frog' ? null : loadPhysics()]).then(([{ createKids }, R]) => {
      if (dead) return;
      api = createKids(kind, canvas, {
        update(v) { s = v; }, event(name, d) { EVENT[name]?.(d); },
        shop(p) { shop = p; if (p) { banner = null; api?.machine.cancel(); } },
        power(p) { gauge?.style.setProperty('--p', p); },
      }, R);
      ro = new ResizeObserver(([e]) => api.resize(e.contentRect.width, e.contentRect.height));
      ro.observe(wrap);
      if (new URLSearchParams(location.search).has('debug')) window.__kids = api;
    }).catch((e) => { console.error(e); error = String(e?.message || e); });
    return () => { dead = true; ro?.disconnect(); api?.dispose(); clearTimeout(popT); clearTimeout(bannerT); clearTimeout(idleT); };
  });

  function press(e) { e.preventDefault(); if (down) return; down = true; api?.machine.press(); if (e.pointerId) e.currentTarget.setPointerCapture?.(e.pointerId); }
  function release() { if (!down) return; down = false; api?.machine.release(); }
  function cancel() { if (!down) return; down = false; api?.machine.cancel(); }
  function onkeydown(e) {
    if (guide?.open || shop || broke || e.target.closest?.('button:not(.go), a')) return;
    if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(e); }
  }
  function onkeyup(e) { if (e.code === 'Space' || e.key === 'Enter') release(); }
  // 最後のメダルの結果が出て、台のメダルが落ち終わるまでは、終わりにしない
  const still = $derived(s.medals === 0 && s.calm);
  $effect(() => { clearTimeout(idleT); idle = false; if (still) idleT = setTimeout(() => (idle = true), kind === 'frog' ? 600 : 9000); });
  const broke = $derived(api && still && idle && !shop);
</script>

<svelte:window {onkeydown} {onkeyup} onblur={cancel} />

<div class="kids" class:shopping={shop} style="--accent:{T.color}; --on-accent:{T.ink}">
  <div class="topbar">
    <button class="btn btn--icon" onclick={onback} aria-label="ゲームセンターへ戻る">←</button>
    <h1>{T.name}</h1>
    <span class="pill">🪙 <b>{s.medals.toLocaleString()}</b></span>
    <button class="btn btn--icon" onclick={() => { cancel(); guide.showModal(); }} aria-label="遊び方を見る">📖</button>
  </div>

  <div class="stage" bind:this={wrap}>
    <canvas bind:this={canvas}></canvas>
    {#if !api && !error}<div class="cover"><p>じゅんびしています…</p></div>{/if}
    {#if error}<div class="cover"><p>読み込みに失敗しました<br /><small>{error}</small></p></div>{/if}
    <p class="say {kind}" aria-live="polite">{say}</p>
    {#if kind === 'frog'}<div class="gauge" class:on={s.charging} bind:this={gauge} aria-hidden="true"><i></i>{#if s.last != null}<u style="bottom:{s.last * 100}%"></u>{/if}</div>{/if}
    {#if s.queue}<p class="queue">あと {s.queue}回</p>{/if}
    {#if pop}{#key popKey}<div class="pop" class:small={kind !== 'frog'}>+{pop}</div>{/key}{/if}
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

  <div class="controls {kind}">
    <button class="btn buy" disabled={!api || !!shop} onclick={() => api.openShop()} aria-label="コインを買う。所持金 {s.yen}円"><span>コインを買う</span><b>{s.yen.toLocaleString()}円</b></button>
    {#if kind === 'frog'}<button class="btn put" disabled={!api || !!shop || s.medals < 1 || s.full} onclick={() => api.machine.insert()} aria-label="メダルを入れる。いま {s.loaded}枚"><span>メダルを入れる</span><b aria-hidden="true">{#each { length: LOAD } as _, i}<i class:on={i < s.loaded}></i>{/each}</b></button>{/if}
    <button class="btn go" class:down disabled={!api || !!shop || (kind !== 'frog' && s.medals < 1)} onpointerdown={press} onpointerup={release} onpointercancel={cancel} onlostpointercapture={cancel} oncontextmenu={(e) => e.preventDefault()}>{s.charging ? T.hold : T.button}</button>
  </div>

  <dialog bind:this={guide} aria-labelledby="kids-guide" onclick={(e) => e.target === guide && guide.close()}>
    <h2 id="kids-guide">あそびかた</h2>
    <div class="text">
      {#if kind === 'frog'}
        <p>メダルを入れると、ジャンプ台にのる。その時に、お皿の場所と「のっけたら○枚」の数字が変わる。</p>
        <p>赤いパッドを おしてはなすと、メダルが飛ぶ。長くおすほど遠くへ飛ぶ。右のメーターの白い線は、前にたたいた強さ。</p>
        <p>お皿の上に止まったら、数字の枚数がもらえる。数字は、さいこう{MAX_ODDS}枚。</p>
        <p>メダルは{LOAD}枚まで まとめて飛ばせる。何枚のっても、もらえるのは1回分。</p>
      {:else}
        {#if kind === 'circus'}
          <p>入れたメダルは、レールを通って、ピエロが立つ回る台の手前を転がる。その下にスキマが来て、すとんと落ちると、キックゲーム。</p>
          <p>スキマは4つ。レールの出口にスキマが来る少し前に、メダルを入れよう。</p>
          <p>ピエロがけったボールが止まった数だけ、メダルが台に落ちてくる。</p>
        {:else}
          <p>入れたメダルは、レールを回って「チャンス」の箱へ。カーくんが下りてきた時に、箱のメダルをくわえると、ルーレット。</p>
          <p>止まった数だけ、メダルが台に落ちてくる。2枚いっしょにくわえても、1回分。</p>
        {/if}
        <p>数字は{ODDS.join('、')}のどれか。ハズレはない。</p>
        <p>台のメダルが、手前のまんなかの「ゲット」の口に落ちたら、もらえる。はしの×の口に落ちた分は、もらえない。</p>
      {/if}
      <p class="note">※1回にメダルを1枚つかう<br />※本物のゲーム機を参考にして作ったもので、当たりやすさは このゲームで決めたもの<br />※メダルとお金は、ゲームセンターのどの台でも共通</p>
    </div>
    <button class="btn" onclick={() => guide.close()}>とじる</button>
  </dialog>
</div>

<style>
  .kids { display: flex; flex-direction: column; gap: var(--s-3); flex: 1; min-height: 0; touch-action: none; user-select: none; -webkit-user-select: none; }
  h1 { flex: 1; min-width: 0; font-size: min(1.125rem, 4.4vw); font-weight: 900; white-space: nowrap; }
  .topbar { gap: var(--s-2); }
  .topbar .pill { min-height: 44px; white-space: nowrap; }
  .topbar .pill b { font-size: var(--fs-md); font-weight: 900; }
  .stage { position: relative; flex: 1; min-height: 0; container-type: size; border-radius: var(--r-lg); overflow: hidden; background: #1c2440; box-shadow: var(--lift), 0 0 0 4px var(--accent); }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .say { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); width: max-content; max-width: calc(100% - 20px); padding: 6px 16px; border-radius: 99px; background: #fffbeeee; color: #3a2a1a; font-size: 13px; line-height: 1.35; font-weight: 900; text-align: center; pointer-events: none; }
  .queue { position: absolute; right: 10px; top: 54px; padding: 3px 12px; border-radius: 99px; background: #1c1430c0; color: #ffe14a; font-size: 14px; font-weight: 900; pointer-events: none; }
  .gauge { position: absolute; right: 12px; bottom: 16px; width: 22px; height: 46%; border-radius: 99px; overflow: hidden; background: #0d2e2ab0; border: 3px solid #fffbee; opacity: .55; pointer-events: none; }
  .gauge.on { opacity: 1; }
  .gauge i { position: absolute; inset: 0; transform: scaleY(var(--p, 0)); transform-origin: bottom; background: linear-gradient(to top, #6fe05a, #ffe14a 55%, #ff5f4a); }
  .gauge u { position: absolute; left: 0; right: 0; height: 4px; margin-bottom: -2px; background: #fff; }
  .pop, .banner { position: absolute; left: 50%; pointer-events: none; white-space: nowrap; text-align: center; }
  .pop { top: 32%; font-size: min(5rem, 20cqw); line-height: 1; font-weight: 900; color: #ffe14a; -webkit-text-stroke: 9px #7a2f00; paint-order: stroke fill; animation: pop 1.3s ease-out both; }
  .pop.small { top: auto; bottom: 4%; font-size: 2.75rem; }
  @keyframes pop { 0% { transform: translate(-50%, 0) scale(.3); opacity: 0; } 18% { transform: translate(-50%, -50%) scale(1.2); opacity: 1; } 28% { transform: translate(-50%, -50%); } 75% { opacity: 1; } 100% { transform: translate(-50%, -90%); opacity: 0; } }
  .banner { top: 16%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; animation: come .35s ease-out; }
  .banner strong { font-size: min(3rem, 10.5cqw); line-height: 1.2; font-weight: 900; color: #fff; -webkit-text-stroke: 8px #d8365f; paint-order: stroke fill; }
  .banner span { padding: 2px 12px; border-radius: 99px; background: #3a1430cc; color: #fff; font-weight: 800; font-size: var(--fs-sm); }
  @keyframes come { from { transform: translateX(-50%) scale(1.6); opacity: 0; } }
  .cover { position: absolute; inset: 0; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--s-3); padding: var(--s-4); text-align: center; background: rgb(20 18 46 / .8); color: #e6e2ff; }
  .cover h2 { font-size: var(--fs-xl); font-weight: 900; color: #fff; }
  .shopping .stage > :global(:not(canvas, .coin-shop)) { visibility: hidden; }
  .controls { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--s-2); width: min(100%, 520px); margin: 0 auto; }
  .controls.frog { grid-template-columns: auto auto minmax(0, 1fr); }
  .put { flex-direction: column; gap: 6px; padding: 0 12px; background: #ffd23f; color: #3a1d00; font-size: 13px; font-weight: 900; white-space: nowrap; }
  .put b { display: flex; gap: 4px; } .put i { width: 15px; height: 15px; border-radius: 50%; border: 2.5px solid #a5711a; } .put i.on { background: #fff6c8; box-shadow: inset 0 0 0 2px #f0a92a; }
  @media (max-width: 350px) { .controls.frog .go { font-size: 1.125rem; } .controls.frog .buy { padding: 0 6px; } }
  .buy { flex-direction: column; gap: 4px; padding: 0 var(--s-3); background: var(--surface); color: var(--text); font-size: 11px; white-space: nowrap; }
  .buy b { color: #ffd23f; font-size: var(--fs-md); font-variant-numeric: tabular-nums; }
  .btn:disabled { opacity: .5; }
  .go { min-height: 72px; padding: 0; white-space: nowrap; font-size: 1.375rem; border-radius: 28px; touch-action: none; }
  .go.down { transform: translateY(4px); box-shadow: 0 0 0 var(--bg-deep); filter: brightness(1.12); }
  dialog { margin: auto; width: min(420px, calc(100% - 24px)); max-height: 86dvh; padding: var(--s-4) var(--s-5); border: 3px solid var(--accent); border-radius: var(--r-lg); background: var(--surface); color: var(--text); }
  dialog[open] { display: flex; flex-direction: column; gap: var(--s-3); }
  dialog::backdrop { background: rgb(15 13 43 / .75); }
  dialog h2 { text-align: center; font-size: var(--fs-lg); font-weight: 900; }
  .text { overflow-y: auto; touch-action: pan-y; font-size: var(--fs-md); }
  .text p { margin-bottom: var(--s-3); } 
  .note { color: var(--text-dim); font-size: var(--fs-xs); }
  dialog > .btn { flex: none; align-self: center; }
  @media (orientation: landscape) and (max-height: 560px) {
    .kids { display: grid; grid-template: auto 1fr / minmax(0, 1fr) minmax(0, 340px); }
    .stage { grid-area: 1 / 1 / -1 / 2; } .topbar, .controls { grid-column: 2; } .controls { align-self: end; }
    .say { top: auto; bottom: 8px; padding: 4px 14px; left: 10px; transform: none; max-width: 27%; border-radius: 16px; } .queue { top: 8px; }
  }
</style>
