<script>
  // ひだまりカフェ（物語版）: 通り（朝）→ 店（営業）→ まとめ → 夜の場面 を行き来する。進みは cafe/story.js
  import './cafe/cafe.css';
  import { onMount } from 'svelte';
  import ShareButton from '../ShareButton.svelte';
  import * as St from './cafe/story.js';
  import { finaleState } from './cafe/engine.js';
  import { CAST, STAFF_LOOK } from './cafe/people.js';
  import { createAudio } from './cafe/audio.js';
  import Street from './cafe/Street.svelte';
  import Stroll from './cafe/Stroll.svelte';
  import { folkOf } from './cafe/strollTalk.js';
  import CafeShop from './cafe/CafeShop.svelte';
  import MiniShop from './cafe/MiniShop.svelte';
  import Grow from './cafe/Grow.svelte';
  import Talk from './cafe/Talk.svelte';
  import { practiceState, drills } from './cafe/practice.js';
  import { castOf } from './cafe/script.js';
  import Person from './cafe/Person.svelte';
  import Roll from './cafe/Roll.svelte';
  import { memories } from './cafe/memory.js';
  import { titles } from './cafe/memoryText.js';
  import { askAtHome } from '../pwa.svelte.js';
  import { countPlay } from '../stats.js';

  let { game } = $props();
  const audio = createAudio(), yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
  let saved = St.load();
  let W = $state(saved || St.newWorld());
  let started = $state(false), resetArm = $state(false), hidden = $state(false);
  let paused = $state(false), growOn = $state(null), news = $state(null), sheet = $state(null); // sheet: 'album'
  let sel = $state('cafe'), replay = $state(null), place = $state('');
  let stroll = $state(false), street = $state.raw(null); // 徘徊モード（朝の通りを歩く） / 通りの 3D
  let fin = $state(null); // 最後の1日の店
  let P = $state(null), guide = $state(true); // 練習: { S 練習用の店, id, done, hearts }。W には書きこまない
  let toast = $state(''), toastT, muted = $state(audio.muted), bgmOn = $state(audio.bgm);
  $effect(() => { audio.music(started && !hidden); });

  const scene = $derived(!started ? null : replay || (inShop ? null : W.queue[0] || null));
  const inShop = $derived(started && !replay && (W.phase === 'open' || W.phase === 'result' || W.phase === 'finale'));
  const S = $derived(W.phase === 'finale' ? fin : W.shops[W.cur]);
  const goal = $derived(St.goalOf(W)), line = $derived(inShop && W.phase !== 'finale' ? St.goalLine(W, W.cur, S) : null);
  const ownIds = $derived(St.OWN.filter((id) => W.shops[id]));
  const stop = $derived(paused || !!growOn || !!news || W.phase === 'result');
  const goalIds = $derived((goal?.parts || []).filter((p) => p.buy && !p.ok && p.shop === growOn).map((p) => p.buy));
  const canGrow = (id) => { const c = W.phase === 'open' ? S.coins : W.coins; return St.grow(id).list(W.shops[id]).some((x) => !x.locked && c >= x.price); };
  const V = $derived({
    open: new Set(St.STREET.filter((x) => (started ? St.isOpen(W, x.id) || W.shops[x.id] : St.isOpen(W, x.id))).map((x) => x.id)),
    roof: new Set(W.roof), frost: W.lv < 12, sota: !!W.flags.sota,
    tod: scene && !scene.startsWith('ch:') ? St.todOf(place, W.phase === 'night' ? 'night' : 'day') : W.phase === 'night' ? 'night' : ['ending', 'credits'].includes(W.phase) ? 'eve' : 'day',
    rain: St.isRain(W), fest: St.isFest(W), ladder: !!scene && St.ladderIn(scene),
    cast: scene && !scene.startsWith('ch:') ? castOf(scene) : null, // 話している人は、後ろの通りには立たせない
    focus: !started ? null : scene ? (scene.startsWith('ch:') ? null : St.focusOf(scene)) : W.phase === 'credits' ? null : sel, wide: !started, stroll, pan: started && !scene && !stroll && W.phase === 'morning', folk: stroll ? folkOf(W) : null, bare: !!scene?.startsWith('ch:') || W.phase === 'credits',
  });

  function say(m) { toast = m; clearTimeout(toastT); toastT = setTimeout(() => (toast = ''), 1900); }
  const save = () => { if (started && !replay) St.save($state.snapshot(W)); };
  const ui = { audio, say, save, grow: () => (growOn = W.cur), pause: () => (paused = true), end: endDay, startPractice: (k) => startPractice(W.cur, k) };

  // ---------- 練習 ----------
  function startPractice(id, k) { audio.unlock(); audio.play('tap'); P = { id, S: practiceState($state.snapshot(W), id, k), done: false, hearts: null }; growOn = null; paused = false; }
  function drill(k) { audio.play('tap'); Object.assign(P, { S: practiceState($state.snapshot(W), P.id, k, P.S.cid), done: false, hearts: null }); }
  function endPractice() { audio.play('tap'); P = null; paused = W.phase === 'open'; } // 営業中に開いたときは、休憩中から再開
  const pOver = $derived(!!P?.done && !P.S.cust.length); // 渡したお客さんが帰ったら、できたの画面
  const nextDrill = $derived.by(() => { if (!P) return null; const l = drills(P.S), i = l.findIndex((x) => x.k === P.S.practice); return l.length > 1 ? l[(i + 1) % l.length] : null; });
  const pui = {
    audio, say, save() {}, grow() {}, end() {}, pause: endPractice,
    practice: { get guide() { return guide; }, toggle: () => (guide = !guide), again: () => drill(P.S.practice), pick: drill, end: endPractice, done: (h) => { P.done = true; P.hearts = h ?? null; } },
  };

  function start(fresh) {
    audio.unlock();
    if (fresh) { St.erase(); W = St.newWorld(); }
    started = true; saved = true;
    if (W.phase === 'finale') beginFinale();
    paused = W.phase === 'open'; pickSel(); save(); step();
    countPlay(game);
  }
  function pickSel() { sel = goal?.shop && W.shops[goal.shop] ? goal.shop : W.last && W.shops[W.last] ? W.last : 'cafe'; }
  function beginFinale() { fin = finaleState([CAST.kaicho.look, CAST.master.look]); }
  // 場面がなくなったら、つぎの時間へ
  function step() {
    if (W.queue.length) return;
    if (W.phase === 'night') { St.toMorning(W); if (W.phase === 'finale') beginFinale(); else pickSel(); step(); return; }
    if (W.rest && W.phase === 'morning') { say(`みんなが店を回してくれた +${yen(W.rest.reduce((a, x) => a + x.yen, 0))}`); W.rest = null; }
    save();
  }
  function talkEnd() {
    if (replay) { replay = null; sheet = 'album'; return; }
    St.sceneDone(W); step(); save();
  }
  function work(id) { audio.unlock(); stroll = false; if (St.startWork(W, id)) { audio.play('arrive'); save(); } }
  function endDay() {
    if (W.phase === 'finale') { setTimeout(() => { St.finaleDone(W); save(); }, 900); return; }
    St.endWork(W); save();
  }
  function closeDay() { audio.play('tap'); growOn = null; St.toNight(W); step(); save(); }
  function pay() { if (St.payGoal(W)) { audio.play('buy'); pickSel(); step(); save(); } }
  function doBuy(it) {
    audio.unlock();
    const id = growOn, T = W.shops[id];
    if (W.phase !== 'open') T.coins = W.coins;
    const r = St.grow(id).buy(T, it.id, (e) => audio.play(e));
    if (!r.ok) { if (r.msg) say(r.msg); return; }
    if (W.phase !== 'open') W.coins = T.coins;
    save();
    const look = id === 'cafe' ? STAFF_LOOK[it.id] : it.look ? CAST[it.look].look : null;
    if (W.phase === 'open' && id === 'cafe' && it.cat === 'メニュー') growOn = null; // 新メニューは、営業にもどるときに作り方を開く
    else if (it.how || look || (id !== 'cafe' && it.cat === 'メニュー')) news = { ...it, look, how: it.how || [it.desc] };
    else say(`${it.icon} ${St.grow(id).name(it, it.lv + 1)} を入れた！`);
  }
  const nowGoal = $derived(St.goalLine(W, null, null));
  // 通りをタップ: 徘徊モードへ
  function walkIn() { if (!started || scene || growOn || sheet || roll || paused || news || W.phase !== 'morning') return false; audio.unlock(); audio.play('tap'); W.strolled = stroll = true; save(); return true; }
  function walkOut() { audio.play('tap'); stroll = false; }
  // 思い出: エンドロールで流す。アルバムからも見返せる
  const mems = $derived(memories(W)), decoOf = (id) => W.shops[id]?.own.deco || 0;
  let roll = $state(null), rolled = $state(false); // roll: アルバムから見ている { list, once } / rolled: エンドロールを流し終えた
  const todays = $derived(W.phase === 'result' ? mems.filter((m) => m.day === W.day && m.shop === W.report?.shop).flatMap(titles) : []);
  const scenes = $derived(W.album.filter((x) => !x.startsWith('ch:')));

  // アップデートの確認を出してよい画面: タイトルと、何も開いていない朝の通り（進みは保存ずみ）
  askAtHome(() => !started || (W.phase === 'morning' && !scene && !stroll && !P && !growOn && !news && !sheet && !roll && !paused));

  onMount(() => {
    window.__cafe = { W: () => $state.snapshot(W), set: (f) => { f(W); step(); }, St }; // 自動テスト用
    const iv = setInterval(() => { if (W.phase === 'open' && !stop) save(); }, 3000);
    const vis = () => { hidden = document.hidden; if (document.hidden) { if (started && inShop && W.phase !== 'result') paused = true; save(); } };
    document.addEventListener('visibilitychange', vis); addEventListener('pagehide', save);
    return () => { clearInterval(iv); clearTimeout(toastT); save(); audio.music(false); document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', save); delete window.__cafe; };
  });
  function key(e) {
    if (!started || stroll || e.repeat || (e.key !== 'Escape' && e.key !== 'p')) return;
    if (P && !paused) endPractice(); else if (news) news = null; else if (growOn) growOn = null; else if (roll) { roll = null; sheet = 'album'; } else if (sheet) sheet = null; else if (inShop && W.phase !== 'result') paused = !paused;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={key} />

{#snippet sounds()}
  <button class="btn ghost" onclick={() => { muted = !muted; audio.setMuted(muted); }}>{muted ? '🔇 効果音: オフ' : '🔊 効果音: オン'}</button>
  <button class="btn ghost" onclick={() => { bgmOn = !bgmOn; audio.setBgm(bgmOn); }}>{bgmOn ? '🎵 BGM: オン' : '🎵 BGM: オフ'}</button>
{/snippet}
{#snippet parts(g)}
  {#each g.parts as p}
    <div class="gpart" class:ok={p.ok}><span>{p.ok ? '✅' : '▫️'} {p.label}</span>{#if !p.buy}<b>{p.n}/{p.max}{p.unit}</b>{/if}</div>
  {/each}
{/snippet}

<div class="cafe" style="--accent:{game.color}">
  {#if P}
    {#key P.id}
      {#if P.id === 'cafe'}<CafeShop S={P.S} day={W.day} goal={null} ui={pui} stop={paused || pOver} />{:else}<MiniShop S={P.S} day={W.day} goal={null} ui={pui} stop={paused || pOver} />{/if}
    {/key}
  {:else if inShop && S}
    {#key W.cur + W.phase.replace('result', 'open')}
      {#if W.phase === 'finale' || W.cur === 'cafe'}<CafeShop {S} day={W.day} goal={line} {ui} {stop} />{:else}<MiniShop {S} day={W.day} goal={line} {ui} {stop} dishes={(goal?.parts || []).filter((p) => p.dish && !p.ok && p.shop === W.cur).map((p) => p.dish)} />{/if}
    {/key}
  {:else}
    <Street {V} onpick={walkIn} bind:sc={street} />
  {/if}

  {#if !started}
    <div class="title">
      <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
      <ShareButton {game} class="tshare" />
      <div class="thead"><h1>ひだまりカフェ</h1><p class="sub">シャッターの閉まった商店街に、日だまりがひとつ。<br />一杯のコーヒーから、12軒の明かりをともす物語。</p></div>
      <div class="tbtns">
        {#if saved}
          <button class="btn go" onclick={() => start(false)}>つづきから<small>{W.cleared ? 'クリア後' : `第${W.ch}章`}・{W.day}日目・{yen(W.phase === 'open' ? W.shops[W.cur].coins : W.coins)}</small></button>
          {#if resetArm}<button class="btn danger" onclick={() => start(true)}>本当に最初から？</button>
          {:else}<button class="btn ghost" onclick={() => (resetArm = true)}>はじめから</button>{/if}
        {:else}<button class="btn go" onclick={() => start(true)}>物語をはじめる</button>{/if}
        <p class="tnote">いつでも休憩できます。進みは自動で保存</p>
      </div>
    </div>
  {:else if P}
    {#if pOver}
      <div class="ov" role="dialog" aria-label="練習の結果">
        <div class="card">
          <div class="big">{P.hearts == null ? '🎉' : P.hearts ? '♥'.repeat(P.hearts) : '💭'}</div>
          <h2>{P.hearts == null || P.hearts === 3 ? 'できた！' : 'わたせた！'}</h2>
          <p>{P.hearts == null ? `${drills(P.S).find((x) => x.k === P.S.practice).name}を作れました` : P.hearts === 3 ? 'お客さんにぴったりでした' : 'もっと合うものがあります'}</p>
          <button class="btn go" onclick={() => drill(P.S.practice)}>もう一度</button>
          {#if nextDrill}<button class="btn ghost" onclick={() => drill(nextDrill.k)}>つぎは{nextDrill.name}</button>{/if}
          <button class="btn ghost" onclick={endPractice}>練習をおわる</button>
        </div>
      </div>
    {/if}
  {:else if scene}
    {#if scene.startsWith('ch:')}
      {@const c = St.CHAPTERS[+scene.slice(3)]}
      <button class="chap" onclick={talkEnd}><small>第{scene.slice(3)}章・{c.season}</small><b>{c.name}</b><i>タップで進む</i></button>
    {:else}
      {#key scene}<Talk id={scene} onend={talkEnd} onplace={(p) => (place = p)} play={audio.play} />{/key}
    {/if}
  {:else if W.phase === 'credits' && mems.length && !rolled}
    <Roll list={mems} {decoOf} play={audio.play} onend={() => (rolled = true)} />
  {:else if W.phase === 'credits'}
    <div class="ov credits">
      <div class="roll">
        <h2>ひだまり通り</h2>
        <p>{W.day}日目。12軒の店に、明かりがついた。</p>
        <div class="faces">{#each Object.entries(CAST) as [k, c] (k)}<span><Person look={c.look} mood="happy" size={52} /><small>{c.name}</small></span>{/each}</div>
        <p class="thx">遊んでくれて、ありがとう</p>
        <button class="btn go" onclick={() => { rolled = false; St.endingDone(W); pickSel(); save(); }}>つぎの朝へ<small>これからも、好きな店で働けます</small></button>
      </div>
    </div>
  {:else if stroll && street}
    <Stroll {W} sc={street} play={audio.play} {say} onend={walkOut} onwork={work} />
  {:else if W.phase === 'morning'}
    <div class="col morning">
      <div class="top">
        <a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>
        <div class="clock"><span>☀️ <b>{W.day}</b>日目の朝</span><small>{W.cleared ? 'ひだまり通りの日々' : `第${W.ch}章 ${St.CHAPTERS[W.ch].name}`}</small></div>
        <span class="coins">🪙 <b>{yen(W.coins)}</b></span>
        <button class="btn btn--icon pz" aria-label="メニュー" onclick={() => (paused = true)}>☰</button>
      </div>
      {#if W.lv >= 9}<div class="side"><button class="btn" onclick={() => (sheet = 'album')}>📷<small>アルバム</small></button></div>{/if}
      <div class="sp"></div>
      {#if !W.strolled}<p class="walkin">👆 左右になぞると見渡せる・タップで歩ける</p>{/if}
      {#if St.chatOf(W)}
        {@const c = St.chatOf(W)}
        <button class="chat" onclick={() => { audio.play('tap'); St.chatDone(W); save(); }}><Person look={CAST[c.who].look} mood="happy" size={48} /><span><b>{CAST[c.who].name}</b>{#each c.lines as l}<em>{l}</em>{/each}</span><i>✕</i></button>
      {/if}
      {#if goal}
        <div class="gcard">
          <div class="gh"><span class="gk">目標</span><b>{goal.title}</b></div>
          {#if goal.pay}
            <div class="gpart"><span>{goal.payText}</span><b>{yen(goal.pay)}</b></div>
            <button class="btn go payb" disabled={W.coins < goal.pay} onclick={pay}>{W.coins < goal.pay ? `あと ${yen(goal.pay - W.coins)}` : `${yen(goal.pay)} をわたす`}</button>
          {:else}{@render parts(goal)}{/if}
        </div>
      {/if}
      <div class="pickrow">
        {#each ownIds as id (id)}
          <button class:on={sel === id} class:off={!St.canWork(W, id)} onclick={() => { audio.play('tap'); sel = id; }}>
            {#if goal?.shop === id}<i class="here">目標</i>{:else if W.managed[id]}<i class="auto">おまかせ</i>{/if}
            <span>{St.SHOP_OF[id].icon}</span><small>{St.SHOP_OF[id].kind}</small>
          </button>
        {/each}
      </div>
      <div class="foot">
        <button class="btn shopbtn grow" class:glow={canGrow(sel)} onclick={() => (growOn = sel)}>🛒 育てる</button>
        <button class="btn shopbtn prac" onclick={() => startPractice(sel)}>🔰 練習</button>
        <button class="btn go work" disabled={!St.canWork(W, sel)} onclick={() => work(sel)}>{St.SHOP_OF[sel].kind}で働く</button>
      </div>
    </div>
  {/if}

  {#if W.phase === 'result' && W.report && inShop && !growOn && !news}
    {@const r = W.report}
    <div class="ov" role="dialog" aria-label="閉店">
      <div class="card result">
        <div class="big">🌙</div>
        <h2>{W.day}日目 おつかれさま</h2>
        <dl>
          <dt>{St.SHOP_OF[r.shop].kind}の売上</dt><dd>{yen(r.sales)}</dd>
          <dt>うちチップ</dt><dd>{yen(r.tips)}</dd>
          <dt>お客さん</dt><dd>{r.served}人{#if r.lost}<small>（帰った {r.lost}人）</small>{/if}</dd>
          {#if r.sp}<dt>うち特注 {r.sp}件</dt><dd>{yen(r.spYen)}</dd>{/if}
          {#if r.waste}<dt>売れ残り</dt><dd>{r.waste}{r.shop === 'flower' ? '本' : '個'}</dd>{/if}
          {#each r.income as x (x.id)}<dt>{St.SHOP_OF[x.id].icon} {St.SHOP_OF[x.id].kind}（おまかせ）</dt><dd>+{yen(x.yen)}</dd>{/each}
        </dl>
        {#if todays.length}<div class="rmem"><b>📷 思い出に残りました</b>{#each todays as x}<span>{x}</span>{/each}</div>{/if}
        {#if goal}<div class="rgoal"><b>{goal.done ? '🎉 ' : ''}{goal.title}</b>{#if goal.pay}<div class="gpart"><span>{goal.payText}</span><b>{yen(goal.pay)}</b></div>{:else}{@render parts(goal)}{/if}</div>{/if}
        <button class="btn shopbtn" class:glow={canGrow(r.shop)} onclick={() => (growOn = r.shop)}>🛒 お店を育てる</button>
        <button class="btn go" onclick={closeDay}>{goal?.done ? '今夜のできごとへ' : `☀️ ${W.day + 1}日目の朝へ`}</button>
      </div>
    </div>
  {/if}

  {#if growOn && W.shops[growOn]}
    <Grow id={growOn} S={W.shops[growOn]} coins={W.phase === 'open' ? S.coins : W.coins} tabs={W.phase === 'open' ? [] : ownIds} {goalIds} onbuy={doBuy} onclose={() => (growOn = null)} ontab={(t) => (growOn = t)} />
  {/if}

  {#if news}
    <div class="ov" role="dialog" aria-label="新しい設備">
      <div class="card news">
        <div class="nnew">NEW!</div>
        <div class="big">{#if news.look}<Person look={news.look} mood="happy" size={72} />{:else}{news.icon}{/if}</div>
        <h2>{news.name}</h2>
        <ol>{#each news.how as h}<li>{h}</li>{/each}</ol>
        <button class="btn go" onclick={() => (news = null)}>わかった</button>
      </div>
    </div>
  {/if}

  {#if sheet}
    <div class="ov" role="dialog" aria-label="アルバム">
      <button class="ovbg" aria-label="閉じる" tabindex="-1" onclick={() => (sheet = null)}></button>
      <div class="sheet">
        <div class="sh"><h2>📷 アルバム</h2><button class="x" aria-label="閉じる" onclick={() => (sheet = null)}>✕</button></div>
        {#if W.cleared && mems.length}<button class="btn go" onclick={() => { sheet = null; roll = { list: mems, once: false }; }}>🎞️ 思い出をまとめて流す</button>{/if}
        {#if mems.length}<h3 class="ah">お店の思い出</h3>{/if}
        {#each mems as m, i (i)}<button class="item sc" onclick={() => { sheet = null; roll = { list: [m], once: true }; }}><span class="ii">{St.SHOP_OF[m.shop].icon}</span><div class="id"><b>{titles(m).join('・')}</b><small>{m.day}日目</small></div><i>▶</i></button>{/each}
        {#if mems.length}<h3 class="ah">物語の名場面</h3>{/if}
        {#each scenes as id (id)}<button class="item sc" onclick={() => { sheet = null; replay = id; }}><span class="ii">{St.SHOP_OF[St.focusOf(id)]?.icon || '🌞'}</span><div class="id"><b>{St.sceneTitle(id)}</b></div><i>▶</i></button>{/each}
      </div>
    </div>
  {/if}

  {#if roll}<Roll list={roll.list} once={roll.once} {decoOf} play={audio.play} onend={() => { roll = null; sheet = 'album'; }} />{/if}

  {#if paused}
    <div class="ov" role="dialog" aria-label="休憩中">
      <div class="card">
        <div class="big">☕</div>
        <h2>休憩中</h2>
        <p>{W.day}日目・{yen(W.phase === 'open' ? S.coins : W.coins)}</p>
        <button class="btn go" onclick={() => { paused = false; audio.unlock(); }}>もどる</button>
        {#if W.phase === 'open' && !P}<button class="btn ghost" onclick={() => startPractice(W.cur)}>🔰 練習する</button>{/if}
        {@render sounds()}
        <a class="btn ghost" href="#/">一覧へ（保存済み）</a>
      </div>
    </div>
  {/if}
  {#if toast}<div class="toast">{toast}</div>{/if}
</div>
