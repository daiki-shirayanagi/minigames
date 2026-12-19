<script>
  // 道具の絵（SVG, 64x64）。st は S.st（状態で中身・湯気・しずくが変わる）
  let { kind, st = null, pouring = false } = $props();
  const busy = (o, k = 'busy') => !!(o && o[k] > 0);
</script>

<svg viewBox="0 0 64 64" aria-hidden="true" class={kind}>
  {#if kind === 'beans'}
    <path d="M14 22 C12 34 12 50 16 56 C22 60 42 60 48 56 C52 50 52 34 50 22 Z" fill="#c9a26b" />
    <path d="M14 22 C20 18 44 18 50 22 C46 26 18 26 14 22 Z" fill="#b08752" />
    <path d="M20 22 C22 12 42 12 44 22" fill="#5a3218" />
    <g fill="#6b3b1e" stroke="#3a1e0e" stroke-width=".6">{#each [[24, 14], [31, 11], [38, 14], [28, 18], [35, 18]] as [x, y]}<ellipse cx={x} cy={y} rx="3.2" ry="2.3" /><path d="M{x - 2} {y} q2 -1 4 0" fill="none" />{/each}</g>
    <rect x="22" y="34" width="20" height="12" rx="2" fill="#f4e2c3" /><path d="M27 40 h10" stroke="#7a4b2c" stroke-width="2" stroke-linecap="round" />
  {:else if kind === 'paper'}
    {#each [0, 1, 2] as i}
      <path d="M{12 + i * 3} {50 - i * 9} L{52 - i * 3} {50 - i * 9} L{42 - i * 3} {30 - i * 9} L{22 + i * 3} {30 - i * 9} Z" fill={i === 2 ? '#fffdf8' : '#f2ebdd'} stroke="#d9cdb6" stroke-width="1" />
    {/each}
    <path d="M27 17 h10" stroke="#d9cdb6" stroke-dasharray="2 2" />
  {:else if kind === 'cups'}
    {#each [[10, 30], [30, 30], [20, 12]] as [x, y]}
      <path d="M{x + 20} {y + 8} a5 5 0 0 1 0 10" fill="none" stroke="#fff" stroke-width="3" />
      <path d="M{x} {y + 4} h20 v12 a6 6 0 0 1 -6 6 h-8 a6 6 0 0 1 -6 -6 Z" fill="#fff" stroke="#d9cfc4" stroke-width="1" />
      <ellipse cx={x + 10} cy={y + 4} rx="10" ry="2.4" fill="#efe7dc" stroke="#d9cfc4" stroke-width=".8" />
    {/each}
  {:else if kind === 'ice'}
    <path d="M10 28 h44 l-5 28 h-34 Z" fill="#7cc4ff" fill-opacity=".35" stroke="#b9e1ff" stroke-width="1.5" />
    <g fill="#fff" fill-opacity=".9" stroke="#cfe8ff" stroke-width=".8">
      <rect x="15" y="18" width="11" height="11" rx="2.5" transform="rotate(-12 20 23)" /><rect x="27" y="15" width="11" height="11" rx="2.5" transform="rotate(8 32 20)" />
      <rect x="38" y="19" width="10" height="10" rx="2.5" transform="rotate(20 43 24)" /><rect x="21" y="28" width="10" height="10" rx="2.5" /><rect x="33" y="29" width="10" height="10" rx="2.5" transform="rotate(-6 38 34)" />
    </g>
  {:else if kind === 'milk'}
    <path d="M18 20 L32 8 L46 20 Z" fill="#e8eef3" stroke="#c4ccd3" /><rect x="18" y="20" width="28" height="38" rx="2" fill="#fff" stroke="#c4ccd3" />
    <rect x="18" y="34" width="28" height="12" fill="#5b8bd9" /><text x="32" y="43.5" font-size="8" text-anchor="middle" fill="#fff" font-weight="900">MILK</text>
    <rect x="30" y="5" width="6" height="5" rx="1" fill="#5b8bd9" />
  {:else if kind === 'choco'}
    <path d="M26 8 h12 v8 l4 6 v32 a4 4 0 0 1 -4 4 h-12 a4 4 0 0 1 -4 -4 v-32 l4 -6 Z" fill="#5a2e15" />
    <rect x="28" y="3" width="8" height="6" rx="1.5" fill="#d33" />
    <rect x="24" y="30" width="16" height="16" rx="2" fill="#f2d7b0" /><text x="32" y="42" font-size="10" text-anchor="middle" fill="#5a2e15" font-weight="800">C</text>
  {:else if kind === 'dough'}
    <path d="M8 34 h48 a24 20 0 0 1 -48 0 Z" fill="#e9eef2" stroke="#c4ccd3" />
    <path d="M14 34 C16 24 26 20 32 22 C40 18 50 24 50 34 Z" fill="#f6d9a6" />
    <circle cx="26" cy="28" r="1.4" fill="#e7bf80" /><circle cx="38" cy="26" r="1.4" fill="#e7bf80" />
  {:else if kind === 'grinder'}
    {@const g = st.grinder}
    <path d="M18 6 h28 l-6 14 h-16 Z" fill="#e8f2f8" fill-opacity=".5" stroke="#c9d7e0" stroke-width="1.2" />
    {#if busy(g)}<g fill="#6b3b1e">{#each [[25, 14], [31, 12], [37, 14], [29, 17], [34, 17]] as [x, y]}<ellipse cx={x} cy={y} rx="2.4" ry="1.7" />{/each}</g>{/if}
    <rect x="20" y="20" width="24" height="32" rx="4" fill="#3c3f46" />
    <g class="crank" class:spin={busy(g)}><rect x="30.5" y="1" width="3" height="8" rx="1.5" fill="#9aa0a8" /><circle cx="32" cy="2" r="3" fill="#c27a3f" /></g>
    <rect x="22" y="40" width="20" height="10" rx="2" fill="#262830" />
    <rect x="16" y="52" width="32" height="5" rx="2" fill="#2b2d33" />
  {:else if kind === 'dose'}
    <path d="M10 40 h44 l-4 12 a4 4 0 0 1 -4 3 h-28 a4 4 0 0 1 -4 -3 Z" fill="#b9c1c9" stroke="#8f98a1" />
    <path d="M13 40 C18 28 46 28 51 40 Z" fill="#6b3b1e" />
    <g fill="#8a5530">{#each [[22, 35], [30, 33], [40, 35], [35, 37]] as [x, y]}<circle cx={x} cy={y} r="1.3" />{/each}</g>
  {:else if kind === 'stand'}
    <rect x="14" y="54" width="36" height="5" rx="2" fill="#8a5a3b" />
    <rect x="17" y="30" width="4" height="25" fill="#a06a42" /><rect x="43" y="30" width="4" height="25" fill="#a06a42" />
    <rect x="14" y="27" width="36" height="5" rx="2" fill="#a06a42" />
  {:else if kind === 'dripper'}
    {@const d = st.dripper}
    <path d="M6 6 h52 l-16 26 h-20 Z" fill="#f1e5d1" stroke="#d6c3a5" stroke-width="1.4" />
    <path d="M22 32 h20 v4 h-20 Z" fill="#d6c3a5" />
    {#if d.paper}<path d="M10 8 h44 l-13.5 22 h-17 Z" fill={d.step === 'used' ? '#d8c3a8' : '#fffdf8'} stroke="#e3d7c2" stroke-width=".8" />{/if}
    {#if d.grounds}
      {@const top = 22 - Math.min(1, d.water) * 9}
      <path d="M{14 + (22 - top) * .7} {top} h{36 - (22 - top) * 1.4} L40 28 h-16 Z" fill={d.step === 'used' ? '#7a5a40' : d.water > 0 ? '#3f2212' : '#6b3b1e'} />
      {#if d.step === 'bloom'}<ellipse class="bloom" cx="32" cy={top} rx="12" ry="4" fill="#8a5530" />{/if}
      {#if d.water > 0 && d.step !== 'used'}<ellipse cx="32" cy={top} rx="10" ry="2.2" fill="#c88a4f" opacity=".7" />{/if}
    {/if}
    {#if d.step === 'drip' || d.step === 'bloom'}<g class="drip" fill="#4a2716"><circle cx="32" cy="40" r="1.8" /><circle cx="32" cy="47" r="1.5" /></g>{/if}
    {#if d.step === 'used'}<g class="steamy" stroke="#fff" stroke-width="1.6" fill="none" opacity=".5"><path d="M26 6 q-2 -2 0 -4" /><path d="M36 6 q-2 -2 0 -4" /></g>{/if}
  {:else if kind === 'server'}
    {@const sv = st.server}
    {@const lvl = Math.min(1, sv.n / 4)}
    <path d="M44 24 q10 2 6 18" fill="none" stroke="#3a3a3a" stroke-width="3.5" stroke-linecap="round" />
    <clipPath id="svclip2"><path d="M16 16 h32 l2 34 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 Z" /></clipPath>
    <g clip-path="url(#svclip2)">
      {#if sv.n > 0}<rect x="10" y={58 - 40 * lvl} width="44" height="44" fill={sv.kind === 'iced' ? '#3b2012' : '#5a3420'} />{/if}
      {#if sv.ice || (sv.n > 0 && sv.kind === 'iced')}
        <g fill="#fff" fill-opacity=".75" stroke="#cfe8ff" stroke-width=".8">
          <rect x="19" y="44" width="9" height="9" rx="2" transform="rotate(-10 23 48)" /><rect x="30" y="46" width="9" height="9" rx="2" transform="rotate(12 34 50)" />
          <rect x="25" y="36" width="8" height="8" rx="2" transform="rotate(5 29 40)" /><rect x="36" y="37" width="8" height="8" rx="2" transform="rotate(-18 40 41)" />
        </g>
      {/if}
    </g>
    <path d="M16 16 h32 l2 34 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 Z" fill="#dff1ff" fill-opacity=".18" stroke="#e8f6ff" stroke-width="1.4" />
    <rect x="14" y="11" width="36" height="6" rx="2" fill="#3a3a3a" />
    {#if sv.n > 0 && sv.kind === 'hot'}<g class="steamy" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".7"><path d="M26 9 q-3 -3 0 -6" /><path d="M36 9 q-3 -3 0 -6" /></g>{/if}
  {:else if kind === 'stove'}
    <rect x="6" y="50" width="52" height="10" rx="3" fill="#3c3f46" />
    <ellipse cx="32" cy="50" rx="18" ry="3" fill="#25272c" />
    {#if busy(st.kettle, 'heat')}<g class="flame"><path d="M22 50 q2 -6 4 0 M30 50 q2 -7 4 0 M38 50 q2 -6 4 0" fill="#4aa8ff" /></g>{/if}
    <circle cx="50" cy="55" r="2" fill="#e0892f" />
  {:else if kind === 'kettle'}
    {@const k = st.kettle}
    <g class="kt" class:tilt={pouring}>
      <path d="M44 36 q12 -2 15 -18" fill="none" stroke="#b9c1c9" stroke-width="3.2" stroke-linecap="round" />
      <path d="M14 28 q0 -8 18 -8 q18 0 18 8 v16 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 Z" fill="#d8dee4" stroke="#aeb7bf" stroke-width="1.2" />
      <path d="M8 30 q-4 6 6 12" fill="none" stroke="#3b3b3b" stroke-width="3" stroke-linecap="round" />
      <rect x="18" y={48 - 18 * k.w / 100} width="3.4" height={18 * k.w / 100} rx="1.5" fill="#6cc4ff" />
      <ellipse cx="32" cy="20" rx="6" ry="2" fill="#3b3b3b" />
    </g>
    {#if pouring}<path class="stream" d="M60 24 q2 14 0 40" stroke="#c9e6ff" stroke-width="2.4" fill="none" stroke-linecap="round" />{/if}
    {#if !pouring && (k.w >= 50 || busy(k, 'heat'))}<g class="steamy" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"><path d="M58 14 q-3 -3 0 -6 t0 -6" /></g>{/if}
  {:else if kind === 'machine'}
    {@const m = st.machine}
    <rect x="10" y="6" width="44" height="50" rx="6" fill="#33353c" />
    <rect x="16" y="12" width="20" height="9" rx="2" fill="#7fe0b8" opacity={busy(m) ? 1 : 0.5} />
    <circle cx="44" cy="16.5" r="4" fill={busy(m) ? '#ff8a3a' : '#666'} />
    <rect x="18" y="26" width="28" height="5" rx="2" fill="#222" />
    {#if busy(m)}<g class="drip" fill="#4a2716"><circle cx="32" cy="36" r="1.6" /><circle cx="32" cy="42" r="1.3" /></g>{/if}
    <rect x="8" y="54" width="48" height="5" rx="2" fill="#26272c" />
  {:else if kind === 'espresso'}
    {@const e = st.espresso}
    <rect x="8" y="8" width="48" height="22" rx="5" fill="#c9cdd2" />
    <rect x="8" y="26" width="48" height="6" fill="#aab0b7" />
    <rect x="14" y="13" width="12" height="7" rx="2" fill="#333" /><circle cx="44" cy="16" r="4" fill={busy(e) ? '#ff8a3a' : '#555'} />
    <rect x="22" y="32" width="20" height="5" rx="2" fill={e.dose || busy(e) ? '#6b3b1e' : '#2a2a2a'} /><rect x="40" y="33" width="12" height="3" rx="1.5" fill="#2a2a2a" />
    {#if busy(e)}<g class="drip" fill="#6b3b1e"><circle cx="29" cy="40" r="1.4" /><circle cx="35" cy="42" r="1.4" /></g>{/if}
    {#if e.cup || busy(e)}<path d="M24 46 h16 l-2 8 h-12 Z" fill="#fff" />{/if}
    <rect x="8" y="56" width="48" height="4" rx="2" fill="#8d939a" />
  {:else if kind === 'wand'}
    <rect x="44" y="2" width="4" height="30" rx="2" fill="#9aa0a8" />
    <rect x="34" y="56" width="26" height="4" rx="2" fill="#8d939a" />
    {#if busy(st.pitcher)}
      <path d="M14 24 h28 l-3 30 a4 4 0 0 1 -4 4 h-14 a4 4 0 0 1 -4 -4 Z" fill="#d3d9de" stroke="#aeb7bf" stroke-width="1.2" />
      <g class="steamy" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".85"><path d="M24 18 q-3 -3 0 -6 t0 -6" /><path d="M32 16 q-3 -3 0 -6 t0 -6" /></g>
    {:else if !st.pitcher.foam}
      <path d="M14 24 h28 l-3 30 a4 4 0 0 1 -4 4 h-14 a4 4 0 0 1 -4 -4 Z" fill="#d3d9de" fill-opacity=".45" stroke="#aeb7bf" stroke-width="1.2" stroke-dasharray="3 2" />
    {/if}
  {:else if kind === 'pitcher'}
    <path d="M14 22 h28 l-3 32 a4 4 0 0 1 -4 4 h-14 a4 4 0 0 1 -4 -4 Z" fill="#d3d9de" stroke="#aeb7bf" stroke-width="1.2" />
    <path d="M14 22 l-6 -4" stroke="#aeb7bf" stroke-width="3" stroke-linecap="round" />
    <path d="M42 30 q8 2 6 14" fill="none" stroke="#aeb7bf" stroke-width="3" />
    <ellipse cx="28" cy="22" rx="14" ry="5" fill="#fffaf0" /><ellipse cx="24" cy="20" rx="6" ry="3" fill="#fff" />
  {:else if kind === 'oven'}
    {@const b = busy(st.oven)}
    <rect x="6" y="10" width="52" height="44" rx="5" fill="#3a3330" />
    <rect x="11" y="18" width="34" height="30" rx="3" fill={b ? '#ff9a3c' : '#1e1a18'} class:glow={b} />
    {#if b}<path d="M16 40 h24 v4 h-24 Z" fill="#f6d9a6" />{/if}
    <circle cx="51" cy="22" r="3" fill="#bbb" /><circle cx="51" cy="32" r="3" fill="#bbb" />
  {:else if kind === 'case'}
    {@const n = st.case.n}
    <rect x="6" y="14" width="52" height="40" rx="5" fill="#dff1ff" fill-opacity=".2" stroke="#e8f6ff" stroke-width="1.4" />
    {#each Array(Math.min(8, n)) as _, i}
      {@const x = 10 + (i % 4) * 12}
      {@const y = i < 4 ? 30 : 50}
      <path d="M{x} {y} h9 v-6 l-9 -3 Z" fill="#f6d9a6" /><path d="M{x} {y - 4} h9 v-1 h-9 Z" fill="#fff" /><circle cx={x + 2} cy={y - 9.5} r="1.8" fill="#ff4d5e" />
    {/each}
    <rect x="4" y="54" width="56" height="5" rx="2" fill="#8a5a3b" />
  {:else if kind === 'trash'}
    <path d="M16 18 h32 l-3 40 h-26 Z" fill="#6e7680" />
    <rect x="12" y="12" width="40" height="7" rx="3" fill="#8a929c" /><rect x="27" y="8" width="10" height="5" rx="2" fill="#8a929c" />
    <path d="M25 26 v26 M32 26 v26 M39 26 v26" stroke="#59606a" stroke-width="2" stroke-linecap="round" />
  {/if}
</svg>

<style>
  svg { width: 100%; height: 100%; display: block; overflow: visible; }
  .steamy { animation: steam 2s ease-in-out infinite; }
  @keyframes steam { 0%, 100% { opacity: .2; transform: translateY(2px); } 50% { opacity: .85; transform: translateY(-2px); } }
  .drip circle { animation: drip .8s linear infinite; }
  .drip circle:nth-child(2) { animation-delay: .4s; }
  @keyframes drip { from { transform: translateY(-4px); opacity: 1; } to { transform: translateY(12px); opacity: 0; } }
  .crank { transform-origin: 32px 9px; }
  .crank.spin { animation: spin .9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .bloom { transform-box: fill-box; transform-origin: center bottom; animation: bloom 1.4s ease-in-out infinite alternate; }
  @keyframes bloom { from { transform: scaleY(.6); } to { transform: scaleY(1.6) translateY(-1px); } }
  .glow { animation: glow 1s ease-in-out infinite alternate; }
  @keyframes glow { from { opacity: .7; } to { opacity: 1; } }
  .flame { animation: glow .3s ease-in-out infinite alternate; }
  .kt { transition: transform .2s; transform-origin: 32px 40px; }
  .kt.tilt { transform: rotate(28deg); }
  .stream { stroke-dasharray: 4 3; animation: flow .3s linear infinite; }
  @keyframes flow { to { stroke-dashoffset: -7; } }
</style>
