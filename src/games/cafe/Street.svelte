<script>
  // 通りの 3D の背景。V は street3d.js の sync へ渡す物。
  // onpick: 通りをタップしたとき。true を返すと、その場から徘徊モードに入る（sc.stroll が動きだす）
  import { createStreet } from './street3d.js';
  let { V, onpick, sc = $bindable(null) } = $props();
  let el = $state(), canvas = $state(), cuts = $state(0), joy = $state.raw(null); // cuts: 場面を切りかえた数 / joy: 仮想スティック { x, y, kx, ky }
  $effect(() => {
    if (!canvas || !el) return;
    const s = createStreet(canvas), fit = () => s.resize(el.clientWidth, el.clientHeight, Math.round(el.clientHeight * 0.1));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el);
    window.__street = s; sc = s;
    let raf, last = performance.now();
    const loop = (t) => { raf = requestAnimationFrame(loop); if (t - last < 1000 / 45) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden) return; s.sync(V, dt); s.render(); cuts = s.cuts(); };
    raf = requestAnimationFrame(loop);
    let p = null; // 押している指: { id, x0, y0, x, t, drag, ox, oy }。ox, oy: スティックの中心
    const R = 56; // スティックの半径（極寒キャンプと同じ）
    const at = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e) => {
      if (p) return;
      const [x, y] = at(e); p = { id: e.pointerId, x0: x, y0: y, x, t: performance.now(), drag: false, ox: x, oy: y };
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      if (s.stroll.on) joy = { x, y, kx: 0, ky: 0 };
    };
    const move = (e) => {
      if (p?.id !== e.pointerId) return;
      const [x, y] = at(e);
      if (Math.hypot(x - p.x0, y - p.y0) > 10) p.drag = true;
      if (s.stroll.on) { // 徘徊モード: 倒したほうへ歩く。指が離れすぎたら、中心が付いてくる
        let dx = x - p.ox, dy = y - p.oy; const d = Math.hypot(dx, dy) || 1;
        if (d > R) { p.ox += (dx / d) * (d - R); p.oy += (dy / d) * (d - R); dx *= R / d; dy *= R / d; }
        const k = d < R * 0.12 ? 0 : 1 / Math.hypot(dx, dy); s.stroll.setJoy(dx * k, dy * k); joy = { x: p.ox, y: p.oy, kx: dx, ky: dy };
      } else if (p.drag && V.pan) s.look(((x - p.x) / Math.min(el.clientWidth, 700)) * 2.2); // 朝の画面: 左右になぞると見渡す
      p.x = x;
    };
    const stop = () => { p = null; joy = null; s.stroll.setJoy(0, 0); };
    const up = (e) => {
      if (p?.id !== e.pointerId) return;
      const tap = !p.drag && performance.now() - p.t < 450; stop(); if (!tap) return;
      if (s.stroll.on) s.stroll.tap(s.hit(...at(e))); else if (onpick?.()) s.enter(V.focus);
    };
    const cancel = (e) => { if (p?.id === e.pointerId) stop(); };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); delete window.__street; sc = null; s.destroy(); };
  });
</script>

<div class="street" bind:this={el}><canvas bind:this={canvas}></canvas>{#key cuts}{#if cuts}<i class="veil"></i>{/if}{/key}
  {#if joy && V.stroll}<div class="joy" style="left:{joy.x}px;top:{joy.y}px"><i style="transform:translate({joy.kx}px,{joy.ky}px)"></i></div>{/if}
</div>
