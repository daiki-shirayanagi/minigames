<script>
  // 通りの 3D の背景。V は street3d.js の sync へ渡す物。
  // onpick: 通りをタップしたとき。true を返すと、その場から徘徊モードに入る（sc.stroll が動きだす）
  import { createStreet } from './street3d.js';
  let { V, onpick, sc = $bindable(null) } = $props();
  let el = $state(), canvas = $state();
  $effect(() => {
    if (!canvas || !el) return;
    const s = createStreet(canvas), fit = () => s.resize(el.clientWidth, el.clientHeight, Math.round(el.clientHeight * 0.1));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el);
    window.__street = s; sc = s;
    let raf, last = performance.now();
    const loop = (t) => { raf = requestAnimationFrame(loop); if (t - last < 1000 / 45) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden) return; s.sync(V, dt); s.render(); };
    raf = requestAnimationFrame(loop);
    let p = null; // 押している指: { id, x0, y0, x, drag }
    const down = (e) => { if (p) return; p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, drag: false }; try { canvas.setPointerCapture(e.pointerId); } catch {} };
    const move = (e) => { // 徘徊モード: 横になぞると見まわす
      if (p?.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) >= 10) p.drag = true;
      if (p.drag && s.stroll.on) { s.stroll.look(((e.clientX - p.x) / Math.min(el.clientWidth, 700)) * 2.6); p.x = e.clientX; }
    };
    const up = (e) => {
      if (p?.id !== e.pointerId) return;
      const tap = !p.drag; p = null; if (!tap) return;
      const r = el.getBoundingClientRect(), at = s.hit(e.clientX - r.left, e.clientY - r.top);
      if (!s.stroll.on) { if (!onpick?.()) return; s.stroll.begin(V.focus); }
      s.stroll.go(at);
    };
    const cancel = (e) => { if (p?.id === e.pointerId) p = null; };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); delete window.__street; sc = null; s.destroy(); };
  });
</script>

<div class="street" bind:this={el}><canvas bind:this={canvas}></canvas></div>
