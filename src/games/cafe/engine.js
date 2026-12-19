// ひだまりカフェ: ゲームの中身（DOM なしの純粋なロジック）
// S（セーブできる素のオブジェクト）を tick / tap / serve などが書き換える。
// 画面（Cafe.svelte）は S を $state にして表示するだけ。tools/cafe-bot.mjs から node でも動かせる。

export const SAVE_KEY = 'cafe-v1';

// ---------- メニュー ----------
export const MENU = {
  hot: { name: 'ホットコーヒー', price: 400 },
  iced: { name: 'アイスコーヒー', price: 450 },
  latte: { name: 'カフェラテ', price: 520 },
  ilatte: { name: 'アイスラテ', price: 560 },
  cake: { name: 'ケーキ', price: 480 },
  mocha: { name: 'カフェモカ', price: 620 },
};
export const ITEM_NAME = {
  ...Object.fromEntries(Object.entries(MENU).map(([k, v]) => [k, v.name])),
  shot: 'エスプレッソ', shotIce: 'エスプレッソ＋氷', shotChoco: 'エスプレッソ＋チョコ',
};
// 途中のカップ → 完成品の候補
const NEXT_OF = { shot: ['latte', 'ilatte', 'mocha'], shotIce: ['ilatte'], shotChoco: ['mocha'] };
const FINISHED = new Set(Object.keys(MENU));

// ---------- 時間などの数字 ----------
export const T = {
  grind: 2.5, grindYield: 2, grindCap: 4,
  kettle: 4.5, kettleCap: 3,
  bloom: 3, pour: 2.5, dripYield: 2,
  machine: 8, machineYield: 4,
  esp: 3.5, steam: 3.5,
  oven: 10, ovenYield: 4, caseCap: 8,
  hall: 1.6, barista: 2.6, dripStaff: 1,
  day: 300, // 8:00〜20:00 を何秒で回すか
};
const OPEN_MIN = 8 * 60, CLOSE_MIN = 20 * 60, LAST_ORDER = 19 * 60 + 30;

