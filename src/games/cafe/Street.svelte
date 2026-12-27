<script>
  // 通りの 3D の背景。V は street3d.js の sync へ渡す物。
  // onpick: 通りをタップしたとき。true を返すと、その場から徘徊モードに入る（sc.stroll が動きだす）
  import { createStreet } from './street3d.js';
  let { V, onpick, sc = $bindable(null) } = $props();
  let el = $state(), canvas = $state(), cuts = $state(0); // cuts: 場面を切りかえた数
  $effect(() => {
    if (!canvas || !el) return;
    const s = createStreet(canvas), fit = () => s.resize(el.clientWidth, el.clientHeight, Math.round(el.clientHeight * 0.1));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el);
    window.__street = s; sc = s;
    let raf, last = performance.now();
    const loop = (t) => { raf = requestAnimationFrame(loop); if (t - last < 1000 / 45) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden) return; s.sync(V, dt); s.render(); cuts = s.cuts(); };
    raf = requestAnimationFrame(loop);
    let p = null; // 押している指: { id, x0, y0, x, y, axis, v, t }。axis: 動かしはじめの向き 'x' | 'y'。離すまで変えない（歩くあいだに向きがぶれないように）
    const down = (e) => { if (p) return; p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, axis: null, v: 0, t: e.timeStamp }; s.stroll.halt(); try { canvas.setPointerCapture(e.pointerId); } catch {} };
    const PACE = () => 5.5 / Math.max(480, Math.min(900, el.clientHeight)); // 1px で歩く長さ
    const move = (e) => { // 徘徊モード: 上下で歩く、左右で向きを変える
      if (p?.id !== e.pointerId) return;
      const X = Math.abs(e.clientX - p.x0), Y = Math.abs(e.clientY - p.y0);
      if (!p.axis && Math.hypot(X, Y) >= 10) { p.axis = X > Y ? 'x' : 'y'; p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp; return; }
      if (!p.axis || !s.stroll.on) return;
      if (p.axis === 'x') s.stroll.look(((e.clientX - p.x) / Math.min(el.clientWidth, 700)) * 2.2);
      else { const d = (p.y - e.clientY) * PACE(), dt = Math.max(1, e.timeStamp - p.t) / 1000; s.stroll.walkBy(d); p.v = p.v * 0.6 + (d / dt) * 0.4; p.t = e.timeStamp; }
      p.x = e.clientX; p.y = e.clientY;
    };
    const up = (e) => {
      if (p?.id !== e.pointerId) return;
      const q = p; p = null;
      if (q.axis) { if (q.axis === 'y' && e.timeStamp - q.t < 80) s.stroll.walkBy(Math.max(-1.6, Math.min(1.6, q.v * 0.25))); return; } // はらうと、少し先まで歩く
      const r = el.getBoundingClientRect(), at = s.hit(e.clientX - r.left, e.clientY - r.top);
      if (s.stroll.on) s.stroll.tap(at); else if (onpick?.()) s.stroll.begin(V.focus);
    };
    const cancel = (e) => { if (p?.id === e.pointerId) p = null; };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel);
    const wheel = (e) => { if (!s.stroll.on) return; e.preventDefault(); s.stroll.walkBy(Math.max(-0.6, Math.min(0.6, e.deltaY * (e.deltaMode ? 0.1 : 0.004)))); };
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); delete window.__street; sc = null; s.destroy(); };
  });
</script>

<div class="street" bind:this={el}><canvas bind:this={canvas}></canvas>{#key cuts}{#if cuts}<i class="veil"></i>{/if}{/key}</div>
