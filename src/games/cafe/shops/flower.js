// 花屋「相手に合う組み合わせ」: お客さんの事情を読んで、花を3本えらんで束ねる。決まった正解はなく、合うほど喜ばれる
import * as C from './core.js';
const { has, lv, ops, PZ } = C;

// tags: 色・雰囲気・言葉。お客さんの希望（want）と合わせて点を付ける
export const FLOWERS = {
  rose: { name: 'バラ', color: 0xe0364a, tags: ['赤', 'はなやか', '愛'] },
  tulip: { name: 'チューリップ', color: 0xff8fb0, tags: ['桃', 'やさしい', '春'] },
  gerb: { name: 'ガーベラ', color: 0xffa52e, tags: ['黄', '元気', 'はなやか'] },
  kasumi: { name: 'かすみ草', color: 0xffffff, tags: ['白', 'やさしい', '静か'] },
  carn: { name: 'カーネーション', color: 0xff6f91, tags: ['桃', 'ありがとう', 'やさしい'] },
  lily: { name: 'ユリ', color: 0xfff6e0, tags: ['白', '上品', '香り'] },
  delph: { name: 'デルフィニウム', color: 0x5b8bf0, tags: ['青', 'さわやか', '静か'] },
  sun: { name: 'ひまわり', color: 0xffcf1f, tags: ['黄', '元気', '夏'] },
};
const BASE = ['rose', 'tulip', 'gerb', 'kasumi'];
// ng: 入っていると残念な特ちょう / need: この花があると出てくる注文
export const REQS = [
  { t: '誕生日', say: '友だちの誕生日に。ぱっと明るくなる花がいいな', w: { 元気: 2, はなやか: 2, 黄: 1 }, ng: ['静か'] },
  { t: 'お見舞い', say: '入院した祖母に。香りは弱めで、やさしい色を', w: { やさしい: 2, 桃: 2, 白: 1 }, ng: ['香り', '赤'] },
  { t: '仲直り', say: 'けんかした友だちに。大げさじゃなく、素直な気持ちを', w: { やさしい: 2, 白: 2, ありがとう: 1 }, ng: ['はなやか'] },
  { t: 'プロポーズ', say: '今日こそ言います！ 情熱的なやつをください', w: { 愛: 3, 赤: 2, はなやか: 1 }, ng: ['静か'] },
  { t: '開店祝い', say: '友人が店を開くんだ。遠くからでも目立つように', w: { はなやか: 3, 赤: 1, 元気: 1 }, ng: ['静か'] },
  { t: '食卓に', say: '春らしい花を食卓に。ふんわりした感じで', w: { 春: 2, やさしい: 2, 桃: 1 }, ng: ['赤'] },
  { t: '母へ', say: '母に、いつもの感謝を伝えたくて', w: { ありがとう: 3, 桃: 1, やさしい: 1 }, ng: ['夏'], need: 'carn' },
  { t: '発表会', say: '娘のピアノの発表会。かわいくて、少し華もほしい', w: { 桃: 2, はなやか: 2, やさしい: 1 }, ng: ['夏'] },
  { t: '先生へ', say: '退職する先生に。きちんとした、上品な花束を', w: { 上品: 3, 白: 2, ありがとう: 1 }, ng: ['夏'], need: 'lily' },
  { t: 'お供えに', say: '祖父の命日なんです。白くて静かな花を', w: { 白: 2, 静か: 2, 上品: 1 }, ng: ['赤', '元気'] },
  { t: '暑気ばらい', say: '部屋がむしむしして…。すずしげな色がいい', w: { さわやか: 3, 青: 2, 白: 1 }, ng: ['赤'], need: 'delph' },
  { t: '旅立ち', say: '旅に出る友へ。青い空みたいな、前向きな花を', w: { 青: 2, さわやか: 2, 元気: 1 }, ng: [], need: 'delph' },
  { t: '応援', say: '試合の前の息子へ。とにかく元気が出るのを！', w: { 元気: 3, 黄: 2 }, ng: ['静か'] },
  { t: '夏の便り', say: '夏がいちばん好きな人なんです', w: { 夏: 3, 元気: 1, さわやか: 1 }, ng: ['春'], need: 'sun' },
];
const have = (S) => Object.keys(FLOWERS).filter((k) => BASE.includes(k) || has(S, k));
const nSlot = (S) => 2 + lv(S, 'mat');
const val = (f, r) => FLOWERS[f].tags.reduce((a, t) => a + (r.w[t] || 0) - (r.ng.includes(t) ? 4 : 0), 0);
// 3本の合計。同じ花ばかりより、2種類以上のほうが少しよい
const raw = (fs, r) => fs.reduce((a, f) => a + val(f, r), 0) + (new Set(fs).size > 1 ? 2 : 0);
const bestCache = new Map();
export function best(S, ri) {
  const hv = have(S), key = ri + hv.join();
  if (!bestCache.has(key)) {
    let b = { v: -99, fs: null };
    for (const a of hv) for (const c of hv) for (const d of hv) if (a <= c && c <= d) { const v = raw([a, c, d], REQS[ri]); if (v > b.v) b = { v, fs: [a, c, d] }; }
    bestCache.set(key, b);
  }
  return bestCache.get(key);
}
// ♥ 0〜3
export const hearts = (S, fs, ri) => { const r = raw(fs, REQS[ri]) / best(S, ri).v; return r >= 0.82 ? 3 : r >= 0.5 ? 2 : r > 0.1 ? 1 : 0; };
const slotX = (S, i) => -2.05 + (i + 0.5) * (3.8 / nSlot(S));
// 花束が♥2つ以上になる人のうち、いちばん合う人（同じなら、長く待っている人）
const fitCust = (S, f) => { let b = null, bh = 1; for (const c of C.byUrgency(S)) { const h = c.coming.length ? 0 : hearts(S, f, c.want); if (h > bh) { b = c; bh = h; } } return b; };
const si = (id) => (id?.startsWith('slot:') ? +id.slice(5) : -1);

