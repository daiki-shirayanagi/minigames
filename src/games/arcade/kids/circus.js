// ドキドキピエロくん式の1人用プッシャーのルール。DOM / three に依存しない。
//   入れたメダルは、奥を右から左へ転がり、左のレールを下りて、ピエロが立つ回る台の手前に、立ったまま出てくる。
//   台には、ふちにそった細いスキマが4つ。転がるメダルの下にスキマが来ると、貯金箱のように落ちて、キックゲーム。
//   ピエロがけったボールが止まった枚数（90、50、10、5、2）が、プッシャーに出る。
//   落ちなかったメダルは、台の右手前のふちから、プッシャーに落ちる。たおれて台にのったまま、ひと回りすることもある
// レールを出た後は、プッシャーと同じ物理の世界で動く。スキマに入るかどうかは、メダルと台のぶつかり方だけで決まる。
//   実機の動画で確かめた所: スキマの数、向き、回る向きと速さ（6秒で1周）、レールの出口の場所、メダルが転がる向き。
//   見た目で合わせた所: スキマの長さと幅、台の傾き、メダルの速さ（画面で見やすいように、台に対してメダルを大きくしてある）
import { createBonus, ODDS } from './bonus.js';
export { ODDS };

const TAU = Math.PI * 2;
export const HOLES = 4, SPIN = TAU / 6;
// 中心 / 半径 / スキマの半径と幅、開いている角度 / 1 すすむごとに下がる高さ / 板の厚み / 真ん中の円柱（ピエロの足元）の半径
export const DISC = { x: -0.4, y: 3.3, z: -0.55, r: 2.4, ring: 1.82, slot: 0.26, open: 0.66, slope: 0.1, thick: 0.13, core: 1.0 };
// 台の後ろをかこむ、動かない囲い [始まりの角度, 終わりの角度]（0 = 右、π/2 = 手前、π = 左）と、半径、高さ
export const FENCE = { a: [Math.PI * 0.9, Math.PI * 2.06], r: DISC.r + 0.16, h: 0.7 };
export const topAt = (r) => DISC.y + (DISC.r - r) * DISC.slope; // 台の上の面の高さ
export const EXIT = { x: DISC.x - 1.2, z: DISC.z + DISC.ring - 0.02, v: 3.6 }; // レールの出口と、出る速さ
EXIT.y = topAt(DISC.ring) + 0.6;
export const TRAVEL = 1.25;                       // 入れてからレールを出るまでの秒数
const WOBBLE = 0.27, GAP = 0.28;                  // 転がる時間のばらつき / 続けて入れられる間隔
const LONG = 8;                                  // 台の上に残ったメダルを、外へ押し出すまでの秒数
export const KICK = 2.4;

const SIZE = { half: 2.1, wide: 3.0, flare: 2.9, edge: 6.4, mouth: 1.35, left: 2.7, wall: 2.4, fill: 78 };
const CHUTE = { x: -3.05, y: 2.95, z: 3.4, out: 1.5, dz: -0.9, push: [0.8, 4.6] };
// 台の左から落ちたメダルを、プッシャーへ戻すすべり台。中心、半分の大きさ、傾き
export const SLIDE = { x: -3.0, y: 2.79, z: 1.2, hx: 1.05, hy: 0.05, hz: 1.35, tilt: 0.26 };

// 台の板を、スキマをよけて分けたもの [角度0, 角度1, 半径0, 半径1]。物理と描画で同じ形を使う。n: 1周の細かさ
export function plates(n) {
  const out = [], pitch = TAU / HOLES, solid = pitch - DISC.open, a = DISC.ring - DISC.slot / 2, b = DISC.ring + DISC.slot / 2;
  const cut = (a0, a1, r0, r1) => { const k = Math.max(1, Math.round((n * (a1 - a0)) / TAU)); for (let i = 0; i < k; i++) out.push([a0 + ((a1 - a0) * i) / k, a0 + ((a1 - a0) * (i + 1)) / k, r0, r1]); };
  for (let h = 0; h < HOLES; h++) {
    const s = h * pitch, e = s + DISC.open / 2; // スキマの真ん中は、角度 s
    cut(s - DISC.open / 2, e, DISC.core - 0.1, a); cut(s - DISC.open / 2, e, b, DISC.r);
    cut(e, e + solid, DISC.core - 0.1, a); cut(e, e + solid, a, b); cut(e, e + solid, b, DISC.r);
  }
  return out;
}

