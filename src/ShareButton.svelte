<script>
  // 共有ボタン。game を渡すとそのゲーム、渡さなければゲーム集を紹介する
  import { share } from './share.js';
  let { game = undefined, class: cls = '' } = $props();
  let note = $state('');
  let timer;
  async function onclick(e) {
    if (e.detail) e.currentTarget.blur(); // 押したあとのスペースキーはゲームの操作に使う
    clearTimeout(timer);
    note = await share(game);
    if (note) timer = setTimeout(() => (note = ''), 2500);
  }
  $effect(() => () => clearTimeout(timer));
</script>

<button class="btn btn--icon share {cls}" {onclick} aria-label={game ? 'このゲームを共有' : 'ゲーム集を共有'}>
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="4.5" cy="12" r="2.7" /><circle cx="19" cy="6" r="2.7" /><circle cx="19" cy="18" r="2.7" />
    <path d="M7 11l9.5-4M7 13l9.5 4" />
  </svg>
</button>
{#if note}<div class="share-note" role="status">{note}</div>{/if}

<style>
  .share { pointer-events: auto; } /* 3Dゲームの上の帯は、帯そのものが操作を素通しする */
  .share-note {
    position: fixed; left: 50%; bottom: calc(var(--safe-b) + 24px); transform: translateX(-50%); z-index: 100;
    max-width: 90%; padding: 10px 18px; border-radius: var(--r-pill); background: var(--bg-deep); color: #fff;
    font: 700 14px/1.4 var(--font); text-align: center; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; pointer-events: none;
  }
</style>
