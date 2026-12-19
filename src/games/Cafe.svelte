<script>
  import { onMount } from 'svelte';
  import * as G from './cafe/engine.js';
  import Cup from './cafe/Cup.svelte';
  import StationArt from './cafe/StationArt.svelte';
  import Person from './cafe/Person.svelte';
  import { makeLook, seeded, STAFF_LOOK } from './cafe/people.js';
  import { createAudio } from './cafe/audio.js';
  import { pwa } from '../pwa.svelte.js';

  let { game } = $props();

  let S = $state(G.newState());
  let saved = null;
  let started = $state(false);
  let saveInfo = $state(null);
  let resetArm = $state(false);
  let paused = $state(false);
  let shopOpen = $state(false);
  let news = $state(null); // 買った物の使い方カード
  let toast = $state(''), toastT;
  let fx = $state([]); // お客さんの上に浮かぶ「+¥520」など
  let pop = $state({}); // ステーションが仕上がったときのぴょこん
  let now = $state(0), lastAct = 0;
  let muted = $state(false);
  const audio = createAudio();
  muted = audio.muted;

  const running = $derived(started && !paused && !shopOpen && !news && S.phase === 'open');

  // ---------- 表示用 ----------
  const sts = $derived(G.stations(S));
  const cap = $derived(G.trayCap(S));
  const nSeats = $derived(G.seats(S));
  const shop = $derived(G.shopList(S));
  const canBuy = $derived(shop.some((x) => S.coins >= x.price));
  const total = G.SHOP.filter((x) => !x.max).length;
  const adv = $derived(running ? G.advise(S) : null);
  const menu = $derived(G.menuOf(S));
  const newest = $derived(menu.length > 1 ? menu[menu.length - 1] : null);
  const focusNew = $derived(!!newest && (S.servedBy[newest] || 0) < 2);
  const hintOn = $derived(!!adv && (S.served < 3 || focusNew || now - lastAct > 7));
  const hintKey = $derived(!hintOn ? '' : adv.t === 'st' ? 'st:' + adv.id : adv.t === 'cust' ? 'c:' + adv.cid : adv.t);
  const STAFF = [
    { id: 'hall', name: 'ホール', busy: () => !!S.staff.hall },
    { id: 'dripStaff', name: 'ドリップ', busy: () => !!S.staff.drip || (S.st.machine.busy > 0 && G.lv(S, 'dripStaff') > 0) },
    { id: 'patissier', name: 'パティシエ', busy: () => S.st.oven.busy > 0 },
    { id: 'barista', name: 'バリスタ', busy: () => !!S.staff.barista },
  ];
  const staff = $derived(STAFF.filter((x) => G.lv(S, x.id) > 0));

  // チュートリアル中の一言（ヒントと同じ「次にやること」）
  function tipText(a) {
    if (!a) return '';
    if (a.t === 'cust') return 'お客さんをタップして渡そう';
    if (a.t === 'trash') return 'いらないカップは 🗑 で捨てよう';
    if (a.t === 'dump') return 'サーバーの残りを捨てて切りかえよう';
    const st = S.st;
    switch (a.id) {
      case 'grinder': return 'グラインダーで豆を挽こう';
      case 'kettle': return 'ケトルでお湯を沸かそう';
      case 'dripper': return ['ドリッパーに粉をセットしよう', 'お湯を少し注いで、じっくり蒸らそう', 'お湯をゆっくり注ごう', 'もう一度お湯を注ごう'][st.dripper.ph];
      case 'server': return st.server.n > 0 ? 'サーバーからカップに注ごう' : st.server.ice ? '氷を戻してホット用に' : 'アイス用に、先に氷を入れておこう';
      case 'machine': return 'コーヒーマシンで4杯いれよう';
      case 'espresso': return st.espresso.shots > 0 ? 'エスプレッソのカップを持とう' : 'エスプレッソを抽出しよう';
      case 'steamer': return st.steamer.foam > 0 ? 'エスプレッソにミルクの泡を注ごう' : 'ミルクを泡立てよう';
      case 'ice': return 'エスプレッソに氷を入れよう';
      case 'fridge': return '冷たいミルクを注ごう';
      case 'choco': return 'エスプレッソにチョコを入れよう';
      case 'oven': return 'オーブンでケーキを焼こう';
      case 'case': return 'ショーケースからケーキを取ろう';
    }
    return '';
  }
  const goal = $derived.by(() => {
    if (S.served < 3) {
      const busy = Object.values(S.st).some((o) => o.busy > 0);
      return { tut: true, text: tipText(adv) || (busy ? 'じっくり待とう…' : S.cust.length ? 'じっくり待とう…' : 'お客さんを待とう') };
    }
    const next = [...shop].filter((x) => !x.max).sort((a, b) => a.price - b.price)[0] || shop[0];
    if (!next) return { text: '全部そろった！ のんびり営業しよう' };
    return { item: next, text: `${next.icon} ${next.name}${next.max ? ` Lv${next.lv + 1}` : ''}`, p: Math.min(1, S.coins / next.price) };
  });

  const yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
  const sky = $derived.by(() => {
    const p = G.dayProgress(S);
    if (p < 0.15) return 'linear-gradient(#ffd9a8, #ffefd6)';
    if (p < 0.7) return 'linear-gradient(#9fd4ff, #dff1ff)';
    if (p < 0.88) return 'linear-gradient(#ff9e6b, #ffd3a1)';
    return 'linear-gradient(#3b3f78, #8a6a9c)';
  });
  function orderView(c) {
    const got = [...c.got], com = [...c.coming];
    return c.order.map((k) => {
      let i = got.indexOf(k);
      if (i >= 0) { got.splice(i, 1); return { k, s: 'got' }; }
      i = com.indexOf(k);
      if (i >= 0) { com.splice(i, 1); return { k, s: 'coming' }; }
      return { k, s: '' };
    });
  }
  const canGive = (c) => c && !c.leave && S.hand.some((k) => G.remaining(c).includes(k));
  const lookOf = (c) => c.look || makeLook(seeded(c.id)); // 念のため（fixState で補っている）
  const moodOf = (c) => {
    if (c.mood === 'angry') return 'angry';
    if (c.mood) return 'happy';
    const r = c.pat / c.patMax;
    return r > 0.5 ? 'ok' : r > 0.25 ? 'meh' : 'bad';
  };
  const patColor = (r) => (r > 0.5 ? '#5ccf7a' : r > 0.25 ? '#ffc43d' : '#ff5d5d');

  // ---------- 操作 ----------
  function say(msg) {
    toast = msg; clearTimeout(toastT);
    toastT = setTimeout(() => (toast = ''), 1800);
  }
  function emit(e, x) {
    if (e === 'pay') {
      const c = S.cust.find((c) => c.id === x.cid);
      addFx(c?.slot ?? 0, `+${yen(x.amount)}`, x.tip > 0 ? 'tip' : '');
      audio.play('pay');
      return;
    }
    if (e === 'angry') { const c = S.cust.find((c) => c.id === x); addFx(c?.slot ?? 0, '帰っちゃった…', 'bad'); }
    if (e === 'done' || e === 'brew') pop = { ...pop, [x]: (pop[x] || 0) + 1 };
    if (e === 'close') { save(); }
    audio.play(e === 'staffServe' ? 'give' : e);
  }
  let fxId = 0;
  function addFx(slot, text, kind) {
    const id = ++fxId;
    fx = [...fx, { id, slot, text, kind }];
    setTimeout(() => (fx = fx.filter((f) => f.id !== id)), 1300);
  }
  function act(r) {
    lastAct = now;
    if (r && !r.ok && r.msg) { say(r.msg); audio.play('no'); }
  }
  const doTap = (id) => { audio.unlock(); if (running) act(G.tap(S, id, emit)); };
  const doServe = (cid) => { audio.unlock(); if (running) act(G.serve(S, cid, emit)); };
  const doTrash = () => { if (running) act(G.trash(S, emit)); };
  const doDump = () => { if (running) act(G.dumpServer(S, emit)); };
  function doBuy(it) {
    audio.unlock();
    const r = G.buy(S, it.id, emit);
    if (!r.ok) { if (r.msg) say(r.msg); return; }
    save();
    if (it.how) { news = it; shopOpen = false; }
    else say(`${STAFF_LOOK[it.id] ? '' : it.icon + ' '}${it.name}${it.max ? ` Lv${G.lv(S, it.id)}` : ''} を入れた！`);
  }
  function nextDay() { G.nextDay(S); save(); }

  // ---------- 保存 ----------
  function save() {
    if (!started) return;
    try { localStorage.setItem(G.SAVE_KEY, JSON.stringify($state.snapshot(S))); } catch {}
  }
  function start(reset) {
    audio.unlock();
    if (reset || !saved) { S = G.newState(); try { localStorage.removeItem(G.SAVE_KEY); } catch {} }
    else S = G.fixState(saved);
    started = true; paused = false; lastAct = now;
    save();
  }
  function setMute(m) { muted = m; audio.setMuted(m); }

  onMount(() => {
    try {
      saved = JSON.parse(localStorage.getItem(G.SAVE_KEY));
      if (saved) saveInfo = { day: saved.day, coins: saved.coins, served: saved.served };
    } catch {}
    let raf, last = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t; now = t / 1000;
      if (running) G.tick(S, dt, emit);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const iv = setInterval(() => { if (running) save(); }, 3000);
    const vis = () => { if (document.hidden) { if (started && S.phase === 'open') paused = true; save(); } };
    document.addEventListener('visibilitychange', vis);
    addEventListener('pagehide', save);
    return () => {
      cancelAnimationFrame(raf); clearInterval(iv); save();
      document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', save);
      pwa.atGameTitle = false;
    };
  });
  $effect(() => { pwa.atGameTitle = !started; });

  function key(e) {
    if (!started || e.repeat) return;
    if (e.key === 'Escape' || e.key === 'p') {
      if (news) news = null; else if (shopOpen) shopOpen = false; else if (S.phase === 'open') paused = !paused;
      e.preventDefault();
    }
  }
