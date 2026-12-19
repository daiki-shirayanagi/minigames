<script>
  // ステーションの絵（SVG）。st: S.st（状態に合わせて中身・湯気・しずくが変わる）
  let { id, st } = $props();
  const busy = $derived(st[id]?.busy > 0);
</script>

<svg viewBox="0 0 64 64" aria-hidden="true" class:busy>
  {#if id === 'grinder'}
    {@const g = st.grinder}
    <path d="M18 6 h28 l-6 14 h-16 Z" fill="#e8f2f8" fill-opacity=".5" stroke="#c9d7e0" stroke-width="1.2" />
    <g fill="#6b3b1e">{#each [[25, 13], [31, 11], [37, 13], [28, 16], [34, 16]] as [x, y]}<ellipse cx={x} cy={y} rx="2.4" ry="1.7" />{/each}</g>
    <rect x="20" y="20" width="24" height="30" rx="4" fill="#3c3f46" />
    <g class="crank"><rect x="30.5" y="1" width="3" height="8" rx="1.5" fill="#9aa0a8" /><circle cx="32" cy="2" r="3" fill="#c27a3f" /></g>
    <rect x="22" y="38" width="20" height="10" rx="2" fill="#262830" />
    <rect x="23" y={48 - 9 * g.n / 4} width="18" height={9 * g.n / 4} rx="1.5" fill="#8a5a36" />
    <rect x="16" y="50" width="32" height="5" rx="2" fill="#2b2d33" />
  {:else if id === 'kettle'}
    {@const k = st.kettle}
    <path d="M44 34 q12 -2 14 -16" fill="none" stroke="#b9c1c9" stroke-width="3.2" stroke-linecap="round" />
    <path d="M14 26 q0 -8 18 -8 q18 0 18 8 v18 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 Z" fill="#d8dee4" stroke="#aeb7bf" stroke-width="1.2" />
    <path d="M20 18 q12 -14 24 0" fill="none" stroke="#3b3b3b" stroke-width="3" />
    <rect x="18" y={46 - 16 * k.w / 3} width="3" height={16 * k.w / 3} rx="1.5" fill="#6cc4ff" />
    {#if k.w > 0 || busy}
      <g class="steam" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"><path d="M56 14 q-3 -3 0 -6 t0 -6" /><path d="M60 16 q-3 -3 0 -6" /></g>
    {/if}
  {:else if id === 'dripper'}
    {@const d = st.dripper}
    <!-- サーバーの上にドリッパー -->
    <path d="M18 34 h28 l-3 22 a3 3 0 0 1 -3 3 h-16 a3 3 0 0 1 -3 -3 Z" fill="#dff1ff" fill-opacity=".25" stroke="#e8f6ff" stroke-width="1.2" />
    <path d="M10 10 h44 l-14 20 h-16 Z" fill="#f1e5d1" stroke="#d6c3a5" stroke-width="1.2" />
    {#if d.ph >= 1}<path d="M17 14 h30 l-6 9 h-18 Z" fill="#6b3b1e" />{/if}
    {#if d.ph >= 2 || (d.ph === 1 && busy)}<ellipse class="bloom" cx="32" cy="15" rx="12" ry="4" fill="#8a5530" />{/if}
    <rect x="20" y="30" width="24" height="3" rx="1.5" fill="#d6c3a5" />
    {#if busy}<g class="drip" fill="#4a2716"><circle cx="32" cy="36" r="1.6" /><circle cx="32" cy="42" r="1.3" /></g>{/if}
    {#if d.ph >= 2}<path d="M21 56 h22 v-3 h-22 Z" fill="#4a2716" opacity=".8" />{/if}
  {:else if id === 'machine'}
    <rect x="10" y="6" width="44" height="50" rx="6" fill="#33353c" />
    <rect x="16" y="12" width="20" height="9" rx="2" fill="#7fe0b8" opacity={busy ? 1 : .5} />
    <circle cx="44" cy="16.5" r="4" fill={busy ? '#ff8a3a' : '#666'} />
    <rect x="18" y="26" width="28" height="5" rx="2" fill="#222" />
    <path d="M22 36 h20 l-2 16 h-16 Z" fill="#dff1ff" fill-opacity=".25" stroke="#e8f6ff" stroke-width="1.2" />
    {#if busy}<g class="drip" fill="#4a2716"><circle cx="32" cy="34" r="1.6" /><circle cx="32" cy="40" r="1.3" /></g>{/if}
    <rect x="8" y="54" width="48" height="5" rx="2" fill="#26272c" />
  {:else if id === 'server'}
    {@const sv = st.server}
    {@const lvl = Math.min(1, sv.n / 4)}
    <path d="M44 22 q10 2 6 18" fill="none" stroke="#3a3a3a" stroke-width="3.5" stroke-linecap="round" />
    <clipPath id="svclip"><path d="M16 14 h32 l2 34 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 Z" /></clipPath>
    <g clip-path="url(#svclip)">
      {#if sv.n > 0}<rect x="10" y={56 - 38 * lvl} width="44" height={40} fill={sv.kind === 'iced' ? '#3b2012' : '#5a3420'} />{/if}
      {#if sv.ice || (sv.n > 0 && sv.kind === 'iced')}
        <g fill="#fff" fill-opacity=".7" stroke="#cfe8ff" stroke-width=".8">
          <rect x="19" y="42" width="9" height="9" rx="2" transform="rotate(-10 23 46)" /><rect x="30" y="44" width="9" height="9" rx="2" transform="rotate(12 34 48)" />
          <rect x="25" y="34" width="8" height="8" rx="2" transform="rotate(5 29 38)" /><rect x="36" y="35" width="8" height="8" rx="2" transform="rotate(-18 40 39)" />
        </g>
      {/if}
    </g>
    <path d="M16 14 h32 l2 34 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 Z" fill="#dff1ff" fill-opacity=".18" stroke="#e8f6ff" stroke-width="1.4" />
    <rect x="14" y="9" width="36" height="6" rx="2" fill="#3a3a3a" />
    {#if sv.n > 0 && sv.kind === 'hot'}<g class="steam" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".7"><path d="M26 7 q-3 -3 0 -6" /><path d="M36 7 q-3 -3 0 -6" /></g>{/if}
  {:else if id === 'espresso'}
    {@const e = st.espresso}
    <rect x="8" y="8" width="48" height="22" rx="5" fill="#c9cdd2" />
    <rect x="8" y="26" width="48" height="6" fill="#aab0b7" />
    <rect x="14" y="13" width="12" height="7" rx="2" fill="#333" /><circle cx="44" cy="16" r="4" fill={busy ? '#ff8a3a' : '#555'} />
    <rect x="22" y="32" width="20" height="5" rx="2" fill="#2a2a2a" /><rect x="40" y="33" width="12" height="3" rx="1.5" fill="#2a2a2a" />
    {#if busy}<g class="drip" fill="#6b3b1e"><circle cx="29" cy="40" r="1.4" /><circle cx="35" cy="42" r="1.4" /></g>{/if}
    <path d="M24 46 h16 l-2 8 h-12 Z" fill="#fff" />
    {#if e.shots > 0}<ellipse cx="32" cy="46.5" rx="7" ry="1.6" fill="#b97838" />{/if}
    <rect x="8" y="56" width="48" height="4" rx="2" fill="#8d939a" />
  {:else if id === 'steamer'}
    {@const s = st.steamer}
    <rect x="40" y="4" width="4" height="26" rx="2" fill="#9aa0a8" />
    <path d="M14 22 h28 l-3 32 a4 4 0 0 1 -4 4 h-14 a4 4 0 0 1 -4 -4 Z" fill="#d3d9de" stroke="#aeb7bf" stroke-width="1.2" />
    <path d="M14 22 l-6 -4" stroke="#aeb7bf" stroke-width="3" stroke-linecap="round" />
    <path d="M42 30 q8 2 6 14" fill="none" stroke="#aeb7bf" stroke-width="3" />
    {#if s.foam > 0}<ellipse cx="28" cy="22" rx="14" ry="5" fill="#fffaf0" /><ellipse cx="24" cy="20" rx="6" ry="3" fill="#fff" />{/if}
    {#if busy}<g class="steam" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".85"><path d="M22 16 q-3 -3 0 -6 t0 -6" /><path d="M30 14 q-3 -3 0 -6 t0 -6" /></g>{/if}
  {:else if id === 'ice'}
    <path d="M10 26 h44 l-5 30 h-34 Z" fill="#7cc4ff" fill-opacity=".35" stroke="#b9e1ff" stroke-width="1.5" />
    <g fill="#fff" fill-opacity=".85" stroke="#cfe8ff" stroke-width=".8">
      <rect x="15" y="16" width="11" height="11" rx="2.5" transform="rotate(-12 20 21)" /><rect x="27" y="13" width="11" height="11" rx="2.5" transform="rotate(8 32 18)" />
      <rect x="38" y="17" width="10" height="10" rx="2.5" transform="rotate(20 43 22)" /><rect x="20" y="26" width="10" height="10" rx="2.5" /><rect x="33" y="27" width="10" height="10" rx="2.5" transform="rotate(-6 38 32)" />
    </g>
  {:else if id === 'fridge'}
    <rect x="14" y="4" width="36" height="56" rx="5" fill="#e9eef2" stroke="#c4ccd3" stroke-width="1.2" />
    <path d="M14 24 h36" stroke="#c4ccd3" stroke-width="1.2" /><rect x="42" y="10" width="3" height="9" rx="1.5" fill="#9aa3ab" /><rect x="42" y="30" width="3" height="14" rx="1.5" fill="#9aa3ab" />
    <path d="M22 34 h10 v4 l2 4 v14 h-14 v-14 l2 -4 Z" fill="#fff" stroke="#7cc4ff" stroke-width="1.2" /><rect x="20" y="46" width="14" height="5" fill="#7cc4ff" />
  {:else if id === 'choco'}
    <path d="M26 6 h12 v8 l4 6 v34 a4 4 0 0 1 -4 4 h-12 a4 4 0 0 1 -4 -4 v-34 l4 -6 Z" fill="#5a2e15" />
    <rect x="28" y="2" width="8" height="6" rx="1.5" fill="#d33" />
    <rect x="24" y="28" width="16" height="16" rx="2" fill="#f2d7b0" /><text x="32" y="40" font-size="10" text-anchor="middle" fill="#5a2e15" font-weight="800">C</text>
  {:else if id === 'oven'}
    <rect x="6" y="10" width="52" height="44" rx="5" fill="#3a3330" />
    <rect x="11" y="18" width="34" height="30" rx="3" fill={busy ? '#ff9a3c' : '#1e1a18'} class:glow={busy} />
    {#if busy}<path d="M16 40 h24 v4 h-24 Z" fill="#f6d9a6" />{/if}
    <circle cx="51" cy="22" r="3" fill="#bbb" /><circle cx="51" cy="32" r="3" fill="#bbb" /><rect x="11" y="13" width="34" height="2.5" rx="1" fill="#6b605a" />
  {:else if id === 'case'}
    {@const n = st.case.n}
    <rect x="6" y="14" width="52" height="40" rx="5" fill="#dff1ff" fill-opacity=".2" stroke="#e8f6ff" stroke-width="1.4" />
    <path d="M6 34 h52" stroke="#e8f6ff" stroke-width="1.2" opacity=".6" />
    {#each Array(Math.min(8, n)) as _, i}
      {@const x = 10 + (i % 4) * 12}
      {@const y = i < 4 ? 30 : 50}
      <path d="M{x} {y} h9 v-6 l-9 -3 Z" fill="#f6d9a6" /><path d="M{x} {y - 4} h9 v-1 h-9 Z" fill="#fff" /><circle cx={x + 2} cy={y - 9.5} r="1.8" fill="#ff4d5e" />
    {/each}
    <rect x="4" y="54" width="56" height="5" rx="2" fill="#8a5a3b" />
  {/if}
</svg>

<style>
  svg { width: 100%; height: 100%; display: block; overflow: visible; }
  .steam { animation: steam 2s ease-in-out infinite; }
  @keyframes steam { 0%, 100% { opacity: .25; transform: translateY(2px); } 50% { opacity: .9; transform: translateY(-2px); } }
  .drip circle { animation: drip .8s linear infinite; }
  .drip circle:nth-child(2) { animation-delay: .4s; }
  @keyframes drip { from { transform: translateY(-4px); opacity: 1; } to { transform: translateY(10px); opacity: 0; } }
  .busy .crank { transform-origin: 32px 9px; animation: spin .9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .bloom { transform-origin: 32px 15px; animation: bloom 1.6s ease-in-out infinite alternate; }
  @keyframes bloom { from { transform: scaleY(.6); } to { transform: scaleY(1.25); } }
  .glow { animation: glow 1s ease-in-out infinite alternate; }
  @keyframes glow { from { opacity: .7; } to { opacity: 1; } }
</style>
