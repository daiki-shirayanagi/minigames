<script>
  // 特注アレンジ: 相談を聞く → 花を選ぶ → 仕上げ → 束ねて渡す場面（gift3d.js）→ 点。開いているあいだ、店の時計は止まる（MiniShop.svelte）
  import { onMount, untrack } from 'svelte';
  import Person from './Person.svelte';
  import FlowerGuide from './FlowerGuide.svelte';
  import { createBouquetView, shopIcons } from './shop3d.js';
  import { createGift } from './gift3d.js';
  import { ICONS } from './icons.svelte.js';
  import { has } from './shops/core.js';
  import { FLOWERS, ROLES, have } from './shops/flowers.js';
  import { SCENES, PAPERS, CARE, MAX_N, cost, count, score, stock, rate, wishText, joy, thanks } from './shops/custom.js';
  import { finish, decline } from './shops/flower.js';
  let { S, c, emit, onclose, play, say } = $props();
  // q は渡したあとも使うので、開いたときの物を持っておく
  // svelte-ignore state_referenced_locally
  const q = $state.snapshot(c.sp);
  const yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP'), hex = (n) => '#' + n.toString(16).padStart(6, '0');
  let step = $state('hear'), tab = $state('main'), book = $state(false), peeked = $state(null), peekAt = $state(''), res = $state(null), shown = $state(0);
  let items = $state([]), care = $state({ toge: false, kafun: false, hosui: false }), paper = $state('白');
  let canvas = $state(), box = $state(), view = $state.raw(null);
  let giftCv = $state(), giftBox = $state(), scene = $state('gather'); // 渡す場面。scene は gift3d.js の AT の名前
  let gift, late = []; // late: お金の音と表示は、点を見せるときに出す
  const fl = $derived(stock(S)), total = $derived(cost(items)), n = $derived(count(items));
  const chips = $derived(fl.filter((f) => FLOWERS[f].role === tab).flatMap((f) => FLOWERS[f].colors.map((c) => [f, c])));
  // まだかなえていない希望（色か花）が、どの棚にあるか。棚の名前に印を付ける
  const wishIn = $derived(Object.keys(ROLES).filter((r) => q.wish.some((w) => { const hit = ([f, c]) => (w.c ? c === w.c : f === w.f); return !w.no && !items.some(hit) && fl.some((f) => FLOWERS[f].role === r && FLOWERS[f].colors.some((c) => hit([f, c]))); })));
  // いまは使えない花も、理由を付けて並べる。まだ仕入れていないか、季節がちがう
  const shut = $derived(Object.keys(FLOWERS).filter((f) => FLOWERS[f].role === tab && !fl.includes(f)).map((f) => ({ f, own: have(S).includes(f), when: FLOWERS[f].season?.join('と') })));
  const whyShut = (x) => (x.own ? `${FLOWERS[x.f].name}を特注に使えるのは、${x.when}だけ` : `${FLOWERS[x.f].name}は、「お店を育てる」で仕入れると使える`);
  const numOf = (f, c) => items.find((x) => x[0] === f && x[1] === c)?.[2] || 0;
  const roleN = (r) => items.filter((x) => FLOWERS[x[0]].role === r).reduce((a, x) => a + x[2], 0);
  const memo = [['場面', SCENES[q.scene].name], ...q.wish.map((w) => ['希望', wishText(w)]), ...(q.cat ? [['家', '猫がいる']] : []), ...(q.far ? [['移動', '長い']] : []), ['予算', yen(q.budget)]];
  const key = (f, c) => `x_${f}_${c}`;

  function add(f, c) {
    if (n >= MAX_N) { say(`花は${MAX_N}本まで`); play('no'); return; }
    if (total + FLOWERS[f].price > q.budget) { say('予算を超えてしまう'); play('no'); return; }
    const x = items.find((x) => x[0] === f && x[1] === c); if (x) x[2]++; else items.push([f, c, 1]);
    play('tap');
  }
  function sub(f, c) { const i = items.findIndex((x) => x[0] === f && x[1] === c); if (i < 0) return; if (--items[i][2] <= 0) items.splice(i, 1); play('set'); }
  const B = () => ({ items: $state.snapshot(items), care: $state.snapshot(care), paper });
  function go(s) { step = s; play(s === 'care' ? 'done' : 'tap'); }
  function peek() { peekAt = step; peeked = score(q, B()).total; play('done'); }
  function hand() { res = finish(S, c, B(), (...a) => late.push(a)); scene = 'gather'; step = 'gift'; }
  function onScene(k) { scene = k; const snd = { gather: 'set', paper: 'steam', bow: 'set', done: 'buy', give: 'give', react: joy(res.total) >= 3 && q.scene !== 'sonae' ? 'close' : joy(res.total) ? 'done' : 'no' }[k]; if (snd) play(snd); }
  function showScore() {
    step = 'result'; for (const a of late.splice(0)) emit(...a);
    const t0 = performance.now(), run = (t) => { const k = Math.min(1, (t - t0) / 900); shown = Math.round(res.total * k); if (k < 1 && step === 'result') requestAnimationFrame(run); };
    requestAnimationFrame(run);
  }
  // 画面の大きさに合わせながら、毎フレーム描く。返り値は片づけ
  function runView(v, el) {
    const fit = () => v.resize(el.clientWidth, el.clientHeight), ro = new ResizeObserver(fit); fit(); ro.observe(el);
    let raf, last = performance.now(); const loop = (t) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; v.render(dt); }; raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); v.destroy(); };
  }
  $effect(() => { view?.set($state.snapshot(items), step === 'care' || step === 'result' ? paper : null); });
  $effect(() => {
    if (!canvas || !box) return;
    const v = createBouquetView(canvas), end = runView(v, box); view = v;
    return () => { end(); view = null; };
  });
  $effect(() => {
    if (!giftCv || !giftBox) return;
    const el = giftBox, cv = giftCv;
    return untrack(() => {
      gift = createGift(cv, { items: $state.snapshot(items), paper, look: c.look, joy: joy(res.total), quiet: q.scene === 'sonae', danger: res.danger, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, on: onScene });
      const end = runView(gift, el); return () => { end(); gift = null; };
    });
  });
  onMount(() => {
    const want = Object.keys(FLOWERS).flatMap((f) => FLOWERS[f].colors.map((c) => [key(f, c), `bloom:${f}:${c}`])).filter(([k]) => !ICONS[k]);
    if (want.length) shopIcons(Object.fromEntries(want), 96).then((x) => Object.assign(ICONS, x), () => {});
  });
  const cap = $derived({ gather: `選んだ${n}本を、らせんに組んで`, paper: `${paper}い包み紙で、くるりと`.replace('桃い', '桃色の').replace('橙い', '橙色の'), bow: 'リボンを、きゅっと結んで', done: 'できあがり！', give: 'お待たせしました', look: '…' }[scene]);
  const word = (p) => (p >= 100 ? '満点の花束！' : p >= 90 ? 'すばらしい！' : p >= 75 ? 'よろこんでくれた' : p >= 50 ? 'まずまず' : 'うーん…');
