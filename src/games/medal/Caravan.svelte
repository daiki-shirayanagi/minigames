<script>
  // すごろくの画面。章の始まりの物語（trip.show が intro）か、止まったマスのできごととミニゲーム（game）を見せて、最後に trip.done(結果) を呼ぶ。
  // さいころと、らくだの移動は、台を隠さないように盤面の上の表示（MedalPusher.svelte）で見せる
  import { onMount } from 'svelte';
  import { CHAPTERS, GAMES, LAST, squareLabel } from './story.js';
  import Scene from './Scene.svelte';
  import MiniGame from './MiniGame.svelte';

  let { trip, credits } = $props();
  // 1回の旅の間、trip は変わらない（親が旅ごとに作り直す）
  // svelte-ignore state_referenced_locally
  const { sfx, to, square } = trip;
  // svelte-ignore state_referenced_locally
  const ch = CHAPTERS[trip.chapter], game = GAMES[square.game];

  // svelte-ignore state_referenced_locally
  let phase = $state(trip.show === 'intro' ? 'story' : 'event'); // story / event / game
  let text = $state(''), gem = $state(null), waiting = $state(false);

  // 章が進むごとに、空に星がもどっていく
  const stars = $derived((trip.chapter + (gem ? 1 : 0)) / CHAPTERS.length);

  // マスの位置: 8マスずつ3段。下の段を右へ、真ん中を左へ、上の段を右へ進む
  const COLS = 8;
  const NODES = Array.from({ length: LAST + 1 }, (_, i) => {
    const row = Math.floor(i / COLS), k = i % COLS;
    return { x: 36 + ((row % 2 ? COLS - 1 - k : k) * 288) / (COLS - 1), y: 172 - row * 56 + (k % 2 ? -4 : 4) };
  });
  // 段の終わりは、外側へふくらんで上の段へ折り返す
  const ROAD = NODES.map((n, i) => {
    if (!i) return `M${n.x} ${n.y}`;
    if (i % COLS) return `L${n.x} ${n.y}`;
    const x = n.x > 180 ? 360 : 0;
    return `C${x} ${NODES[i - 1].y} ${x} ${n.y} ${n.x} ${n.y}`;
  }).join(' ');

  let timer = 0, resume = null, dead = false;
  // tap: 画面のタップで先へ進める
  const wait = (ms, tap = false) => new Promise((r) => {
    waiting = tap;
    resume = () => { clearTimeout(timer); resume = null; waiting = false; if (!dead) r(); };
    timer = setTimeout(resume, ms);
  });
  const next = () => { if (waiting) resume?.(); };
  async function tell(pages) {
    phase = 'story';
    for (const p of pages) { text = p; await wait(3000 + p.length * 90, true); }
  }

  async function run() {
    if (phase === 'story') { sfx.reveal(); await tell(ch.intro); return trip.done(); }
    text = square.text; sfx.reveal();
    await wait(6000, true);
    phase = 'game';
  }
  async function onend(r) {
    if (square.goal && r.clear) { gem = ch.gem; sfx.good(true); await tell(ch.outro); }
    trip.done(r);
  }
  onMount(() => { run(); return () => { dead = true; clearTimeout(timer); }; });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="caravan" class:tap={waiting} onclick={next}>
  <header><b>第{trip.chapter + 1}章</b> {ch.title}</header>
  <div class="view" class:tall={phase === 'game' && trip.play?.odds?.length > 3}>
    {#if phase === 'game'}
      <div class="dim"><Scene scene={ch.scene} {stars} /></div>
      <div class="over"><MiniGame kind={square.game} play={trip.play} {credits} bet={trip.bet} pay={trip.pay} {sfx} {onend} /></div>
    {:else if phase === 'story'}
      <Scene scene={ch.scene} {stars} walking={!gem} {gem} />
    {:else}
      <Scene scene={ch.scene} {stars}>
        <path d={ROAD} fill="none" stroke="#3a0d1e" stroke-opacity=".55" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" />
        <path d={ROAD} fill="none" stroke="#ffe9a3" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round" />
        {#each ch.squares as sq, i}
          <g transform="translate({NODES[i].x} {NODES[i].y})">
            <circle r={i === LAST ? 19 : 15} class="node" class:here={i === to} class:game={sq.game} class:push={sq.push} class:goal={sq.goal} />
            <text y="1" text-anchor="middle" dominant-baseline="central" class="lb">{squareLabel(sq)}</text>
          </g>
        {/each}
        <text text-anchor="middle" font-size="32" transform="translate({NODES[to].x} {NODES[to].y - 17}) scale({Math.floor(to / COLS) % 2 ? 1 : -1} 1)">🐪</text>
      </Scene>
    {/if}
  </div>
  <footer>
    {#if phase === 'game'}<strong>{game.name}{#if game.coin}<em>メダルを使う</em>{/if}{#if trip.play?.label}<em class="lv{trip.play.level}">{trip.play.label}</em>{/if}</strong><p>{game.rule}</p>
    {:else}<p class="say" aria-live="polite">{text}</p>
      {#if phase === 'event'}<strong>▶ {game.name}{#if trip.play?.label}<em class="lv{trip.play.level}">{trip.play.label}</em>{/if}</strong>{/if}
    {/if}
    {#if waiting}<button class="next" aria-label="次へ">▼</button>{/if}
  </footer>
</div>

<style>
  .caravan {
    position: absolute; z-index: 1; left: 50%; top: 6px; transform: translateX(-50%); width: min(calc(100% - 12px), 460px); max-height: calc(100% - 12px);
    display: flex; flex-direction: column; overflow: hidden; border-radius: var(--r-md); border: 3px solid #f0be4a;
    background: #2a0d3f; color: #fff; box-shadow: 0 0 30px #000a; animation: open .35s cubic-bezier(.2, .9, .3, 1.1);
  }
  @keyframes open { from { transform: translateX(-50%) scaleY(.05); opacity: 0; } }
  .tap { cursor: pointer; }
  header { padding: 3px 12px; background: linear-gradient(90deg, #a8125f, #4d1033); font-weight: 800; font-size: var(--fs-sm); color: #ffe9a3; }
  em { display: inline-block; white-space: nowrap; margin-left: 8px; padding: 1px 8px; border-radius: 9px; background: #00c45a; color: #04240f; font-style: normal; font-size: 11px; font-weight: 900; }
  .lv1 { background: #8fd3ff; } .lv2 { background: #ffb52e; } .lv3 { background: #ff4d6a; color: #fff; }
  .view { position: relative; flex: 0 1 auto; min-height: 0; aspect-ratio: 360 / 200; overflow: hidden; }
  .tall { aspect-ratio: 360 / 236; } /* らくだ4頭が入る高さ */
  .dim { position: absolute; inset: 0; filter: brightness(.38); }
  .over { position: absolute; inset: 0; }
  footer { position: relative; min-height: 74px; padding: 8px 34px 8px 14px; display: flex; flex-direction: column; justify-content: center; gap: 2px; font-size: var(--fs-sm); line-height: 1.5; }
  footer strong { color: #ffd23f; font-weight: 900; }
  footer p { margin: 0; }
  .say { font-weight: 700; font-size: 15px; }
  .next { position: absolute; right: 6px; bottom: 4px; width: 30px; height: 30px; border: 0; background: none; color: #ffd23f; font-size: 14px; cursor: pointer; animation: nudge .6s ease-in-out infinite alternate; }
  @keyframes nudge { to { transform: translateY(4px); } }

  .node { fill: #14206b; stroke: #f0be4a; stroke-width: 2; }
  .node.game { fill: #0b7f86; } .node.push { fill: #6a2bc0; } .node.goal { fill: #a8125f; stroke-width: 3; }
  .node.here { stroke: #fff; stroke-width: 4; }
  .lb { font-size: 14px; font-weight: 900; fill: #ffe9a3; }
</style>
