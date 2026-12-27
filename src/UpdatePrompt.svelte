<script>
  import { pwa, canPrompt, acceptUpdate, dismissUpdate } from './pwa.svelte.js';
  let { hash } = $props();
  // ゲーム中にリロードすると進行が途切れるので、確認は一覧画面とゲームのホーム画面、すぐ始まるゲームの始まる前にだけ出す。
  // ゲーム中は、操作をじゃましない小さなお知らせにする
  // 切り替え中（updating）はリロードされるまで出し続ける
  const show = $derived(pwa.updating || (pwa.needRefresh && canPrompt(hash)));
  const note = $derived(!show && pwa.needRefresh && !pwa.noteOff);
  // 出したままだと画面の上が隠れるので、しばらくしたら小さな札にたたむ（タップでまた開く）
  let small = $state(false);
  $effect(() => {
    if (!note || small) return;
    const t = setTimeout(() => (small = true), 8000);
    return () => clearTimeout(t);
  });
  $effect(() => { if (!note) small = false; });
  const busy = $derived(pwa.updating);
</script>

{#if show}
  <div class="upd-back" role="presentation">
    <div class="upd-box" role="dialog" aria-modal="true" aria-labelledby="upd-title">
      <h2 id="upd-title">新しいバージョンがあります</h2>
      <p>アップデートしますか？<br /><small>セーブデータはそのまま残ります。「あとで」なら今のバージョンのまま遊べます。</small></p>
      <div class="upd-act">
        <button class="btn btn--icon later" onclick={dismissUpdate} disabled={busy}>あとで</button>
        <button class="btn" onclick={acceptUpdate} disabled={busy}>{busy ? '更新中…' : 'アップデート'}</button>
      </div>
    </div>
  </div>
{:else if note && small}
  <button class="upd-chip" onclick={() => (small = false)}>↻ 更新あり</button>
{:else if note}
  <div class="upd-note" role="status">
    <p>新しいバージョンがあります<small>いま更新すると、ゲームを開き直します</small></p>
    <button class="quiet" onclick={() => (pwa.noteOff = true)}>あとで</button>
    <button class="now" onclick={acceptUpdate}>いま更新</button>
  </div>
{/if}

<style>
  .upd-back { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: var(--s-4);
    background: rgb(15 13 43 / .75); }
  .upd-box { width: min(360px, 100%); padding: var(--s-5); border-radius: var(--r-lg); background: var(--surface);
    border: 2px solid var(--line); text-align: center; }
  h2 { font-size: var(--fs-lg); font-weight: 900; }
  p { margin-top: var(--s-3); }
  small { display: inline-block; margin-top: var(--s-2); color: var(--text-dim); font-size: var(--fs-sm); line-height: 1.5; }
  .upd-act { display: flex; gap: var(--s-3); justify-content: center; margin-top: var(--s-5); }
  .upd-note { position: fixed; z-index: 900; top: calc(var(--safe-t) + 72px); left: 50%; transform: translateX(-50%);
    display: flex; align-items: center; gap: var(--s-1); width: max-content; max-width: calc(100vw - var(--s-5)); padding: var(--s-1) var(--s-1) var(--s-1) var(--s-4);
    border-radius: var(--r-md); background: rgb(35 31 85 / .94); border: 1px solid var(--line); color: var(--text); animation: upd-in .3s ease-out; }
  .upd-chip { position: fixed; z-index: 900; top: calc(var(--safe-t) + 72px); left: 50%; transform: translateX(-50%); min-height: 32px; padding: 0 var(--s-3);
    border: 1px solid var(--line); border-radius: var(--r-pill); background: rgb(35 31 85 / .8); color: var(--text); font: 700 var(--fs-xs)/1 var(--font); cursor: pointer; }
  .upd-chip::after { content: ""; position: absolute; inset: -6px; } /* 押せる範囲は44px */
  .upd-note p { margin: 0; font-size: var(--fs-xs); font-weight: 700; line-height: 1.4; }
  .upd-note small { display: block; margin: 0; font-size: 10.5px; font-weight: 500; }
  .upd-note button { flex: none; min-height: 44px; padding: 0 var(--s-3); border: 0; border-radius: var(--r-sm); background: none; color: var(--text-dim);
    font: 700 var(--fs-xs)/1 var(--font); cursor: pointer; }
  .upd-note .now { color: #ffd23f; }
  @keyframes upd-in { from { opacity: 0; transform: translate(-50%, -8px); } }
  @media (prefers-reduced-motion: reduce) { .upd-note { animation: none; } }
  .later { width: auto; padding: 0 var(--s-5); }
</style>
