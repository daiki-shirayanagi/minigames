<script>
  import { pwa, canPrompt, acceptUpdate, dismissUpdate } from './pwa.svelte.js';
  let { hash } = $props();
  // ゲーム中にリロードすると進行が途切れるので、確認は一覧画面かゲームのタイトル画面でだけ出す
  // 切り替え中（updating）はリロードされるまで出し続ける
  const show = $derived(pwa.updating || (pwa.needRefresh && canPrompt(hash)));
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
  .later { width: auto; padding: 0 var(--s-5); }
</style>
