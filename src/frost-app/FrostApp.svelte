<script>
  // 極寒キャンプ単体版。ゲーム一覧を通さず、いきなりタイトル画面を出す
  import FrostCamp from '../games/FrostCamp.svelte';
  import UpdatePrompt from '../UpdatePrompt.svelte';
  import { portal } from './install.svelte.js';
  // ゲーム一覧（games/index.js）を読み込むと全ゲームが同梱されるので、使う項目だけここに書く
  const game = { id: 'frost-camp', title: '極寒キャンプ', desc: '3Dサバイバル。木を切り、かまどの火を守り、仲間と雪原に村をつくる', color: '#ff8a3a' };
</script>

<FrostCamp {game} />
{#if !portal}<UpdatePrompt hash="" />{/if}
