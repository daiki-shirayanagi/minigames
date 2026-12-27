// 徘徊モード: 店長が通りを歩く。操作は極寒キャンプと同じ、画面のどこでも出る仮想スティック（少し倒せば全速、離せば止まる）。
// 酔わないように、カメラは向きを変えず、少し高い所から付いていくだけ。ふり向きや会話は street3d.js で場面を切りかえる
// 角度 h は、(sin h, cos h) の向き。通りの奥（-z）は h = π
import { THREE, setMood } from './scene3d.js';
import { CAST } from './people.js';

const SPEED = 2.8, SIDE = 1.95, BACK = 4.4, EYE = 2.6, REACH = 3.2; // 歩く速さ / 歩ける横幅 / カメラまでの距離と高さ / 話せる近さ
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); // a から b への、近いほうの回り方
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createStroll({ cam, stand, near, far, shopAt }) { // near / far: 歩ける z の端、shopAt(id): { x, z, s }
  const p = { x: 0, z: 0, h: Math.PI }, wantP = new THREE.Vector3(), wantT = new THREE.Vector3(), v = new THREE.Vector3();
  let me = null, on = false, yaw = Math.PI, camX = 0, camZ = 0, chat = null, told = null, side = 0, mouth = 0, myMood = 'ok', walk = 0, folk = [], t = 0;
  const joy = { x: 0, y: 0 }, keys = { x: 0, y: 0 }, cb = { meet: null, shop: null, far: null };
  const find = (id) => folk.find((f) => f.id === id);

  const still = () => { joy.x = joy.y = keys.x = keys.y = 0; };
  // id: 目の前の店 / from: { z, back } 見渡していた所から入るときの、カメラの z と、入口のほうを向いているか
  function begin(id, from) {
    const s = id && shopAt(id); yaw = from?.back ? 0 : Math.PI;
    p.x = camX = 0; p.z = camZ = clamp(from ? from.z + Math.cos(yaw) * BACK : s ? s.z + 1.3 : near, far, near); p.h = yaw;
    chat = null; still(); on = true;
    me ||= stand({ ...CAST.me.look, plain: true });
  }
  function end() { on = false; chat = null; if (me) me.g.visible = false; }
  // hit: 何をタップしたか { who } | { shop } | { x, z }。タップでは歩かない
  function tap(hit) {
    if (!on || chat || !hit) return;
    const f = hit.who && find(hit.who);
    if (f) { if (Math.hypot(f.o.g.position.x - p.x, f.o.g.position.z - p.z) < REACH) cb.meet?.(f.id); else cb.far?.(); } else if (hit.shop) cb.shop?.(hit.shop);
  }
  const setJoy = (x, y) => { joy.x = x; joy.y = y; }; // 画面の右が +x、下が +y。長さは 0〜1
  const flip = () => { if (!chat) { yaw = yaw ? 0 : Math.PI; still(); } }; // うしろを向く
  function talk(id) { // 話しはじめ・おわり（null）。相手のそばに立つ
    if (chat) told = chat;
    chat = id; still(); side = 0;
    const f = id && find(id); if (!f) return;
    const q = f.o.g.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 0.01;
    p.x = clamp(q.x + (dx / d) * 1.05, -SIDE, SIDE); p.z = clamp(q.z + (dz / d) * 1.05, far, near); p.h = Math.atan2(-dx, -dz); camX = p.x; camZ = p.z;
  }

  function step(dt, list, time) { // 店長を動かす。list: 通りにいる人 [{ id, o: { P, g } }]
    folk = list; t = time; if (!on) return;
    let jx = joy.x + keys.x, jy = joy.y + keys.y; const jl = Math.hypot(jx, jy), moving = !chat && jl > 0.1;
    if (moving) {
      if (jl > 1) { jx /= jl; jy /= jl; }
      const fz = Math.cos(yaw), mx = -fz * jx, mz = -fz * jy, len = SPEED * dt * Math.min(1, jl); // カメラの向きは奥か入口の2つだけ
      p.x += mx * len; p.z += mz * len;
      for (const f of folk) { // 人にはぶつからず、よけて通る
        const q = f.o.g.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 0.01;
        if (d < 0.5) { const w = Math.min((0.5 - d) / d, len * 1.5 / d), dir = mz * dx - mx * dz < 0 ? -1 : 1; p.x += (dx - dz * dir) * w; p.z += (dz + dx * dir) * w; }
      }
      p.x = clamp(p.x, -SIDE, SIDE); p.z = clamp(p.z, far, near);
      p.h += turn(p.h, Math.atan2(mx, mz)) * (1 - Math.exp(-dt * 14)); walk += len * 4.3;
    }
    const ck = 1 - Math.exp(-dt * 6); camX += (p.x - camX) * ck; camZ += (p.z - camZ) * ck;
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
      const f = Math.cos(yaw), x = camX * 0.75; // 横は少しだけ付いていく
      wantP.set(x, EYE, camZ - f * BACK); wantT.set(x, 0.85, camZ + f * 0.7);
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
    p, keys, cb, lips, mood: 'happy', begin, end, tap, setJoy, flip, talk, step, camera, hide, caller,
    // 会話の1行: 店長のことばか、表情、いま文字が出ている途中か
    say(isMe, mood, talking) { mouth = talking ? (isMe ? -1 : 1) : 0; if (isMe) myMood = mood; else { api.mood = mood; myMood = 'ok'; } },
    holds: (id) => on && chat === id, // 話しているあいだ、待っている人
    get on() { return on; }, get chat() { return chat; }, get back() { return !yaw; },
  };
  return api;
}
