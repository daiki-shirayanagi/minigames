<script>
  // 徘徊モードの画面: 通りの 3D の上に、声かけの吹き出し・会話・店の案内
  import * as St from './story.js';
  import { CAST } from './people.js';
  import { nameOf, callOf, talkOf } from './strollTalk.js';
  let { W, sc, play, say, onend, onwork } = $props();
  let call = $state.raw(null), chat = $state.raw(null), i = $state(0), n = $state(0), shop = $state(null), at = 0, hint = $state(true);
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
  const goTo = (id) => { play('tap'); sc.stroll.tap({ who: id }); };

  $effect(() => {
    const s = sc.stroll;
    s.cb.meet = meet; s.cb.shop = (id) => { play('tap'); shop = id; at = s.p.z; };
    s.cb.far = () => say('もっと近くで話しかけよう');
    const z0 = s.p.z;
    let raf; const loop = () => {
      raf = requestAnimationFrame(loop);
      const c = sc.caller(); if (c || call) call = c;
      if (hint && Math.abs(s.p.z - z0) > 2) hint = false;
      if (shop && Math.abs(s.p.z - at) > 2.5) shop = null; // 歩きだしたら、案内をしまう
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); s.cb.meet = s.cb.shop = s.cb.far = null; };
  });
  $effect(() => { const len = text.length; n = 0; const t = setInterval(() => { n++; if (n >= len) clearInterval(t); }, 28); return () => clearInterval(t); });
  $effect(() => { if (L) sc.stroll.say(L.me, L.mood, typing); });

  // キーボード: 矢印（WASD）で歩く
  const held = new Set(), KEY = { ArrowUp: 'u', w: 'u', ArrowDown: 'd', s: 'd', ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r' };
  const apply = () => { sc.stroll.keys.x = held.has('r') - held.has('l'); sc.stroll.keys.y = held.has('d') - held.has('u'); };
  function down(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (chat) bye(); else onend(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && e.target?.tagName !== 'BUTTON') { if (chat) next(); else if (call) goTo(call.id); else return; e.preventDefault(); return; }
    const k = KEY[e.key]; if (chat || !k || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); held.add(k); apply();
  }
  const up = (e) => { const k = KEY[e.key]; if (k) { held.delete(k); apply(); } };
</script>

<svelte:window onkeydown={down} onkeyup={up} onblur={() => { held.clear(); apply(); }} />
<div class="stroll">
  {#if !chat}
    <div class="stop">
      <button class="btn" onclick={onend}>← もどる</button>
      <span>ひだまり通り <b>{W.lv}</b>/12軒</span>
      <button class="btn" onclick={() => { play('tap'); sc.stroll.flip(); }}>🔄 ふり返る</button>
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
    {:else if hint}<p class="shint"><span>押したまま指を動かすと歩く、</span><span>人をタップで話す</span></p>{/if}
  {:else}
    <button class="tnext" aria-label="つぎへ" onclick={next}></button>
    <div class="tbox">
      <b class="nm">{L.me ? CAST.me.name : nameOf(chat.id)}</b>
      <p>{text.slice(0, n)}<span class="rest">{text.slice(n)}</span></p>
      {#if !typing}<i class="tri">▼</i>{/if}
    </div>
  {/if}
</div>
