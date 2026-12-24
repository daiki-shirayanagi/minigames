<script>
  // キャラバンすごろくの画面。物語 → さいころ → 移動 → マスのできごと → ミニゲーム の順に見せて、最後に trip.done(結果) を呼ぶ
  import { onMount } from 'svelte';
  import { CHAPTERS, GAMES, LAST, squareLabel } from './story.js';
  import Scene from './Scene.svelte';
  import MiniGame from './MiniGame.svelte';

  let { trip, credits } = $props();
  // 1回の旅の間、trip は変わらない（親が旅ごとに作り直す）
  // svelte-ignore state_referenced_locally
  const { sfx, from, to, storm, square } = trip;
  // svelte-ignore state_referenced_locally
  const ch = CHAPTERS[trip.chapter], game = GAMES[square.game];

  let phase = $state('roll');       // story / roll / move / event / game
  let text = $state(''), here = $state(from), gem = $state(null), moved = $state(0);
  let face = $state(null), waiting = $state(false), storming = $state(false);

  // 章が進むごとに、空に星がもどっていく
  const stars = $derived((trip.chapter + (gem ? 1 : 0)) / CHAPTERS.length);

  // マスの位置: 下の段を右へ、上の段を左へ進む
  const ROW = (LAST + 1) / 2;
  const NODES = Array.from({ length: LAST + 1 }, (_, i) => {
    const up = i >= ROW, k = up ? LAST - i : i;
    return { x: 28 + (k * 304) / (ROW - 1), y: (up ? 84 : 158) + (k % 2 ? -7 : 5) };
  });
  const ROAD = NODES.map((n, i) => `${i ? (i === ROW ? 'C356 158 356 84 ' : 'L') : 'M'}${n.x} ${n.y}`).join(' ');
  // さいころの面: 1 2 3 1 2 砂嵐。出た目が正面に来る回転
  const FACES = ['1', '2', '3', '1', '2', '🌪️'];
  const TURN = ['', 'rotateY(-90deg)', 'rotateX(-90deg)', '', '', 'rotateY(180deg)'];
  // svelte-ignore state_referenced_locally
  const faceIndex = storm ? 5 : trip.step - 1;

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
    if (trip.intro) { sfx.reveal(); await tell(ch.intro); }
    phase = 'roll'; text = trip.double ? 'さいころを振ろう（メダル2倍）' : 'さいころを振ろう';
    await wait(250);
    for (let i = 0; i < 5; i++) { sfx.tick(); await wait(150); }
    face = faceIndex;
    await wait(450);
    sfx.reveal(); text = storm ? '砂嵐だ！' : `${trip.step} が出た！`;
    await wait(700);
    phase = 'move';
    if (storm) { storming = true; sfx.storm(); }
    while (here !== to) {
      here += Math.sign(to - here); moved++;
      sfx.hop(moved);
      await wait(380);
    }
    storming = false;
    phase = 'event';
    if (storm) { text = from === to ? '町にもどって、嵐がすぎるのを待った' : '砂に流されて、来た道をもどってしまった'; sfx.bad(); await wait(2200, true); return trip.done({}); }
    text = square.text; sfx.reveal();
    if (!game) { await wait(2600, true); return trip.done({}); }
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
  <header><b>第{trip.chapter + 1}章</b> {ch.title}{#if trip.double}<em>メダル2倍</em>{/if}</header>
  <div class="view">
    {#if phase === 'game'}
      <div class="dim"><Scene scene={ch.scene} {stars} /></div>
      <div class="over"><MiniGame kind={square.game} hard={!!square.goal} {credits} bet={trip.bet} pay={trip.pay} {sfx} {onend} /></div>
    {:else if phase === 'story'}
      <Scene scene={ch.scene} {stars} walking={!gem} {gem} />
    {:else}
      <Scene scene={ch.scene} {stars}>
        <path d={ROAD} fill="none" stroke="#3a0d1e" stroke-opacity=".55" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" />
        <path d={ROAD} fill="none" stroke="#ffe9a3" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round" />
        {#each ch.squares as sq, i}
          <g transform="translate({NODES[i].x} {NODES[i].y})">
            <circle r={i === LAST ? 19 : 15} class="node" class:here={i === here} class:game={sq.game} class:push={sq.push} class:goal={sq.goal} />
            <text y="1" text-anchor="middle" dominant-baseline="central" class="lb">{squareLabel(sq)}</text>
          </g>
        {/each}
        <g class="camel" style:transform="translate({NODES[here].x}px, {NODES[here].y - 17}px)">
          {#key moved}<g class:hop={moved > 0}><text text-anchor="middle" font-size="32" transform="scale({here >= ROW ? 1 : -1} 1)">🐪</text></g>{/key}
        </g>
      </Scene>
      {#if storming}<div class="sand"></div>{/if}
      {#if phase === 'roll'}
        <div class="dicebox"><div class="dice" class:rolling={face === null} style:transform={face === null ? null : TURN[face]}>
          {#each FACES as f, i}<span class="f{i}">{f}</span>{/each}
        </div></div>
      {/if}
    {/if}
  </div>
  <footer>
    {#if phase === 'game'}<strong>{game.name}{#if game.coin}<em>メダルを使う</em>{/if}</strong><p>{game.rule}</p>
    {:else}<p class="say" aria-live="polite">{text}</p>
      {#if phase === 'event' && game}<strong>▶ {game.name}</strong>{/if}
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
  em { margin-left: 8px; padding: 1px 8px; border-radius: 9px; background: #00c45a; color: #04240f; font-style: normal; font-size: 11px; font-weight: 900; }
  .view { position: relative; flex: 0 1 auto; min-height: 0; aspect-ratio: 360 / 200; overflow: hidden; }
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
  .camel { transition: transform .34s ease-in-out; }
  .hop { animation: hop .34s ease-out; }
  @keyframes hop { 50% { transform: translateY(-20px); } }
  .sand { position: absolute; inset: 0; background: repeating-linear-gradient(100deg, #e6a54e00 0 30px, #e6a54ecc 60px, #c9743f88 80px, #e6a54e00 120px); background-size: 240px 100%; animation: sand .5s linear infinite; }
  @keyframes sand { to { background-position-x: -240px; } }

  .dicebox { position: absolute; inset: 0; display: grid; place-items: center; perspective: 420px; background: #0005; }
  .dice { position: relative; width: 74px; height: 74px; transform-style: preserve-3d; transition: transform .45s cubic-bezier(.2, .8, .3, 1.2); }
  .rolling { animation: tumble .5s linear infinite; }
  @keyframes tumble { from { transform: rotateX(0) rotateY(0) translateY(-6px); } 50% { transform: rotateX(180deg) rotateY(120deg) translateY(6px); } to { transform: rotateX(360deg) rotateY(360deg) translateY(-6px); } }
  .dice span { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 14px; background: linear-gradient(135deg, #fff7e0, #ffd98a); border: 3px solid #c98f2c; color: #a8125f; font-size: 42px; font-weight: 900; }
  .f0 { transform: translateZ(35px); } .f1 { transform: rotateY(90deg) translateZ(35px); } .f2 { transform: rotateX(90deg) translateZ(35px); }
  .f3 { transform: rotateX(-90deg) translateZ(35px); } .f4 { transform: rotateY(-90deg) translateZ(35px); } .f5 { transform: rotateY(180deg) translateZ(35px); }
</style>
