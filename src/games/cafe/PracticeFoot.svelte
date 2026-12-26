<script>
  // 練習中の下のボタン
  let { ui, book, bookLabel } = $props();
  const P = ui.practice;
</script>

<button class="btn recbtn pfoot" onclick={P.again}>🔄 やり直す</button>
<button class="btn recbtn pfoot" aria-pressed={P.guide} onclick={P.toggle}>👆 お手本 {P.guide ? 'オン' : 'オフ'}</button>
<button class="btn recbtn pfoot" onclick={book}>📖 {bookLabel}</button>
