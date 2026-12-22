<script>
  // クリア後のプレイサマリ: 記録を1枚の画像にして、シェア・保存ができる
  // 横長の画面は 1200×675、縦長の画面（スマホ縦持ち）は 1080×1440 の縦長の画像にして、画面幅いっぱいに出す
  import { onMount } from 'svelte';
  import { ICON } from './engine.js';
  import { FROST_URL } from '../../frost-app/install.svelte.js';

  let { engine, onclose } = $props();

  const FONT = "system-ui, -apple-system, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', sans-serif";
  let url = $state(''), blob = null, busy = $state(false), note = $state('');
  let d = $state(null);
  let canShareFiles = false, tall = $state(false);

  const gameUrl = () => FROST_URL; // 共有するのは配布の正式な場所（極寒キャンプ単体版）
  const hm = (sec) => {
    const m = Math.floor(sec / 60), h = Math.floor(m / 60);
    return h ? `${h}時間${m % 60}分` : `${m}分`;
  };
  const gotTotal = (s) => Object.values(s.me.got).reduce((a, n) => a + n, 0);
  const km = (m) => (m < 1000 ? `${m}m` : `${(m / 1000).toFixed(1)}km`);
  const shareText = (s) => `極寒キャンプで長い冬を越えた！🔥 自分でたおしたオオカミ${s.me.kills}匹・集めた資材${gotTotal(s)}個・温泉${s.me.baths}回 #極寒キャンプ`;
  const md = (t) => { const d = new Date(t); return `${d.getMonth() + 1}月${d.getDate()}日`; };

  // プレイヤーごとに差が出る記録（働き手や時間で全員ほぼ同じになる数は入れない）
  function stats(s) {
    return [
      ['⏱️', 'プレイ時間', hm(s.playSec)],
      ['🎒', '自分で集めた資材', `${gotTotal(s)}個`],
      ['🐺', '自分でたおしたオオカミ', `${s.me.kills}匹`],
      ['👑', '自分でたおしたボス', `${s.me.boss}回`],
      ['♨️', '温泉に浸かった', `${s.me.baths}回`],
      ['👣', '歩いた距離', km(s.me.walk)],
      ['🛷', '犬ぞりで走った距離', km(s.me.sled)],
      ['💫', '倒れた回数', `${s.faints}回`],
      ['📅', 'クリアまでの日数', s.chDay[10] ? `${s.chDay[10]}日` : `${s.day}日`],
    ];
  }

  function loadImg(src) {
    return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  }

  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  // 背景: 村の今の景色（なければ夜空のグラデーション）＋暗いベール
  async function canvasBg(W, H, tall) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = await loadImg(engine.snapshot?.());
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#1b2a4a'); sky.addColorStop(1, '#3d5a80');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (bg) {
      const k = Math.max(W / bg.width, H / bg.height), bw = bg.width * k, bh = bg.height * k;
      g.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh);
    }
    const veil = tall ? g.createLinearGradient(0, 0, 0, H) : g.createLinearGradient(0, 0, W, 0);
    veil.addColorStop(0, 'rgba(10,18,36,0.86)'); veil.addColorStop(0.62, 'rgba(10,18,36,0.72)'); veil.addColorStop(1, tall ? 'rgba(10,18,36,0.8)' : 'rgba(10,18,36,0.35)');
    g.fillStyle = veil; g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';
    return [c, g];
  }
  // 文字が枠に収まるまで小さくする
  function fit(g, txt, weight, size, min, maxW) {
    let fs = size; g.font = `${weight} ${fs}px ${FONT}`;
    while (fs > min && g.measureText(txt).width > maxW) { fs -= 1; g.font = `${weight} ${fs}px ${FONT}`; }
  }

  // 縦長（スマホ縦持ち）: 1080×1440
  async function drawTall(s) {
    const W = 1080, H = 1440, [c, g] = await canvasBg(W, H, true);
    g.fillStyle = '#fff'; g.font = `900 88px ${FONT}`; g.fillText('🔥 極寒キャンプ', 52, 130);
    g.fillStyle = '#ffd9e6'; g.font = `800 42px ${FONT}`;
    g.fillText(s.spring ? '🌸 長い冬を越えて、春が来た' : '❄️ 冬のさなかの記録', 56, 200);
    if (s.clearAt) {
      const t = new Date(s.clearAt);
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = `700 30px ${FONT}`;
      g.fillText(`${t.getFullYear()}年${t.getMonth() + 1}月${t.getDate()}日 クリア`, 58, 248);
    }
    // 記録（3列×3段）
    const list = stats(s), gap = 18, cw = (W - 96 - gap * 2) / 3, ch = 160, x0 = 48, y0 = 286;
    list.forEach(([ic, label, val], i) => {
      const x = x0 + (i % 3) * (cw + gap), y = y0 + Math.floor(i / 3) * (ch + gap);
      g.fillStyle = 'rgba(255,255,255,0.13)'; rr(g, x, y, cw, ch, 22); g.fill();
      g.font = `46px ${FONT}`; g.fillStyle = '#fff'; g.fillText(ic, x + 20, y + 62);
      fit(g, label, 700, 26, 18, cw - 40); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillText(label, x + 20, y + 104);
      fit(g, val, 900, 44, 26, cw - 40); g.fillStyle = '#fff'; g.fillText(val, x + 20, y + 146);
    });
    // 自分で集めた資材（4つずつ2段）
    let y = y0 + 3 * (ch + gap) + 44;
    g.font = `800 30px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('自分で集めた資材', 56, y);
    s.types.forEach((t, i) => {
      const n = s.me.got[t] || 0, x = 56 + (i % 4) * 246, yy = y + 70 + Math.floor(i / 4) * 72;
      g.globalAlpha = n ? 1 : 0.3;
      g.font = `48px ${FONT}`; g.fillStyle = '#fff'; g.fillText(ICON[t], x, yy);
      fit(g, `${n}`, 900, 36, 22, 170); g.fillText(`${n}`, x + 62, yy - 4);
    });
    g.globalAlpha = 1;
    // 章をクリアした日（5つずつ2列）
    y += 70 + 72 + 70;
    const days = Object.keys(s.chDay).map(Number).filter((n) => n >= 1 && n <= 10);
    if (days.length) {
      g.font = `800 30px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('章をクリアした日', 56, y);
      const max = Math.max(...days.map((n) => s.chDay[n]));
      for (let n = 1; n <= 10; n++) {
        const x = 56 + (n > 5 ? 494 : 0), yy = y + 22 + ((n - 1) % 5) * 46, v = s.chDay[n];
        g.font = `700 24px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillText(`${n}章`, x, yy + 26);
        if (v == null) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText('—', x + 74, yy + 26); continue; }
        const bw = Math.max(20, (v / max) * 270);
        g.fillStyle = n === 10 ? '#ffb3c8' : '#ffd24a'; rr(g, x + 74, yy + 6, bw, 24, 12); g.fill();
        g.fillStyle = '#fff'; g.font = `800 24px ${FONT}`; g.fillText(`${v}日`, x + 84 + bw, yy + 27);
      }
    }
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = `700 26px ${FONT}`; g.fillText('#極寒キャンプ', 56, H - 40);
    if (s.recFrom) { g.font = `600 22px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText(`※ 自分の記録は${md(s.recFrom)}から数えた値`, 270, H - 41); }
    return c;
  }

  // 横長: 1200×675
  async function draw(s) {
    const W = 1200, H = 675;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    // 背景: 村の今の景色（なければ夜空のグラデーション）＋暗いベール
    const bg = await loadImg(engine.snapshot?.());
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#1b2a4a'); sky.addColorStop(1, '#3d5a80');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (bg) {
      const k = Math.max(W / bg.width, H / bg.height), bw = bg.width * k, bh = bg.height * k;
      g.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh);
    }
    const veil = g.createLinearGradient(0, 0, W, 0);
    veil.addColorStop(0, 'rgba(10,18,36,0.86)'); veil.addColorStop(0.62, 'rgba(10,18,36,0.72)'); veil.addColorStop(1, 'rgba(10,18,36,0.35)');
    g.fillStyle = veil; g.fillRect(0, 0, W, H);

    // 見出し
    g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    g.font = `900 64px ${FONT}`; g.fillText('🔥 極寒キャンプ', 56, 104);
    g.fillStyle = '#ffd9e6'; g.font = `800 30px ${FONT}`;
    g.fillText(s.spring ? '🌸 長い冬を越えて、春が来た' : '❄️ 冬のさなかの記録', 60, 152);
    if (s.clearAt) {
      const t = new Date(s.clearAt);
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = `700 22px ${FONT}`;
      g.fillText(`${t.getFullYear()}年${t.getMonth() + 1}月${t.getDate()}日 クリア`, 62, 186);
    }

    // 記録（3列×3段）
    const list = stats(s), cw = 238, ch = 92, x0 = 56, y0 = 214;
    list.forEach(([ic, label, val], i) => {
      const x = x0 + (i % 3) * (cw + 12), y = y0 + Math.floor(i / 3) * (ch + 12);
      g.fillStyle = 'rgba(255,255,255,0.12)'; rr(g, x, y, cw, ch, 16); g.fill();
      g.font = `36px ${FONT}`; g.fillStyle = '#fff'; g.fillText(ic, x + 14, y + 58);
      g.font = `700 19px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.72)';
      let ls = 19; while (ls > 14 && g.measureText(label).width > cw - 76) { ls -= 1; g.font = `700 ${ls}px ${FONT}`; }
      g.fillText(label, x + 66, y + 36);
      g.font = `900 30px ${FONT}`; g.fillStyle = '#fff';
      let fs = 30; while (fs > 18 && g.measureText(val).width > cw - 80) { fs -= 2; g.font = `900 ${fs}px ${FONT}`; }
      g.fillText(val, x + 66, y + 74);
    });

    // 自分で集めた資材の内訳
    const by = y0 + 3 * (ch + 12) + 22;
    g.font = `800 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.78)'; g.fillText('自分で集めた資材', 60, by);
    let bx = 60;
    for (const t of s.types) {
      const n = s.me.got[t] || 0;
      g.globalAlpha = n ? 1 : 0.3;
      g.font = `32px ${FONT}`; g.fillStyle = '#fff'; g.fillText(ICON[t], bx, by + 46);
      g.font = `900 19px ${FONT}`; const v = `${n}`; g.fillText(v, bx + 40, by + 44);
      bx += 40 + Math.max(44, g.measureText(v).width + 14);
    }
    g.globalAlpha = 1;

    // 章をクリアした日（右の列）
    const days = Object.keys(s.chDay).map(Number).filter((n) => n >= 1 && n <= 10).sort((a, b) => a - b);
    if (days.length) {
      const rx = 856, rw = 300, top = 214;
      g.fillStyle = 'rgba(10,18,36,0.55)'; rr(g, rx, top, rw, 404, 18); g.fill();
      g.font = `800 20px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('章をクリアした日', rx + 20, top + 36);
      const max = Math.max(...days.map((n) => s.chDay[n])), row = Math.min(34, 340 / 10);
      for (let n = 1; n <= 10; n++) {
        const y = top + 52 + (n - 1) * row, v = s.chDay[n];
        g.font = `700 17px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillText(`${n}章`, rx + 20, y + 20);
        if (v == null) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText('—', rx + 70, y + 20); continue; }
        const bw = Math.max(16, (v / max) * 150);
        g.fillStyle = n === 10 ? '#ffb3c8' : '#ffd24a'; rr(g, rx + 70, y + 7, bw, 16, 8); g.fill();
        g.fillStyle = '#fff'; g.font = `800 17px ${FONT}`; g.fillText(`${v}日`, rx + 78 + bw, y + 21);
      }
    }

    // 下の帯
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = `700 18px ${FONT}`;
    g.fillText('#極寒キャンプ', 60, H - 28);
    if (s.recFrom) { g.font = `600 16px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText(`※ 自分の記録は${md(s.recFrom)}から数えた値`, 210, H - 29); }
    return c;
  }

  onMount(() => {
    let alive = true;
    (async () => {
      const s = engine.summary();
      d = s;
      tall = innerHeight > innerWidth;
      const c = await (tall ? drawTall(s) : draw(s));
      blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      if (!alive || !blob) return;
      url = URL.createObjectURL(blob);
      try { canShareFiles = !!navigator.canShare?.({ files: [new File([blob], 'frost-camp.png', { type: 'image/png' })] }); } catch {}
    })();
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onclose(); } };
    addEventListener('keydown', key, true);
    return () => { alive = false; removeEventListener('keydown', key, true); if (url) URL.revokeObjectURL(url); };
  });

  // シェアは1つのボタンで: 画像つきで共有できる端末は共有シート、できなければ画像を保存して X の投稿画面を開く
  async function share() {
    if (!blob || busy) return;
    busy = true; note = '';
    if (canShareFiles) {
      try {
        await navigator.share({ files: [new File([blob], 'frost-camp.png', { type: 'image/png' })], text: `${shareText(d)} ${gameUrl()}` });
      } catch (e) { if (e?.name !== 'AbortError') note = 'シェアできませんでした。画像を保存してから投稿してください'; }
    } else {
      saveImg();
      window.open(`https://x.com/intent/post?text=${encodeURIComponent(shareText(d))}&url=${encodeURIComponent(gameUrl())}`, '_blank', 'noopener');
      note = '画像を保存しました。開いた 𝕏 の投稿画面に添えてください';
    }
    busy = false;
  }
  function saveImg() {
    if (!url) return;
    const a = document.createElement('a'); a.href = url; a.download = 'frost-camp.png'; a.click();
  }
