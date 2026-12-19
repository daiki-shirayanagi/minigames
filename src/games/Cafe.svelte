<script>
  import { onMount } from 'svelte';
  import * as G from './cafe/engine.js';
  import Cup from './cafe/Cup.svelte';
  import Art from './cafe/Art.svelte';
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
  let pop = $state({}); // 仕上がったときのぴょこん
  let now = $state(0), lastAct = 0;
  let muted = $state(false);
  let root;
  const audio = createAudio();
  muted = audio.muted;

  const running = $derived(started && !paused && !shopOpen && !news && S.phase === 'open');

  // ---------- 表示用 ----------
  const lay = $derived(G.layout(S));
  const cap = $derived(G.slotCap(S));
  const nSeats = $derived(G.seats(S));
  const shop = $derived(G.shopList(S));
  const canBuy = $derived(shop.some((x) => S.coins >= x.price));
  const total = G.SHOP.filter((x) => !x.max).length;
  const adv = $derived(running && !drag ? G.advise(S) : null);
  const menu = $derived(G.menuOf(S));
  const newest = $derived(menu.length > 1 ? menu[menu.length - 1] : null);
  const focusNew = $derived(!!newest && (S.servedBy[newest] || 0) < 2);
  const hintOn = $derived(!!adv && (S.served < 3 || focusNew || now - lastAct > 6));
  const STAFF = [
    { id: 'hall', name: 'ホール', busy: () => !!S.staff.hall },
    { id: 'dripStaff', name: 'ドリップ', busy: () => !!S.staff.drip || (S.st.machine.busy > 0 && G.lv(S, 'dripStaff') > 0) },
    { id: 'patissier', name: 'パティシエ', busy: () => S.st.oven.busy > 0 },
    { id: 'barista', name: 'バリスタ', busy: () => !!S.staff.barista },
  ];
  const staff = $derived(STAFF.filter((x) => G.lv(S, x.id) > 0));

  // 次にやることの一言
  function tipText(a) {
    const d = S.st.dripper;
    if (!a) {
      if (d.step === 'bloom') return 'じっくり蒸らし中… ふくらむのを待とう';
      if (d.step === 'drip') return 'ぽたぽた落ちるのを待とう';
      if (S.st.grinder.busy) return '豆を挽いているところ';
      if (S.st.kettle.heat) return 'お湯を沸かしているところ';
      return S.cust.length ? 'ちょっと待とう' : 'お客さんを待とう';
    }
    const k = `${a.from}>${a.to.replace(/:\d+$/, '')}`;
    const T = {
      'beans>grinder': '豆をグラインダーへ運ぼう',
      'paper>dripper': 'ペーパーをドリッパーへ',
      'dose>dripper': '挽いた粉をドリッパーへ',
      'dripper>server': 'ドリッパーをサーバーの上へ',
      'dripper>stand': 'ドリッパーをいったん置き台へ',
      'dripper>trash': '使ったペーパーをゴミ箱へ',
      'kettle>dripper': d.step === 'pour' ? 'もう一度ケトルで、たっぷり注ごう' : 'ケトルをドリッパーの上で持って、少し注ごう（蒸らし）',
      'cups>server': 'カップをサーバーへ（注ぐ）',
      'slot>cust': 'カップをお客さんへ渡そう',
      'slot>trash': 'いらないカップはゴミ箱へ',
      'ice>server': 'アイス用に、先に氷をサーバーへ',
      'server>trash': 'サーバーの中身を捨てて切りかえよう',
      'dose>machine': '粉をコーヒーマシンへ',
      'dose>espresso': '粉をエスプレッソマシンへ',
      'cups>espresso': 'カップをエスプレッソマシンへ',
      'shotOut>slots': 'エスプレッソを受け渡し台へ',
      'milk>wand': 'ミルクをスチームノズルへ（泡立てる）',
      'pitcher>slot': '泡ミルクをエスプレッソへ注ごう',
      'ice>slot': 'エスプレッソに氷を',
      'milk>slot': '冷たいミルクを注ごう',
      'choco>slot': 'エスプレッソにチョコを',
      'dough>oven': '生地をオーブンへ',
      'case>cust': 'ケーキをお客さんへ',
    };
    return T[k] || '';
  }
  const goal = $derived.by(() => {
    if (S.served < 3) return { tut: true, text: drag?.src === 'kettle' ? (drag.pouring ? 'そのまま注ごう…' : 'ドリッパーの上で持っていよう') : drag ? '置く場所まで運ぼう' : tipText(adv) };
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
  const lookOf = (c) => c.look || makeLook(seeded(c.id));
  const moodOf = (c) => {
    if (c.mood === 'angry') return 'angry';
    if (c.mood) return 'happy';
    const r = c.pat / c.patMax;
    return r > 0.5 ? 'ok' : r > 0.25 ? 'meh' : 'bad';
  };
  const patColor = (r) => (r > 0.5 ? '#5ccf7a' : r > 0.25 ? '#ffc43d' : '#ff5d5d');
  const prog = (o, k, total) => (o[k] > 0 ? 1 - o[k] / total : null);

  // ---------- ドラッグ ----------
  let drag = $state(null); // { src, x, y, sx, sy, moved, over, pouring }
  let pourMsgAt = 0;
  // ドラッグ中、置ける場所を光らせる
  const can = (tgt) => !!drag && drag.moved && G.check(S, drag.src, tgt).ok;
  const isOver = (tgt) => !!drag && drag.over === tgt;
  function down(e, src) {
    if (!running || drag || e.button > 0) return;
    audio.unlock();
    e.preventDefault();
    if (!G.canDrag(S, src)) { idleTip(src); return; }
    drag = { src, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, over: null, pouring: false, id: e.pointerId };
    if (src === 'kettle') S.dragKettle = true;
  }
  function targetAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      const t = el.closest?.('[data-drop]')?.dataset.drop;
      if (t && t !== drag.src) return t;
    }
    return null;
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.moved && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 6) drag.moved = true;
    drag.over = drag.moved ? targetAt(drag.x, drag.y) : null;
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { src, over, moved } = drag;
    drag = null; S.dragKettle = false;
    lastAct = now;
    if (!moved) { idleTip(src); return; }
    if (!over || src === 'kettle') return;
    const r = G.drop(S, src, over, emit);
    if (!r.ok && r.msg) { say(r.msg); audio.play('no'); }
  }
  function idleTip(src) {
    const msg = {
      kettle: S.st.kettle.heat ? 'お湯を沸かしているところ' : 'ケトルを持ってドリッパーの上へ。持っている間お湯が注がれる',
      dose: '豆をグラインダーへ入れると粉ができる',
      server: 'カップをサーバーへドラッグすると注げる',
      shotOut: 'まだ抽出していないよ',
      pitcher: 'ミルクをスチームノズルへドラッグして泡立てよう',
      case: 'オーブンでケーキを焼こう',
      dripper: 'ドリップ中は動かせないよ',
    }[src] || `${G.LABEL[src] || 'カップ'}をドラッグして運ぼう`;
    say(msg);
  }
  // ゴーストの絵
  const ghostKind = (src) => (['beans', 'paper', 'cups', 'ice', 'milk', 'choco', 'dough', 'dose', 'dripper', 'kettle', 'server', 'pitcher'].includes(src) ? src : null);

  // ---------- ヒントの指 ----------
  let finger = $state(null);
  function placeFinger() {
    if (!hintOn || !root || drag) { finger = null; return; }
    const r0 = root.getBoundingClientRect();
    const q = (sel) => root.querySelector(sel)?.getBoundingClientRect();
    const a = q(`[data-src="${adv.from}"]`);
    const to = adv.to === 'slots' ? `[data-drop^="slot:"]:not(.full)` : `[data-drop="${adv.to}"]`;
    const b = q(to);
    if (!a || !b) { finger = null; return; }
    finger = { x1: a.left + a.width / 2 - r0.left, y1: a.top + a.height / 2 - r0.top, x2: b.left + b.width / 2 - r0.left, y2: b.top + b.height / 2 - r0.top, hold: !!adv.hold, key: adv.from + adv.to };
  }

  // ---------- 操作の結果 ----------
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
    if (e === 'close') save();
    audio.play(e === 'staffServe' ? 'give' : e);
  }
  let fxId = 0;
  function addFx(slot, text, kind) {
    const id = ++fxId;
    fx = [...fx, { id, slot, text, kind }];
    setTimeout(() => (fx = fx.filter((f) => f.id !== id)), 1300);
  }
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
    try { const s = $state.snapshot(S); delete s.dragKettle; localStorage.setItem(G.SAVE_KEY, JSON.stringify(s)); } catch {}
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
    window.__cafeAdv = () => (running ? G.advise(S) : null); // 自動テスト用
    try {
      saved = JSON.parse(localStorage.getItem(G.SAVE_KEY));
      if (saved) saveInfo = { day: saved.day, coins: saved.coins, served: saved.served };
    } catch {}
    let raf, last = performance.now(), fT = 0;
    const loop = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t; now = t / 1000;
      if (running) {
        G.tick(S, dt, emit);
        // ケトルをドリッパー（サーバー）の上で持っている間は注ぐ
        if (drag?.src === 'kettle' && drag.moved && (drag.over === 'dripper' || drag.over === 'server')) {
          const r = G.pour(S, dt, emit);
          drag.pouring = r.ok;
          if (!r.ok && r.msg && now - pourMsgAt > 1.5) { pourMsgAt = now; say(r.msg); }
          if (r.ok && now - pourMsgAt > 0.6) { pourMsgAt = now; audio.play('pour'); }
        } else if (drag) drag.pouring = false;
      }
      if ((fT -= dt) <= 0) { fT = 0.25; placeFinger(); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const iv = setInterval(() => { if (running) save(); }, 3000);
    const vis = () => { if (document.hidden) { if (started && S.phase === 'open') paused = true; drag = null; save(); } };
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

<svelte:window onkeydown={key} onpointermove={move} onpointerup={up} onpointercancel={up} />

{#snippet tool(id, kind, label, extra = '')}
  <div class="tool {extra}" role="button" tabindex="-1" aria-label={G.LABEL[id]} data-src={id} class:hint={finger && adv?.from === id}
    class:off={drag?.src === id && drag.moved} onpointerdown={(e) => down(e, id)}>
    {#key pop[id]}<div class="ta" class:pop={pop[id]}><Art {kind} st={S.st} /></div>{/key}
    {#if label}<span class="tl">{label}</span>{/if}
  </div>
{/snippet}
{#snippet bar(p)}
  <div class="bar" class:show={p !== null}><i style="transform:scaleX({p ?? 0})"></i></div>
{/snippet}

<div class="game" bind:this={root} style="--accent:{game.color}" class:dragging={!!drag}>
  {#if !started}
    <div class="title">
      <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
      <div class="tart"><Cup k="latte" size={120} /></div>
      <h1>ひだまりカフェ</h1>
      <p class="sub">豆を挽いて、ハンドドリップで一杯ずつ。<br />道具をドラッグして、お店を育てよう。</p>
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
            <div class="cust" data-drop={c && !c.leave ? 'cust:' + c.id : undefined}
              class:can={c && can('cust:' + c.id)} class:over={c && isOver('cust:' + c.id)}>
              {#if c}
                {#key c.id}
                  <div class="cin" class:leave={c.leave} class:angry={c.mood === 'angry'}>
                    <div class="bub">
                      {#each orderView(c) as o}
                        <span class="oi {o.s}"><Cup k={o.k} size={30} />{#if o.s === 'got'}<i>✓</i>{:else if o.s === 'coming'}<i class="run">…</i>{/if}</span>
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
            </div>
          {/each}
          {#each fx as f (f.id)}
            <div class="fx {f.kind}" style="--slot:{f.slot}">{f.text}</div>
          {/each}
        </div>
        <div class="counter"></div>
      </div>

      <!-- 受け渡し台 -->
      <div class="pass">
        <span class="hl">受け渡し</span>
        {#each Array(cap) as _, i}
          {@const k = S.slots[i]}
          <div class="slot" role="button" tabindex="-1" aria-label="受け渡し台" class:full={!!k} data-drop={'slot:' + i} data-src={k ? 'slot:' + i : undefined}
            class:can={can('slot:' + i)} class:over={isOver('slot:' + i)} class:hint={finger && adv?.from === 'slot:' + i}
            class:off={drag?.src === 'slot:' + i && drag.moved} onpointerdown={(e) => k && down(e, 'slot:' + i)}>
            {#if k}{#key k}<div class="hi"><Cup {k} size={38} /><small>{G.ITEM_NAME[k]}</small></div>{/key}{/if}
          </div>
        {/each}
        {#if staff.length}<div class="crew">{#each staff as s (s.id)}<span class="sf" class:busy={s.busy()} title={s.name}><Person look={STAFF_LOOK[s.id]} mood={s.busy() ? 'ok' : 'happy'} size={staff.length > 2 ? 24 : 30} /></span>{/each}</div>{/if}
        <div class="trash" data-drop="trash" class:can={can('trash')} class:over={isOver('trash')}><Art kind="trash" /></div>
      </div>

      <!-- 作業台 -->
      <div class="bench">
        <div class="shelf">
          {#each lay.shelf as id (id)}{@render tool(id, id, G.LABEL[id], 'small')}{/each}
        </div>
        <div class="row">
          {#each lay.row1 as id (id)}
            <div class="spot" data-drop={id} class:can={can(id)} class:over={isOver(id)}>
              {#if id === 'grinder'}
                <div class="base"><Art kind="grinder" st={S.st} />
                  {#if S.st.grinder.dose > 0}
                    <div class="onit dose">{@render tool('dose', 'dose', '')}{#if S.st.grinder.dose > 1}<b class="cnt">×{S.st.grinder.dose}</b>{/if}</div>
                  {/if}
                </div>
                {@render bar(prog(S.st.grinder, 'busy', G.T.grind))}
                <span class="sl">グラインダー{#if G.has(S, 'grinder')}<em>AUTO</em>{/if}</span>
              {:else if id === 'stand'}
                <div class="base"><Art kind="stand" />
                  {#if S.st.dripper.at === 'stand'}<div class="onit drip" data-drop="dripper" class:can={can('dripper')} class:over={isOver('dripper')}>{@render tool('dripper', 'dripper', '')}</div>{/if}
                </div>
                <span class="sl">ドリッパー</span>
              {:else if id === 'server'}
                <div class="base srv" role="button" tabindex="-1" aria-label="サーバー" data-src="server" class:off={drag?.src === 'server' && drag.moved} onpointerdown={(e) => down(e, 'server')}>
                  {#key pop.server}<div class="ta" class:pop={pop.server}><Art kind="server" st={S.st} /></div>{/key}
                  {#if S.st.dripper.at === 'server'}
                    <div class="onit drip top" data-drop="dripper" class:can={can('dripper')} class:over={isOver('dripper')}>{@render tool('dripper', 'dripper', '')}</div>
                  {/if}
                </div>
                {#if S.st.dripper.at === 'server'}
                  {@const d = S.st.dripper}
                  {#if d.grounds}
                    <div class="gauge"><i style="height:{Math.min(1, d.water) * 100}%"></i><b style="bottom:{G.T.bloomAt * 100}%"></b></div>
                  {/if}
                  {@render bar(d.step === 'bloom' ? 1 - d.t / G.T.bloom : d.step === 'drip' ? 1 - d.t / G.T.drip : null)}
                {/if}
                {@render bar(prog(S.st.machine, 'busy', G.T.machine))}
                <span class="sl">{S.st.server.n ? `${S.st.server.kind === 'iced' ? 'アイス' : 'ホット'} ×${S.st.server.n}` : S.st.server.ice ? '氷入り' : 'サーバー'}</span>
              {:else if id === 'stove'}
                <div class="base"><Art kind="stove" st={S.st} />
                  {#if !(drag?.src === 'kettle' && drag.moved)}<div class="onit ket">{@render tool('kettle', 'kettle', '')}</div>{/if}
                </div>
                {@render bar(prog(S.st.kettle, 'heat', G.has(S, 'kettle') ? G.T.kettleHeatFast : G.T.kettleHeat))}
                <span class="sl">ケトル</span>
              {:else if id === 'machine'}
                <div class="base"><Art kind="machine" st={S.st} /></div>
                {@render bar(prog(S.st.machine, 'busy', G.T.machine))}
                <span class="sl">コーヒーマシン{#if G.has(S, 'dripStaff')}<em>AUTO</em>{/if}</span>
              {/if}
            </div>
          {/each}
        </div>
        {#if lay.row2.length}
          <div class="row r2">
            {#each lay.row2 as id (id)}
              <div class="spot" data-drop={id} class:can={can(id)} class:over={isOver(id)}>
                {#if id === 'espresso'}
                  <div class="base"><Art kind="espresso" st={S.st} />
                  {#if S.st.espresso.out > 0}
                    <div class="onit shot" role="button" tabindex="-1" aria-label="エスプレッソ" data-src="shotOut" class:hint={finger && adv?.from === 'shotOut'} class:off={drag?.src === 'shotOut' && drag.moved} onpointerdown={(e) => down(e, 'shotOut')}>
                      <Cup k="shot" size={34} />{#if S.st.espresso.out > 1}<b class="cnt">×{S.st.espresso.out}</b>{/if}
                    </div>
                  {/if}
                  </div>
                  {@render bar(prog(S.st.espresso, 'busy', G.T.esp))}
                  <span class="sl">エスプレッソ{#if G.has(S, 'autoEsp')}<em>AUTO</em>{/if}</span>
                {:else if id === 'wand'}
                  <div class="base"><Art kind="wand" st={S.st} />
                    {#if S.st.pitcher.foam}<div class="onit pit">{@render tool('pitcher', 'pitcher', '')}</div>{/if}
                  </div>
                  {@render bar(prog(S.st.pitcher, 'busy', G.T.steam))}
                  <span class="sl">スチーム{#if G.has(S, 'steamer')}<em>AUTO</em>{/if}</span>
                {:else if id === 'oven'}
                  <div class="base"><Art kind="oven" st={S.st} /></div>
                  {@render bar(prog(S.st.oven, 'busy', G.T.oven))}
                  <span class="sl">オーブン{#if G.has(S, 'patissier')}<em>AUTO</em>{/if}</span>
                {:else if id === 'case'}
                  <div class="base">{@render tool('case', 'case', '')}</div>
                  <span class="sl">ケーキ ×{S.st.case.n}</span>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <div class="foot">
        <button class="btn shopbtn" class:glow={canBuy} onclick={() => (shopOpen = true)}>🛒 お店を育てる{#if canBuy}<span class="dot"></span>{/if}</button>
        <span class="rep">⭐ {S.rep}</span>
      </div>
    </div>

    {#if drag?.moved}
      {@const gk = ghostKind(drag.src)}
      <div class="ghost" class:pour={drag.src === 'kettle' && (drag.over === 'dripper' || drag.over === 'server')} class:kettle={drag.src === 'kettle'} style="left:{drag.x}px;top:{drag.y}px">
        {#if gk}<Art kind={gk} st={S.st} pouring={drag.pouring} />{:else}<Cup k={G.itemOf(S, drag.src)} size={56} />{/if}
      </div>
    {/if}
    {#if finger}
      {#key finger.key}
        <div class="finger" class:hold={finger.hold} style="--x1:{finger.x1}px;--y1:{finger.y1}px;--x2:{finger.x2}px;--y2:{finger.y2}px">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 30 C8 26 5 21 5 18 c0 -2 3 -2 4 0 l2 3 V5 c0 -3 4 -3 4 0 v9 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v1 c0 -2 4 -2 4 0 v7 c0 4 -2 7 -4 9 Z" fill="#fff" stroke="#3b2416" stroke-width="1.6" stroke-linejoin="round" /></svg>
        </div>
      {/key}
    {/if}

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
  .fx { position: absolute; bottom: 70%; left: calc((var(--slot) + .5) * 100% / var(--n)); transform: translateX(-50%); font-weight: 900; font-size: 18px; color: #1f9a46; text-shadow: 0 2px 0 #fff; pointer-events: none; animation: fxup 1.3s ease-out forwards; white-space: nowrap; z-index: 3; }
  .fx.tip { color: #e08a00; }
  .fx.bad { color: #c0392b; font-size: 14px; }
  @keyframes fxup { from { transform: translate(-50%, 10px) scale(.7); opacity: 0; } 15% { transform: translate(-50%, 0) scale(1.1); opacity: 1; } to { transform: translate(-50%, -30px); opacity: 0; } }
  .counter { position: absolute; left: 0; right: 0; bottom: 0; height: 26px; background: linear-gradient(#a06a42, var(--wood)); border-top: 3px solid #c48d5f; display: flex; align-items: center; gap: 4px; padding: 0 8px; }
  .crew { display: flex; margin-left: auto; align-items: flex-end; }
  .sf { display: block; }
  .sf.busy { animation: work .35s ease-in-out infinite alternate; }
  @keyframes work { to { transform: translateY(-3px) rotate(-5deg); } }

  /* 受け渡し台 */
  .pass { display: flex; align-items: center; gap: 6px; background: #0003; border-radius: 12px; padding: 4px 6px; color: var(--cream); flex: none; }
  .hl { font-size: 10px; font-weight: 800; writing-mode: vertical-rl; letter-spacing: 1px; opacity: .8; }
  .slot { flex: 1; max-width: 104px; height: 56px; border-radius: 10px; border: 2px dashed #ffffff33; display: grid; place-items: center; touch-action: none; }
  .slot.full { border: 2px solid #ffffff55; background: #ffffff14; cursor: grab; }
  .hi { display: flex; align-items: center; gap: 2px; animation: grab .25s cubic-bezier(.3, 1.6, .5, 1); pointer-events: none; }
  .hi small { font-size: 10px; font-weight: 700; line-height: 1.1; max-width: 52px; }
  @keyframes grab { from { transform: scale(.4); } }
  .trash { margin-left: auto; width: 50px; height: 50px; border-radius: 10px; padding: 4px; background: #ffffff18; }
  .crew + .trash { margin-left: 0; }
  .crew { display: flex; margin-left: auto; align-items: flex-end; }
  .sf { display: block; }
  .sf.busy { animation: work .35s ease-in-out infinite alternate; }
  @keyframes work { to { transform: translateY(-3px) rotate(-5deg); } }

  /* 作業台 */
  .bench { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 6px; border-radius: 16px; padding: 6px;
    background: linear-gradient(#8a5a3b, #6e4428); box-shadow: inset 0 3px 0 #a87650; }
  .shelf { flex: none; display: flex; justify-content: space-around; gap: 4px; background: #00000026; border-radius: 12px; padding: 4px 2px 2px; }
  .row { flex: 1.3; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 6px; }
  .row.r2 { flex: 1; }
  .spot { position: relative; min-height: 0; border-radius: 14px; background: #fff6e81f; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 16px; transition: background .15s, box-shadow .15s; }
  .spot { padding-top: 4px; }
  .base { position: relative; width: min(100%, 86px); aspect-ratio: 1; flex: none; }
  .base > :global(svg) { width: 100%; height: 100%; }
  .base.srv { cursor: grab; touch-action: none; }
  .ta { width: 100%; height: 100%; pointer-events: none; }
  .ta.pop { animation: popa .35s cubic-bezier(.3, 1.8, .5, 1); }
  @keyframes popa { from { transform: scale(.8); } }
  .sl { position: absolute; left: 0; right: 0; bottom: 2px; text-align: center; font-size: 11px; font-weight: 800; color: var(--cream); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sl em { font-style: normal; font-size: 8px; background: #2f8f5b; color: #fff; border-radius: 3px; padding: 0 3px; margin-left: 3px; vertical-align: 2px; }
  .tool { position: relative; touch-action: none; cursor: grab; display: flex; flex-direction: column; align-items: center; }
  .tool.small { width: 52px; }
  .tool.small .ta { width: 44px; height: 44px; }
  .tool .tl { font-size: 10px; font-weight: 800; color: var(--cream); line-height: 1.1; }
  .tool.off, .slot.off .hi, .onit.off, .base.off { opacity: .25; }
  .onit { position: absolute; }
  .onit .tool .ta { width: 100%; height: 100%; }
  .onit.dose { width: 42%; aspect-ratio: 1; right: -6%; bottom: 4%; }
  .onit.dose .tool, .onit.drip .tool, .onit.ket .tool, .onit.pit .tool { width: 100%; height: 100%; }
  .onit.drip { width: 92%; aspect-ratio: 1; left: 4%; bottom: 46%; border-radius: 12px; }
  .onit.drip.top { bottom: 72%; width: 84%; left: 8%; }
  .onit.ket { width: 92%; aspect-ratio: 1; left: 2%; bottom: 14%; }
  .onit.pit { width: 62%; aspect-ratio: 1; bottom: 6%; left: 2%; }
  .onit.shot { bottom: 6%; left: 50%; transform: translateX(-50%); touch-action: none; cursor: grab; }
  .cnt { position: absolute; right: -6px; top: -4px; background: #e0892f; color: #fff; font-size: 10px; border-radius: 999px; padding: 0 5px; }
  .gauge { position: absolute; left: 4px; top: 8px; bottom: 22px; width: 7px; border-radius: 4px; background: #0003; overflow: hidden; }
  .gauge i { position: absolute; left: 0; right: 0; bottom: 0; background: #7cc4ff; }
  .gauge b { position: absolute; left: 0; right: 0; height: 2px; background: #fff; }
  .bar { position: absolute; left: 12px; right: 12px; bottom: 15px; height: 4px; border-radius: 2px; background: #0003; overflow: hidden; opacity: 0; }
  .bar.show { opacity: 1; }
  .bar i { display: block; height: 100%; background: #ffc23d; transform-origin: left; }

  /* ドラッグ中: 置ける所を光らせる */
  .dragging * { cursor: grabbing; }
  .spot.can, .slot.can, .trash.can, .onit.drip.can { box-shadow: 0 0 0 3px #ffe08a inset; background: #ffe08a33; }
  .spot.over.can, .slot.over.can, .trash.over.can, .onit.drip.over.can { box-shadow: 0 0 0 4px #7fe0b8 inset; background: #7fe0b844; }
  .cust.can .bub { outline: 3px solid #ffe08a; }
  .cust.over.can .bub { outline: 4px solid #5ccf7a; }
  .hint { animation: hintp 1s ease-in-out infinite; }
  @keyframes hintp { 50% { filter: drop-shadow(0 0 6px #ffe08a) brightness(1.15); } }
  .ghost { position: fixed; z-index: 50; width: 76px; height: 76px; transform: translate(-50%, -60%) scale(1.05); pointer-events: none; filter: drop-shadow(0 8px 6px #0006); }
  .ghost.kettle { width: 92px; height: 92px; }
  .ghost.pour { transform: translate(-84%, -96%); }
  .finger { position: absolute; z-index: 45; width: 40px; height: 40px; pointer-events: none; left: 0; top: 0;
    animation: fing 1.8s ease-in-out infinite; filter: drop-shadow(0 3px 2px #0005); }
  @keyframes fing {
    0% { transform: translate(calc(var(--x1) - 12px), var(--y1)) scale(1); opacity: 0; }
    12% { opacity: 1; transform: translate(calc(var(--x1) - 12px), var(--y1)) scale(.85); }
    70% { transform: translate(calc(var(--x2) - 12px), var(--y2)) scale(.85); opacity: 1; }
    100% { transform: translate(calc(var(--x2) - 12px), var(--y2)) scale(1); opacity: 0; }
  }
  .finger.hold { animation: fingh 2.6s ease-in-out infinite; }
  @keyframes fingh {
    0% { transform: translate(calc(var(--x1) - 12px), var(--y1)); opacity: 0; }
    10% { opacity: 1; }
    40%, 85% { transform: translate(calc(var(--x2) - 12px), calc(var(--y2) - 20px)); opacity: 1; }
    100% { transform: translate(calc(var(--x2) - 12px), calc(var(--y2) - 20px)); opacity: 0; }
  }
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
