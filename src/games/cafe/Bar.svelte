<script>
  // 営業中の上の帯: もどる・時計・お金・休憩と、いまの目標
  let { S, day, goal, ui, time, p, children } = $props();
  const yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
  const r = $derived(!goal ? 0 : goal.done ? 1 : goal.price ? Math.min(1, goal.coins / goal.price) : goal.n / goal.max);
</script>

<div class="top">
  <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
  <div class="clock">
    <span>{p > 0.7 ? '🌙' : '☀️'} <b>{day}</b>日目 <b class="tm">{time}</b>{@render children?.()}</span>
    <div class="cbar"><i style="transform:scaleX({p})"></i></div>
  </div>
  {#if !S.finale}<span class="coins">🪙 <b>{yen(S.coins)}</b></span>{/if}
  <button class="btn btn--icon pz" aria-label="休憩（P）" onclick={ui.pause}>⏸</button>
</div>
{#if S.finale}
  <div class="goal"><span class="gt">会長と前のマスターに、コーヒーを一杯ずつ</span></div>
{:else if goal}
  <button class="goal" onclick={ui.grow}>
    <span class="gk">目標</span><span class="gt">{goal.text}</span>
    {#if !goal.done}<span class="gp"><i style="transform:scaleX({r})"></i></span><b class:ok={r >= 1}>{goal.price ? yen(goal.price) : `${goal.n}/${goal.max}${goal.unit}`}</b>{/if}
  </button>
{/if}
