// 極寒キャンプ 軽量化テスト版: 10章のセーブから始め、軽量化のオン／オフを比べられるようにする
import { mount, unmount } from 'svelte';
import '../src/ds.css';
import FrostCamp from '../src/games/FrostCamp.svelte';
import SAVE10 from './save10.json';

const KEY = 'frost-camp-v1', SEEDED = 'frost-trial-seeded';
// 枠によっては localStorage が使えない: そのときはメモリ上で代用（閉じると消える）
try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); }
catch {
  const m = new Map();
  const mem = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  try { Object.defineProperty(window, 'localStorage', { value: mem, configurable: true }); } catch {}
}
const seed = () => { localStorage.setItem(KEY, JSON.stringify(SAVE10)); localStorage.setItem(SEEDED, '1'); };
if (!localStorage.getItem(SEEDED) || !localStorage.getItem(KEY)) seed();

const game = { id: 'frost-camp', title: '極寒キャンプ', color: '#ff8a3a' };
let app = mount(FrostCamp, { target: document.getElementById('app'), props: { game } });

// ---- 計測パネル ----
const $ = (id) => document.getElementById(id);
let lite = true;
function apply() {
  const e = window.__frost?.perf;
  if (!e) return;
  if (e.batcher.enabled !== lite) e.batcher.enabled = lite;
  const want = Math.min(devicePixelRatio, lite ? e.DPR_MAX : 2);
  if (e.renderer.getPixelRatio() !== want) { e.renderer.setPixelRatio(want); dispatchEvent(new Event('resize')); }
}
$('tg').addEventListener('click', () => {
  lite = !lite;
  $('tg').textContent = lite ? '軽量 ON' : '軽量 OFF';
  $('tg').classList.toggle('off', !lite);
  apply();
});
$('rs').addEventListener('click', () => {
  if ($('rs').dataset.arm !== '1') { $('rs').dataset.arm = '1'; $('rs').textContent = 'もう一度押す'; setTimeout(() => { $('rs').dataset.arm = ''; $('rs').textContent = '10章に戻す'; }, 2500); return; }
  unmount(app);
  seed();
  app = mount(FrostCamp, { target: document.getElementById('app'), props: { game } });
  $('rs').dataset.arm = ''; $('rs').textContent = '10章に戻す';
});
$('hd').addEventListener('click', () => {
  const p = $('perf'); p.classList.toggle('min');
  $('hd').textContent = p.classList.contains('min') ? '▸ 計測' : '▾ 計測';
});
let n = 0, t0 = performance.now();
(function tick(t) {
  n++;
  if (t - t0 >= 1000) {
    $('fps').textContent = Math.round((n * 1000) / (t - t0));
    const r = window.__frost?.perf?.renderer;
    if (r) $('dc').textContent = r.info.render.calls;
    n = 0; t0 = t;
    apply();
  }
  requestAnimationFrame(tick);
})(performance.now());
