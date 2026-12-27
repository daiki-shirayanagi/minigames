<script>
  // 花図鑑: 場面・花・組み立ての知識。まだ関わっていないことは「？」
  import { guide } from './shops/flower.js';
  import { FLOWERS, ROLES, TONE } from './shops/flowers.js';
  let { S, onclose } = $props();
  const G = $derived(guide(S)), all = $derived([...G.scenes, ...G.rules, ...G.flowers]);
  let tab = $state('scenes');
  const hex = (c) => '#' + TONE[c].toString(16).padStart(6, '0');
</script>

<div class="ov fguide" role="dialog" aria-label="花図鑑">
  <button class="ovbg" aria-label="閉じる" tabindex="-1" onclick={onclose}></button>
  <div class="sheet">
    <div class="sh"><h2>📒 花図鑑</h2><span class="fgn">{all.filter((x) => x.open).length} / {all.length}</span><button class="x" aria-label="閉じる" onclick={onclose}>✕</button></div>
    <div class="ftabs">{#each [['scenes', '場面'], ['flowers', '花'], ['rules', '決まりごと']] as [k, t] (k)}<button class:on={tab === k} aria-pressed={tab === k} onclick={() => (tab = k)}>{t}</button>{/each}</div>
    {#each G[tab] as x (x.id)}
      <div class="fent" class:shut={!x.open}>
        <b>{x.name}{#if x.f}<small>{ROLES[FLOWERS[x.f].role]}・{FLOWERS[x.f].price}円</small><span class="dots">{#each FLOWERS[x.f].colors as c (c)}<i style="background:{hex(c)}"></i>{/each}</span>{/if}</b>
        <p>{x.open ? x.text : '？？？'}</p>
      </div>
    {/each}
    <p class="note">特注で関わったことが、書きこまれます</p>
  </div>
</div>
