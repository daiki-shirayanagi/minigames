// ゲームセンターに並ぶゲーム機。増やす時は、ここに1件足す。
//   load   画面の部品。props は { game, onback }。メダルとお金は wallet.js で共通に使い、離れる前に保存しておく
//   status 入口に出す、続きのひとこと（なければ undefined）
//   kids   true ならキッズコーナーに並べる / props は画面の部品に足して渡す値
//   art    入口に描く筐体（viewBox 0 0 200 250 の SVG の中身）
import { MACHINES as PUSHERS } from '../medal/machines.js';
import { lastMachine, loadMachine } from '../medal/save.js';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const dots = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

const pusher = `
  <ellipse cx="100" cy="240" rx="92" ry="9" fill="#0008"/>
  <path d="M14 238V66Q52 60 100 14Q148 60 186 66V238Z" fill="#3d1a94" stroke="#f0be4a" stroke-width="4"/>
  <path d="M100 26Q126 50 158 62H42Q74 50 100 26Z" fill="#a8125f" stroke="#f0be4a" stroke-width="2"/>
  <circle cx="100" cy="50" r="9" fill="#ff2f55" stroke="#ffe9a3" stroke-width="2"/><circle cx="76" cy="55" r="5" fill="#3f8bff"/><circle cx="124" cy="55" r="5" fill="#ffd23f"/>
  <rect x="26" y="70" width="148" height="116" rx="5" fill="#2a1a70" stroke="#f0be4a" stroke-width="3"/>
  <path d="M28 128V72H172V128Z" fill="#1a1258"/><path d="M28 128Q60 104 100 118T172 110V130H28Z" fill="#8a2f7c"/>
  <path d="M82 128V104Q82 94 100 84Q118 94 118 104V128Z" fill="#f08a4b"/>
  ${dots(12, (i) => `<circle cx="${40 + (i % 6) * 24 + (i > 5 ? -6 : 6)}" cy="${84 + (i > 5 ? 18 : 0)}" r="2.4" fill="#ffe9a3"/>`)}
  <path d="M28 128H172V142H28Z" fill="#12a3a8"/><path d="M28 142H172L180 184H20Z" fill="#8c1230"/>
  ${dots(24, (i) => `<ellipse cx="${32 + (i % 8) * 19.5 + (Math.floor(i / 8) % 2) * 6}" cy="${148 + Math.floor(i / 8) * 13}" rx="9.5" ry="4.2" fill="#f2c14e" stroke="#a5711a"/>`)}
  <circle cx="70" cy="156" r="8" fill="#ff5fae" stroke="#fff8"/><circle cx="132" cy="166" r="8" fill="#38d98a" stroke="#fff8"/>
  <path d="M10 186H190L196 206H4Z" fill="#f0be4a"/><rect x="14" y="206" width="172" height="32" fill="#210c5a"/>
  <rect x="78" y="190" width="44" height="11" rx="5.5" fill="#ff2f55"/><rect x="44" y="212" width="112" height="16" rx="4" fill="#0c0a24" stroke="#f0be4a"/>`;

