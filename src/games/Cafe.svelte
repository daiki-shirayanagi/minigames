<script>
  import { onMount } from 'svelte';
  import { pwa } from '../pwa.svelte.js';
  import { PROPERTIES, LOAN_OPTIONS, LOAN_MONTHS, LOAN_RATE, MISC_MONTHLY, INGREDIENTS, MENU, SHOP_NAMES, DOW, seatsOf, unitCost, propById } from './cafe/data.js';
  import * as S from './cafe/sim.js';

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

  // 経営データ（sim が直接書き換えるので、変えたら rev を進めて画面に知らせる）
  let g = null;
  let rev = $state(0);
  const G = $derived((rev, g));
  const touch = () => rev++;
  let records = $state(ls.get(S.RECORDS_KEY) || []);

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

  // ---- 新しい店 ----
  let shopName = $state(SHOP_NAMES[Math.floor(Math.random() * SHOP_NAMES.length)]);
  let propId = $state('home');
  let loan = $state(0);
  const setupProp = $derived(propById(propId));
  const setupCash = $derived(S.openingCash(setupProp, loan));
  const MIN_CASH = 300_000;
  const monthlyFixed = $derived(setupProp.rent + setupProp.utilities + MISC_MONTHLY + Math.ceil(loan / LOAN_MONTHS) + Math.round((loan * LOAN_RATE) / 12));

  $effect(() => { pwa.atGameTitle = screen === 'title' || screen === 'records'; });

  onMount(() => {
    let ro, dead = false;
    import('./cafe/engine.js')
      .then(({ createCafe }) => {
        if (dead) return;
        engine = createCafe({
          canvas, overlay,
          hooks: {
            hud: (h) => (hud = h),
            dayEnd: onDayEnd,
          },
        });
        engine.setMuted(muted);
        const r = wrap.getBoundingClientRect();
        engine.resize(r.width, r.height);
        ro = new ResizeObserver(([e]) => engine.resize(e.contentRect.width, e.contentRect.height));
        ro.observe(wrap);
        if (new URLSearchParams(location.search).has('debug')) window.__cafe = { engine, get g() { return g; }, S };
        g = ls.get(S.SAVE_KEY);
        if (g && g.v !== 1) g = null;
        engine.loadStore(g ? g.propId : 'home', g ? g.name : 'ほそぼそ珈琲');
        touch();
        loading = false;
      })
      .catch((e) => { console.error(e); error = String(e?.message || e); loading = false; });
    const vis = () => { if (document.hidden && screen === 'play') setPause(true); };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; ro?.disconnect(); engine?.dispose(); document.removeEventListener('visibilitychange', vis); pwa.atGameTitle = false; };
  });

  const save = () => { if (g && !g.over) ls.set(S.SAVE_KEY, g); };
  function toggleMute() { muted = !muted; ls.set('cafe-muted', muted); engine?.setMuted(muted); }

  // ---- 画面遷移 ----
  function continueGame() { engine.loadStore(g.propId, g.name); screen = 'prep'; }
  function newGameFlow() {
    if (g) { confirmNew = true; return; }
    screen = 'setup';
  }
  function closeAndNew() {
    addRecord(S.makeRecord(g, 'closed'));
    ls.del(S.SAVE_KEY); g = null; touch();
    confirmNew = false;
    screen = 'setup';
  }
  function addRecord(r) { records = [r, ...records].slice(0, 100); ls.set(S.RECORDS_KEY, records); }
  function openShop() {
    g = S.newGame({ name: shopName.trim() || 'ほそぼそ珈琲', propId, loan });
    save(); touch();
    engine.loadStore(g.propId, g.name);
    screen = 'prep';
  }
  function startPlay() {
    engine.audio.unlock();
    ds = structuredClone(g);
    engine.startDay(ds, { hints: g.totals.days < 3 });
    hud = null; paused = false;
    screen = 'play';
  }
  function setPause(v) { paused = v; engine?.setPaused(v); }
  function retryDay() { setPause(false); engine.endDayVisual(); ds = null; screen = 'prep'; }
  function onDayEnd(stats) {
    const res = S.closeDay(ds, stats);
    g = ds; ds = null; touch();
    save();
    dayResult = { ...g.last, closedDays: res.closedDays };
    monthQueue = res.months;
    screen = 'dayEnd';
  }
  function afterDay() {
    engine.endDayVisual();
    if (monthQueue.length) { screen = 'month'; return; }
    toNext();
  }
  function afterMonth() {
    monthQueue = monthQueue.slice(1);
    if (monthQueue.length) return;
    toNext();
  }
  function toNext() {
    if (g.over) {
      overRecord = S.makeRecord(g, 'bankrupt');
      addRecord(overRecord);
      ls.del(S.SAVE_KEY);
      screen = 'over';
      return;
    }
    screen = 'prep';
  }
  function closeShop() {
    overRecord = S.makeRecord(g, 'closed');
    addRecord(overRecord);
    ls.del(S.SAVE_KEY);
    g.over = { reason: 'closed' };
    confirmClose = false;
    screen = 'over';
  }
  function toTitle() {
    if (g?.over) { g = null; touch(); }
    engine.endDayVisual();
    if (g) engine.loadStore(g.propId, g.name);
    screen = 'title';
  }

  // ---- 開店準備の操作 ----
  function bumpTarget(k, dir) {
    const ing = INGREDIENTS[k];
    g.targets[k] = Math.max(0, Math.min(ing.step * 40, g.targets[k] + dir * ing.step));
    save(); touch();
  }
  function toggleMenu(k) {
    const drinks = Object.keys(MENU).filter((id) => MENU[id].kind === 'drink' && g.menu[id]);
    if (g.menu[k] && MENU[k].kind === 'drink' && drinks.length <= 1) return; // 飲み物は最低1つ
    g.menu[k] = !g.menu[k];
    save(); touch();
  }
  const plan = $derived(G ? S.purchasePlan(G) : null);
  const planCost = $derived(plan ? Object.values(plan).reduce((a, p) => a + p.cost, 0) : 0);
  const rating = $derived(G ? S.rating(G) : null);
  const stars = (r) => '★★★★★'.slice(0, Math.round(r)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r));
  const lifeLeft = (k) => { const l = G.inv[k]; return l.length ? Math.min(...l.map((x) => x.life)) : null; };
  const dateText = (d) => `${S.fmtDate(d)}（${DOW[S.dowOf(d)]}）`;
  const reasonText = { bankrupt: '倒産', closed: '閉店' };
