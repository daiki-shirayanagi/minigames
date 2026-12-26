// メニューごとの作り方（いまのお店の設備に合わせた手順）
// 各手順の a は、画面の上で指が見せる操作: [どこから, どこへ, 持ったまま?]。1つだけなら、そこを指すだけ
import * as G from './engine.js';
const { has, srvIds } = G;

// 戻り値: [{ i: 絵文字, t: 説明, a: [from, to?, hold?] | null }]
export function recipe(S, k) {
  const hall = has(S, 'hall');
  const D = '受け渡し台';
  const v0 = 'slot:0', v1 = 'slot:1'; // 器を置く場所（1つ目・2つ目）
  const sv = has(S, 'machine') ? srvIds(S)[0] : 'server';
  const grind = has(S, 'grinder') ? null : { i: '🫘', t: '豆をグラインダーへ入れると、粉ができる', a: ['beans', 'grinder'] };
  const serve = (from) => hall
    ? { i: '🙋', t: 'できあがったら、ホール係がお客さんへ運んでくれる', a: null }
    : { i: '🙋', t: 'できあがったら、お客さんへドラッグして渡す', a: [from, 'seat'] };
  // サーバーにコーヒーを用意するまで
  const coffee = () => {
    if (has(S, 'machine')) {
      if (has(S, 'dripStaff')) return [{ i: '🧑‍🍳', t: 'サーバーのコーヒーは、ドリップ係がいつも用意してくれる', a: [sv] }];
      return [grind, { i: '🫙', t: '空のサーバーをコーヒーマシンにセットしておく（ほかのサーバーと入れかえもできる）', a: [sv] }, { i: '🤖', t: '粉をコーヒーマシンへ入れると、サーバーにコーヒーができる', a: ['dose', 'machine'] }];
    }
    return [
      grind,
      { i: '📄', t: 'ペーパーをドリッパーへ入れる', a: ['paper', 'dripper'] },
      { i: '🫘', t: '挽いた粉をドリッパーへ入れる', a: ['dose', 'dripper'] },
      { i: '⬇️', t: 'ドリッパーをサーバーの上へ乗せる', a: ['dripper', 'server'] },
      { i: '🫖', t: 'ケトルを持ってドリッパーの上で持っていると、お湯が注がれる。少しだけ注いで蒸らす', a: ['kettle', 'dripper', true] },
      { i: '⏳', t: 'ふくらんだら、もう一度ケトルでたっぷり注ぐ。ぽたぽた落ちるとサーバーにコーヒー', a: ['kettle', 'dripper', true] },
      { i: '↩️', t: 'ドリッパーを置き台へどける', a: ['dripper', 'stand'] },
    ];
  };
  const shot = () => has(S, 'autoEsp')
    ? [{ i: '⚡', t: 'エスプレッソは、全自動のマシンがいつも抽出しておいてくれる', a: ['espresso'] }]
    : [grind, { i: '☕', t: '粉をエスプレッソマシンへ入れる', a: ['dose', 'espresso'] }, { i: '☕', t: 'カップもエスプレッソマシンへ入れると、抽出がはじまる', a: ['cups', 'espresso'] }];
  const foam = has(S, 'steamer')
    ? { i: '♨️', t: '泡ミルクは、オートスチーマーがいつも用意してくれる', a: ['pitcher'] }
    : { i: '♨️', t: 'ミルクをスチームノズルへ入れると、泡ミルクができる', a: ['milk', 'wand'] };
  const out = (to) => ({ i: '➡️', t: `できたエスプレッソを${D}へ出す`, a: ['shotOut', to] });
  const glass = (to) => [{ i: '🥛', t: `グラスを${D}に置く（タップでも置ける）`, a: ['glasses', to] }, { i: '🧊', t: '氷をグラスへ入れる', a: ['ice', to] }];
  const milkIce = (to) => ({ i: '🥛', t: 'ミルクを、そのまま（泡立てずに）氷のグラスへ', a: ['milk', to] });
  const steps = {
    hot: [...coffee(), { i: '☕', t: `カップを${D}に置く（タップでも置ける）`, a: ['cups', v0] }, { i: '🫗', t: 'サーバーをカップの上で持っていると、コーヒーが注がれる', a: [sv, v0, true] }, serve(v0)],
    iced: [...coffee(), ...glass(v0), { i: '🫗', t: 'サーバーを氷のグラスの上で持っていると、コーヒーが注がれる', a: [sv, v0, true] }, serve(v0)],
    shot: [...shot(), out(v0), serve(v0)],
    latte: [{ i: '☕', t: `空のカップを${D}に置く（タップでも置ける）`, a: ['cups', v0] }, ...shot(), { i: '➡️', t: 'できたエスプレッソを、空のカップへ入れる', a: ['shotOut', v0] }, foam, { i: '🥛', t: '泡ミルクを入れるとカプチーノ', a: ['pitcher', v0] }, serve(v0)],
    mocha: [{ i: '☕', t: `空のカップを${D}に置く（タップでも置ける）`, a: ['cups', v0] }, { i: '🍫', t: '空のカップにチョコを入れる', a: ['choco', v0] }, ...shot(), { i: '➡️', t: 'できたエスプレッソを、チョコのカップへ入れる', a: ['shotOut', v0] }, foam, { i: '🥛', t: '泡ミルクを入れるとカフェモカ', a: ['pitcher', v0] }, serve(v0)],
    ilatte: [...glass(v0), milkIce(v0), ...shot(), { i: '➡️', t: 'できたエスプレッソを、ミルクの入ったグラスへ入れるとアイスラテ', a: ['shotOut', v0] }, serve(v0)],
    imocha: [...shot(), out(v1), { i: '🍫', t: 'チョコをエスプレッソへ入れる', a: ['choco', v1] }, ...glass(v0), milkIce(v0), { i: '➡️', t: 'チョコ入りエスプレッソを、ミルクの入ったグラスへ入れるとアイスモカ', a: [v1, v0] }, serve(v0)],
    cake: [
      has(S, 'patissier') ? { i: '🧑‍🍳', t: 'ケーキは、パティシエがショーケースに並べてくれる', a: ['case'] } : { i: '🥚', t: '生地をオーブンへ入れると、ケーキが焼けてショーケースに並ぶ', a: ['dough', 'oven'] },
      hall ? { i: '🙋', t: 'ショーケースのケーキを受け渡し台へ置くと、ホール係が運ぶ', a: ['case', 'slot:0'] } : { i: '🙋', t: 'ショーケースから、お客さんへドラッグして渡す', a: ['case', 'seat'] },
    ],
    toast: [{ i: '🍞', t: `パン屋から届いたパンを、トースターへ入れる${G.toastN(S) > 1 ? `（1回で${G.toastN(S)}枚まで焼ける）` : ''}`, a: ['bread', 'toaster'] }, { i: '🙋', t: '焼けたら、トースターからお客さんへドラッグ', a: ['toaster', 'seat'] }],
    sand: [{ i: '🍞', t: `パンを${D}へ置く`, a: ['bread', v0] }, { i: '🥬', t: '八百屋の野菜をのせるとサンドイッチ', a: ['veg', v0] }, serve(v0)],
  }[k];
  return (steps || []).filter(Boolean);
}
// 順番の決まりなど、ひとこと
export const NOTE = {
  iced: '熱いコーヒーを、氷のグラスに注ぐとアイスコーヒー',
  latte: 'カップ → エスプレッソ → 泡ミルク の順番で',
  ilatte: '氷 → ミルク → エスプレッソ の順番でしか作れない',
  imocha: 'エスプレッソにチョコを入れておいて、氷 → ミルク → チョコ入りエスプレッソ の順番で',
  mocha: 'カップ → チョコ → エスプレッソ → 泡ミルク の順番で',
};