</script>

<svelte:window onkeydown={key} />

<div class="game" style="--accent:{game.color}">
  {#if !started}
    <div class="title">
      <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
      <div class="tart"><Cup k="latte" size={120} /></div>
      <h1>ひだまりカフェ</h1>
      <p class="sub">ハンドドリップから始める、小さなカフェ。<br />注文をさばいて、お店を育てよう。</p>
      <div class="tbtns">
        {#if saveInfo}
          <button class="btn go" onclick={() => start(false)}>つづきから<small>{saveInfo.day}日目・{yen(saveInfo.coins)}</small></button>
          {#if resetArm}
            <button class="btn danger" onclick={() => start(true)}>本当に最初から？</button>
          {:else}
            <button class="btn ghost" onclick={() => (resetArm = true)}>はじめから</button>
          {/if}
        {:else}
          <button class="btn go" onclick={() => start(true)}>開店する</button>
        {/if}
      </div>
      <p class="tnote">いつでも ⏸ で休憩。進みは自動で保存されます</p>
    </div>
  {:else}
    <div class="col">
      <!-- 上の帯 -->
      <div class="top">
        <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
        <div class="clock">
          <span>{G.dayProgress(S) > 0.88 ? '🌙' : '☀️'} <b>{S.day}</b>日目 <b class="tm">{G.clockText(S)}</b></span>
          <div class="cbar"><i style="transform:scaleX({G.dayProgress(S)})"></i></div>
        </div>
        <span class="coins">🪙 <b>{yen(S.coins)}</b></span>
        <button class="btn btn--icon pz" aria-label="休憩（P）" onclick={() => (paused = true)}>⏸</button>
      </div>
      <button class="goal" class:tut={goal.tut} onclick={() => { if (!goal.tut) shopOpen = true; }}>
        {#if goal.tut}
          <span class="gk">はじめての一杯</span><span class="gt">{goal.text}</span><b>{S.served}/3</b>
        {:else if goal.item}
          <span class="gk">つぎ</span><span class="gt">{goal.text}</span>
          <span class="gp"><i style="transform:scaleX({goal.p})"></i></span><b class:ok={goal.p >= 1}>{yen(goal.item.price)}</b>
        {:else}
          <span class="gt">{goal.text}</span>
        {/if}
      </button>

      <!-- 客席 -->
      <div class="floor" style="--sky:{sky}">
        <div class="win"></div>
        {#if G.lastOrder(S) && S.phase === 'open'}<div class="lo">ラストオーダー</div>{/if}
        <div class="seats" style="--n:{nSeats}">
          {#each Array(nSeats) as _, i}
            {@const c = S.cust.find((c) => c.slot === i)}
            <button class="cust" class:match={canGive(c)} class:hint={c && hintKey === 'c:' + c.id} disabled={!c || !!c.leave}
              aria-label={c ? 'お客さんに渡す' : '空席'} onclick={() => c && doServe(c.id)}>
              {#if c}
                {#key c.id}
                  <div class="cin" class:leave={c.leave} class:angry={c.mood === 'angry'}>
                    <div class="bub">
                      {#each orderView(c) as o}
                        <span class="oi {o.s}"><Cup k={o.k} size={30} />{#if o.s === 'got'}<i>✓</i>{:else if o.s === 'coming'}<i class="run">🏃</i>{/if}</span>
                      {/each}
                    </div>
                    <div class="pat"><i style="transform:scaleX({Math.max(0, c.pat / c.patMax)});background:{patColor(c.pat / c.patMax)}"></i></div>
                    <div class="face"><Person look={lookOf(c)} mood={moodOf(c)} size={64} /></div>
                    {#if c.mood === 'love' || c.mood === 'happy'}
                      <svg class="emo" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 C4 15 1 11 3.5 6.8 C5.6 3.4 10 4 12 7.4 C14 4 18.4 3.4 20.5 6.8 C23 11 20 15 12 21 Z" fill={c.mood === 'love' ? '#ff5a7a' : '#ffb13b'} stroke="#fff" stroke-width="1.5" /></svg>
                    {/if}
                  </div>
                {/key}
              {/if}
            </button>
          {/each}
          {#each fx as f (f.id)}
            <div class="fx {f.kind}" style="--slot:{f.slot}">{f.text}</div>
          {/each}
        </div>
        <div class="counter">
        </div>
      </div>

      <!-- 手元 -->
      <div class="hand">
        <span class="hl">手元</span>
        {#each Array(cap) as _, i}
          <div class="slot" class:on={S.hand[i]}>
            {#if S.hand[i]}{#key S.hand[i]}<div class="hi"><Cup k={S.hand[i]} size={34} /><small>{G.ITEM_NAME[S.hand[i]]}</small></div>{/key}{/if}
          </div>
        {/each}
        {#if staff.length}<div class="crew">{#each staff as s (s.id)}<span class="sf" class:busy={s.busy()} title={s.name}><Person look={STAFF_LOOK[s.id]} mood={s.busy() ? 'ok' : 'happy'} size={staff.length > 2 ? 24 : 30} /></span>{/each}</div>{/if}
        <button class="trash" class:hint={hintKey === 'trash'} disabled={!S.hand.length} aria-label="捨てる" onclick={doTrash}>🗑</button>
      </div>

      <!-- 作業台 -->
      <div class="grid" style="--cols:{sts.length <= 4 ? 2 : sts.length > 9 ? 4 : 3}">
        {#each sts as id (id)}
          {@const v = G.view(S, id)}
          <div class="stw">
            <button class="st" class:hint={hintKey === 'st:' + id} class:ready={v.ready} onclick={() => doTap(id)}>
              {#key pop[id]}<div class="art" class:pop={pop[id]}><StationArt {id} st={S.st} /></div>{/key}
              <div class="nm">{v.name}</div>
              <div class="ss">{v.status}</div>
              {#if id === 'dripper'}
                <div class="steps">{#each ['粉', '蒸', '注', '注'] as s, j}<i class:on={S.st.dripper.ph > j} class:now={S.st.dripper.ph === j && S.st.dripper.busy}>{s}</i>{/each}</div>
              {/if}
              <div class="bar" class:show={v.prog !== null}><i style="transform:scaleX({v.prog ?? 0})"></i></div>
              {#if v.auto}<span class="autob">AUTO</span>{/if}
            </button>
            {#if id === 'server' && S.st.server.n > 0 && G.lv(S, 'iced')}
              <button class="dump" class:hint={hintKey === 'dump'} onclick={doDump}>捨てる</button>
            {/if}
          </div>
        {/each}
      </div>

      <div class="foot">
        <button class="btn shopbtn" class:glow={canBuy} onclick={() => (shopOpen = true)}>🛒 お店を育てる{#if canBuy}<span class="dot"></span>{/if}</button>
        <span class="rep">⭐ {S.rep}</span>
      </div>
    </div>

    {#if toast}<div class="toast">{toast}</div>{/if}

    {#if paused && S.phase === 'open'}
      <div class="ov" role="dialog" aria-label="休憩中">
        <div class="card">
          <div class="big">☕</div>
          <h2>休憩中</h2>
          <p>{S.day}日目 {G.clockText(S)}・{yen(S.coins)}</p>
          <button class="btn go" onclick={() => { paused = false; audio.unlock(); lastAct = now; }}>営業にもどる</button>
          <button class="btn ghost" onclick={() => setMute(!muted)}>{muted ? '🔇 音: オフ' : '🔊 音: オン'}</button>
          <a class="btn ghost" href="#/">一覧へ（保存済み）</a>
        </div>
      </div>
    {/if}

    {#if S.phase === 'closed' && !shopOpen && !news}
      <div class="ov" role="dialog" aria-label="閉店">
        <div class="card result">
          <div class="big">🌙</div>
          <h2>{S.day}日目 おつかれさま</h2>
          <dl>
            <dt>売上</dt><dd>{yen(S.dayStats.sales)}</dd>
            <dt>うちチップ</dt><dd>{yen(S.dayStats.tips)}</dd>
            <dt>お客さん</dt><dd>{S.dayStats.served}人{#if S.dayStats.lost}<small>（帰った {S.dayStats.lost}人）</small>{/if}</dd>
            <dt>いちばん売れた日</dt><dd>{yen(S.best)}</dd>
          </dl>
          <button class="btn shopbtn" class:glow={canBuy} onclick={() => (shopOpen = true)}>🛒 お店を育てる</button>
          <button class="btn go" onclick={nextDay}>☀️ {S.day + 1}日目をはじめる</button>
        </div>
      </div>
    {/if}

    {#if shopOpen}
      <div class="ov" role="dialog" aria-label="お店を育てる">
        <button class="ovbg" aria-label="閉じる" tabindex="-1" onclick={() => (shopOpen = false)}></button>
        <div class="sheet">
          <div class="sh">
            <h2>🛒 お店を育てる</h2>
            <span class="coins">🪙 <b>{yen(S.coins)}</b></span>
            <button class="x" aria-label="閉じる" onclick={() => (shopOpen = false)}>✕</button>
          </div>
          <p class="own">そろえた設備 <b>{G.storeLevel(S)}</b> / {total}{#if G.lv(S, 'deco')}・内装 Lv{G.lv(S, 'deco')}{/if}</p>
          {#if !shop.length}
            <p class="empty">{S.served < 3 ? 'まずはお客さんに3杯出してみよう' : 'いまは買える物がないよ'}</p>
          {/if}
          {#each shop as it (it.id)}
            <div class="item">
              <span class="ii">{#if STAFF_LOOK[it.id]}<Person look={STAFF_LOOK[it.id]} size={40} />{:else}{it.icon}{/if}</span>
              <div class="id"><span class="cat">{it.cat}</span><b>{it.name}{#if it.max} Lv{it.lv + 1}{/if}</b><small>{it.desc}</small></div>
              <button class="btn buy" disabled={S.coins < it.price} onclick={() => doBuy(it)}>{yen(it.price)}</button>
            </div>
          {/each}
          <p class="note">※ 買い物中はお店の時間が止まります</p>
        </div>
      </div>
    {/if}

    {#if news}
      <div class="ov" role="dialog" aria-label="新しい設備">
        <div class="card news">
          <div class="nnew">NEW!</div>
          <div class="big">{#if STAFF_LOOK[news.id]}<Person look={STAFF_LOOK[news.id]} mood="happy" size={72} />{:else}{news.icon}{/if}</div>
          <h2>{news.name}</h2>
          <ol>{#each news.how as h}<li>{h}</li>{/each}</ol>
          <button class="btn go" onclick={() => { news = null; lastAct = now; }}>やってみる</button>
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .game {
    position: fixed; inset: 0; z-index: 10; overflow: hidden;
    background: #4a2e1d; color: #3b2416;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; touch-action: manipulation;
    --cream: #fff6e8; --ink: #3b2416; --wood: #7a4b2c; --wood-d: #5b361e; --ok: #5ccf7a;
  }
  button { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; }
  .col {
    height: 100%; max-width: 560px; margin: 0 auto; display: flex; flex-direction: column; gap: 6px;
    padding: calc(var(--safe-t) + 8px) calc(var(--safe-r) + 8px) calc(var(--safe-b) + 8px) calc(var(--safe-l) + 8px);
  }
  .back { flex: none; width: 40px; min-height: 40px; background: #0003; color: #fff; box-shadow: none; }

  /* 上の帯 */
  .top { display: flex; align-items: center; gap: 8px; color: var(--cream); }
  .clock { flex: 1; min-width: 0; font-size: 13px; font-weight: 700; }
  .clock b { font-size: 16px; } .clock .tm { font-variant-numeric: tabular-nums; margin-left: 4px; }
  .cbar { height: 5px; background: #0004; border-radius: 3px; overflow: hidden; margin-top: 2px; }
  .cbar i { display: block; height: 100%; background: #ffd27a; transform-origin: left; }
  .coins { background: #0003; border-radius: 999px; padding: 4px 10px; font-weight: 800; white-space: nowrap; color: #ffe08a; font-size: 14px; }
  .coins b { font-variant-numeric: tabular-nums; color: #fff; }
  .pz { width: 40px; min-height: 40px; background: #0003; color: #fff; box-shadow: none; font-size: 16px; }
  .goal {
    display: flex; align-items: center; gap: 8px; border: 0; border-radius: 12px; padding: 6px 10px;
    background: #fff6e8; text-align: left; font-size: 13px; cursor: pointer; min-height: 36px;
  }
  .goal.tut { background: #ffe9a8; animation: tutp 1.6s ease-in-out infinite; }
  @keyframes tutp { 50% { background: #fff3cc; } }
  .gk { background: var(--wood); color: #fff; border-radius: 6px; padding: 1px 6px; font-size: 11px; font-weight: 800; white-space: nowrap; }
  .gt { flex: 1; font-weight: 800; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gp { width: 60px; height: 6px; background: #0001; border-radius: 3px; overflow: hidden; }
  .gp i { display: block; height: 100%; background: var(--ok); transform-origin: left; }
  .goal b { font-variant-numeric: tabular-nums; } .goal b.ok { color: #1f9a46; }

  /* 客席 */
  .floor { position: relative; flex: none; height: clamp(150px, 25dvh, 210px); border-radius: 16px; overflow: hidden; background: #f3e1c6; }
  .win { position: absolute; left: 6%; right: 6%; top: 8px; height: 46%; border-radius: 10px; background: var(--sky); border: 5px solid #e2c9a6; transition: background 3s; }
  .win::after { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 5px; background: #e2c9a6; transform: translateX(-50%); }
  .lo { position: absolute; top: 10px; right: 10px; background: #c0392b; color: #fff; font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: 999px; z-index: 2; }
  .seats { position: absolute; inset: 0 0 26px; display: grid; grid-template-columns: repeat(var(--n), 1fr); }
  .cust { position: relative; border: 0; background: none; padding: 0; cursor: pointer; display: flex; align-items: flex-end; justify-content: center; }
  .cust:disabled { cursor: default; }
  .cin { display: flex; flex-direction: column; align-items: center; gap: 2px; animation: comein .45s cubic-bezier(.3, 1.4, .5, 1); position: relative; }
  .cin.leave { animation: goout 1.4s ease-in forwards; }
  @keyframes comein { from { transform: translateY(40px); opacity: 0; } }
  @keyframes goout { 0%, 50% { transform: none; opacity: 1; } 100% { transform: translateY(30px); opacity: 0; } }
  .bub { background: #fdeed6; border-radius: 12px; padding: 3px 5px; display: flex; gap: 1px; box-shadow: 0 2px 0 #0002; position: relative; }
  .bub::after { content: ''; position: absolute; left: 50%; bottom: -5px; border: 5px solid transparent; border-top-color: #fdeed6; border-bottom: 0; transform: translateX(-50%); }
  .oi { position: relative; display: block; }
  .oi.got { opacity: .35; }
  .oi i { position: absolute; right: -2px; bottom: -2px; font-style: normal; font-weight: 900; color: #1f9a46; font-size: 14px; }
  .oi.coming { animation: bob .6s ease-in-out infinite alternate; }
  .oi i.run { font-size: 11px; }
  @keyframes bob { to { transform: translateY(-2px); } }
  .pat { width: 52px; height: 5px; background: #0002; border-radius: 3px; overflow: hidden; margin-top: 3px; }
  .pat i { display: block; height: 100%; transform-origin: left; transition: background .5s; }
  .face { width: clamp(50px, 9dvh, 66px); margin-bottom: -6px; }
  .face :global(svg) { width: 100%; height: auto; }
  .emo { position: absolute; right: -6px; bottom: 34px; width: 22px; height: 22px; animation: emo .5s cubic-bezier(.3, 1.6, .5, 1); }
  @keyframes emo { from { transform: scale(0); } }
  .cust.match .bub { outline: 3px solid var(--ok); }
  .cust.hint .bub, .cust.match.hint .bub { outline: 3px solid #ffb13b; animation: hintp 1s ease-in-out infinite; }
  .fx { position: absolute; bottom: 70%; left: calc((var(--slot) + .5) * 100% / var(--n)); transform: translateX(-50%); font-weight: 900; font-size: 18px; color: #1f9a46; text-shadow: 0 2px 0 #fff; pointer-events: none; animation: fxup 1.3s ease-out forwards; white-space: nowrap; z-index: 3; }
  .fx.tip { color: #e08a00; }
  .fx.bad { color: #c0392b; font-size: 14px; }
  @keyframes fxup { from { transform: translate(-50%, 10px) scale(.7); opacity: 0; } 15% { transform: translate(-50%, 0) scale(1.1); opacity: 1; } to { transform: translate(-50%, -30px); opacity: 0; } }
  .counter { position: absolute; left: 0; right: 0; bottom: 0; height: 26px; background: linear-gradient(#a06a42, var(--wood)); border-top: 3px solid #c48d5f; display: flex; align-items: center; gap: 4px; padding: 0 8px; }
  .crew { display: flex; margin-left: auto; align-items: flex-end; }
  .sf { display: block; }
  .sf.busy { animation: work .35s ease-in-out infinite alternate; }
  @keyframes work { to { transform: translateY(-3px) rotate(-5deg); } }

  /* 手元 */
  .hand { display: flex; align-items: center; gap: 6px; background: #0003; border-radius: 12px; padding: 4px 6px; color: var(--cream); flex: none; }
  .hl { font-size: 11px; font-weight: 800; writing-mode: vertical-rl; letter-spacing: 2px; opacity: .8; }
  .slot { flex: 1; max-width: 110px; height: 52px; border-radius: 10px; border: 2px dashed #ffffff33; display: grid; place-items: center; }
  .slot.on { border: 2px solid #ffffff55; background: #ffffff14; }
  .hi { display: flex; align-items: center; gap: 2px; animation: grab .25s cubic-bezier(.3, 1.6, .5, 1); }
  .hi small { font-size: 10px; font-weight: 700; line-height: 1.1; max-width: 52px; }
  @keyframes grab { from { transform: scale(.4); } }
  .crew + .trash { margin-left: 0; }
  .trash { margin-left: auto; width: 44px; height: 44px; border-radius: 10px; border: 0; background: #ffffff22; font-size: 20px; cursor: pointer; }
  .trash:disabled { opacity: .3; }
  .trash.hint { animation: hintp 1s ease-in-out infinite; outline: 3px solid #ffb13b; }

  /* 作業台 */
  .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); grid-auto-rows: minmax(0, 1fr); gap: 6px; }
  .stw { position: relative; min-height: 0; }
  .st {
    position: relative; width: 100%; height: 100%; border: 0; border-radius: 14px; background: var(--cream); cursor: pointer;
    display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4px 3px 7px; gap: 0;
    box-shadow: 0 4px 0 #2e1b10; transition: transform .06s, box-shadow .06s; overflow: hidden; max-height: 170px;
  }
  .st:active { transform: translateY(3px); box-shadow: 0 1px 0 #2e1b10; }
  .st.ready { background: #fff1c9; }
  .st.hint { outline: 4px solid #ffb13b; animation: hintp 1s ease-in-out infinite; z-index: 1; }
  @keyframes hintp { 50% { outline-color: #ffe08a; } }
  .art { width: min(56px, 70%); aspect-ratio: 1; flex: 0 1 auto; min-height: 0; }
  .art.pop { animation: popa .35s cubic-bezier(.3, 1.8, .5, 1); }
  @keyframes popa { from { transform: scale(.75); } }
  .nm { font-size: 11px; font-weight: 800; color: var(--wood); line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .ss { font-size: 12px; font-weight: 800; line-height: 1.2; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .bar { position: absolute; left: 10px; right: 10px; bottom: 4px; height: 4px; border-radius: 2px; background: #0001; overflow: hidden; opacity: 0; }
  .bar.show { opacity: 1; }
  .bar i { display: block; height: 100%; background: #e0892f; transform-origin: left; }
  .autob { position: absolute; top: 4px; right: 4px; font-size: 8px; font-weight: 900; background: #2f8f5b; color: #fff; padding: 1px 4px; border-radius: 4px; letter-spacing: .5px; }
  .steps { display: flex; gap: 2px; margin-top: 1px; }
  .steps i { font-style: normal; font-size: 9px; font-weight: 800; width: 15px; height: 15px; border-radius: 50%; display: grid; place-items: center; background: #0000000f; color: #0005; }
  .steps i.on { background: #8a5530; color: #fff; }
  .steps i.now { background: #e0892f; color: #fff; animation: hintp 1s infinite; }
  .dump { position: absolute; top: 3px; left: 3px; border: 0; border-radius: 6px; background: #c0392b; color: #fff; font-size: 10px; font-weight: 800; padding: 3px 6px; cursor: pointer; z-index: 2; }
  .dump.hint { outline: 3px solid #ffb13b; }

  .foot { display: flex; align-items: center; gap: 8px; flex: none; }
  .shopbtn { flex: 1; min-height: 46px; background: #ffd27a; color: var(--ink); position: relative; box-shadow: 0 4px 0 #2e1b10; }
  .shopbtn.glow { background: #ffc23d; animation: sglow 1.4s ease-in-out infinite; }
  @keyframes sglow { 50% { background: #ffe08a; } }
  .dot { position: absolute; top: 6px; right: 12px; width: 10px; height: 10px; border-radius: 50%; background: #e74c3c; }
  .rep { color: #ffe08a; font-weight: 800; background: #0003; border-radius: 999px; padding: 8px 12px; white-space: nowrap; }

  .toast { position: absolute; left: 50%; top: 42%; transform: translateX(-50%); background: #2b1a10ee; color: #fff; padding: 10px 16px; border-radius: 12px; font-weight: 800; font-size: 14px; z-index: 30; pointer-events: none; animation: tin .2s ease-out; white-space: nowrap; }
  @keyframes tin { from { opacity: 0; transform: translate(-50%, 8px); } }

  /* 重ね表示 */
  .ov { position: absolute; inset: 0; z-index: 40; background: #1b0f08aa; display: grid; place-items: center; padding: 16px; animation: fade .2s; }
  @keyframes fade { from { opacity: 0; } }
  .card { background: var(--cream); border-radius: 22px; padding: 22px 20px; width: min(340px, 100%); display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; box-shadow: 0 6px 0 #2e1b10; animation: cin .3s cubic-bezier(.3, 1.4, .5, 1); }
  @keyframes cin { from { transform: scale(.85); opacity: 0; } }
  .card h2 { font-size: 20px; }
  .card .btn, .title .btn { width: 100%; }
  .big { font-size: 48px; line-height: 1; }
  .go { background: #e0892f; color: #fff; box-shadow: 0 4px 0 #8a4f17; }
  .ghost { background: #0000000f; color: var(--ink); box-shadow: none; }
  .danger { background: #c0392b; color: #fff; box-shadow: 0 4px 0 #7a2219; }
  .result dl { display: grid; grid-template-columns: auto auto; gap: 4px 14px; margin: 4px 0 6px; text-align: left; }
  .result dt { color: var(--wood); font-weight: 700; font-size: 13px; }
  .result dd { margin: 0; font-weight: 900; text-align: right; font-variant-numeric: tabular-nums; }
  .result dd small { font-weight: 600; font-size: 11px; color: #a33; }
  .news .nnew { background: #e74c3c; color: #fff; font-weight: 900; border-radius: 999px; padding: 2px 12px; font-size: 12px; letter-spacing: 1px; }
  .news ol { text-align: left; margin: 0; padding-left: 22px; font-weight: 700; font-size: 14px; display: flex; flex-direction: column; gap: 4px; }
  .ovbg { position: absolute; inset: 0; border: 0; background: none; cursor: default; }
  .sheet { position: relative; background: var(--cream); border-radius: 22px; width: min(460px, 100%); max-height: 86dvh; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; animation: cin .25s; }
  .sh { display: flex; align-items: center; gap: 8px; }
  .sh h2 { flex: 1; font-size: 18px; }
  .sh .coins { background: var(--wood); }
  .x { border: 0; background: #0000000f; width: 36px; height: 36px; border-radius: 50%; font-size: 16px; cursor: pointer; }
  .own { font-size: 12px; color: var(--wood); font-weight: 700; }
  .empty { padding: 16px 0; text-align: center; color: var(--wood); font-weight: 700; }
  .item { display: flex; align-items: center; gap: 10px; background: #fff; border-radius: 14px; padding: 10px; box-shadow: 0 2px 0 #0001; }
  .ii { font-size: 30px; width: 40px; text-align: center; }
  .id { flex: 1; display: flex; flex-direction: column; min-width: 0; }
  .id b { font-size: 15px; } .id small { font-size: 12px; color: #7a5a44; line-height: 1.35; }
  .cat { font-size: 10px; font-weight: 800; color: #fff; background: var(--wood); align-self: flex-start; padding: 0 6px; border-radius: 4px; }
  .buy { min-height: 40px; padding: 0 12px; background: #e0892f; color: #fff; box-shadow: 0 3px 0 #8a4f17; font-size: 14px; white-space: nowrap; }
  .buy:disabled { background: #d8cbbb; color: #fff; box-shadow: 0 3px 0 #b5a796; }
  .note { font-size: 11px; color: #9a7a64; text-align: center; }

  /* タイトル */
  .title { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 24px; color: var(--cream); text-align: center;
    background: radial-gradient(circle at 50% 30%, #8a5530, #3a2012 70%); }
  .title .back.btn { width: 40px; position: absolute; top: calc(var(--safe-t) + 10px); left: calc(var(--safe-l) + 10px); }
  .tart { animation: float 3s ease-in-out infinite; filter: drop-shadow(0 8px 0 #0003); }
  @keyframes float { 50% { transform: translateY(-8px); } }
  .title h1 { font-size: 36px; letter-spacing: 2px; text-shadow: 0 3px 0 #0005; }
  .sub { font-size: 14px; opacity: .9; line-height: 1.7; }
  .tbtns { display: flex; flex-direction: column; gap: 14px; width: min(280px, 100%); margin-top: 8px; }
  .tbtns .btn { flex-direction: column; gap: 0; min-height: 56px; font-size: 18px; }
  .tbtns small { font-size: 11px; font-weight: 700; opacity: .85; }
  .tbtns .ghost { color: var(--cream); background: #ffffff1a; min-height: 44px; font-size: 15px; }
  .tnote { font-size: 12px; opacity: .7; }
</style>
