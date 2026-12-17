<script>
  import { onMount } from 'svelte';
  import { pwa } from '../pwa.svelte.js';
  import { SHOP_NAMES, DOW } from './cafe/data.js';
  import { fmtDate, fmtYm, dowOf, yen, man, durationText } from './cafe/sim.js';
  import * as T from './cafe/truckSim.js';

  let { game } = $props();

  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  let canvas, wrap, overlay;
  let engine = null;
  let loading = $state(true);
  let error = $state('');
  let muted = $state(ls.get('cafe-muted') === true);

  // 経営データ（truckSim が直接書き換えるので、変えたら rev を進めて画面に知らせる）
  let g = null;
  let rev = $state(0);
  // g は同じオブジェクトのまま中身だけ書き換わるので、rev が進むたびに浅いコピーを作って画面を更新させる
  const G = $derived((rev, g && { ...g }));
  const touch = () => rev++;
  let records = $state(ls.get(T.RECORDS_KEY) || []);

  let screen = $state('title'); // title / setup / prep / play / dayEnd / month / over / records / reports
  let hud = $state(null);
  let paused = $state(false);
  let dayResult = $state(null);
  let monthQueue = $state([]);
  let reportIdx = $state(0);
  let overRecord = $state(null);
  let confirmClose = $state(false);
  let confirmNew = $state(false);
  let ds = null;
  let shopName = $state(SHOP_NAMES[Math.floor(Math.random() * SHOP_NAMES.length)]);

  $effect(() => { pwa.atGameTitle = screen === 'title' || screen === 'records'; });

  onMount(() => {
    let ro, dead = false;
    import('./cafe/truck.js')
      .then(({ createTruck }) => {
        if (dead) return;
        engine = createTruck({ canvas, overlay, hooks: { hud: (h) => (hud = h), dayEnd: onDayEnd } });
        engine.setMuted(muted);
        const r = wrap.getBoundingClientRect();
        engine.resize(r.width, r.height);
        ro = new ResizeObserver(([e]) => engine.resize(e.contentRect.width, e.contentRect.height));
        ro.observe(wrap);
        g = ls.get(T.SAVE_KEY);
        if (g && g.v !== 2) g = null; // 店舗版の試作のセーブは読まない
        if (g && !g.owned) { g.owned = { espresso: true, prep: true }; g.prepMode = true; }
        if (g) { g.month.equip ??= 0; g.month.labor ??= 0; g.shift ??= null; if (g.totals.days > 0 && g.owned.iced === undefined) g.owned.iced = true; g.bestCups ??= 0; engine.setOwned(g.owned); } // 前の版のセーブは仕込みあり
        if (new URLSearchParams(location.search).has('debug')) window.__cafe = { engine, get g() { return g; } };
        touch();
        loading = false;
      })
      .catch((e) => { console.error(e); error = String(e?.message || e); loading = false; });
    const vis = () => { if (document.hidden && screen === 'play') setPause(true); };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; ro?.disconnect(); engine?.dispose(); document.removeEventListener('visibilitychange', vis); pwa.atGameTitle = false; };
  });

  const save = () => { if (g && !g.over) ls.set(T.SAVE_KEY, g); };
  function toggleMute() { muted = !muted; ls.set('cafe-muted', muted); engine?.setMuted(muted); }
  function addRecord(r) { records = [r, ...records].slice(0, 100); ls.set(T.RECORDS_KEY, records); }

  // ---- 画面遷移 ----
  function newGameFlow() { if (g) { confirmNew = true; return; } screen = 'setup'; }
  function closeAndNew() {
    addRecord(T.makeRecord(g, 'closed'));
    ls.del(T.SAVE_KEY); g = null; touch();
    confirmNew = false;
    screen = 'setup';
  }
  function openShop() {
    g = T.newTruck(shopName.trim() || 'ほそぼそ珈琲');
    save(); touch();
    screen = 'prep';
  }
  function startPlay() {
    engine.audio.unlock();
    ds = structuredClone(g);
    const { prep, times, staff } = T.openDay(ds);
    const menu = T.menuOf(ds);
    engine.setOwned(ds.owned);
    // 最初の数日と、新しいものを手に入れた次の日は、画面の上に操作のヒントを出す
    const hints = g.totals.days < 3 || !!g.hintNext;
    ds.hintNext = false;
    engine.startDay(ds, { prep, times, menu, staff, hints });
    hud = null;
    setPause(false);
    screen = 'play';
  }
  function setPause(v) { paused = v; engine?.setPaused(v); }
  function retryDay() { setPause(false); engine.endDay(); ds = null; screen = 'prep'; }
  function onDayEnd(stats) {
    const res = T.closeDay(ds, stats);
    g = ds; ds = null; touch();
    save();
    dayResult = { ...g.last, closed: res.closed };
    monthQueue = res.months;
    screen = 'dayEnd';
  }
  function afterDay() {
    engine.endDay();
    if (monthQueue.length) { screen = 'month'; return; }
    toNext();
  }
  function afterMonth() {
    monthQueue = monthQueue.slice(1);
    if (!monthQueue.length) toNext();
  }
  function toNext() {
    if (g.over) {
      overRecord = T.makeRecord(g, 'bankrupt');
      addRecord(overRecord);
      ls.del(T.SAVE_KEY);
      screen = 'over';
      return;
    }
    screen = 'prep';
  }
  function closeShop() {
    overRecord = T.makeRecord(g, 'closed');
    addRecord(overRecord);
    ls.del(T.SAVE_KEY);
    g.over = { reason: 'closed' };
    confirmClose = false;
    screen = 'over';
  }
  function toTitle() {
    if (g?.over) { g = null; touch(); }
    screen = 'title';
  }

  function buyUnlock(id) { if (T.buyUnlock(g, id)) { g.hintNext = true; engine.setOwned(g.owned); save(); touch(); } }
  function setPrepMode(v) { g.prepMode = v; save(); touch(); }
  function setShift(v) { g.shift = v; save(); touch(); }
  function bumpPrep(dir) {
    g.prep = Math.max(T.TRUCK.prepStep, Math.min(T.TRUCK.prepMax, g.prep + dir * T.TRUCK.prepStep));
    save(); touch();
  }

  // ---- 操作 ----
  function act(k) { if (k === 'espresso' && !g?.owned?.espresso) return; if (engine?.act(k)) navigator.vibrate?.(8); }
  function onkeydown(e) {
    if (screen !== 'play' || paused) return;
    const k = { 1: 'order', 2: 'hot', 3: 'iced', 4: 'espresso', 5: 'hand' }[e.key];
    if (k) { e.preventDefault(); act(k); }
  }

  const rating = $derived(G ? T.rating(G) : null);
  const stars = (r) => '★★★★★'.slice(0, Math.round(r)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r));
  const dateText = (d) => `${fmtDate(d)}（${DOW[dowOf(d)]}）`;
  const reasonText = { bankrupt: '倒産', closed: '閉店' };
  const monthlyFixed = T.TRUCK.lease + T.TRUCK.misc;
