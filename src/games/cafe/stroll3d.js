// 徘徊モード: 店長が通りを歩く。タップした所へ歩き、人の前では話し、店の前では立ち止まる。カメラは店長の後ろから追う
// 角度 h は、(sin h, cos h) の向き。通りの奥（-z）は h = π
import { THREE, setMood } from './scene3d.js';
import { CAST } from './people.js';

const SPEED = 2.1, SIDE = 1.95, BACK = 3.1, EYE = 2.05; // 歩く速さ / 歩ける横幅 / カメラまでの距離と高さ
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); // a から b への、近いほうの回り方
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createStroll({ cam, stand, near, far, shopAt }) { // near / far: 歩ける z の端、shopAt(id): { x, z, s }
  const p = { x: 0, z: 0, h: Math.PI }, wantP = new THREE.Vector3(), wantT = new THREE.Vector3(), v = new THREE.Vector3();
  let me = null, on = false, yaw = Math.PI, yawTo = null, goal = null, chat = null, told = null, side = 0, mouth = 0, myMood = 'ok', walk = 0, stall = 0, folk = [], t = 0;
  const keys = { turn: 0, go: 0 }, cb = { meet: null, shop: null };
  const find = (id) => folk.find((f) => f.id === id);
  const set = (g) => { goal = g; stall = 0; yawTo = null; };

  function begin(id) {
    const s = id && shopAt(id);
    p.x = s ? -s.s * 0.35 : 0; p.z = s ? clamp(s.z + 1.3, far, near) : near; p.h = yaw = s ? Math.PI - s.s * 0.35 : Math.PI;
    goal = yawTo = chat = null; keys.turn = keys.go = 0; on = true;
    me ||= stand({ ...CAST.me.look, plain: true });
  }
  function end() { on = false; goal = chat = null; if (me) me.g.visible = false; }
  // hit: 通りのどこをタップしたか { who } | { shop } | { x, z }
  function go(hit) {
    if (!on || chat || !hit) return;
    if (hit.who) set({ who: hit.who });
    else if (hit.shop) { const s = shopAt(hit.shop); set({ shop: hit.shop, x: s.s * 0.8, z: s.z + 0.2 }); } else set({ x: clamp(hit.x, -SIDE, SIDE), z: clamp(hit.z, far, near) });
  }
  function look(rad) { if (!chat) { yaw += rad; yawTo = null; if (goal) goal.free = true; } } // 見まわしているあいだは、カメラを進む向きへ戻さない
  function talk(id) { if (chat) told = chat; chat = id; goal = null; side = 0; }

  function step(dt, list, time) { // 店長を動かす。list: 通りにいる人 [{ id, o: { P, g } }]
    folk = list; t = time; if (!on) return;
    let mx = 0, mz = 0;
    if (chat) { // 相手のほうを向く。近すぎたら、少し下がる
      const f = find(chat);
      if (f) {
        const dx = p.x - f.o.g.position.x, dz = p.z - f.o.g.position.z, d = Math.hypot(dx, dz) || 0.01, w = Math.max(0, 1.05 - d) * Math.min(1, dt * 6);
        p.h += turn(p.h, Math.atan2(-dx, -dz)) * (1 - Math.exp(-dt * 8)); p.x = clamp(p.x + (dx / d) * w, -SIDE, SIDE); p.z = clamp(p.z + (dz / d) * w, far, near);
      }
    } else {
      if (keys.turn || keys.go) { goal = null; yaw -= keys.turn * dt * 2; yawTo = null; mx = Math.sin(yaw) * keys.go; mz = Math.cos(yaw) * keys.go; }
      if (goal?.who) { const f = find(goal.who); if (f) { goal.x = f.o.g.position.x; goal.z = f.o.g.position.z; } else goal = null; }
      if (goal) {
        const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz);
        if (d < (goal.who ? 1.05 : 0.08) || stall > 0.7) arrive(d); else { const k = Math.min(1, d / (SPEED * dt)); mx = (dx / d) * k; mz = (dz / d) * k; }
      }
    }
    const x0 = p.x, z0 = p.z, moving = !!(mx || mz);
    if (moving) {
      p.x += mx * SPEED * dt; p.z += mz * SPEED * dt;
      for (const f of folk) { // 人にはぶつからず、よけて通る
        const q = f.o.g.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 0.01;
        if (d < 0.5 && f.id !== goal?.who) { const w = (0.5 - d) / d, side = mz * dx - mx * dz < 0 ? -1 : 1; p.x += (dx - dz * side) * w; p.z += (dz + dx * side) * w; }
      }
      p.x = clamp(p.x, -SIDE, SIDE); p.z = clamp(p.z, far, near);
      p.h += turn(p.h, Math.atan2(mx, mz)) * (1 - Math.exp(-dt * 10));
      stall = Math.hypot(p.x - x0, p.z - z0) < SPEED * dt * 0.25 ? stall + dt : 0; walk += dt * 9;
      if (goal && !goal.free) yaw += turn(yaw, Math.atan2(mx, mz)) * (1 - Math.exp(-dt * 1.5));
    } else if (yawTo != null) { yaw += turn(yaw, yawTo) * (1 - Math.exp(-dt * 3)); p.h += turn(p.h, yawTo) * (1 - Math.exp(-dt * 8)); }
    me.g.position.set(p.x, moving ? Math.abs(Math.sin(walk)) * 0.04 : 0, p.z); me.g.rotation.y = p.h;
    me.P.step = moving ? walk : null; setMood(me.P, chat ? myMood : 'ok', t, 3);
    if (chat && mouth < 0) me.P.mouth.scale.y *= 1 + 0.9 * Math.sin(t * 17);
  }
  function arrive(d) {
    const g = goal; goal = null; stall = 0;
    if (g.who) { if (d < 2) cb.meet?.(g.who); } else if (g.shop) { yawTo = shopAt(g.shop).s * Math.PI / 2; cb.shop?.(g.shop); }
  }
  // カメラの行き先。話しているあいだは、店長の肩ごしに相手を見る
  function camera() {
    const f = chat && find(chat);
    if (f) {
      const q = f.o.g.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      // 左右の肩ごしのうち、店長と相手がよく離れて見えるほう
      const at = (k) => wantP.set(clamp(p.x - ux * 1.1 + uz * 0.85 * k, -2.1, 2.1), 1.5, p.z - uz * 1.1 - ux * 0.85 * k);
      const gap = (k) => { at(k); return Math.abs(turn(Math.atan2(p.x - wantP.x, p.z - wantP.z), Math.atan2(q.x - wantP.x, q.z - wantP.z))); };
      side ||= gap(1) - gap(-1) + (Math.abs(p.x - uz) - Math.abs(p.x + uz)) * 0.05 >= 0 ? 1 : -1; at(side); // 差がなければ、通りのまん中のほう。話のあいだは変えない
      wantT.set(q.x - ux * 0.2, 0.92, q.z - uz * 0.2);
    } else {
      const sx = Math.sin(yaw), sz = Math.cos(yaw);
      wantP.set(clamp(p.x - sx * BACK, -2.15, 2.15), EYE, p.z - sz * BACK); wantT.set(p.x + sx * 1.6, 1.15, p.z + sz * 1.6);
    }
    return [wantP, wantT];
  }
  const ready = (o) => o.P.bones || t - o.born > 5; // 体のモデルを読み込むまでは出さない（読めないときは、簡単な形で出す）
  // カメラのすぐ前に来た人は、消して見せない
  function hide() {
    const c = cam.position, flat = (g) => Math.hypot(g.position.x - c.x, g.position.z - c.z);
    if (me) me.g.visible = on && ready(me) && flat(me.g) > (chat ? 0.75 : 1.2);
    if (on) for (const f of folk) f.o.g.visible = f.id === chat || (ready(f.o) && flat(f.o.g) > (chat ? 1.5 : 1.7));
  }
  // 声をかけてくる人（いちばん近い人）。頭の上の、画面の中の位置も
  function caller(W, H) {
    if (!on || chat || goal?.who) return null;
    let best = null, bd = 3;
    for (const f of folk) {
      const d = Math.hypot(f.o.g.position.x - p.x, f.o.g.position.z - p.z);
      if (f.id === told) { if (d < 3.5) continue; told = null; } // 話したばかりの人は、いちどはなれるまで声をかけない
      if (f.o.g.visible && d < bd) { bd = d; best = f; }
    }
    if (!best) return null;
    v.copy(best.o.g.position).setY(1.62).project(cam);
    return v.z > 1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.96 ? null : { id: best.id, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
  }
  // 話している相手の口を動かす（表情を決めたあとに呼ぶ）
  function lips() { const P = chat && mouth > 0 && find(chat)?.o.P; if (P) P.mouth.scale.y *= 1 + 0.9 * Math.sin(t * 17); }
  const api = {
    p, keys, cb, lips, mood: 'happy', begin, end, go, look, talk, step, camera, hide, caller,
    // 会話の1行: 店長のことばか、表情、いま文字が出ている途中か
    say(isMe, mood, talking) { mouth = talking ? (isMe ? -1 : 1) : 0; if (isMe) myMood = mood; else { api.mood = mood; myMood = 'ok'; } },
    holds: (id) => on && (chat === id || goal?.who === id), // 店長が話しに来るので、待っている人
    away: (id) => { const s = shopAt(id); return !!goal || !!chat || Math.hypot(p.x - s.s * 0.8, p.z - s.z - 0.2) > 1; },
    get on() { return on; }, get chat() { return chat; },
  };
  return api;
}
