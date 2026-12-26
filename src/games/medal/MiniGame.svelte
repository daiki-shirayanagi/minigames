<script>
  // すごろくのミニゲーム。結果は onend({ clear, great, skip }) で返す。great は音が派手になるだけで、ごほうびは変わらない。
  // 遊ばずに放っておいても抽選の列が止まらないよう、どの待ちにも時間切れがある
  import { onMount } from 'svelte';
  import { CAMELS, STAKES, pick } from './story.js';

  // play: 今回の難しさと倍率（story.js の pickPlay）。月の門では null
  let { kind, play, credits, bet, pay, sfx, onend } = $props();

  let left = $state(0), leftMax = $state(1);  // 残り時間（秒）
  let onTimeout = null, ended = $state(false);
  const timers = new Set();
  const later = (ms, f) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
  const wait = (ms) => new Promise((r) => later(ms, r));
  const limit = (sec, f) => { left = leftMax = sec; onTimeout = f; };
  const stopLimit = () => { onTimeout = null; left = 0; };
  let note = $state('');
  let busy = $state(false);
  async function finish(r, text, ms = 1100) {
    if (ended) return;
    ended = true; stopLimit(); note = text;
    if (r.clear) sfx.good(r.great); else if (!r.skip) sfx.bad();
    await wait(ms);
    onend(r);
  }

  // ---------- 水がめ当て ----------
  // play はゲームの途中で変わらない（以下も同じ）
  // svelte-ignore state_referenced_locally
  const jars = [...Array(play?.jars ?? 0).keys()];
  let slots = $state([...jars]);     // slots[かめ] = 今いる場所
  let lifted = $state(null), swapMs = $state(300), cupsReady = $state(false);
  const prize = Math.floor(Math.random() * jars.length);
  async function runCups() {
    swapMs = play.ms;
    await wait(300); lifted = 'prize'; note = 'ここに宝石が入っている…';
    await wait(1100); lifted = null; note = '目で追って！';
    await wait(450);
    for (let i = 0, last = ''; i < play.swaps; i++) {
      let a, b; // 同じ組を続けて入れかえない
      do { a = Math.floor(Math.random() * jars.length); b = Math.floor(Math.random() * jars.length); } while (a >= b || last === `${a}${b}`);
      last = `${a}${b}`;
      [slots[a], slots[b]] = [slots[b], slots[a]];
      sfx.tick();
      await wait(swapMs + 60);
    }
    note = '宝石はどのかめ？'; cupsReady = true;
    limit(play.sec, () => finish({ clear: false }, '時間切れ…'));
  }
  async function choose(c) {
    if (!cupsReady) return;
    cupsReady = false; stopLimit(); lifted = c; sfx.reveal();
    await wait(500);
    if (c !== prize) lifted = 'all';
    finish({ clear: c === prize }, c === prize ? '見やぶった！' : 'こっちだった…');
  }

  // ---------- 月の門 ----------
  let needle = $state(0), tries = $state(2), frozen = $state(false);
  const zone = 0.11, core = 0.035, speed = 3.6; // zone, core: 中心からの幅（全体を 1 とした片側）
  let t0 = 0;
  const needleAt = (t) => 0.5 + 0.48 * Math.sin(((t - t0) / 1000) * speed);
  function runStop() {
    t0 = performance.now(); frozen = false; note = '金色の所で「止める」';
    limit(12, () => finish({ clear: false }, '時間切れ…'));
  }
  async function stopNeedle() {
    if (frozen || ended) return;
    frozen = true; needle = needleAt(performance.now()); stopLimit();
    const d = Math.abs(needle - 0.5);
    if (d <= core) return finish({ clear: true, great: true }, 'ぴったり真ん中！');
    if (d <= zone) return finish({ clear: true }, '門が開いた！');
    if (--tries <= 0) return finish({ clear: false }, '門は開かなかった…');
    sfx.bad(); note = 'おしい！ あと1回';
    await wait(900); runStop();
  }

  // ---------- ランプみがき ----------
  let rubs = $state(0), hits = $state(0); // ゲージの量 / 押した回数
  // svelte-ignore state_referenced_locally
  const rubGoal = play?.goal;
  function runRub() { note = 'ランプを連打！'; limit(play.sec, () => finish({ clear: false }, '精霊はまだねむっている…')); }
  function rub() {
    if (ended) return;
    rubs++; hits++; sfx.tick();
    if (rubs >= rubGoal) finish({ clear: true, great: left > leftMax * 0.5 }, left > leftMax * 0.5 ? 'あっという間に精霊が飛び出した！' : '精霊があらわれた！', 1500);
  }

  // ---------- 賭け ----------
  let stakeN = $state(STAKES[0]), pot = $state(0);
  const canPlay = $derived(credits >= STAKES[0]);
  const skip = () => finish({ clear: false, skip: true }, 'またこんど', 500);
  const waitBet = () => { note = canPlay ? `賭ける枚数を選ぼう${kind === 'cards' ? `（当たるたびに ${play.rate}倍）` : ''}` : 'メダルが足りないので、見ているだけにした'; limit(canPlay ? 25 : 3, skip); };
  function pickStake(n) { stakeN = n; sfx.clink(); }

  // ---------- らくだレース ----------
  // svelte-ignore state_referenced_locally
  const camels = (play?.odds ?? []).map((odds, i) => ({ ...CAMELS[i], odds, w: play.w[i] }));
  let pos = $state(camels.map(() => 0)), myCamel = $state(-1), racing = $state(false);
  async function race(i) {
    if (busy || !bet(stakeN)) return;
    busy = true; stopLimit(); myCamel = i; racing = true; note = `${camels[i].name}、がんばれ！`;
    const win = pick(camels), N = 9;
    for (let s = 1; s <= N; s++) {
      // 途中は抜きつ抜かれつ。最後だけ1着を決めた通りにする
      pos = pos.map((p, k) => (s === N ? (k === win ? 1 : Math.max(p, 0.8 + Math.random() * 0.13)) : Math.max(p, Math.min(0.9, (s / N) * (0.72 + Math.random() * 0.4)))));
      sfx.hop(s);
      await wait(420);
    }
    const ok = win === i, got = ok ? stakeN * camels[i].odds : 0;
    pay(got);
    finish({ clear: ok, great: ok && i === camels.length - 1 }, ok ? `1着！ +${got} 枚` : `1着は${camels[win].name}…`, 1500);
  }

  // ---------- 盗賊のカード ----------
  const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const first = () => play.from + Math.floor(Math.random() * (play.to - play.from + 1));
  const raised = (n) => Math.floor(n * play.rate); // 次に当たった時の枚数
  // svelte-ignore state_referenced_locally
  let card = $state(kind === 'cards' ? first() : 0), next = $state(0), streak = $state(0), asking = $state(false);
  async function guess(high) {
    if (busy) return;
    if (!pot) { if (!bet(stakeN)) return; pot = stakeN; }
    busy = true; asking = false; stopLimit(); note = '…';
    let n; do n = 1 + Math.floor(Math.random() * 13); while (n === card);
    await wait(350); next = n; sfx.reveal();
    await wait(800);
    if (n > card !== high) { pay(0); return finish({ clear: false }, 'カードにきらわれた…'); }
    pot = raised(pot); streak++;
    if (streak >= play.wins) { pay(pot); return finish({ clear: true, great: streak >= 3 }, `${streak}連勝！ +${pot} 枚`, 1500); }
    sfx.hop(streak); note = `当たり！ 今やめれば ${pot} 枚`; asking = true; busy = false;
    limit(15, takePot);
  }
  function again() { asking = false; next = 0; card = first(); note = `成功すれば ${raised(pot)} 枚`; limit(15, takePot); }
  function takePot() { if (ended) return; busy = true; asking = false; pay(pot); finish({ clear: true }, `+${pot} 枚`); }

  onMount(() => {
    ({ cups: runCups, stop: runStop, rub: runRub, race: waitBet, cards: waitBet })[kind]();
    let raf = 0, last = performance.now();
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (kind === 'stop' && !frozen && !ended) needle = needleAt(now);
      if (play?.fade && !ended) rubs = Math.max(0, rubs - play.fade * dt);
      if (onTimeout && (left -= dt) <= 0) { const f = onTimeout; stopLimit(); f(); }
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  });
</script>