// ---------- お店を育てる（買い物リスト） ----------
// after: これを全部買うと棚に並ぶ / need: 追加の条件
export const SHOP = [
  { id: 'iced', icon: '🧊', cat: 'メニュー', name: 'アイスコーヒー', cost: 1000, after: [], need: (S) => S.served >= 3,
    desc: '先にサーバーへ氷を入れてからドリップ',
    how: ['サーバーをタップして 🧊 氷を入れる', 'そのままドリップするとアイスコーヒーに', '氷なしでドリップするとホット'] },
  { id: 'kettle', icon: '🔌', cat: '自動化', name: '電気ケトル', cost: 3000, after: ['iced'],
    desc: 'お湯がなくなると勝手に沸かしてくれる' },
  { id: 'tray2', icon: '🍽️', cat: '道具', name: 'トレイ', cost: 4000, after: ['iced'],
    desc: '一度に2つまで持てる' },
  { id: 'grinder', icon: '⚙️', cat: '自動化', name: '電動グラインダー', cost: 6000, after: ['kettle'],
    desc: '豆を自動で挽いて、粉を切らさない' },
  { id: 'espresso', icon: '☕', cat: 'メニュー', name: 'エスプレッソマシン', cost: 10000, after: ['grinder', 'tray2'],
    desc: 'エスプレッソとミルクの泡でカフェラテ',
    how: ['エスプレッソマシンで抽出 → タップしてカップを持つ', 'スチーマーでミルクを泡立てる', 'カップを持ったままスチーマーをタップでラテ'] },
  { id: 'seat3', icon: '🪑', cat: 'お店', name: 'カウンター席', cost: 8000, after: ['espresso'],
    desc: '3人まで並べる。お客さんが増える' },
  { id: 'machine', icon: '🤖', cat: '自動化', name: 'コーヒーマシン', cost: 14000, after: ['espresso'],
    desc: 'ボタン1つで4杯。ケトルとドリッパーはお役ごめん',
    how: ['粉があればボタン1つで4杯できる', 'アイスにするなら先にサーバーへ氷を'] },
  { id: 'ilatte', icon: '🥛', cat: 'メニュー', name: 'アイスラテ', cost: 12000, after: ['machine'],
    desc: 'エスプレッソ＋氷＋冷たいミルク',
    how: ['エスプレッソを持って 🧊 氷をタップ', 'そのまま 🥛 冷蔵庫をタップでアイスラテ'] },
  { id: 'steamer', icon: '♨️', cat: '自動化', name: 'オートスチーマー', cost: 15000, after: ['ilatte'],
    desc: 'ミルクの泡をいつも用意しておく' },
  { id: 'hall', icon: '🧑‍🍳', cat: 'スタッフ', name: 'ホール係', cost: 20000, after: ['steamer', 'seat3'],
    desc: 'サーバーのコーヒーとケーキをお客さんへ運ぶ',
    how: ['サーバーにあるコーヒーは勝手に運んでくれる', 'ラテはまだあなたの仕事'] },
  { id: 'cake', icon: '🍰', cat: 'メニュー', name: 'ケーキ', cost: 18000, after: ['hall'],
    desc: 'オーブンで焼いてショーケースに並べる',
    how: ['オーブンで焼くとショーケースに4つ並ぶ', 'ショーケースをタップして取る'] },
  { id: 'tray3', icon: '🍽️', cat: '道具', name: '大きなトレイ', cost: 15000, after: ['cake'],
    desc: '一度に3つまで持てる' },
  { id: 'autoEsp', icon: '⚡', cat: '自動化', name: '全自動エスプレッソ', cost: 24000, after: ['cake'],
    desc: 'エスプレッソを自動で抽出しておく' },
  { id: 'seat4', icon: '🪑', cat: 'お店', name: 'テーブル席', cost: 22000, after: ['tray3', 'autoEsp'],
    desc: '4人まで並べる。お客さんがもっと増える' },
  { id: 'dripStaff', icon: '🧑‍🔧', cat: 'スタッフ', name: 'ドリップ係', cost: 28000, after: ['autoEsp'],
    desc: '注文を見て氷を入れ、コーヒーマシンを回す' },
  { id: 'mocha', icon: '🍫', cat: 'メニュー', name: 'カフェモカ', cost: 26000, after: ['seat4'],
    desc: 'エスプレッソ＋チョコ＋ミルクの泡',
    how: ['エスプレッソを持って 🍫 チョコをタップ', 'そのままスチーマーをタップでモカ'] },
  { id: 'patissier', icon: '👩‍🍳', cat: 'スタッフ', name: 'パティシエ', cost: 32000, after: ['mocha'],
    desc: 'ケーキが減ったら焼いておく' },
  { id: 'esp2', icon: '☕', cat: '自動化', name: '2連エスプレッソ', cost: 34000, after: ['mocha'],
    desc: '一度に2ショット抽出できる' },
  { id: 'barista', icon: '🧑‍🎨', cat: 'スタッフ', name: 'バリスタ', cost: 60000, after: ['patissier', 'esp2', 'dripStaff'],
    desc: 'ラテもモカも、注文を見て作って運ぶ',
    how: ['これでお店はほとんど自動！', '内装を整えて売上をのばそう'] },
  { id: 'deco', icon: '🪴', cat: 'お店', name: '内装', cost: 10000, after: ['seat3'], max: 10, grow: 1.55,
    desc: '値段が少し上がり、お客さんが増える' },
];
const SHOP_BY = Object.fromEntries(SHOP.map((x) => [x.id, x]));
export const lv = (S, id) => S.own[id] || 0;
const has = (S, id) => lv(S, id) > 0;
export const priceOf = (S, it) => (it.max ? Math.round(it.cost * it.grow ** lv(S, it.id) / 100) * 100 : it.cost);
export function shopList(S) {
  return SHOP.filter((it) => (it.max ? lv(S, it.id) < it.max : !has(S, it.id)) &&
    it.after.every((a) => has(S, a)) && (!it.need || it.need(S)))
    .map((it) => ({ ...it, price: priceOf(S, it), lv: lv(S, it.id) }));
}
// 解放済みメニュー
export function menuOf(S) {
  const m = ['hot'];
  if (has(S, 'iced')) m.push('iced');
  if (has(S, 'espresso')) m.push('latte');
  if (has(S, 'ilatte')) m.push('ilatte');
  if (has(S, 'cake')) m.push('cake');
  if (has(S, 'mocha')) m.push('mocha');
  return m;
}
export const trayCap = (S) => (has(S, 'tray3') ? 3 : has(S, 'tray2') ? 2 : 1);
export const seats = (S) => (has(S, 'seat4') ? 4 : has(S, 'seat3') ? 3 : 2);

