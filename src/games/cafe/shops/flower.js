// 花屋: ふだんは、花とブーケを先に用意して売る（小売り）。ときどき、時計を止めて1人のために束ねる（特注。custom.js）
// 小売りの悩みどころ: 同じ花を、単品で残すか、ブーケにしてしまうか
import * as C from './core.js';
import { FLOWERS, BASE, have } from './flowers.js';
import { makeOrder, solve, score, reward, thanks, stock as spFlowers, KNOW, SCENES } from './custom.js';
const { has, lv, ops, PZ } = C;
export { FLOWERS };

export const T = { cut: 1.5, soak: 10, yield: 4, cap: 12, shelf: 4, hot: 45, special: 150 };
// 出来合いのブーケ。中身は決まっている
export const MIX = {
  haru: { name: '春色ブーケ', price: 1000, mix: ['tulip', 'tulip', 'euca'] },
  genki: { name: '元気ブーケ', price: 1200, mix: ['gerb', 'gerb', 'kasumi'] },
  ari: { name: 'ありがとうブーケ', price: 1100, mix: ['carn', 'carn', 'kasumi'] },
  sona: { name: 'お供えの花', price: 1600, mix: ['lily', 'lisi'] },
};
export const MENU = { ...FLOWERS, ...MIX };
// よく売れる日。3日に1日、いまそろう物の中から
const EVENTS = [
  { name: '母の日', k: 'ari', say: 'ありがとうブーケ' }, { name: 'お彼岸', k: 'sona', say: 'お供えの花' },
  { name: '入学式', k: 'haru', say: '春色ブーケ' }, { name: '発表会', k: 'genki', say: '元気ブーケ' }, { name: 'バラの日', k: 'rose', say: 'バラ' },
];
const SHORT = { tulip: 'チューリ', carn: 'カーネ', lisi: 'トルコ', delph: 'デルフィ', sweet: 'スイトピ' }; // 2段に並べるときの名札
const SINGLE = (k) => ['main', 'sub'].includes(FLOWERS[k]?.role); // 単品で売る花（小花とグリーンはブーケ用）
const retail = (S) => have(S).filter((k) => k !== 'stat'); // 小売りで使える花（スターチスは特注用）
const mixOf = (l) => Object.keys(MIX).filter((k) => MIX[k].mix.every((f) => l.includes(f))); // 花 l で作れるブーケ
// 店頭に並べる花は日替わり（S.st.today）。注文もこの中からだけ出る。練習と、日替わりになる前の保存の続きでは、ぜんぶ並べる
export const shelfKinds = (S) => retail(S).filter((k) => !S.st.today || S.st.today.includes(k));
export const mixes = (S) => mixOf(shelfKinds(S));
export const event = (S) => { if (S.practice || S.days % 3) return null; const l = EVENTS.filter((e) => (MIX[e.k] ? mixOf(retail(S)) : retail(S)).includes(e.k)); return l[Math.floor(S.days / 3) % l.length]; };
// 1日に並べる花の種類。お店のレベル（買った物の数。最大12）につれて増え、10からは仕入れた花がぜんぶ並ぶ
const kinds = (S) => { const l = C.level(D, S); return l >= 10 ? Infinity : 3 + Math.floor(l / 2); };
// 今日の花を決める: よく売れる日の花、ブーケ1つ分、仕入れたばかりの花、残りは単品の花。どれも、しばらく並べていない物から（S.shown: 最後に並べた日）
function lineup(S) {
  const all = retail(S), max = kinds(S), shown = (S.shown ??= {}), news = S.newF || [], l = [], ev = event(S);
  if (all.length <= max) l.push(...all);
  const add = (fs) => { const x = [...new Set(fs)].filter((f) => !l.includes(f)); if (l.length + x.length <= max) l.push(...x); };
  const old = (ks, day) => ks.map((k) => [k, day(k) + Math.random() * 0.5]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const last = (f) => shown[f] || 0;
  if (ev) add(MIX[ev.k]?.mix || [ev.k]);
  for (const k of old(mixOf(all), (k) => (MIX[k].mix.some((f) => news.includes(f)) ? -1 : Math.max(...MIX[k].mix.filter(SINGLE).map(last))))) if (!mixOf(l).length) add(MIX[k].mix);
  for (const f of [...news, ...old(all.filter(SINGLE), last)]) add([f]);
  S.newF = news.filter((f) => !l.includes(f));
  for (const f of l) shown[f] = S.days;
  return l;
}
const nVat = (S) => 2 + lv(S, 'vat');
const nSlot = (S) => 1 + lv(S, 'mat');
const n = (S, k) => S.st.f[k]?.n || 0;
const nB = (S, k) => S.st.b[k]?.n || 0;
const num = (id, p) => (id?.startsWith(p + ':') ? +id.slice(p.length + 1) : -1);
const kindOf = (id, p) => (id?.startsWith(p + ':') ? id.slice(p.length + 1) : null);
const sub = (a, b) => { const l = [...b]; for (const x of a) { const i = l.indexOf(x); if (i < 0) return null; l.splice(i, 1); } return l; }; // b から a を引いた残り
const recipe = (S, f) => mixes(S).find((k) => sub(f, MIX[k].mix)?.length === 0);
// やり方にのせる、ブーケの材料。lack はまだ仕入れていない花、off は今日は作れない印
export const recipes = (S) => Object.entries(MIX).map(([k, { mix }]) => ({ k, parts: [...new Set(mix)].map((f) => ({ f, n: mix.filter((x) => x === f).length })), lack: [...new Set(mix)].filter((f) => !have(S).includes(f)), off: !mixes(S).includes(k) }));
const canMix = (S, f) => mixes(S).some((k) => sub(f, MIX[k].mix));
const slotX = (S, i) => -0.5 + (i + 0.5) * (2.6 / nSlot(S));
const shelfX = (S, k) => { const m = mixes(S); return -2.05 + (m.indexOf(k) + 0.5) * (3.7 / m.length); };
function bucketAt(S, k) { // 花のバケツ: 7種類から2段
  const l = shelfKinds(S), i = l.indexOf(k), two = l.length > 6, top = Math.ceil(l.length / 2);
  const row = two && i >= top ? 1 : 0, m = two ? (row ? l.length - top : top) : l.length, j = row ? i - top : i;
  return { x: -2.05 + (j + 0.5) * (4.1 / m), z: two ? (row ? -0.24 : -1.08) : -0.6, w: 4.1 / m };
}

const D = {
  id: 'flower', name: '花屋', sign: '花みどり', icon: '💐', menu: MENU, color: '#e5779a', wall: 0xf6e3e6,
  think: '同じ花を、単品で残すか、ブーケにするか。「このあと」を見て決めよう',
  how: ['店に並ぶ花は日替わり。お客さんは、今日並んでいる花と、それで作れるブーケだけを注文する', '足りない花のバケツをタップすると、仕入れた花が水切り台に届く', 'はさみを台の上で持っていると、茎が切れる。切れたら、おけへ', '水を吸ったら、その花のバケツへ。並べたては💧の印が付き、チップが多い。作りたてのブーケも同じ', 'バケツの花を束ねる台へ運ぶと、ブーケになる。包んだら棚へ', '置きまちがえた花は、水切り台なら「戻す」で、束ねる台ならバケツのほうへ動かすと戻る。包んだら戻せない', '単品の花やブーケを、お客さんへドラッグ'],
  mixHow: (S) => (has(S, 'wrap') ? '下の花をバケツから束ねる台へ。順番は自由。そろうと自動で包まれるので、棚へ' : '下の花をバケツから束ねる台へ。順番は自由。そろったら包み紙をかけて、棚へ'),
  how2: ['📝の印のお客さんをタップすると、店の時計を止めて相談できる', 'お客さんの言葉に合う花・色・本数を選んで、仕上げをする', '点は知識だけで決まる。もらえる金額は、予算の0.3倍から6倍', '分からないことは📒花図鑑へ。一度関わったことが、書きこまれていく'],
  SHOP: [
    { id: 'carn', icon: '🌸', cat: '花', name: 'カーネーション', cost: 18000, after: [], desc: '単品と「ありがとうブーケ」に。特注でお見舞いやお供えも受けられる' },
    { id: 'vat', icon: '🪣', cat: '道具', name: '水揚げのおけ', cost: 12000, after: [], max: 2, grow: 1.7, desc: '水を吸わせる場所を1つ増やす' },
    { id: 'mat', icon: '🪵', cat: '道具', name: '花を束ねる台', cost: 18000, after: [], max: 2, grow: 1.7, desc: '同時に作れるブーケを1つ増やす' },
    { id: 'seat3', icon: '🚪', cat: 'お店', name: '店先のベンチ', cost: 28000, after: [], desc: '3人まで並べる' },
    { id: 'lisi', icon: '💜', cat: '花', name: 'トルコキキョウ', cost: 24000, after: ['carn'], desc: '上品な花。特注で「恩師の退職」を受けられる' },
    { id: 'lily', icon: '🤍', cat: '花', name: 'ユリ', cost: 32000, after: ['carn'], desc: '高く売れる花。トルコキキョウと合わせて「お供えの花」に' },
    { id: 'delph', icon: '💙', cat: '花', name: 'デルフィニウム', cost: 40000, after: ['carn'], desc: '青い花。単品でも特注でも使える' },
    { id: 'sweet', icon: '🩷', cat: '花', name: 'スイートピー', cost: 20000, after: ['carn'], desc: '「門出」の花。特注では冬と春に使える' },
    { id: 'stat', icon: '🪻', cat: '花', name: 'スターチス', cost: 20000, after: ['lisi'], desc: '紫の小花。特注で使える' },
    { id: 'wrap', icon: '🎀', cat: '自動化', name: 'ラッピング台', cost: 36000, after: [], desc: '花がそろうと、自動で包んでくれる' },
    { id: 'sun', icon: '🌻', cat: '花', name: 'ひまわり', cost: 48000, after: ['delph'], desc: '単品で人気。特注では夏に使える' },
    { id: 'note', icon: '📒', cat: '道具', name: '花言葉のノート', cost: 30000, after: ['lily'], desc: '特注の途中で1回だけ、いまの点を見られる' },
    { id: 'seat4', icon: '🚪', cat: 'お店', name: '店の中の椅子', cost: 52000, after: ['seat3'], desc: '4人まで並べる' },
    { id: 'staff', icon: '', look: 'midori', cat: 'スタッフ', name: 'ミドリの接客', cost: 60000, after: ['wrap'], desc: '店頭の花と棚のブーケを、お客さんへ渡してくれる。特注は、あなたの仕事' },
    C.DECO,
  ],
  core: ['carn', 'lily', 'wrap', 'staff'],
  // today: 今日並べる花（lineup。開店のときに決まる） / f: 店頭の花 / b: 棚のブーケ / vat: 水揚げ中 / board: 水切り台 / slot: 束ねる台 / spAt: 特注のお客さんが来る順番
  st: () => ({ f: {}, b: {}, vat: [0, 1, 2, 3].map(() => ({ k: null, t: 0 })), board: { k: null, c: 0 }, slot: [0, 1, 2].map(() => ({ f: [], w: false, t: 0 })), serve: 0, seen: 0, spAt: [] }),
  fix(S) { // 前の版の保存: 買った物とお金は残し、台の上とお客さんは新しくする
    if (!S.st.vat) Object.assign(S, { st: D.st(), cust: [], next: [], fly: [], nextIn: 2, seenHow: false });
  },
  onDay(S) {
    S.st.today = lineup(S);
    const r = (a, b) => a + Math.floor(Math.random() * b);
    S.st.spAt = S.served < 10 ? [] : C.level(D, S) >= 5 ? [r(3, 5), r(16, 6)] : [r(3, 5)];
  },
  onBuy(S, id) { // 仕入れた花は、営業中ならすぐに並べる。次の日からも先に並べる
    if (!SINGLE(id)) return;
    (S.newF ??= []).push(id);
    if (S.phase === 'open') S.st.today?.push(id);
  },
  onClose(S) { S.dayStats.waste = [...Object.values(S.st.f), ...Object.values(S.st.b)].reduce((a, r) => a + r.n, 0); },
  seats: (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2),
  gap: (S) => 25 / (1 + 0.075 * C.level(D, S) + Math.min(0.6, S.served / 350)),
  patience: (S, c) => (c.sp ? T.special : 66 + 8 * c.want.length),
  want(S) {
    if (S.st.spAt.includes(S.st.seen++)) { const sp = makeOrder(S); if (sp) return { want: [], sp }; }
    const one = shelfKinds(S).filter(SINGLE), mx = mixes(S), ev = event(S), all = [...one, ...mx];
    const pop = all[Math.floor(S.days * 7 + C.dayProgress(S) * 3) % all.length]; // 時間帯ごとに、よく出る物が変わる
    const pick = () => { const r = Math.random(); return ev && r < 0.4 ? ev.k : r > 0.8 ? pop : Math.random() < 0.38 ? mx[Math.floor(Math.random() * mx.length)] : one[Math.floor(Math.random() * one.length)]; };
    const m = 1 + (Math.random() < 0.4 ? 1 : 0) + (S.served > 10 && Math.random() < 0.15 ? 1 : 0);
    return { want: Array.from({ length: m }, pick).sort(), hot: 0 };
  },
  tick(S, dt, emit) {
    const st = S.st;
    st.vat.forEach((v, i) => { if (!v.k) return; const a = v.t; v.t += dt; if (a < T.soak && v.t >= T.soak) emit('done', 'vat:' + i); });
    for (const r of [...Object.values(st.f), ...Object.values(st.b)]) if (r.hot > 0) r.hot -= dt;
    st.slot.forEach((s, i) => { if (has(S, 'wrap') && !s.w && recipe(S, s.f) && (s.t += dt) > 0.8) { s.w = true; s.t = 0; emit('done', 'slot:' + i); } });
    if (has(S, 'staff') && (st.serve -= dt) <= 0) {
      for (const c of C.byUrgency(S)) {
        const k = left(c).find((k) => (MIX[k] ? nB(S, k) : n(S, k)) > 0); if (!k) continue;
        const x = MIX[k] ? shelfX(S, k) : bucketAt(S, k).x, z = MIX[k] ? PZ : bucketAt(S, k).z;
        take(S, c, k); c.coming.push(k); C.send(S, c, look(k), x, z); st.serve = 0.5; break;
      }
    }
  },
  deliver(S, c, k, emit) { const w = c.coming.find((x) => look(x) === k); c.coming.splice(c.coming.indexOf(w), 1); give(S, c, w, emit); },
  canDrag(S, src) {
    const st = S.st, v = num(src, 'vat'), s = num(src, 'slot');
    if (src === 'paper' || src === 'scis') return true;
    if (src === 'board') return !!st.board.k && st.board.c >= 1;
    if (v >= 0) return !!st.vat[v].k && st.vat[v].t >= T.soak;
    if (s >= 0) return st.slot[s].f.length > 0;
    if (src?.startsWith('f:')) return n(S, src.slice(2)) > 0;
    if (src?.startsWith('b:')) return nB(S, src.slice(2)) > 0;
    return false;
  },
  act(S, src, tgt, emit) {
    const { no, yes } = ops(emit), st = S.st, f = kindOf(src, 'f'), b = kindOf(src, 'b'), vi = num(src, 'vat'), si = num(src, 'slot'), vt = num(tgt, 'vat'), t = num(tgt, 'slot');
    const c = C.custOf(S, tgt);
    if (c?.sp) return no('タップして、相談を聞こう');
    if (src === 'scis') return tgt === 'board' && st.board.k ? (st.board.c < 1 ? { ok: true, hold: true } : no('もう切れたよ。おけへ')) : no('花のバケツをタップして、仕入れてから');
    if (src === 'board') {
      if (tgt === 'trash') return yes(() => (st.board = { k: null, c: 0 }), 'trash');
      if (vt < 0) return no('切った花は、水揚げのおけへ');
      if (st.vat[vt].k) return no('そのおけは使っているよ');
      return yes(() => { st.vat[vt] = { k: st.board.k, t: 0 }; st.board = { k: null, c: 0 }; });
    }
    if (vi >= 0) {
      const v = st.vat[vi];
      if (tgt === 'trash') return yes(() => (st.vat[vi] = { k: null, t: 0 }), 'trash');
      if (!tgt.startsWith('f:')) return no(`${FLOWERS[v.k].name}のバケツへ`);
      if (tgt !== 'f:' + v.k) return no(`${FLOWERS[v.k].name}は、${FLOWERS[v.k].name}のバケツへ`);
      if (n(S, v.k) + T.yield > T.cap) return no(`${FLOWERS[v.k].name}のバケツがいっぱい`);
      return yes(() => { st.f[v.k] = { n: n(S, v.k) + T.yield, hot: T.hot }; st.vat[vi] = { k: null, t: 0 }; });
    }
    if (f) {
      if (t >= 0) {
        const s = st.slot[t];
        if (s.w) return no('もう包んであるよ');
        if (!canMix(S, [...s.f, f])) return no(s.f.length ? 'その組み合わせのブーケはないよ' : '今日は、この花を使うブーケはないよ');
        return yes(() => { st.f[f].n--; s.f.push(f); s.t = 0; }, 'tap');
      }
      if (!c) return no('お客さんか、束ねる台へ');
      if (!left(c).includes(f)) return no('ご注文とちがうよ');
      return yes(() => { take(S, c, f); give(S, c, f, emit); }, 'give');
    }
    if (src === 'paper') {
      if (t < 0 || !st.slot[t].f.length) return no('包み紙は、束ねた花へ');
      if (st.slot[t].w) return no('もう包んであるよ');
      if (!recipe(S, st.slot[t].f)) return no('まだ花が足りないよ');
      return yes(() => { st.slot[t].w = true; st.slot[t].t = 0; }, 'done');
    }
    if (si >= 0) {
      const s = st.slot[si], k = recipe(S, s.f), clear = () => (st.slot[si] = { f: [], w: false, t: 0 });
      // 包む前は、あとに置いた花を1本ずつ動かす
      if (tgt === 'trash') return yes(() => { if (s.w) clear(); else { s.f.pop(); s.t = 0; } }, 'trash');
      if (tgt === D.home(S, src)) return yes(() => { back(S, s.f.pop()); s.t = 0; });
      if (!s.w) return no(k ? '包み紙で包んでから' : 'まだ花が足りないよ');
      if (tgt.startsWith('b:')) {
        if (tgt !== 'b:' + k) return no(`${MIX[k].name}の棚へ`);
        if (nB(S, k) >= T.shelf) return no(`${MIX[k].name}の棚がいっぱい`);
        return yes(() => { st.b[k] = { n: nB(S, k) + 1, hot: T.hot }; clear(); }); // 作りたてのブーケは、いつも💧
      }
      if (!c) return no('お客さんか、ブーケの棚へ');
      if (!left(c).includes(k)) return no('ご注文とちがうよ');
      return yes(() => { c.hot++; clear(); give(S, c, k, emit); }, 'give');
    }
    if (b) {
      if (!c) return no('お客さんへ渡そう');
      if (!left(c).includes(b)) return no('ご注文とちがうよ');
      return yes(() => { take(S, c, b); give(S, c, b, emit); }, 'give');
    }
    return no();
  },
  // バケツをタップ: 仕入れ。特注のお客さんをタップ: 相談（画面は Bouquet.svelte、時計は止まる）
  tap(S, id, emit) {
    const f = kindOf(id, 'f'), { no, yes } = ops(emit);
    if (f) return S.st.board.k ? no(S.st.board.c < 1 ? '台の花を、先に切ろう' : '台の花を、先におけへ') : yes(() => (S.st.board = { k: f, c: 0 }));
    const c = C.custOf(S, id);
    return c?.sp ? { ok: true, special: c.id } : null;
  },
  // 水切り台の「戻す」ボタン: 仕入れをやめる
  undo(S, id, emit) {
    const { no, yes } = ops(emit);
    return id === 'board' && S.st.board.k ? yes(() => (S.st.board = { k: null, c: 0 })) : no();
  },
  // 束ねる台の花の帰る先。包む前だけ、あとに置いた花のバケツ
  home(S, src) { const s = S.st.slot[num(src, 'slot')]; return s?.f.length && !s.w ? 'f:' + s.f.at(-1) : null; },
  hold(S, dt, src, tgt, emit) {
    const b = S.st.board; if (src !== 'scis' || tgt !== 'board' || !b.k || b.c >= 1) return false;
    b.c = Math.min(1, b.c + dt / T.cut); if (b.c >= 1) emit('done', 'board'); return true;
  },
  holdSnd: 'crunch',
  carry(S, src) {
    const st = S.st, v = num(src, 'vat'), s = num(src, 'slot'), four = (k) => 'stems:' + Array(T.yield).fill(k).join('.');
    if (src === 'board') return four(st.board.k);
    if (v >= 0) return four(st.vat[v].k);
    if (s >= 0) return st.slot[s].w ? 'bouq:' + st.slot[s].f.join('.') : 'stem:' + st.slot[s].f.at(-1);
    return src.startsWith('f:') || src.startsWith('b:') ? look(src.slice(2)) : src;
  },
  view(S) {
    const st = S.st, v = [], mx = mixes(S), fl = shelfKinds(S), two = fl.length > 6;
    mx.forEach((k) => v.push({ id: 'b:' + k, k: `bshelf:${k}:${nB(S, k)}`, x: shelfX(S, k), z: PZ, src: nB(S, k) > 0, drop: [3.6 / mx.length, 0.6, 0.75], lz: 0.3, label: `${mx.length > 3 ? MIX[k].name.replace('ブーケ', '') : MIX[k].name} ${nB(S, k)}`, tag: st.b[k]?.hot > 0 && nB(S, k) ? '💧' : '' }));
    fl.forEach((k) => { const p = bucketAt(S, k); v.push({ id: 'f:' + k, k: `bucket:${k}:${n(S, k)}`, x: p.x, z: p.z, s: two ? 0.95 : 1.05, src: n(S, k) > 0, tap: true, drop: [p.w * 0.95, 0.7, 0.75], chip: 'fs', label: two ? SHORT[k] || FLOWERS[k].name : FLOWERS[k].name, lz: 0.3, tag: n(S, k) ? (st.f[k].hot > 0 ? '💧' : '') + n(S, k) : '' }); });
    const m = nVat(S), Z1 = 0.98, Z2 = 2.1;
    for (let i = 0; i < m; i++) { const a = st.vat[i], ok = a.k && a.t >= T.soak; v.push({ id: 'vat:' + i, k: 'tub', x: -2.0 + (i + 0.5) * (2.8 / m), z: Z1, s: m > 3 ? 0.95 : 1.1, src: ok, drop: [2.7 / m, 0.6, 0.85], in: a.k ? 'stems:' + Array(T.yield).fill(a.k).join('.') : null, inAt: [0, 0.03, 0], inS: 0.8, bar: a.k && !ok ? a.t / T.soak : null, tag: ok ? 'できた！' : '', lz: 0.42, label: a.k ? '' : i ? '' : '水揚げのおけ' }); }
    v.push({ id: 'paper', k: 'paper', x: 1.5, z: Z1 + 0.1, s: 0.9, src: true, label: '包み紙' });
    v.push({ id: 'board', k: 'cutb', x: -1.5, z: Z2, src: !!st.board.k && st.board.c >= 1, drop: [1.1, 0.6, 0.9], in: st.board.k ? `${st.board.c >= 1 ? 'lie' : 'lie0'}:${st.board.k}` : null, inAt: [0, 0.07, 0], bar: st.board.k && st.board.c < 1 ? st.board.c : null, tag: st.board.c >= 1 ? 'おけへ' : '', undo: st.board.k ? '戻す' : '', label: st.board.k ? '' : '水切り台', lz: 0.42 });
    v.push({ id: 'scis', k: 'scis', x: -0.68, z: Z2 + 0.12, src: true });
    for (let i = 0; i < nSlot(S); i++) {
      const s = st.slot[i], k = recipe(S, s.f), near = s.f.length && !k ? mx.find((x) => sub(s.f, MIX[x].mix)) : null;
      v.push({ id: 'slot:' + i, k: 'mat', x: slotX(S, i), z: Z2, src: s.f.length > 0, drop: [2.5 / nSlot(S), 0.7, 0.9], in: s.f.length ? (s.w ? 'bouq:' : 'stems:') + s.f.join('.') : null, inAt: [0, 0.03, 0], tag: near ? `${s.f.length}/${MIX[near].mix.length}` : k && !s.w ? '包もう' : '', rest: !s.w && s.f.length > 1 ? 'stems:' + s.f.slice(0, -1).join('.') : null, label: s.f.length ? '' : '束ねる台', lz: 0.42 });
    }
    return v;
  },
  // 次の一手（最初の案内・練習のお手本・自動プレイ）
  advise(S) {
    const st = S.st, cs = C.byUrgency(S), mx = mixes(S), ns = nSlot(S), nv = nVat(S), hand = !has(S, 'staff');
    const sp = cs.find((c) => c.sp); if (sp) return { tap: 'cust:' + sp.id };
    for (const c of cs) for (const k of left(c)) {
      const s = MIX[k] ? st.slot.findIndex((x) => x.w && recipe(S, x.f) === k) : -1;
      if (hand && (MIX[k] ? nB(S, k) : n(S, k)) > 0) return { from: (MIX[k] ? 'b:' : 'f:') + k, to: 'cust:' + c.id };
      if (s >= 0) return { from: 'slot:' + s, to: 'cust:' + c.id };
    }
    for (let i = 0; i < ns; i++) { const s = st.slot[i], k = recipe(S, s.f); if (s.w && nB(S, k) < T.shelf) return { from: 'slot:' + i, to: 'b:' + k }; if (k && !s.w && !has(S, 'wrap')) return { from: 'paper', to: 'slot:' + i }; }
    for (let i = 0; i < nv; i++) { const v = st.vat[i]; if (v.k && v.t >= T.soak && n(S, v.k) + T.yield <= T.cap) return { from: 'vat:' + i, to: 'f:' + v.k }; }
    if (st.board.k) { if (st.board.c < 1) return { from: 'scis', to: 'board', hold: true }; const i = st.vat.findIndex((v, i) => i < nv && !v.k); if (i >= 0) return { from: 'board', to: 'vat:' + i }; }
    // 見込み: 注文とこのあとのお客さん。ブーケは中身の花に直す
    const wantB = Object.fromEntries(mx.map((k) => [k, -nB(S, k)])), needF = Object.fromEntries(shelfKinds(S).map((k) => [k, -n(S, k)]));
    for (const v of st.vat) if (v.k) needF[v.k] -= T.yield;
    if (st.board.k) needF[st.board.k] -= T.yield;
    const add = (k) => (MIX[k] ? wantB[k]++ : needF[k]++), now = {};
    for (const c of cs) for (const k of left(c)) { add(k); if (!MIX[k]) now[k] = (now[k] || 0) + 1; }
    for (const c of S.next) for (const k of c.want) add(k);
    const goal = st.slot.map((s, i) => { if (i >= ns || !s.f.length) return null; const k = mx.filter((x) => sub(s.f, MIX[x].mix)).sort((a, b) => wantB[b] - wantB[a])[0]; wantB[k]--; return s.w ? null : k; });
    for (let i = 0; i < ns; i++) if (goal[i]) { const r = sub(st.slot[i].f, MIX[goal[i]].mix); for (const f of r) needF[f]++; const f = r.find((f) => n(S, f) > 0); if (f) return { from: 'f:' + f, to: 'slot:' + i }; }
    const late = C.lastOrder(S), e = st.slot.findIndex((s, i) => i < ns && !s.f.length), top = mx.slice().sort((a, b) => wantB[b] - wantB[a]);
    for (const k of top) if (wantB[k] > 0) { if (e >= 0 && MIX[k].mix.every((f) => n(S, f) - (now[f] || 0) >= MIX[k].mix.filter((x) => x === f).length)) return { from: 'f:' + MIX[k].mix[0], to: 'slot:' + e }; for (const f of MIX[k].mix) needF[f] += wantB[k]; }
    if (st.board.k) return null;
    for (const c of cs) for (const k of left(c)) for (const f of MIX[k] ? (nB(S, k) ? [] : MIX[k].mix) : [k]) if (needF[f] > 0) needF[f] += 3 * (1 - c.pat / c.patMax) + 1; // 待っている人の分を先に
    const pipe = (k) => n(S, k) + T.yield * st.vat.filter((v) => v.k === k).length;
    const f = Object.keys(needF).filter((k) => pipe(k) < 8).sort((a, b) => needF[b] - needF[a])[0];
    return f && needF[f] > (late || S.practice ? 0 : -2) ? { tap: 'f:' + f } : null;
  },
};
const look = (k) => (MIX[k] ? 'bouq:' + MIX[k].mix.join('.') : 'stem:' + k);
const left = (c) => { const l = [...(c.want || [])]; for (const x of [...c.got, ...c.coming]) { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); } return l; };
const back = (S, f) => { (S.st.f[f] ??= { n: 0, hot: 0 }).n++; }; // バケツへ戻す。みずみずしさは、バケツの花と同じ
function take(S, c, k) { const r = MIX[k] ? S.st.b[k] : S.st.f[k]; r.n--; if (r.hot > 0) c.hot++; }
function give(S, c, k, emit) {
  c.got.push(k);
  if (left(c).length || c.coming.length) return;
  for (const x of c.want) C.count(S, x);
  C.pay(S, c, emit, c.want.reduce((a, x) => a + MENU[x].price, 0), 0.4 + 0.6 * (c.hot / c.want.length), c.hot === c.want.length);
}
export const orderOf = (c) => ({ all: c.want, left: left(c), coming: c.coming });
export const orderIcon = look;

