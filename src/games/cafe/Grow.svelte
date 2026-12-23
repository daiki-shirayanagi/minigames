<script>
  // お店を育てる: カフェと新しい4つの店で同じ画面。tabs があれば、店を切りかえられる
  import Person from './Person.svelte';
  import { grow, SHOP_OF } from './story.js';
  import { CAST, STAFF_LOOK } from './people.js';
  let { id, S, coins, tabs = [], goalIds = [], onbuy, onclose, ontab } = $props();
  const yen = (n) => '¥' + Math.floor(n).toLocaleString('ja-JP');
  const A = $derived(grow(id));
  const list = $derived([...A.list(S)].sort((a, b) => goalIds.includes(b.id) - goalIds.includes(a.id)));
  const lookOf = (it) => STAFF_LOOK[it.id] && id === 'cafe' ? STAFF_LOOK[it.id] : it.look ? CAST[it.look].look : null;
</script>

<div class="ov" role="dialog" aria-label="お店を育てる">
  <button class="ovbg" aria-label="閉じる" tabindex="-1" onclick={onclose}></button>
  <div class="sheet">
    <div class="sh">
      <h2>🛒 お店を育てる</h2>
      <span class="coins">🪙 <b>{yen(coins)}</b></span>
      <button class="x" aria-label="閉じる" onclick={onclose}>✕</button>
    </div>
    {#if tabs.length > 1}
      <div class="stabs">{#each tabs as t (t)}<button class:on={t === id} onclick={() => ontab(t)}>{SHOP_OF[t].icon}<small>{SHOP_OF[t].kind}</small></button>{/each}</div>
    {/if}
    <p class="own">{SHOP_OF[id].name}・そろえた物 <b>{A.level(S)}</b> / {A.total}</p>
    {#if !list.length}<p class="empty">全部そろった！</p>{/if}
    {#each list as it (it.id)}
      {@const look = lookOf(it)}
      <div class="item" class:locked={it.locked} class:want={goalIds.includes(it.id)}>
        <span class="ii">{#if look}<Person {look} size={40} />{:else}{it.icon}{/if}</span>
        <div class="id"><span class="cat">{goalIds.includes(it.id) ? '目標' : it.cat}</span><b>{A.name(it, it.lv + 1)}</b><small>{it.desc}</small>{#if it.locked && it.why}<small class="why">🔒 {it.why}</small>{/if}</div>
        {#if it.locked}<span class="lockp">{yen(it.price)}</span>
        {:else}<button class="btn buy" data-buy={it.id} disabled={coins < it.price} onclick={() => onbuy(it)}>{yen(it.price)}</button>{/if}
      </div>
    {/each}
    <p class="note">※ 買い物中はお店の時間が止まります</p>
  </div>
</div>
