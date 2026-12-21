<script>
  import { onMount } from 'svelte';

  let { game, standalone = false } = $props();
  let canvas;
  let world = null;
  let status = $state('準備中…');
  let failed = $state('');
  let fps = $state(0);
  let backend = $state('');
  let res = $state(100);
  let phase = $state('loading'); // loading, ready, countdown, run, finish
  let count = $state(0);
  let time = $state(0);
  let speed = $state(0);
  let prog = $state(0);
  let wrong = $state(false);
  let best = $state(null);
  let split = $state(null);
  let result = $state(null);
  let muted = $state(false);
  let showMeta = $state(false);
  let splitTimer = 0;

  const fmt = (t) => {
    if (t == null) return '--:--.--';
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${s.toFixed(2).padStart(5, '0')}`;
  };
  const sgn = (d) => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2);

  const keys = { left: false, right: false, brake: false };
  const touch = { left: false, right: false, brake: false };
  function apply() {
    if (!world) return;
    const l = keys.left || touch.left, r = keys.right || touch.right;
    world.input.steer = (r ? 1 : 0) - (l ? 1 : 0);
    world.input.brake = keys.brake || touch.brake ? 1 : 0;
  }

  onMount(() => {
    let dead = false;
    showMeta = new URLSearchParams(location.search).has('meta');
    (async () => {
      try {
        const { createTouge } = await import('./touge/game.js');
        const w = await createTouge(canvas, {
          quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high',
          onStatus: (s) => {
            if (s.loading) { if (!world) status = s.loading; return; }
            fps = s.fps; backend = s.backend; res = s.res;
          },
          onEvent: (e) => {
            if (e.type === 'state') phase = e.state;
            else if (e.type === 'count') count = e.n;
            else if (e.type === 'split') {
              split = e;
              clearTimeout(splitTimer);
              splitTimer = setTimeout(() => (split = null), 2500);
            } else if (e.type === 'finish') {
              result = e;
              best = e.best;
            }
          },
          onHud: (h) => { time = h.time; speed = h.speed; prog = h.progress; wrong = h.wrong; },
        });
        if (dead) { w.dispose(); return; }
        world = w;
        window.__touge = w;
        best = w.best;
        muted = w.audio.muted;
        status = '';
        phase = 'ready';
      } catch (e) {
        console.error(e);
        failed = String(e?.message || e);
      }
    })();
    const kd = (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.left = true;
      else if (k === 'arrowright' || k === 'd') keys.right = true;
      else if (k === 'arrowdown' || k === 's' || k === ' ') keys.brake = true;
      else if (k === 'r' || k === 'enter') { go(); }
      else return;
      e.preventDefault();
      apply();
    };
    const ku = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.left = false;
      else if (k === 'arrowright' || k === 'd') keys.right = false;
      else if (k === 'arrowdown' || k === 's' || k === ' ') keys.brake = false;
      else return;
      apply();
    };
    const vis = () => { if (document.hidden) world?.audio.suspend(); };
    addEventListener('keydown', kd);
    addEventListener('keyup', ku);
    document.addEventListener('visibilitychange', vis);
    return () => {
      dead = true;
      removeEventListener('keydown', kd);
      removeEventListener('keyup', ku);
      document.removeEventListener('visibilitychange', vis);
      clearTimeout(splitTimer);
      world?.dispose();
      world = null;
    };
  });

  function go() {
    if (!world) return;
    result = null; split = null;
    world.start();
  }
  function hold(name, on) {
    return (e) => {
      e.preventDefault();
      if (on) e.currentTarget.setPointerCapture?.(e.pointerId);
      touch[name] = on;
      apply();
    };
  }
  function toggleMute() { muted = !muted; world?.audio.setMuted(muted); }
</script>

<div class="game" style="--accent:{game.color}">
  <canvas bind:this={canvas}></canvas>

  <div class="top">
    {#if !standalone}<a class="btn btn--icon back" href="#/" aria-label="一覧へ戻る">←</a>{/if}
    <div class="clock">
      <span class="t">{fmt(time)}</span>
      <span class="b">ベスト {fmt(best)}</span>
    </div>
    <span style="flex:1"></span>
    {#if phase === 'run' || phase === 'countdown' || phase === 'finish'}<button class="btn btn--icon" onclick={go} aria-label="やり直し">↺</button>{/if}
    <button class="btn btn--icon mute" onclick={toggleMute} aria-label={muted ? '音を出す' : '消音'}>{muted ? '🔇' : '🔊'}</button>
  </div>
  {#if phase !== 'loading'}
    <div class="prog"><div style="width:{prog * 100}%"></div></div>
  {/if}
  {#if showMeta && backend}<div class="meta">{backend} · {fps}fps · 解像度{res}%</div>{/if}

  {#if phase === 'run' || phase === 'finish' || phase === 'countdown'}
    <div class="speed"><b>{speed}</b><small>km/h</small></div>
  {/if}

  {#if split}
    <div class="split" class:good={split.delta != null && split.delta < 0} class:bad={split.delta != null && split.delta >= 0}>
      <span>区間{split.idx + 1}</span> {fmt(split.time)}
      {#if split.delta != null}<b>{sgn(split.delta)}</b>{/if}
    </div>
  {/if}
  {#if wrong}<div class="wrong">逆走</div>{/if}

  {#if phase === 'countdown' && count > 0}<div class="count" style="animation-name: pop{count}">{count}</div>{/if}
  {#if phase === 'run' && count === 0 && time < 0.8}<div class="count go">GO</div>{/if}

  {#if phase === 'ready'}
    <div class="panel">
      <h2>峠タイムアタック</h2>
      <p>約1.9km・ヘアピン3つの山道を駆け上がる。アクセルは自動。<br />カーブの手前でブレーキ、ガードレールに当たると減速。</p>
      <p class="keys">スマホ: 左下 ◀ ▶ でハンドル、右下でブレーキ<br />キーボード: ← → / A D でハンドル、↓ / S / スペースでブレーキ、R でやり直し</p>
      {#if best}<p class="best">ベスト {fmt(best)}（ゴーストと走ります）</p>{/if}
      <button class="btn btn--primary" onclick={go}>スタート</button>
    </div>
  {/if}

  {#if phase === 'finish' && result}
    <div class="panel">
      <h2>{result.isBest ? (result.prevBest ? 'ベスト更新！' : 'ゴール！') : 'ゴール'}</h2>
      <p class="big">{fmt(result.time)}</p>
      {#if result.prevBest}<p class="sub">前のベスト {fmt(result.prevBest)}（{sgn(result.time - result.prevBest)}）</p>
      {:else if !result.isBest}<p class="sub">ベスト {fmt(result.best)}（{sgn(result.time - result.best)}）</p>{/if}
      <button class="btn btn--primary" onclick={go}>もう一度</button>
    </div>
  {/if}

  {#if phase === 'run' || phase === 'countdown' || phase === 'finish'}
    <div class="pad left">
      <button class="ctl" aria-label="左" onpointerdown={hold('left', true)} onpointerup={hold('left', false)} onpointercancel={hold('left', false)} oncontextmenu={(e) => e.preventDefault()}>◀</button>
      <button class="ctl" aria-label="右" onpointerdown={hold('right', true)} onpointerup={hold('right', false)} onpointercancel={hold('right', false)} oncontextmenu={(e) => e.preventDefault()}>▶</button>
    </div>
    <div class="pad right">
      {#if phase === 'run' || phase === 'countdown'}
        <button class="ctl brake" aria-label="ブレーキ" onpointerdown={hold('brake', true)} onpointerup={hold('brake', false)} onpointercancel={hold('brake', false)} oncontextmenu={(e) => e.preventDefault()}>ブレーキ</button>
      {/if}
    </div>
  {/if}

  {#if status && !failed}<div class="center">{status}</div>{/if}
  {#if failed}<div class="center err">表示できませんでした<br /><small>{failed}</small></div>{/if}
</div>

<style>
  .game { position: fixed; inset: 0; background: #0c0d10; color: #fff; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .top { position: absolute; top: calc(env(safe-area-inset-top) + 10px); left: 10px; right: 10px; display: flex; align-items: flex-start; gap: 10px; pointer-events: none; }
  .top > * { pointer-events: auto; }
  .clock { position: absolute; left: 50%; top: 0; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; text-shadow: 0 1px 8px rgba(0, 0, 0, 0.6); font-variant-numeric: tabular-nums; }
  .clock .t { font-size: 28px; font-weight: 800; letter-spacing: 0.02em; }
  .clock .b { font-size: 12px; opacity: 0.8; }
  .prog { position: absolute; top: calc(env(safe-area-inset-top) + 78px); left: 50%; width: min(50vw, 260px); transform: translateX(-50%); height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.2); overflow: hidden; }
  .prog div { height: 100%; background: var(--accent); }
  .meta { position: absolute; top: calc(env(safe-area-inset-top) + 88px); left: 50%; transform: translateX(-50%); font-size: 11px; opacity: 0.6; }
  .speed { position: absolute; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 18px); transform: translateX(-50%); display: flex; align-items: baseline; gap: 4px; text-shadow: 0 1px 8px rgba(0, 0, 0, 0.6); font-variant-numeric: tabular-nums; pointer-events: none; }
  .speed b { font-size: 40px; font-weight: 800; min-width: 2.2em; text-align: right; }
  .speed small { opacity: 0.8; }
  .split { position: absolute; top: calc(env(safe-area-inset-top) + 100px); left: 50%; transform: translateX(-50%); padding: 6px 14px; border-radius: 999px; background: rgba(10, 12, 16, 0.5); backdrop-filter: blur(8px); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .split span { opacity: 0.7; margin-right: 6px; font-size: 12px; }
  .split b { margin-left: 8px; }
  .split.good b { color: #6dff9a; }
  .split.bad b { color: #ff7b6b; }
  .wrong { position: absolute; top: 38%; left: 50%; transform: translateX(-50%); font-size: 28px; font-weight: 800; color: #ffcf3a; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.7); pointer-events: none; }
  .count { position: absolute; top: 30%; left: 50%; transform: translateX(-50%); font-size: 96px; font-weight: 900; text-shadow: 0 4px 24px rgba(0, 0, 0, 0.5); pointer-events: none; animation: pop 1s ease-out; }
  .count.go { color: #6dff9a; animation: fade 0.8s ease-out forwards; }
  @keyframes pop { from { transform: translateX(-50%) scale(1.4); opacity: 0; } 20% { opacity: 1; } to { transform: translateX(-50%) scale(1); opacity: 0.9; } }
  @keyframes fade { from { opacity: 1; transform: translateX(-50%) scale(1); } to { opacity: 0; transform: translateX(-50%) scale(1.6); } }
  .panel { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(88vw, 420px); padding: 20px 22px; border-radius: 18px; background: rgba(12, 14, 18, 0.62); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); text-align: center; }
  .panel h2 { margin: 0 0 8px; font-size: 22px; letter-spacing: 0.06em; }
  .panel p { margin: 8px 0; font-size: 13px; line-height: 1.6; opacity: 0.9; }
  .panel .keys { font-size: 11.5px; opacity: 0.7; }
  .panel .best { color: var(--accent); }
  .panel .big { font-size: 40px; font-weight: 800; font-variant-numeric: tabular-nums; margin: 4px 0; opacity: 1; }
  .panel .sub { font-variant-numeric: tabular-nums; }
  .panel .btn { margin-top: 10px; min-width: 160px; }
  .pad { position: absolute; bottom: calc(env(safe-area-inset-bottom) + 18px); display: flex; gap: 12px; align-items: flex-end; }
  .pad.left { left: 16px; }
  .pad.right { right: 16px; flex-direction: row-reverse; }
  .ctl { width: 78px; height: 78px; border-radius: 50%; border: 1.5px solid rgba(255, 255, 255, 0.35); background: rgba(10, 12, 16, 0.28); color: #fff; font-size: 26px; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); touch-action: none; }
  .ctl:active { background: rgba(255, 255, 255, 0.25); }
  .ctl.brake { width: 92px; height: 92px; font-size: 14px; font-weight: 700; border-color: rgba(255, 110, 90, 0.6); }
  .center { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; font-size: 15px; opacity: 0.85; pointer-events: none; }
  .err small { opacity: 0.6; }
  @media (pointer: fine) { .pad { display: none; } }
</style>