// 作り方を見せる用のお店: いまのお店の設備で、手順 n の手前まで進めた状態（本物の状態は変えない）
export function demoState(S, k, n, look) {
  const D = JSON.parse(JSON.stringify(S));
  const base = G.newState();
  D.st = base.st; D.slots = []; D.fresh = []; D.fly = []; D.staff = base.staff;
  D.phase = 'open'; D.nextIn = 1e9; D.peak = null;
  G.fixState(D);
  D.cust = [{ id: 9999, slot: 0, look, order: [k], got: [], coming: [], pat: 1e9, patMax: 1e9, leave: 0, mood: '' }];
  const busy = () => { const st = D.st, d = st.dripper; return st.grinder.busy || st.espresso.busy || st.pitcher.busy || st.pitcher2?.busy || st.oven.busy || st.toaster.busy || G.machIds(D).some((m) => st[m].busy) || d.step === 'bloom' || d.step === 'drip'; };
  const settle = () => { for (let i = 0; i < 60; i++) { G.tick(D, 0.25); if (i > 3 && !busy()) break; } };
  settle();
  const steps = recipe(S, k);
  for (let j = 0; j < Math.min(n, steps.length); j++) {
    const a = steps[j].a;
    if (a && a[1]) {
      const to = a[1] === 'seat' ? 'cust:9999' : a[1];
      if (a[2] && a[0] === 'kettle') { for (let i = 0; i < 200; i++) if (!G.pour(D, 0.05).ok) break; }
      else if (a[2]) { for (let i = 0; i < 100; i++) if (G.pourCup(D, 0.05, +to.slice(5), undefined, a[0]).done) break; }
      else G.drop(D, a[0], to);
    }
    settle();
  }
  return D;
}
