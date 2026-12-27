<script>
  // 徘徊モードの画面: 通りの 3D の上に、声かけの吹き出し・会話・店の案内
  import * as St from './story.js';
  import { CAST } from './people.js';
  import { nameOf, callOf, talkOf } from './strollTalk.js';
  let { W, sc, play, onend, onwork } = $props();
  let call = $state.raw(null), chat = $state.raw(null), i = $state(0), n = $state(0), shop = $state(null), hint = $state(true);
  const times = new Map(); // だれに何回話しかけたか
  const L = $derived(chat?.lines[i]), text = $derived(L?.text || ''), typing = $derived(n < text.length);
  const X = $derived(shop && St.SHOP_OF[shop]), open = $derived(shop && St.isOpen(W, shop));

  function meet(id) {
    const k = times.get(id) || 0; times.set(id, k + 1);
    chat = { id, lines: talkOf(id, W, k) }; i = 0; shop = null; hint = false; play('arrive'); sc.stroll.talk(id);
  }
  function next() {
    if (typing) { n = text.length; return; }
    play('tap');
    if (i + 1 < chat.lines.length) i++; else bye();
  }
  function bye() { chat = null; sc.stroll.talk(null); }
  const goTo = (id) => { play('tap'); sc.stroll.go({ who: id }); };

  $effect(() => {
    const s = sc.stroll;
    s.cb.meet = meet; s.cb.shop = (id) => { shop = id; hint = false; };
    let raf; const loop = () => {
      raf = requestAnimationFrame(loop);
      const c = sc.caller(); if (c || call) call = c;
      if (shop && s.away(shop)) shop = null; // 店の前からはなれたら、案内をしまう
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); s.cb.meet = s.cb.shop = null; };
  });
  $effect(() => { const len = text.length; n = 0; const t = setInterval(() => { n++; if (n >= len) clearInterval(t); }, 28); return () => clearInterval(t); });
  $effect(() => { if (L) sc.stroll.say(L.me, L.mood, typing); });

  // キーボード: 矢印（WASD）で歩く
  const held = new Set(), KEY = { ArrowUp: 'u', w: 'u', ArrowDown: 'd', s: 'd', ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r' };
  const apply = () => { sc.stroll.keys.turn = held.has('r') - held.has('l'); sc.stroll.keys.go = held.has('u') - held.has('d') * 0.6; };
  function down(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (chat) bye(); else onend(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && e.target?.tagName !== 'BUTTON') { if (chat) next(); else if (call) goTo(call.id); else return; e.preventDefault(); return; }
    const k = KEY[e.key]; if (!k || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); hint = false; held.add(k); apply();
  }
  const up = (e) => { const k = KEY[e.key]; if (k) { held.delete(k); apply(); } };
</script>

<svelte:window onkeydown={down} onkeyup={up} onblur={() => { held.clear(); apply(); }} />
<div class="stroll">
  {#if !chat}
    <div class="stop">
      <button class="btn" onclick={onend}>← もどる</button>
      <span>ひだまり通り <b>{W.lv}</b>/12軒</span>
    </div>
    {#if call}
      {#key call.id}<button class="hey" style="left:clamp(80px, {call.x}px, calc(100% - 80px));top:{call.y}px" onclick={() => goTo(call.id)}>{callOf(call.id)}</button>{/key}
    {/if}
    {#if X}
      <div class="scard">
        <span class="ii">{open ? X.icon : '🔒'}</span>
        <div class="id"><b>{open ? X.name : '閉まったシャッター'}</b><small>{open ? X.give : 'まだ、だれも開けていない'}</small></div>
        {#if W.shops[shop] && St.canWork(W, shop)}<button class="btn go" onclick={() => onwork(shop)}>ここで働く</button>{/if}
      </div>
    {:else if hint}<p class="shint"><span>タップした所へ歩きます。</span><span>人をタップで話す、</span><span>横になぞると見まわす</span></p>{/if}
  {:else}
    <button class="tnext" aria-label="つぎへ" onclick={next}></button>
    <div class="tbox">
      <b class="nm">{L.me ? CAST.me.name : nameOf(chat.id)}</b>
      <p>{text.slice(0, n)}<span class="rest">{text.slice(n)}</span></p>
      {#if !typing}<i class="tri">▼</i>{/if}
    </div>
  {/if}
</div>
