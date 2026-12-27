<script>
  // 子供向けの台の画面（カエル、ピエロ、カラスで共通）。大きなボタン1つで遊ぶ。漢字は少なくする
  import { onMount } from 'svelte';
  import CoinShop from '../medal/CoinShop.svelte';
  import { ITEMS, EARN_YEN } from '../medal/shop.js';
  import { FROGS, FULL } from './kids/frog.js';
  import { COLORS, SET_PAY, PARADE } from './kids/circus.js';
  import { COMBO, COMBO_PAY, CHESTS } from './kids/crow.js';

  let { kind, onback } = $props();
  const TEXT = {
    frog: { name: 'ぱっくんガエル', button: 'おしてためる', hold: 'はなしてとばす', first: 'おしている間、輪が動く。カエルの所ではなそう', color: '#58c24c', ink: '#0d2e14' },
    circus: { name: 'くるくるサーカス', button: 'メダルをおとす', first: 'すき間が下に来る少し前に、ボタンをおそう', color: '#ff5f6e', ink: '#3a0510' },
    crow: { name: 'カラスのカーくん', button: 'メダルをころがす', first: '「カー、カー、パクッ」に合わせて、メダルをころがそう', color: '#ffae3f', ink: '#3a1d00' },
  };
  // svelte-ignore state_referenced_locally
  const T = TEXT[kind];

  let canvas, wrap, api = $state.raw(null), guide, gauge = $state();
  let error = $state(''), shop = $state(null), down = $state(false);
  let s = $state.raw({ medals: 0, yen: 0, next: 30, done: [], combo: 0 });
  let say = $state(T.first), pop = $state.raw(null), popKey = $state(0), banner = $state.raw(null);
  let popT, bannerT;
  function show(title, sub, ms) { banner = { title, sub }; clearTimeout(bannerT); bannerT = setTimeout(() => (banner = null), ms); }
  const EVENT = {
    say(t) {
      say = t.say;
      if (t.n) { pop = t.n; popKey++; clearTimeout(popT); popT = setTimeout(() => (pop = null), 1300); }
      if (t.big) show(t.big, '', 1900);
    },
    earn({ yen }) { show(`+${yen}円`, '30分遊んだごほうび', 2000); },
    bought({ n }) { show(`+${n.toLocaleString()}枚`, '', 1600); },
  };
  onMount(() => {
    let ro, dead = false;
    import('./kids/engine.js').then(({ createKids }) => {
      if (dead) return;
      api = createKids(kind, canvas, {
        update(v) { s = v; }, event(name, d) { EVENT[name]?.(d); },
        shop(p) { shop = p; if (p) { banner = null; api?.machine.cancel(); } },
        power(p) { gauge?.style.setProperty('--p', p); },
      });
      ro = new ResizeObserver(([e]) => api.resize(e.contentRect.width, e.contentRect.height));
      ro.observe(wrap);
      if (new URLSearchParams(location.search).has('debug')) window.__kids = api;
    }).catch((e) => { console.error(e); error = String(e?.message || e); });
    return () => { dead = true; ro?.disconnect(); api?.dispose(); clearTimeout(popT); clearTimeout(bannerT); };
  });

  function press(e) { e.preventDefault(); if (down) return; down = true; api?.machine.press(); if (e.pointerId) e.currentTarget.setPointerCapture?.(e.pointerId); }
  function release() { if (!down) return; down = false; api?.machine.release(); }
  function cancel() { if (!down) return; down = false; api?.machine.cancel(); }
  function onkeydown(e) {
    if (guide?.open || shop || broke || e.target.closest?.('button:not(.go), a')) return;
    if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(e); }
  }
  function onkeyup(e) { if (e.code === 'Space' || e.key === 'Enter') release(); }
  // 飛んでいる最後のメダルの結果が出るまでは、終わりにしない
  const broke = $derived(api && s.medals === 0 && !shop && !api.machine.S.flying() && !api.machine.S.carry);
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
    {#if kind === 'frog'}<div class="gauge" class:on={s.charging} bind:this={gauge} aria-hidden="true"><i></i></div>{/if}
    {#if kind === 'circus'}<div class="marks" role="img" aria-label="そろった色 {s.done.filter(Boolean).length} / 4">{#each COLORS as c, i}<b class:on={s.done[i]} style="--c:{c.hex}">★</b>{/each}</div>{/if}
    {#if kind === 'crow'}<div class="marks" role="img" aria-label="つづけて成功 {s.combo} / {COMBO}">{#each { length: COMBO } as _, i}<b class:on={i < s.combo} style="--c:#ffd23f">●</b>{/each}</div>{/if}
    {#if pop}{#key popKey}<div class="pop">+{pop}</div>{/key}{/if}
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
    <button class="btn buy" disabled={!api || !!shop} onclick={() => api.openShop()} aria-label="コインを買う。所持金 {s.yen}円"><span>コインを買う</span><b>{s.yen.toLocaleString()}円</b></button>
    <button class="btn go" class:down disabled={!api || !!shop || s.medals < 1} onpointerdown={press} onpointerup={release} onpointercancel={cancel} onlostpointercapture={cancel} oncontextmenu={(e) => e.preventDefault()}>{s.charging ? T.hold : T.button}</button>
  </div>

  <dialog bind:this={guide} aria-labelledby="kids-guide" onclick={(e) => e.target === guide && guide.close()}>
    <h2 id="kids-guide">あそびかた</h2>
    <div class="text">
      {#if kind === 'frog'}
        <p>ボタンをおすと、水の上の輪が、手前とおくを行ったり来たりする。はなすと、輪の所へメダルが飛ぶ。</p>
        <p>口があいているカエルに入れば、あたり。おくのカエルほど、たくさんもらえる。</p>
        <ul>{#each FROGS as f}<li><b>{f.name}</b>　1枚で {f.pay}枚。{FULL}枚食べたら +{f.full}枚</li>{/each}</ul>
      {:else if kind === 'circus'}
        <p>回る台のすき間に、上からメダルを落としてさしこむ。入ると1枚もらえる。</p>
        <p>メダルが落ちるまでに台が回るので、すき間が下に来る少し前におすのがコツ。</p>
        <p>おなじ色が3つそろうと +{SET_PAY}枚。4色ぜんぶそろえると、サーカスパレードで +{PARADE}枚。</p>
      {:else}
        <p>カーくんは「カー、カー、パクッ」のリズムで、くちばしをとじる。とじる時に、丸い目じるしの所へメダルが来れば、つかんでくれる。</p>
        <p>つかんだメダルは宝箱へ。中身は{CHESTS.map((c) => c.n).join('、')}枚のどれか。</p>
        <p>{COMBO}回つづけて成功すると、おまけで +{COMBO_PAY}枚。</p>
      {/if}
      <p class="note">※1回にメダルを1枚つかう<br />※上手になるほど、動きが少しずつ速くなる<br />※メダルとお金は、ゲームセンターのどの台でも共通</p>
    </div>
    <button class="btn" onclick={() => guide.close()}>とじる</button>
  </dialog>
</div>

<style>
  .kids { display: flex; flex-direction: column; gap: var(--s-3); flex: 1; min-height: 0; touch-action: none; user-select: none; -webkit-user-select: none; }
  h1 { flex: 1; min-width: 0; font-size: 1.125rem; font-weight: 900; white-space: nowrap; }
  .topbar { gap: var(--s-2); }
  .topbar .pill { min-height: 44px; white-space: nowrap; }
  .topbar .pill b { font-size: var(--fs-md); font-weight: 900; }
  .stage { position: relative; flex: 1; min-height: 0; container-type: size; border-radius: var(--r-lg); overflow: hidden; background: #1c2440; box-shadow: var(--lift), 0 0 0 4px var(--accent); }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .say { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); width: max-content; max-width: calc(100% - 20px); padding: 6px 16px; border-radius: 99px; background: #fffbeeee; color: #3a2a1a; font-size: 13px; line-height: 1.35; font-weight: 900; text-align: center; pointer-events: none; }
  .marks { position: absolute; right: 10px; top: 54px; display: flex; gap: 4px; padding: 3px 10px; border-radius: 99px; background: #1c1430b0; font-size: 1.375rem; line-height: 1.3; pointer-events: none; }
  .marks b { color: #ffffff38; } .marks b.on { color: var(--c); text-shadow: 0 0 10px var(--c); }
  .gauge { position: absolute; right: 12px; bottom: 16px; width: 22px; height: 46%; border-radius: 99px; overflow: hidden; background: #0d2e2ab0; border: 3px solid #fffbee; opacity: .55; pointer-events: none; }
  .gauge.on { opacity: 1; }
  .gauge i { position: absolute; inset: 0; transform: scaleY(var(--p, 0)); transform-origin: bottom; background: linear-gradient(to top, #6fe05a, #ffe14a 55%, #ff5f4a); }
  .pop, .banner { position: absolute; left: 50%; pointer-events: none; white-space: nowrap; text-align: center; }
  .pop { top: 32%; font-size: min(5rem, 20cqw); line-height: 1; font-weight: 900; color: #ffe14a; -webkit-text-stroke: 9px #7a2f00; paint-order: stroke fill; animation: pop 1.3s ease-out both; }
  @keyframes pop { 0% { transform: translate(-50%, 0) scale(.3); opacity: 0; } 18% { transform: translate(-50%, -50%) scale(1.2); opacity: 1; } 28% { transform: translate(-50%, -50%); } 75% { opacity: 1; } 100% { transform: translate(-50%, -90%); opacity: 0; } }
  .banner { top: 16%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; animation: come .35s ease-out; }
  .banner strong { font-size: min(3rem, 10.5cqw); line-height: 1.2; font-weight: 900; color: #fff; -webkit-text-stroke: 8px #d8365f; paint-order: stroke fill; }
  .banner span { padding: 2px 12px; border-radius: 99px; background: #3a1430cc; color: #fff; font-weight: 800; font-size: var(--fs-sm); }
  @keyframes come { from { transform: translateX(-50%) scale(1.6); opacity: 0; } }
  .cover { position: absolute; inset: 0; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--s-3); padding: var(--s-4); text-align: center; background: rgb(20 18 46 / .8); color: #e6e2ff; }
  .cover h2 { font-size: var(--fs-xl); font-weight: 900; color: #fff; }
  .shopping .stage > :global(:not(canvas, .coin-shop)) { visibility: hidden; }
  .controls { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--s-2); width: min(100%, 520px); margin: 0 auto; }
  .buy { flex-direction: column; gap: 4px; padding: 0 var(--s-3); background: var(--surface); color: var(--text); font-size: 11px; white-space: nowrap; }
  .buy b { color: #ffd23f; font-size: var(--fs-md); font-variant-numeric: tabular-nums; }
  .btn:disabled { opacity: .5; }
  .go { min-height: 72px; padding: 0; font-size: 1.375rem; border-radius: 28px; touch-action: none; }
  .go.down { transform: translateY(4px); box-shadow: 0 0 0 var(--bg-deep); filter: brightness(1.12); }
  dialog { margin: auto; width: min(420px, calc(100% - 24px)); max-height: 86dvh; padding: var(--s-4) var(--s-5); border: 3px solid var(--accent); border-radius: var(--r-lg); background: var(--surface); color: var(--text); }
  dialog[open] { display: flex; flex-direction: column; gap: var(--s-3); }
  dialog::backdrop { background: rgb(15 13 43 / .75); }
  dialog h2 { text-align: center; font-size: var(--fs-lg); font-weight: 900; }
  .text { overflow-y: auto; touch-action: pan-y; font-size: var(--fs-md); }
  .text p { margin-bottom: var(--s-3); } .text ul { margin: 0 0 var(--s-3); padding: 0; list-style: none; } .text li { font-size: var(--fs-sm); line-height: 1.8; } .text li b { color: var(--accent); }
  .note { color: var(--text-dim); font-size: var(--fs-xs); }
  dialog > .btn { flex: none; align-self: center; }
  @media (orientation: landscape) and (max-height: 560px) {
    .kids { display: grid; grid-template: auto 1fr / minmax(0, 1fr) minmax(0, 340px); }
    .stage { grid-area: 1 / 1 / -1 / 2; } .topbar, .controls { grid-column: 2; } .controls { align-self: end; }
    .say { top: auto; bottom: 8px; padding: 4px 14px; } .say.frog { left: 10px; transform: none; max-width: 34%; border-radius: 16px; } .marks { top: 8px; }
  }
</style>