const D = {
  id: 'flower', name: '花屋', sign: '花みどり', icon: '💐', color: '#e5779a', wall: 0xf6e3e6,
  think: 'お客さんの言葉から、合う花を3本。タグを見くらべて選ぼう',
  how: ['お客さんの言葉を読む。花の下に、その花の特ちょうが書いてある', '花を台へドラッグして3本そろえる', '包み紙をかけて、リボンを結ぶ', 'できた花束をお客さんへ。合うほど♥が増えて、チップも多い'],
  SHOP: [
    { id: 'carn', icon: '🌸', cat: '花', name: 'カーネーション', cost: 18000, after: [], desc: '桃・ありがとう・やさしい' },
    { id: 'mat', icon: '🪵', cat: '道具', name: '花を束ねる台', cost: 18000, after: [], max: 2, grow: 1.7, desc: '同時に作れる花束を1つ増やす' },
    { id: 'seat3', icon: '🚪', cat: 'お店', name: '店先のベンチ', cost: 28000, after: [], desc: '3人まで並べる' },
    { id: 'lily', icon: '🤍', cat: '花', name: 'ユリ', cost: 32000, after: ['carn'], desc: '白・上品・香り' },
    { id: 'delph', icon: '💙', cat: '花', name: 'デルフィニウム', cost: 40000, after: ['carn'], desc: '青・さわやか・静か' },
    { id: 'wrap', icon: '🎀', cat: '自動化', name: 'ラッピング台', cost: 36000, after: [], desc: '花が3本そろうと、自動で包んでくれる' },
    { id: 'sun', icon: '🌻', cat: '花', name: 'ひまわり', cost: 48000, after: ['delph'], desc: '黄・元気・夏' },
    { id: 'note', icon: '📒', cat: '道具', name: '花言葉のノート', cost: 30000, after: ['lily'], desc: '台の花束が、どのお客さんに合うか♥で分かる' },
    { id: 'seat4', icon: '🚪', cat: 'お店', name: '店の中の椅子', cost: 52000, after: ['seat3'], desc: '4人まで並べる' },
    { id: 'staff', icon: '', look: 'midori', cat: 'スタッフ', name: 'ミドリのお届け', cost: 60000, after: ['wrap'], desc: '包んだ花束を、合うお客さんへミドリが届けてくれる。花をえらぶのは、あなたの仕事' },
    C.DECO,
  ],
  core: ['carn', 'lily', 'wrap', 'staff'],
  st: () => ({ slot: [0, 1, 2, 3].map(() => ({ f: [], w: false })) }),
  seats: (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2),
  gap: (S) => 25 / (1 + 0.1 * C.level(D, S) + Math.min(0.6, S.served / 350)),
  patience: () => 80,
  want(S) { const ok = REQS.map((r, i) => i).filter((i) => !REQS[i].need || has(S, REQS[i].need)); return { want: ok[Math.floor(Math.random() * ok.length)] }; },
  tick(S, dt, emit) {
    S.st.slot.forEach((s, i) => { if (has(S, 'wrap') && s.f.length === 3 && !s.w && (s.t = (s.t || 0) + dt) > 0.8) { s.w = true; s.t = 0; emit('done', 'slot:' + i); } });
    // ミドリ: 包んだ花束を、いちばん合うお客さんへ届ける。花をえらぶのはプレイヤー。合う人がいない花束は台に残す
    if (has(S, 'staff')) for (let i = 0; i < nSlot(S); i++) {
      const s = S.st.slot[i]; if (!s.w || (s.t = (s.t || 0) + dt) < 0.8) continue;
      const c = fitCust(S, s.f); if (!c) continue;
      c.coming.push(1); c.staff = s.f; C.send(S, c, 'bouq:' + s.f.join('.'), slotX(S, i), PZ); S.st.slot[i] = { f: [], w: false };
    }
  },
  deliver(S, c, k, emit) { give(S, c, c.staff, emit); },
  canDrag(S, src) { if (FLOWERS[src]) return have(S).includes(src); if (src === 'paper') return true; const i = si(src); return i >= 0 && S.st.slot[i].f.length > 0; },
  act(S, src, tgt, emit) {
    const { no, yes } = ops(emit), i = si(src), t = si(tgt), sl = S.st.slot;
    if (FLOWERS[src]) {
      const to = tgt === 'any' ? sl.findIndex((s, j) => j < nSlot(S) && !s.w && s.f.length < 3) : t;
      if (to < 0) return no('花は束ねる台へ');
      if (sl[to].w || sl[to].f.length >= 3) return no('もう3本そろっているよ');
      return yes(() => sl[to].f.push(src), 'tap');
    }
    if (src === 'paper') {
      if (t < 0) return no('包み紙は、3本そろった花へ');
      if (sl[t].w) return no('もう包んであるよ');
      if (sl[t].f.length < 3) return no(`あと${3 - sl[t].f.length}本えらぼう`);
      return yes(() => { sl[t].w = true; sl[t].t = 0; }, 'done');
    }
    if (i < 0) return no();
    if (tgt === 'trash') return yes(() => (sl[i] = { f: [], w: false }), 'trash');
    if (t >= 0) return sl[t].f.length ? no() : yes(() => { sl[t] = sl[i]; sl[i] = { f: [], w: false }; });
    const c = C.custOf(S, tgt);
    if (!c || c.coming.length) return no(c ? 'いまミドリが届けているよ' : 'お客さんへ渡そう');
    if (!sl[i].w) return no(sl[i].f.length < 3 ? '花を3本そろえて、包んでから' : '包み紙で包んでから');
    return yes(() => { const f = sl[i].f; sl[i] = { f: [], w: false }; give(S, c, f, emit); }, 'give');
  },
  tap(S, id, emit) { return FLOWERS[id] ? D.act(S, id, 'any', emit) : null; }, // 花はタップでも台へ
  carry: (S, src) => { const i = si(src); return i >= 0 ? (S.st.slot[i].w ? 'bouq:' : 'stems:') + S.st.slot[i].f.join('.') : src === 'paper' ? 'paper' : 'stem:' + src; },
  view(S) {
    const v = [], hv = have(S), n = nSlot(S), W = 3.75;
    for (let i = 0; i < n; i++) {
      const s = S.st.slot[i], x = slotX(S, i);
      let tag = s.f.length && !s.w ? `${s.f.length}/3` : '';
      if (has(S, 'note') && s.f.length === 3) { const b = Math.max(0, ...C.active(S).map((c) => hearts(S, s.f, c.want))); tag = '♥'.repeat(b) || '…'; }
      v.push({ id: 'slot:' + i, k: 'mat', x, z: PZ, src: s.f.length > 0, drop: [3.7 / n, 0.7, 0.8], tag, in: s.f.length ? (s.w ? 'bouq:' : 'stems:') + s.f.join('.') : null, inAt: [0, 0.03, 0] });
    }
    // 花のバケツ: 4つずつ奥から
    hv.forEach((k, i) => { const r = Math.floor(i / 4), m = Math.min(4, hv.length - r * 4); v.push({ id: k, k: 'bucket:' + k, x: -1.95 + ((i % 4) + 0.5) * (3.9 / m), z: (hv.length > 4 ? -0.65 : 0) + r * 1.65, s: 1.15, src: true, tap: true, label: FLOWERS[k].name, sub: FLOWERS[k].tags.join('・'), lz: hv.length > 4 ? 0.25 : 0.42 }); });
    v.push({ id: 'paper', k: 'paper', x: 0, z: hv.length > 4 ? 2.3 : 2.05, s: 1.1, src: true, label: '包み紙とリボン' });
    return v;
  },
  advise(S) {
    const sl = S.st.slot, n = nSlot(S);
    const cs = C.byUrgency(S).filter((c) => !c.coming.length);
    const used = new Set();
    for (let i = 0; i < n; i++) {
      const s = sl[i]; if (!s.f.length) continue;
      const fit = (c) => !used.has(c.id) && [...s.f].every((f) => s.f.filter((x) => x === f).length <= best(S, c.want).fs.filter((x) => x === f).length);
      const c = cs.find(fit);
      if (!c) return { from: 'slot:' + i, to: 'trash' };
      used.add(c.id);
      if (s.w && has(S, 'staff') && fitCust(S, s.f)) continue; // ミドリが届ける
      if (s.w) return { from: 'slot:' + i, to: 'cust:' + c.id };
      if (s.f.length === 3) { if (has(S, 'wrap')) continue; return { from: 'paper', to: 'slot:' + i }; }
      const r = [...best(S, c.want).fs]; for (const f of s.f) r.splice(r.indexOf(f), 1);
      return { from: r[0], to: 'slot:' + i };
    }
    const c = cs.find((c) => !used.has(c.id)), e = sl.findIndex((s, i) => i < n && !s.f.length);
    return c && e >= 0 ? { from: best(S, c.want).fs[0], to: 'slot:' + e } : null;
  },
};
function give(S, c, f, emit) {
  const h = hearts(S, f, c.want);
  c.hearts = h; c.got.push(1); C.count(S, 'bouquet');
  C.pay(S, c, emit, [500, 800, 1100, 1400][h], h / 3, h === 3);
}
export default D;
