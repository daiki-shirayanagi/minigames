<script>
  // 下の台からジュエルが無くなった時の助け。ランプの精が現れ、ルーレットで決まった数のジュエルを届ける
  // 進行は engine.js の updateGift が決め、ここは見せるだけ
  import { GIFTS } from './jewels.js';
  let { gift } = $props(); // phase: call（せりふ）→ spin（ルーレット）→ hit（決定）→ drop（届ける）
  const says = $derived(
    gift.phase === 'call' ? 'ジュエルがな〜い!' : gift.phase === 'spin' ? '何個とどけよう？' : gift.phase === 'hit' ? `${gift.n}個 とどけるよ!` : (gift.left ? `あと${gift.left}個!` : 'さあ、どうぞ!'));
</script>

<div class="gift {gift.phase}" role="status" aria-label="ランプの精 {says}">
  <span class="genie">🧞</span>
  <div class="side">
    <strong class="say">{says}</strong>
    {#if gift.phase !== 'call'}
      <div class="cells">{#each GIFTS as g, i}<span class:at={i === gift.at}>💎<b>{g.n}</b></span>{/each}</div>
    {/if}
  </div>
</div>

<style>
  .gift {
    position: absolute; left: 50%; top: 6px; transform: translateX(-50%); width: min(calc(100% - 12px), 420px); height: min(36cqh, 150px);
    display: flex; align-items: center; gap: 10px; padding: 0 14px 0 10px; overflow: hidden; pointer-events: none;
    border-radius: var(--r-md); border: 3px solid #f0be4a; background: radial-gradient(circle at 18% 60%, #1f8f9a, #1a2a7a 60%, #14104a); box-shadow: 0 0 30px #25e0d0; animation: open .3s cubic-bezier(.2, .9, .3, 1.1);
  }
  @keyframes open { from { transform: translateX(-50%) scale(.3); opacity: 0; } }
  .genie { font-size: min(26cqh, 92px); line-height: 1; animation: float 1.2s ease-in-out infinite alternate; }
  .call .genie { animation: shock .16s linear 6, float 1.2s ease-in-out 1s infinite alternate; }
  @keyframes float { from { transform: translateY(5px); } to { transform: translateY(-5px); } }
  @keyframes shock { 25% { transform: translateX(-6px) rotate(-6deg); } 75% { transform: translateX(6px) rotate(6deg); } }
  .side { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
  .say { position: relative; padding: 6px 12px; border-radius: 14px; background: #fff7e0; color: #6d0f2b; font-size: clamp(17px, 5.2vw, 23px); font-weight: 900; text-align: center; white-space: nowrap; }
  .say::before { content: ''; position: absolute; left: -9px; top: 50%; margin-top: -7px; border: 7px solid transparent; border-right: 10px solid #fff7e0; border-left: 0; }
  .call .say { animation: say .4s cubic-bezier(.2, .9, .3, 1.5); }
  @keyframes say { from { transform: scale(.2); } }
  .cells { display: flex; gap: 6px; }
  .cells span { flex: 1; display: flex; align-items: center; justify-content: center; gap: 2px; height: 38px; border-radius: 10px; background: #14206b; color: #fff; font-size: 15px; }
  .cells b { font-size: 21px; font-weight: 900; }
  .cells .at { background: #ff2f9a; box-shadow: 0 0 0 3px #fff; }
  .hit .at { animation: hit .18s steps(2) infinite; }
  @keyframes hit { 50% { filter: brightness(1.7); } }
</style>
