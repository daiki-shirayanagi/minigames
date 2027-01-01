// カギが全部そろった時の演出（見た目の側）。台の動きは cascade.js、文字は FallsShow.svelte。
//   集まったカギが台の上で1本の大きなカギになって回る → 台がせり上がって傾き、滝になる → 落ちた枚数の合計を見せて、台が下りる
// もらえるのは、滝で台から落ちたメダルとジュエルだけ。追加でもらえるように見える物は出さない。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { C, rampPose } from './physics.js';
import { DECK_Z0, LIFT, SHOW, ease } from './cascade.js';
import { PAL, canvasTex, gemGeometry, planarUV } from './theme.js';
import { mergeStatic } from './merge.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// ctx: { scene, camera, sim, M, burst(), audio(), keys: カギの本数, jackpot, show(状態), onEnd() }
export function createFalls(ctx) {
  const { scene, camera, sim, M, burst, jackpot } = ctx, cas = sim.cascade;
  const W = C.halfW, E = C.stageEdge, len = E - DECK_Z0;
  const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const shine = (o) => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, ...o });

  // ---------- せり上がる台 ----------
  // deck: 傾く床。原点は前の縁 / base: 床の下の箱。正面は石の壁
  const deck = new THREE.Group(), base = new THREE.Group();
  {
    planarUV(add(box(W * 2 - 0.02, 0.2, len), M.carpet, 0, -0.094, -len / 2, deck), 1.5);
    const r = rampPose(), ramp = add(box(W * 2 - 0.02, r.hy * 2, r.hz * 2), M.carpet, 0, r.y + 0.006, r.z - E, deck);
    ramp.rotation.x = r.angle; planarUV(ramp, 1.5);
    add(new RoundedBoxGeometry(W * 2, 0.34, 0.22, 3, 0.05), M.trim, 0, C.rampH - 0.16, -0.06, deck);
    for (const s of [-1, 1]) {
      add(box(0.06, 1.2, len), M.glass, s * (W - 0.01), 0.6, -len / 2, deck);
      add(box(0.12, 0.12, len), M.trim, s * (W - 0.01), 1.2, -len / 2, deck);
      add(box(0.12, 0.3, len), M.trim, s * (W - 0.03), -0.05, -len / 2, deck);
      add(box(0.12, 1.3, 0.12), M.trim, s * (W - 0.01), 0.6, -0.1, deck);
    }
    add(box(W * 2, 0.3, 0.12), M.trim, 0, -0.05, -len, deck);
  }
  const H = 3.5, FACE = -0.09; // 箱の高さと、正面の壁の z
  {
    for (const s of [-1, 1]) add(box(0.06, H, len - 0.2), M.lattice, s * (W - 0.05), -H / 2 - 0.2, -len / 2 - 0.05, base);
    add(box(W * 2 - 0.1, 0.06, len - 0.2), M.dark, 0, -0.24, -len / 2 - 0.05, base);
    add(box(W * 2 - 0.1, H, 0.06), M.dark, 0, -H / 2 - 0.2, -len + 0.08, base);
    const stone = canvasTex(512, (c, s) => {
      c.fillStyle = PAL.lapisDark; c.fillRect(0, 0, s, s);
      const rows = 6, h = s / rows;
      for (let y = 0; y < rows; y++) for (let x = -1; x < 4; x++) {
        const w = s / 3, x0 = x * w + (y % 2 ? w / 2 : 0), v = ((x + 3) % 3) * 7 + y * 5;
        c.fillStyle = PAL.lapis; c.globalAlpha = 0.55 + (v % 5) * 0.09; c.fillRect(x0 + 4, y * h + 4, w - 8, h - 8);
        c.globalAlpha = 0.25; c.fillStyle = '#fff'; c.fillRect(x0 + 4, y * h + 4, w - 8, 5);
        c.globalAlpha = 1;
      }
    }, { repeat: [1, 1] });
    const wall = new THREE.PlaneGeometry(W * 2 - 0.04, H), uv = wall.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i));
    add(wall, new THREE.MeshStandardMaterial({ map: stone, roughness: 0.75, metalness: 0.1 }), 0, -H / 2 - 0.2, FACE, base);
    for (const s of [-1, 1]) for (const x of [1.58, 4.75]) {
      add(new THREE.CylinderGeometry(0.17, 0.2, 2.6, 20), M.trim, s * x, -1.6, FACE - 0.02, base);
      add(gemGeometry(0.24, false), M.turquoise, s * x, -0.5, FACE + 0.1, base);
    }
  }
  // 滝の光の幕。落ちるメダルの量で濃くなる
  const fallMap = canvasTex(512, (c, w, h) => {
    for (let i = 0; i < 340; i++) {
      const x = Math.random() * w, y = Math.random() * h, l = rnd(40, 200), a = rnd(0.15, 0.75);
      for (const dy of [0, -h]) {
        const grd = c.createLinearGradient(0, y + dy, 0, y + dy + l); grd.addColorStop(0, 'rgba(255,214,90,0)'); grd.addColorStop(0.7, `rgba(255,206,80,${a})`); grd.addColorStop(1, 'rgba(255,255,230,0)');
        c.fillStyle = grd; c.fillRect(x, y + dy, rnd(2, 11), l);
      }
    }
  }, { repeat: [1, 1] });
  const sheets = [-1, 1].map((s) => {
    // 縁から前へ飛び出して落ちる曲面
    const g = new THREE.PlaneGeometry(W - 0.1, 1, 1, 14), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const u = 0.5 - p.getY(i); p.setXYZ(i, p.getX(i) + (W - 0.1) / 2, 0.25 - u * u * 4.6, 0.1 + u * 1.5); uv.setX(i, uv.getX(i) * 0.5 + (s > 0 ? 0.5 : 0)); }
    const m = add(g, shine({ map: fallMap, color: '#ffc23a' }), 0, 0, 0, base); m.scale.x = s;
    return m;
  });

  // ---------- 集まるカギ ----------
  const keyMat = new THREE.MeshStandardMaterial({ color: '#ffcf5e', metalness: 0.9, roughness: 0.22, emissive: '#b06a08', emissiveIntensity: 0.55 });
  function keyModel() {
    const g = new THREE.Group();
    add(new THREE.TorusGeometry(0.42, 0.1, 12, 36), keyMat, 0, 1.25, 0, g);
    for (const a of [0, 1, 2]) add(new THREE.SphereGeometry(0.13, 14, 10), keyMat, Math.cos((a * Math.PI) / 2) * 0.5, 1.25 + Math.sin((a * Math.PI) / 2) * 0.5, 0, g);
    add(gemGeometry(0.2, false), M.ruby, 0, 1.25, 0, g);
    add(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 16), keyMat, 0, -0.1, 0, g);
    add(new THREE.TorusGeometry(0.13, 0.05, 8, 20).rotateX(Math.PI / 2), keyMat, 0, 0.7, 0, g);
    for (const [y, w] of [[-0.95, 0.5], [-0.7, 0.34], [-0.45, 0.45]]) add(box(w, 0.14, 0.12), keyMat, w / 2, y, 0, g);
    mergeStatic(g);
    return g;
  }
  const big = keyModel(), small = Array.from({ length: ctx.keys }, () => { const k = big.clone(); scene.add(k); return k; });
  scene.add(big);

  mergeStatic(deck); mergeStatic(base);
  scene.add(deck, base);

  // ---------- 進行 ----------
  let near = 0, veil = 0, flow = 0, fell = 0, clock = 0, pourT = 0, told = '', hit = false;
  const tell = () => {
    const s = cas.phase && { phase: cas.phase, fell: cas.fell }, k = JSON.stringify(s);
    if (k !== told) { told = k; ctx.show(s || null); }
  };
  function hide() { for (const o of [deck, base, big, ...small]) o.visible = false; }
  hide();

  function updateKeys() {
    const t = cas.t, join = ease((t - 1.1) / 0.7), cy = 5.4, cz = 6;
    small.forEach((k, i) => {
      const a = (i / small.length) * Math.PI * 2 + t * (1.6 + join * 5), r = (3.9 - ease(t / 1) * 0.5) * (1 - join);
      k.visible = join < 1;
      k.position.set(Math.cos(a) * r, cy + Math.sin(a) * r * 0.75 + (1 - ease(t / 0.7)) * 7, cz);
      k.rotation.set(0, Math.sin(t * 3 + i) * 0.9, 0); k.scale.setScalar(1.15);
    });
    if (join === 1 && !hit) {
      hit = true;
      ctx.audio()?.boom(); ctx.audio()?.shimmer(); jackpot.quake(0.4);
      jackpot.ring(0, cy, cz, '#ffe28a', 9, 0.8);
      burst(0, cy, cz, 90, '#ffd23f', 8, 3); burst(0, cy, cz, 30, '#ffffff', 5, 2);
    }
    // 大きなカギが差しこまれて、かちりと回る
    const turn = ease((t - 2.35) / 0.4), out = ease((t - SHOW.keys) / 0.35);
    big.visible = hit && out < 1;
    big.position.set(0, cy - 0.3 - ease((t - 1.95) / 0.3) * 0.7, cz);
    big.rotation.set(0, turn * Math.PI, 0); big.scale.setScalar(2.3 * (1 + 0.25 * (1 - ease((t - 1.8) / 0.3))) * (1 - out));
    if (turn === 1 && !big.userData.rang) {
      big.userData.rang = true;
      ctx.audio()?.clink(10, 0.6); ctx.audio()?.key(true); jackpot.quake(0.3); navigator.vibrate?.([40, 40, 90]);
      for (let i = 0; i < 3; i++) jackpot.ring(0, 0.8 + i * 0.2, 4.5, i % 2 ? '#fff4c0' : '#ffc040', 8 + i * 4, 0.9 + i * 0.3, true);
    }
  }

  // 場面が替わった時の音と光。engine.js の hooks.cascade から呼ばれる
  function enter(phase) {
    const a = ctx.audio();
    if (phase === 'keys') { hit = big.userData.rang = false; fell = 0; a?.bonus(true); }
    else if (phase === 'part') { a?.door(); a?.rumble(SHOW.part); }
    else if (phase === 'rise') {
      deck.visible = base.visible = true;
      a?.rumble(SHOW.rise + 0.3); navigator.vibrate?.(200);
      for (const s of [-1, 1]) for (const i of [0, 1]) jackpot.jet(s * (W + 0.2), -0.2, E - i * 4, i ? '#fff4c0' : '#ffb52e', 7, 0.5, 1.8, i * 0.2);
    } else if (phase === 'fall') { a?.boom(); jackpot.quake(0.5); a?.drumroll(1.4); }
    else if (phase === 'total') { a?.bonus(true); jackpot.ring(0, 1.4, E + 0.4, '#ffe28a', 11, 0.9); navigator.vibrate?.([60, 40, 120]); }
    else if (phase === 'back') a?.rumble(SHOW.back - 0.4);
    else if (!phase) { hide(); a?.land?.(8, 0.7); ctx.onEnd(); }
    tell();
  }

  function update(dt) {
    if (cas.paused) return;
    clock += dt;
    const { phase } = cas, on = !!phase, pour = phase === 'fall' || phase === 'total';
    near += ((pour ? 0.5 : 0) - near) * Math.min(1, dt * (pour ? 1.2 : 3)); // 滝の間は正面へ少し寄る
    veil += ((on && phase !== 'back' && phase !== 'join' ? 1 : 0) - veil) * Math.min(1, dt * 4);
    jackpot.veil = veil;
    if (!on) return;
    updateKeysIfNeeded();
    deck.position.set(0, sim.smooth('lift'), E); deck.rotation.x = sim.smooth('tilt');
    base.position.set(0, sim.smooth('lift'), E);

    // 滝
    const d = cas.fell - fell; fell = cas.fell;
    flow = Math.max(0, Math.min(1.2, flow + d * 0.06)) * Math.exp(-dt * 0.7);
    const vis = pour ? flow : 0;
    fallMap.offset.y = clock * 1.9;
    for (const m of sheets) { m.visible = vis > 0.02; m.material.opacity = Math.min(1, vis * 1.3); }
    if (vis > 0.05) {
      if (Math.random() < vis) burst(rnd(-W, W), LIFT + 0.3, E + 0.1, 1, '#fff4c0', 1.5, 0.5);
      burst(rnd(-W, W), -0.6, E + rnd(0.6, 1.8), 2, '#ffd23f', 3, 3.5);
      if ((pourT -= dt) <= 0) { pourT = 0.5; ctx.audio()?.pour(0.6); }
      jackpot.quake(0.06 * vis);
    }
    if (phase === 'rise') { jackpot.quake(0.14); burst(rnd(-W, W), 0.3, E + 0.2, 2, '#e0b070', 2.5, 1); }

    tell();
  }
  // カギは、part に入ってからも消えきるまで動かす
  function updateKeysIfNeeded() {
    if (cas.phase === 'keys') updateKeys();
    else if (big.visible) { big.scale.multiplyScalar(0.8); if (big.scale.x < 0.1) big.visible = false; }
    else for (const k of small) k.visible = false;
  }

  const eye = new THREE.Vector3(), at = new THREE.Vector3(), aim = new THREE.Vector3(0, 1.5, E);
  return {
    enter, update,
    // カメラを決めた後に呼ぶ
    pose(target) {
      if (near < 0.002) return;
      const k = ease(near), tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), d = Math.max(4.9 / (tan * camera.aspect), 5.2 / tan);
      eye.set(0, 1.5 + d * 0.3, E + d * 0.95);
      camera.position.lerp(eye, k);
      camera.lookAt(at.copy(target).lerp(aim, k));
    },
  };
}
