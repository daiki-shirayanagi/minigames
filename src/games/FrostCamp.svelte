<script>
  import ShareButton from '../ShareButton.svelte';
  import { onMount } from 'svelte';
  import { createGame, SAVE_KEY, ICON, UNLOCK } from './frost/engine.js';
  import { pwa } from '../pwa.svelte.js';
  import Summary from './frost/Summary.svelte';
  import StoryScene from './frost/StoryScene.svelte';
  import DebugPanel from './frost/DebugPanel.svelte';
  import { install, portal, isIOS, promptInstall, FROST_URL } from '../frost-app/install.svelte.js';
  import { COPYRIGHT, unofficial } from '../copyright.js';
  const ORDER = ['wood', 'coal', 'meat', 'iron', 'crystal', 'obsidian', 'gear', 'star'];
  const NAME = { wood: '薪', coal: '石炭', meat: '肉', iron: '鉄鉱石', crystal: '氷晶', obsidian: '黒曜石', gear: '歯車', star: '星のかけら' };

  let { game } = $props();

  let root, canvas, labelsEl, mapEl = $state(null);
  let engine;
  const ui = $state({
    toast: '', day: 1, best: 1, night: false, fuel: 0, lit: false, flv: 1, warmth: 100, hp: 5, hpMax: 5,
    bag: 0, cap: 8, carry: {}, canUnload: false, pop: 2, beds: 2, quest: '', qprog: '', qn: 1, qmax: 1, temp: -22, blizz: '', cold: 0, aurora: 0,
    stock: { wood: 0, coal: 0, meat: 0, iron: 0, crystal: 0, obsidian: 0, gear: 0, star: 0 }, spring: false, sled: false, sledOff: false, riding: false, dogs: 0, meat: 0, hungry: false, workers: 0, hit: 0, faint: 0, questDone: 0, area: '', ch: 1, qlabel: '', chapter: null,
    talk: null, scene: null, cine: false, credits: null, // 節目の章の物語アニメ { k, n } / 点火の場面中 / エンドロール
    summaryOpen: false, // クリア後のプレイの記録（エンドロールの最後と 📜 ボタンで開く）
    lost: null, // 倒れたとき { k, why, items[{icon,n}], dogs, pets[icon], wisps } → 「背中の荷物を失った」表示
    ally: null, // 仲間（第3章〜）{ n, max, lv, lvMax, dmg, inVillage, train{icon,t,hint,cur,need,unit,lock,on} }
    decoForce: null, // 飾りのマスが出たとき、選ぶまでゲームを止めて出すダイアログ { pad, pop, opts }
    memo: [], // 残り資材メモ（新しい順、最大3件）[{ id, name, left[{icon,n}] }]
    wishPick: null, wish: '', // 星の泉でお祈り中に出す願いの選択肢 [{id,icon,name,desc}] / 効いている願いのアイコン
    decoFree: [], // クリア後に好きな場所へ置ける飾り（選ばなかった物。村にいるときだけ）[{ id, icon, name, st: ''|'wip'|'done' }]
    place: null, // 置く場所を選んでいる飾り { id, icon, name, wip }
    deco: null, // 飾りのマスに立っているとき { pad, cur, opts[{id,icon,name,desc}], cost }
  });
  let started = $state(false);
  let hasSave = $state(false);
  let resetArm = $state(false);
  let joyUI = $state(null); // { ox, oy, kx, ky, gx, gy }
  let bagOpen = $state(false); // リュックの中身パネル
  let allyOpen = $state(false); // 仲間と修行のパネル
  let memoOpen = $state(false); // 残り資材メモのパネル
  let freeOpen = $state(false); // クリア後に置く飾りを選ぶパネル
  $effect(() => { if (!ui.decoFree.length) freeOpen = false; }); // 村を出たら閉じる
  function toggleFree() { engine.endPlaceDeco(); freeOpen = !freeOpen; bagOpen = false; allyOpen = false; memoOpen = false; }
  function pickFree(id) { freeOpen = false; engine.placeDeco(id); }
  let mapBig = $state(false); // ミニマップの拡大表示
  // バランス調整用のデバッグ画面（隠し: タイトルの 🔥 か、遊んでいるときの「◯日目」を 1.5 秒長押し）
  let dbgOpen = $state(false);
  function longPress(node) {
    let t = null;
    const cancel = () => { clearTimeout(t); t = null; };
    const down = (e) => { e.stopPropagation(); cancel(); t = setTimeout(() => { t = null; dbgOpen = true; }, 1500); };
    node.addEventListener('pointerdown', down);
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) node.addEventListener(ev, cancel);
    node.addEventListener('contextmenu', (e) => e.preventDefault());
    return { destroy: () => { cancel(); node.removeEventListener('pointerdown', down); } };
  }
  let decoRe = $state(''); // 「選びなおす」で選ぶ画面をひらいた飾りのマス（閉じれば今の飾りのまま）
  $effect(() => { if (decoRe && ui.deco?.pad !== decoRe) decoRe = ''; }); // マスから離れたら閉じる
  $effect(() => { if (!ui.memo.length) memoOpen = false; }); // メモが空になったら閉じる
  const decoShow = $derived(!!ui.deco && (!ui.deco.cur || decoRe === ui.deco.pad));
  function pickDeco(id) { if (id !== ui.deco.cur) engine.pickDeco(ui.deco.pad, id); decoRe = ''; }
  // 表に出す資材：解放済みのもの＋（まだでも）手元・置き場にあるもの
  const invRows = $derived(ORDER.filter((t) => ui.ch >= UNLOCK[t] || ui.carry[t] > 0 || ui.stock[t] > 0)
    .map((t) => { const c = ui.carry[t] || 0, s = ui.stock[t] || 0; return { t, c, s, sum: c + s }; }));
  // メモの表に出す資材（どれかのメモで足りないもの）
  const memoRows = $derived(ORDER.filter((t) => ui.memo.some((m) => m.left[t] > 0)));
  function bagKey(e) {
    if (!started || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (ui.decoForce && ['1', '2', '3'].includes(k)) { const o = ui.decoForce.opts[+k - 1]; if (o) engine.pickDeco(ui.decoForce.pad, o.id); e.preventDefault(); return; }
    if (ui.wishPick && ['1', '2', '3'].includes(k)) { const o = ui.wishPick[+k - 1]; if (o) engine.pickWish(o.id); e.preventDefault(); return; }
    if (decoShow && ['1', '2', '3'].includes(k)) { const o = ui.deco.opts[+k - 1]; if (o) pickDeco(o.id); e.preventDefault(); return; }
    if (decoShow && ui.deco.cur && k === 'escape') { decoRe = ''; e.preventDefault(); return; }
    if (freeOpen && +k >= 1 && +k <= ui.decoFree.length) { pickFree(ui.decoFree[+k - 1].id); e.preventDefault(); return; }
    if (ui.place && k === 'escape') { engine.endPlaceDeco(); e.preventDefault(); return; }
    if (k === 'b' && ui.decoFree.length) { toggleFree(); e.preventDefault(); return; }
    if (k === 'escape' && freeOpen) { freeOpen = false; e.preventDefault(); return; }
    if (k === 'e' || k === 'i') { bagOpen = !bagOpen; freeOpen = false; allyOpen = false; memoOpen = false; e.preventDefault(); }
    else if (k === 't' && ui.ally) { allyOpen = !allyOpen; freeOpen = false; bagOpen = false; memoOpen = false; e.preventDefault(); }
    else if (k === 'n' && ui.memo.length) { memoOpen = !memoOpen; freeOpen = false; bagOpen = false; allyOpen = false; e.preventDefault(); }
    else if (k === 'escape' && memoOpen) { memoOpen = false; e.preventDefault(); }
    else if (k === 'escape' && allyOpen) { allyOpen = false; e.preventDefault(); }
    else if (k === 'm' && ui.ch >= 2) { mapBig = !mapBig; e.preventDefault(); }
    else if (k === 'escape' && mapBig) { mapBig = false; e.preventDefault(); }
    else if (k === 'escape' && bagOpen) { bagOpen = false; e.preventDefault(); }
  }

  const make = () => { engine = createGame({ canvas, root, labelsEl, ui, map: () => mapEl }); window.__frost = engine; };

  onMount(() => {
    try { hasSave = !!localStorage.getItem(SAVE_KEY); } catch {}
    make();
    return () => { pwa.atGameTitle = false; engine?.destroy(); };
  });

  // タイトル画面（つづきから）にいる間はアップデートの確認を出してよい
  $effect(() => { pwa.atGameTitle = !started; });

  // 単体版（frost.html / itch.io 版）のタイトル画面の「ホーム画面に追加」
  // prompt: ブラウザのインストール画面を出す / link: itch.io 版から github.io 版へ / guide: 手順を案内（iPhone など）
  const instMode = $derived(!install.frostOnly || install.installed ? ''
    : portal ? 'link' : install.prompt ? 'prompt' : 'guide');
  let instGuide = $state(false);
  async function onInstall() { if (!(await promptInstall())) instGuide = true; }

  function start(reset) {
    if (reset) { engine.destroy(true); make(); }
    engine.start();
    started = true;
  }

  // ---- 仮想スティック（画面のどこでもドラッグ） ----
  let jid = null, tapAt = null; // tapAt = 押した位置と時刻（ほとんど動かさずに離したらタップ）
  const R = 56;
  function pdown(e) {
    engine?.audio.unlock();
    if (!started || jid !== null || ui.cine) return;
    jid = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const g = root.getBoundingClientRect(); // 大きな画面ではゲーム画面が中央に寄るので、その左上からの位置で描く
    joyUI = { ox: e.clientX, oy: e.clientY, kx: 0, ky: 0, gx: g.left, gy: g.top };
    tapAt = { x: e.clientX, y: e.clientY, t: performance.now() };
  }
  function pmove(e) {
    if (e.pointerId !== jid || !joyUI) return;
    if (tapAt && Math.hypot(e.clientX - tapAt.x, e.clientY - tapAt.y) > 10) tapAt = null;
    let dx = e.clientX - joyUI.ox, dy = e.clientY - joyUI.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      // 指についていく（離れすぎたら基点を引っぱる）
      joyUI.ox += (dx / d) * (d - R); joyUI.oy += (dy / d) * (d - R);
      dx = (dx / d) * R; dy = (dy / d) * R;
    }
    joyUI.kx = dx; joyUI.ky = dy;
    const m = Math.hypot(dx, dy) / R;
    const k = m < 0.12 ? 0 : 1; // 少しでも倒せば全速（広告ゲームらしい軽さ）
    engine.setJoy(k * dx / (Math.hypot(dx, dy) || 1), k * dy / (Math.hypot(dx, dy) || 1));
  }
  function pup(e) {
    if (e.pointerId !== jid) return;
    jid = null; joyUI = null; engine.setJoy(0, 0);
    // タップ: 飾りで遊ぶ／飾りの外でやめる
    if (tapAt && e.type === 'pointerup' && performance.now() - tapAt.t < 450) {
      const r = root.getBoundingClientRect();
      engine.tap(e.clientX - r.left, e.clientY - r.top);
    }
    tapAt = null;
  }

  // 被弾・気絶の画面フラッシュ
  let hitFx = $state(false), faintFx = $state(false), doneFx = $state(false);
  let lastHit = 0, lastFaint = 0, lastDone = 0;
  $effect(() => {
    if (ui.hit !== lastHit) { lastHit = ui.hit; hitFx = false; requestAnimationFrame(() => (hitFx = true)); }
  });
  $effect(() => {
    if (ui.faint !== lastFaint) { lastFaint = ui.faint; faintFx = false; requestAnimationFrame(() => (faintFx = true)); }
  });
  $effect(() => {
    if (ui.questDone !== lastDone) { lastDone = ui.questDone; doneFx = false; requestAnimationFrame(() => (doneFx = true)); }
  });

  // 章が変わるときのタイトル演出（約5秒、操作はさまたげない）
  let chFx = $state(null), chTimer;
  let lastCh = 0;
  $effect(() => {
    const c = ui.chapter;
    if (!c || c.k === lastCh) return;
    lastCh = c.k; chFx = null; clearTimeout(chTimer);
    requestAnimationFrame(() => { chFx = { ...c }; chTimer = setTimeout(() => (chFx = null), 5600); });
  });
  // 倒れたとき: 何を失ったかを約4秒出す
  let lostFx = $state(null), lostTimer, lastLost = 0;
  $effect(() => {
    const l = ui.lost;
    if (!l || l.k === lastLost) return;
    lastLost = l.k; clearTimeout(lostTimer);
    lostFx = { ...l }; lostTimer = setTimeout(() => (lostFx = null), 4200);
  });
  const KANJI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  const CONF = Array.from({ length: 36 }, (_, i) => ({
    x: (i * 37) % 100, d: (i * 0.13) % 1.4, s: 0.8 + ((i * 7) % 5) * 0.15, c: ['#ffd24a', '#ff6a8a', '#7cf0ff', '#9dff7a', '#ffa04a', '#c89bff'][i % 6], r: (i * 53) % 360,
  }));

  // エンドロール: 下から流れて、流れきったら（またはスキップで）「おしまい」
  let rollDone = $state(false);
  $effect(() => { if (ui.credits) rollDone = false; });

  const hearts = $derived(Array.from({ length: ui.hpMax }, (_, i) => i < ui.hp));