export function createCircus({ R, saved = null, on = () => {}, rnd = Math.random } = {}) {
  const B = createBonus(R, { saved, on, rnd, show: KICK, size: SIZE, hopper: CHUTE, step });
  const { world } = B.pusher, near = Math.PI / HOLES;
  let gap = 0;

  // ---------- 回る台（決めた動きをする剛体）と、後ろの囲い ----------
  const disc = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(DISC.x, 0, DISC.z));
  for (const [a0, a1, r0, r1] of plates(32)) {
    const p = []; for (const a of [a0, a1]) for (const r of [r0, r1]) for (const d of [0, DISC.thick]) p.push(Math.cos(a) * r, topAt(r) - d, Math.sin(a) * r);
    world.createCollider(R.ColliderDesc.convexHull(new Float32Array(p)).setFriction(0.35).setRestitution(0.15), disc);
  }
  world.createCollider(R.ColliderDesc.cylinder(2, DISC.core).setTranslation(0, DISC.y + 1.9, 0).setFriction(0.2).setRestitution(0.3), disc);
  for (let i = 0, n = 16, [a0, a1] = FENCE.a; i < n; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / n, y = -a / 2;
    world.createCollider(R.ColliderDesc.cuboid(0.06, FENCE.h / 2 + 0.2, (FENCE.r * (a1 - a0)) / n / 2 + 0.03).setTranslation(DISC.x + Math.cos(a) * (FENCE.r + 0.06), DISC.y + FENCE.h / 2 - 0.2, DISC.z + Math.sin(a) * (FENCE.r + 0.06)).setRotation({ x: 0, y: Math.sin(y), z: 0, w: Math.cos(y) }).setFriction(0.1).setRestitution(0.2));
  }

  world.createCollider(R.ColliderDesc.cuboid(SLIDE.hx, SLIDE.hy, SLIDE.hz).setTranslation(SLIDE.x, SLIDE.y, SLIDE.z).setRotation({ x: 0, y: 0, z: Math.sin(-SLIDE.tilt / 2), w: Math.cos(SLIDE.tilt / 2) }).setFriction(0.02));

  const S = {
    B, angle: rnd() * TAU,
    coins: [],   // 台に落ちる前のメダル { t, arrive, state: 'roll' レール | 'disc' 回る台の上 | 'sink' スキマの中, b 剛体 }
    get ready() { return gap <= 0; },
    drop() {
      if (!S.ready) return false;
      gap = GAP; B.paid();
      const c = { t: 0, arrive: TRAVEL + (rnd() + rnd() - 1) * WOBBLE, state: 'roll', b: null, close: false };
      S.coins.push(c); on('drop', c);
      return true;
    },
    update(dt) {
      gap -= dt;
      for (const c of S.coins) { c.t += dt; if (c.state === 'roll' && c.t >= c.arrive) { if (clear()) release(c); else c.arrive = c.t; } }
      B.update(dt);
    },
    // まだ台にのっていないメダルは、次に開いた時に返す
    flying: () => S.coins.filter((c) => c.state !== 'sink').length,
    busy: () => S.coins.length > 0 || B.queue > 0 || !!B.draw || B.owed > 0,
    save: () => B.save(),
  };
  spin();
  function spin() { disc.setNextKinematicRotation({ x: 0, y: Math.sin(-S.angle / 2), z: 0, w: Math.cos(S.angle / 2) }); }

  // 出口の前にメダルが残っている間は、レールの上で待つ
  const clear = () => S.coins.every((c) => { if (!c.b) return true; const p = c.b.translation(); return Math.hypot(p.x - EXIT.x, p.y - EXIT.y, p.z - EXIT.z) > 1.05; });
  // レールの出口から、立てたまま右へ転がす
  function release(c) {
    const v = EXIT.v * (0.95 + rnd() * 0.1), yaw = (rnd() - 0.5) * 0.06, h = Math.SQRT1_2, cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2);
    c.state = 'disc'; c.t = 0;
    c.b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(EXIT.x, EXIT.y, EXIT.z).setRotation({ x: h * cy, y: h * sy, z: -h * sy, w: h * cy }).setLinearDamping(0.05).setAngularDamping(0.4));
    world.createCollider(R.ColliderDesc.cylinder(B.pusher.P.HH, B.pusher.P.R).setFriction(0.3).setRestitution(0.12).setDensity(1), c.b);
    c.b.setLinvel({ x: v * Math.cos(yaw), y: -0.5, z: -v * Math.sin(yaw) }, true);
    c.b.setAngvel({ x: 0, y: 0, z: -v / B.pusher.P.R }, true);
    on('roll', c);
  }
  function step(dt) {
    S.angle = (S.angle + SPIN * dt) % (TAU * 2); spin(); // 1周で戻すと、四元数の符号が変わって台が一瞬で逆回りし、メダルをはじき飛ばす
    for (let i = S.coins.length - 1; i >= 0; i--) {
      const c = S.coins[i]; if (!c.b) continue;
      const p = c.b.translation(), dx = p.x - DISC.x, dz = p.z - DISC.z, r = Math.hypot(dx, dz);
      if (c.state === 'sink') { if (p.y < DISC.y - 1.1 || (c.sink += dt) > 0.6) { world.removeRigidBody(c.b); S.coins.splice(i, 1); } continue; }
      // メダルの真ん中が板より下へ行ったら、スキマに落ちた
      if (r < DISC.r - 0.1 && p.y < topAt(r) - 0.12) { c.state = 'sink'; c.sink = 0; on('fit', p); B.win(); continue; }
      if (r < DISC.r && Math.abs(r - DISC.ring) < 0.3 && p.y < topAt(r) + 0.42) { const a = Math.atan2(dz, dx) - S.angle, off = a - Math.round(a / (near * 2)) * near * 2; if (Math.abs(off) < DISC.open / 2) c.close = true; }
      // ふちから落ちたら、そのままプッシャーのメダルになる
      if (p.y < DISC.y - 0.25 || r > DISC.r + 0.7 || c.t > LONG + 5) {
        S.coins.splice(i, 1);
        // 次のメダルに強くおされても、プッシャーを飛びこえないように、勢いをおさえる。どうしても動けないメダルは、手前へ移す
        const v = c.b.linvel(), k = Math.min(1, 3.5 / (Math.hypot(v.x, v.z) || 1)); c.b.setLinvel({ x: v.x * k, y: Math.min(v.y, 1), z: v.z * k }, true);
        if (c.t > LONG + 5) c.b.setTranslation({ x: 0.5, y: DISC.y - 0.4, z: DISC.z + DISC.r + 0.6 }, true);
        B.pusher.coins.push({ b: c.b, air: true }); on('miss', { near: c.close }); continue;
      }
      if (c.t > LONG) c.b.applyImpulse({ x: (dx / (r || 1)) * dt * 4, y: 0, z: (Math.abs(dz) / (r || 1)) * dt * 8 }, true);
    }
  }
  return S;
}
