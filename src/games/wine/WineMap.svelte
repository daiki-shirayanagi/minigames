<script>
  // 産地の地図。答えの産地を光らせ、ほかの産地はうすく出して位置関係を見せる
  import { MAPS } from './maps.js';
  import { SPOTS, COUNTRIES } from './visuals.js';
  let { ids } = $props();

  const belt = $derived(ids[0] === 'belt'); // 世界のワイン産地の帯（緯度30〜50度）
  const key = $derived(belt ? 'world' : SPOTS[ids[0]][0]);
  const map = $derived(MAPS[key]);
  const at = ([, lon, lat]) => [(lon - map.at[0]) * map.at[2], (map.at[1] - lat) * map.at[3]];
  const row = (lat) => (map.at[1] - lat) * map.at[3];
  const spots = $derived(Object.entries(SPOTS).filter(([id, s]) => s[0] === key && (key !== 'world' || ids.includes(id)))
    .map(([id, s]) => { const [x, y] = at(s); return { id, x, y, name: s[3], side: s[4], on: ids.includes(id) }; })
    .sort((a, b) => a.on - b.on));
  const names = $derived(belt ? '北緯・南緯30〜50度あたりに多い' : spots.filter((s) => s.on).map((s) => s.name).join('、'));
  const dx = { l: -9, r: 9, t: 0, b: 0 }, dy = { l: 4, r: 4, t: -10, b: 19 }, anchor = { l: 'end', r: 'start', t: 'middle', b: 'middle' };
</script>

<figure>
  <svg viewBox="0 0 320 {map.h}" role="img" aria-label="{COUNTRIES[key]}の地図。{names}">
    <path class="land" d={map.land} /><path class="focus" d={map.focus} /><path class="river" d={map.rivers} />
    {#if belt}{#each [[50, 30], [-30, -50]] as [a, b] (a)}<rect class="belt" y={row(a)} width="320" height={row(b) - row(a)} />{/each}{/if}
    {#each spots as s (s.id)}
      <g class:on={s.on}>
        {#if s.on}<circle class="halo" cx={s.x} cy={s.y} r="13" />{/if}
        <circle class="dot" cx={s.x} cy={s.y} r={s.on ? 5 : 2.5} />
        <text x={s.x + dx[s.side] * (s.on ? 1 : 0.6)} y={s.y + dy[s.side]} text-anchor={anchor[s.side]}>{s.name}</text>
      </g>
    {/each}
  </svg>
  <figcaption>📍 {COUNTRIES[key]}：{names}</figcaption>
</figure>

<style>
  figure { margin: 0; overflow: hidden; border-radius: var(--r-sm); background: var(--surface); }
  svg { display: block; width: 100%; background: #16324f; }
  .land { fill: #4b4a5e; stroke: #16324f; stroke-width: .7; }
  .focus { fill: #77736b; stroke: #16324f; stroke-width: .7; }
  .river { fill: none; stroke: #7cc0f0; stroke-width: 1.3; stroke-linejoin: round; }
  .belt { fill: var(--accent); opacity: .45; }
  .dot { fill: #d8d3c6; }
  text { fill: #e9e4d8; font: 700 10px var(--font); paint-order: stroke; stroke: #1c1a2b; stroke-width: 2.5px; stroke-linejoin: round; }
  .on .dot { fill: #fff; stroke: #c2163e; stroke-width: 2.5; }
  .halo { fill: var(--accent); opacity: .6; }
  .on text { fill: #fff; font-size: 14px; font-weight: 900; stroke-width: 3.5px; }
  figcaption { padding: var(--s-2) var(--s-3); font-size: var(--fs-sm); font-weight: 700; }
</style>
