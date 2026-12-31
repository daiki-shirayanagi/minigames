<script>
  // メダルがなくなった時の案内（どの台でも共通）。台を開いている時は今日のおこづかいをもう受け取っているので、次は明日
  import { ITEMS, DAILY_YEN } from './shop.js';
  let { yen, open } = $props();
</script>

{#if yen >= ITEMS[0].yen}
  <button class="btn" onclick={open}>おこづかいでコインを足す</button>
{:else}
  <p><b>あした遊びに来ると、{DAILY_YEN}円もらえます</b></p>
{/if}
<p>おこづかい 残り{yen.toLocaleString()}円<br /><small>ゲームの中だけのもので、本物のお金はかかりません</small></p>

<style>
  p { margin: 0; text-wrap: balance; }
</style>
