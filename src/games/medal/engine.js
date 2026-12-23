// 描画（three.js）とゲーム進行。物理は physics.js（Rapier）。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim, C, rampPose, floorPieces, towerShaftDepth } from './physics.js';
import { createAudio } from './audio.js';
import { JEWELS, pickJewel, newProgress, feedJackpot, lotteryFor, drawLottery, resolve } from './jewels.js';
import { PAL, canvasTex, starTile, coinFace, palaceTex, desertTex, signTex, planarUV, onionDome, magicLamp, archBoard, gemGeometry, gemMaterial } from './theme.js';

const MAX_COINS = 1400;
const START_CREDITS = 50;
const BEST_KEY = 'medal-best', PROGRESS_KEY = 'medal-progress';
const SMALL_JEWELS = 8;      // ステージに出しておく小ジュエルの数
const rnd = (a, b) => a + Math.random() * (b - a);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

export async function createGame(canvas, ui) {
  await RAPIER.init();

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = desertTex();
  scene.fog = new THREE.Fog(PAL.night, 40, 90);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 200);

  scene.add(new THREE.HemisphereLight('#cfc4ff', '#4a2438', 0.9));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.2);
  sun.position.set(-6, 22, 14);
  sun.target.position.set(0, 0, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 5, far: 50 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const boardLight = new THREE.PointLight('#ffb27a', 30, 14, 1.6);
  boardLight.position.set(0, 7, 2.2);
  scene.add(boardLight);
  const stageLight = new THREE.PointLight('#ffd27a', 25, 14, 1.6);
  stageLight.position.set(0, 4, 6);
  scene.add(stageLight);

  // ---------- materials ----------
  const M = {
    gold: new THREE.MeshStandardMaterial({ color: '#f0be4a', metalness: 0.9, roughness: 0.28 }),
    face: new THREE.MeshStandardMaterial({ map: coinFace(false), bumpMap: coinFace(true), bumpScale: 1.4, metalness: 0.85, roughness: 0.3 }),
    carpet: new THREE.MeshStandardMaterial({ map: starTile({ bg: PAL.teal, fill: PAL.crimson, inner: '#5c0a26', line: '#e0a53c' }), roughness: 0.85 }),
    pusher: new THREE.MeshStandardMaterial({ map: starTile({ bg: '#0b4f8a', fill: '#12a3a8', inner: '#0b6f8f', line: '#ffe08a' }), roughness: 0.3, metalness: 0.35 }),
    trim: new THREE.MeshStandardMaterial({ color: '#ffcf5e', metalness: 1, roughness: 0.2 }),
    ruby: new THREE.MeshStandardMaterial({ color: '#ff2f55', metalness: 0.4, roughness: 0.15, emissive: '#7a0a24' }),
    turquoise: new THREE.MeshStandardMaterial({ color: '#13b5b1', metalness: 0.45, roughness: 0.25, emissive: '#04403f' }),
    cabinet: new THREE.MeshStandardMaterial({ color: PAL.lapis, metalness: 0.25, roughness: 0.5, envMapIntensity: 0.45 }),
    lattice: new THREE.MeshStandardMaterial({ map: starTile({ bg: PAL.lapisDark, fill: PAL.lapis, inner: PAL.lapisDark, line: '#d9a03a', lw: 9 }), metalness: 0.3, roughness: 0.45, envMapIntensity: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0c0a24', roughness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.1, metalness: 0.2, roughness: 0.05, depthWrite: false }),
    backdrop: new THREE.MeshStandardMaterial({ map: palaceTex(), emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.8 }),
  };
  M.backdrop.emissiveMap = M.backdrop.map;
  const neon = (c) => new THREE.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: 2.2 });

  const add = (geo, mat, x, y, z, { shadow = false, receive = false, parent = scene } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = receive;
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const W = C.halfW;
  // 正面から見た模様が等倍で並ぶよう、x / y から UV を作り直す
  const planarFront = (m, scale) => {
    const p = m.geometry.attributes.position, uv = m.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / scale + 0.5, p.getY(i) / scale);
    return m;
  };

  // ---------- 筐体 ----------
  // ステージ床（じゅうたん）
  const CARPET = 1.5;
  for (const [x0, x1, z0, z1] of floorPieces()) planarUV(add(box(x1 - x0, 0.5, z1 - z0), M.carpet, (x0 + x1) / 2, -0.25, (z0 + z1) / 2, { receive: true }), CARPET);
  // タワーの昇降口: 縦穴、エレベーター台、床下に引っ込む2枚のハッチ
  const hh = C.hatchHalf, shaftD = towerShaftDepth() + 0.6;
  {
    const shaftMat = new THREE.MeshStandardMaterial({ color: '#15122e', roughness: 0.8, side: THREE.BackSide });
    add(box(hh * 2, shaftD, hh * 2), shaftMat, C.towerX, -shaftD / 2 - 0.001, C.towerZ, { receive: true });
    // 穴のふちの光るライン
    const rim = neon('#ffd23f');
    for (const s of [-1, 1]) {
      add(box(hh * 2 + 0.1, 0.03, 0.05), rim, C.towerX, 0.012, C.towerZ + s * (hh + 0.03));
      add(box(0.05, 0.03, hh * 2 + 0.1), rim, C.towerX + s * (hh + 0.03), 0.012, C.towerZ);
    }
  }
  const elevator = add(box(hh * 2 - 0.04, 0.2, hh * 2 - 0.04), M.carpet, C.towerX, -0.1, C.towerZ, { receive: true });
  const hatchMat = new THREE.MeshStandardMaterial({ color: '#b57a26', metalness: 0.8, roughness: 0.35 });
  planarUV(elevator, CARPET);
  const hatches = [-1, 1].map((sx) => ({ sx, m: add(box(hh - 0.02, 0.2, hh * 2 - 0.04), hatchMat, C.towerX + sx * hh * 1.55, -0.1, C.towerZ, { receive: true }) }));
  // 前縁の金属リップ + LED
  {
    const r = rampPose();
    const ramp = add(box(W * 2, r.hy * 2, r.hz * 2), M.carpet, r.x, r.y, r.z, { receive: true });
    ramp.rotation.x = r.angle;
    planarUV(ramp, CARPET);
  }
  add(box(W * 2 + 0.4, 0.12, 0.25), M.trim, 0, C.rampH - 0.04, C.stageEdge - 0.08);
  const edgeNeon = add(box(W * 2, 0.06, 0.06), neon('#ffd23f'), 0, -0.2, C.stageEdge + 0.06);
  // 受け皿（暗い穴）とフロントパネル
  add(box(W * 2 + 1.2, 0.3, 2.6), M.dark, 0, -3.0, C.stageEdge + 1.3);
  const fascia = add(box(W * 2 + 1.6, 3.6, 0.4), M.lattice, 0, -1.6, C.stageEdge + 2.5);
  planarFront(fascia, 1.2);
  add(box(W * 2 + 1.7, 0.16, 0.16), M.trim, 0, 0.24, C.stageEdge + 2.72);
  add(box(W * 2 + 1.6, 0.05, 0.05), neon('#ffb52e'), 0, 0.1, C.stageEdge + 2.76);
  {
    // 払い出し口の札
    const plate = add(new RoundedBoxGeometry(4.6, 1.0, 0.12, 3, 0.05), new THREE.MeshStandardMaterial({ color: '#6d0f2b', metalness: 0.3, roughness: 0.4 }), 0, -0.45, C.stageEdge + 2.72);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: signTex('PAYOUT', 1024, 256, 150), transparent: true, depthWrite: false }));
    plane.position.set(0, 0, 0.08);
    plate.add(plane);
  }
  // ピン盤の背面
  add(box(W * 2, C.boardTop + 0.2, 0.1), M.backdrop, 0, C.boardTop / 2, C.laneZ0 - 0.06);
  // 手前ガラス
  const glassH = C.boardTop - C.boardBottom;
  add(box(W * 2, glassH, 0.06), M.glass, 0, C.boardBottom + glassH / 2, C.laneZ1 + 0.04);
  add(box(W * 2 + 0.3, 0.14, 0.14), M.trim, 0, C.boardBottom, C.laneZ1 + 0.08);
  // 左右の柱（上に玉ねぎ形のドーム）
  const pillarTop = C.boardTop + 1.3;
  for (const s of [-1, 1]) {
    planarFront(add(box(0.6, C.boardTop + 1.6, C.laneZ1 - C.laneZ0 + 0.5), M.lattice, s * (W + 0.3), pillarTop - (C.boardTop + 1.6) / 2, C.laneC, { shadow: true }), 0.6);
    add(box(0.09, C.boardTop, 0.09), M.trim, s * (W + 0.02), C.boardTop / 2 + 0.3, C.laneZ1 + 0.24);
    const dome = onionDome(M.turquoise, M.trim);
    dome.position.set(s * (W + 0.3), pillarTop, C.laneC + 0.5);
    scene.add(dome);
  }
  // 天井と、アーチ形の看板。頂上に魔法のランプ
  add(box(W * 2, 0.5, C.laneZ1 - C.laneZ0 + 0.5), M.cabinet, 0, C.boardTop + 0.25, C.laneC);
  const lamp = magicLamp(M.trim, M.ruby);
  const lampTip = new THREE.Vector3(), orbs = [];
  {
    const y = C.boardTop + 0.1, z = C.laneZ1 + 0.12;
    add(archBoard(W * 2 + 0.3, 1.25, 1.0, 0.16), M.trim, 0, y - 0.06, z - 0.06);
    add(archBoard(W * 2 + 0.05, 1.1, 0.95, 0.16), new THREE.MeshStandardMaterial({ color: '#a8125f', metalness: 0.25, roughness: 0.45 }), 0, y + 0.02, z);
    const mq = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, W / 2), new THREE.MeshBasicMaterial({ map: signTex('MEDAL PUSHER', 1024, 256, 110), transparent: true, depthWrite: false }));
    mq.position.set(0, y + 0.68, z + 0.18);
    scene.add(mq);
    lamp.position.set(0.2, y + 2.05, C.laneC + 0.6);
    scene.add(lamp);
    lampTip.copy(lamp.userData.tip).add(lamp.position);
    // 看板の上で光る3つの大玉。抽選中のビッグジュエルと同じ色が明滅する
    for (const [kind, x, dy, r] of [['topaz', -3.3, 2.0, 0.72], ['ruby', 0.2, 4.35, 0.72], ['sapphire', 3.3, 2.0, 0.72]]) {
      const mat = gemMaterial(JEWELS[kind].color, true);
      const orb = add(gemGeometry(r, true), mat, x, y + dy, C.laneC + 0.6);
      orbs.push({ kind, orb, mat });
    }
  }
  // ステージ横のガラス壁
  const sideLen = C.stageEdge - C.laneZ1;
  for (const s of [-1, 1]) {
    add(box(0.08, 2.4, sideLen), M.glass, s * (W + 0.04), 1.2, C.laneZ1 + sideLen / 2);
    add(box(0.14, 0.14, sideLen), M.trim, s * (W + 0.05), 2.4, C.laneZ1 + sideLen / 2);
  }
  // 床下（昇降口の縦穴を隠すスカート）
  add(box(W * 2 + 0.6, shaftD, C.stageEdge - C.stageBack), M.dark, 0, -shaftD / 2 - 0.5, (C.stageEdge + C.stageBack) / 2);

  // プッシャー
  const pusher = add(box(W * 2 - 0.16, C.pusherTop, 6), [M.cabinet, M.cabinet, M.pusher, M.cabinet, M.trim, M.cabinet], 0, C.pusherTop / 2, 0, { shadow: true, receive: true });
  planarUV(pusher, 1.2);
  const pusherNeon = add(box(W * 2 - 0.2, 0.05, 0.05), neon('#25e0d0'), 0, C.pusherTop - 0.04, 0);

  // ピン
  {
    const g = new THREE.CylinderGeometry(C.pinR, C.pinR, 1.94, 14);
    g.rotateX(Math.PI / 2);
    const im = new THREE.InstancedMesh(g, M.trim, sim0Pins().length);
    const m4 = new THREE.Matrix4();
    sim0Pins().forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(p.x, p.y, C.laneC)));
    im.castShadow = true;
    scene.add(im);
    const cap = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(C.pinR * 1.9, 0), M.turquoise, sim0Pins().length);
    sim0Pins().forEach((p, i) => cap.setMatrixAt(i, m4.makeTranslation(p.x, p.y, C.laneZ1 - 0.08)));
    scene.add(cap);
  }
  function sim0Pins() {
    const out = [];
    C.pinRows.forEach((y, i) => {
      const xs = i % 2 === 0 ? [-1, 0, 1] : [-1.5, -0.5, 0.5, 1.5];
      xs.forEach((k) => out.push({ x: k * C.pinPitch, y }));
    });
    return out;
  }
  // 吐き出し口とバー
  add(new RoundedBoxGeometry(2.4, 0.7, 2.0, 2, 0.12), M.cabinet, C.slotX, C.slotY + 1.05, C.laneC);
  const slotGlow = add(box(1.3, 0.08, 0.5), neon('#ffd23f'), C.slotX, C.slotY + 0.68, C.laneZ1 - 0.3);
  const barPivot = new THREE.Group();
  barPivot.position.set(0, C.pivotY, C.laneC);
  scene.add(barPivot);
  for (const s of [-1, 1]) {
    const b = add(new RoundedBoxGeometry(0.24, C.barLen, 1.8, 3, 0.1), M.ruby, s * C.barOff, -C.barLen / 2, 0, { shadow: true, parent: barPivot });
    b.castShadow = true;
  }
  add(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 16).rotateX(Math.PI / 2), M.chrome, 0, C.pivotY, C.laneC);

  // ---------- コイン（InstancedMesh：1ドローコール） ----------
  const coinGeo = new THREE.CylinderGeometry(C.coinR, C.coinR, C.coinHH * 2, 40, 1);
  const coins = new THREE.InstancedMesh(coinGeo, [M.gold, M.face, M.face], MAX_COINS);
  coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coins.castShadow = true; coins.receiveShadow = true;
  coins.frustumCulled = false;
  coins.count = 0;
  scene.add(coins);

  // ジュエル
  const ballMeshes = new Map();
  const gems = Object.fromEntries(Object.entries(JEWELS).map(([k, j]) => [k, { geo: gemGeometry(j.big ? C.ballBig : C.ballSmall, j.big), mat: gemMaterial(j.color, j.big) }]));

  // ---------- パーティクル ----------
  const PN = 400;
  const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3);
  const pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN), pBase = new Float32Array(PN * 3);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const spark = canvasTex(64, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
  });
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.35, map: spark, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  points.frustumCulled = false;
  scene.add(points);
  let pNext = 0;
  function burst(x, y, z, n, color, speed = 4, up = 2) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = pNext; pNext = (pNext + 1) % PN;
      pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2, b = Math.random() * speed;
      pVel[i * 3] = Math.cos(a) * b; pVel[i * 3 + 1] = Math.random() * speed * 0.6 + up; pVel[i * 3 + 2] = Math.sin(a) * b;
      pLife[i] = rnd(0.5, 1.0);
      pBase[i * 3] = c.r; pBase[i * 3 + 1] = c.g; pBase[i * 3 + 2] = c.b;
    }
  }
  function updateParticles(dt) {
    for (let i = 0; i < PN; i++) {
      if (pLife[i] <= 0) { pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0; continue; }
      pLife[i] -= dt;
      pVel[i * 3 + 1] -= 9 * dt;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      const k = Math.max(0, Math.min(1, pLife[i] * 1.6));
      pCol[i * 3] = pBase[i * 3] * k; pCol[i * 3 + 1] = pBase[i * 3 + 1] * k; pCol[i * 3 + 2] = pBase[i * 3 + 2] * k;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  // ---------- ゲーム状態 ----------
  let audio = null, muted = false;
  const state = {
    credits: START_CREDITS,
    best: Math.max(START_CREDITS, +store.get(BEST_KEY) || 0),
    won: 0,
    over: false,
  };
  let combo = 0, comboT = 0, lastPayoutT = 0, flash = 0;
  let nextSmall = 3, nextBig = 20, hold = false, holdT = 0, simTime = 0;
  const progress = newProgress(readProgress());
  function readProgress() { try { return JSON.parse(store.get(PROGRESS_KEY)); } catch { return null; } }
  const saveProgress = () => store.set(PROGRESS_KEY, JSON.stringify(progress));
  const emit = () => ui.update({ ...state, red: Math.floor(progress.red), blue: Math.floor(progress.blue), keys: progress.keys, pos: progress.pos });
  const pan = (x) => Math.max(-1, Math.min(1, x / 7));

  const hooks = {
    dispense() { audio?.dispense(); },
    payout(c, p, quiet) {
      state.credits++; state.won++;
      if (state.credits > state.best) { state.best = state.credits; store.set(BEST_KEY, state.best); }
      lastPayoutT = simTime;
      if (!quiet) {
        combo = comboT > 0 ? combo + 1 : 0; comboT = 0.6;
        audio?.payout(combo, pan(p.x));
        burst(p.x, 0.2, C.stageEdge + 0.3, 6, '#ffd23f', 2.5, 2.5);
        navigator.vibrate?.(8);
      } else {
        burst(p.x, p.y + 0.3, p.z, 5, '#ffd23f', 1.5, 3);
      }
      ui.bump?.();
      emit();
    },
    bonusCoin(x, y) {
      burst(x, y, C.laneZ1, 8, '#fff4a0', 2, 1);
      audio?.bonusCoin(pan(x));
    },
    ballSpawn(b) {
      audio?.ballSpawn(b.big);
      if (b.big) ui.banner(`ビッグ${JEWELS[b.kind].name}!`, 'big', '落とせばジャックポットチャンス');
    },
    ballOut(b, p) {
      burst(p.x, 0.5, C.stageEdge + 0.3, b.big ? 90 : 36, JEWELS[b.kind].color, 6, 4);
      audio?.jewelOut(b.big);
      lotQueue.push(b.kind);
      lastPayoutT = simTime;
      navigator.vibrate?.(b.big ? [30, 40, 30] : 20);
    },
    push() {
      audio?.push();
      ui.banner('BONUS PUSH!', 'small', 'プッシャーが奥まで伸びる');
      flash = Math.max(flash, 0.6);
    },
    tower(phase, info) {
      if (phase === 'open') { audio?.door(); }
      if (phase === 'rise') { audio?.rumble(4.8); ui.banner('MEDAL TOWER!', 'big', 'テーブルの下からせり上がる！'); }
      if (phase === 'placed') { audio?.clink(10, 1.4); burst(C.towerX, 2.5, C.towerZ, 40, '#ffd23f', 3, 3); }
      if (phase === 'break') {
        const p = info;
        ui.banner('TOWER BREAK!!', 'big', `${sim.towerLayout.coins.length} 枚のメダルが崩れ落ちる！`);
        audio?.bonus(true); audio?.rumble(1.6);
        for (let i = 0; i < 18; i++) audio?.clink(10, rnd(0.8, 1.4), rnd(-0.6, 0.6), i * 0.04);
        burst(p.x, p.y, p.z, 120, '#ffd23f', 6, 4);
        flash = 2.5;
        navigator.vibrate?.([60, 40, 60, 40, 120]);
      }
    },
    towerLayer(i) { audio?.towerLayer(i); },
  };
  // ---------- ジュエルの抽選（落ちた順に1つずつ） ----------
  const lotQueue = [];
  let lot = null, lotWait = 0, towerWant = 0;
  function startLottery(kind) {
    const table = lotteryFor(kind);
    if (!table) { finishLottery(kind, null); return; }
    const n = table.list.length, hit = drawLottery(table);
    // 当たりのマスでちょうど止まるコマ送り。だんだん遅くする
    const start = Math.floor(Math.random() * n), laps = JEWELS[kind].big ? 5 : 3;
    lot = { kind, table, hit, at: start, left: laps * n + ((hit - start) % n + n) % n, t: 0, done: false };
    showLottery();
  }
  const showLottery = () => ui.lottery(lot && {
    title: lot.table.title, cells: lot.table.list.map((c) => c.label), at: lot.at, done: lot.done, color: JEWELS[lot.kind].color,
  });
  function updateLottery(dt) {
    if (lotWait > 0) lotWait -= dt;
    if (!lot) {
      if (lotQueue.length && lotWait <= 0) startLottery(lotQueue.shift());
      return;
    }
    lot.t -= dt;
    if (lot.t > 0) return;
    if (lot.done) { const { kind, table, hit } = lot; lot = null; showLottery(); finishLottery(kind, table.list[hit]); return; }
    if (lot.left === 0) { lot.done = true; lot.t = 0.7; audio?.lotteryHit(); showLottery(); return; }
    lot.left--;
    lot.at = (lot.at + 1) % lot.table.list.length;
    lot.t = 0.05 + (lot.left < 8 ? (8 - lot.left) * 0.035 : 0);
    audio?.tick(lot.left);
    showLottery();
  }
  function finishLottery(kind, cell) {
    const r = resolve(progress, kind, cell);
    saveProgress(); emit();
    ui.banner(r.title, r.big ? 'big' : 'small', r.sub);
    lotWait = r.big ? 1.6 : 0.8;
    lastPayoutT = simTime;
    if (r.coins || r.tower || r.push) audio?.bonus(r.big); else audio?.key(!!cell?.key);
    if (r.big) {
      flash = 1.8;
      burst(lampTip.x, lampTip.y, lampTip.z, 90, '#ffd23f', 5, 5);
      navigator.vibrate?.([60, 40, 60]);
    }
    if (r.coins) sim.queueBonus(r.coins, r.coins > 60 ? 0.06 : 0.09);
    if (r.push) sim.queuePush(r.push);
    towerWant += r.tower;
  }
  // 待っているタワーを、出せるようになったら出す（プッシャーが伸びている間は待つ）
  function updateTowerWant() {
    if (towerWant > 0 && sim.towerReady() && !sim.pushing && sim.startTower()) towerWant--;
  }
  const sim = createSim(RAPIER, hooks);
  sim.fillStage(170);
  sim.fillJewels(['pink', 'yellow', 'green', 'purple', 'pink', 'yellow', pickJewel(true)]);
  sim.stats.payouts = 0;

  // ---------- 入力 ----------
  function ensureAudio() {
    if (!audio) { audio = createAudio(); audio?.setMuted(muted); }
    audio?.resume();
  }
  function drop() {
    ensureAudio();
    if (state.over) return false;
    if (state.credits <= 0) return false;
    if (!sim.dropCoin()) return false;
    state.credits--;
    feedJackpot(progress);
    if (sim.stats.dropped % 10 === 0) saveProgress();
    emit();
    return true;
  }

  // ---------- カメラ ----------
  let vw = 1, vh = 1;
  const camBase = new THREE.Vector3(), camTarget = new THREE.Vector3();
  const fitPts = [];
  for (const sx of [-1, 1]) {
    fitPts.push(new THREE.Vector3(sx * 1.5, C.boardTop + 5.2, C.laneC));
    fitPts.push(new THREE.Vector3(sx * (W + 0.6), C.boardTop + 3.2, C.laneZ1));
    fitPts.push(new THREE.Vector3(sx * (W + 0.5), -1.05, C.stageEdge + 2.7));
    fitPts.push(new THREE.Vector3(sx * (W + 0.5), 0, C.laneZ1));
  }
  function fitCamera() {
    const aspect = vw / vh;
    camera.aspect = aspect;
    camera.fov = aspect < 0.8 ? 38 : 34;
    const elev = THREE.MathUtils.degToRad(aspect < 0.8 ? 36 : 31);
    camTarget.set(0, 4.8, 3.2);
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const v = new THREE.Vector3();
    camera.clearViewOffset();
    let ext;
    for (let d = 8; d < 140; d += 0.25) {
      camera.position.copy(camTarget).addScaledVector(dir, d);
      camera.lookAt(camTarget);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of fitPts) { v.copy(p).project(camera); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      ext = { x0, x1, y0, y1 };
      if (x1 - x0 < 1.94 && y1 - y0 < 1.92) break;
    }
    camBase.copy(camera.position);
    // 内容が画面中央に来るようにずらす
    camera.setViewOffset(vw, vh, ((ext.x0 + ext.x1) / 2) * vw / 2, -((ext.y0 + ext.y1) / 2) * vh / 2, vw, vh);
    camera.updateProjectionMatrix();
  }
  function resize(w, h) {
    vw = Math.max(1, w); vh = Math.max(1, h);
    renderer.setSize(vw, vh, false);
    fitCamera();
  }

  // ---------- ループ ----------
  const towerM = new THREE.Matrix4();
  const towerLocal = sim.towerLayout.coins.map((c) => ({
    layer: c.layer,
    m: new THREE.Matrix4().compose(new THREE.Vector3(c.x, c.y, c.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw), new THREE.Vector3(1, 1, 1)),
  }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let puffT = 0;
  let last = performance.now(), raf = 0, slowFrames = 0, frames = 0, disposed = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    simTime += dt;

    // 品質の自動調整（重い端末では影と解像度を落とす）
    frames++;
    if (dt > 0.03) slowFrames++;
    if (frames === 120) {
      if (slowFrames > 50 && renderer.shadowMap.enabled) {
        renderer.shadowMap.enabled = false;
        pixelRatio = Math.min(pixelRatio, 1.25);
        renderer.setPixelRatio(pixelRatio);
        resize(vw, vh);
        scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
      }
      frames = slowFrames = 0;
    }

    if (hold) { holdT -= dt; if (holdT <= 0 && drop()) holdT = 0.14; }

    // ジュエルの補充。小は数を保ち、ビッグは1つ落ちてから少し間をあけて次を出す
    if (!state.over) {
      const bigs = sim.balls.filter((b) => b.big).length;
      nextSmall -= dt;
      if (nextSmall <= 0 && sim.balls.length - bigs < SMALL_JEWELS) nextSmall = sim.spawnBall(pickJewel(false)) ? rnd(4, 8) : 0.3;
      nextBig = bigs ? Math.max(nextBig - dt, 12) : nextBig - dt;
      if (nextBig <= 0) nextBig = sim.spawnBall(pickJewel(true)) ? 30 : 0.3;
    }
    updateLottery(dt);
    updateTowerWant();

    sim.advance(dt);

    // 衝突音（大きいものから数個だけ）
    if (sim.impacts.length) {
      if (audio) {
        sim.impacts.sort((a, b) => b.v - a.v);
        for (const e of sim.impacts.slice(0, 4)) {
          const k = e.a + '|' + e.b, has = (s) => e.a === s || e.b === s, pn = pan(e.x);
          if (has('ball')) audio.ballHit(e.v, e.big, pn);
          else if (has('pin')) audio.pin(e.v, 0.9 + (e.y / 10) * 0.4, pn);
          else if (has('bar')) audio.bar(e.v, pn);
          else if (k === 'coin|coin') audio.clink(e.v, rnd(0.9, 1.15), pn);
          else if (has('floor') || has('pusher') || has('tower')) audio.land(e.v, rnd(0.9, 1.1), pn);
          else if (has('glass') || has('wall')) audio.clink(e.v * 0.5, 1.3, pn);
        }
      }
      sim.impacts.length = 0;
    }
    if (comboT > 0) comboT -= dt;

    // ゲームオーバー判定: クレジット0、抽選や演出が残っていない、しばらく払い出しなし（ステージのジュエルは残っていてよい）
    if (!state.over && state.credits <= 0 && !sim.bonusQueue.length && !lot && !lotQueue.length && !sim.pushQueue && !sim.pushing && !towerWant && !sim.towerBusy() &&
        !sim.balls.some((b) => b.age < 6) &&
        sim.coins.every((c) => !c.locked) && simTime - lastPayoutT > 8) {
      state.over = true; emit();
    }

    // ---- 描画同期 ----
    let n = 0;
    for (const c of sim.coins) {
      if (n >= MAX_COINS) break;
      const t = c.body.translation(), r = c.body.rotation();
      m4.compose(pv.set(t.x, t.y, t.z), q.set(r.x, r.y, r.z, r.w), one);
      coins.setMatrixAt(n++, m4);
    }
    // 立っているタワー（剛体）を構成するコイン。積み上げ中は積んだ段まで描く
    const T = sim.tower;
    const drawTower = (body, layers) => {
      const tp = body.translation(), tq = body.rotation();
      towerM.compose(pv.set(tp.x, tp.y, tp.z), q.set(tq.x, tq.y, tq.z, tq.w), one);
      for (let i = 0; i < towerLocal.length && n < MAX_COINS; i++) {
        if (towerLocal[i].layer >= layers) continue;
        coins.setMatrixAt(n++, m4.multiplyMatrices(towerM, towerLocal[i].m));
      }
    };
    if (T.body) drawTower(T.body, T.layer);
    for (const RT of sim.rigidTowers) drawTower(RT.body, C.towerLayers);
    coins.count = n;
    coins.instanceMatrix.needsUpdate = true;

    for (const b of sim.balls) {
      let mesh = ballMeshes.get(b.id);
      if (!mesh) {
        mesh = new THREE.Mesh(gems[b.kind].geo, gems[b.kind].mat);
        mesh.castShadow = true;
        scene.add(mesh); ballMeshes.set(b.id, mesh);
      }
      const t = b.body.translation(), r = b.body.rotation();
      mesh.position.set(t.x, t.y, t.z); mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    for (const [id, mesh] of ballMeshes) {
      if (!sim.balls.some((b) => b.id === id)) { scene.remove(mesh); ballMeshes.delete(id); }
    }

    pusher.position.z = sim.pusherZ - 3;
    pusherNeon.position.z = sim.pusherZ - 0.02;
    barPivot.rotation.z = sim.barAngle;
    elevator.position.y = sim.elevY - 0.1;
    for (const { sx, m } of hatches) m.position.x = C.towerX + sx * (hh / 2 + sim.hatchOpen * hh * 1.05);
    audio?.motor(Math.abs(Math.cos((sim.t / C.pusherT) * Math.PI * 2)));

    // 光の演出
    const tt = simTime;
    slotGlow.material.emissiveIntensity = sim.canDrop() && state.credits > 0 ? 2.4 : 0.4;
    flash = Math.max(0, flash - dt);
    const strobe = flash > 0 ? (Math.sin(tt * 40) > 0 ? 1 : 0.2) : 0;
    edgeNeon.material.emissive.setHSL(flash > 0 ? (tt * 1.5) % 1 : 0.1 + Math.sin(tt * 1.6) * 0.025, 1, 0.55);
    lamp.rotation.z = flash > 0 ? Math.sin(tt * 30) * 0.05 : 0;
    for (const { kind, orb, mat } of orbs) {
      orb.rotation.y = tt * 0.6;
      const on = flash > 0 || lot?.kind === kind;
      mat.emissiveIntensity = on ? 0.9 + Math.sin(tt * 18) * 0.6 : 0.5 + Math.sin(tt * 2 + orb.position.x) * 0.15;
    }
    // ランプの口からこぼれる光の粒
    puffT -= dt;
    if (puffT <= 0) { puffT = flash > 0 ? 0.03 : 0.16; burst(lampTip.x, lampTip.y, lampTip.z, 1, flash > 0 ? '#ffd23f' : '#6fd8ff', 0.7, 2.6); }
    boardLight.intensity = 30 + strobe * 120;
    boardLight.color.setHSL(flash > 0 ? (tt * 2) % 1 : 0.08, 0.8, 0.65);
    fascia.material.emissive.setRGB(strobe * 0.3, strobe * 0.1, strobe * 0.25);

    camera.position.copy(camBase);
    camera.lookAt(camTarget);

    updateParticles(dt);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  emit();

  const api = {
    drop,
    setHold(v) { hold = v; holdT = 0; if (v) ensureAudio(); },
    setMuted(v) { muted = v; audio?.setMuted(v); },
    resize,
    restart() {
      state.credits = START_CREDITS; state.over = false; state.won = 0; lastPayoutT = simTime;
      emit();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      saveProgress();
      audio?.close();
      renderer.dispose();
      pmrem.dispose();
      sim.world.free();
    },
    sim, state, progress,
    debug: {
      jewel: (kind) => { ensureAudio(); return sim.spawnBall(kind); },
      win: (kind) => { ensureAudio(); lotQueue.push(kind); },
      push: () => { ensureAudio(); sim.queuePush(1); },
      tower: () => { ensureAudio(); towerWant++; },
      bonus: (n) => { ensureAudio(); sim.queueBonus(n); },
      credits: (n) => { state.credits += n; emit(); },
      fill: (n) => sim.fillStage(n, 1.5),
    },
  };
  return api;
}
