<script>
  // 通りの 3D の背景。V は street3d.js の sync へ渡す物
  import { createStreet } from './street3d.js';
  let { V, onpick } = $props();
  let el = $state(), canvas = $state();
  $effect(() => {
    if (!canvas || !el) return;
    const sc = createStreet(canvas), fit = () => sc.resize(el.clientWidth, el.clientHeight, Math.round(el.clientHeight * 0.1));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el);
    window.__street = sc;
    let raf, last = performance.now();
    const loop = (t) => { raf = requestAnimationFrame(loop); if (t - last < 1000 / 45) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden) return; sc.sync(V, dt); sc.render(); };
    raf = requestAnimationFrame(loop);
    let p = null;
    const down = (e) => (p = [e.clientX, e.clientY]), up = (e) => { if (p && Math.hypot(e.clientX - p[0], e.clientY - p[1]) < 10) { const r = el.getBoundingClientRect(), id = sc.pick(e.clientX - r.left, e.clientY - r.top); if (id) onpick?.(id); } p = null; };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointerup', up);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); delete window.__street; sc.destroy(); };
  });
</script>

<div class="street" bind:this={el}><canvas bind:this={canvas}></canvas></div>
