<script>
  import ShareButton from '../ShareButton.svelte';
  import { onMount } from 'svelte';

  let { game, standalone = false } = $props();
  let canvas;
  let world = null;
  let status = $state('準備中…');
  let fps = $state(0);
  let backend = $state('');
  let res = $state(100);
  let hour = $state(16.5);
  let hint = $state(true);
  let failed = $state('');

  const clock = (h) => `${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

  onMount(() => {
    let dead = false;
    (async () => {
      try {
        const { createDiorama } = await import('./diorama/world.js');
        const w = await createDiorama(canvas, {
          quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high',
          onStatus: (s) => { if (s.loading) { if (!world) status = s.loading; return; } fps = s.fps; backend = s.backend; res = s.res; },
        });
        if (dead) { w.dispose(); return; }
        world = w;
        window.__diorama = w;
        status = '';
      } catch (e) {
        console.error(e);
        failed = String(e?.message || e);
      }
    })();
    return () => { dead = true; world?.dispose(); world = null; };
  });

  // タップ（ドラッグでない）でピント合わせ
  let down = null;
  function pdown(e) { down = { x: e.clientX, y: e.clientY, t: performance.now() }; hint = false; }
  function pup(e) {
    if (!down || !world) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved < 8 && performance.now() - down.t < 400) {
      const r = canvas.getBoundingClientRect();
      world.focusAt(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    }
    down = null;
  }
  function onhour(e) { hour = +e.currentTarget.value; world?.setHour(hour); }
</script>

<div class="game" style="--accent:{game.color}">
  <canvas bind:this={canvas} onpointerdown={pdown} onpointerup={pup}></canvas>

  <div class="top">
    {#if !standalone}<a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>{/if}
    <ShareButton {game} />
    <span class="title">{game.title}</span>
    {#if backend}<span class="pill meta">{backend} · {fps}fps · 解像度{res}%</span>{/if}
  </div>

  <div class="bottom">
    <label class="time">
      <span class="clock">{clock(hour)}</span>
      <input type="range" min="4.5" max="21.5" step="0.05" value={hour} oninput={onhour} aria-label="時刻" />
    </label>
  </div>

  {#if status && !failed}<div class="center">{status}</div>{/if}
  {#if failed}<div class="center err">表示できませんでした<br /><small>{failed}</small></div>{/if}
  {#if hint && !status}<div class="hint">ドラッグで回す ・ ピンチ/ホイールで寄る ・ タップでピント</div>{/if}
</div>

<style>
  .game { position: fixed; inset: 0; background: #0c0d10; color: #fff; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .top { position: absolute; top: calc(env(safe-area-inset-top) + 10px); left: 10px; right: 10px; display: flex; align-items: center; gap: 10px; pointer-events: none; }
  .top > * { pointer-events: auto; }
  .title { white-space: nowrap; font-weight: 700; letter-spacing: 0.08em; text-shadow: 0 1px 8px rgba(0, 0, 0, 0.5); }
  .meta { margin-left: auto; font-size: 12px; opacity: 0.7; }
  .bottom { position: absolute; left: 0; right: 0; bottom: calc(env(safe-area-inset-bottom) + 14px); display: flex; justify-content: center; pointer-events: none; }
  .time { pointer-events: auto; display: flex; align-items: center; gap: 12px; padding: 8px 16px; border-radius: 999px; background: rgba(10, 12, 16, 0.35); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .clock { font-variant-numeric: tabular-nums; font-weight: 700; min-width: 3.2em; text-align: right; }
  input[type='range'] { width: min(60vw, 320px); accent-color: var(--accent); }
  .center { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; font-size: 15px; opacity: 0.85; pointer-events: none; }
  .err small { opacity: 0.6; }
  .hint { position: absolute; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 70px); transform: translateX(-50%); font-size: 12px; opacity: 0.75; white-space: nowrap; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.6); pointer-events: none; }
</style>
