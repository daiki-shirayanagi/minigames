<script>
  // コイン購入のメニュー。選んだ後の演出は shop3d.js が canvas に描き、ここではスキップだけ出す
  import { ITEMS, EARN_YEN, EARN_SEC, extra } from './shop.js';

  let { phase, yen, nextMin, buy, close, skip } = $props();
  const SAY = { pay: 'お金を入れています', cup: 'カップを置いています', pour: 'コインがカップにたまっています', lift: 'カップを持って、ゲーム台に向かいます' };
  const say = $derived(SAY[phase] ?? SAY.lift);
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && phase === 'menu') close(); }} />

<div class="coin-shop">
  {#if phase === 'menu'}
    <section aria-label="コインを買う">
      <header>
        <span>所持金 <b>{yen.toLocaleString()}円</b></span>
        <button class="close" onclick={close}>もどる</button>
      </header>
      <div class="items">
        {#each ITEMS as it, i}
          <button class="item" disabled={yen < it.yen} onclick={() => buy(i)}>
            <b>{it.medals.toLocaleString()}<small>枚</small></b>
            <span>{it.yen.toLocaleString()}円{#if extra(it)}<i>{extra(it)}%増量</i>{/if}</span>
          </button>
        {/each}
      </div>
      <p>{EARN_SEC / 60}分遊ぶごとに{EARN_YEN}円もらえます（次まであと{nextMin}分）</p>
    </section>
  {:else}
    <p class="say" role="status">{say}</p>
    {#if phase === 'fade' || phase === 'walk'}<div class="fade"></div>{/if}
    <button class="skip" onclick={skip}>スキップ</button>
  {/if}
</div>

<style>
  .coin-shop { position: absolute; inset: 0; z-index: 3; }
  section {
    position: absolute; left: 50%; bottom: 8px; transform: translateX(-50%); width: min(100% - 16px, 460px); max-height: calc(100% - 16px); overflow: auto;
    display: flex; flex-direction: column; gap: 8px; padding: 10px; touch-action: pan-y;
    border-radius: var(--r-md); border: 3px solid #f0be4a; background: rgba(38, 10, 48, .94);
  }
  header { display: flex; align-items: center; justify-content: space-between; font-size: var(--fs-sm); font-weight: 800; color: #fff; }
  header b { font-size: var(--fs-md); color: #ffe9a3; font-variant-numeric: tabular-nums; }
  button { font: inherit; cursor: pointer; }
  .close, .skip { min-height: 44px; padding: 0 16px; border: 0; border-radius: var(--r-pill); background: rgba(15, 13, 43, .8); color: #fff; font-size: var(--fs-sm); font-weight: 800; }
  .items { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .item {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 54px; padding: 4px 6px;
    border: 0; border-radius: 12px; background: linear-gradient(#ffe07a, #f0b32e); color: #3a0d1e; box-shadow: 0 4px 0 #8a5312;
    transition: transform .08s, box-shadow .08s;
  }
  .item:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .item:active:not(:disabled) { transform: translateY(4px); box-shadow: 0 0 0 #8a5312; }
  .item:disabled { background: #4a3a63; color: #cfc4e4; box-shadow: 0 4px 0 #2b1d42; cursor: default; }
  .item b { font-size: 1.25rem; font-weight: 900; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .item small { font-size: .75em; }
  .item span { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 800; white-space: nowrap; }
  .item i { padding: 0 6px; border-radius: var(--r-pill); background: #b3122f; color: #fff; font-style: normal; font-size: 11px; }
  .item:disabled i { background: #6b5a88; }
  p { margin: 0; text-align: center; color: #e5dcf5; font-size: var(--fs-xs); font-weight: 700; }
  .say { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .skip { position: absolute; right: 8px; top: 8px; }
  /* 販売機から台の画面へ。真っ暗になった時に engine 側が切り替える（shop3d.js の updateLift） */
  .fade { position: absolute; inset: 0; background: #0b0a2a; animation: dip .8s ease-in-out both; pointer-events: none; }
  @keyframes dip { 0%, 100% { opacity: 0; } 40%, 55% { opacity: 1; } }
</style>