</script>

<div class="bq" role="dialog" aria-label="特注アレンジ">
  {#if step === 'gift'}
    {@const j = joy(res.total)}
    <div class="gift j{j}" class:quiet={q.scene === 'sonae'} class:lit={scene === 'done' || (scene === 'react' && j >= 3)} class:react={scene === 'react'}>
      <div class="gtop" aria-live="polite">{#key scene}{#if scene === 'react'}<p class="gsay">{thanks(q, res)}</p>{:else}<p class="gcap" class:big={scene === 'done'}>{cap}</p>{/if}{/key}</div>
      <div class="gbox" bind:this={giftBox}><canvas bind:this={giftCv}></canvas></div>
      {#if scene === 'react'}<button class="btn go" onclick={showScore}>点を見る</button>{:else}<button class="btn gskip" onclick={() => gift?.skip()}>先へ ▶▶</button>{/if}
    </div>
  {:else}
  <div class="bqin">
    <div class="bqh">
      <Person look={c.look} mood={res ? (res.total >= 75 ? 'happy' : res.total >= 50 ? 'ok' : 'meh') : 'ok'} size={step === 'hear' ? 72 : 44} />
      {#if step === 'hear'}<div class="bqsay">{#each q.say as l}<p>{l}</p>{/each}<p>予算は{yen(q.budget)}で</p></div>
      {:else}<div class="bqmemo">{#each memo as [k, v]}<span><i>{k}</i>{v}</span>{/each}</div>{/if}
    </div>

    {#if step === 'hear'}
      <div class="bqsp"></div>
      <div class="bqstop">⏸ 相談のあいだ、店の時計は止まっています</div>
      <div class="bqsp"></div>
      <button class="btn go" onclick={() => go('pick')}>引き受ける</button>
      <button class="btn ghost" onclick={() => { decline(c); onclose(); }}>今日は受けない</button>
    {:else}
      <div class="bqview" class:small={step === 'result'} bind:this={box}><canvas bind:this={canvas}></canvas>
        {#if !n}<p class="bqempty">下の4つの棚から、花を選ぼう</p>{/if}
        {#if step !== 'result'}<button class="btn bqbook" onclick={() => (book = true)}>📒 花図鑑</button>{/if}
        {#if step !== 'result' && has(S, 'note') && n}
          {#if peeked == null}<button class="btn bqpeek" onclick={peek}>いまの点を見る<small>1回だけ</small></button>{:else}<span class="bqpeek pk0">{peekAt === 'pick' ? '仕上げ前の点' : '見たときの点'} <b>{peeked}</b></span>{/if}
        {/if}
      </div>
    {/if}

    {#if step === 'pick'}
      <div class="bqmoney"><span>{n}本</span><div class="gp"><i style="transform:scaleX({Math.min(1, total / q.budget)})"></i></div><b>{yen(total)}</b><small>のこり {yen(q.budget - total)}</small></div>
      <div class="ftabs">{#each Object.entries(ROLES) as [k, t] (k)}<button class:on={tab === k} aria-pressed={tab === k} onclick={() => { tab = k; play('tap'); }}>{t}{#if roleN(k)}<em>{roleN(k)}</em>{/if}{#if wishIn.includes(k)}<i>希望</i>{/if}</button>{/each}</div>
      <div class="fgrid">
        {#each chips as [f, col] (f + col)}
          {@const m = numOf(f, col)}
          <div class="fchip" class:on={m > 0}>
            <button class="fadd" data-f="{f}:{col}" aria-label="{FLOWERS[f].name}（{col}）を足す" onclick={() => add(f, col)}>
              {#if ICONS[key(f, col)]}<img src={ICONS[key(f, col)]} width="44" height="44" alt="" draggable="false" />{:else}<span class="fph"></span>{/if}
              <b>{FLOWERS[f].name}</b><small>{col === '緑' ? '' : col + '・'}{FLOWERS[f].price}円</small>
            </button>
            {#if m}<button class="fsub" aria-label="{FLOWERS[f].name}（{col}）を減らす" onclick={() => sub(f, col)}>−</button><em>{m}</em>{/if}
          </div>
        {/each}
        {#each shut as x (x.f)}
          <div class="fchip shut"><button class="fadd" aria-label={whyShut(x)} onclick={() => { say(whyShut(x)); play('no'); }}>
            {#if ICONS[key(x.f, FLOWERS[x.f].colors[0])]}<img src={ICONS[key(x.f, FLOWERS[x.f].colors[0])]} width="44" height="44" alt="" draggable="false" />{:else}<span class="fph"></span>{/if}
            <b>{FLOWERS[x.f].name}</b><small>{x.own ? `${x.when}だけ` : '🔒 仕入れ前'}</small>
          </button></div>
        {/each}
      </div>
      <button class="btn go" disabled={!n} onclick={() => go('care')}>束ねて、仕上げへ</button>
    {:else if step === 'care'}
      <div class="bqcare">
        <h3>下処理<small>要るものを選ぶ</small></h3>
        <div class="crow">{#each Object.entries(CARE) as [k, [ic, t, d]] (k)}<button class="cbtn" class:on={care[k]} aria-pressed={care[k]} data-care={k} onclick={() => { care[k] = !care[k]; play('tap'); }}><span>{ic}</span><b>{t}</b><small>{d}</small></button>{/each}</div>
        <h3>包み紙</h3>
        <div class="crow">{#each Object.entries(PAPERS) as [k, v] (k)}<button class="pbtn" class:on={paper === k} aria-pressed={paper === k} aria-label="{k}の包み紙" style="--p:{hex(v)}" onclick={() => { paper = k; play('tap'); }}><i></i>{k}</button>{/each}</div>
      </div>
      <div class="bqtwo"><button class="btn ghost2" onclick={() => go('pick')}>花を選び直す</button><button class="btn go" onclick={hand}>お客さんへ渡す</button></div>
    {:else if step === 'result'}
      <div class="bqres">
        <div class="bqscore"><b>{shown}</b>点<span>{word(res.total)}</span></div>
        <p class="bqyen">+{yen(res.yen)}<small>予算の{rate(res.total)}倍</small></p>
        {#each res.parts as p (p.k)}
          <div class="bqpart" class:ok={p.got === p.max}><span>{p.name}</span><div class="gp"><i style="transform:scaleX({p.got / p.max})"></i></div><b>{p.got}/{p.max}</b>{#each p.why as w}<p>{w}</p>{/each}</div>
        {/each}
        {#if res.danger}<p class="bqnew">危険な花が入っていたので、40点で止まりました</p>{/if}
        {#if res.fresh.length}<p class="bqnew">📒 花図鑑に {res.fresh.length}件 書きこみました</p>{/if}
      </div>
      <div class="bqtwo"><button class="btn ghost2" onclick={() => (book = true)}>📒 花図鑑</button><button class="btn go" onclick={onclose}>店にもどる</button></div>
    {/if}
  </div>
  {/if}
  {#if book}<FlowerGuide {S} onclose={() => (book = false)} />{/if}
</div>
