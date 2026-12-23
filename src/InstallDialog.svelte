<script>
  // インストールの案内。ブラウザのインストール画面を出せるときはボタン、出せないとき（iPhone など）は手順を出す。
  // ゲーム一覧と極寒キャンプのタイトル画面で共通。
  import { install, platform, promptInstall } from './frost-app/install.svelte.js';
  let { name, onclose } = $props();
  async function go() { await promptInstall(); onclose(); }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="back" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="box" role="dialog" aria-modal="true" aria-labelledby="inst-title">
    <h2 id="inst-title">📲 {name}をインストール</h2>
    {#if install.prompt}
      <button class="btn" onclick={go}>インストール</button>
    {:else if platform === 'inapp'}
      <p>メニューから <b>Safari や Chrome</b> で<br />開きなおすとインストールできます</p>
    {:else}
      <ol>
        {#if platform === 'ios'}
          <li><span>ブラウザの<b>共有ボタン <svg class="share" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M8 10H5v11h14V10h-3" /></svg></b> をおす<small>画面の下か上のバー。なければ「…」の中</small></span></li>
          <li><span><b>「ホーム画面に追加」</b>をえらぶ</span></li>
          <li><span>右上の<b>「追加」</b>をおす</span></li>
        {:else if platform === 'android'}
          <li><span>ブラウザの<b>メニュー ⋮</b> をおす</span></li>
          <li><span><b>「ホーム画面に追加」</b>か<b>「アプリをインストール」</b>をえらぶ</span></li>
        {:else if platform === 'mac-safari'}
          <li><span>メニューバーの<b>「ファイル」</b>をおす</span></li>
          <li><span><b>「Dock に追加」</b>をえらぶ</span></li>
        {:else}
          <li><span><b>Chrome か Edge</b> でこのページを開く</span></li>
          <li><span>アドレスバー右はしの<b>インストール</b>のマークをおす</span></li>
        {/if}
      </ol>
    {/if}
    <button class="btn btn--icon close" onclick={onclose}>とじる</button>
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; z-index: 900; display: grid; place-items: center; padding: var(--s-4); background: rgb(15 13 43 / .75); }
  .box { width: min(340px, 100%); max-height: 100%; overflow-y: auto; padding: var(--s-5); border-radius: var(--r-lg); background: var(--surface); color: var(--text);
    border: 2px solid var(--line); text-align: center; display: grid; gap: var(--s-4); justify-items: center; }
  h2 { font-size: 1.125rem; font-weight: 900; line-height: 1.4; }
  p { line-height: 1.7; }
  ol { list-style: none; counter-reset: n; margin: 0; padding: 0; display: grid; gap: var(--s-4); text-align: left; justify-self: stretch; }
  li { counter-increment: n; display: grid; grid-template-columns: 28px 1fr; gap: var(--s-3); line-height: 1.5; }
  li::before { content: counter(n); display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%;
    background: var(--accent); color: var(--on-accent); font-weight: 900; font-size: var(--fs-sm); }
  small { display: block; color: var(--text-dim); font-size: var(--fs-xs); }
  .share { width: 1.25em; height: 1.25em; vertical-align: -.25em; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .close { width: auto; padding: 0 var(--s-5); background: var(--surface-2); }
</style>
