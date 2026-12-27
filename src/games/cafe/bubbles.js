// 注文の吹き出しどうしが重ならないように、横へずらす。上へはみ出すぶんは下げる。
// 置き場所（お客さんの頭の上）は変えずに、ずらす量だけを CSS 変数で渡す。しっぽはお客さんを指したまま
const GAP = 3, EDGE = 4;

/** want: それぞれの中心の希望位置, w: 幅, W: 画面の幅 → 重ならない中心の位置（渡した順） */
export function spreadX(want, w, W) {
  const o = want.map((_, i) => i).sort((a, b) => want[a] - want[b]), x = [...want];
  let edge = EDGE;
  for (const i of o) { x[i] = Math.max(x[i], edge + w[i] / 2); edge = x[i] + w[i] / 2 + GAP; }
  edge = W - EDGE;
  for (const i of o.reverse()) { x[i] = Math.min(x[i], edge - w[i] / 2); edge = x[i] - w[i] / 2 - GAP; }
  return x;
}

export function tidyBubbles(stage) {
  const els = [...stage.querySelectorAll(':scope > .bub')];
  if (!els.length) return;
  const W = stage.clientWidth, at = els.map((e) => [parseFloat(e.style.left), parseFloat(e.style.top), e.offsetWidth, e.offsetHeight]);
  const x = spreadX(at.map((a) => a[0]), at.map((a) => a[2]), W);
  els.forEach((e, i) => {
    const [left, top, w, h] = at[i], dx = x[i] - left, m = w / 2 - 10;
    e.style.setProperty('--dx', dx.toFixed(1) + 'px');
    e.style.setProperty('--dy', Math.max(0, h + EDGE - top + (e.classList.contains('big') ? 8 : 0)).toFixed(1) + 'px');
    e.style.setProperty('--tail', Math.max(-m, Math.min(m, -dx)).toFixed(1) + 'px');
  });
}