// ---------- 新しいゲーム ----------
export function newState() {
  return {
    v: 1, t: 0, day: 1, clock: OPEN_MIN, phase: 'open', // open / closed（その日の結果）
    coins: 0, rep: 0, served: 0, lost: 0, best: 0,
    servedBy: {}, own: {},
    hand: [],
    st: {
      grinder: { n: 0, busy: 0 },
      kettle: { w: 0, busy: 0 },
      dripper: { ph: 0, busy: 0 },
      server: { n: 0, kind: null, ice: false },
      machine: { busy: 0 },
      espresso: { shots: 0, busy: 0 },
      steamer: { foam: 0, busy: 0 },
      oven: { busy: 0 },
      case: { n: 0 },
    },
    staff: { hall: null, drip: null, barista: null }, // 作業中なら { t, job }
    cust: [], nextIn: 2, cid: 1,
    dayStats: { sales: 0, tips: 0, served: 0, lost: 0 },
    seenHow: {},
  };
}
// 古いセーブに足りない項目を補う
export function fixState(s) {
  const base = newState();
  for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
  for (const k of Object.keys(base.st)) s.st[k] = { ...base.st[k], ...(s.st[k] || {}) };
  s.staff = { ...base.staff, ...(s.staff || {}) };
  return s;
}

// ---------- お客さん ----------
const FACES = ['🧑‍💼', '👩‍🎓', '👴', '👵', '🧑‍🎨', '👨‍💻', '👩‍🦰', '🧔', '👱‍♀️', '🧑‍🔬', '👩‍🏫', '🧑‍🌾', '👨‍🍳', '🧕', '👲', '🧑‍🚀', '👮', '🧙'];
const hourOf = (S) => Math.floor(S.clock / 60);
function rushFactor(S) {
  const h = hourOf(S);
  if (h < 10) return 1.35; // 朝の通勤
  if (h < 12) return 0.85;
  if (h < 14) return 1.25; // お昼
  if (h < 17) return 0.9;
  if (h < 19) return 1.1;
  return 0.75;
}
const LEVEL_IDS = SHOP.filter((x) => !x.max).map((x) => x.id);
export function storeLevel(S) { return LEVEL_IDS.filter((id) => has(S, id)).length; }
function arrivalGap(S) {
  const base = 21 / (1 + 0.15 * storeLevel(S) + 0.07 * lv(S, 'deco'));
  return base / rushFactor(S) * (0.7 + Math.random() * 0.6);
}
function pickOrder(S) {
  const m = menuOf(S);
  const w = m.map((k, i) => (i === m.length - 1 && m.length > 1 ? 1.6 : 1)); // 新しいメニューは少し多め
  const one = () => { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < m.length; i++) { r -= w[i]; if (r <= 0) return m[i]; } return m[0]; };
  const cap = trayCap(S);
  let n = 1;
  if (cap >= 2 && S.served >= 8 && Math.random() < 0.12 + 0.05 * (seats(S) - 2)) n = 2;
  if (cap >= 3 && n === 2 && Math.random() < 0.2) n = 3;
  return Array.from({ length: n }, one).sort((a, b) => m.indexOf(a) - m.indexOf(b));
}
function addCustomer(S) {
  const order = pickOrder(S);
  const tut = S.served < 3;
  const pat = tut ? 240 : 62 + 26 * (order.length - 1);
  let slot = 0;
  while (S.cust.some((c) => c.slot === slot)) slot++;
  S.cust.push({ id: S.cid++, slot, face: FACES[Math.floor(Math.random() * FACES.length)], order, got: [], coming: [], pat, patMax: pat, leave: 0, mood: '' });
}
// まだ誰も持ってきていない注文
export function remaining(c) {
  const left = [...c.order];
  for (const x of [...c.got, ...c.coming]) { const i = left.indexOf(x); if (i >= 0) left.splice(i, 1); }
  return left;
}
const activeCust = (S) => S.cust.filter((c) => !c.leave && !c.gone);

