// のっけてケロ式のルール。DOM / three に依存しない。
//   メダルを入れると、手前のジャンプ台にのる。同時に、皿の場所と「のっけたら○枚」の数字が変わる。
//   赤いパッドをたたくとメダルが飛び、皿の上に止まれば、数字の枚数がもらえる。たたく強さは、押している長さで決まる。
//   数字は、入れたメダルをためた「貯金」から決める。のらない間はふえていき（最大99）、のせると減る。
//   だれが遊んでも、長い目で見ると戻り率が TARGET に近づく
import { TARGET } from '../../medal/balance.js';
import { num, int } from './meter.js';

export const MAX_ODDS = 99, LOAD = 3;             // 数字の最大 / ジャンプ台にのせられる枚数
export const FROM = { x: 0, y: 0.55, z: 4.6 };    // ジャンプ台
export const SPOTS = [2.0, 0.9, -0.2, -1.3, -2.4, -3.5]; // 皿の中心 z。手前から奥へ6段階
export const DISH = { x: 0, y: 1.5, r: 0.85 }, COIN = 0.42;
export const WALL = -5.2;                         // 奥の壁
const FAR = 9.6, NEAR = 1.6, FULL = 1.1;          // いちばん強い時と弱い時に、皿の高さで届く距離 / 最強になるまで押す秒数
const G = 17, ANGLE = 1.12, POOL = 17;            // 重力 / 打ち出す角度 / はじめの貯金
const H = DISH.y - FROM.y, TAN = Math.tan(ANGLE), COS = Math.cos(ANGLE);
export const reach = (p) => NEAR + (FAR - NEAR) * p;
export const powerFor = (z) => (FROM.z - z - NEAR) / (FAR - NEAR);
export const holdFor = (p) => p * FULL;

export function createFrog({ saved = null, on = () => {}, rnd = Math.random } = {}) {
  const gauss = () => rnd() + rnd() + rnd() - 1.5;
  let high = !!saved?.high, still = 0;
  const S = {
    pool: num(saved?.pool, -50, 1e4, POOL),
    odds: int(saved?.odds, 1, MAX_ODDS, 12), spot: int(saved?.spot, 0, SPOTS.length - 1, 2),
    dishZ: 0,       // 動いている途中の、皿の位置
    loaded: int(saved?.loaded, 0, LOAD, 0), // ジャンプ台のメダル
    charge: null,   // パッドを押している秒数。null は押していない
    last: null,     // 前にたたいた強さ
    coins: [],      // 飛んでいるメダル { x, y, z, vx, vy, vz, on: 皿の上 }
    won: 0,         // 当たりを見せている残りの秒数
    get power() { return S.charge === null ? 0 : Math.min(1, S.charge / FULL); },
    get ready() { return S.loaded < LOAD && !S.coins.length && S.won <= 0; },
    insert() {
      if (!S.ready) return false;
      S.loaded++; S.pool += TARGET;
      // 端の皿は内側へ戻るか、そのまま。ほかは手前か奥へ1段階
      const step = rnd() < 0.5 ? -1 : 1, to = S.spot + step;
      if (to >= 0 && to < SPOTS.length) S.spot = to;
      // 小さい数字と大きい数字が、ほぼ交互に出る
      high = rnd() < 0.85 ? !high : high;
      const f = high ? 0.75 + rnd() * 0.25 : 0.3 + rnd() * 0.25;
      S.odds = Math.max(1, Math.min(MAX_ODDS, Math.round(S.pool * f)));
      on('insert', { odds: S.odds });
      return true;
    },
    press() { if (S.charge === null) S.charge = 0; },
    cancel() { S.charge = null; },
    // 手をはなした時にたたく
    release() {
      if (S.charge === null) return;
      const p = S.power; S.charge = null; S.last = p;
      on('hit', { p, empty: !S.loaded });
      if (!S.loaded || S.coins.length) return;
      const n = S.loaded; S.loaded = 0; still = 0;
      for (let i = 0; i < n; i++) {
        // 枚数が多いと、少しばらける
        const d = Math.max(0.6, reach(p) + gauss() * (0.16 + n * 0.09)), v = Math.sqrt((G * d * d) / (2 * COS * COS * (d * TAN - H)));
        S.coins.push({ x: gauss() * 0.06 * n, y: FROM.y + i * 0.12, z: FROM.z, vx: gauss() * 0.13 * n, vy: v * Math.sin(ANGLE), vz: -v * COS, spin: rnd() * 0.6, w: 9 + rnd() * 6, on: false });
      }
      on('shoot', { p, n });
    },
    update(dt) {
      if (S.charge !== null) S.charge += dt;
      S.dishZ += (SPOTS[S.spot] - S.dishZ) * Math.min(1, dt * 7);
      if (S.won > 0) { S.won -= dt; if (S.won <= 0) { S.won = 0; S.coins = S.coins.filter((c) => !c.on); on('clear'); } }
      for (const c of [...S.coins]) { if (!c.stay) fly(c, dt); if (c.y < 0.06) { S.coins.splice(S.coins.indexOf(c), 1); on('fall', c); if (!S.coins.length && !S.won) on('miss', { over: c.far }); } }
      // 全部の動きが止まってから数える。同時に何枚のっても1回
      if (S.coins.length && !S.won && S.coins.every((c) => c.stay)) { if ((still += dt) > 0.12) win(); } else still = 0;
    },
    // 飛んでいるメダルは、次に開いた時に返す（ジャンプ台のメダルは loaded で残る）
    flying: () => (S.won ? 0 : S.coins.length),
    save: () => ({ pool: +S.pool.toFixed(3), high, odds: S.odds, spot: S.spot, loaded: S.loaded }),
  };
  S.dishZ = SPOTS[S.spot];
  function fly(c, dt) {
    const y0 = c.y;
    if (c.on) {
      // 皿の上をすべる。止まる前にふちを越えると落ちる
      const v = Math.hypot(c.vx, c.vz), k = Math.max(0, 1 - (5.5 * dt) / Math.max(v, 1e-6));
      c.vx *= k; c.vz *= k; c.x += c.vx * dt; c.z += c.vz * dt;
      if (Math.hypot(c.x - DISH.x, c.z - S.dishZ) > DISH.r) { c.on = false; c.vy = 0; c.edge = true; on('slip'); }
      else if (v < 0.05) { c.stay = true; }
      return;
    }
    c.vy -= G * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.spin += c.w * dt;
    if (c.z < S.dishZ - DISH.r) c.far = true;
    if (c.z < WALL + COIN) { c.z = WALL + COIN; c.vz = Math.abs(c.vz) * 0.35; on('wall', c); }
    const dy = DISH.y + 0.06;
    if (!c.edge && c.vy < 0 && y0 >= dy && c.y < dy) {
      const d = Math.hypot(c.x - DISH.x, c.z - S.dishZ);
      if (d < DISH.r) {
        c.y = dy; c.vx *= 0.55; c.vz *= 0.5; c.far = false;
        if (c.vy < -1.6) { c.vy *= -0.34; c.w *= 0.4; } else { c.vy = 0; c.on = true; c.spin = 0; }
        on('tap', c);
      } else if (d < DISH.r + COIN * 0.7) { c.edge = true; c.vy *= -0.3; c.vz *= 0.4; c.vx += (c.x >= 0 ? 1 : -1) * 0.8; on('tap', c); }
    }
  }
  function win() {
    const n = S.odds;
    S.pool -= n; S.won = 1.6 + Math.min(2.4, n * 0.05);
    on('win', { n });
  }
  return S;
}