</script>

<div class="game" style="--accent:{game.color}">
  <div class="topbar">
    {#if !game.standalone}<a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>{/if}
    {#if screen === 'play' && hud}
      <div class="hudbar">
        <span class="pill clock"><b>{hud.clock}</b><i class="bar"><i style="width:{hud.progress * 100}%"></i></i></span>
        <span class="pill sales"><small>売上</small><b>{S.yen(hud.sales)}</b></span>
      </div>
      <button class="btn btn--icon" onclick={() => setPause(true)} aria-label="一時停止">⏸</button>
    {:else if G && screen !== 'title' && screen !== 'setup' && screen !== 'records'}
      <div class="hudbar">
        <span class="pill name">{G.name}</span>
        <span class="pill">現金 <b class:neg={G.cash < 0}>{S.man(G.cash)}</b></span>
      </div>
    {:else}
      <h1 class="title">ほそぼそ珈琲</h1>
    {/if}
    <button class="btn btn--icon" onclick={toggleMute} aria-label={muted ? '音を出す' : 'ミュート'}>{muted ? '🔇' : '🔊'}</button>
  </div>

  <div class="stage" bind:this={wrap}>
    <canvas bind:this={canvas}></canvas>
    <div class="overlay" bind:this={overlay}></div>
    {#if loading}<div class="cover"><p>お店の準備中…</p></div>{/if}
    {#if error}<div class="cover"><p>読み込みに失敗しました<br /><small>{error}</small></p></div>{/if}

    {#if screen === 'play' && hud}
      {#if hud.hint}<div class="hint">{hud.hint}</div>{/if}
      {#if hud.tickets.length}
        <div class="tickets">
          {#each hud.tickets as t (t.table)}
            <div class="ticket"><b>{t.table}</b>{#each t.items as it}<span class="st-{it.st}">{it.icon}</span>{/each}</div>
          {/each}
        </div>
      {/if}
      {#if paused}
        <div class="cover">
          <h2>休憩中</h2>
          <button class="btn" onclick={() => setPause(false)}>営業に戻る</button>
          <button class="btn btn--sub" onclick={retryDay}>今日を最初からやり直す</button>
          <p class="dim">やり直すと、今日の仕入れと売上はなかったことになります</p>
        </div>
      {/if}
    {/if}

    {#if !loading && !error && screen !== 'play'}
      <div class="panel-wrap">
        <div class="panel">
          {#if screen === 'title'}
            <h2 class="big">☕ ほそぼそ珈琲</h2>
            <p class="dim">物件を借りて、豆を仕入れて、自分の手でコーヒーを出す。現金が尽きたら倒産。細々とでも、続けられるか。</p>
            {#if G}
              <button class="btn wide" onclick={continueGame}>続きから<small>{G.name}・{dateText(G.day)}</small></button>
            {/if}
            <button class="btn wide {G ? 'btn--sub' : ''}" onclick={newGameFlow}>新しく店を始める</button>
            <button class="btn wide btn--sub" onclick={() => (screen = 'records')}>経営の記録{records.length ? `（${records.length}）` : ''}</button>
            {#if confirmNew}
              <div class="confirm">
                <p>今の「{G.name}」を閉店して記録に残し、新しく始めます。</p>
                <div class="row2"><button class="btn btn--danger" onclick={closeAndNew}>閉店して新しく始める</button><button class="btn btn--sub" onclick={() => (confirmNew = false)}>やめる</button></div>
              </div>
            {/if}

          {:else if screen === 'records'}
            <h2>経営の記録</h2>
            {#if !records.length}<p class="dim">まだ記録はありません。</p>{/if}
            {#each records as r}
              <div class="rec">
                <div class="rec-h"><b>{r.name}</b><span class="tag {r.reason}">{reasonText[r.reason]}</span></div>
                <div class="dim small">{r.area}・{r.opened}〜{r.closed}（{S.durationText(r.days)}）</div>
                <div class="rec-n"><span>累計売上 <b>{S.man(r.totalSales)}</b></span><span>最高月商 <b>{S.man(r.bestMonth)}</b></span><span>来店 <b>{r.customers.toLocaleString()}人</b></span></div>
              </div>
            {/each}
            <button class="btn wide btn--sub" onclick={() => (screen = 'title')}>もどる</button>

          {:else if screen === 'setup'}
            <h2>新しく店を始める</h2>
            <label class="field">店の名前<input bind:value={shopName} maxlength="16" /></label>
            <p class="sec">物件を選ぶ <span class="dim small">自己資金 {S.man(5_000_000)}</span></p>
            {#each PROPERTIES as p}
              <button class="prop" class:sel={propId === p.id} onclick={() => (propId = p.id)}>
                <div class="prop-h"><b>{p.name}</b><span>{p.tsubo}坪・{seatsOf(p)}席</span></div>
                <div class="prop-n">
                  <span>家賃 <b>{S.man(p.rent)}</b>/月</span>
                  <span>保証金 <b>{S.man(p.rent * p.depositMonths)}</b></span>
                  <span>内装・設備 <b>{S.man(p.fitout)}</b></span>
                </div>
                <div class="dim small">{p.note}</div>
              </button>
            {/each}
            <p class="sec">借入（年{LOAN_RATE * 100}%・7年で返済）</p>
            <div class="seg">
              {#each LOAN_OPTIONS as l}<button class:sel={loan === l} onclick={() => (loan = l)}>{l ? S.man(l) : 'なし'}</button>{/each}
            </div>
            <div class="sum">
              <div><span>開店時の現金</span><b class:neg={setupCash < MIN_CASH}>{S.man(setupCash)}</b></div>
              <div class="dim small">自己資金＋借入 − 保証金 − 内装・設備 − 仲介手数料（家賃1か月）</div>
              <div><span>毎月の固定費（目安）</span><b>{S.man(monthlyFixed)}</b></div>
              <div class="dim small">家賃・水道光熱費・通信や保険・借入の返済と利息</div>
            </div>
            {#if setupCash < MIN_CASH}<p class="warn">現金が足りません。運転資金として {S.man(MIN_CASH)} 以上残るようにしてください。</p>{/if}
            <button class="btn wide" disabled={setupCash < MIN_CASH} onclick={openShop}>この物件で開店する</button>
            <button class="btn wide btn--sub" onclick={() => (screen = 'title')}>もどる</button>

          {:else if screen === 'prep' && G}
            <h2>{dateText(G.day)}</h2>
            <div class="stats">
              <div><span>現金</span><b class:neg={G.cash < 0}>{S.yen(G.cash)}</b></div>
              <div><span>評価</span><b>{rating ? `${stars(rating)} ${rating.toFixed(1)}` : 'まだなし'}</b></div>
              <div><span>知名度</span><b><i class="bar"><i style="width:{G.awareness * 100}%"></i></i>{Math.round(G.awareness * 100)}%</b></div>
              <div><span>今月の売上</span><b>{S.yen(G.month.sales)}</b></div>
            </div>

            <p class="sec">仕入れ <span class="dim small">開店前に「目安」まで補充して届く</span></p>
            <table class="inv">
              <thead><tr><th>材料</th><th>在庫</th><th>目安</th><th>今朝</th></tr></thead>
              <tbody>
                {#each Object.entries(INGREDIENTS) as [k, ing]}
                  {@const life = lifeLeft(k)}
                  <tr>
                    <td>{ing.name}<div class="dim small">日持ち{ing.life}日{life !== null ? `・最短あと${life}日` : ''}</div></td>
                    <td>{ing.disp(S.stockOf(G, k))}</td>
                    <td class="tgt"><button onclick={() => bumpTarget(k, -1)} aria-label="減らす">−</button><b>{ing.disp(G.targets[k])}</b><button onclick={() => bumpTarget(k, 1)} aria-label="増やす">＋</button></td>
                    <td>{plan[k].cost ? S.yen(plan[k].cost) : '—'}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
            <p class="right small">今朝の仕入れ <b>{S.yen(planCost)}</b></p>

            <p class="sec">メニュー <span class="dim small">増やすほど材料の種類が増えて、余りやすくなる</span></p>
            <div class="menu">
              {#each Object.entries(MENU) as [k, m]}
                <button class="mi" class:off={!G.menu[k]} onclick={() => toggleMenu(k)}>
                  <span class="ic">{m.icon}</span>
                  <span class="mn">{m.name}<small>¥{m.price}・原価率{Math.round((unitCost(k) / m.price) * 100)}%</small></span>
                  <span class="sw">{G.menu[k] ? '出す' : '休み'}</span>
                </button>
              {/each}
            </div>

            {#if G.last}
              <p class="sec">前の営業日の口コミ</p>
              {#if !G.last.reviews.length}<p class="dim small">口コミはありませんでした</p>{/if}
              {#each G.last.reviews.slice(0, 4) as r}<div class="rv"><span class="stars">{stars(r.stars)}</span>{r.text}</div>{/each}
            {/if}

            <button class="btn wide" onclick={startPlay}>開店する</button>
            <div class="row2">
              <button class="btn btn--sub" disabled={!G.history.length} onclick={() => { reportIdx = G.history.length - 1; screen = 'reports'; }}>決算書</button>
              <button class="btn btn--sub" onclick={() => (screen = 'title')}>タイトルへ</button>
            </div>
            <button class="link" onclick={() => (confirmClose = true)}>店を閉める…</button>
            {#if confirmClose}
              <div class="confirm">
                <p>「{G.name}」を閉店して記録に残します。この店の続きは遊べなくなります。</p>
                <div class="row2"><button class="btn btn--danger" onclick={closeShop}>閉店する</button><button class="btn btn--sub" onclick={() => (confirmClose = false)}>やめる</button></div>
              </div>
            {/if}

          {:else if screen === 'dayEnd' && dayResult}
            <h2>本日の営業おわり</h2>
            <p class="dim">{dateText(dayResult.day)}</p>
            <div class="stats">
              <div><span>売上</span><b>{S.yen(dayResult.sales)}</b></div>
              <div><span>来店</span><b>{dayResult.customers}人</b></div>
              <div><span>怒って帰った</span><b class:neg={dayResult.angry}>{dayResult.angry}組</b></div>
              <div><span>満席で帰った</span><b class:neg={dayResult.lost}>{dayResult.lost}組</b></div>
              <div><span>廃棄</span><b class:neg={dayResult.waste > 0}>{S.yen(dayResult.waste)}</b></div>
              <div><span>現金</span><b>{S.yen(G.cash)}</b></div>
            </div>
            {#if dayResult.reviews.length}
              <p class="sec">口コミ</p>
              {#each dayResult.reviews as r}<div class="rv"><span class="stars">{stars(r.stars)}</span>{r.text}</div>{/each}
            {/if}
            {#if dayResult.closedDays}<p class="dim small">次の日は定休日です</p>{/if}
            <button class="btn wide" onclick={afterDay}>{monthQueue.length ? '月末の決算へ' : '次の日へ'}</button>

          {:else if (screen === 'month' && monthQueue.length) || (screen === 'reports' && G?.history.length)}
            {@const r = screen === 'month' ? monthQueue[0] : G.history[reportIdx]}
            <h2>{S.fmtYm(r.ym)}の決算</h2>
            {#if screen === 'reports'}
              <div class="row2 nav">
                <button class="btn btn--sub" disabled={reportIdx <= 0} onclick={() => reportIdx--}>‹ 前の月</button>
                <button class="btn btn--sub" disabled={reportIdx >= G.history.length - 1} onclick={() => reportIdx++}>次の月 ›</button>
              </div>
            {/if}
            <p class="dim small">営業{r.days}日・来店{r.customers}人（{r.parties}組）・怒って帰った{r.angry}組・満席で帰った{r.lost}組</p>
            <p class="sec">損益計算書</p>
            <table class="fs">
              <tbody>
                <tr><td>売上高</td><td>{S.yen(r.pl.sales)}</td></tr>
                <tr class="sub"><td>売上原価（材料・消耗品）</td><td>−{S.yen(r.pl.cogs)}</td></tr>
                <tr class="sub"><td>廃棄ロス</td><td>−{S.yen(r.pl.waste)}</td></tr>
                <tr class="tot"><td>売上総利益</td><td class:neg={r.pl.gross < 0}>{S.yen(r.pl.gross)}</td></tr>
                <tr class="sub"><td>家賃</td><td>−{S.yen(r.pl.rent)}</td></tr>
                <tr class="sub"><td>水道光熱費</td><td>−{S.yen(r.pl.utilities)}</td></tr>
                <tr class="sub"><td>通信・保険・雑費</td><td>−{S.yen(r.pl.misc)}</td></tr>
                {#if r.pl.opening}<tr class="sub"><td>開業費（仲介手数料）</td><td>−{S.yen(r.pl.opening)}</td></tr>{/if}
                <tr class="sub"><td>減価償却費</td><td>−{S.yen(r.pl.dep)}</td></tr>
                <tr class="tot"><td>営業利益</td><td class:neg={r.pl.op < 0}>{S.yen(r.pl.op)}</td></tr>
                <tr class="sub"><td>支払利息</td><td>−{S.yen(r.pl.interest)}</td></tr>
                <tr class="tot big"><td>当期純利益</td><td class:neg={r.pl.net < 0}>{S.yen(r.pl.net)}</td></tr>
              </tbody>
            </table>
            <p class="sec">貸借対照表（月末）</p>
            <div class="bs">
              <table class="fs">
                <tbody>
                  <tr class="hd"><td colspan="2">資産</td></tr>
                  <tr><td>現金</td><td class:neg={r.bs.cash < 0}>{S.yen(r.bs.cash)}</td></tr>
                  <tr><td>在庫</td><td>{S.yen(r.bs.inv)}</td></tr>
                  <tr><td>保証金</td><td>{S.yen(r.bs.deposit)}</td></tr>
                  <tr><td>内装・設備</td><td>{S.yen(r.bs.fixtures)}</td></tr>
                  <tr class="tot"><td>合計</td><td>{S.yen(r.bs.assets)}</td></tr>
                </tbody>
              </table>
              <table class="fs">
                <tbody>
                  <tr class="hd"><td colspan="2">負債・純資産</td></tr>
                  <tr><td>借入金</td><td>{S.yen(r.bs.loan)}</td></tr>
                  <tr><td>資本金</td><td>{S.yen(r.bs.capital)}</td></tr>
                  <tr><td>繰越利益</td><td class:neg={r.bs.retained < 0}>{S.yen(r.bs.retained)}</td></tr>
                  <tr class="blank"><td>&nbsp;</td><td></td></tr>
                  <tr class="tot"><td>合計</td><td>{S.yen(r.bs.loan + r.bs.capital + r.bs.retained)}</td></tr>
                </tbody>
              </table>
            </div>
            {#if r.cf.principal}<p class="dim small">借入の返済 {S.yen(r.cf.principal)} は経費ではないが、現金は減る</p>{/if}
            {#if Object.keys(r.sold).length}
              <p class="sec">売れた数</p>
              <div class="sold">{#each Object.entries(r.sold).sort((a, b) => b[1] - a[1]) as [k, n]}<span>{MENU[k].icon} {MENU[k].name} <b>{n}</b></span>{/each}</div>
            {/if}
            {#if screen === 'month'}
              {#if monthQueue.length === 1 && G.over}<p class="warn">月末の支払いで現金が足りなくなりました…</p>{/if}
              <button class="btn wide" onclick={afterMonth}>{monthQueue.length === 1 && G.over ? '……' : '次へ'}</button>
            {:else}
              <button class="btn wide btn--sub" onclick={() => (screen = 'prep')}>もどる</button>
            {/if}

          {:else if screen === 'over' && overRecord}
            <h2 class="big">{overRecord.reason === 'bankrupt' ? '倒産' : '閉店'}</h2>
            <p class="dim">{overRecord.reason === 'bankrupt' ? '月末の支払いができず、店を畳むことになった。' : 'のれんを下ろした。'}</p>
            <div class="rec">
              <div class="rec-h"><b>{overRecord.name}</b><span class="tag {overRecord.reason}">{reasonText[overRecord.reason]}</span></div>
              <div class="dim small">{overRecord.area}・{overRecord.opened}〜{overRecord.closed}（{S.durationText(overRecord.days)}）</div>
              <div class="rec-n"><span>累計売上 <b>{S.man(overRecord.totalSales)}</b></span><span>最高月商 <b>{S.man(overRecord.bestMonth)}</b></span><span>来店 <b>{overRecord.customers.toLocaleString()}人</b></span></div>
            </div>
            <button class="btn wide" onclick={() => { toTitle(); screen = 'setup'; }}>新しく店を始める</button>
            <button class="btn wide btn--sub" onclick={() => { toTitle(); screen = 'records'; }}>経営の記録</button>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .game {
    --on-accent: #2a1a10;
    display: flex; flex-direction: column; gap: var(--s-3);
    height: calc(100dvh - var(--safe-t) - var(--safe-b) - var(--s-4) - var(--s-5));
    user-select: none; -webkit-user-select: none;
  }
  .title { font-size: var(--fs-lg); font-weight: 900; flex: 1; text-align: center; }
  .hudbar { flex: 1; display: flex; gap: var(--s-2); justify-content: center; min-width: 0; }
  .hudbar .pill { min-height: 40px; }
  .hudbar .name { max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; line-height: 40px; }
  .clock { gap: var(--s-2); padding: 0 var(--s-3); }
  .sales { gap: 4px; padding: 0 var(--s-3); white-space: nowrap; }
  .sales small { font-size: 10px; }
  .clock b { font-size: var(--fs-lg); min-width: 2.8em; text-align: center; }
  .bar { display: inline-block; width: 40px; height: 6px; border-radius: 3px; background: var(--bg-deep); overflow: hidden; vertical-align: middle; margin-right: 6px; }
  .bar > i { display: block; height: 100%; background: var(--accent); }
  .neg { color: var(--danger) !important; }
  .stage {
    position: relative; flex: 1; min-height: 0;
    border-radius: var(--r-md); overflow: hidden;
    background: var(--bg-deep); box-shadow: var(--lift), 0 0 0 3px var(--line);
  }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .overlay { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .cover {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: var(--s-3); text-align: center; padding: var(--s-4);
    background: rgba(15, 13, 43, .78); color: var(--text-dim); z-index: 5;
  }
  .cover h2 { font-size: var(--fs-xl); font-weight: 900; color: var(--text); }
  .hint {
    position: absolute; left: 50%; top: 10px; transform: translateX(-50%); z-index: 3;
    background: rgba(255, 250, 240, .94); color: #3a2618; font-weight: 800; font-size: var(--fs-sm);
    padding: 6px 14px; border-radius: var(--r-pill); max-width: 92%; text-align: center; pointer-events: none;
    box-shadow: 0 3px 0 rgba(0,0,0,.25);
  }
  .tickets {
    position: absolute; left: 8px; right: 8px; bottom: 8px; z-index: 3; display: flex; gap: 6px; flex-wrap: wrap; pointer-events: none;
  }
  .ticket {
    display: flex; align-items: center; gap: 2px; background: #fffaf0; color: #3a2618; border-radius: 10px;
    padding: 3px 8px 3px 4px; font-size: 1.05rem; box-shadow: 0 3px 0 rgba(0,0,0,.3);
  }
  .ticket b { background: #3a2618; color: #fffaf0; border-radius: 6px; min-width: 1.4em; text-align: center; font-size: .8rem; margin-right: 4px; padding: 1px 4px; }
  .ticket .st-pending { opacity: .35; filter: grayscale(1); }
  .ticket .st-making { opacity: .6; }
  .ticket .st-ready { filter: drop-shadow(0 0 4px #ffd23f); }
  .ticket .st-carried { transform: translateY(-3px); display: inline-block; }
  .ticket .st-served { display: none; }

  .panel-wrap {
    position: absolute; inset: 0; z-index: 4; overflow-y: auto; -webkit-overflow-scrolling: touch;
    display: flex; justify-content: center; align-items: flex-start; padding: var(--s-4) var(--s-3);
    background: linear-gradient(rgba(15,13,43,.35), rgba(15,13,43,.55));
    user-select: text; -webkit-user-select: text;
  }
  .panel {
    width: min(100%, 480px); background: rgba(35, 31, 85, .95); border-radius: var(--r-lg); padding: var(--s-5) var(--s-4);
    display: flex; flex-direction: column; gap: var(--s-3); box-shadow: var(--lift), 0 0 0 2px var(--line); margin: auto 0;
  }
  .panel h2 { font-size: var(--fs-lg); font-weight: 900; }
  .panel h2.big { font-size: var(--fs-xl); text-align: center; }
  .dim { color: var(--text-dim); }
  .small { font-size: var(--fs-xs); }
  .right { text-align: right; }
  .sec { font-weight: 900; margin-top: var(--s-2); border-top: 1px solid var(--line); padding-top: var(--s-3); }
  .warn { color: var(--danger); font-weight: 800; font-size: var(--fs-sm); }
  .wide { width: 100%; flex-direction: column; gap: 2px; min-height: 52px; }
  .wide small { font-size: var(--fs-xs); font-weight: 600; opacity: .8; }
  .btn--sub { background: var(--surface-2); color: var(--text); }
  .btn--danger { background: var(--danger); color: #fff; }
  .btn:disabled { opacity: .45; pointer-events: none; }
  .link { background: none; border: 0; color: var(--text-dim); font: inherit; font-size: var(--fs-sm); text-decoration: underline; cursor: pointer; align-self: center; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-2); }
  .row2 .btn { padding: 0 var(--s-2); font-size: var(--fs-sm); }
  .confirm { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: var(--s-2); font-size: var(--fs-sm); }

  .field { display: flex; flex-direction: column; gap: 4px; font-weight: 800; font-size: var(--fs-sm); }
  .field input { font: inherit; font-size: var(--fs-md); padding: 10px 12px; border-radius: var(--r-sm); border: 2px solid var(--line); background: var(--bg-deep); color: var(--text); }
  .prop { text-align: left; font: inherit; color: var(--text); background: var(--surface); border: 2px solid var(--line); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: 4px; cursor: pointer; }
  .prop.sel { border-color: var(--accent); background: var(--surface-2); }
  .prop-h { display: flex; justify-content: space-between; gap: var(--s-2); }
  .prop-h span { color: var(--text-dim); font-size: var(--fs-sm); }
  .prop-n { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: var(--fs-sm); color: var(--text-dim); }
  .prop-n b { color: var(--text); }
  .seg { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .seg button { font: inherit; font-weight: 800; font-size: var(--fs-sm); padding: 10px 4px; border-radius: var(--r-sm); border: 2px solid var(--line); background: var(--surface); color: var(--text); cursor: pointer; }
  .seg button.sel { border-color: var(--accent); background: var(--surface-2); }
  .sum { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: 4px; }
  .sum > div:not(.small) { display: flex; justify-content: space-between; font-weight: 800; }

  .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .stats > div { background: var(--bg-deep); border-radius: var(--r-sm); padding: 8px 10px; display: flex; flex-direction: column; }
  .stats span { font-size: var(--fs-xs); color: var(--text-dim); }
  .stats b { font-size: var(--fs-md); font-variant-numeric: tabular-nums; }
  .inv { width: 100%; border-collapse: collapse; font-size: var(--fs-sm); }
  .inv th { font-size: var(--fs-xs); color: var(--text-dim); text-align: left; font-weight: 600; padding: 2px 4px; }
  .inv td { padding: 6px 4px; border-top: 1px solid var(--line); vertical-align: middle; font-variant-numeric: tabular-nums; }
  .inv td:last-child, .inv th:last-child { text-align: right; }
  .tgt { white-space: nowrap; }
  .tgt b { display: inline-block; min-width: 3.4em; text-align: center; }
  .tgt button { width: 30px; height: 30px; border-radius: 50%; border: 0; background: var(--surface-2); color: var(--text); font: inherit; font-weight: 900; cursor: pointer; }
  .menu { display: flex; flex-direction: column; gap: 6px; }
  .mi { display: grid; grid-template-columns: 2em 1fr auto; align-items: center; gap: 8px; font: inherit; color: var(--text); text-align: left; background: var(--surface); border: 2px solid var(--line); border-radius: var(--r-sm); padding: 6px 10px; cursor: pointer; }
  .mi .ic { font-size: 1.3rem; }
  .mi .mn { display: flex; flex-direction: column; font-weight: 800; }
  .mi small { font-weight: 500; color: var(--text-dim); font-size: var(--fs-xs); }
  .mi .sw { font-size: var(--fs-xs); font-weight: 900; background: var(--accent); color: var(--on-accent); border-radius: var(--r-pill); padding: 3px 10px; }
  .mi.off { opacity: .55; }
  .mi.off .sw { background: var(--bg-deep); color: var(--text-dim); }
  .rv { font-size: var(--fs-sm); background: var(--bg-deep); border-radius: var(--r-sm); padding: 6px 10px; }
  .stars { color: var(--accent); margin-right: 8px; letter-spacing: -1px; font-size: var(--fs-xs); }
  .fs { width: 100%; border-collapse: collapse; font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
  .fs td { padding: 3px 4px; }
  .fs td:last-child { text-align: right; white-space: nowrap; }
  .fs .sub td:first-child { padding-left: 14px; color: var(--text-dim); }
  .fs .tot td { border-top: 1px solid var(--line); font-weight: 800; }
  .fs .big td { font-size: var(--fs-md); border-top: 2px solid var(--text-dim); }
  .fs .hd td { font-weight: 900; font-size: var(--fs-xs); color: var(--text-dim); }
  .bs { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); }
  .bs .fs { font-size: var(--fs-xs); }
  .sold { display: flex; flex-wrap: wrap; gap: 6px; font-size: var(--fs-sm); }
  .sold span { background: var(--bg-deep); border-radius: var(--r-pill); padding: 3px 10px; }
  .nav .btn { min-height: 36px; }
  .rec { background: var(--bg-deep); border-radius: var(--r-md); padding: var(--s-3); display: flex; flex-direction: column; gap: 4px; }
  .rec-h { display: flex; justify-content: space-between; align-items: center; }
  .rec-n { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: var(--fs-sm); color: var(--text-dim); }
  .rec-n b { color: var(--text); }
  .tag { font-size: var(--fs-xs); font-weight: 900; padding: 2px 10px; border-radius: var(--r-pill); }
  .tag.bankrupt { background: var(--danger); color: #fff; }
  .tag.closed { background: var(--surface-2); color: var(--text); }

  /* 3D の上に重ねるラベル（engine.js が作る） */
  .overlay :global(.cafe-lbl) { position: absolute; left: 0; top: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; will-change: transform; }
  .overlay :global(.no) { font-size: 10px; font-weight: 900; color: #fffaf0; background: rgba(58, 38, 24, .75); border-radius: 6px; padding: 0 5px; order: 2; }
  .overlay :global(.bub) {
    padding: 3px; border-radius: 20px; order: 1;
    background: conic-gradient(var(--c) calc(var(--p) * 360deg), rgba(58,38,24,.35) 0);
    box-shadow: 0 3px 0 rgba(0,0,0,.3);
  }
  .overlay :global(.bub > span) {
    min-width: 30px; height: 30px; padding: 0 5px; border-radius: 15px; display: grid; place-items: center;
    background: #fffaf0; color: #3a2618; font-size: 18px; line-height: 1;
  }
  .overlay :global(.bub small) { font-size: 14px; letter-spacing: -2px; }
  .overlay :global(.bub.calm) { background: #fffaf0; }
  .overlay :global(.qn) { font-size: 11px; font-weight: 900; color: #2a1a10; background: #ffd23f; border-radius: 8px; padding: 0 6px; order: 3; }
  .overlay :global(.row) { display: flex; gap: 3px; background: rgba(255,250,240,.95); border-radius: 10px; padding: 2px 5px; box-shadow: 0 2px 0 rgba(0,0,0,.3); color: #3a2618; }
  .overlay :global(.job) { position: relative; font-size: 16px; opacity: .55; }
  .overlay :global(.job)::after { content: ''; position: absolute; left: 0; bottom: -2px; height: 3px; width: calc(var(--p) * 100%); background: #e08a2e; border-radius: 2px; }
  .overlay :global(.rdy) { font-size: 17px; animation: cafe-bounce .6s ease-in-out infinite alternate; }
  .overlay :global(.rdy i), .overlay :global(.tray i) { font-style: normal; font-size: 10px; font-weight: 900; vertical-align: bottom; }
  .overlay :global(.pend) { font-size: 11px; font-weight: 800; align-self: center; }
  .overlay :global(.tray) { display: flex; gap: 2px; background: #3a2618; border-radius: 10px; padding: 2px 6px; color: #fffaf0; font-size: 15px; }
  .overlay :global(.busy) { width: 30px; height: 4px; border-radius: 2px; background: rgba(0,0,0,.4); overflow: hidden; position: relative; }
  .overlay :global(.busy)::after { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: #ffd23f; }
  .overlay :global(.cafe-float) { position: absolute; left: 0; top: 0; font-weight: 900; font-size: 15px; white-space: nowrap; pointer-events: none; }
  .overlay :global(.cafe-float.money) { color: #ffe066; text-shadow: 0 2px 0 #3a2618, 0 0 6px rgba(0,0,0,.5); font-size: 17px; }
  .overlay :global(.cafe-float.noop) { color: #fff; text-shadow: 0 2px 0 #000; }
  @keyframes -global-cafe-bounce { from { transform: translateY(0); } to { transform: translateY(-3px); } }
</style>