// ---------- 1フレーム進める ----------
export function tick(S, dt, emit = () => {}) {
  if (S.phase !== 'open') return;
  S.t += dt;
  // 時計（チュートリアル中は止める）
  if (S.served >= 3 || S.day > 1) S.clock = Math.min(CLOSE_MIN, S.clock + dt * (CLOSE_MIN - OPEN_MIN) / T.day);
  const st = S.st;
  // 進行中の作業
  const run = (o, done) => { if (o.busy > 0) { o.busy -= dt; if (o.busy <= 0) { o.busy = 0; done(); } } };
  run(st.grinder, () => { st.grinder.n = Math.min(T.grindCap, st.grinder.n + T.grindYield); emit('done', 'grinder'); });
  run(st.kettle, () => { st.kettle.w = T.kettleCap; emit('done', 'kettle'); });
  run(st.dripper, () => {
    const d = st.dripper;
    d.ph++;
    if (d.ph >= 4) { d.ph = 0; brewInto(S, T.dripYield); emit('brew', 'dripper'); } else emit('done', 'dripper');
  });
  run(st.machine, () => { brewInto(S, T.machineYield); emit('brew', 'machine'); });
  run(st.espresso, () => { st.espresso.shots += has(S, 'esp2') ? 2 : 1; emit('done', 'espresso'); });
  run(st.steamer, () => { st.steamer.foam = 1; emit('done', 'steamer'); });
  run(st.oven, () => { st.case.n = Math.min(T.caseCap, st.case.n + T.ovenYield); emit('done', 'oven'); });

  // 自動化した機械
  if (has(S, 'kettle') && !has(S, 'machine') && !st.kettle.busy && st.kettle.w === 0) st.kettle.busy = T.kettle;
  if (has(S, 'grinder') && !st.grinder.busy && st.grinder.n < T.grindCap) st.grinder.busy = T.grind;
  if (has(S, 'autoEsp') && !st.espresso.busy && st.espresso.shots === 0 && st.grinder.n > 0) { st.grinder.n--; st.espresso.busy = T.esp; }
  if (has(S, 'steamer') && !st.steamer.busy && st.steamer.foam === 0) st.steamer.busy = T.steam;
  if (has(S, 'patissier') && !st.oven.busy && st.case.n <= T.caseCap - T.ovenYield) st.oven.busy = T.oven;
  staffTick(S, dt, emit);

  // お客さん
  for (const c of S.cust) {
    if (c.leave) { c.leave -= dt; if (c.leave <= 0) c.gone = true; continue; }
    c.pat -= dt;
    if (c.pat <= 0) {
      c.leave = 1.4; c.mood = 'angry'; c.coming = [];
      S.lost++; S.dayStats.lost++; S.rep = Math.max(0, S.rep - 1);
      emit('angry', c.id);
    }
  }
  if (S.cust.some((c) => c.gone)) S.cust = S.cust.filter((c) => !c.gone);
  if (S.clock < LAST_ORDER) {
    const tutLimit = S.served < 1 ? 1 : S.served < 3 ? 2 : seats(S);
    S.nextIn -= dt;
    if (S.nextIn <= 0) {
      if (S.cust.length < Math.min(seats(S), tutLimit)) { addCustomer(S); emit('arrive'); S.nextIn = S.served < 3 ? 6 : arrivalGap(S); }
      else S.nextIn = 1.5;
    }
  } else if (S.cust.length === 0) {
    // 閉店
    S.phase = 'closed'; S.clock = CLOSE_MIN;
    S.best = Math.max(S.best, S.dayStats.sales);
    emit('close');
  }
}
function brewInto(S, n) {
  const sv = S.st.server;
  sv.kind = sv.ice ? 'iced' : 'hot';
  sv.ice = false;
  sv.n += n;
}

// ---------- スタッフ ----------
function staffTick(S, dt, emit) {
  const st = S.st, F = S.staff;
  const byUrg = activeCust(S).sort((a, b) => a.pat - b.pat);
  // ホール係: サーバーのコーヒー・ケーキを運ぶ
  if (has(S, 'hall')) {
    if (F.hall) {
      F.hall.t -= dt;
      if (F.hall.t <= 0) { finishDelivery(S, F.hall.job, emit); F.hall = null; }
    } else {
      for (const c of byUrg) {
        const need = remaining(c);
        const k = need.find((x) => (x === st.server.kind && st.server.n > 0) || (x === 'cake' && st.case.n > 0));
        if (!k) continue;
        if (k === 'cake') st.case.n--; else { st.server.n--; if (!st.server.n) st.server.kind = null; }
        c.coming.push(k);
        F.hall = { t: T.hall, job: { cid: c.id, k } };
        break;
      }
    }
  }
  // ドリップ係: 注文を見て氷を入れ、マシンを回す
  if (has(S, 'dripStaff') && has(S, 'machine')) {
    if (F.drip) {
      F.drip.t -= dt;
      if (F.drip.t <= 0) {
        if (!st.machine.busy && st.server.n === 0 && st.grinder.n > 0) { st.server.ice = F.drip.job.ice; st.grinder.n--; st.machine.busy = T.machine; }
        F.drip = null;
      }
    } else if (!st.machine.busy && st.server.n === 0 && st.grinder.n > 0) {
      let hot = 0, iced = 0;
      for (const c of activeCust(S)) for (const x of remaining(c)) { if (x === 'hot') hot++; if (x === 'iced') iced++; }
      for (const x of S.hand) { if (x === 'hot') hot--; if (x === 'iced') iced--; }
      if (hot > 0 || iced > 0) F.drip = { t: T.dripStaff, job: { ice: iced > hot } };
    }
  }
  // バリスタ: ラテ類を作って運ぶ
  if (has(S, 'barista')) {
    if (F.barista) {
      F.barista.t -= dt;
      if (F.barista.t <= 0) { finishDelivery(S, F.barista.job, emit); F.barista = null; }
    } else {
      for (const c of byUrg) {
        const k = remaining(c).find((x) => ['latte', 'ilatte', 'mocha'].includes(x));
        if (!k || st.espresso.shots < 1) continue;
        const foam = k !== 'ilatte';
        if (foam && st.steamer.foam < 1) continue;
        st.espresso.shots--; if (foam) st.steamer.foam--;
        c.coming.push(k);
        F.barista = { t: T.barista, job: { cid: c.id, k } };
        break;
      }
    }
  }
}
function finishDelivery(S, job, emit) {
  const c = S.cust.find((x) => x.id === job.cid);
  if (c && !c.leave) {
    const i = c.coming.indexOf(job.k);
    if (i >= 0) c.coming.splice(i, 1);
    c.got.push(job.k);
    emit('staffServe', c.id);
    if (remaining(c).length === 0 && c.coming.length === 0) pay(S, c, emit);
  }
}

