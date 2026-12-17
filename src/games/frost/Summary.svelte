<script>
  // クリア後のプレイサマリ: 記録を1枚の画像（1200×675）にして、シェア・保存・X への投稿ができる
  import { onMount } from 'svelte';
  import { ICON } from './engine.js';

  let { engine, onclose } = $props();

  const W = 1200, H = 675;
  const FONT = "system-ui, -apple-system, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', sans-serif";
  let url = $state(''), blob = null, busy = $state(false), note = $state('');
  let d = $state(null);
  let canShareFiles = $state(false);

  const gameUrl = () => location.href.split('#')[0] + '#/frost-camp';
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

  async function draw(s) {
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
      const c = await draw(s);
      blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      if (!alive || !blob) return;
      url = URL.createObjectURL(blob);
      try { canShareFiles = !!navigator.canShare?.({ files: [new File([blob], 'frost-camp.png', { type: 'image/png' })] }); } catch {}
    })();
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onclose(); } };
    addEventListener('keydown', key, true);
    return () => { alive = false; removeEventListener('keydown', key, true); if (url) URL.revokeObjectURL(url); };
  });

  async function share() {
    if (!blob || busy) return;
    busy = true; note = '';
    try {
      await navigator.share({ files: [new File([blob], 'frost-camp.png', { type: 'image/png' })], text: `${shareText(d)} ${gameUrl()}` });
    } catch (e) { if (e?.name !== 'AbortError') note = 'シェアできませんでした。画像を保存してから投稿してください'; }
    busy = false;
  }
  function saveImg() {
    if (!url) return;
    const a = document.createElement('a'); a.href = url; a.download = 'frost-camp.png'; a.click();
  }
  function toX() {
    const u = `https://x.com/intent/post?text=${encodeURIComponent(shareText(d))}&url=${encodeURIComponent(gameUrl())}`;
    window.open(u, '_blank', 'noopener');
    note = '画像は自動では付きません。保存した画像を投稿に添えてください';
  }
</script>

<div class="sum" role="dialog" aria-label="プレイの記録" onpointerdown={(e) => e.stopPropagation()}>
  <div class="box">
    <div class="head">
      <h2>📜 プレイの記録</h2>
      <button class="x" aria-label="閉じる（Esc）" onclick={onclose}>✕</button>
    </div>
    {#if url}
      <img src={url} alt={d ? shareText(d) : ''} />
    {:else}
      <div class="wait">記録をまとめています…</div>
    {/if}
    <div class="acts">
      {#if canShareFiles}<button class="btn go" disabled={!url || busy} onclick={share}>シェアする</button>{/if}
      <button class="btn" disabled={!url} onclick={saveImg}>画像を保存</button>
      <button class="btn" disabled={!d} onclick={toX}>𝕏 に投稿</button>
    </div>
    {#if note}<p class="note">{note}</p>{/if}
  </div>
</div>

<style>
  .sum {
    position: absolute; inset: 0; z-index: 60; display: grid; place-items: center; padding: 14px;
    background: rgba(8, 14, 28, 0.72); backdrop-filter: blur(3px);
  }
  .box {
    width: min(760px, 100%); max-height: 100%; overflow: auto; background: #16223b; color: #fff;
    border-radius: 18px; padding: 14px; box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
  }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
  h2 { margin: 0; font: 900 18px/1.2 var(--font); }
  .x { border: 0; background: rgba(255, 255, 255, 0.12); color: #fff; width: 34px; height: 34px; border-radius: 50%; font-size: 16px; cursor: pointer; }
  img { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; }
  .wait { aspect-ratio: 16 / 9; display: grid; place-items: center; background: rgba(255, 255, 255, 0.06); border-radius: 12px; font: 700 15px var(--font); opacity: 0.8; }
  .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; justify-content: center; }
  .acts .btn { min-width: 128px; }
  .note { margin: 10px 0 0; text-align: center; font: 700 13px/1.4 var(--font); opacity: 0.8; }
</style>