</script>

<div class="sum" class:tall role="dialog" aria-label="プレイの記録" onpointerdown={(e) => e.stopPropagation()}>
  <button class="x" aria-label="閉じる（Esc）" onclick={onclose}>✕</button>
  {#if url}
    <img src={url} alt={d ? shareText(d) : ''} />
  {:else}
    <div class="wait">記録をまとめています…</div>
  {/if}
  <div class="acts">
    <button class="btn go" disabled={!url || busy} onclick={share}>シェアする</button>
    <button class="btn sub" disabled={!url} onclick={saveImg}>画像を保存</button>
    {#if d?.epi}<button class="btn sub" onclick={() => { onclose(); engine.playEpilogue(); }}>🌸 その後の物語</button>{/if}
  </div>
  {#if note}<p class="note">{note}</p>{/if}
</div>

<style>
  /* 画像は画面幅いっぱい（高さが足りなければ高さに合わせる）。下にボタン */
  .sum {
    position: absolute; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 10px; padding: calc(var(--safe-t, 0px) + 8px) 0 calc(var(--safe-b, 0px) + 10px);
    background: rgba(8, 14, 28, 0.9); color: #fff;
  }
  img, .wait {
    display: block; width: 100%; max-width: calc((var(--caph, 1dvh) * 100 - 120px * var(--ui, 1)) * 16 / 9); aspect-ratio: 16 / 9; object-fit: contain;
  }
  .tall img, .tall .wait { max-width: calc((var(--caph, 1dvh) * 100 - 120px * var(--ui, 1)) * 3 / 4); aspect-ratio: 3 / 4; }
  .wait { display: grid; place-items: center; font: 700 15px var(--font); opacity: 0.8; }
  .x {
    position: absolute; top: calc(var(--safe-t, 0px) + 8px); right: calc(var(--safe-r, 0px) + 8px); z-index: 1;
    border: 0; background: rgba(0, 0, 0, 0.45); color: #fff; width: 40px; height: 40px; border-radius: 50%; font-size: 18px; cursor: pointer;
  }
  .acts, .x, .note { zoom: var(--ui, 1); }
  .acts { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; padding: 0 12px; }
  .acts .btn { min-width: 140px; }
  .acts .sub { background: rgba(255, 255, 255, 0.16); color: #fff; }
  .note { margin: 0; padding: 0 16px; text-align: center; font: 700 13px/1.4 var(--font); opacity: 0.85; }
</style>