</script>

<svelte:window onkeydown={bagKey} />

<div class="game" bind:this={root} style="--accent:{game.color}"
  onpointerdown={pdown} onpointermove={pmove} onpointerup={pup} onpointercancel={pup}
  oncontextmenu={(e) => e.preventDefault()}>
  <canvas bind:this={canvas}></canvas>
  <div class="labels" class:hide={ui.cine} bind:this={labelsEl}></div>

  <div class="frost" style="opacity:{ui.cold}"></div>
  {#if ui.aurora > 0}<div class="aurora" style="opacity:{ui.aurora}"><i></i><i></i></div>{/if}
  {#if ui.blizz === 'on'}<div class="blizz"></div>{/if}
  <div class="hitfx" class:go={hitFx} onanimationend={() => (hitFx = false)}></div>
  <div class="faintfx" class:go={faintFx} onanimationend={() => (faintFx = false)}></div>

  {#if chFx}
    {#key chFx.k}
      <div class="chfx" class:spring={chFx.n > 10}>
        <div class="chdim"></div>
        <div class="chflash"></div>
        <div class="chrays"></div>
        <div class="chbar top"></div><div class="chbar bot"></div>
        {#each CONF as p}<i class="conf" style="left:{p.x}%;background:{p.c};animation-delay:{p.d}s;--s:{p.s};--r:{p.r}deg"></i>{/each}
        <div class="chbox">
          {#if chFx.clear}<div class="chclear">🏆 クリア！</div>{/if}
          <div class="chicon">{chFx.icon}</div>
          <div class="chnum">{chFx.n > 10 ? 'ENDING' : `第${KANJI[chFx.n]}章`}</div>
          <div class="chname">{#each [...chFx.name] as ch, i}<span style="animation-delay:{1.15 + i * 0.07}s">{ch}</span>{/each}</div>
        </div>
      </div>
    {/key}
  {/if}

  {#if lostFx && !chFx}
    {#key lostFx.k}
      <div class="lostfx">
        <div class="lostbox">
          <div class="lostwhy">{lostFx.why}</div>
          {#if lostFx.items.length}
            <div class="losttitle">🎒 背中の荷物を失った…</div>
            <div class="lostitems">{#each lostFx.items as it, i}<span style="animation-delay:{0.5 + i * 0.12}s">{it.icon}<b>×{it.n}</b></span>{/each}</div>
          {:else}
            <div class="losttitle empty">🎒 荷物は空だったので、なにも失わなかった</div>
          {/if}
          {#if lostFx.folk}<div class="lostdog">🙍 連れていた人は元の場所へ戻った</div>{/if}
          {#if lostFx.dogs}<div class="lostdog">🐕 犬は元の場所へ帰った</div>{/if}
          {#if lostFx.pets?.length}<div class="lostdog">{lostFx.pets.join('')} 動物は元の場所へ帰った</div>{/if}
          {#if lostFx.wisps}<div class="lostdog">✨×{lostFx.wisps} 灯のかけらは塔へ戻った</div>{/if}
        </div>
      </div>
    {/key}
  {/if}

  {#if ui.scene && !chFx}
    {#if ui.scene.chain}<div class="scback"></div>{/if}
    {#key ui.scene.k}<StoryScene n={ui.scene.n} onclose={() => engine.closeScene()} />{/key}
  {/if}

  {#if ui.cine}<div class="cinebar top"></div><div class="cinebar bot"></div>{/if}

  {#if ui.talk}
    <!-- 冬の王の場面の文字。タップで次へ -->
    <div class="talk" role="presentation" onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); engine.talkNext(); }}>
      {#key ui.talk.k}{#if ui.talk.text}<p>{ui.talk.text}</p>{/if}{/key}
    </div>
  {/if}

  {#if ui.credits}
    {#key ui.credits.k}
      <div class="credits" role="dialog" aria-label="エンドロール" onpointerdown={(e) => e.stopPropagation()}>
        {#if !rollDone}
          <div class="roll" onanimationend={() => (rollDone = true)}>
            <div class="rtitle">🔥 極寒キャンプ 🌸</div>
            {#each ui.credits.sections as sec}
              <section>
                {#if sec.h}<h3>{sec.h}</h3>{/if}
                {#each sec.rows as r}<p>{r}</p>{/each}
              </section>
            {/each}
            <div class="rthanks">遊んでくれて、ありがとう</div>
            <div class="rcopy">{COPYRIGHT}</div>
          </div>
          <button class="btn skip" onclick={() => (rollDone = true)}>スキップ ▶▶</button>
        {:else}
          <div class="fin">
            <div class="finw">おしまい</div>
            <button class="btn go" onclick={() => engine.endCredits()}>旅のまとめを見る</button>
          </div>
        {/if}
      </div>
    {/key}
  {/if}

  {#if started && !ui.cine}
    <div class="hud">
      <div class="row">
        {#if !install.frostOnly}<a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る" onpointerdown={(e) => e.stopPropagation()}>←</a>{/if}
        <span class="pill daypill" use:longPress>{ui.night ? '🌙' : '☀️'}<b>{ui.day}</b>日目{#if ui.wish}<span class="wishmark">{ui.wish}</span>{/if}</span>
        <span class="pill">👥<b>{ui.pop}</b>/{ui.beds}</span>
        <span class="pill" class:warmtemp={ui.temp > 0}>🌡️<b>{ui.temp}</b>℃</span>
        {#if ui.area}<span class="pill area">{ui.area}</span>{/if}
      </div>
      <div class="bars">
        <div class="bar fuel" class:out={!ui.lit}>
          <span class="ic">🔥</span>
          <span class="lv">Lv{ui.flv}</span>
          <div class="track"><div class="fill" style="width:{ui.fuel}%"></div></div>
          {#if !ui.lit}<span class="warn">消えた!</span>{/if}
        </div>
        <div class="bar body" class:low={ui.warmth < 30}>
          <span class="ic">🧍</span>
          <div class="track"><div class="fill" style="width:{ui.warmth}%"></div></div>
          <span class="hearts">{#each hearts as h}<i class:off={!h}>♥</i>{/each}</span>
        </div>
      </div>
      <div class="quest" class:pop={doneFx} onanimationend={() => (doneFx = false)}>
        <span class="qn">{ui.qlabel}</span>
        <span class="qt">{ui.quest}</span>
        {#if ui.qprog}<b class="qp">{ui.qprog}</b>{/if}
      </div>
      {#if ui.blizz}<div class="alert" class:on={ui.blizz === 'on'}>{ui.blizz === 'on' ? '🌨️ 寒波 — 燃料と体温に注意' : '⚠️ 寒波接近'}</div>{/if}
      {#if ui.toast && !chFx}<div class="toast">{ui.toast}</div>{/if}
    </div>

    <div class="bottom" class:withmap={ui.ch >= 2}>
      {#if bagOpen}
        <div class="bagpanel" id="frost-bag" role="dialog" aria-label="資材の数" onpointerdown={(e) => e.stopPropagation()}>
          <table class="inv">
            <thead><tr><th class="nm"></th><th aria-label="リュック">🎒</th><th aria-label="資材置き場">📦</th><th class="tot" aria-label="合計"></th></tr></thead>
            <tbody>
              {#each invRows as r (r.t)}
                <tr class:zero={!r.sum}>
                  <th class="nm" title={NAME[r.t]} aria-label={NAME[r.t]}><span class="bi">{ICON[r.t]}</span></th>
                  <td class:z={!r.c}>{r.c}</td><td class:z={!r.s}>{r.s}</td><td class="tot" class:z={!r.sum}>{r.sum}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
      <button class="pill bag bagbtn" class:open={bagOpen} aria-expanded={bagOpen} aria-controls="frost-bag" aria-label="資材の数を見る（E）" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => { bagOpen = !bagOpen; freeOpen = false; allyOpen = false; memoOpen = false; if (e.detail) e.currentTarget.blur(); }}>🎒<kbd class="hk">E</kbd></button>
      {#if ui.ally}
        {@const a = ui.ally}
        {#if allyOpen}
          <div class="bagpanel allypanel" id="frost-ally" role="dialog" aria-label="仲間と修行" onpointerdown={(e) => e.stopPropagation()}>
            <div class="ah">🤝 <b>{a.n}/{a.max}</b><span class="alv">💪 Lv{a.lv}</span></div>
            {#if a.train}
              <div class="atrain" class:on={a.train.on}>
                <div class="att">{a.train.icon} {a.train.t}</div>
                {#if a.train.lock}
                  <small>🔒 第{a.train.lock}章</small>
                {:else}
                  <div class="abar"><i style="width:{Math.min(100, (a.train.cur / a.train.need) * 100)}%"></i></div>
                  <small><b>{a.train.cur}/{a.train.need}{a.train.unit}</b></small>
                {/if}
              </div>
            {:else}
              <div class="atrain"><div class="att">💪 修行おわり！</div></div>
            {/if}
            <div class="abtns">
              <button class="btn dropbtn" class:hint={a.hint && a.inVillage} disabled={!a.inVillage || a.n >= a.max} onclick={() => engine.callAllies()}>{a.inVillage ? (a.n >= a.max ? '満員' : '🙋 呼ぶ') : '🙋 村で呼べる'}</button>
              {#if a.n}<button class="btn dropbtn" onclick={() => engine.dismissAllies()}>🏠 帰す</button>{/if}
            </div>
          </div>
        {/if}
        <button class="pill bag bagbtn allybtn" class:open={allyOpen} class:on={a.train?.on} class:hint={a.hint && !allyOpen} aria-expanded={allyOpen} aria-controls="frost-ally" aria-label="仲間と修行（T）" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => { allyOpen = !allyOpen; freeOpen = false; bagOpen = false; memoOpen = false; if (e.detail) e.currentTarget.blur(); }}>🤝<b>{a.n}</b><span class="amax">/{a.max}</span><kbd class="hk">T</kbd></button>
      {/if}
      {#if ui.decoFree.length}
        <button class="pill bag bagbtn" class:open={freeOpen || ui.place} aria-expanded={freeOpen} aria-controls="frost-free" aria-label="飾りを置く（B）" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => { toggleFree(); if (e.detail) e.currentTarget.blur(); }}>🎀<kbd class="hk">B</kbd></button>
      {/if}
      {#if ui.memo.length}
        {#if memoOpen}
          <div class="bagpanel memopanel" id="frost-memo" role="dialog" aria-label="残り資材メモ" onpointerdown={(e) => e.stopPropagation()}>
            <table class="inv">
              <thead><tr><th class="nm"></th>{#each ui.memo as m (m.id)}<th class="mh"><span class="mi">{m.icon}</span><small>{m.name}</small></th>{/each}</tr></thead>
              <tbody>
                {#each memoRows as t (t)}
                  <tr>
                    <th class="nm" title={NAME[t]} aria-label={NAME[t]}><span class="bi">{ICON[t]}</span></th>
                    {#each ui.memo as m (m.id)}<td class:z={!m.left[t]}>{m.left[t] || 0}</td>{/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
        <button class="pill bag bagbtn" class:open={memoOpen} aria-expanded={memoOpen} aria-controls="frost-memo" aria-label="残り資材メモ（N）" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => { memoOpen = !memoOpen; freeOpen = false; bagOpen = false; allyOpen = false; if (e.detail) e.currentTarget.blur(); }}>📝<kbd class="hk">N</kbd></button>
      {/if}
      {#if ui.deco?.cur && !decoShow}
        {@const o = ui.deco.opts.find((x) => x.id === ui.deco.cur)}
        <button class="btn dropbtn" onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); decoRe = ui.deco.pad; }}>🔄 {o?.icon} 選びなおす</button>
      {/if}
      {#if ui.canUnload}
        <button class="btn dropbtn" onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); engine.dropAll(); }}>降ろす<kbd class="hk">Space</kbd></button>
      {/if}
    </div>
    {#if ui.wishPick}
      <div class="decopick" role="dialog" aria-label="願い事を選ぶ" onpointerdown={(e) => e.stopPropagation()}>
        <div class="dh">🌠 願い事は？</div>
        <div class="dopts">
          {#each ui.wishPick as o, i (o.id)}
            <button class="dopt" onclick={() => engine.pickWish(o.id)}>
              <span class="di">{o.icon}</span><b>{o.name}</b><small>{o.desc}</small><kbd>{i + 1}</kbd>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if decoShow}
      <div class="decopick" role="dialog" aria-label="置く飾りを選ぶ" onpointerdown={(e) => e.stopPropagation()}>
        <div class="dh">🎀 どれを置く？</div>
        {#if ui.deco.cur}<button class="dclose" aria-label="閉じる（今の飾りのまま）" onclick={() => (decoRe = '')}>✕</button>{/if}
        <div class="dopts">
          {#each ui.deco.opts as o, i (o.id)}
            <button class="dopt" class:cur={o.id === ui.deco.cur} onclick={() => pickDeco(o.id)}>
              <span class="di">{o.icon}</span><b>{o.name}</b><small>{o.desc}</small><kbd>{i + 1}</kbd>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if freeOpen}
      <div class="decopick" id="frost-free" role="dialog" aria-label="置く飾りを選ぶ" onpointerdown={(e) => e.stopPropagation()}>
        <div class="dh">🎀 どれを置く？</div>
        <button class="dclose" aria-label="閉じる" onclick={() => (freeOpen = false)}>✕</button>
        <div class="dopts">
          {#each ui.decoFree as o, i (o.id)}
            <button class="dopt" onclick={() => pickFree(o.id)}>
              <span class="di">{o.icon}</span><b>{o.name}</b>{#if o.st}<small>{o.st === 'done' ? '✓ 動かす' : '🔨 建設中'}</small>{/if}<kbd>{i + 1}</kbd>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if ui.place}
      <div class="placebar" role="status" onpointerdown={(e) => e.stopPropagation()}>
        <span>{ui.place.icon} 置くマスをタップ</span>
        {#if ui.place.wip}<button class="btn dropbtn" onclick={() => engine.removeDeco()}>片づける</button>{/if}
        <button class="btn dropbtn" onclick={() => engine.endPlaceDeco()}>やめる</button>
      </div>
    {/if}
    {#if ui.spring}
      <button class="btn recbtn" aria-label="プレイの記録を見る" onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); ui.summaryOpen = true; }}>📜 記録</button>
    {/if}
    {#if ui.sled}
      <!-- 動く場所に置くと誤タップしやすいので、ミニマップの真上・右端に固定 -->
      <!-- 乗っている間の犬と肉は、左下の列を2行にしないよう犬ぞりボタンの左に出す -->
      {#if ui.riding}
        <span class="pill sledpill" class:nomap={ui.ch < 2} class:low={ui.meat <= 5}>🐕×<b>{ui.dogs}</b> 🍖<b>{ui.meat}</b></span>
      {/if}
      <button class="btn sledbtn" class:off={ui.sledOff} class:nomap={ui.ch < 2} onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); engine.toggleSled(); }}>🛷 {ui.sledOff ? 'オフ' : 'オン'}</button>
    {/if}
    {#if ui.ch >= 2}
      {#if mapBig}
        <div class="mapback" role="presentation" onpointerdown={(e) => { e.stopPropagation(); mapBig = false; }}></div>
        <button class="mapclose" aria-label="地図を閉じる（Esc）" onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); mapBig = false; }}>✕</button>
      {/if}
      <canvas class="minimap" class:big={mapBig} bind:this={mapEl} role="button" tabindex="-1" aria-label={mapBig ? '地図を閉じる' : '地図を拡大する（M）'}
        onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); mapBig = !mapBig; }}></canvas>
      {#if !mapBig}<kbd class="hk maphk">M</kbd>{/if}
    {/if}
  {/if}

  {#if started && ui.decoForce && !chFx}
    <div class="decoback" role="presentation" onpointerdown={(e) => { e.stopPropagation(); e.preventDefault(); }}>
      <div class="decopick force" role="dialog" aria-modal="true" aria-label="ごほうびの飾りを選ぶ">
        <div class="dt">🎉 住人が{ui.decoForce.pop}人になった！</div>
        <div class="dh">村に置く飾りを選ぼう</div>
        <div class="dopts">
          {#each ui.decoForce.opts as o, i (o.id)}
            <button class="dopt" onclick={() => engine.pickDeco(ui.decoForce.pad, o.id)}>
              <span class="di">{o.icon}</span><b>{o.name}</b><small>{o.desc}</small><kbd>{i + 1}</kbd>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  {#if started && ui.summaryOpen}
    <Summary {engine} onclose={() => (ui.summaryOpen = false)} />
  {/if}

  {#if dbgOpen}
    <DebugPanel {engine} onclose={() => (dbgOpen = false)} />
  {/if}

  {#if joyUI}
    <div class="joy" style="left:{joyUI.ox - joyUI.gx}px;top:{joyUI.oy - joyUI.gy}px">
      <div class="knob" style="transform:translate({joyUI.kx}px,{joyUI.ky}px)"></div>
    </div>
  {/if}

  {#if !started}
    <div class="title">
      {#if !install.frostOnly}<a class="btn btn--icon back tl" href="#/" aria-label="一覧へ戻る">←</a>{/if}
      <ShareButton {game} class="tshare" />
      <div class="logo">
        <div class="flame" use:longPress>🔥</div>
        <h1>極寒キャンプ</h1>
        <p>吹雪の荒野で、かまどの火を守りぬけ</p>
      </div>
      <div class="menu">
        {#if hasSave}
          <button class="btn go" onclick={() => start(false)}>つづきから</button>
          <button class="btn sub" class:danger={resetArm} onclick={() => { if (resetArm) start(true); else { resetArm = true; setTimeout(() => (resetArm = false), 3000); } }}>{resetArm ? 'もう一度押すとセーブを消して最初から' : 'はじめから'}</button>
        {:else}
          <button class="btn go" onclick={() => start(false)}>はじめる</button>
        {/if}
      </div>
      <ul class="how">
        <li>🕹️ ドラッグ（キーボードは WASD）で移動</li>
        <li>🪓 木や岩のそばに行くと自動で集める</li>
      </ul>
      <small class="copy">{COPYRIGHT}</small>
      {#if unofficial}
        <a class="inst" href={FROST_URL} target="_blank" rel="noopener">公式版はこちら</a>
      {:else if instMode === 'link'}
        <a class="inst" href={FROST_URL} target="_blank" rel="noopener">📲 アプリ版をホーム画面に追加</a>
      {:else if instMode}
        <button class="inst" onclick={onInstall}>📲 ホーム画面に追加</button>
      {/if}
      {#if instGuide}
        <div class="instback" role="presentation" onclick={() => (instGuide = false)}>
          <div class="instbox" role="dialog" aria-modal="true" aria-label="ホーム画面に追加">
            <b>📲 ホーム画面に追加</b>
            {#if isIOS}
              <p>Safari の <span class="key">共有 ⬆︎</span> から<br />「ホーム画面に追加」</p>
            {:else}
              <p>ブラウザの <span class="key">⋮</span> メニューから<br />「アプリをインストール」<br />または「ホーム画面に追加」</p>
            {/if}
            <button class="btn sub" onclick={() => (instGuide = false)}>とじる</button>
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .game {
    position: fixed; inset: 0; z-index: 10; background: #d3e1ee; overflow: hidden;
    touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .labels.hide :global(.lbl:not(.cheer)) { visibility: hidden; }
  .labels :global(.lbl.cheer) { background: #fff; color: #d0306a; border-radius: 12px; padding: 4px 10px; font-size: 13px; box-shadow: 0 3px 0 rgba(15, 13, 43, .3); }

  /* ---- 3D上のラベル ---- */
  .labels :global(.lbl) {
    position: absolute; left: 0; top: 0; pointer-events: none; white-space: nowrap; will-change: transform;
    font: 800 12px/1.2 var(--font); color: #fff; text-align: center;
  }
  .labels :global(.lbl.pad) {
    background: rgba(15, 13, 43, .78); border-radius: 10px; padding: 4px 8px 5px;
    box-shadow: 0 3px 0 rgba(15, 13, 43, .35); transition: background .15s;
  }
  .labels :global(.lbl.pad.on) { background: rgba(30, 120, 70, .9); }
  .labels :global(.lbl.pad b) { display: block; font-size: 11px; color: #ffe9a8; }
  .labels :global(.lbl.pad .cost) { display: flex; gap: 6px; justify-content: center; font-size: 13px; margin-top: 1px; }
  .labels :global(.lbl.pad .cost .ok) { color: #7cf0a0; }
  .labels :global(.lbl.pile) { background: rgba(255, 255, 255, .85); color: #2a2440; border-radius: 8px; padding: 2px 7px; font-size: 13px; }
  .labels :global(.lbl.play) { background: #fff; color: #d0306a; font-weight: 700; border-radius: 12px; padding: 3px 9px; animation: playhint 1.4s ease-in-out infinite; }
  @keyframes playhint { 50% { box-shadow: 0 0 0 5px rgba(255, 255, 255, .35); } }
  .labels :global(.lbl.boss) {
    background: rgba(60, 10, 25, .85); border-radius: 10px; padding: 4px 9px 6px; font-size: 12px; color: #fff;
  }
  .labels :global(.lbl.boss i) { display: block; width: 90px; height: 6px; margin-top: 3px; background: rgba(255, 255, 255, .2); border-radius: 9px; overflow: hidden; }
  .labels :global(.lbl.boss s) { display: block; height: 100%; background: #ff3b5c; text-decoration: none; }
  .labels :global(.lbl.bubble) {
    background: #fff; color: #2a2440; border-radius: 12px; padding: 4px 9px; font-size: 12px;
    animation: bob 1s ease-in-out infinite alternate;
  }
  @keyframes bob { to { margin-top: -6px; } }

  /* ---- 画面効果 ---- */
  .frost {
    position: absolute; inset: 0; pointer-events: none; transition: opacity .4s;
    background: radial-gradient(ellipse at center, rgba(200, 230, 255, 0) 45%, rgba(200, 230, 255, .55) 75%, rgba(235, 248, 255, .95) 100%);
  }
  /* オーロラ: 画面の上の端（北の空）に揺れる光のカーテン。下へは薄く消えて、画面のじゃまをしない */
  .aurora {
    position: absolute; left: -10%; right: -10%; top: 0; height: calc(var(--caph, 1vh) * 34); pointer-events: none; transition: opacity 1s; mix-blend-mode: screen;
    -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 10%, #000 42%, transparent 100%);
    mask-image: linear-gradient(to bottom, transparent 0, #000 10%, #000 42%, transparent 100%);
  }
  .aurora i {
    position: absolute; inset: 0;
    background:
      repeating-linear-gradient(90deg, rgba(110, 255, 200, 0) 0 10px, rgba(120, 255, 205, .75) 16px, rgba(110, 255, 200, 0) 26px 34px),
      linear-gradient(to bottom, rgba(160, 120, 255, .0) 0, rgba(170, 120, 255, .6) 18%, rgba(90, 255, 190, .75) 42%, rgba(90, 255, 190, 0) 90%);
    transform-origin: 50% 0; animation: aurwave 7s ease-in-out infinite alternate;
  }
  .aurora i + i { opacity: .7; animation-duration: 11s; animation-direction: alternate-reverse; filter: hue-rotate(40deg); top: calc(var(--caph, 1vh) * 3); }
  @keyframes aurwave {
    0% { transform: skewX(-12deg) scaleY(.85); background-position: 0 0, 0 0; }
    50% { transform: skewX(8deg) scaleY(1.05); }
    100% { transform: skewX(-4deg) scaleY(.9); background-position: 160px 0, 0 0; }
  }
  .blizz {
    position: absolute; inset: 0; pointer-events: none;
    background: repeating-linear-gradient(100deg, rgba(255, 255, 255, .0) 0 18px, rgba(255, 255, 255, .12) 18px 20px);
    animation: wind .35s linear infinite;
  }
  @keyframes wind { to { background-position: 60px 0; } }
  .hitfx, .faintfx { position: absolute; inset: 0; pointer-events: none; opacity: 0; }
  .hitfx { background: radial-gradient(ellipse at center, rgba(255, 0, 0, 0) 50%, rgba(255, 40, 60, .55)); }
  .hitfx.go { animation: flash .35s ease-out; }
  .faintfx { background: #fff; }
  .faintfx.go { animation: flash 1.2s ease-out; }
  @keyframes flash { from { opacity: 1; } to { opacity: 0; } }

  /* ---- 章の演出 ---- */

  /* ---- 点火の場面の黒帯とエンドロール ---- */
  .cinebar { position: absolute; left: 0; right: 0; height: calc(var(--caph, 1vh) * 11); background: #000; z-index: 4; pointer-events: none; animation: barin 1.2s ease-out; }
  .cinebar.top { top: 0; } .cinebar.bot { bottom: 0; }
  @keyframes barin { from { height: 0; } }
  .talk { position: absolute; inset: 0; z-index: 6; cursor: pointer; }
  .talk p {
    position: absolute; left: 0; right: 0; bottom: calc(11vh + 14px); margin: 0; padding: 0 20px; text-align: center; color: #fff;
    font: 800 clamp(17px, 4.8vw, 25px)/1.55 var(--font); letter-spacing: .05em; text-wrap: balance; word-break: keep-all; overflow-wrap: anywhere;
    text-shadow: 0 2px 4px rgba(10, 16, 40, .95), 0 0 16px rgba(10, 16, 40, .9); animation: talkin .5s ease-out both;
  }
  /* 縦長の画面では下の黒帯の中に出す（白い雪の上でも読めるように） */
  @media (orientation: portrait) { .talk p { bottom: 0; height: calc(var(--caph, 1vh) * 11); display: flex; align-items: center; justify-content: center; line-height: 1.4; } }
  @keyframes talkin { from { opacity: 0; transform: translateY(8px); } }
  .scback { position: absolute; inset: 0; z-index: 11; background: #0b0a22; } /* 続けて出る場面の切りかわりで、うしろの村を見せない */
  .credits {
    position: absolute; inset: 0; z-index: 8; overflow: hidden; color: #fff; text-align: center;
    background: linear-gradient(rgba(8, 6, 24, .92), rgba(8, 6, 24, .55) 30%, rgba(8, 6, 24, .55) 70%, rgba(8, 6, 24, .92));
    animation: credin 2s ease-out;
  }
  @keyframes credin { from { opacity: 0; } }
  .roll { position: absolute; left: 0; right: 0; top: 100%; padding: 0 16px; animation: roll 52s linear forwards; }
  @keyframes roll { to { transform: translateY(calc(-100% - var(--caph, 1vh) * 100 / var(--ui, 1))); } }
  .rtitle { font: 900 30px/1.3 var(--font); margin-bottom: 40px; text-shadow: 0 0 18px rgba(255, 200, 120, .8); }
  .roll section { margin: 0 auto 44px; max-width: 520px; }
  .roll h3 { font: 900 13px/1 var(--font); letter-spacing: .3em; color: #ffd27a; margin: 0 0 14px; }
  .roll p { margin: 0 0 9px; font: 700 15px/1.5 var(--font); }
  .rthanks { font: 900 18px/1.5 var(--font); margin-top: 60px; color: #ffd3e2; }
  .rcopy { margin-top: 40px; font-size: 12px; color: #cfe0ff; opacity: .8; }
  .skip { position: absolute; right: calc(var(--safe-r) + 12px); bottom: calc(var(--safe-b) + 12px); min-height: 34px; padding: 0 14px; font-size: 13px; background: rgba(255, 255, 255, .2); color: #fff; }
  .fin { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px; animation: credin 1.6s ease-out; }
  .finw { font: 900 40px/1 var(--font); letter-spacing: .25em; text-shadow: 0 0 24px rgba(255, 190, 210, .9); }

  .lostfx { position: absolute; inset: 0; pointer-events: none; z-index: 5; display: flex; align-items: center; justify-content: center; animation: lostout 4.2s linear forwards; }
  @keyframes lostout { 0% { opacity: 0; } 6%, 85% { opacity: 1; } 100% { opacity: 0; } }
  .lostbox { background: rgba(15, 13, 43, .88); color: #fff; border-radius: 18px; padding: 16px 22px; text-align: center; max-width: min(calc(var(--capw, 1vw) * 88 / var(--ui, 1)), 420px); box-shadow: 0 8px 30px rgba(0, 0, 0, .35); animation: lostin .45s cubic-bezier(.2, 1.4, .4, 1); }
  @keyframes lostin { from { transform: scale(.8) translateY(10px); } }
  .lostwhy { font-size: 13px; font-weight: 700; opacity: .85; }
  .losttitle { margin-top: 8px; font-size: 18px; font-weight: 900; color: #ffb4b4; }
  .losttitle.empty { font-size: 14px; color: #cfe3ff; }
  .lostitems { margin-top: 10px; display: flex; flex-wrap: wrap; gap: 8px 14px; justify-content: center; font-size: 26px; }
  .lostitems span { display: inline-flex; align-items: baseline; gap: 2px; animation: lostdrop .9s ease-in both; }
  .lostitems b { font-size: 15px; }
  @keyframes lostdrop { 0% { opacity: 1; transform: none; } 60% { opacity: 1; } 100% { opacity: .35; transform: translateY(8px); filter: grayscale(1); } }
  .lostdog { margin-top: 10px; font-size: 13px; font-weight: 700; color: #ffe2a8; }
  .chfx { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 5; animation: chout 5.6s linear forwards; }
  @keyframes chout { 0%, 88% { opacity: 1; } 100% { opacity: 0; } }
  .chdim { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 45%, rgba(11, 10, 34, .55), rgba(11, 10, 34, .15) 70%); animation: rise .5s ease-out both; }
  .chflash { position: absolute; inset: 0; background: #fff; animation: chflash .9s ease-out forwards; }
  @keyframes chflash { 0% { opacity: .95; } 100% { opacity: 0; } }
  .chrays {
    position: absolute; left: 50%; top: 45%; width: 260vmax; height: 260vmax; margin: -130vmax 0 0 -130vmax;
    background: repeating-conic-gradient(from 0deg, rgba(255, 220, 140, .32) 0 6deg, rgba(255, 220, 140, 0) 6deg 15deg);
    -webkit-mask: radial-gradient(circle, #000 0, #000 8%, transparent 36%); mask: radial-gradient(circle, #000 0, #000 8%, transparent 36%);
    animation: chrays 5.6s linear forwards, chraysin .6s ease-out;
  }
  .spring .chrays { background: repeating-conic-gradient(from 0deg, rgba(255, 180, 210, .38) 0 6deg, rgba(255, 180, 210, 0) 6deg 15deg); }
  @keyframes chrays { to { transform: rotate(80deg); } }
  @keyframes chraysin { from { transform: scale(.2); opacity: 0; } }
  .chbar { position: absolute; left: 0; right: 0; height: calc(var(--caph, 1vh) * 11); background: #0b0a22; animation: chbar 5.6s cubic-bezier(.2, .8, .2, 1) forwards; }
  .chbar.top { top: 0; transform-origin: top; }
  .chbar.bot { bottom: 0; transform-origin: bottom; }
  @keyframes chbar { 0% { transform: scaleY(0); } 8%, 86% { transform: scaleY(1); } 100% { transform: scaleY(0); } }
  .conf {
    position: absolute; top: -20px; width: 9px; height: 14px; border-radius: 2px; opacity: 0;
    animation: conf 3.4s cubic-bezier(.3, .6, .5, 1) forwards; transform: rotate(var(--r)) scale(var(--s));
  }
  @keyframes conf {
    0% { opacity: 1; transform: translate(0, 0) rotate(var(--r)) scale(var(--s)); }
    100% { opacity: 0; transform: translate(30px, calc(var(--caph, 1vh) * 105)) rotate(calc(var(--r) + 720deg)) scale(var(--s)); }
  }
  .chbox {
    position: absolute; left: 50%; top: 45%; transform: translate(-50%, -50%); width: min(calc(var(--capw, 1vw) * 92 / var(--ui, 1)), 560px);
    display: flex; flex-direction: column; align-items: center; gap: 6px; color: #fff; text-align: center;
  }
  .chclear {
    font: 900 clamp(22px, 6vw, 34px)/1.1 var(--font); color: #ffe27a; letter-spacing: .04em;
    text-shadow: 0 3px 0 #8a3a10, 0 0 22px rgba(255, 180, 60, .9);
    animation: stamp .55s cubic-bezier(.2, 1.6, .4, 1) both;
  }
  @keyframes stamp { from { transform: scale(3.2) rotate(-8deg); opacity: 0; } to { transform: none; opacity: 1; } }
  .chicon { font-size: clamp(64px, 17vw, 96px); line-height: 1.1; filter: drop-shadow(0 0 20px rgba(255, 255, 255, .8)); animation: chicon .8s .55s cubic-bezier(.2, 1.7, .4, 1) both, bob2 1.4s 1.4s ease-in-out infinite alternate; }
  @keyframes chicon { from { transform: scale(0) rotate(-180deg); opacity: 0; } to { transform: none; opacity: 1; } }
  @keyframes bob2 { to { transform: translateY(-8px) scale(1.05); } }
  .chnum {
    font: 900 14px/1 var(--font); letter-spacing: .4em; padding: 6px 8px 6px 14px; border-radius: 99px;
    background: rgba(255, 138, 58, .95); box-shadow: 0 3px 0 #a8461a; animation: rise .45s .95s ease-out both;
  }
  .chname { font: 900 clamp(30px, 9vw, 52px)/1.15 var(--font); letter-spacing: .06em; text-shadow: 0 4px 0 #1a2550, 0 0 26px rgba(120, 200, 255, .9); }
  .spring .chname { text-shadow: 0 4px 0 #7a2550, 0 0 26px rgba(255, 160, 200, .95); }
  .chname span { display: inline-block; animation: drop .5s cubic-bezier(.2, 1.6, .4, 1) both; }
  @keyframes drop { from { transform: translateY(-60px) scale(1.6); opacity: 0; } to { transform: none; opacity: 1; } }
  @keyframes rise { from { transform: translateY(14px); opacity: 0; } to { transform: none; opacity: 1; } }

  /* ---- HUD ---- */
  .hud {
    position: absolute; top: calc(var(--safe-t) + 8px); left: calc(var(--safe-l) + 8px); right: calc(var(--safe-r) + 8px);
    display: flex; flex-direction: column; gap: 6px; pointer-events: none; align-items: flex-start;
  }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .row > *, .back { pointer-events: auto; }
  .back { width: 40px; min-height: 40px; }
  .pill {
    background: rgba(15, 13, 43, .72); color: #fff; min-height: 34px; padding: 0 11px; gap: 5px;
    white-space: nowrap; font-size: 12px;
  }
  .pill b { color: #fff; font-size: 16px; }
  .daypill { pointer-events: auto; -webkit-touch-callout: none; }
  .pill.warmtemp b { color: #ffb36b; }
  .bars { display: flex; flex-direction: column; gap: 5px; width: min(340px, 100%); }
  .bar {
    display: flex; align-items: center; gap: 6px; background: rgba(15, 13, 43, .72); border-radius: 999px;
    padding: 4px 10px 4px 8px; color: #fff; font: 800 12px/1 var(--font);
  }
  .bar .ic { font-size: 15px; }
  .track { flex: 1; height: 10px; background: rgba(255, 255, 255, .18); border-radius: 99px; overflow: hidden; }
  .fill { height: 100%; border-radius: 99px; transition: width .2s; }
  .fuel .fill { background: linear-gradient(90deg, #ff6a2a, #ffc24a); }
  .fuel.out { background: rgba(120, 20, 40, .85); animation: blink 1s steps(2) infinite; }
  .fuel .warn { color: #ffd0d0; }
  .body .fill { background: linear-gradient(90deg, #6ec3ff, #ffb36b); }
  .body.low .fill { background: #6ec3ff; }
  .body.low { animation: blink .8s steps(2) infinite; }
  @keyframes blink { 50% { filter: brightness(1.4); } }
  .hearts { letter-spacing: -1px; color: #ff5d7a; font-size: 13px; }
  .hearts i { font-style: normal; }
  .hearts .off { color: rgba(255, 255, 255, .25); }
  .lv { color: #ffd27a; }
  .quest {
    display: flex; align-items: center; gap: 8px; max-width: 100%;
    background: rgba(255, 250, 235, .95); color: #2a2440; border-radius: 14px; padding: 7px 12px;
    font: 800 13px/1.3 var(--font); box-shadow: 0 3px 0 rgba(15, 13, 43, .3);
  }
  .quest.pop { animation: qpop .5s ease-out; }
  @keyframes qpop { 0% { transform: scale(1); background: #7cf0a0; } 40% { transform: scale(1.06); } 100% { transform: scale(1); } }
  .qn { background: #ff8a3a; color: #fff; border-radius: 8px; padding: 2px 6px; font-size: 11px; }
  .qp { color: #d0531a; white-space: nowrap; }
  .memopanel { max-width: calc(var(--capw, 1vw) * 100 / var(--ui, 1) - 24px); }
  .inv thead th.mh { vertical-align: bottom; text-align: right; max-width: 5.5em; white-space: normal; }
  .mh .mi { display: block; font-size: 16px; }
  .mh small { display: block; font-size: 10.5px; line-height: 1.2; color: #6a6580; }
  .alert {
    align-self: center; background: rgba(255, 200, 60, .95); color: #3a2000; font: 900 13px/1 var(--font);
    padding: 7px 14px; border-radius: 99px; animation: blink .6s steps(2) infinite;
  }
  .alert.on { background: rgba(120, 170, 255, .95); color: #08183a; }
  .toast {
    align-self: center; background: rgba(15, 13, 43, .85); color: #fff; padding: 8px 16px; border-radius: 14px;
    font-size: 13px; font-weight: 800; text-align: center; max-width: 100%;
  }
  .bottom {
    position: absolute; left: calc(var(--safe-l) + 8px); bottom: calc(var(--safe-b) + 10px);
    display: flex; gap: 6px; pointer-events: none; flex-wrap: wrap; align-items: flex-end; z-index: 2;
  }
  .bottom.withmap { right: calc(var(--safe-r) + 124px); }
  .dropbtn { pointer-events: auto; min-height: 34px; padding: 0 14px; font-size: 13px; background: #fff; color: #2a2440; box-shadow: 0 3px 0 rgba(15, 13, 43, .35); }
  .sledbtn {
    position: absolute; right: calc(var(--safe-r) + 8px); bottom: calc(var(--safe-b) + 10px + 108px + 12px); z-index: 3;
    pointer-events: auto; min-height: 34px; width: 108px; padding: 0 10px; font-size: 13px; background: #ffe7b8; color: #2a2440; box-shadow: 0 3px 0 rgba(15, 13, 43, .35);
  }
  .sledbtn.nomap { bottom: calc(var(--safe-b) + 10px); }
  .sledbtn.off { background: #c9ced8; color: #555a66; }
  /* クリア後: 犬ぞりボタンのさらに上に「記録」 */
  .recbtn {
    position: absolute; right: calc(var(--safe-r) + 8px); bottom: calc(var(--safe-b) + 10px + 108px + 12px + 34px + 8px); z-index: 3;
    pointer-events: auto; min-height: 34px; width: 108px; padding: 0 10px; font-size: 13px; background: #ffd9e6; color: #2a2440; box-shadow: 0 3px 0 rgba(15, 13, 43, .35);
  }
  .sledpill {
    position: absolute; right: calc(var(--safe-r) + 8px + 108px + 6px); bottom: calc(var(--safe-b) + 10px + 108px + 12px); z-index: 3;
    min-height: 34px; box-sizing: border-box;
  }
  .sledpill.nomap { bottom: calc(var(--safe-b) + 10px); }
  .sledpill.low b:last-child { color: #ff6a5a; animation: flash .6s ease-in-out infinite alternate; }
  .bagbtn { pointer-events: auto; border: 0; cursor: pointer; font-family: var(--font); font-weight: 800; box-shadow: 0 3px 0 rgba(15, 13, 43, .35); }
  .bagbtn.open { background: #ff8a3a; }
  .bagbtn:focus-visible { outline: 3px solid #ffd27a; outline-offset: 2px; }
  .decopick {
    position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--safe-b) + 58px); z-index: 4;
    width: min(500px, calc(var(--capw, 1vw) * 100 / var(--ui, 1) - 24px)); pointer-events: auto; background: rgba(255, 250, 235, .96); color: #2a2440;
    border-radius: 16px; padding: 8px 10px 10px; font: 800 13px/1.3 var(--font); box-shadow: 0 3px 0 rgba(15, 13, 43, .3);
    animation: bagin .15s ease-out;
  }
  .placebar {
    position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--safe-b) + 214px); z-index: 4; pointer-events: auto;
    display: flex; align-items: center; gap: 8px; white-space: nowrap; background: rgba(255, 250, 235, .96); color: #2a2440;
    border-radius: 16px; padding: 7px 8px 9px 14px; font: 800 13px/1.3 var(--font); box-shadow: 0 3px 0 rgba(15, 13, 43, .3);
    animation: bagin .15s ease-out;
  }
  .wishmark { margin-left: 4px; }
  .decopick .dh { text-align: center; margin-bottom: 6px; }
  .decoback { position: absolute; inset: 0; z-index: 20; background: rgba(15, 13, 43, .45); display: grid; place-items: center; animation: bagin .2s ease-out; }
  .decopick.force { position: relative; left: auto; bottom: auto; transform: none; padding: 12px 12px 10px; }
  .decopick .dt { text-align: center; font-size: 18px; margin-bottom: 2px; }
  .dclose { position: absolute; top: 4px; right: 6px; border: 0; background: none; font: 800 16px var(--font); color: #6a6280; cursor: pointer; padding: 2px 6px; }
  .dopt.cur { outline: 3px solid #ffb347; background: #fff3d6; }
  .dopts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .dopt {
    position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 4px 7px;
    border: 0; border-radius: 12px; background: #fff; color: #2a2440; font: inherit; cursor: pointer; box-shadow: 0 2px 0 rgba(15, 13, 43, .25);
  }
  .dopt:hover { background: #fff3d6; }
  .dopt:active { transform: translateY(2px); box-shadow: none; }
  .dopt .di { font-size: 28px; line-height: 1.1; }
  .dopt b { font-size: 13px; text-align: center; }
  .dopt small { font-size: 10.5px; font-weight: 700; color: #6a6280; text-align: center; }
  .dopt kbd { position: absolute; top: 4px; left: 6px; font: 800 10px var(--font); color: #a49cb8; }
  @media (pointer: coarse) { .dopt kbd { display: none; } }
  .bagpanel {
    position: absolute; left: 0; bottom: calc(100% + 8px); width: max-content; max-width: min(340px, calc(var(--capw, 1vw) * 100 / var(--ui, 1) - 24px));
    max-height: calc(var(--caph, 1vh) * 100 / var(--ui, 1) - var(--safe-t) - var(--safe-b) - 70px); overflow-y: auto; pointer-events: auto; background: rgba(255, 250, 235, .96); color: #2a2440;
    border-radius: 14px; padding: 6px 8px 8px; font: 800 13px/1.3 var(--font); box-shadow: 0 3px 0 rgba(15, 13, 43, .3);
    animation: bagin .15s ease-out;
  }
  @keyframes bagin { from { transform: translateY(8px); opacity: 0; } }
  .allybtn .amax { font-size: 12px; opacity: .8; }
  .allybtn.hint, .allypanel .dropbtn.hint { animation: allyhint 1s ease-in-out infinite alternate; }
  @keyframes allyhint { from { box-shadow: 0 0 0 0 #ffd24a, 0 3px 0 rgba(15, 13, 43, .35); transform: scale(1); } to { box-shadow: 0 0 0 5px #ffd24a, 0 3px 0 rgba(15, 13, 43, .35); transform: scale(1.08); } }
  .allybtn.on { box-shadow: 0 0 0 3px #ffd24a, 0 3px 0 rgba(15, 13, 43, .35); }
  .allypanel { width: min(240px, calc(var(--capw, 1vw) * 100 / var(--ui, 1) - 24px)); padding: 10px 12px 12px; }
  .allypanel .ah { font-size: 15px; display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
  .allypanel .ah b { font-size: 17px; color: #b8440f; }
  .allypanel .alv { margin-left: auto; font-size: 13px; color: #6a6580; font-weight: 800; }
  .atrain { margin-top: 8px; padding: 8px 10px; border-radius: 10px; background: rgba(15, 13, 43, .06); }
  .atrain.on { background: rgba(255, 210, 74, .3); }
  .atrain .att { font-size: 14px; }
  .atrain small { display: block; margin-top: 4px; font-size: 11.5px; color: #5a5570; font-weight: 700; }
  .atrain small b { color: #2a2440; font-size: 13px; }
  .abar { margin-top: 6px; height: 8px; border-radius: 4px; background: rgba(15, 13, 43, .15); overflow: hidden; }
  .abar i { display: block; height: 100%; background: linear-gradient(90deg, #ffb340, #ff7a2a); transition: width .2s; }
  .abtns { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
  .abtns .dropbtn:disabled { opacity: .5; }
  .inv { width: 100%; border-collapse: separate; border-spacing: 0; font-variant-numeric: tabular-nums; }
  .inv th, .inv td { padding: 4px 7px; white-space: nowrap; }
  .inv thead th { font-size: 16px; color: #6a6580; font-weight: 800; text-align: right; border-bottom: 2px solid rgba(15, 13, 43, .15); }
  .inv thead th.nm { text-align: left; }
  .inv tbody th.nm { text-align: left; font-weight: 800; }
  .inv tbody tr:nth-child(odd) { background: rgba(15, 13, 43, .05); }
  .inv td { text-align: right; font-size: 15px; font-weight: 900; min-width: 2.6em; }
  .inv .tot { background: rgba(255, 138, 58, .14); color: #b8440f; }
  .inv thead .tot { color: #b8440f; }
  .inv .z { color: rgba(42, 36, 64, .3); }
  .inv tr.zero .bi { opacity: .45; }
  .inv .bi { font-size: 17px; }
  @media (max-height: 500px) {
    .bagpanel { padding: 6px 8px 8px; }
    .inv th, .inv td { padding: 2px 7px; }
    .inv td { font-size: 14px; }
  }
  .area { font-weight: 800; }
  .minimap {
    position: absolute; inset: auto; right: calc(var(--safe-r) + 8px); bottom: calc(var(--safe-b) + 10px);
    width: 108px; height: 108px; border-radius: 50%; pointer-events: auto; cursor: zoom-in; z-index: 3;
    box-shadow: 0 0 0 3px rgba(255, 255, 255, .7), 0 4px 10px rgba(0, 0, 0, .3);
  }
  .minimap.big {
    --mz: min(calc(var(--capw, 1vw) * 88 / var(--ui, 1)), calc(var(--caph, 1vh) * 100 / var(--ui, 1) - var(--safe-t) - var(--safe-b) - 90px), 560px);
    width: var(--mz); height: var(--mz); right: calc(50% - var(--mz) / 2); bottom: calc(50% - var(--mz) / 2);
    cursor: zoom-out; z-index: 6; box-shadow: 0 0 0 4px rgba(255, 255, 255, .85), 0 8px 30px rgba(0, 0, 0, .45);
  }
  .mapback { position: absolute; inset: 0; z-index: 5; background: rgba(10, 16, 30, .45); }
  .mapclose {
    position: absolute; top: calc(var(--safe-t) + 12px); right: calc(var(--safe-r) + 12px); z-index: 7;
    width: 44px; height: 44px; border-radius: 50%; border: 0; background: #fff; color: #0f0d2b;
    font: 900 20px/1 var(--font); cursor: pointer; box-shadow: 0 3px 0 rgba(15, 13, 43, .3);
  }

  .joy {
    position: absolute; width: 112px; height: 112px; margin: -56px 0 0 -56px; border-radius: 50%;
    background: rgba(255, 255, 255, .18); border: 3px solid rgba(255, 255, 255, .55); pointer-events: none;
  }
  .knob {
    position: absolute; left: 50%; top: 50%; width: 50px; height: 50px; margin: -25px 0 0 -25px; border-radius: 50%;
    background: rgba(255, 255, 255, .85); box-shadow: 0 3px 0 rgba(15, 13, 43, .3);
  }

  /* ---- タイトル ---- */
  .title {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px;
    background: linear-gradient(180deg, rgba(20, 30, 60, .55), rgba(20, 30, 60, .82)); color: #fff; padding: 20px;
    text-align: center;
  }
  .tl { position: absolute; top: calc(var(--safe-t) + 8px); left: calc(var(--safe-l) + 8px); }
  .title :global(.tshare) { position: absolute; top: calc(var(--safe-t) + 8px); right: calc(var(--safe-r) + 8px); width: 40px; min-height: 40px; }
  .logo h1 { margin: 0; font: 900 40px/1.1 var(--font); letter-spacing: .06em; text-shadow: 0 4px 0 #1a2550, 0 0 24px rgba(255, 140, 60, .6); }
  .logo p { margin: 8px 0 0; color: #cfe0ff; font-weight: 700; }
  .flame { font-size: 64px; animation: flick 1.2s ease-in-out infinite alternate; filter: drop-shadow(0 0 18px rgba(255, 140, 40, .9)); }
  @keyframes flick { to { transform: scale(1.08) rotate(-3deg); } }
  .menu { display: flex; flex-direction: column; gap: 22px; width: min(260px, 80vw); }
  .go { background: linear-gradient(180deg, #ffb347, #ff7a2a); color: #fff; font-size: 20px; min-height: 56px; box-shadow: 0 5px 0 #a8461a; }
  .sub { background: rgba(255, 255, 255, .15); color: #fff; }
  .sub.danger { background: #d8455f; font-size: 13px; }
  .inst { background: none; border: 0; color: #dfe8ff; font: 700 13px/1 var(--font); padding: 8px 12px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .instback { position: absolute; inset: 0; z-index: 5; display: grid; place-items: center; background: rgba(8, 6, 24, .6); }
  .instbox { background: rgba(15, 13, 43, .95); color: #fff; border-radius: 18px; padding: 18px 22px; display: grid; gap: 12px; text-align: center; width: min(300px, 86vw); }
  .instbox p { margin: 0; font-size: 14px; line-height: 1.7; }
  .key { display: inline-block; background: rgba(255, 255, 255, .15); border-radius: 6px; padding: 0 6px; }
  .copy { position: absolute; right: calc(var(--safe-r, 0px) + 10px); bottom: calc(var(--safe-b, 0px) + 6px); font-size: 10px; color: #cfe0ff; opacity: .6; pointer-events: none; }
  .how { list-style: none; margin: 0; padding: 0; font-size: 13px; color: #dfe8ff; display: grid; gap: 4px; text-align: left; }

  /* ---- パソコン・大きな画面（スマホには当たらない） ---- */
  .hk { display: none; }
  @media (hover: hover) and (pointer: fine) {
    .hk {
      display: inline-block; margin-left: 5px; padding: 2px 5px; border-radius: 5px; font: 800 10px/1.1 var(--font);
      background: rgba(255, 255, 255, .22); color: inherit; pointer-events: none;
    }
    .dropbtn .hk { background: rgba(15, 13, 43, .12); }
    .maphk {
      position: absolute; right: calc(var(--safe-r) + 8px); bottom: calc(var(--safe-b) + 10px); z-index: 4;
      background: rgba(15, 13, 43, .8); color: #fff;
    }
  }
  /* 文字とボタンの倍率。--ui は engine.js の updLabels / drawMap も読む */
  @media (min-width: 900px) and (min-height: 600px) { .game { --ui: 1.3; } }
  @media (min-width: 1200px) and (min-height: 720px) { .game { --ui: 1.5; } }
  @media (min-width: 900px) and (min-height: 600px) {
    .labels, .hud, .bottom, .sledbtn, .recbtn, .sledpill, .minimap, .maphk, .mapclose, .decopick, .placebar, .lostbox, .chbox, .credits, .title { zoom: var(--ui); }
    .bagbtn { min-height: 38px; font-size: 18px; }
    .bagbtn b { font-size: 17px; }
  }
  /* 画面いっぱいに動く景色は酔いやすいので、ゲーム画面の大きさに上限をつけて中央に置く。
     中の要素は vw / vh のかわりに --capw / --caph（ゲーム画面の 1%）で大きさを決める */
  @media (pointer: fine) and (min-width: 900px) and (min-height: 600px) {
    .game {
      --maxw: 1440px; --maxh: 900px;
      --capw: min(1vw, var(--maxw) / 100); --caph: min(1vh, var(--maxh) / 100);
      width: min(100%, var(--maxw)); height: min(100%, var(--maxh)); margin: auto;
      box-shadow: 0 0 0 100vmax #0f0d2b;
    }
  }
  /* 4K などを等倍で使っているとき: 小さくなりすぎないよう、上限も文字も大きくする */
  @media (pointer: fine) and (min-width: 3000px) and (min-height: 1500px) { .game { --ui: 2.2; --maxw: 2160px; --maxh: 1350px; } }
</style>
