// カギが全部そろった時の、メイン台の動き（物理の側）。見た目は treasure.js、進め方は engine.js。
//
//   keys   カギが集まる。押し台を早回しで一番前まで出して、そこで止める
//   part   左のボーナスプッシャーが、上に載せた物ごと左へよけて、道をあける
//   rise   メイン台（押し台より手前）が、ボーナスプッシャーの高さまでせり上がる
//   fall   手前に傾き、載っているメダルとジュエルが滝になって落ちる。全部が本物で、落ちた分はいつもの払い出しになる
//   door   滝の奥の扉が開く
//   loot   財宝が出る。engine.js が loot を false にするまで続く
//   back   台が水平に戻って下りる
//   join   ボーナスプッシャーが戻り、押し台がまた動きだす
//
// せり上がる台は、ふだん切ってある動く当たり判定。使う間だけ、動かない床に重ねて持ち上げる。
import { C, rampPose } from './physics.js';

export const LIFT = 3.2, TILT = 0.56, PART = 1.1;      // せり上がる高さ / 傾き（ラジアン） / 左の台がよける幅
export const DECK_Z0 = 1.5;                            // せり上がる部分の奥の端。押し台がいちばん前に出た位置で、タワーの昇降口もここから
export const SHOW = { keys: 3.2, part: 0.9, rise: 2.4, door: 1.9, back: 2.6, join: 0.9 }; // 各場面の秒数
const FALL = { tip: 2.8, min: 4, max: 10 };            // 傾ききるまで / 滝のいちばん短い、長い秒数
const SPEED = 2.4;                                     // 台の上を滑る速さの上限。滝が長く続くよう、ゆっくりにする。速すぎると受け皿を飛びこえる
const clamp = (v) => Math.max(0, Math.min(1, v));
export const ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };

