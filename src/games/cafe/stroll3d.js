// 徘徊モード: 店長が通りを歩く。上下のスワイプ（ホイール・矢印キー）で前後に歩き、左右のスワイプで向きを変える。
// 酔わないように、カメラは指の動きにだけ合わせて動かす（勝手に回さない・ゆらさない）。大きく移る所は street3d.js で場面を切りかえる
// 角度 h は、(sin h, cos h) の向き。通りの奥（-z）は h = π
import { THREE, setMood } from './scene3d.js';
import { CAST } from './people.js';

const SPEED = 2.1, FAST = 4, SIDE = 1.95, BACK = 3.1, EYE = 2.05, REACH = 3.2; // 歩く速さ（キー・スワイプの上限） / 歩ける横幅 / カメラまでの距離と高さ / 話せる近さ
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); // a から b への、近いほうの回り方
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createStroll({ cam, stand, near, far, shopAt }) { // near / far: 歩ける z の端、shopAt(id): { x, z, s }
  const p = { x: 0, z: 0, h: Math.PI }, wantP = new THREE.Vector3(), wantT = new THREE.Vector3(), v = new THREE.Vector3();
  let me = null, on = false, yaw = Math.PI, rest = 0, camX = 0, chat = null, told = null, side = 0, mouth = 0, myMood = 'ok', walk = 0, folk = [], t = 0;
  const keys = { turn: 0, go: 0 }, cb = { meet: null, shop: null, far: null };
  const find = (id) => folk.find((f) => f.id === id);

  function begin(id) {
    const s = id && shopAt(id);
    p.x = camX = 0; p.z = s ? clamp(s.z + 1.3, far, near) : near; p.h = yaw = Math.PI;
    rest = 0; chat = null; keys.turn = keys.go = 0; on = true;
    me ||= stand({ ...CAST.me.look, plain: true });
  }
  function end() { on = false; chat = null; if (me) me.g.visible = false; }
  // hit: 何をタップしたか { who } | { shop } | { x, z }。タップでは歩かない
  function tap(hit) {
    if (!on || chat || !hit) return;
    const f = hit.who && find(hit.who);
    if (f) { if (Math.hypot(f.o.g.position.x - p.x, f.o.g.position.z - p.z) < REACH) cb.meet?.(f.id); else cb.far?.(); } else if (hit.shop) cb.shop?.(hit.shop);
  }
  const look = (rad) => { if (!chat) yaw += rad; };
  const walkBy = (m) => { if (!chat) rest = clamp(rest + m, -2.5, 2.5); }; // 向いているほうへ m だけ歩く（マイナスは手前へ）
  const halt = () => { rest = 0; };
  function talk(id) { // 話しはじめ・おわり（null）。相手のそばに立つ
    if (chat) told = chat;
    chat = id; rest = 0; side = 0;
    const f = id && find(id); if (!f) return;
    const q = f.o.g.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 0.01;
    p.x = camX = clamp(q.x + (dx / d) * 1.05, -SIDE, SIDE); p.z = clamp(q.z + (dz / d) * 1.05, far, near); p.h = Math.atan2(-dx, -dz);
  }

  function step(dt, list, time) { // 店長を動かす。list: 通りにいる人 [{ id, o: { P, g } }]
    folk = list; t = time; if (!on) return;
    let go = 0; // このコマで歩く長さ
    if (!chat) {
      if (keys.turn || keys.go) { yaw -= keys.turn * dt * 1.6; if (keys.go) rest = 0; }
      if (keys.go) go = keys.go * SPEED * dt; else { go = clamp(rest * (1 - Math.exp(-dt * 12)), -FAST * dt, FAST * dt); rest -= go; if (Math.abs(rest) < 0.004) rest = 0; }
    }
    const moving = Math.abs(go) > 0.08 * dt;
    if (moving) {
      const k = Math.sign(go), mx = Math.sin(yaw) * k, mz = Math.cos(yaw) * k, len = Math.abs(go);
      p.x += mx * len; p.z += mz * len;
      for (const f of folk) { // 人にはぶつからず、よけて通る
        const q = f.o.g.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 0.01;
        if (d < 0.5) { const w = Math.min((0.5 - d) / d, len * 1.5 / d), dir = mz * dx - mx * dz < 0 ? -1 : 1; p.x += (dx - dz * dir) * w; p.z += (dz + dx * dir) * w; }
      }
      p.x = clamp(p.x, -SIDE, SIDE); p.z = clamp(p.z, far, near);
      p.h += turn(p.h, Math.atan2(mx, mz)) * (1 - Math.exp(-dt * 10)); walk += len * 4.3;
    }
    camX += (p.x - camX) * (1 - Math.exp(-dt * 2.5)); // 人をよけた横の動きは、カメラにはゆっくり伝える
    me.g.position.set(p.x, moving ? Math.abs(Math.sin(walk)) * 0.04 : 0, p.z); me.g.rotation.y = p.h;
    me.P.step = moving ? walk : null; setMood(me.P, chat ? myMood : 'ok', t, 3);
    if (chat && mouth < 0) me.P.mouth.scale.y *= 1 + 0.9 * Math.sin(t * 17);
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
      wantP.set(clamp(camX - sx * BACK, -2.15, 2.15), EYE, p.z - sz * BACK); wantT.set(camX + sx * 1.6, 1.15, p.z + sz * 1.6);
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
    if (!on || chat) return null;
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
    p, keys, cb, lips, mood: 'happy', begin, end, tap, look, walkBy, halt, talk, step, camera, hide, caller,
    // 会話の1行: 店長のことばか、表情、いま文字が出ている途中か
    say(isMe, mood, talking) { mouth = talking ? (isMe ? -1 : 1) : 0; if (isMe) myMood = mood; else { api.mood = mood; myMood = 'ok'; } },
    holds: (id) => on && chat === id, // 話しているあいだ、待っている人
    get on() { return on; }, get chat() { return chat; },
  };
  return api;
}