<div class="mini" class:tight={kind === 'race' || kind === 'cards'} class:four={camels.length > 3}>
  <div class="time"><i style:transform="scaleX({left / leftMax})"></i></div>
  <p class="note" role="status">{note}</p>

  {#if kind === 'cups'}
    <div class="cups" style:--n={jars.length}>
      {#each jars as c}
        <button class="cup" class:up={lifted === c || lifted === 'all' || (lifted === 'prize' && c === prize)} disabled={!cupsReady}
          style="--at:{slots[c]}; --ms:{swapMs}ms" onclick={() => choose(c)} aria-label="左から{slots[c] + 1}番目の水がめ">
          {#if c === prize && lifted !== null}<span class="ruby">💎</span>{/if}
          <svg viewBox="0 0 60 70"><path d="M20 4h20l-3 10q20 8 20 30q0 22-27 22T3 44q0-22 20-30z" fill="#c4682f" stroke="#ffcf5e" stroke-width="2.5" /><path d="M5 38q25 10 50 0M8 48q22 9 44 0" stroke="#13b5b1" stroke-width="4" fill="none" /></svg>
        </button>
      {/each}
    </div>
  {:else if kind === 'stop'}
    <div class="gate">
      <span class="zone" style:width="{zone * 200}%"></span><span class="core" style:width="{core * 200}%"></span>
      <span class="needle" style:left="{needle * 100}%"></span>
    </div>
    <button class="act" disabled={frozen} onpointerdown={stopNeedle} onclick={stopNeedle}>止める</button>
  {:else if kind === 'rub'}
    <button class="lamp" onpointerdown={rub} onclick={(e) => e.detail === 0 && rub()} aria-label="ランプをみがく">
      {#key hits}
        <svg viewBox="0 0 160 90" class:rubbed={hits > 0}>
          <path d="M34 40q-26-10-26 10t34 14M42 44q38-22 76 0q14-14 34-18q-8 30-38 36q-12 14-34 14T46 62q-10-8-4-18z" fill="#f0be4a" stroke="#8a4f10" stroke-width="3" fill-rule="evenodd" />
          <path d="M60 34q20-16 40 0z" fill="#ff2f55" stroke="#8a4f10" stroke-width="3" /><circle cx="80" cy="20" r="5" fill="#f0be4a" /><path d="M58 78h44l6 8H52z" fill="#f0be4a" stroke="#8a4f10" stroke-width="3" />
        </svg>
      {/key}
      {#if ended && rubs >= rubGoal}<span class="genie">🧞</span>{/if}
    </button>
    <div class="gauge"><i style:transform="scaleX({Math.min(1, rubs / rubGoal)})"></i></div>
  {:else}
    {#if kind === 'race'}
      <div class="race">
        {#each camels as c, i}
          <button class="lane" class:mine={myCamel === i} style="--c:{c.color}" disabled={busy || !canPlay} onclick={() => race(i)}>
            <span class="who">{c.name}<b>×{c.odds}</b></span>
            <span class="course"><span class="runner" class:run={racing && !ended} style:left="{pos[i] * 100}%"><span>🐪</span></span></span>
          </button>
        {/each}
      </div>
    {:else}
      <div class="cards">
        <span class="card">{RANK[card]}</span>
        {#key next}<span class="card" class:back={!next} class:flip={next}>{next ? RANK[next] : '☾'}</span>{/key}
      </div>
      <div class="row">
        {#if asking}
          <button class="act" onclick={takePot}>やめて {pot} 枚もらう</button>
          <button class="act alt" onclick={again}>もう1回（{raised(pot)} 枚）</button>
        {:else}
          <button class="act" disabled={busy || !canPlay} onclick={() => guess(true)}>▲ 上</button>
          <button class="act alt" disabled={busy || !canPlay} onclick={() => guess(false)}>▼ 下</button>
        {/if}
      </div>
    {/if}
    {#if !busy && !pot && !ended}
      <div class="row stakes">
        {#each STAKES as n}<button class:on={stakeN === n} aria-pressed={stakeN === n} disabled={credits < n} onclick={() => pickStake(n)}>🪙{n}</button>{/each}
        <button onclick={skip}>見送る</button>
      </div>
    {/if}
  {/if}
</div>

<style>
  .mini { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 100%; padding: 8px 12px; }
  .tight { gap: 5px; padding: 4px 12px; }
  .tight .act { min-height: 38px; }
  .tight .stakes button { min-height: 34px; }
  .tight .lane { min-height: 34px; }
  .tight .course { height: 28px; }
  /* 横持ちのスマホで、らくだ4頭と賭ける枚数を1画面に収める */
  @media (orientation: landscape) and (max-height: 560px) {
    .four, .four .race { gap: 3px; }
    .tight.four .lane { min-height: 29px; }
    .tight.four .course { height: 25px; }
    .tight.four .stakes button { min-height: 32px; }
  }
  button { font: inherit; color: inherit; border: 0; background: none; cursor: pointer; touch-action: manipulation; }
  button:disabled { cursor: default; }
  button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
  .time { width: 100%; height: 5px; border-radius: 3px; background: #0006; overflow: hidden; }
  .time i, .gauge i { display: block; height: 100%; background: #ffd23f; transform-origin: left; }
  .note { min-height: 1.5em; font-weight: 800; font-size: var(--fs-sm); color: #ffe9a3; text-align: center; }
  .row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .act { min-height: 46px; padding: 0 22px; border-radius: var(--r-pill); background: #f0be4a; color: #3a0d1e; font-weight: 900; box-shadow: 0 4px 0 #8a4f10; }
  .act.alt { background: #13b5b1; color: #062b2b; box-shadow: 0 4px 0 #07605e; }
  .act:active { transform: translateY(3px); box-shadow: none; }
  .act:disabled { opacity: .45; }
  .stakes button { min-height: 40px; padding: 0 12px; border-radius: 12px; background: #14206b; color: #fff; font-weight: 800; font-size: var(--fs-sm); }
  .stakes .on { box-shadow: 0 0 0 3px #ffd23f; }
  .stakes button:disabled { opacity: .35; }

  .cups { --w: min(90px, 310px / var(--n)); position: relative; width: calc(var(--w) * var(--n)); height: 118px; }
  .cup { position: absolute; left: 0; bottom: 0; width: var(--w); height: 92px; padding: 0 calc(var(--w) * .07); transform: translateX(calc(var(--at) * var(--w))); transition: transform var(--ms) ease-in-out; }
  .cup svg { position: relative; width: 100%; height: 100%; transition: transform .3s; }
  .cup.up svg { transform: translateY(-34px) rotate(-8deg); }
  .cup:not(:disabled):hover svg { filter: brightness(1.2); }
  .ruby { position: absolute; left: 0; right: 0; bottom: 2px; font-size: 28px; line-height: 1; text-align: center; }

  .gate { position: relative; width: min(100%, 320px); height: 44px; border-radius: 22px; background: #14206b; box-shadow: inset 0 0 0 3px #c98f2c; overflow: hidden; }
  .gate span { position: absolute; top: 0; bottom: 0; left: 50%; transform: translateX(-50%); }
  .zone { background: #f0be4a; } .core { background: #ff2f55; }
  .gate .needle { width: 6px; background: #fff; box-shadow: 0 0 12px #fff; }

  .lamp { position: relative; width: 190px; height: 108px; touch-action: none; }
  .lamp svg { width: 100%; height: 100%; }
  .rubbed { animation: shake .12s; }
  @keyframes shake { 50% { transform: rotate(-4deg) scale(1.05); filter: brightness(1.4); } }
  .genie { position: absolute; left: 50%; top: -14px; font-size: 72px; line-height: 1; animation: genie .5s cubic-bezier(.2, .9, .3, 1.3) both; }
  @keyframes genie { from { transform: translate(40%, 60px) scale(.1); opacity: 0; } to { transform: translate(-50%, 0); } }
  .gauge { width: min(100%, 260px); height: 14px; border-radius: 7px; background: #14206b; overflow: hidden; box-shadow: 0 0 0 2px #c98f2c; }

  .race { display: flex; flex-direction: column; gap: 6px; width: 100%; max-width: 380px; }
  .lane { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 40px; padding: 0 8px; border-radius: 10px; background: #0005; box-shadow: inset 0 0 0 2px var(--c); }
  .lane.mine { background: color-mix(in srgb, var(--c) 45%, transparent); }
  .who { width: 82px; display: flex; justify-content: space-between; font-weight: 800; font-size: var(--fs-sm); }
  .who b { color: #ffe9a3; }
  .course { position: relative; flex: 1; height: 32px; margin-right: 30px; border-bottom: 2px dashed #fff5; }
  .runner { position: absolute; bottom: 0; font-size: 26px; line-height: 1; transition: left .42s linear; }
  .runner span { display: block; transform: scaleX(-1); }
  .run span { animation: gallop .2s ease-in-out infinite alternate; }
  @keyframes gallop { from { transform: scaleX(-1) rotate(-5deg); } to { transform: scaleX(-1) translateY(-5px) rotate(5deg); } }

  .cards { display: flex; gap: 20px; }
  .card { width: 48px; height: 62px; display: grid; place-items: center; border-radius: 10px; background: #fff7e0; color: #8a0f36; font-size: 26px; font-weight: 900; box-shadow: 0 4px 0 #0005, inset 0 0 0 3px #c98f2c; }
  .card.back { background: #a8125f; color: #ffcf5e; }
  .flip { animation: flip .3s; }
  @keyframes flip { from { transform: scaleX(0); } }
</style>
