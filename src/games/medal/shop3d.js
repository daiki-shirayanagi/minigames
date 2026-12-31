// コイン購入の3D演出: 販売機の前でお金を入れる → カップを置く → メダルがたまる → カップを持って台へ歩く。
// 演出の間、台の時間は止まっている（engine.js）。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { C } from './physics.js';
import { CUPS, SPOUT, createPour } from './cup.js';
import { ITEMS } from './shop.js';
import { mergeStatic } from './merge.js';
import { canvasTex, starTile, star, signTex, planarUV, onionDome, archBoard, gemGeometry, gemMaterial } from './theme.js';

const FACE = -3;                                  // 販売機の前面の z
const BILL_X = 2.1, COIN_X = -2.1, SLOT_Y = 9.1;  // 紙幣と硬貨の入口
const FLOOR = -8;                                 // 台まで歩く床の高さ
const WALK = 3.2, PLACE = 0.7;                    // 歩く秒数 / 台にカップを置く秒数
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const damp = (dt, k) => 1 - Math.exp(-dt * k);

// お札と硬貨の絵。実物に似せない、ゲームの中だけのお金
function billTex(yen) {
  const [a, b, ink] = yen === 5000 ? ['#e6d3f5', '#b48ad8', '#4b1f7a'] : ['#d3efe9', '#7fc5bd', '#0b5560'];
  return canvasTex(512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, a); grd.addColorStop(1, b);
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28);
    g.globalAlpha = 0.3; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { star(g, 385, h / 2, 90 - i * 9, 66 - i * 7, 8, i * 0.12); g.stroke(); }
    g.globalAlpha = 1; star(g, 385, h / 2, 30, 14, 8); g.fill();
    g.font = '900 96px Georgia, serif'; g.textBaseline = 'middle'; g.fillText(yen, 40, h / 2 + 4);
    g.font = '700 22px Georgia, serif'; g.fillText('MEDAL PUSHER', 42, 48);
  }, { h: 240 });
}
const coinTex = (yen, light, dark, ink) => canvasTex(256, (g, s) => {
  const c = s / 2, grd = g.createRadialGradient(c * 0.8, c * 0.7, 10, c, c, c);
  grd.addColorStop(0, light); grd.addColorStop(1, dark);
  g.fillStyle = grd; g.fillRect(0, 0, s, s);
  g.strokeStyle = ink; g.lineWidth = 7; g.beginPath(); g.arc(c, c, s * 0.43, 0, 7); g.stroke();
  g.fillStyle = ink; g.font = '900 100px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(yen, c, c + 6);
});

