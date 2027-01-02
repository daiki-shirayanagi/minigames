<script>
  // 解説に添える絵のまとまり。中身は visuals.js
  import Bottle from './Bottle.svelte';
  import WineMap from './WineMap.svelte';
  import { VISUALS, WINES, SHAPES } from './visuals.js';
  let { id } = $props();
  const v = $derived(VISUALS[id]);
  const w = $derived(v.w && WINES[v.w]);
  // 「🍒 さくらんぼ」「#5a1a63 カシス」を、絵と名前に分ける。どちらでもなければ名前だけ
  const part = (s) => { const i = s.indexOf(' '), head = s.slice(0, i); return /^[#\P{ASCII}]/u.test(head) ? [head, s.slice(i + 1)] : ['', s]; };
</script>

{#snippet icon(x)}{#if x[0] === '#'}<i class="ball" style:background={x}></i>{:else if x}<i>{x}</i>{/if}{/snippet}

<div class="visual">
  {#if w}
    <div class="wine">
      <div class="pic"><Bottle shape={w[0]} glass={w[1]} wine={w[2]} name={w[3]} /></div>
      <div class="about">
        <b>{w[3]}</b><small lang="fr">{w[4]}</small>
        <ul><li><i class="ball" style:background={w[2]}></i>{w[5]}</li>{#each v.a ?? [] as s (s)}{@const [e, t] = part(s)}<li>{@render icon(e)}{t}</li>{/each}</ul>
        <small>{SHAPES[w[0]]}</small>
      </div>
    </div>
  {/if}
  {#if v.g}
    <div class="glasses">
      {#each v.g as [color, name] (name)}
        <div><svg viewBox="0 0 40 74" aria-hidden="true"><path d="M8.500 22h23c1 15-3 25-11.500 25S7.500 37 8.500 22z" fill={color} /><path d="M9 4h22c5 26 0 43-11 43S4 30 9 4zM20 47v23M10 71h20" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.800" stroke-linecap="round" /></svg>{name}</div>
      {/each}
    </div>
  {/if}
  {#if v.a && !w}<ul class="hints">{#each v.a as s (s)}{@const [e, t] = part(s)}<li>{@render icon(e)}{t}</li>{/each}</ul>{/if}
  {#each v.f ?? v.c ?? [] as [head, ...steps] (head)}
    <div class="flow" class:steps={v.f}><b>{head}</b><ol>{#each steps as s (s)}{@const [e, t] = part(s)}<li>{@render icon(e)}<span>{t}</span></li>{/each}</ol></div>
  {/each}
  {#if v.t}<ol class="tiers">{#each v.t as t, n (t)}<li style:width="{40 + n * 20}%">{t}</li>{/each}</ol>{/if}
  {#if v.m}<WineMap ids={v.m} />{/if}
</div>

<style>
  .visual { display: grid; gap: var(--s-3); margin: var(--s-2) 0 var(--s-4); font-size: var(--fs-sm); line-height: 1.5; }
  ul, ol { list-style: none; margin: 0; padding: 0; }
  i { font-style: normal; font-size: 1.25rem; line-height: 1; }
  .ball { flex: none; width: 1.1rem; height: 1.1rem; margin: 0 .1rem; border: 1.5px solid rgb(255 255 255 / .6); border-radius: 50%; }
  small { color: var(--text-dim); font-size: var(--fs-sm); }

  .wine { display: flex; align-items: center; gap: var(--s-3); padding: var(--s-3); background: var(--surface); border-radius: var(--r-sm); }
  .pic { flex: 0 0 46%; max-width: 200px; }
  .about { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .about > b { font-size: 1rem; font-weight: 900; }
  .about ul { display: grid; gap: var(--s-1); margin: var(--s-1) 0; }
  .about li, .hints li { display: flex; align-items: center; gap: var(--s-2); font-weight: 700; }

  .glasses { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: var(--s-2); padding: var(--s-3); background: var(--surface); border-radius: var(--r-sm); text-align: center; font-weight: 700; }
  .glasses svg { display: block; height: 96px; margin: 0 auto var(--s-1); }
  .hints { display: flex; flex-wrap: wrap; gap: var(--s-2) var(--s-4); }

  .flow { padding: var(--s-3); background: var(--surface); border-radius: var(--r-sm); }
  .flow b { color: var(--accent); }
  .flow ol { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: var(--s-4); margin-top: var(--s-1); }
  .flow li { position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; text-align: center; font-weight: 700; }
  .flow li i { font-size: 1.75rem; }
  .steps li + li::before { content: '→'; position: absolute; left: calc(var(--s-4) * -1); top: 50%; width: var(--s-4); transform: translateY(-50%); color: var(--text-dim); }

  .tiers { display: grid; justify-items: center; gap: 3px; text-align: center; font-weight: 700; }
  .tiers li { padding: var(--s-1) 0; background: var(--surface-2); border-radius: 4px; }
  .tiers li:first-child { background: var(--accent); color: #1d0f22; }
</style>