const ice = (x0, x1, y0, y1, n) => dots(n, (i) => { const a = x0 + ((x1 - x0) * i) / n, w = (x1 - x0) / n; return `<path d="M${a} ${y1}L${a + w * 0.5} ${y0}L${a + w} ${y1}Z" fill="${['#e9fbff', '#a9e0ff', '#6fc0f2'][i % 3]}"/>`; });
const cups = (cx, cy, rx, ry, colors) => colors.map((c, i) => { const t = Math.PI * (0.08 + (0.84 * i) / (colors.length - 1)); return `<ellipse cx="${(cx - Math.cos(t) * rx).toFixed(1)}" cy="${(cy + Math.sin(t) * ry).toFixed(1)}" rx="6.2" ry="4" fill="${c}" stroke="#fff" stroke-width="1.2"/>`; }).join('');
const iceberg = `
  <ellipse cx="100" cy="240" rx="92" ry="9" fill="#0008"/>
  <path d="M22 186V34Q100 2 178 34V186Z" fill="#071a3c" stroke="#7fd4ff" stroke-width="4"/>
  <path d="M30 96Q60 40 92 70T170 44V84Q130 66 100 96T30 122Z" fill="#35f0a0" opacity=".45"/><path d="M34 70Q80 34 110 54T168 34V54Q120 58 96 78T34 92Z" fill="#8a6bff" opacity=".45"/>
  ${dots(14, (i) => `<circle cx="${36 + ((i * 47) % 130)}" cy="${36 + ((i * 29) % 60)}" r="1.3" fill="#fff"/>`)}
  <ellipse cx="100" cy="36" rx="34" ry="8" fill="none" stroke="#8dffd6" stroke-width="4"/>
  ${ice(28, 172, 150, 186, 9)}
  <ellipse cx="100" cy="158" rx="72" ry="24" fill="#dff3ff" stroke="#8fd4ff" stroke-width="3"/>${cups(100, 158, 60, 17, ['#6fa8ff', '#ffb347', '#7df0ff', '#ff5fae', '#ffb347', '#7df0ff', '#ff5fae'])}
  ${ice(52, 148, 112, 142, 7)}<ellipse cx="100" cy="120" rx="48" ry="16" fill="#eef9ff" stroke="#8fd4ff" stroke-width="3"/>${cups(100, 120, 38, 10.5, ['#ffe066', '#c58cff', '#ff5fae', '#6fa8ff', '#ffe066'])}
  ${ice(74, 126, 82, 108, 5)}<ellipse cx="100" cy="90" rx="26" ry="9" fill="#fff" stroke="#8fd4ff" stroke-width="3"/>${cups(100, 90, 17, 5, ['#6fa8ff', '#04c98a', '#6fa8ff'])}
  <path d="M100 60L108 80L100 90L92 80Z" fill="#7dffc8" stroke="#fff" stroke-width="1.5"/>
  <circle cx="128" cy="170" r="7" fill="#ff7a2e" stroke="#fff4df" stroke-width="2.4"/>
  <path d="M10 186H190L196 206H4Z" fill="#bfeaff"/><rect x="14" y="206" width="172" height="32" fill="#0d3568"/>
  <circle cx="100" cy="196" r="7.5" fill="#ffd23f" stroke="#a87a00" stroke-width="2"/><rect x="44" y="212" width="112" height="16" rx="4" fill="#061226" stroke="#7fd4ff"/>`;

// 子供向けの筐体。丸い屋根で、中の絵と色だけを変える
const small = (main, dark, back, inside) => `
  <ellipse cx="100" cy="240" rx="84" ry="9" fill="#0008"/>
  <path d="M22 238V96A78 78 0 0 1 178 96V238Z" fill="${main}" stroke="#fff6df" stroke-width="5"/>
  <path d="M38 184V98A62 62 0 0 1 162 98V184Z" fill="${back}" stroke="#fff6df" stroke-width="3"/>${inside}
  <path d="M14 184H186L190 208H10Z" fill="#fff1d0"/><circle cx="100" cy="196" r="10" fill="#ff4f5e" stroke="#a81f3a" stroke-width="2"/>
  <rect x="26" y="208" width="148" height="30" fill="${dark}"/><rect x="60" y="214" width="80" height="15" rx="5" fill="#1c1430"/>`;