// ---------- 特注 ----------
// 花束を渡す。採点して、その場でお金をもらい、関わった知識を花図鑑に書きこむ
export function finish(S, c, B, emit) {
  const r = score(c.sp, B), yen = reward(c.sp, r.total), fresh = r.know.filter((k) => !S.know?.[k]);
  S.know = { ...S.know, ...Object.fromEntries(r.know.map((k) => [k, 1])) };
  const memo = { B, total: r.total, best: S.bestSp || 0, yen, thanks: thanks(c.sp, r) };
  C.count(S, 'custom'); S.bestSp = Math.max(S.bestSp || 0, r.total);
  C.payFlat(S, c, emit, yen, r.total >= 90 ? 'love' : r.total >= 50 ? 'happy' : 'meh', true, memo); // その場で束ねるので、いつもみずみずしい花
  return { ...r, yen, fresh };
}
// 今日は受けない: 損はしない
export function decline(c) { c.leave = 1.4; c.mood = ''; }
export const best = (S, c) => solve(c.sp, spFlowers(S));
// 花図鑑: まだ関わっていない知識は open: false（「？」で見せる）
export function guide(S) {
  const k = S.know || {};
  return {
    scenes: Object.entries(SCENES).map(([id, s]) => ({ id: 's:' + id, name: s.name, text: s.know, open: !!k['s:' + id] })),
    rules: Object.entries(KNOW).map(([id, [name, text]]) => ({ id, name, text, open: !!k[id] })),
    flowers: Object.entries(FLOWERS).map(([id, f]) => ({ id: 'f:' + id, f: id, name: f.name, text: f.say, own: have(S).includes(id), open: !!k['f:' + id] })),
  };
}
export { BASE };
export default D;
