<script>
  // バランス調整用のデバッグ書き出し（隠し画面。タイトルの 🔥 か、遊んでいるときの「◯日目」を長押しで開く）
  import { ICON } from './engine.js';
  let { engine, onclose } = $props();
  const ORDER = ['wood', 'coal', 'meat', 'iron', 'crystal', 'obsidian', 'gear', 'star'];

  let dump = $state(engine.debugDump());
  let msg = $state('');
  const json = $derived(JSON.stringify(dump, null, 1));
  const fname = $derived(`frost-debug-d${dump.progress.day}-ch${dump.progress.ch}-q${dump.progress.q}.json`);
  const rows = $derived(ORDER.map((t) => ({
    t, stock: dump.stock[t] || 0, me: dump.player.got[t] || 0, gain: dump.totals.gain[t] || 0, spend: dump.totals.spend[t] || 0,
  })));
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare;

  const flash = (m) => { msg = m; setTimeout(() => { if (msg === m) msg = ''; }, 2500); };
  function refresh() { dump = engine.debugDump(); flash('更新しました'); }
  async function copy() {
    try { await navigator.clipboard.writeText(json); flash('コピーしました'); return; } catch {}
    // クリップボード API が使えないとき
    const ta = document.createElement('textarea');
    ta.value = json; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); flash('コピーしました'); } catch { flash('コピーできませんでした'); }
    ta.remove();
  }
  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    flash('保存しました');
  }
  async function share() {
    const file = new File([json], fname, { type: 'application/json' });
    try {
      if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: fname });
      else await navigator.share({ title: fname, text: json });
    } catch {}
  }
</script>

<div class="dbgback" role="presentation" onpointerdown={(e) => e.stopPropagation()}>
  <div class="dbg" role="dialog" aria-modal="true" aria-label="デバッグ">
    <div class="hd">
      <b>🛠 デバッグ</b>
      <button class="x" aria-label="閉じる" onclick={onclose}>✕</button>
    </div>
    <div class="info">
      {dump.progress.day}日目 ・ {dump.progress.ch}章 {dump.progress.q}/{dump.progress.qmax} ・ かまど Lv{dump.progress.flv} ・ 👥{dump.progress.pop}/{dump.progress.beds} ・ {dump.progress.playMin}分
    </div>
    <div class="info sub">{dump.progress.quest || '—'}</div>
    <table>
      <thead><tr><th></th><th>置き場</th><th>自力</th><th>入手計</th><th>消費計</th></tr></thead>
      <tbody>
        {#each rows as r (r.t)}
          <tr><th>{ICON[r.t]}</th><td>{r.stock}</td><td>{r.me}</td><td>{r.gain}</td><td>{r.spend}</td></tr>
        {/each}
      </tbody>
    </table>
    {#if dump.recFrom}<div class="info sub">入手・消費は {dump.recFrom.day}日目から数えた値</div>{/if}
    <div class="btns">
      <button onclick={copy}>📋 コピー</button>
      <button onclick={download}>💾 保存</button>
      {#if canShare}<button onclick={share}>📤 共有</button>{/if}
      <button onclick={refresh}>↻</button>
    </div>
    <div class="msg">{msg}</div>
    <textarea readonly value={json}></textarea>
  </div>
</div>

<style>
  .dbgback { position: absolute; inset: 0; z-index: 60; background: rgba(10, 8, 30, .55); display: grid; place-items: center; touch-action: auto; }
  .dbg {
    width: min(92vw, 420px); max-height: calc(var(--caph, 1vh) * 88 / var(--ui, 1)); zoom: var(--ui, 1); overflow: auto; background: #1d1a3a; color: #e8e6ff; border-radius: 14px;
    padding: 12px 14px; font: 600 13px/1.4 var(--font); box-shadow: 0 6px 0 rgba(0, 0, 0, .35); user-select: text; -webkit-user-select: text;
  }
  .hd { display: flex; justify-content: space-between; align-items: center; font-size: 15px; }
  .x { background: none; border: 0; color: #fff; font-size: 18px; cursor: pointer; }
  .info { margin-top: 6px; }
  .info.sub { color: #a9a4d8; font-size: 12px; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-variant-numeric: tabular-nums; }
  th, td { padding: 2px 4px; text-align: right; }
  thead th { color: #a9a4d8; font-size: 11px; }
  tbody th { text-align: left; }
  .btns { display: flex; gap: 6px; margin-top: 10px; }
  .btns button { flex: 1; padding: 8px 4px; border: 0; border-radius: 9px; background: #3b3670; color: #fff; font: 800 13px var(--font); cursor: pointer; }
  .msg { min-height: 18px; color: #7cf0a0; font-size: 12px; margin-top: 4px; }
  textarea { width: 100%; height: 120px; box-sizing: border-box; background: #120f2a; color: #cfcbf5; border: 1px solid #3b3670; border-radius: 8px; font: 11px/1.3 ui-monospace, monospace; }
</style>