const medal = (x, y, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd23f" stroke="#a5711a" stroke-width="2.5"/>`;
const frog = small('#ffb42e', '#d9822a', '#3f8fe8', `
  <path d="M40 142H160V183H40Z" fill="#ffcf2e"/><path d="M40 122H160V146H40Z" fill="#6f7fe0"/>
  <path d="M46 74Q74 50 98 72Q106 100 88 112Q56 116 46 74Z" fill="#1f8a6a" stroke="#7fe0b0" stroke-width="2"/><rect x="55" y="74" width="36" height="24" rx="3" fill="#1c0608"/><text x="73" y="94" text-anchor="middle" font-size="22" font-weight="900" fill="#ff4a3a">99</text>
  <ellipse cx="130" cy="112" rx="21" ry="17" fill="#ff6f9f"/><ellipse cx="130" cy="94" rx="23" ry="14" fill="#ff6f9f"/>${[118, 142].map((x) => `<circle cx="${x}" cy="80" r="9" fill="#ff6f9f"/><circle cx="${x}" cy="79" r="6.5" fill="#fff"/><circle cx="${x}" cy="80" r="3.2" fill="#17202e"/>`).join('')}<path d="M117 95Q130 104 143 95" stroke="#8a1f45" stroke-width="2.500" fill="none"/>
  <ellipse cx="96" cy="136" rx="30" ry="9" fill="#2fc0a8" stroke="#e8fff4" stroke-width="2"/><ellipse cx="96" cy="131" rx="12" ry="5" fill="#ffd23f" stroke="#a5711a" stroke-width="2"/>
  <ellipse cx="100" cy="176" rx="22" ry="11" fill="#2a2436"/><ellipse cx="100" cy="171" rx="20" ry="11" fill="#e8202f"/>`);
const circus = small('#ff5f6e', '#a81f3a', '#f6e6c4', `
  ${dots(6, (i) => `<path d="M${44 + i * 20} 184V${i === 0 || i === 5 ? 80 : 50}H${54 + i * 20}V184Z" fill="#e0485a" opacity=".45"/>`)}
  <ellipse cx="100" cy="164" rx="56" ry="17" fill="#ff9a2f" stroke="#fff" stroke-width="3"/>${[62, 100, 138].map((x, i) => `<ellipse cx="${x}" cy="${i === 1 ? 173 : 166}" rx="11" ry="4" fill="#3a1218"/>`).join('')}${medal(62, 158, 8)}
  <circle cx="100" cy="140" r="14" fill="#3f9bff"/><ellipse cx="100" cy="124" rx="16" ry="12" fill="#ffcf33"/>
  <circle cx="82" cy="96" r="10" fill="#ff7a2e"/><circle cx="118" cy="96" r="10" fill="#ff7a2e"/><circle cx="100" cy="98" r="18" fill="#ffe9d6"/><circle cx="93" cy="94" r="3.2" fill="#1c2440"/><circle cx="107" cy="94" r="3.2" fill="#1c2440"/><circle cx="100" cy="101" r="5" fill="#ff3344"/><path d="M91 107Q100 115 109 107" stroke="#e0303f" stroke-width="3" fill="none"/>
  <path d="M86 82L100 52L114 82Z" fill="#3f6bff"/><circle cx="100" cy="52" r="5" fill="#fff"/>`);
const crow = small('#ffae3f', '#a8541a', '#f2a07a', `
  <circle cx="68" cy="82" r="20" fill="#ffe2a0"/><path d="M160 116Q120 112 104 118V126Q130 122 160 128Z" fill="#7a5236"/>
  <path d="M40 124L92 152L160 170" stroke="#d9a05a" stroke-width="7" fill="none"/>${medal(80, 135, 10)}
  <ellipse cx="130" cy="94" rx="24" ry="21" fill="#2f3150"/><path d="M146 98L166 112L142 112Z" fill="#474b78"/><path d="M106 104Q116 118 130 112L126 102Z" fill="#e8433f"/>
  <circle cx="110" cy="84" r="17" fill="#2f3150"/><circle cx="105" cy="80" r="6" fill="#fff"/><circle cx="103.500" cy="81" r="3" fill="#14162a"/><path d="M96 84L70 98L97 92Z" fill="#ffb53a"/><path d="M97 93L74 108L102 98Z" fill="#f2952a"/>`);
const kid = (id, name, lead, neon, art) => ({ id, name, lead, neon, art, kids: true, props: { kind: id }, load: () => import('./KidsMachine.svelte') });

export const MACHINES = [
  {
    id: 'pusher', name: 'メダルプッシャー', lead: 'アラビアの宮殿でジュエルを落とす。台は4種類', neon: '#ffc94a', art: pusher,
    load: () => import('../MedalPusher.svelte'),
    status() { const id = lastMachine(); return loadMachine(id) ? `前回：${PUSHERS.find((m) => m.id === id).name}` : undefined; },
  },
  {
    id: 'iceberg', name: 'オーロラ氷山', lead: 'ボールが3段の氷山を登る。頂上で連続ボーナス', neon: '#7fe3ff', art: iceberg,
    load: () => import('./Iceberg.svelte'),
    status() { const s = read('arcade-iceberg'); return s?.live ? 'ボールの続きあり' : s?.held?.length ? `HOLD ${s.held.length}球` : undefined; },
  },
  kid('frog', 'のせてピョン', 'お皿にメダルをのせる', '#8fe87a', frog),
  kid('circus', 'くるくるサーカス', '台のスキマをねらえ', '#ff8f9a', circus),
  kid('crow', 'カラスのカーくん', 'くわえてルーレット', '#ffc46a', crow),
];