</script>

<svelte:window {onkeydown} />


<div class="game" style="--accent:{game.color}">
  <div class="topbar">
    {#if !game.standalone}<a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>{/if}
    {#if screen === 'play' && hud}
      <div class="hudbar">
        <span class="pill clock"><b>{hud.clock}</b><i class="bar"><i style="width:{hud.progress * 100}%"></i></i></span>
        {#if hud.kits !== null}<span class="pill kits" class:low={hud.kits <= 3}>のこり <b>{hud.kits}</b>杯</span>{/if}
      </div>
      <button class="btn btn--icon" onclick={() => setPause(true)} aria-label="一時停止">Ⅱ</button>
    {:else if G && !['title', 'setup', 'records'].includes(screen)}
      <div class="hudbar">
        <span class="pill name">{G.name}</span>
        <span class="pill">現金 <b class:neg={G.cash < 0}>{man(G.cash)}</b></span>
      </div>
    {:else}
      <h1 class="title">ほそぼそ珈琲</h1>
    {/if}
    <button class="btn btn--icon" onclick={toggleMute} aria-label={muted ? '音を出す' : 'ミュート'}>{muted ? '🔇' : '🔊'}</button>
  </div>

  <div class="stage" bind:this={wrap}>
    <canvas bind:this={canvas}></canvas>
    <div class="overlay" bind:this={overlay}></div>
    {#if loading}<div class="cover"><p>キッチンカーを準備中…</p></div>{/if}
    {#if error}<div class="cover"><p>読み込みに失敗しました<br /><small>{error}</small></p></div>{/if}

    {#if screen === 'play' && hud}
      <div class="sales">売上 <b>{yen(hud.sales)}</b></div>
      {#if hud.hint}<div class="hint">{hud.hint}</div>{/if}
      {#if paused}
        <div class="cover">
          <h2>休憩中</h2>
          <button class="btn big" onclick={() => setPause(false)}>営業に戻る</button>
          <button class="btn btn--sub" onclick={retryDay}>今日を最初からやり直す</button>
          <p class="dim">やり直すと、今日の仕込みと売上はなかったことになります</p>
        </div>
      {/if}
    {/if}

    {#if !loading && !error && screen !== 'play'}
      <div class="panel-wrap">
        <div class="panel">
          {#if screen === 'title'}
            <h2 class="big">☕ ほそぼそ珈琲</h2>
            <p class="lead">キッチンカー1台から始めるコーヒー屋さん。注文を受けて、淹れて、渡す。現金が尽きたら倒産。</p>
            {#if G}<button class="btn wide" onclick={() => (screen = 'prep')}>続きから<small>{G.name}・{dateText(G.day)}</small></button>{/if}
            <button class="btn wide {G ? 'btn--sub' : ''}" onclick={newGameFlow}>新しく始める</button>
            <button class="btn wide btn--sub" onclick={() => (screen = 'records')}>経営の記録{records.length ? `（${records.length}）` : ''}</button>
            {#if confirmNew}
              <div class="confirm">
                <p>今の「{G.name}」をたたんで記録に残し、新しく始めます。</p>
                <div class="row2"><button class="btn btn--danger" onclick={closeAndNew}>たたんで始める</button><button class="btn btn--sub" onclick={() => (confirmNew = false)}>やめる</button></div>
              </div>
            {/if}

          {:else if screen === 'records'}
            <h2>経営の記録</h2>
            {#if !records.length}<p class="dim">まだ記録はありません。</p>{/if}
            {#each records as r}
              <div class="rec">
                <div class="rec-h"><b>{r.name}</b><span class="tag {r.reason}">{reasonText[r.reason]}</span></div>
                <div class="dim">{r.area}・{durationText(r.days)}（{r.opened}〜）</div>
                <div class="rec-n"><span>累計売上 <b>{man(r.totalSales)}</b></span><span>最高月商 <b>{man(r.bestMonth)}</b></span><span>お客さん <b>{r.customers.toLocaleString()}人</b></span></div>
              </div>
            {/each}
            <button class="btn wide btn--sub" onclick={() => (screen = 'title')}>もどる</button>

          {:else if screen === 'setup'}
            <h2>新しく始める</h2>
            <label class="field">お店の名前<input bind:value={shopName} maxlength="16" /></label>
            <div class="sum">
              <div><span>自己資金</span><b>{man(T.TRUCK.capital)}</b></div>
              <div><span>開業費（営業許可・備品）</span><b>−{man(T.TRUCK.opening)}</b></div>
              <div><span>毎月：車のリース・ガス・保険</span><b>{man(monthlyFixed)}</b></div>
              <div><span>毎日：出店料</span><b>{yen(T.TRUCK.fee)}</b></div>
            </div>
            <p class="dim">オフィス街の広場に、キッチンカーで出店します。朝と昼が混みます。</p>
            <button class="btn wide" onclick={openShop}>開業する</button>
            <button class="btn wide btn--sub" onclick={() => (screen = 'title')}>もどる</button>

          {:else if screen === 'prep' && G}
            <h2>{dateText(G.day)}</h2>
            <div class="stats">
              <div><span>現金</span><b class:neg={G.cash < 0}>{yen(G.cash)}</b></div>
              <div><span>評価</span><b>{rating ? `${stars(rating)}` : 'まだなし'}</b></div>
            </div>
            {#each T.UNLOCKS.filter((u) => T.unlockReady(G, u)) as u}
              <div class="unlock">
                <p class="new">🎉 目標達成！</p>
                <p class="ut">{u.done}</p>
                <p class="dim">{u.desc}</p>
                <button class="btn wide" disabled={G.cash < u.cost} onclick={() => buyUnlock(u.id)}>{u.cost ? `${u.title}を買う（${yen(u.cost)}）` : '使えるようにする'}</button>
                {#if G.cash < u.cost}<p class="dim">現金が足りません</p>{/if}
              </div>
            {/each}
            {#if G.owned.staff}
              <div class="prep">
                <p class="pl">アルバイト<small>呼んだ日だけバイト代がかかる</small></p>
                <div class="seg3">
                  <button class:sel={!G.shift} onclick={() => setShift(null)}>呼ばない<small>0円</small></button>
                  {#each Object.entries(T.SHIFTS) as [k, sh]}
                    <button class:sel={G.shift === k} onclick={() => setShift(k)}>{sh.name} {sh.from}〜{sh.to}時<small>{yen(T.shiftWage(k))}</small></button>
                  {/each}
                </div>
              </div>
            {/if}
            {#if G.owned.prep}
              <div class="prep">
                <div class="seg2">
                  <button class:sel={!G.prepMode} onclick={() => setPrepMode(false)}>おまかせ仕入れ<small>1杯{T.TRUCK.cupCost}円・売れた分だけ</small></button>
                  <button class:sel={G.prepMode} onclick={() => setPrepMode(true)}>まとめ仕込み<small>1杯{T.TRUCK.kitCost}円・余ると廃棄</small></button>
                </div>
                {#if G.prepMode}
                  <div class="stepper">
                    <button onclick={() => bumpPrep(-1)} aria-label="減らす">−</button>
                    <div><b>{G.prep}</b>杯分<small>{yen(G.prep * T.TRUCK.kitCost)}</small></div>
                    <button onclick={() => bumpPrep(1)} aria-label="増やす">＋</button>
                  </div>
                  {#if G.last}
                    <p class="yday">前回：<b>{G.last.customers}杯</b>売れた{#if G.last.soldout}・<b class="neg">{G.last.soldout}人</b>売り切れで帰った{/if}{#if G.last.left}・<b>{G.last.left}杯分</b>余った{/if}</p>
                  {/if}
                {/if}
              </div>
            {/if}
            {#if G.last && !G.prepMode}<p class="yday">前回：<b>{G.last.customers}杯</b>売れた{#if G.last.lost}・<b class="neg">{G.last.lost}人</b>が行列を見て帰った{/if}</p>{/if}
            {@const nx = T.nextUnlock(G)}
            {#if nx && !T.unlockReady(G, nx)}
              <div class="goal">
                <span class="gl">目標</span>
                <b class="gm">{nx.mission}</b>
                <i class="gbar"><i style="width:{Math.min(100, (nx.progress(G) / nx.goal) * 100)}%"></i></i>
                <small>{nx.left(G)}・達成すると{nx.reward}</small>
              </div>
            {/if}
            {#if G.last?.reviews?.length}
              <p class="sec">口コミ</p>
              {#each G.last.reviews.slice(0, 3) as r}<div class="rv"><span class="stars">{stars(r.stars)}</span>{r.text}</div>{/each}
            {/if}
            <button class="btn wide go" onclick={startPlay}>開店する</button>
            <div class="row2">
              <button class="btn btn--sub" disabled={!G.history.length} onclick={() => { reportIdx = G.history.length - 1; screen = 'reports'; }}>決算書</button>
              <button class="btn btn--sub" onclick={() => (screen = 'title')}>タイトルへ</button>
            </div>
            <button class="link" onclick={() => (confirmClose = true)}>店をたたむ…</button>
            {#if confirmClose}
              <div class="confirm">
                <p>「{G.name}」をたたんで記録に残します。この店の続きは遊べなくなります。</p>
                <div class="row2"><button class="btn btn--danger" onclick={closeShop}>たたむ</button><button class="btn btn--sub" onclick={() => (confirmClose = false)}>やめる</button></div>
              </div>
            {/if}

          {:else if screen === 'dayEnd' && dayResult}
            <h2>おつかれさま</h2>
            <p class="dim">{dateText(dayResult.day)}</p>
            <div class="stats">
              <div><span>売上</span><b>{yen(dayResult.sales)}</b></div>
              <div><span>売れた</span><b>{dayResult.customers}杯</b></div>
              {#if dayResult.prep !== null && dayResult.prep !== undefined && Number.isFinite(dayResult.prep)}
                <div><span>売り切れで帰った</span><b class:neg={dayResult.soldout}>{dayResult.soldout}人</b></div>
                <div><span>余った仕込み</span><b class:neg={dayResult.left > 0}>{dayResult.left}杯分</b></div>
              {/if}
              <div><span>待ちきれず帰った</span><b class:neg={dayResult.angry}>{dayResult.angry}人</b></div>
              <div><span>行列を見て帰った</span><b class:neg={dayResult.lost}>{dayResult.lost}人</b></div>
            </div>
            <p class="dim">出店料 {yen(T.TRUCK.fee)}{#if dayResult.wage}・バイト代 {yen(dayResult.wage)}{/if} を払いました。現金 {yen(G.cash)}</p>
            {#if dayResult.reviews.length}
              <p class="sec">口コミ</p>
              {#each dayResult.reviews.slice(0, 3) as r}<div class="rv"><span class="stars">{stars(r.stars)}</span>{r.text}</div>{/each}
            {/if}
            {#if dayResult.closed}<p class="dim">次の日（水曜）は定休日です</p>{/if}
            <button class="btn wide go" onclick={afterDay}>{monthQueue.length ? '月末のしめへ' : '次の日へ'}</button>

          {:else if (screen === 'month' && monthQueue.length) || (screen === 'reports' && G?.history.length)}
            {@const r = screen === 'month' ? monthQueue[0] : G.history[reportIdx]}
            <h2>{fmtYm(r.ym)}のしめ</h2>
            {#if screen === 'reports'}
              <div class="row2">
                <button class="btn btn--sub" disabled={reportIdx <= 0} onclick={() => reportIdx--}>‹ 前の月</button>
                <button class="btn btn--sub" disabled={reportIdx >= G.history.length - 1} onclick={() => reportIdx++}>次の月 ›</button>
              </div>
            {/if}
            <p class="dim">営業{r.days}日・{r.customers}杯</p>
            <div class="net" class:neg={r.pl.net < 0}>今月の利益 <b>{yen(r.pl.net)}</b></div>
            <p class="sec">損益計算書</p>
            <table class="fs">
              <tbody>
                <tr><td>売上</td><td>{yen(r.pl.sales)}</td></tr>
                <tr class="sub"><td>仕入れ（豆・牛乳・カップ）</td><td>−{yen(r.pl.material)}</td></tr>
                {#if r.pl.wasteCups}<tr class="note"><td>うち余って捨てた {r.pl.wasteCups}杯分</td><td>{yen(r.pl.waste)}</td></tr>{/if}
                <tr class="sub"><td>出店料</td><td>−{yen(r.pl.fee)}</td></tr>
                {#if r.pl.labor}<tr class="sub"><td>アルバイト代</td><td>−{yen(r.pl.labor)}</td></tr>{/if}
                <tr class="sub"><td>車のリース</td><td>−{yen(r.pl.lease)}</td></tr>
                <tr class="sub"><td>ガス・電気・保険</td><td>−{yen(r.pl.misc)}</td></tr>
                {#if r.pl.opening}<tr class="sub"><td>開業費</td><td>−{yen(r.pl.opening)}</td></tr>{/if}
                {#if r.pl.equip}<tr class="sub"><td>設備の購入</td><td>−{yen(r.pl.equip)}</td></tr>{/if}
                <tr class="tot"><td>利益</td><td class:neg={r.pl.net < 0}>{yen(r.pl.net)}</td></tr>
              </tbody>
            </table>
            <p class="sec">貸借対照表（月末）</p>
            <table class="fs">
              <tbody>
                <tr><td>現金（資産）</td><td class:neg={r.bs.cash < 0}>{yen(r.bs.cash)}</td></tr>
                <tr class="sub"><td>資本金</td><td>{yen(r.bs.capital)}</td></tr>
                <tr class="sub"><td>これまでの利益</td><td class:neg={r.bs.retained < 0}>{yen(r.bs.retained)}</td></tr>
              </tbody>
            </table>
            {#if screen === 'month'}
              {#if monthQueue.length === 1 && G.over}<p class="warn">月末の支払いで現金が足りなくなりました…</p>{/if}
              <button class="btn wide go" onclick={afterMonth}>{monthQueue.length === 1 && G.over ? '……' : '次へ'}</button>
            {:else}
              <button class="btn wide btn--sub" onclick={() => (screen = 'prep')}>もどる</button>
            {/if}

          {:else if screen === 'over' && overRecord}
            <h2 class="big">{overRecord.reason === 'bankrupt' ? '倒産' : 'おしまい'}</h2>
            <p class="lead">{overRecord.reason === 'bankrupt' ? '月末の支払いができず、キッチンカーを手放すことになった。' : 'のれんを下ろした。'}</p>
            <div class="rec">
              <div class="rec-h"><b>{overRecord.name}</b><span class="tag {overRecord.reason}">{reasonText[overRecord.reason]}</span></div>
              <div class="dim">{durationText(overRecord.days)}（{overRecord.opened}〜{overRecord.closed}）</div>
              <div class="rec-n"><span>累計売上 <b>{man(overRecord.totalSales)}</b></span><span>お客さん <b>{overRecord.customers.toLocaleString()}人</b></span></div>
            </div>
            <button class="btn wide" onclick={() => { toTitle(); screen = 'setup'; }}>新しく始める</button>
            <button class="btn wide btn--sub" onclick={() => { toTitle(); screen = 'records'; }}>経営の記録</button>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  {#if screen === 'play' && hud}
    <div class="acts" class:busy={hud.busy}>
      <button class="act" class:staffing={hud.staff} onclick={() => act('order')}>
        <span class="ic">{hud.staff ? '🙋' : '🧾'}</span><span class="lb">{#if hud.staff}バイト<br />おまかせ{:else}注文<br />会計{/if}</span>
        {#if hud.front !== null && !hud.staff}<i class="meter" style="--p:{hud.front}"></i>{/if}
      </button>
      {#each [['hot', '☕', 'ホット'], ['iced', '🧊', 'アイス'], ['espresso', '🥛', 'ラテ']].filter(([k]) => k === 'hot' || (k === 'iced' && G?.owned?.iced) || (k === 'espresso' && G?.owned?.espresso)) as [k, ic, lb]}
        {@const s = hud[k]}
        <button class="act" class:hot={s.done?.length} onclick={() => act(k)}>
          <span class="ic">{ic}</span><span class="lb">{lb}</span>
          <span class="st">
            {#each s.done ?? [] as x}<span class="ready">{x.icon}</span>{/each}
            {#each s.jobs as j}<span class="job" style="--p:{j.p}">{j.icon}</span>{/each}
            {#each s.pend.slice(0, 3) as x}<span class="pend">{x.icon}</span>{/each}{#if !s.pend.length && !s.jobs.length && !s.done?.length}—{/if}
          </span>
        </button>
      {/each}
      <button class="act" class:hot={hud.ready.length} onclick={() => act('hand')}>
        <span class="ic">🤲</span><span class="lb">渡す</span>
        <span class="st">{#if hud.ready.length}{#each hud.ready.slice(0, 3) as r}<span>{r.icon}</span>{/each}{:else}—{/if}</span>
      </button>
    </div>
  {/if}
</div>

<style>
  .game {
    --on-accent: #2a1a10;
    display: flex; flex-direction: column; gap: var(--s-2);
    height: calc(100dvh - var(--safe-t) - var(--safe-b) - var(--s-4) - var(--s-5));
    user-select: none; -webkit-user-select: none;
  }
  .title { font-size: var(--fs-lg); font-weight: 900; flex: 1; text-align: center; }
  .hudbar { flex: 1; display: flex; gap: var(--s-2); justify-content: center; min-width: 0; }
  .hudbar .pill { min-height: 44px; font-size: var(--fs-md); white-space: nowrap; }
  .hudbar .name { max-width: 45%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; line-height: 44px; }
  .clock b { font-size: 1.5rem; }
  .kits { white-space: nowrap; gap: 4px; }
  .kits b { font-size: 1.3rem; }
  .kits.low { background: var(--danger); color: #fff; }
  .kits.low b { color: #fff; }
  .bar { display: inline-block; width: 44px; height: 7px; border-radius: 4px; background: var(--bg-deep); overflow: hidden; vertical-align: middle; }
  .bar > i { display: block; height: 100%; background: var(--accent); }
  .neg { color: var(--danger) !important; }
  .stage {
    position: relative; flex: 1; min-height: 0;
    border-radius: var(--r-md); overflow: hidden;
    background: #bfe0ee; box-shadow: var(--lift), 0 0 0 3px var(--line);
  }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .overlay { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .cover {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: var(--s-3); text-align: center; padding: var(--s-4);
    background: rgba(15, 13, 43, .8); color: var(--text-dim); z-index: 5;
  }
  .cover h2 { font-size: var(--fs-xl); font-weight: 900; color: var(--text); }
  .sales {
    position: absolute; right: 10px; top: 10px; z-index: 3; pointer-events: none;
    background: rgba(255, 250, 240, .92); color: #3a2618; border-radius: var(--r-pill); padding: 4px 14px; font-weight: 800;
    box-shadow: 0 3px 0 rgba(0,0,0,.2);
  }
  .sales b { font-size: 1.2rem; }
  .hint {
    position: absolute; left: 50%; top: 56px; transform: translateX(-50%); z-index: 3;
    background: #3a2618; color: #fffaf0; font-weight: 800; font-size: 1.05rem;
    padding: 8px 18px; border-radius: var(--r-md); width: max-content; max-width: 92%; text-align: center; pointer-events: none;
    box-shadow: 0 3px 0 rgba(0,0,0,.3);
  }

  /* 操作ボタン */
  .acts { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 8px; }
  .act {
    position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px;
    min-height: 104px; padding: 8px 4px 10px; border: 0; border-radius: var(--r-md);
    background: #fffaf0; color: #3a2618; font: inherit; cursor: pointer;
    box-shadow: 0 5px 0 #b9a58a; touch-action: manipulation;
    transition: transform .06s, box-shadow .06s;
  }
  .acts.busy .act { opacity: .55; }
  .act:active { transform: translateY(5px); box-shadow: 0 0 0 #b9a58a; }
  .act .ic { font-size: 2rem; line-height: 1.1; }
  .act .lb { font-weight: 900; font-size: .95rem; white-space: nowrap; line-height: 1.15; text-align: center; }
  .act .st { font-size: .9rem; font-weight: 700; color: #7a6450; display: flex; gap: 2px; align-items: center; flex-wrap: wrap; justify-content: center; min-height: 1.4em; }
  .act .st small { font-size: .7rem; font-weight: 900; }
  .act.hot { background: #ffe27a; box-shadow: 0 5px 0 #c9a33a; animation: pulse .7s ease-in-out infinite alternate; }
  @keyframes pulse { from { filter: brightness(1); } to { filter: brightness(1.08); } }
  .act .job { position: relative; opacity: .6; }
  .act .job::after { content: ''; position: absolute; left: 0; bottom: -3px; height: 4px; width: calc(var(--p) * 100%); background: #e08a2e; border-radius: 2px; }
  .act .pend { opacity: .45; }
  .act .meter { position: absolute; left: 10px; right: 10px; bottom: 5px; height: 4px; border-radius: 2px; background: #e8dcc8; overflow: hidden; }
  .act .meter::after { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: #5ec27a; }

  /* パネル */
  .panel-wrap {
    position: absolute; inset: 0; z-index: 4; overflow-y: auto; -webkit-overflow-scrolling: touch;
    display: flex; justify-content: center; align-items: flex-start; padding: var(--s-4) var(--s-3);
    background: rgba(15,13,43,.35);
  }
  .panel {
    width: min(100%, 460px); background: rgba(35, 31, 85, .96); border-radius: var(--r-lg); padding: var(--s-5) var(--s-4);
    display: flex; flex-direction: column; gap: var(--s-3); box-shadow: var(--lift), 0 0 0 2px var(--line); margin: auto 0;
    font-size: 1.05rem;
  }
  .panel h2 { font-size: 1.6rem; font-weight: 900; }
  .panel h2.big { font-size: 2.2rem; text-align: center; }
  .lead { color: var(--text-dim); font-size: 1.05rem; }
  .dim { color: var(--text-dim); font-size: .95rem; }
  .sec { font-weight: 900; font-size: 1.1rem; margin-top: var(--s-2); }
  .warn { color: var(--danger); font-weight: 800; }
  .wide { width: 100%; flex-direction: column; gap: 2px; min-height: 58px; font-size: 1.1rem; }
  .wide small { font-size: .85rem; font-weight: 600; opacity: .8; }
  .go { min-height: 64px; font-size: 1.3rem; }
  .big { min-height: 60px; font-size: 1.2rem; padding: 0 var(--s-6); }
  .btn--sub { background: var(--surface-2); color: var(--text); }
  .btn--danger { background: var(--danger); color: #fff; }
  .btn:disabled { opacity: .45; pointer-events: none; }
  .link { background: none; border: 0; color: var(--text-dim); font: inherit; text-decoration: underline; cursor: pointer; align-self: center; padding: 8px; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-2); }
  .confirm { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: var(--s-2); }
  .field { display: flex; flex-direction: column; gap: 6px; font-weight: 800; }
  .field input { font: inherit; font-size: 1.15rem; padding: 12px 14px; border-radius: var(--r-sm); border: 2px solid var(--line); background: var(--bg-deep); color: var(--text); }
  .sum { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3) var(--s-4); display: flex; flex-direction: column; gap: 8px; }
  .sum > div { display: flex; justify-content: space-between; gap: var(--s-3); }
  .sum span { color: var(--text-dim); }
  .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .stats > div { background: var(--bg-deep); border-radius: var(--r-sm); padding: 10px 12px; display: flex; flex-direction: column; }
  .stats span { font-size: .85rem; color: var(--text-dim); }
  .stats b { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
  .prep { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3) var(--s-4); display: flex; flex-direction: column; gap: var(--s-2); }
  .prep .sec { margin: 0; }
  .seg2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .seg2 button { font: inherit; font-weight: 800; padding: 10px 6px; border-radius: var(--r-sm); border: 2px solid var(--line); background: var(--surface); color: var(--text); cursor: pointer; display: flex; flex-direction: column; gap: 2px; }
  .seg2 button small { font-weight: 500; font-size: .8rem; color: var(--text-dim); }
  .seg2 button.sel { border-color: var(--accent); background: var(--surface-2); }
  .seg3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
  .seg3 button { font: inherit; font-weight: 800; font-size: .92rem; padding: 10px 4px; border-radius: var(--r-sm); border: 2px solid var(--line); background: var(--surface); color: var(--text); cursor: pointer; display: flex; flex-direction: column; gap: 2px; }
  .seg3 button small { font-weight: 500; font-size: .8rem; color: var(--text-dim); }
  .seg3 button.sel { border-color: var(--accent); background: var(--surface-2); }
  .pl { margin: 0; font-weight: 800; display: flex; justify-content: space-between; align-items: baseline; }
  .pl small { font-weight: 500; font-size: .8rem; color: var(--text-dim); }
  .act.staffing { opacity: .7; }
  .unlock { border: 2px solid var(--accent); border-radius: var(--r-md); padding: var(--s-3) var(--s-4); display: flex; flex-direction: column; gap: 6px; background: var(--bg-deep); }
  .unlock .new { color: var(--accent); font-weight: 900; font-size: .9rem; }
  .unlock .ut { font-size: 1.3rem; font-weight: 900; }
  .unlock .price { font-size: 1.1rem; font-weight: 800; }
  .goal { background: var(--bg-deep); border-radius: var(--r-md); padding: 10px 14px; display: flex; flex-direction: column; gap: 6px; }
  .goal small { color: var(--text-dim); }
  .goal .gl { font-size: .8rem; font-weight: 900; color: var(--accent); }
  .goal .gm { font-size: 1.2rem; }
  .gbar { display: block; height: 8px; border-radius: 4px; background: var(--surface); overflow: hidden; }
  .gbar > i { display: block; height: 100%; background: var(--accent); }
  .stepper { display: grid; grid-template-columns: 64px 1fr 64px; align-items: center; gap: var(--s-2); }
  .stepper button { height: 64px; border-radius: 50%; border: 0; background: var(--accent); color: var(--on-accent); font: inherit; font-size: 2rem; font-weight: 900; cursor: pointer; box-shadow: var(--lift); }
  .stepper button:active { transform: translateY(3px); box-shadow: none; }
  .stepper div { text-align: center; display: flex; flex-direction: column; }
  .stepper b { font-size: 2.6rem; line-height: 1; }
  .stepper small { color: var(--text-dim); font-size: .95rem; }
  .yday { font-size: .95rem; }
  .rv { background: var(--bg-deep); border-radius: var(--r-sm); padding: 8px 12px; }
  .stars { color: var(--accent); margin-right: 8px; }
  .net { background: var(--bg-deep); border-radius: var(--r-md); padding: 12px 16px; display: flex; justify-content: space-between; align-items: baseline; font-weight: 800; }
  .net b { font-size: 1.6rem; }
  .net.neg b { color: var(--danger); }
  .fs { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .fs td { padding: 5px 4px; }
  .fs td:last-child { text-align: right; white-space: nowrap; }
  .fs .sub td:first-child { padding-left: 16px; color: var(--text-dim); }
  .fs .note td { padding-left: 32px; color: var(--text-dim); font-size: .85rem; }
  .fs .tot td { border-top: 2px solid var(--text-dim); font-weight: 900; font-size: 1.15rem; }
  .rec { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: 4px; }
  .rec-h { display: flex; justify-content: space-between; align-items: center; font-size: 1.1rem; }
  .rec-n { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--text-dim); font-size: .95rem; }
  .rec-n b { color: var(--text); }
  .tag { font-size: .8rem; font-weight: 900; padding: 2px 10px; border-radius: var(--r-pill); }
  .tag.bankrupt { background: var(--danger); color: #fff; }
  .tag.closed { background: var(--surface-2); color: var(--text); }

  /* 3D の上に重ねるラベル（truck.js が作る） */
  .overlay :global(.cafe-lbl) { position: absolute; left: 0; top: 0; display: flex; flex-direction: column; align-items: center; will-change: transform; }
  .overlay :global(.bub) { padding: 4px; border-radius: 24px; background: conic-gradient(var(--c) calc(var(--p) * 360deg), rgba(58,38,24,.35) 0); box-shadow: 0 3px 0 rgba(0,0,0,.25); }
  .overlay :global(.bub > span) { min-width: 38px; height: 38px; padding: 0 8px; border-radius: 19px; display: flex; align-items: center; justify-content: center; gap: 2px; background: #fffaf0; color: #3a2618; font-size: 22px; font-weight: 900; line-height: 1; }
  .overlay :global(.bub b) { font-size: 18px; }
  .overlay :global(.bub.calm) { background: #fffaf0; }
  .overlay :global(.bub.small > span) { min-width: 30px; height: 30px; font-size: 16px; }
  .overlay :global(.plan) { background: #3a2618; color: #fffaf0; border-radius: 12px; padding: 2px 8px; font-size: 18px; letter-spacing: 1px; margin-bottom: 3px; white-space: nowrap; }
  .overlay :global(.busy) { width: 40px; height: 6px; border-radius: 3px; background: rgba(0,0,0,.4); overflow: hidden; position: relative; }
  .overlay :global(.busy)::after { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: #ffd23f; }
  .overlay :global(.cafe-float) { position: absolute; left: 0; top: 0; font-weight: 900; font-size: 20px; white-space: nowrap; pointer-events: none; }
  .overlay :global(.cafe-float.money) { color: #ffe066; text-shadow: 0 2px 0 #3a2618, 0 0 6px rgba(0,0,0,.5); font-size: 24px; }
  .overlay :global(.cafe-float.noop) { color: #fff; text-shadow: 0 2px 0 #000; }
</style>