// bonusParts: 左の台を作っている動かない剛体
export function createCascade(RAPIER, sim, { info, bonusParts, hooks }) {
  const { world } = sim, W = C.halfW, E = C.stageEdge;
  Object.assign(sim, { lift: 0, tilt: 0, part: 0 });
  const body = () => world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, E));
  const parts = [];
  const block = (b, kind, hx, hy, hz, x, y, z, { q = null, friction = 0.1 } = {}) => {
    const d = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(friction).setRestitution(0.05).setEnabled(false);
    if (q) d.setRotation(q);
    const c = world.createCollider(d, b);
    info.set(c.handle, kind); parts.push(c);
    return c;
  };
  // deck は前の縁を軸に傾く。base は上がり下がりだけで、台の下へ物が入らないようにする前後の壁
  const deck = body(), base = body(), guard = body(), r = rampPose(), len = (E - DECK_Z0) / 2, more = 0.2;
  const floors = [
    block(deck, 'floor', W - 0.01, 0.1, len, 0, -0.1, -len, { friction: 0.6 }),
    // 坂の板は奥へのばして床に沈める。つなぎ目に端の面が出ていると、滑ってきたメダルが引っかかる
    block(deck, 'floor', W - 0.01, r.hy, r.hz + more, 0, r.y + more * Math.sin(r.angle), r.z - E - more * Math.cos(r.angle), { q: r.q, friction: 0.6 }),
  ];
  for (const s of [-1, 1]) block(deck, 'glass', 0.05, 1.6, len, s * (W + 0.05), 1.4, -len);
  block(base, 'wall', W, 1.7, 0.05, 0, -1.8, DECK_Z0 - E + 0.05);
  block(base, 'wall', W, 1.7, 0.05, 0, -1.8, -0.1);
  block(guard, 'glass', 8, 5, 0.1, 0, 2, 2.6); // 受け皿の手前。勢いのついた物を受け皿へ落とす
  const slippery = (on) => floors.forEach((c) => {
    c.setFriction(on ? 0.02 : 0.6);
    c.setFrictionCombineRule(on ? RAPIER.CoefficientCombineRule.Min : RAPIER.CoefficientCombineRule.Average);
  });

  const cas = sim.cascade = {
    phase: null, t: 0, tip: 0, door: 0,
    held: false,     // 押し台を一番前で止めている
    loot: false,     // 財宝がまだ出ている
    paused: false,
    fell: 0, left: 0, all: 0, // 滝で落ちたメダルの数 / 台の上に残っている物の数 / 傾ける前の数
    get active() { return !!cas.phase; },
  };
  const go = (phase) => { cas.phase = phase; cas.t = 0; hooks.cascade?.(phase); };
  const things = () => [...sim.coins, ...sim.balls];
  // 台の上での位置（台が下りている時の座標）。載っていなければ null
  function local(p) {
    const y = p.y - sim.lift, z = p.z - E, c = Math.cos(sim.tilt), s = Math.sin(sim.tilt);
    const o = { x: p.x, y: y * c + z * s, z: E - y * s + z * c };
    return p.z < E + 0.1 && o.z > DECK_Z0 - 0.3 && o.y > -0.05 && Math.abs(p.x) < W + 0.1 ? o : null;
  }
  // 保存用: 台が上がっている途中や、左の台がよけている途中でも、ふだんの位置に直す
  cas.home = (p) => {
    if (sim.lift > 0) { const o = local(p); if (o) return o; }
    return sim.part > 0 && p.x < -W && p.y > C.bonus.y - 0.3 ? { x: p.x + sim.part, y: p.y, z: p.z } : p;
  };
  cas.start = () => {
    if (cas.phase) return false;
    Object.assign(cas, { tip: 0, door: 0, held: false, loot: true, fell: 0, left: 0 });
    go('keys');
    return true;
  };

  function movePart(k) {
    const x = PART * k, d = sim.part - x;
    if (!d) return;
    const B = C.bonus, on = B.edge - sim.part + 0.1;
    sim.part = x;
    for (const b of bonusParts) { const p = b.translation(); b.setTranslation({ x: p.x + d, y: p.y, z: p.z }, true); }
    for (const o of things()) {
      const p = o.body.translation();
      if (p.y > B.y - 0.3 && p.x < on && Math.abs(p.z - B.z) < B.halfZ + 0.2) o.body.setTranslation({ x: p.x + d, y: p.y, z: p.z }, true);
    }
  }
  function enable(on) {
    parts.forEach((c) => c.setEnabled(on));
    slippery(false);
    for (const o of things()) {
      const p = o.body.translation();
      // 昇降口や横穴のすき間に沈みかけた物は、床の上へ戻す
      if (on && p.y < 0.06 && p.y > -0.6 && p.z > DECK_Z0 && p.z < E) o.body.setTranslation({ x: Math.max(0.5 - W, Math.min(W - 0.5, p.x)), y: 0.1, z: p.z }, true);
      else o.body.wakeUp();
    }
  }
  let look = 0;
  function slide(dt) {
    const all = things();
    for (const o of all) {
      const v = o.body.linvel(), s = Math.hypot(v.y, v.z);
      if (s < SPEED || v.z <= 0) continue;
      const p = o.body.translation();
      if (p.z < DECK_Z0 || p.z > E || p.y < sim.lift - 0.2) continue;
      o.body.setLinvel({ x: v.x, y: (v.y * SPEED) / s, z: (v.z * SPEED) / s }, true);
    }
    if ((look -= dt) > 0) return;
    look = 0.1; cas.left = 0;
    for (const o of all) { if (local(o.body.translation())) { cas.left++; o.body.wakeUp(); } }
  }

  cas.update = (dt) => {
    // 押し台、バー、チャッカーは台の時計（sim.t）で動く。止めておく間は、進んだ分を戻す
    if (cas.held) sim.t -= dt;
    if (!cas.phase || cas.paused) return;
    cas.t += dt;
    // 押し台: 早回しで一番前まで出してから止める
    if (!cas.held) {
      const turn = (t) => { const u = t / C.pusherT - 0.25; return u - Math.floor(u); };
      const was = turn(sim.t - dt), now = turn(sim.t + dt);
      sim.t += dt;
      if (now < was) { sim.t -= now * C.pusherT; cas.held = true; }
    }
    const { phase, t } = cas, k = clamp(t / (SHOW[phase] ?? 1));
    if (phase === 'keys') { if (k === 1 && cas.held && sim.plug === 1) go('part'); }
    else if (phase === 'part') { movePart(ease(k)); if (k === 1) { enable(true); go('rise'); } }
    else if (phase === 'rise') { sim.lift = LIFT * ease(k); if (k === 1) { slippery(true); cas.all = things().filter((o) => local(o.body.translation())).length; go('fall'); } }
    else if (phase === 'fall') {
      // はじめはゆっくり傾け、最後にもう少し傾けて残りを落とす
      cas.tip = ease((t - 0.3) / FALL.tip) + ease((t - 5) / 2) * 0.2;
      slide(dt);
      if (t > FALL.min && (cas.left <= cas.all * 0.15 || t > FALL.max)) go('door');
    } else if (phase === 'door') { cas.door = ease((t - 0.5) / (SHOW.door - 0.5)); slide(dt); if (k === 1) go('loot'); }
    else if (phase === 'loot') { slide(dt); if (!cas.loot) { cas.from = cas.tip; slippery(false); go('back'); } }
    else if (phase === 'back') {
      cas.door = 1 - ease(k * 2.5);
      cas.tip = cas.from * (1 - ease(k * 2)); sim.lift = LIFT * (1 - ease(k * 1.6 - 0.6));
      if (k === 1) { enable(false); go('join'); }
    } else if (phase === 'join') {
      movePart(1 - ease(k));
      if (k === 1) { cas.held = false; go(null); }
    }
    sim.tilt = TILT * cas.tip;
    deck.setNextKinematicTranslation({ x: 0, y: sim.lift, z: E });
    deck.setNextKinematicRotation({ x: Math.sin(sim.tilt / 2), y: 0, z: 0, w: Math.cos(sim.tilt / 2) });
    base.setNextKinematicTranslation({ x: 0, y: sim.lift, z: E });
  };
  return cas;
}