// ctx: { RAPIER, renderer, M, coinGeo, environment, main: { scene, camera, pose(), render() }, audio(), burst(), onPhase(phase), onArrive() }
export function createShop(ctx) {
  const { renderer, M, main } = ctx;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#150a35');
  scene.environment = ctx.environment;
  scene.environmentIntensity = 0.75;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
  scene.add(new THREE.HemisphereLight('#d9ccff', '#4a2438', 0.8));
  const key = new THREE.DirectionalLight('#fff1d8', 2.4);
  key.position.set(-5, 16, 12); key.target.position.set(0, 3, -1);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 10, bottom: -8, near: 2, far: 40 });
  key.shadow.normalBias = 0.03;
  const glow = new THREE.PointLight('#ffc46a', 40, 14, 1.6);
  glow.position.set(0, 7.2, 1.5);
  scene.add(key, key.target, glow);

  // ---------- 販売機 ----------
  const put = (parent, geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const rbox = (w, h, d, r = 0.1) => new RoundedBoxGeometry(w, h, d, 3, r);
  const front = (m, scale) => {
    const p = m.geometry.attributes.position, uv = m.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / scale + 0.5, p.getY(i) / scale);
  };
  const neon = (c, k = 2) => new THREE.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: k });
  const magenta = new THREE.MeshStandardMaterial({ color: '#a8125f', metalness: 0.3, roughness: 0.4 });
  const machine = new THREE.Group();
  scene.add(machine);
  front(put(machine, rbox(9.6, 20, 4, 0.3), M.lattice, 0, 2.6, FACE - 2.02), 1.6);
  put(machine, rbox(8.4, 4.6, 0.3), magenta, 0, 9.7, FACE + 0.02);
  for (const s of [-1, 1]) {
    put(machine, new THREE.CapsuleGeometry(0.12, 18, 6, 14), M.trim, s * 4.6, 3, FACE + 0.15);
    const dome = onionDome(M.turquoise, M.trim);
    dome.position.set(s * 4, 12.5, FACE - 1); dome.scale.setScalar(1.3);
    machine.add(dome);
  }
  put(machine, archBoard(9.4, 1.5, 1.2, 0.3), M.trim, 0, 12.1, FACE - 0.05);
  put(machine, archBoard(9.0, 1.35, 1.1, 0.3), magenta, 0, 12.18, FACE + 0.08);
  const label = (text, w, x, y, z, px = 130) => put(scene, new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: signTex(text, 1024, 256, px), transparent: true, depthWrite: false }), x, y, z, false);
  label('MEDAL', 6.6, 0, 13.05, FACE + 0.45, 160);
  // カップを置く台と、奥の壁
  planarUV(put(machine, rbox(8.6, 0.5, 6.4, 0.14), M.carpet, 0, -0.25, FACE + 3), 1.8);
  put(machine, rbox(8.9, 0.34, 0.3, 0.12), M.trim, 0, -0.2, FACE + 6.2);
  put(machine, rbox(6.6, 7, 0.1), new THREE.MeshStandardMaterial({ color: '#4a1a86', roughness: 0.6, metalness: 0.2 }), 0, 3.4, FACE);
  for (const s of [-1, 1]) put(machine, new THREE.CapsuleGeometry(0.07, 6.8, 6, 12), neon('#ffb52e', 1.6), s * 3.35, 3.5, FACE + 0.1, false);
  // メダルの出口
  put(machine, rbox(2.3, 1.1, 1.9, 0.16), M.trim, 0, SPOUT.y + 0.95, FACE + 0.95);
  put(machine, rbox(1.7, 0.6, 1.1, 0.08), M.dark, 0, SPOUT.y + 0.42, FACE + 1.45);
  put(machine, new THREE.SphereGeometry(0.24, 24, 16), M.ruby, 0, SPOUT.y + 0.98, FACE + 1.9);
  // お金の入口
  put(machine, rbox(2.5, 1.0, 0.36, 0.14), M.trim, BILL_X, SLOT_Y, FACE + 0.22);
  put(machine, rbox(1.9, 0.26, 0.1, 0.04), M.dark, BILL_X, SLOT_Y, FACE + 0.38);
  put(machine, rbox(1.2, 1.7, 0.36, 0.14), M.trim, COIN_X, SLOT_Y, FACE + 0.22);
  put(machine, rbox(0.24, 1.25, 0.1, 0.04), M.dark, COIN_X, SLOT_Y, FACE + 0.38);
  mergeStatic(machine);
  const lights = { bill: neon('#25e0d0', 0.6), coin: neon('#25e0d0', 0.6) };
  put(scene, rbox(1.9, 0.08, 0.06, 0.02), lights.bill, BILL_X, SLOT_Y - 0.28, FACE + 0.42, false);
  put(scene, rbox(0.7, 0.08, 0.06, 0.02), lights.coin, COIN_X, SLOT_Y - 0.72, FACE + 0.42, false);
  // 電光表示
  put(scene, rbox(7.4, 1.5, 0.3, 0.12), M.trim, 0, 11.0, FACE + 0.2);
  let ledText = '';
  const led = canvasTex(512, () => {}, { h: 96 });
  const screen = put(scene, new THREE.PlaneGeometry(7.0, 7.0 * 96 / 512), new THREE.MeshBasicMaterial({ map: led, toneMapped: false }), 0, 11.0, FACE + 0.36, false);
  screen.receiveShadow = false;
  function show(text) {
    if (text === ledText) return;
    ledText = text;
    const g = led.image.getContext('2d');
    g.fillStyle = '#12061f'; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#ffd23f'; g.shadowColor = '#ff8a00'; g.shadowBlur = 14;
    g.font = '900 58px ui-rounded, "Hiragino Maru Gothic ProN", "Noto Sans JP", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 51, 480);
    g.shadowBlur = 0;
    led.needsUpdate = true;
  }

  // ---------- お金 ----------
  // 入口より奥は描かない
  const clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 0, 1), -(FACE + 0.42))];
  const moneyMat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, clippingPlanes, ...o });
  const makeBill = (yen) => {
    // 短い辺から入る向き。真ん中が少したわむ
    const geo = new THREE.PlaneGeometry(3.2, 1.5, 12, 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos(p.getX(i) / 3.2 * Math.PI) * 0.1);
    geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI / 2);
    const m = new THREE.Mesh(geo, moneyMat({ map: billTex(yen) }));
    m.castShadow = true; m.visible = false; scene.add(m);
    return m;
  };
  const money = { 1000: makeBill(1000), 5000: makeBill(5000) };
  for (const [yen, r, light, dark, ink] of [[100, 0.44, '#ffffff', '#aab2bf', '#4c5566'], [500, 0.52, '#fffdf0', '#c9b06a', '#6d5a22']]) {
    const geo = new THREE.CylinderGeometry(r, r, 0.1, 40); geo.rotateZ(Math.PI / 2);
    const face = moneyMat({ map: coinTex(yen, light, dark, ink), metalness: 0.6, roughness: 0.35 });
    const m = money[yen] = new THREE.Mesh(geo, [moneyMat({ color: dark, metalness: 0.8, roughness: 0.3 }), face, face]);
    m.castShadow = true; m.visible = false; scene.add(m);
  }
  const isCoin = (yen) => yen < 1000;
  const payment = (yen) => (isCoin(yen) || yen === 5000 ? [yen] : Array(yen / 1000).fill(1000));

  // ---------- カップ ----------
  const plastic = new THREE.MeshStandardMaterial({ color: '#2fd0ff', emissive: '#0b6a86', transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const gem = gemMaterial('#ff2f55', true);
  function makeCup({ rb, rt, h, pour }) {
    const g = new THREE.Group(), body = new THREE.Group();
    const at = (y) => rb + ((rt - rb) * y) / h;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(rt + 0.08, rb + 0.08, h, 56, 1, true), plastic);
    wall.position.y = h / 2; wall.renderOrder = 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rt + 0.08, 0.1, 14, 64).rotateX(Math.PI / 2), M.trim); rim.position.y = h;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(at(0.3) + 0.12, rb + 0.12, 0.3, 56, 1, true), M.trim); foot.position.y = 0.15;
    const base = new THREE.Mesh(new THREE.CircleGeometry(rb + 0.1, 40).rotateX(-Math.PI / 2), M.dark); base.position.y = 0.015;
    const bead = new THREE.Mesh(gemGeometry(0.2, true), gem); bead.position.set(0, h, rt + 0.14);
    for (const m of [rim, foot, bead]) m.castShadow = true;
    body.add(rim, foot, base, bead);
    const coins = new THREE.InstancedMesh(ctx.coinGeo, [M.gold, M.face, M.face], pour);
    coins.castShadow = coins.receiveShadow = true; coins.frustumCulled = false; coins.count = 0;
    g.add(body, coins, wall);
    return { g, coins, h, dispose() { coins.dispose(); for (const m of [wall, rim, foot, base, bead]) m.geometry.dispose(); g.removeFromParent(); } };
  }

  // ---------- 台まで歩く道（歩く間だけ台の画面に出す） ----------
  const hall = new THREE.Group(), hallMats = [];
  {
    const own = (m) => { m.transparent = true; hallMats.push(m); return m; }; // 着いたら薄くして消す
    const tile = starTile({ bg: '#1a0f45', fill: '#3a1668', inner: '#24104e', line: '#8a5a2a', lw: 5 });
    tile.repeat.set(26, 26);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(180, 180).rotateX(-Math.PI / 2), own(new THREE.MeshStandardMaterial({ map: tile, roughness: 0.55, metalness: 0.2 })));
    floor.position.set(0, FLOOR, 20);
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(9, 90).rotateX(-Math.PI / 2), own(M.carpet.clone()));
    planarUV(runner, 3); runner.position.set(0, FLOOR + 0.03, 55); runner.renderOrder = 1;
    hall.add(floor, runner);
    // 台の足元と、道の両わきのランタン
    const foot = put(hall, rbox(21, 5.4, 9, 0.3), own(M.lattice.clone()), 0, FLOOR + 2.6, 4);
    front(foot, 1.6); foot.renderOrder = 1;
    const posts = new THREE.Group(), lampMat = neon('#ff8a1e', 0.95);
    for (let z = 18; z <= 66; z += 12) for (const s of [-1, 1]) {
      const x = s * 10, y = FLOOR + 6.4;
      put(posts, new THREE.CylinderGeometry(0.14, 0.2, 6.4, 14), M.trim, x, FLOOR + 3.2, z, false);
      put(posts, new THREE.CylinderGeometry(0.7, 1.0, 0.3, 24), M.trim, x, FLOOR + 0.15, z, false);
      put(posts, new THREE.CylinderGeometry(0.75, 0.35, 0.35, 8), M.trim, x, y, z, false);
      put(posts, new THREE.CylinderGeometry(0.62, 0.62, 1.7, 8), lampMat, x, y + 1.0, z, false);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; put(posts, new THREE.CylinderGeometry(0.06, 0.06, 1.7, 6), M.trim, x + Math.sin(a) * 0.66, y + 1.0, z + Math.cos(a) * 0.66, false); }
      const dome = onionDome(M.turquoise, M.trim); dome.position.set(x, y + 1.85, z); dome.scale.setScalar(1.35); posts.add(dome);
    }
    mergeStatic(posts);
    hall.add(posts);
  }

  // ---------- 進行 ----------
  let phase = null, t = 0, item = 0, cup = null, pour = null, queue = [], beat = 0, landed = 0, shown = 0, seen = 0;
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const go = (p) => { phase = p; t = 0; beat = 0; ctx.onPhase(p); };

  // 見せたい範囲（中心と幅・高さ）が画面に収まるカメラ位置。elev: 見下ろす角度 / turn: 横に回る角度
  function shot(x, y, z, w, h, elev, turn = 0) {
    const k = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), d = Math.max(h / 2 / k, w / 2 / k / camera.aspect);
    look.set(x, y, z);
    pos.set(Math.sin(turn) * Math.cos(elev), Math.sin(elev), Math.cos(turn) * Math.cos(elev)).multiplyScalar(d).add(look);
  }
  function aim() {
    const spec = CUPS[item];
    if (phase === 'menu') {
      // 下側はメニューが重なるので、上の3分の1に看板と表示を収める
      const h = Math.max(5.6, 10.4 / camera.aspect * 0.33) / 0.33;
      shot(0, 11.6 - h * 0.31, FACE, 1, h, 0);
    } else if (phase === 'pay') shot(queue.coin ? -0.5 : 0.5, SLOT_Y + 0.4, FACE + 0.6, 8, 5.4, 0.24, queue.coin ? 0.5 : -0.32);
    else if (phase === 'cup') shot(0, 3.4, 0, 7.4, 9.4, 0.22, 0.12);
    else shot(0, spec.h * 0.62 + 0.9, 0, spec.rt * 2 + 1.8, spec.h + 3.6, 0.34 + smooth(t / 4) * 0.14, 0.12 - smooth(t / 5) * 0.4);
  }
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  function moveCamera(dt, cut = calm) {
    aim();
    const k = cut ? 1 : damp(dt, 5.5);
    camPos.lerp(pos, k); camLook.lerp(look, k);
    camera.position.copy(camPos); camera.lookAt(camLook);
  }

  function updatePay(dt) {
    if (!queue.list.length) { if (t > 0.45) startCup(); return; }
    const yen = queue.list[0], m = money[yen], coin = isCoin(yen);
    // 手元から入口へ運び、すっと吸い込ませる。2枚目からは早く
    const fast = queue.done ? 0.62 : 1, carry = 0.75 * fast, wait = carry + 0.18 * fast, end = wait + 0.6 * fast;
    if (!m.visible) { m.visible = true; beat = 0; }
    const near = FACE + 0.5 + (coin ? 0.55 : 1.62), k = smooth(t / carry), s = clamp((t - wait) / (end - wait));
    const travel = coin ? 1.6 : 3.4;
    m.position.set((coin ? COIN_X : BILL_X) + (1 - k) * (coin ? -0.6 : 0.8), SLOT_Y - (1 - k) * 3.2, near + (1 - k) * 4 - s * s * travel);
    m.rotation.set(coin ? -(1 - k) * 2 - s * s * 2.4 : (1 - k) * 0.7, 0, (1 - k) * (coin ? 0.5 : -0.35));
    if (t > wait && !beat) { beat = 1; coin ? ctx.audio()?.payCoin() : ctx.audio()?.payBill(0.6 * fast); }
    lights[coin ? 'coin' : 'bill'].emissiveIntensity = 1.6 + Math.sin(t * 16) * 1.2;
    if (t >= end) {
      m.visible = false; queue.list.shift(); queue.done += yen; t = 0;
      show(`${queue.done.toLocaleString()}円`); ctx.audio()?.lotteryHit(); navigator.vibrate?.(15);
      lights.coin.emissiveIntensity = lights.bill.emissiveIntensity = 0.6;
    }
  }
  function startCup() {
    cup = makeCup(CUPS[item]);
    scene.add(cup.g);
    show('カップをセット');
    go('cup');
  }
  function updateCup() {
    // 右手前から持ってきて、ことっと置く。置いた瞬間に少し揺れる
    const k = smooth(t / 0.85), g = cup.g, r = Math.max(0, t - 0.85);
    g.position.set((1 - k) * 3.5, Math.sin(k * Math.PI) * 1.6 + (1 - k) * 2, (1 - k) * 7);
    g.rotation.set((1 - k) * 0.35, 0, (1 - k) * -0.4 + Math.exp(-r * 9) * Math.sin(r * 34) * 0.05 * (r > 0));
    if (t > 0.85 && !beat) { beat = 1; ctx.audio()?.cupSet(); navigator.vibrate?.(20); }
    if (t > 1.35) { g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); pour = createPour(ctx.RAPIER, CUPS[item]); landed = shown = seen = 0; go('pour'); }
  }
  function updatePour(dt) {
    const spec = CUPS[item], total = ITEMS[item].medals;
    pour.step(dt, t > 0.35);
    let i = 0;
    for (const c of pour.coins) {
      const p = c.body.translation(), r = c.body.rotation();
      cup.coins.setMatrixAt(i++, m4.compose(v.set(p.x, p.y, p.z), q.set(r.x, r.y, r.z, r.w), one));
    }
    cup.coins.count = i; cup.coins.instanceMatrix.needsUpdate = true;
    // 音: 落ちた枚数に合わせて鳴らし、たまるほど高くする
    landed += dt;
    if (pour.hits > seen && landed > 0.045) {
      landed = 0; seen = pour.hits;
      ctx.audio()?.clink(5 + Math.random() * 3, 0.8 + (i / spec.pour) * 0.5 + Math.random() * 0.12, Math.random() - 0.5);
    }
    shown = pour.full ? Math.min(total, shown + dt * total * 2) : Math.floor((i / spec.pour) * total);
    show(`${Math.floor(shown)}枚`);
    if (pour.full && !beat) beat = t;
    if (beat && t > beat + 0.75 && seen >= 0) { seen = -1; show(`${total}枚 どうぞ!`); ctx.audio()?.bonus(false); }
    if (beat && t > beat + 1.5) { pour.free(); pour = null; go('lift'); }
  }
  function updateLift() {
    // 手に取って、画面のほうへ引き寄せる
    const k = smooth(t / 0.9);
    camera.updateMatrixWorld();
    v.set(0, -CUPS[item].h * 0.75, -9).applyMatrix4(camera.matrixWorld);
    cup.g.position.set(0, 0, 0).lerp(v, k * 0.7).add(v.set(0, Math.sin(k * Math.PI) * 0.8, 0));
    cup.g.rotation.x = k * 0.25;
    if (t > 0.55 && !beat) { beat = 1; if (calm) return arrive(); ctx.onPhase('fade'); }
    if (t > 0.9) startWalk();
  }

  // 台の画面に切り替えて、カップを持って歩く
  const fogWas = {};
  function startWalk() {
    Object.assign(fogWas, { near: main.scene.fog.near, far: main.scene.fog.far });
    main.scene.fog.near = 60; main.scene.fog.far = 150;
    main.scene.add(hall, cup.g);
    go('walk');
  }
  const from = new THREE.Vector3(5, 7, 78), end = new THREE.Vector3(), hand = new THREE.Vector3(), tray = new THREE.Vector3(0, 0.6, C.stageEdge + 2.7);
  function updateWalk() {
    const cam = main.camera, k = clamp(t / WALK), e = k * k * (3 - 2 * k), spec = CUPS[item];
    main.pose(); // ふだんの位置と向き
    end.copy(cam.position);
    // 目の高さで近づき、台の前で見下ろす高さになる
    const up = smooth((k - 0.45) / 0.55);
    cam.position.set(from.x + (end.x - from.x) * smooth(k * 1.3), from.y + (end.y - from.y) * up, from.z + (end.z - from.z) * e);
    const walking = Math.sin(Math.PI * clamp(k * 1.02)), step = t * 1.9;
    cam.position.y += Math.abs(Math.sin(step * Math.PI)) * 0.4 * walking;
    cam.position.x += Math.sin(step * Math.PI) * 0.22 * walking;
    cam.lookAt(main.target);
    if (Math.floor(step) > beat && k < 0.92) { beat = Math.floor(step); ctx.audio()?.step(); ctx.audio()?.clink(1, 0.9 + Math.random() * 0.4); }
    cam.updateMatrixWorld();
    // カップは手元（画面の下）に。最後に台の前へ置く
    const p = smooth((t - WALK) / PLACE);
    hand.set(Math.sin(step * Math.PI) * 0.12, -spec.h * 0.5 - 3.4 + Math.abs(Math.cos(step * Math.PI)) * 0.14, -15).applyMatrix4(cam.matrixWorld);
    cup.g.position.copy(hand).lerp(tray, p);
    cup.g.position.y += Math.sin(p * Math.PI) * 2;
    cup.g.scale.setScalar(1 - p * 0.55);
    cup.g.quaternion.copy(cam.quaternion).multiply(q.setFromAxisAngle(v.set(1, 0, 0), 0.5 - p * 1.1));
    for (const m of hallMats) m.opacity = 1 - p;
    if (t >= WALK + PLACE) arrive();
  }
  function arrive() {
    ctx.burst(tray.x, tray.y + 0.8, tray.z, 90, '#ffd23f', 5, 4);
    api.end();
    ctx.onArrive();
  }

  const api = {
    get active() { return !!phase; },
    get phase() { return phase; },
    open() { show('いらっしゃいませ'); go('menu'); moveCamera(0, true); },
    play(i) {
      item = i;
      const list = payment(ITEMS[i].yen);
      queue = { list, done: 0, coin: isCoin(list[0]) };
      show('0円');
      go('pay');
    },
    // 片づけて台の画面に戻す。途中で呼ばれてもよい
    end() {
      if (!phase) return;
      if (fogWas.far) { Object.assign(main.scene.fog, fogWas); fogWas.far = 0; }
      hall.removeFromParent();
      cup?.dispose(); cup = null;
      pour?.free(); pour = null;
      for (const m of Object.values(money)) m.visible = false;
      lights.coin.emissiveIntensity = lights.bill.emissiveIntensity = 0.6;
      phase = null; ctx.onPhase(null);
    },
    resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); if (phase) moveCamera(0, true); },
    frame(dt) {
      t += dt;
      if (phase === 'pay') updatePay(dt);
      else if (phase === 'cup') updateCup();
      else if (phase === 'pour') updatePour(dt);
      else if (phase === 'lift') updateLift();
      else if (phase === 'walk') updateWalk();
      if (!phase) return;
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
      if (phase === 'walk') { main.render(); return; }
      if (phase !== 'lift') moveCamera(dt);
      renderer.render(scene, camera);
    },
  };
  return api;
}