// ---------- プレイヤーの操作 ----------
export const STATION_IDS = ['grinder', 'kettle', 'dripper', 'machine', 'server', 'espresso', 'steamer', 'ice', 'fridge', 'choco', 'oven', 'case'];
export function stations(S) {
  const m = has(S, 'machine');
  return STATION_IDS.filter((id) => {
    switch (id) {
      case 'kettle': case 'dripper': return !m;
      case 'machine': return m;
      case 'espresso': case 'steamer': return has(S, 'espresso');
      case 'ice': case 'fridge': return has(S, 'ilatte');
      case 'choco': return has(S, 'mocha');
      case 'oven': case 'case': return has(S, 'cake');
      default: return true;
    }
  });
}
const room = (S) => S.hand.length < trayCap(S);
const brewing = (S) => S.st.dripper.ph >= 2 || (S.st.dripper.ph === 1 && S.st.dripper.busy > 0) || S.st.machine.busy > 0 || !!S.staff.drip;
// 手元の途中カップを変える（先頭から探す）
function transform(S, from, to) {
  const i = S.hand.indexOf(from);
  if (i < 0) return false;
  S.hand[i] = to;
  return true;
}

// 戻り値: { ok, msg }（msg は失敗・案内のトースト）
export function tap(S, id, emit = () => {}) {
  if (S.phase !== 'open') return { ok: false };
  const st = S.st;
  const no = (msg) => ({ ok: false, msg });
  const yes = (snd = 'tap') => { emit(snd, id); return { ok: true }; };
  switch (id) {
    case 'grinder': {
      const g = st.grinder;
      if (g.busy) return no('いま挽いているところ');
      if (g.n >= T.grindCap) return no('粉はもういっぱい');
      g.busy = T.grind; return yes('grind');
    }
    case 'kettle': {
      const k = st.kettle;
      if (k.busy) return no('いま沸かしているところ');
      if (k.w >= T.kettleCap) return no('お湯は沸いているよ');
      k.busy = T.kettle; return yes('kettle');
    }
    case 'dripper': {
      const d = st.dripper;
      if (d.busy) return no(d.ph === 1 ? 'じっくり蒸らし中…' : 'ゆっくり落ちているところ');
      if (d.ph === 0) {
        if (st.server.n > 0) return no('先にサーバーのコーヒーを出してね');
        if (st.grinder.n < 1) return no('粉がない！ グラインダーで豆を挽こう');
        st.grinder.n--; d.ph = 1; return yes('set');
      }
      if (st.kettle.w < 1) return no('お湯がない！ ケトルで沸かそう');
      st.kettle.w--; d.busy = d.ph === 1 ? T.bloom : T.pour;
      return yes('pour');
    }
    case 'machine': {
      const m = st.machine;
      if (m.busy) return no('いま抽出中');
      if (st.server.n > 0) return no('先にサーバーのコーヒーを出してね');
      if (st.grinder.n < 1) return no('粉がない！ グラインダーで豆を挽こう');
      st.grinder.n--; m.busy = T.machine; return yes('machine');
    }
    case 'server': {
      const sv = st.server;
      if (sv.n > 0) {
        if (!room(S)) return no('手がいっぱい');
        S.hand.push(sv.kind); sv.n--; if (!sv.n) sv.kind = null;
        return yes('pourCup');
      }
      if (!has(S, 'iced')) return no('ドリップするとここにコーヒーがたまるよ');
      if (brewing(S)) return no('抽出中は氷を入れられない');
      sv.ice = !sv.ice;
      return yes(sv.ice ? 'ice' : 'tap');
    }
    case 'espresso': {
      const e = st.espresso;
      if (e.shots > 0) {
        if (!room(S)) return no('手がいっぱい');
        S.hand.push('shot'); e.shots--; return yes('pourCup');
      }
      if (e.busy) return no('いま抽出中');
      if (st.grinder.n < 1) return no('粉がない！ グラインダーで豆を挽こう');
      st.grinder.n--; e.busy = T.esp; return yes('espresso');
    }
    case 'steamer': {
      const s = st.steamer;
      if (s.foam > 0) {
        if (transform(S, 'shot', 'latte') || transform(S, 'shotChoco', 'mocha')) { s.foam--; return yes('foam'); }
        return no(has(S, 'mocha') ? 'エスプレッソ（チョコ入りも）を持ってきてね' : 'エスプレッソを持ってきてね');
      }
      if (s.busy) return no('泡立て中…');
      s.busy = T.steam; return yes('steam');
    }
    case 'ice':
      if (transform(S, 'shot', 'shotIce')) return yes('ice');
      return no('エスプレッソを持ってくると氷を入れられる');
    case 'fridge':
      if (transform(S, 'shotIce', 'ilatte')) return yes('milk');
      return no('氷入りのエスプレッソに冷たいミルクを注ぐよ');
    case 'choco':
      if (transform(S, 'shot', 'shotChoco')) return yes('milk');
      return no('エスプレッソを持ってくるとチョコを入れられる');
    case 'oven': {
      if (st.oven.busy) return no('焼いているところ');
      if (st.case.n > T.caseCap - T.ovenYield) return no('ショーケースがいっぱい');
      st.oven.busy = T.oven; return yes('oven');
    }
    case 'case':
      if (st.case.n < 1) return no('ケーキがない！ オーブンで焼こう');
      if (!room(S)) return no('手がいっぱい');
      S.hand.push('cake'); st.case.n--; return yes('pourCup');
  }
  return no('');
}
// サーバーに残ったコーヒーを捨てる（ホットとアイスを切りかえたいとき）
export function dumpServer(S, emit = () => {}) {
  const sv = S.st.server;
  if (S.phase !== 'open' || !sv.n) return { ok: false };
  sv.n = 0; sv.kind = null; emit('trash'); return { ok: true };
}
export function trash(S, emit = () => {}) {
  if (!S.hand.length) return { ok: false };
  S.hand.pop(); emit('trash'); return { ok: true };
}
// お客さんに渡す（手元から合うものを全部）
export function serve(S, cid, emit = () => {}) {
  const c = S.cust.find((x) => x.id === cid);
  if (!c || c.leave) return { ok: false };
  let gave = 0;
  for (let i = 0; i < S.hand.length;) {
    const k = S.hand[i];
    if (remaining(c).includes(k)) { c.got.push(k); S.hand.splice(i, 1); gave++; } else i++;
  }
  if (!gave) {
    if (!S.hand.length) return { ok: false, msg: 'ご注文の品を作って持っていこう' };
    return { ok: false, msg: 'ご注文とちがうよ' };
  }
  emit('give', cid);
  if (remaining(c).length === 0 && c.coming.length === 0) pay(S, c, emit);
  return { ok: true };
}
function pay(S, c, emit) {
  const mult = 1 + 0.08 * lv(S, 'deco');
  const price = Math.round(c.order.reduce((a, k) => a + MENU[k].price, 0) * mult / 10) * 10;
  const ratio = Math.max(0, c.pat / c.patMax);
  const tip = Math.round(price * 0.3 * ratio / 10) * 10;
  S.coins += price + tip;
  S.served++; S.rep += ratio > 0.6 ? 2 : 1;
  for (const k of c.order) S.servedBy[k] = (S.servedBy[k] || 0) + 1;
  S.dayStats.sales += price + tip; S.dayStats.tips += tip; S.dayStats.served++;
  c.leave = 1.4; c.mood = ratio > 0.6 ? 'love' : 'happy'; c.paid = price + tip;
  emit('pay', { cid: c.id, amount: price + tip, tip });
}
export function buy(S, id, emit = () => {}) {
  const it = SHOP_BY[id];
  if (!it || !shopList(S).some((x) => x.id === id)) return { ok: false };
  const p = priceOf(S, it);
  if (S.coins < p) return { ok: false, msg: 'お金が足りない' };
  S.coins -= p;
  S.own[id] = lv(S, id) + 1;
  // コーヒーマシンを入れたら、ドリッパーの途中の粉は戻す
  if (id === 'machine' && S.st.dripper.ph > 0) { S.st.grinder.n = Math.min(T.grindCap, S.st.grinder.n + 1); S.st.dripper = { ph: 0, busy: 0 }; }
  emit('buy', id);
  return { ok: true, item: it };
}
export function nextDay(S) {
  if (S.phase !== 'closed') return;
  S.day++; S.clock = OPEN_MIN; S.phase = 'open'; S.nextIn = 2;
  S.dayStats = { sales: 0, tips: 0, served: 0, lost: 0 };
}
export const clockText = (S) => { const m = Math.floor(S.clock); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const dayProgress = (S) => (S.clock - OPEN_MIN) / (CLOSE_MIN - OPEN_MIN);
export const lastOrder = (S) => S.clock >= LAST_ORDER;

// ---------- 画面用: 各ステーションの見た目 ----------
// { name, status, prog(0..1|null), auto, ready（タップで取れるものがある）, need（いま押すと意味がある） }
export function view(S, id) {
  const st = S.st;
  const p = (o, total) => (o.busy > 0 ? 1 - o.busy / total : null);
  switch (id) {
    case 'grinder': { const g = st.grinder; return { name: 'グラインダー', status: g.busy ? '挽いています' : g.n ? `粉 ×${g.n}` : '豆を挽く', prog: p(g, T.grind), auto: has(S, 'grinder'), count: g.n, cap: T.grindCap }; }
    case 'kettle': { const k = st.kettle; return { name: 'ケトル', status: k.busy ? '沸かしています' : k.w ? `お湯 ${k.w}/${T.kettleCap}` : 'お湯を沸かす', prog: p(k, T.kettle), auto: has(S, 'kettle'), count: k.w, cap: T.kettleCap }; }
    case 'dripper': {
      const d = st.dripper;
      const lab = ['粉をセット', '蒸らす', 'お湯を注ぐ', 'お湯を注ぐ'][d.ph];
      const busyLab = d.ph === 1 ? '蒸らし中…' : '落ちています…';
      return { name: 'ハンドドリップ', status: d.busy ? busyLab : lab, prog: d.busy ? p(d, d.ph === 1 ? T.bloom : T.pour) : null, steps: d.ph, stepBusy: d.busy > 0 };
    }
    case 'machine': { const m = st.machine; return { name: 'コーヒーマシン', status: m.busy ? '抽出中…' : '4杯いれる', prog: p(m, T.machine), auto: has(S, 'dripStaff') }; }
    case 'server': {
      const sv = st.server;
      const status = sv.n ? `${sv.kind === 'iced' ? 'アイス' : 'ホット'} ×${sv.n}` : sv.ice ? '氷入り（アイス用）' : has(S, 'iced') ? '🧊 氷を入れる' : '空っぽ';
      return { name: 'サーバー', status, prog: null, ready: sv.n > 0, count: sv.n, kind: sv.kind, ice: sv.ice };
    }
    case 'espresso': { const e = st.espresso; return { name: 'エスプレッソ', status: e.shots ? `ショット ×${e.shots}` : e.busy ? '抽出中…' : '抽出する', prog: p(e, T.esp), auto: has(S, 'autoEsp'), ready: e.shots > 0, count: e.shots }; }
    case 'steamer': { const s = st.steamer; return { name: 'スチーマー', status: s.foam ? '泡ミルクOK' : s.busy ? '泡立て中…' : 'ミルクを泡立てる', prog: p(s, T.steam), auto: has(S, 'steamer'), ready: s.foam > 0, count: s.foam }; }
    case 'ice': return { name: '氷', status: 'エスプレッソに', prog: null };
    case 'fridge': return { name: '冷たいミルク', status: '氷入りに注ぐ', prog: null };
    case 'choco': return { name: 'チョコソース', status: 'エスプレッソに', prog: null };
    case 'oven': { const o = st.oven; return { name: 'オーブン', status: o.busy ? '焼いています' : 'ケーキを焼く', prog: p(o, T.oven), auto: has(S, 'patissier') }; }
    case 'case': { const c = st.case; return { name: 'ショーケース', status: c.n ? `ケーキ ×${c.n}` : '空っぽ', prog: null, ready: c.n > 0, count: c.n }; }
  }
  return { name: id, status: '' };
}

// ---------- 次にやるとよいこと（ヒントの光と、自動プレイの両方で使う） ----------
// 戻り値: { t: 'st', id } / { t: 'cust', cid } / { t: 'trash' } / null
export function advise(S) {
  if (S.phase !== 'open') return null;
  const st = S.st;
  const cs = activeCust(S).sort((a, b) => a.pat - b.pat);
  const hasRoom = room(S);
  // 1) 手元に渡せるものがある
  for (const k of S.hand) {
    if (!FINISHED.has(k)) continue;
    const c = cs.find((c) => remaining(c).includes(k));
    if (c) return { t: 'cust', cid: c.id };
  }
  // 必要なもの（手元にあるもので埋まる分は除く）
  const needs = [];
  for (const c of cs) for (const k of remaining(c)) needs.push(k);
  const want = [...needs];
  const take = (k) => { const i = want.indexOf(k); if (i >= 0) { want.splice(i, 1); return true; } return false; };
  const handUse = S.hand.map((k) => (FINISHED.has(k) ? take(k) : NEXT_OF[k].some((n) => take(n))));
  // 2) 途中のカップを仕上げる / 要らないものを捨てる
  for (let i = 0; i < S.hand.length; i++) {
    const k = S.hand[i];
    if (!handUse[i]) return { t: 'trash' };
    if (k === 'shotIce') return { t: 'st', id: 'fridge' };
    if (k === 'shot' || k === 'shotChoco') {
      const target = k === 'shotChoco' ? 'mocha' : ['latte', 'ilatte', 'mocha'].find((n) => needs.includes(n));
      if (target === 'ilatte') return { t: 'st', id: 'ice' };
      if (target === 'mocha' && k === 'shot') return { t: 'st', id: 'choco' };
      if (st.steamer.foam > 0) return { t: 'st', id: 'steamer' };
      if (!st.steamer.busy) return { t: 'st', id: 'steamer' };
    }
  }
  // サーバーにある分は「あとは注ぐだけ」
  let svLeft = st.server.n;
  const grind = () => (!st.grinder.busy && st.grinder.n < T.grindCap ? { t: 'st', id: 'grinder' } : null);
  for (const k of want) {
    let a = null;
    if (k === 'hot' || k === 'iced') {
      const sv = st.server;
      if (sv.n > 0 && sv.kind === k) { if (svLeft > 0) { svLeft--; if (hasRoom) a = { t: 'st', id: 'server' }; } }
      else if (sv.n > 0) {
        // 別の種類が残っている: 誰も要らないならカップに出して捨てる
        if (!want.includes(sv.kind) && !has(S, 'hall')) a = { t: 'dump' };
      } else if (!brewing(S) && !S.staff.drip) {
        if (sv.ice !== (k === 'iced') && st.dripper.ph <= 1) a = { t: 'st', id: 'server' };
        else if (has(S, 'machine')) a = !has(S, 'dripStaff') ? (st.grinder.n > 0 ? { t: 'st', id: 'machine' } : grind()) : null;
        else {
          const d = st.dripper;
          if (d.ph === 0) a = st.grinder.n > 0 ? { t: 'st', id: 'dripper' } : grind();
          else if (!d.busy) a = st.kettle.w > 0 ? { t: 'st', id: 'dripper' } : (!st.kettle.busy ? { t: 'st', id: 'kettle' } : null);
        }
      } else if (st.dripper.ph > 0 && !st.dripper.busy && !has(S, 'machine')) {
        a = st.kettle.w > 0 ? { t: 'st', id: 'dripper' } : (!st.kettle.busy ? { t: 'st', id: 'kettle' } : null);
      }
      if (has(S, 'hall') && sv.n > 0 && sv.kind === k) a = null; // ホール係に任せる
    } else if (k === 'latte' || k === 'ilatte' || k === 'mocha') {
      if (has(S, 'barista')) continue;
      const e = st.espresso;
      if (e.shots > 0 && hasRoom) a = { t: 'st', id: 'espresso' };
      else if (!e.busy && e.shots === 0) a = st.grinder.n > 0 ? { t: 'st', id: 'espresso' } : grind();
      if (!a && k !== 'ilatte' && st.steamer.foam === 0 && !st.steamer.busy) a = { t: 'st', id: 'steamer' };
    } else if (k === 'cake') {
      if (has(S, 'hall') && st.case.n > 0) continue;
      if (st.case.n > 0 && hasRoom) a = { t: 'st', id: 'case' };
      else if (!st.oven.busy && st.case.n === 0) a = { t: 'st', id: 'oven' };
    }
    if (a) return a;
  }
  // 手が空いたら下ごしらえ
  if (!has(S, 'grinder') && st.grinder.n < 2) { const g = grind(); if (g) return g; }
  if (!has(S, 'machine') && !has(S, 'kettle') && st.kettle.w === 0 && !st.kettle.busy) return { t: 'st', id: 'kettle' };
  return null;
}
