// 描画（three.js）とゲーム進行。物理は physics.js（Rapier）。
import * as THREE from 'three';
import { loadPhysics } from './rapier.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ITEMS, newPurse, earn, nextMinutes } from './shop.js';
import { createShop } from './shop3d.js';
import { createJackpot } from './jackpot.js';
import { createTreasure } from './treasure.js';
import { mergeStatic } from './merge.js';
import { countIn, countOut, countBoard, luckOf, payRate } from './balance.js';
import { createSim, useMachine, C, plugX, bonusOutline, bonusRamp, drumOutline, rampPose, floorPieces, towerShaftDepth, towerMax } from './physics.js';
import { createAudio } from './audio.js';
import { JEWELS, pickJewel, newProgress, loadPending, feedJackpot, lotteryFor, drawLottery, resolve, PUSH_COINS, PUSH_AGAIN, PUSH_CHAIN, TOWER, DICE_REFUND, WIDE_MAX } from './jewels.js';
import { planTrip, settleTrip, DICE_MAX, FACES } from './story.js';
import { machineOf } from './machines.js';
import { START_CREDITS, loadCredits, saveCredits, loadMachine, saveMachine } from './save.js';
import { PAL, usePalette, canvasTex, starTile, coinFace, palaceTex, desertTex, signTex, planarUV, onionDome, magicLamp, archBoard, gemGeometry, gemMaterial, gateLeaf, discTex, slab, dieMaterials } from './theme.js';

const MAX_COINS = 1400;
const BEST_KEY = 'medal-best', PURSE_KEY = 'medal-purse';
const DISC_VIEW_TOP = 88;    // 円盤の拡大表示の上端（px）
const BONUS_JEWELS = 10;     // ボーナスプッシャーの台に載せる小ジュエルの数
const REWARD_REST = 1.8;     // ごほうびの最後の1つが出てから、次の画面を開くまで台を見せる秒数
const MAX_SMALL = 26;        // 小ジュエルが台全体でこの数になったら、補充を待たせる
const rnd = (a, b) => a + Math.random() * (b - a);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// 選んだ台を作る。読み込みを待つ間に ui.cancelled() が true になったら、作らずに null を返す
export async function createGame(canvas, ui, machineId) {
  const RAPIER = await loadPhysics();
  if (ui.cancelled?.()) return null;
  const machine = machineOf(machineId);
  useMachine(machine);
  usePalette(machine.pal);

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true; // ボーナスプッシャーの押し台を壁の所で切る

  const scene = new THREE.Scene();
  scene.background = desertTex();
  scene.fog = new THREE.Fog(PAL.night, 40, 90);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35; // 映り込みの光。強いと金とジュエルが白っぽくなり、0 だと金の影が真っ黒になる

  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 200);

  const skyLight = new THREE.HemisphereLight('#cfc4ff', '#4a2438', 0.9);
  scene.add(skyLight);
  const sun = new THREE.DirectionalLight('#fff4e0', 2.2);
  sun.position.set(-6, 22, 14);
  sun.target.position.set(0, 0, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 5, far: 50 });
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
  // 城の入口をピン盤の絵の座標に直したもの（絵は幅 halfW*2、高さ boardTop+0.2 の板に貼る）
  const gateH = C.gateTop - C.pusherTop;
  const pxX = 1024 / (C.halfW * 2), pxY = 1024 / (C.boardTop + 0.2);
  const GATE_PX = { half: C.gateHalf * pxX, h: gateH * pxY, sill: 1024 - (C.pusherTop + 0.1) * pxY };
  const M = {
    gold: new THREE.MeshStandardMaterial({ color: '#f0be4a', metalness: 0.9, roughness: 0.28 }),
    face: new THREE.MeshStandardMaterial({ map: coinFace(false), bumpMap: coinFace(true), bumpScale: 1.4, metalness: 0.85, roughness: 0.3 }),
    carpet: new THREE.MeshStandardMaterial({ map: starTile({ bg: PAL.teal, fill: PAL.crimson, inner: PAL.inner, line: '#e0a53c' }), roughness: 0.85 }),
    pusher: new THREE.MeshStandardMaterial({ map: starTile({ bg: PAL.pusher[0], fill: PAL.pusher[1], inner: PAL.pusher[2], line: '#ffe08a' }), roughness: 0.3, metalness: 0.35 }),
    trim: new THREE.MeshStandardMaterial({ color: '#ffcf5e', metalness: 1, roughness: 0.2 }),
    ruby: new THREE.MeshStandardMaterial({ color: '#ff2f55', metalness: 0.4, roughness: 0.15, emissive: '#7a0a24' }),
    turquoise: new THREE.MeshStandardMaterial({ color: '#13b5b1', metalness: 0.45, roughness: 0.25, emissive: '#04403f' }),
    cabinet: new THREE.MeshStandardMaterial({ color: PAL.lapis, metalness: 0.25, roughness: 0.5, envMapIntensity: 0.45 }),
    lattice: new THREE.MeshStandardMaterial({ map: starTile({ bg: PAL.lapisDark, fill: PAL.lapis, inner: PAL.lapisDark, line: '#d9a03a', lw: 9 }), metalness: 0.3, roughness: 0.45, envMapIntensity: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0c0a24', roughness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.1, metalness: 0.2, roughness: 0.05, depthWrite: false }),
    backdrop: new THREE.MeshStandardMaterial({ map: palaceTex(GATE_PX), alphaTest: 0.5, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.8 }),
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
  const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
  // 手すりや縁どり用の、端まで丸い棒。いちばん長い辺の向きに伸びる
  const bar = (w, h, d) => {
    const len = Math.max(w, h, d), r = Math.min(w, h, d) * 0.55;
    const g = new THREE.CapsuleGeometry(r, len - r * 2, 6, 14);
    if (len === w) g.rotateZ(Math.PI / 2); else if (len === d) g.rotateX(Math.PI / 2);
    return g;
  };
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
  add(rbox(W * 2 + 0.4, 0.12, 0.25, 0.055), M.trim, 0, C.rampH - 0.04, C.stageEdge - 0.08);
  const edgeNeon = add(bar(W * 2, 0.06, 0.06), neon('#ffd23f'), 0, -0.2, C.stageEdge + 0.06);
  // 受け皿（暗い穴）とフロントパネル
  add(box(W * 2 + 1.2, 0.3, 2.6), M.dark, 0, -3.0, C.stageEdge + 1.3);
  const fascia = add(rbox(W * 2 + 1.6, 3.6, 0.4, 0.18), M.lattice, 0, -1.6, C.stageEdge + 2.5);
  planarFront(fascia, 1.2);
  add(bar(W * 2 + 1.7, 0.16, 0.16), M.trim, 0, 0.24, C.stageEdge + 2.72);
  add(bar(W * 2 + 1.6, 0.05, 0.05), neon('#ffb52e'), 0, 0.1, C.stageEdge + 2.76);
  {
    // 払い出し口の札
    const plate = add(new RoundedBoxGeometry(4.6, 1.0, 0.12, 3, 0.05), new THREE.MeshStandardMaterial({ color: '#6d0f2b', metalness: 0.3, roughness: 0.4 }), 0, -0.45, C.stageEdge + 2.72);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: signTex('PAYOUT', 1024, 256, 150), transparent: true, depthWrite: false }));
    plane.position.set(0, 0, 0.08);
    plate.add(plane);
  }
  // ピン盤の背面
  add(box(W * 2, C.boardTop + 0.2, 0.1), M.backdrop, 0, C.boardTop / 2, C.laneZ0 - 0.06);
  // 城の入口: 灯りのともった通路と、内側へ開く両開きの扉
  add(box(C.gateHalf * 2 + 0.3, gateH + 0.5, 2.6), new THREE.MeshStandardMaterial({ color: '#5a2410', emissive: '#ff9a3c', emissiveIntensity: 0.55, side: THREE.BackSide }), 0, C.pusherTop + gateH / 2, C.laneZ0 - 1.45);
  const doorMat = new THREE.MeshStandardMaterial({ color: PAL.sign, metalness: 0.35, roughness: 0.4, side: THREE.DoubleSide });
  const doors = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    hinge.position.set(s * C.gateHalf, C.pusherTop + 0.02, C.laneZ0 - 0.07);
    hinge.add(new THREE.Mesh(gateLeaf(s, C.gateHalf, gateH), doorMat));
    add(new THREE.SphereGeometry(0.08, 12, 8), M.trim, -s * (C.gateHalf - 0.17), gateH * 0.42, 0.04, { parent: hinge });
    add(bar(0.05, gateH * 0.5, 0.03), M.trim, -s * C.gateHalf * 0.5, gateH * 0.3, 0.02, { parent: hinge });
    scene.add(hinge);
    return { s, hinge };
  });
  let doorOpen = 0;
  // 手前ガラス
  const glassH = C.boardTop - C.boardBottom;
  add(box(W * 2, glassH, 0.06), M.glass, 0, C.boardBottom + glassH / 2, C.laneZ1 + 0.04);
  add(bar(W * 2 + 0.3, 0.14, 0.14), M.trim, 0, C.boardBottom, C.laneZ1 + 0.08);
  // 左右の柱（上に玉ねぎ形のドーム）
  const pillarTop = C.boardTop + 1.3;
  for (const s of [-1, 1]) {
    planarFront(add(rbox(0.6, C.boardTop + 1.6, C.laneZ1 - C.laneZ0 + 0.5, 0.12), M.lattice, s * (W + 0.3), pillarTop - (C.boardTop + 1.6) / 2, C.laneC, { shadow: true }), 0.6);
    add(bar(0.09, C.boardTop, 0.09), M.trim, s * (W + 0.02), C.boardTop / 2 + 0.3, C.laneZ1 + 0.24);
    const dome = onionDome(M.turquoise, M.trim);
    dome.position.set(s * (W + 0.3), pillarTop, C.laneC + 0.5);
    scene.add(dome);
  }
  // 天井と、アーチ形の看板。頂上に魔法のランプ
  add(rbox(W * 2, 0.5, C.laneZ1 - C.laneZ0 + 0.5, 0.1), M.cabinet, 0, C.boardTop + 0.25, C.laneC);
  const lamp = magicLamp(M.trim, M.ruby);
  const lampTip = new THREE.Vector3(), orbs = [];
  {
    const y = C.boardTop + 0.1, z = C.laneZ1 + 0.12;
    add(archBoard(W * 2 + 0.3, 1.25, 1.0, 0.16), M.trim, 0, y - 0.06, z - 0.06);
    add(archBoard(W * 2 + 0.05, 1.1, 0.95, 0.16), new THREE.MeshStandardMaterial({ color: PAL.sign, metalness: 0.25, roughness: 0.45 }), 0, y + 0.02, z);
    const mq = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, W / 2), new THREE.MeshBasicMaterial({ map: signTex(machine.sign, 1024, 256, 110), transparent: true, depthWrite: false }));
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
    add(bar(0.14, 0.14, sideLen), M.trim, s * (W + 0.05), 2.4, C.laneZ1 + sideLen / 2);
  }
  // 横穴: 壁の外の箱、赤く光る中、光るふち。フタは、壁の板と床の切りこみをふさぐ板が一緒に、箱の奥から出てくる
  const holeRim = neon('#ff3b30');
  const plugs = [-1, 1].map((s) => {
    const { len, z1, h, bite } = C.hole, z = z1 - len / 2, inner = s * (W - bite);
    const pit = new THREE.MeshStandardMaterial({ color: '#3a0610', emissive: '#d0142c', emissiveIntensity: 0.6, roughness: 0.9 });
    const lid = new THREE.MeshStandardMaterial({ color: '#ffcf5e', metalness: 0.5, roughness: 0.35, emissive: '#c07a10', emissiveIntensity: 0.45 });
    add(rbox(1.1, h + 0.75, len + 0.3, 0.06), M.lattice, s * (W + 0.75), h / 2 - 0.2, z);
    add(box(0.06, h + 0.45, len), pit, s * (W + 0.17), h / 2 - 0.225, z);
    add(box(bite + 0.2, 0.06, len), pit, s * (W - bite / 2 + 0.1), -0.46, z);
    add(bar(0.09, 0.09, len + 0.1), holeRim, s * (W + 0.02), h + 0.03, z);
    add(box(0.07, 0.03, len + 0.14), holeRim, inner - s * 0.035, 0.012, z);
    for (const e of [-1, 1]) {
      add(bar(0.09, h, 0.09), holeRim, s * (W + 0.02), h / 2, z + e * (len / 2 + 0.02));
      add(box(bite, 0.03, 0.07), holeRim, s * (W - bite / 2), 0.012, z + e * (len / 2 + 0.035));
    }
    const m = new THREE.Group();
    add(box(0.1, h - 0.02, len - 0.04), lid, 0, h / 2, z, { parent: m });
    add(box(bite + 0.1, 0.08, len - 0.04), lid, -s * bite / 2, -0.04, z, { parent: m, receive: true });
    scene.add(m);
    return { s, m };
  });
  // ---------- 左: ボーナスプッシャー ----------
  const BP = C.bonus;
  // bonusG: 左の台ぜんぶ。カギがそろった時に左へよける
  const bonusG = new THREE.Group(), drum = new THREE.Group(), drumClip = new THREE.Plane(new THREE.Vector3(1, 0, 0), -(BP.back + 0.02));
  scene.add(bonusG);
  {
    const put = (geo, mat, x, y, z, o) => add(geo, mat, x, y, z, { parent: bonusG, ...o });
    const w = -5.3 - BP.back, cx = (-5.3 + BP.back) / 2, d = BP.halfZ * 2;
    planarFront(put(rbox(w, BP.y + 3.2, d + 0.2, 0.25), M.lattice, cx, (BP.y - 3.5) / 2 - 0.1, BP.z, { shadow: true }), 1.2);
    const top = put(slab(bonusOutline(48), 0.3), [M.carpet, M.trim], 0, BP.y, BP.z, { shadow: true, receive: true });
    planarUV(top, 1.5);
    // 縁の手前の上り坂と、縁に沿った金の棒
    {
      const line = bonusRamp(48), pos = [], idx = [];
      for (const { a, b } of line) pos.push(a[0], 0.004, a[1], b[0], BP.rampH, b[1]);
      for (let i = 0; i < line.length - 1; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(line.length * 4), 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      // 坂の始まりが台の床と重なってちらつかないよう、手前に描く
      const rampMat = Object.assign(M.carpet.clone(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 });
      planarUV(put(g, rampMat, 0, BP.y, BP.z, { receive: true }), 1.5);
      // 坂の前面と、左右の端の三角の面
      const front = new THREE.BufferGeometry(), fp = [];
      for (const { b } of line) fp.push(b[0], BP.rampH, b[1], b[0], -0.01, b[1]);
      const fi = [...idx];
      for (const [{ a, b }, flip] of [[line[0], true], [line.at(-1), false]]) {
        const k = fp.length / 3;
        fp.push(a[0], 0, a[1], b[0], 0, b[1], b[0], BP.rampH, b[1]);
        fi.push(k, flip ? k + 2 : k + 1, flip ? k + 1 : k + 2);
      }
      front.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
      front.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((fp.length / 3) * 2), 2));
      front.setIndex(fi);
      front.computeVertexNormals();
      put(front, M.trim, 0, BP.y, BP.z);
      const lip = new THREE.CatmullRomCurve3(line.map(({ b }) => new THREE.Vector3(b[0], BP.rampH - 0.035, b[1])));
      put(new THREE.TubeGeometry(lip, 64, 0.05, 10), M.trim, 0, BP.y, BP.z, { shadow: true });
    }
    // 前後の低いガラスと金の手すり
    for (const s of [-1, 1]) {
      const z = BP.z + s * (BP.halfZ + 0.05), rw = -5.0 - BP.back;
      put(box(rw, 1.2, 0.05), M.glass, (-5.0 + BP.back) / 2, BP.y + 0.6, z);
      put(bar(rw + 0.1, 0.1, 0.1), M.trim, (-5.0 + BP.back) / 2, BP.y + 1.2, z);
      put(bar(0.1, 1.2, 0.1), M.trim, -5.0, BP.y + 0.6, z);
    }
    // 奥の壁と、押し台が出てくる口
    put(rbox(0.3, BP.wallH + 0.3, d + 0.2, 0.08), M.lattice, BP.back - 0.16, BP.y + BP.wallH / 2 - 0.1, BP.z, { shadow: true, receive: true });
    put(bar(0.14, 0.14, d + 0.2), M.trim, BP.back - 0.12, BP.y + BP.wallH + 0.05, BP.z);
    put(box(0.04, BP.drumH + 0.08, d - 0.1), M.dark, BP.back, BP.y + BP.drumH / 2 + 0.04, BP.z);
    // 押し台。壁より奥にある部分は描かない
    drum.position.set(0, BP.y, BP.z);
    bonusG.add(drum);
    const clippingPlanes = [drumClip];
    const clip = (m) => Object.assign(m.clone(), { clippingPlanes, clipShadows: true });
    const block = put(slab(drumOutline(48), BP.drumH - 0.02), [clip(M.pusher), clip(new THREE.MeshStandardMaterial({ color: PAL.sign, metalness: 0.4, roughness: 0.35 }))], 0, BP.drumH, 0, { parent: drum, shadow: true, receive: true });
    planarUV(block, 1.2);
    const rim = drumOutline().slice(1, -1).map(([x, z]) => new THREE.Vector3(x, BP.drumH, z));
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), 64, 0.08, 12), clip(M.trim), 0, 0, 0, { parent: drum });
    const sign = put(new RoundedBoxGeometry(w + 0.1, 1.0, 0.12, 3, 0.05), new THREE.MeshStandardMaterial({ color: PAL.sign, metalness: 0.3, roughness: 0.4 }), cx, BP.y - 0.75, BP.z + BP.halfZ + 0.16);
    const txt = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: signTex('BONUS PUSHER', 1024, 256, 120), transparent: true, depthWrite: false }));
    txt.position.z = 0.08; sign.add(txt);
  }

  // ---------- 右: 円盤抽選機 ----------
  const DC = C.disc;
  const discG = new THREE.Group();
  const discFaces = {};
  const discMat = new THREE.MeshStandardMaterial({ metalness: 0.2, roughness: 0.4 });
  const setDiscFace = (kind, t = lotteryFor(kind)) => {
    discMat.map = discFaces[kind + t.holes] ??= discTex(t.holes.map((i) => t.list[i]), DC.ring, DC.r, DC.holeR);
    discMat.needsUpdate = true;
  };
  setDiscFace('ruby');
  {
    const s = new THREE.Shape(); s.absarc(0, 0, DC.r, 0, Math.PI * 2);
    for (let i = 0; i < DC.n; i++) {
      const a = (i / DC.n) * Math.PI * 2, h = new THREE.Path();
      h.absarc(Math.cos(a) * DC.ring, -Math.sin(a) * DC.ring, DC.holeR, 0, Math.PI * 2, true);
      s.holes.push(h);
    }
    const g = new THREE.ShapeGeometry(s, 64), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / DC.r / 2 + 0.5, p.getY(i) / DC.r / 2 + 0.5);
    g.rotateX(-Math.PI / 2);
    discG.position.set(DC.x, DC.y, DC.z);
    discG.add(new THREE.Mesh(g, discMat));
    discG.children[0].receiveShadow = true;
    add(new THREE.ConeGeometry(0.24, 0.34, 48), M.trim, 0, 0.17, 0, { parent: discG });
    add(new THREE.SphereGeometry(0.11, 24, 16), M.ruby, 0, 0.39, 0, { parent: discG });
    scene.add(discG);
    const bowl = new THREE.LatheGeometry(new THREE.SplineCurve([[DC.r - 0.02, 0], [DC.r + 0.24, DC.rise * 0.5], [DC.R, DC.rise], [DC.R + 0.09, DC.rise + 0.07], [DC.R + 0.16, DC.rise - 0.04], [DC.R + 0.17, -0.5]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(28), 96);
    add(bowl, new THREE.MeshStandardMaterial({ color: '#ffcf5e', metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide }), DC.x, DC.y, DC.z, { receive: true });
    const gl = M.glass.clone(); gl.side = THREE.DoubleSide;
    add(new THREE.CylinderGeometry(DC.R, DC.R, DC.wall - DC.rise, 96, 1, true), gl, DC.x, DC.y + (DC.wall + DC.rise) / 2, DC.z);
    add(new THREE.TorusGeometry(DC.R, 0.06, 12, 96).rotateX(Math.PI / 2), M.trim, DC.x, DC.y + DC.wall, DC.z);
    add(new THREE.CircleGeometry(DC.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#12061f' }), DC.x, DC.y - 0.4, DC.z);
    const w = DC.R * 2 - 0.2, tw = 3.9;
    planarFront(add(rbox(w, DC.y + 2.9, w, 0.3), M.lattice, DC.x, (DC.y - 3.9) / 2, DC.z, { shadow: true }), 1.2);
    add(rbox(w + 0.15, 0.14, w + 0.15, 0.065), M.trim, DC.x, DC.y - 0.5, DC.z);
    const sign = add(new RoundedBoxGeometry(w, 0.9, 0.12, 3, 0.05), new THREE.MeshStandardMaterial({ color: PAL.sign, metalness: 0.3, roughness: 0.4 }), DC.x, DC.y - 1.15, DC.z + w / 2 + 0.06);
    const txt = new THREE.Mesh(new THREE.PlaneGeometry(tw, tw / 4), new THREE.MeshBasicMaterial({ map: signTex('JEWEL SPIN', 1024, 256, 130), transparent: true, depthWrite: false }));
    txt.position.z = 0.08; sign.add(txt);
  }

  // 床下（昇降口の縦穴を隠すスカート）
  add(box(W * 2 + 0.6, shaftD, C.stageEdge - C.stageBack), M.dark, 0, -shaftD / 2 - 0.5, (C.stageEdge + C.stageBack) / 2);

  // プッシャー
  const pusher = add(rbox(W * 2 - 0.16, C.pusherTop, 6, 0.05), [M.cabinet, M.cabinet, M.pusher, M.cabinet, M.trim, M.cabinet], 0, C.pusherTop / 2, 0, { shadow: true, receive: true });
  planarUV(pusher, 1.2);
  const pusherNeon = add(bar(W * 2 - 0.2, 0.05, 0.05), neon('#25e0d0'), 0, C.pusherTop - 0.04, 0);

  // ピン
  {
    // 半径 1 で作り、ピンごとの太さに伸ばす
    const g = new THREE.CylinderGeometry(1, 1, 1.94, 32);
    g.rotateX(Math.PI / 2);
    const im = new THREE.InstancedMesh(g, M.trim, C.pins.length);
    const cap = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), M.turquoise, C.pins.length);
    const m4 = new THREE.Matrix4(), rot = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3();
    C.pins.forEach(([x, y, r = C.pinR], i) => {
      im.setMatrixAt(i, m4.compose(at.set(x, y, C.laneC), rot, size.set(r, r, 1)));
      // 大玉はガラスから出ないよう平たくする
      const k = r > 0.3 ? r * 0.86 : r * 1.7;
      cap.setMatrixAt(i, m4.compose(at.set(x, y, C.laneZ1 - 0.08), rot, size.set(k, k, Math.min(k, 0.22))));
    });
    im.castShadow = true;
    scene.add(im, cap);
  }
  // チャッカー: 左右に動く光る輪と、その下の受け口。メダルは輪を通って、そのまま下へ抜ける
  const chuck = { group: new THREE.Group(), neon: neon('#ff2f9a') };
  {
    const g = chuck.group, depth = 0.82;
    g.position.set(0, C.chucker.y, C.laneC);
    chuck.ring = add(new THREE.TorusGeometry(1, 0.1, 14, 64).rotateX(Math.PI / 2).scale(1, 1, depth), chuck.neon, 0, 0, 0, { parent: g });
    chuck.cup = add(new THREE.CylinderGeometry(0.98, 0.8, 0.5, 48, 1, true, -Math.PI / 2, Math.PI).scale(1, 1, depth), new THREE.MeshStandardMaterial({ color: '#ffb52e', emissive: '#c46a00', emissiveIntensity: 0.7, metalness: 0.2, roughness: 0.35, side: THREE.DoubleSide }), 0, -0.27, 0, { parent: g });
    chuck.die = add(box(0.66, 0.66, 0.66), dieMaterials(), 0, -0.25, depth + 0.5, { parent: g });
    scene.add(g);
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
  add(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 28).rotateX(Math.PI / 2), M.chrome, 0, C.pivotY, C.laneC);

  // ---------- コイン（InstancedMesh：1ドローコール） ----------
  const coinGeo = new THREE.CylinderGeometry(C.coinR, C.coinR, C.coinHH * 2, 32, 1);
  const coins = new THREE.InstancedMesh(coinGeo, [M.gold, M.face, M.face], MAX_COINS);
  coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coins.castShadow = true; coins.receiveShadow = true;
  coins.frustumCulled = false;
  coins.count = 0;
  scene.add(coins);

  // ジュエル（色ごとに InstancedMesh）
  const GEM_MAX = 40;
  const gems = Object.fromEntries(Object.entries(JEWELS).map(([k, j]) => {
    const im = new THREE.InstancedMesh(gemGeometry(j.big ? C.ballBig : C.ballSmall, j.big), gemMaterial(j.color, j.big), GEM_MAX);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.castShadow = true; im.frustumCulled = false; im.count = 0;
    scene.add(im);
    return [k, im];
  }));

  // 動かない部品をまとめる
  for (const g of [lamp, drum, discG, barPivot]) mergeStatic(g);
  mergeStatic(bonusG, [drum]);
  mergeStatic(scene, [bonusG, ...plugs.map((f) => f.m), lamp, discG, barPivot, chuck.group, elevator, pusher, pusherNeon, ...hatches.map((h) => h.m), ...doors.map((d) => d.hinge), ...orbs.map((o) => o.orb)]);

  // ---------- パーティクル ----------
  const PN = 1100;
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
  let audio = null;
  // メダルは全台共通。それ以外は台ごとに保存してある
  const saved = loadMachine(machine.id), pending = loadPending(saved);
  const credits = loadCredits();
  const state = {
    credits, won: Number.isInteger(saved?.won) ? saved.won : 0, over: saved?.over === true && credits === 0,
    best: Math.max(START_CREDITS, +store.get(BEST_KEY) || 0),
  };
  let combo = 0, comboT = 0, lastPayoutT = 0, flash = 0;
  let hold = false, holdT = 0, simTime = 0;
  const progress = newProgress(saved, machine);
  const luck = () => luckOf(progress.meter); // 当たりやすさの補正（-1〜1）
  // お金と、買ったコイン。どちらも全台共通。carry は支払い済みでまだ手持ちに足していない枚数（途中で閉じても失わない）
  const purse = newPurse(readPurse());
  let shop = null, carry = 0, carryRate = 0, arrived = false;
  function readPurse() { try { return JSON.parse(store.get(PURSE_KEY)); } catch { return null; } }
  // 盤面ごと保存する。抽選中のジュエルや払い出し途中の当たりは、次に開いたとき続きから出す
  let saveT = 0;
  function save() {
    saveCredits(state.credits + carry, stake);
    saveMachine(machine.id, {
      ...progress, won: state.won, over: state.over && !carry, board: sim.snapshot(),
      pending: {
        lots: lot?.kind ? [lot.kind, ...lotQueue] : [...lotQueue],
        coins: sim.bonusQueue.length + jackpot.owed, push: pushWant, towers: sim.towerBusy() ? [sim.tower.layout.coins.length, ...towerWant] : [...towerWant],
        show: show && { phase: show.phase, chain: show.chain, left: show.left, win: show.win },
        falls: treasure.owed ? [treasure.owed, ...fallWant] : [...fallWant],
        supply, wide, dice: Math.min(DICE_MAX, dice + (lot?.roll || heldRoll ? 1 : 0)), // 振っている途中の1回は、次に開いた時に振り直す
      },
    });
    store.set(PURSE_KEY, JSON.stringify(purse));
  }
  const onHide = () => { if (document.visibilityState === 'hidden') save(); };
  const emit = () => ui.update({ ...state, red: Math.floor(progress.red), blue: Math.floor(progress.blue), tower: progress.tower, keys: progress.keys, pos: progress.pos, chapter: progress.chapter, tours: progress.tours,
    guard: Math.ceil(progress.guard), // 横穴が塞がっている残りの秒数
    dice, wide: Math.ceil(wide),
  });
  let purseKey = '';
  function emitPurse() {
    const next = nextMinutes(purse), k = `${purse.yen}|${next}`;
    if (k !== purseKey) { purseKey = k; ui.purse({ yen: purse.yen, next }); }
  }
  const pan = (x) => Math.max(-1, Math.min(1, x / 7));

  const hooks = {
    dispense() { audio?.dispense(); },
    payout(c, p, quiet) {
      state.credits++; state.won++; countOut(progress.meter);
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
      if (b.big) jackpot.drop(b.kind, p.x);
      else { burst(p.x, 0.5, C.stageEdge + 0.3, 36, JEWELS[b.kind].color, 6, 4); audio?.jewelOut(false); navigator.vibrate?.(20); }
      queueLottery(b.kind);
      lastPayoutT = simTime;
    },
    lost(p) { burst(Math.sign(p.x) * (W - 0.1), 0.4, p.z, 3, '#ff3b30', 1, 1); audio?.clink(2, 0.6, pan(p.x)); },
    // メダルがチャッカーを通った
    chucker(p) {
      chuckT = 0.5;
      burst(p.x, C.chucker.y, C.laneC + 0.6, 16, '#ff6fc4', 2.4, 1.5);
      audio?.chucker(dice, pan(p.x));
      addDice(1);
      navigator.vibrate?.(12);
    },
    // 左のボーナスプッシャー
    push() {
      audio?.push();
      flash = Math.max(flash, 0.6);
    },
    bonusAdd(b, p) { burst(p.x, p.y, p.z, 10, JEWELS[b.kind].color, 1.5, 1); },
    // 右の円盤抽選
    discResult(hole) {
      if (!lot?.table?.holes) return;
      lot.hit = lot.at = lot.table.holes[hole];
      lot.done = true; lot.t = 1.3;
      audio?.lotteryHit();
      burst(C.disc.x, C.disc.y + 0.5, C.disc.z, 50, JEWELS[lot.kind].color, 3, 4);
      showLottery();
    },
    tower(phase, info) {
      if (phase === 'open') { audio?.door(); }
      if (phase === 'rise') { audio?.rumble(1.8 + sim.tower.layout.coins.length / 48); ui.banner('MEDAL TOWER!', 'big', `${sim.tower.layout.coins.length} 枚がテーブルの下からせり上がる！`); }
      if (phase === 'placed') { audio?.clink(10, 1.4); burst(C.towerX, 2.5, C.towerZ, 40, '#ffd23f', 3, 3); }
      if (phase === 'break') {
        const p = info;
        ui.banner('TOWER BREAK!!', 'big', `${info.n} 枚のメダルが崩れ落ちる！`);
        audio?.bonus(true); audio?.rumble(1.6);
        for (let i = 0; i < 18; i++) audio?.clink(10, rnd(0.8, 1.4), rnd(-0.6, 0.6), i * 0.04);
        burst(p.x, p.y, p.z, 120, '#ffd23f', 6, 4);
        flash = 2.5;
        navigator.vibrate?.([60, 40, 60, 40, 120]);
      }
    },
    // カギがそろった時の、メイン台の場面の替わり目
    cascade(phase) { treasure.enter(phase); },
    towerLayer(i) { audio?.towerLayer(i); },
  };
  // ---------- ジュエルの抽選（ビッグジュエルを先に、落ちた順に1つずつ） ----------
  const lotQueue = [];
  let lot = null, lotWait = 0;
  // ビッグジュエルの抽選は、小ジュエル、さいころ、プッシュより先に行う。途中のさいころは、よけておいて後で続ける。始まったプッシュは、連チャンが終わるまで止めない
  let heldRoll = null;
  const bigNext = () => !!JEWELS[lotQueue[0]]?.big;
  function queueLottery(kind) {
    const i = JEWELS[kind].big ? lotQueue.findIndex((k) => !JEWELS[k].big) : -1;
    if (i < 0) lotQueue.push(kind); else lotQueue.splice(i, 0, kind);
  }
  const towerWant = []; // これから出すタワーの枚数
  function startLottery(kind) {
    const table = lotteryFor(kind, luck());
    if (!table) { finishLottery(kind, null); return; }
    if (table.holes) {
      lot = { kind, table, at: -1, t: 0, done: false };
      setDiscFace(kind, table); sim.launchDisc(kind); showLottery();
      return;
    }
    const n = table.list.length, hit = drawLottery(table);
    // 当たりのマスでちょうど止まるコマ送り。だんだん遅くする
    const start = Math.floor(Math.random() * n), laps = JEWELS[kind].big ? 5 : 3;
    lot = { kind, table, hit, at: start, left: laps * n + ((hit - start) % n + n) % n, t: 0, done: false };
    showLottery();
  }
  const showLottery = () => ui.lottery(lot && {
    title: lot.table.title, cells: lot.table.list.map((c) => c.label), at: lot.at, done: lot.done, color: JEWELS[lot.kind].color,
    disc: !!lot.table.holes, colors: lot.table.holes && lot.table.list.map((c) => c.c),
  });
  // ---------- すごろく: チャッカーでたまったさいころを1つずつ振る ----------
  // さいころとらくだは台の上の表示（MedalPusher.svelte）で動かし、台を隠さない。章の始まりの物語とミニゲームだけ、Caravan.svelte の画面を開いて結果を待つ
  let dice = pending.dice, wide = pending.wide; // たまっている回数 / チャッカーが広がっている残りの秒数
  let chuckT = 0; // チャッカーが光っている残りの秒数
  function addDice(n, refund = false) {
    const add = Math.min(n, DICE_MAX - dice);
    dice += add;
    if (refund && n > add) sim.queueBonus((n - add) * DICE_REFUND, 0.09);
    emit();
  }
  let stake = 0; // ミニゲームに賭けている枚数
  const sfx = {
    tick: () => audio?.tick(1), hop: (i) => audio?.hop(i), good: (big) => audio?.bonus(!!big), bad: () => audio?.key(false),
    reveal: () => audio?.lotteryHit(), clink: () => audio?.clink(6),
  };
  const showRoll = () => ui.roll({ phase: lot.phase, face: lot.face, here: lot.here, text: lot.text });
  const rollPhase = (phase, t) => { lot.phase = phase; lot.t = t; showRoll(); };
  function startRoll() {
    dice--;
    const plan = planTrip(progress, luck());
    lot = { roll: true, trip: false, plan, face: 0, here: plan.from, text: '', phase: '', t: 0, left: 8 };
    rollPhase(plan.intro ? 'intro' : 'spin', 0);
    emit();
  }
  function updateRoll(dt) {
    const { plan } = lot;
    if (lot.trip || (lot.t -= dt) > 0) return;
    if (lot.phase === 'intro') {
      if (!rewarding() && !reading) openCaravan('intro', () => { progress.seen = true; rollPhase('spin', 0.2); });
    } else if (lot.phase === 'spin') {
      if (lot.left-- > 0) { lot.face = FACES[(lot.left * 5) % FACES.length]; audio?.tick(lot.left); rollPhase('spin', 0.08); return; }
      lot.face = plan.step;
      lot.text = plan.step ? `${plan.step} が出た！` : '0 が出た… ひと休み';
      if (plan.step) audio?.lotteryHit(); else audio?.key(false);
      rollPhase('hit', plan.step ? 0.5 : 0.7);
    } else if (lot.phase === 'hit' || lot.phase === 'move') {
      if (lot.here < plan.to) { lot.here++; audio?.hop(lot.here - plan.from); rollPhase('move', 0.28); return; }
      if (plan.step) lot.text = plan.square.text;
      if (plan.step && plan.square.game) rollPhase('game', 0.5); else finishRoll();
    } else if (!rewarding() && !reading) openCaravan('game', finishRoll); // 落ちてくるごほうびを隠さないよう、出終わってから開く
  }
  function finishRoll(result = {}) {
    const { plan } = lot;
    rollPhase('done', 0);
    lot = null;
    award(settleTrip(progress, plan, result));
  }
  // show: 'intro' 章の始まりの物語 / 'game' マスのミニゲーム
  function openCaravan(show, then) {
    lot.trip = true;
    ui.trip({
      ...lot.plan, show, sfx,
      bet(n) {
        ensureAudio();
        if (stake || state.credits < n) return false;
        stake = n; state.credits -= n; countIn(progress.meter, n); emit(); save();
        return true;
      },
      // 賭けの精算。got: 戻ってくる枚数（はずれは 0）
      pay(got) {
        stake = 0; state.credits += got; state.won += got; countOut(progress.meter, got);
        if (state.credits > state.best) { state.best = state.credits; store.set(BEST_KEY, state.best); }
        emit(); save();
      },
      done(result) { ui.trip(null); lot.trip = false; then(result); },
    });
  }
  // ---------- 左の台への補充とビッグジュエルの出現（イベントのごほうびだけで増える） ----------
  const supply = { jewels: 0, coins: 0, bigs: [] };
  let full = false; // 左の台がいっぱいで、ジュエルがプッシュを待っている
  let supplyT = 0, coinT = 0, bigT = 0;
  function addSupply(s) { supply.jewels += s.jewels; supply.coins += s.coins; supply.bigs.push(...s.bigs); emit(); }
  // ごほうびが出ている間は、台を隠す画面（物語、ミニゲーム、プッシュ）と次のジュエルの抽選を始めずに待つ。
  // 何かが出るたびに延ばす時間で見るので、台がいっぱいで出せない時も、待ったまま止まることはない
  let rewardT = 0, rewardKey = '';
  const rewarding = () => rewardT > 0 || jackpot.busy;
  function updateReward(dt) {
    const key = [sim.bonusQueue.length, supply.jewels, supply.coins, supply.bigs.length].join();
    rewardT -= dt;
    if (key !== rewardKey) { rewardKey = key; if (!show) rewardT = Math.max(rewardT, supply.bigs.length ? 3.4 : REWARD_REST); }
    else if (sim.bonusQueue.length || jackpot.owed || towerWant.length || sim.towerBusy() || sim.balls.some((b) => b.exiting)) rewardT = Math.max(rewardT, 1);
  }
  function updateSupply(dt) {
    if (lot?.trip || show || jackpot.busy || falling()) return; // すごろくの画面で左の台が隠れている間や、プッシュやジャックポットの演出の間は待ち、増えるところを見せる
    supplyT -= dt; coinT -= dt; bigT -= dt;
    if (supply.jewels && supplyT <= 0) {
      const small = sim.balls.filter((b) => !b.big), upper = small.filter((b) => b.upper).length;
      // 下の台に小ジュエルが1つもなければ、左の台でプッシュを待たせず、城の入口から下の台へ出す
      const kind = pickSmall(small.map((b) => b.kind)), gate = upper === small.length;
      const ok = gate ? sim.spawnBall(kind) : upper < BONUS_JEWELS && small.length < MAX_SMALL && sim.addBonusJewel(kind);
      if (ok) supply.jewels--;
      full = upper >= BONUS_JEWELS;
      supplyT = ok ? 0.7 : 0.4;
    }
    if (supply.coins && coinT <= 0 && !sim.pushing) {
      supply.coins--; coinT = 0.45;
      const p = sim.addBonusCoin().body.translation();
      burst(p.x, p.y, p.z, 6, '#ffd23f', 1.2, 1); audio?.bonusCoin(-0.6);
    }
    if (supply.bigs.length && bigT <= 0) {
      const k = supply.bigs[0], ok = sim.spawnBall(k === 'any' ? pickJewel(true, {}, luck()) : k);
      if (ok) supply.bigs.shift();
      bigT = ok ? 3 : 0.3;
    }
  }
  // ---------- ボーナスプッシュ: 獲得メダルの演出 → 台の奥へ落とす → 押しながら連チャン抽選 ----------
  let reading = false; // 全体マップや遊び方を開いている間は、その裏で演出や抽選を始めない
  // カギがそろうと、台が空くのを待ってから滝を始める。待っている間と滝の間は、ほかの演出と抽選を始めない
  const fallWant = [];
  const falling = () => fallWant.length > 0 || sim.cascade.active;
  function updateFalls(dt) {
    sim.cascade.paused = reading;
    if (fallWant.length && !reading && !sim.cascade.active && !lot && !show && !jackpot.busy && !sim.gush && !sim.towerBusy() && !sim.pushing && !sim.pushQueue && !sim.balls.some((b) => b.exiting)
      && treasure.start(fallWant[0])) fallWant.shift();
    treasure.update(dt);
    if (sim.cascade.active) lastPayoutT = simTime;
  }
  let pushWant = 0, show = null; // 残りの回数 / 進行中の1回
  const showPush = () => ui.push(show && { phase: show.phase, n: PUSH_COINS, left: show.left, chain: show.chain, again: show.chain > 1, win: show.win });
  const pushPhase = (phase, t) => { show.phase = phase; show.t = t; showPush(); };
  function updatePush(dt) {
    if (!show) {
      if (!pushWant || lot || heldRoll || bigNext() || lotWait > 0 || rewarding() || reading || falling()) return;
      pushWant--;
      show = { chain: 1, left: PUSH_COINS, win: false, rang: false };
      audio?.jewelOut(true);
      pushPhase('show', 3);
      return;
    }
    show.t -= dt;
    if (show.phase === 'show') {
      if (!show.rang && show.t < 1.75) { show.rang = true; audio?.bonus(true); }
      if (show.t <= 0) pushPhase('drop', 0);
    } else if (show.phase === 'drop') {
      if (show.t > 0) return;
      if (show.left > 0) {
        show.left--; show.t = show.left ? 0.1 : 0.9; // 最後の1枚が落ち着くまで待つ
        const p = sim.addPushCoin().body.translation();
        burst(p.x, p.y, p.z, 4, '#ffd23f', 1.2, 1); audio?.bonusCoin(-0.6);
        showPush();
      } else {
        show.win = show.chain < PUSH_CHAIN && Math.random() < PUSH_AGAIN;
        sim.queuePush(1);
        pushPhase('push', 0);
      }
    } else if (show.phase === 'push') {
      if (sim.pushQueue || sim.pushing) return;
      if (show.win) audio?.bonus(false);
      pushPhase('result', 1.1);
    } else if (show.t <= 0) {
      if (show.win) { Object.assign(show, { chain: show.chain + 1, left: PUSH_COINS, win: false, rang: true }); pushPhase('show', 1.7); }
      else { show = null; showPush(); save(); }
    }
  }
  // ---------- 横穴: 黄色のジュエルを落とすと、しばらくフタが閉まる ----------
  function updateGuard(dt) {
    const sec = Math.ceil(progress.guard);
    if (sec && !lot?.trip && !show && !reading && !sim.cascade.active) progress.guard = Math.max(0, progress.guard - dt); // 台が画面に隠れている間は減らさない
    if (Math.ceil(progress.guard) !== sec) emit();
    const shut = progress.guard > 0;
    const plug = shut || sim.cascade.active; // 滝の間は、台の床を平らにしておく
    if (plug !== sim.holeShut) { sim.holeShut = plug; audio?.door(); }
    holeRim.emissive.set(shut ? '#25e0d0' : '#ff3b30');
  }
  function updateLottery(dt) {
    if (lotWait > 0) lotWait -= dt;
    const free = lotWait <= 0 && !show && !reading && !jackpot.busy && !falling();
    if (free && bigNext() && (!lot || (lot.roll && !lot.trip))) {
      // ごほうびが降っている間も待たない
      if (lot) heldRoll = lot;
      lot = null; startLottery(lotQueue.shift());
      return;
    }
    if (!lot) {
      if (!free) return;
      if (heldRoll) { lot = heldRoll; heldRoll = null; return; }
      if (pushWant) return;
      // 落としたジュエルの抽選が先。さいころは、メダルが降っている間も振り続ける
      if (lotQueue.length) { if (!rewarding()) startLottery(lotQueue.shift()); } else if (dice) startRoll();
      return;
    }
    if (lot.roll) { updateRoll(dt); return; }
    if (lot.table.holes && !lot.done) return; // ジュエルが円盤の穴に止まるのを待つ
    lot.t -= dt;
    if (lot.t > 0) return;
    if (lot.done) {
      const { kind, table, hit } = lot, p = table.holes && sim.endDisc();
      if (p) burst(p.x, p.y, p.z, 40, JEWELS[kind].color, 3, 3);
      lot = null; showLottery(); finishLottery(kind, table.list[hit]); return;
    }
    if (lot.left === 0) { lot.done = true; lot.t = 0.7; audio?.lotteryHit(); showLottery(); return; }
    lot.left--;
    lot.at = (lot.at + 1) % lot.table.list.length;
    lot.t = 0.05 + (lot.left < 8 ? (8 - lot.left) * 0.035 : 0);
    audio?.tick(lot.left);
    showLottery();
  }
  const finishLottery = (kind, cell) => award(resolve(progress, kind, cell, machine), cell);
  function award(r, cell) {
    addSupply(r.supply);
    emit();
    if (r.title && !r.jackpot) ui.banner(r.title, r.big ? 'big' : 'small', r.sub);
    lotWait = !r.title ? 0 : r.big ? 1.6 : r.push ? 1.2 : 0.8;
    lastPayoutT = simTime;
    if (r.jackpot) {
      if (r.jackpot === 'blue') jackpot.blue(r.coins); else jackpot.red(r.coins, r.jackpot === 'half');
      save();
      return;
    }
    if (r.treasure) { fallWant.push(r.treasure); save(); return; }
    if (r.coins || r.tower || r.push || r.dice || r.wide || r.supply.jewels) audio?.bonus(r.big); else if (r.title) audio?.key(!!cell?.key);
    if (r.big) {
      bigT = Math.max(bigT, 2.4); // ビッグジュエルの知らせで、クリアの知らせがすぐ消えないように
      flash = 1.8;
      burst(lampTip.x, lampTip.y, lampTip.z, 90, '#ffd23f', 5, 5);
      navigator.vibrate?.([60, 40, 60]);
    }
    if (r.coins) sim.queueBonus(r.coins, r.coins > 60 ? 0.06 : 0.09);
    pushWant += r.push;
    if (r.dice) addDice(r.dice, true);
    wide = Math.min(WIDE_MAX, wide + r.wide);
    addTower(r.tower);
    save();
  }
  // 待っているタワーを、出せるようになったら出す
  function updateTowerWant() {
    if (towerWant.length && !falling() && sim.towerReady() && sim.startTower(towerWant[0])) towerWant.shift();
  }
  // 1本に積みきれない枚数は、何本かに分けて続けて出す
  function addTower(n) { for (; n > 0; n -= towerMax()) towerWant.push(Math.min(n, towerMax())); }
  // 台に足す小ジュエルの色。紫が何個もあると、BP で落ちた紫が次の BP を呼んで続くので、kinds（今ある色）に紫が purples 個あれば出さない
  const pickSmall = (kinds) => pickJewel(false, kinds.filter((k) => k === 'purple').length < (machine.purples ?? 1) ? machine.weights : { ...machine.weights, purple: 0 }, luck());
  const sim = createSim(RAPIER, hooks);
  const jackpot = createJackpot({
    scene, camera, sim, M, burst, audio: () => audio,
    lights: [[skyLight, 'intensity'], [sun, 'intensity'], [scene, 'environmentIntensity'], [scene, 'backgroundIntensity']], glow: stageLight,
    show: (s) => ui.jackpot(s),
    shower: (n) => sim.queueBonus(n, 0.05),
  });
  const treasure = createTreasure({
    scene, camera, sim, M, coinGeo, burst, audio: () => audio, keys: machine.keys, jackpot,
    show: (s) => ui.treasure?.(s), onEnd: save,
    pay(n) {
      state.credits += n; state.won += n; countOut(progress.meter, n);
      if (state.credits > state.best) { state.best = state.credits; store.set(BEST_KEY, state.best); }
      audio?.payout(Math.floor(rnd(0, 12)), rnd(-0.4, 0.4)); ui.bump?.(); emit();
    },
  });
  if (!sim.restore(saved?.board)) {
    const { coins, jewels, tower } = machine.stage;
    sim.fillStage(coins);
    const kinds = [];
    for (let i = 0; i < jewels + BONUS_JEWELS; i++) kinds.push(pickSmall(kinds));
    for (let i = 0; i < jewels; i++) sim.placeJewel(kinds[i], -3 + (i * 6) / (jewels - 1) + rnd(-0.4, 0.4), rnd(3, 5.4));
    sim.fillBonus(kinds.slice(jewels), 34);
    if (!saved) for (let i = 0; i < tower; i++) addTower(TOWER.first);
  }
  sim.stats.payouts = sim.stats.lost = 0;
  // 前回の払い残しを引き継ぐ
  pending.lots.forEach(queueLottery);
  for (const k of pending.lots) if (lotteryFor(k)?.holes) sim.addSpin(k);
  if (pending.coins) sim.queueBonus(pending.coins, pending.coins > 60 ? 0.06 : 0.09);
  pushWant = pending.push;
  pending.towers.forEach(addTower);
  fallWant.push(...pending.falls);
  addSupply(pending.supply);
  if (pending.show) { show = pending.show; if (show.phase === 'push') sim.queuePush(1); pushPhase(show.phase, show.phase !== 'show' ? 0 : show.chain > 1 ? 1.7 : 3); }
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', onHide);

  // ---------- コイン購入 ----------
  function openShop() {
    if (shop?.active || lot?.trip || carry) return;
    ensureAudio();
    hold = false;
    if (!shop) {
      shop = createShop({
        RAPIER, renderer, M, coinGeo, environment: scene.environment, burst, audio: () => audio,
        main: { scene, camera, target: camTarget, pose: applyCamera, render: () => renderer.render(scene, camera) },
        onPhase: (phase) => ui.shop(phase),
        onArrive: () => { arrived = true; },
      });
      shop.resize(vw, vh);
    }
    shop.open();
  }
  function buy(i) {
    const it = ITEMS[i];
    if (!it || shop?.phase !== 'menu' || purse.yen < it.yen) return;
    purse.yen -= it.yen; carry = it.medals; carryRate = it.medals / 0.9; arrived = false;
    emitPurse(); save();
    shop.play(i);
  }
  // 台に着いたら、手持ちの枚数へ流し込む
  let pourT = 0;
  function updateCarry(dt) {
    if (!carry || !arrived) return;
    if (state.over) { state.over = false; state.won = 0; }
    const n = Math.min(carry, Math.ceil(carryRate * dt));
    carry -= n; state.credits += n; lastPayoutT = simTime;
    pourT -= dt;
    if (pourT <= 0) { pourT = 0.07; audio?.clink(6, rnd(1, 1.5), rnd(-0.4, 0.4)); ui.bump?.(); }
    if (!carry) { ui.banner(`+${ITEMS.find((it) => it.medals / 0.9 === carryRate).medals} 枚`, 'small'); save(); }
    emit();
  }

  // ---------- 入力 ----------
  function ensureAudio() {
    if (!audio) audio = createAudio();
    audio?.resume();
  }
  function drop() {
    ensureAudio();
    if (state.over || shop?.active) return false;
    if (state.credits <= 0) return false;
    if (!sim.dropCoin()) return false;
    state.credits--; countIn(progress.meter);
    feedJackpot(progress, machine);
    emit();
    return true;
  }

  // ---------- カメラ ----------
  let vw = 1, vh = 1;
  // 縦長の画面ではふだん中央の台に寄り、左右の仕掛けが動いたら全体が見えるまで引く。横長なら常に全体を映す
  const camTarget = new THREE.Vector3(0, 4.4, 3.2);
  const views = { near: null, wide: null };
  let zoom = 1;
  const fitPoints = (x, right = x) => [-1, 1].flatMap((s) => [
    new THREE.Vector3(s * 1.5, C.boardTop + 5.2, C.laneC),
    new THREE.Vector3(s * (W + 0.6), C.boardTop + 3.2, C.laneZ1),
    new THREE.Vector3(s * (W + 0.5), -1.05, C.stageEdge + 2.7),
    new THREE.Vector3(s < 0 ? -x : Math.max(x, right), C.bonus.y, C.bonus.z),
  ]);
  function fit(pts) {
    const elev = THREE.MathUtils.degToRad(vw / vh < 0.8 ? 36 : 31);
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev)), v = new THREE.Vector3();
    let ext;
    for (let d = 8; d < 160; d += 0.25) {
      camera.position.copy(camTarget).addScaledVector(dir, d);
      camera.lookAt(camTarget);
      camera.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { v.copy(p).project(camera); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      ext = { x: (x0 + x1) / 4, y: -(y0 + y1) / 4 };
      if (x1 - x0 < 1.94 && y1 - y0 < 1.92) break;
    }
    return { pos: camera.position.clone(), ext };
  }
  function fitCamera() {
    camera.aspect = vw / vh;
    camera.fov = camera.aspect < 0.8 ? 38 : 34;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    views.wide = fit(fitPoints(9.7, C.disc.x + C.disc.R + 0.1));
    views.near = camera.aspect < 1 ? fit(fitPoints(7.4)) : views.wide;
    applyCamera();
  }
  function applyCamera() {
    const k = zoom * zoom * (3 - 2 * zoom), { near, wide } = views;
    camera.position.lerpVectors(near.pos, wide.pos, k);
    camera.lookAt(camTarget);
    // 内容が画面中央に来るようにずらす
    const m = THREE.MathUtils.lerp;
    camera.setViewOffset(vw, vh, m(near.ext.x, wide.ext.x, k) * vw, m(near.ext.y, wide.ext.y, k) * vh, vw, vh);
  }
  // 円盤抽選中だけ、円盤を真上から見た拡大を画面の上側に重ねる（枠は MedalPusher.svelte の .lens）
  const discCam = new THREE.PerspectiveCamera(30, 1, 0.5, 40);
  discCam.position.set(C.disc.x, C.disc.y + 10.8, C.disc.z + 2.4);
  discCam.lookAt(C.disc.x, C.disc.y, C.disc.z);
  function renderDiscView() {
    const s = Math.round(Math.min(210, vh * 0.4)), x = Math.round((vw - s) / 2), y = vh - DISC_VIEW_TOP - s;
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, s, s); renderer.setViewport(x, y, s, s);
    renderer.render(scene, discCam);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, vw, vh);
  }
  function resize(w, h) {
    vw = Math.max(1, w); vh = Math.max(1, h);
    renderer.setSize(vw, vh, false);
    fitCamera();
    shop?.resize(vw, vh);
  }

  // ---------- ループ ----------
  const towerM = new THREE.Matrix4();
  // タワーのコインの、中心から見た行列（タワーの形ごとに1度だけ作る）
  const towerLocals = new WeakMap();
  const towerLocalOf = (layout) => towerLocals.get(layout) ?? towerLocals.set(layout, layout.coins.map((c) => ({
    layer: c.layer,
    m: new THREE.Matrix4().compose(new THREE.Vector3(c.x, c.y, c.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw), new THREE.Vector3(1, 1, 1)),
  }))).get(layout);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let puffT = 0, shadowTick = 0, quality = 0;
  let last = performance.now(), raf = 0, slowFrames = 0, frames = 0, disposed = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    // 初回は now が準備中の時刻になり、差が負になることがある
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    // お金は、画面を開いている実際の時間でたまる（隠れている間は数えない）
    const got = earn(purse, Math.max(0, Math.min(1, (now - last) / 1000)));
    if (got) { audio?.bonus(false); ui.banner(`+${got}円`, 'small', '30分遊んだごほうび'); save(); }
    emitPurse();
    last = now;
    if (shop?.active) { shop.frame(dt); return; } // 購入中は台の時間を止める
    simTime += dt;
    updateCarry(dt);

    // 影の描き直しは2フレームに1回で足りる
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = ++shadowTick % 2 === 0;

    // 品質の自動調整（重い端末では、輪郭が粗くならないよう影から先に落とす）
    frames++;
    if (dt > 0.03) slowFrames++;
    if (frames === 120) {
      if (slowFrames > 50 && quality < 3) {
        quality++;
        if (quality === 1) {
          renderer.shadowMap.enabled = false;
          scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
        } else {
          renderer.setPixelRatio(Math.min(pixelRatio, quality === 2 ? 1.6 : 1.25));
          resize(vw, vh);
        }
      }
      frames = slowFrames = 0;
    }

    if (hold) { holdT -= dt; if (holdT <= 0 && drop()) holdT = 0.14; }

    updateSupply(dt);
    updateReward(dt);
    updatePush(dt);
    updateLottery(dt);
    updateGuard(dt);
    // チャッカーが広がる時間は、台が画面に隠れている間は減らさない
    if (wide > 0 && !lot?.trip && !show && !reading && !sim.cascade.active) {
      const was = Math.ceil(wide);
      wide = Math.max(0, wide - dt);
      if (Math.ceil(wide) !== was) emit();
    }
    sim.chuckWide = wide > 0;
    updateTowerWant();
    updateFalls(dt);

    jackpot.update(dt, reading);
    if (jackpot.owed) lastPayoutT = simTime;
    sim.advance(dt * jackpot.slow);
    countBoard(progress.meter, sim.coins.length);
    saveT += dt;
    if (saveT >= 2) { saveT = 0; save(); }

    // 衝突音（大きいものから数個だけ）
    if (sim.impacts.length) {
      if (audio) {
        sim.impacts.sort((a, b) => b.v - a.v);
        for (const e of sim.impacts.slice(0, 4)) {
          const k = e.a + '|' + e.b, has = (s) => e.a === s || e.b === s, pn = pan(e.x);
          if (has('discball')) audio.pin(e.v * 0.6, 1.5, pn);
          else if (has('ball')) audio.ballHit(e.v, e.big, pn);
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
    if (!state.over && state.credits <= 0 && !sim.bonusQueue.length && !jackpot.busy && !lot && !heldRoll && !lotQueue.length && !pushWant && !show && !dice && !towerWant.length && !falling() && !sim.towerBusy() && !supply.jewels && !supply.coins && !supply.bigs.length &&
        !sim.balls.some((b) => b.exiting) &&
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
    const drawTower = ({ body, layout }, layers) => {
      const towerLocal = towerLocalOf(layout);
      const tp = body.translation(), tq = body.rotation();
      towerM.compose(pv.set(tp.x, tp.y, tp.z), q.set(tq.x, tq.y, tq.z, tq.w), one);
      for (let i = 0; i < towerLocal.length && n < MAX_COINS; i++) {
        if (towerLocal[i].layer >= layers) continue;
        coins.setMatrixAt(n++, m4.multiplyMatrices(towerM, towerLocal[i].m));
      }
    };
    if (T.body) drawTower(T, T.layer);
    for (const RT of sim.rigidTowers) drawTower(RT, RT.layout.layers);
    coins.count = n;
    coins.instanceMatrix.needsUpdate = true;

    for (const k in gems) gems[k].count = 0;
    for (const b of [...sim.balls, ...sim.spins]) {
      const im = gems[b.kind];
      if (im.count >= GEM_MAX) continue;
      const t = b.body.translation(), r = b.body.rotation();
      pv.set(t.x, t.y, t.z);
      if (b.phase) { const v = b.body.linvel(), back = C.DT - sim.acc; pv.x -= v.x * back; pv.y -= v.y * back; pv.z -= v.z * back; } // 刻みの間を補う
      if (b.phase === 'fly' || b.phase === 'enter') burst(t.x, t.y, t.z, 1, JEWELS[b.kind].color, 0.8, 0.3);
      im.setMatrixAt(im.count++, m4.compose(pv, q.set(r.x, r.y, r.z, r.w), one));
    }
    for (const k in gems) gems[k].instanceMatrix.needsUpdate = true;

    // 機械の動きは、物理の刻みの間を補って描く
    const pz = sim.smooth('pusherZ'), discA = sim.smooth('discAngle');
    pusher.position.z = pz - 3;
    pusherNeon.position.z = pz - 0.02;
    const part = sim.smooth('part');
    drum.position.x = sim.smooth('bonusX');
    bonusG.position.x = -part; drumClip.constant = part - (BP.back + 0.02);
    discG.rotation.y = discA;
    // 出てくる時だけ扉を開ける
    doorOpen += ((sim.balls.some((b) => b.exiting) ? 1 : 0) - doorOpen) * Math.min(1, dt * 7);
    for (const { s, hinge } of doors) hinge.rotation.y = -s * doorOpen * 1.65;
    barPivot.rotation.z = sim.smooth('barAngle');
    for (const { s, m } of plugs) m.position.x = plugX(s, sim.smooth('plug')) + s * 0.02;
    elevator.position.y = sim.smooth('elevY') - 0.1;
    for (const { sx, m } of hatches) m.position.x = C.towerX + sx * (hh / 2 + sim.hatchOpen * hh * 1.05);
    audio?.motor(sim.pusherSpeed);

    // チャッカー: 広がっている間は水色に光り、メダルが通ると明るくなる
    chuckT = Math.max(0, chuckT - dt);
    const half = sim.chuckHalf;
    chuck.group.position.x = sim.smooth('chuckX');
    chuck.ring.scale.x = chuck.cup.scale.x = half + 0.1; // 輪の太さの分だけ外側に描き、数える幅を、見えている輪の内側にそろえる
    chuck.neon.emissive.set(wide > 0 ? '#25e0d0' : '#ff2f9a');
    chuck.neon.emissiveIntensity = 0.9 + chuckT * 5;
    chuck.die.rotation.set(0.5 + chuckT * 9, 0.6 + simTime * 1.1, 0);
    chuck.die.scale.setScalar(1 + chuckT * 0.8);

    // 光の演出
    const tt = simTime;
    slotGlow.material.emissiveIntensity = sim.canDrop() && state.credits > 0 ? 2.4 : 0.4;
    flash = Math.max(0, flash - dt);
    const strobe = flash > 0 ? (Math.sin(tt * 40) > 0 ? 1 : 0.2) : 0;
    edgeNeon.material.emissive.setHSL(flash > 0 ? (tt * 1.5) % 1 : 0.1 + Math.sin(tt * 1.6) * 0.025, 1, 0.55);
    lamp.rotation.z = flash > 0 ? Math.sin(tt * 30) * 0.05 : 0;
    for (const { kind, orb, mat } of orbs) {
      orb.rotation.y = tt * 0.6;
      const on = flash > 0 || lot?.kind === kind || jackpot.kind === kind;
      mat.emissiveIntensity = on ? 0.9 + Math.sin(tt * 18) * 0.6 : 0.5 + Math.sin(tt * 2 + orb.position.x) * 0.15;
    }
    // ランプの口からこぼれる光の粒
    puffT -= dt;
    if (puffT <= 0) { puffT = flash > 0 ? 0.03 : 0.16; burst(lampTip.x, lampTip.y, lampTip.z, 1, flash > 0 ? '#ffd23f' : '#6fd8ff', 0.7, 2.6); }
    boardLight.intensity = 30 + strobe * 120;
    boardLight.color.setHSL(flash > 0 ? (tt * 2) % 1 : 0.08, 0.8, 0.65);
    fascia.material.emissive.setRGB(strobe * 0.3, strobe * 0.1, strobe * 0.25);

    // 開始直後と、左右の仕掛けが動いている間は引いて全体を見せる
    const wantWide = tt < 3 || !!show || sim.cascade.active || (supply.jewels > 0 && !full) || supply.coins > 0 || !!lot?.table?.holes || sim.spins.some((b) => b.phase === 'fly');
    zoom = Math.max(0, Math.min(1, zoom + (wantWide ? dt : -dt) * 1.4));
    if (views.near) { applyCamera(); treasure.pose(camTarget); jackpot.pose(camTarget); }

    updateParticles(dt);
    renderer.render(scene, camera);
    if (lot?.table?.holes) renderDiscView();
  }
  raf = requestAnimationFrame(frame);
  emit();

  const api = {
    drop,
    setHold(v) { hold = v; holdT = 0; if (v) ensureAudio(); },
    setReading(v) { reading = v; },
    resize,
    openShop, buy,
    closeShop() { if (shop?.phase === 'menu') shop.end(); },
    skipShop() { if (carry && shop?.active) { shop.end(); arrived = true; } },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      save();
      removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onHide);
      audio?.close();
      renderer.dispose();
      renderer.forceContextLoss(); // 台を替えるたびに作り直すので、描画の資源をすぐ返す
      pmrem.dispose();
      sim.world.free();
    },
    sim, state, progress, purse,
    // 吐き出し率の確認用
    meter: () => ({ rate: +payRate(progress.meter).toFixed(3), luck: +luck().toFixed(2), lost: sim.stats.lost }),
    debug: {
      jewel: (kind) => { ensureAudio(); return JEWELS[kind].big ? sim.spawnBall(kind) : sim.addBonusJewel(kind); },
      // JP の演出。n 枚を実際に払い出す
      jackpot: (color, n) => { ensureAudio(); if (color === 'blue') jackpot.blue(n); else jackpot.red(n, color === 'half'); },
      win: (kind) => { ensureAudio(); if (lotteryFor(kind)?.holes) sim.addSpin(kind); queueLottery(kind); },
      supply: () => { ensureAudio(); addSupply({ jewels: 1, coins: 3, bigs: ['any'] }); },
      goto: (chapter, pos) => { Object.assign(progress, { chapter, pos, seen: pos > 0 }); emit(); },
      dice: (n = 1) => { ensureAudio(); addDice(n); },
      push: () => { ensureAudio(); pushWant++; },
      // カギがそろった時の滝と財宝。n 枚を実際に払い出す
      treasure: (n = progress.tower) => { ensureAudio(); fallWant.push(n); },
      tower: (n = TOWER.first) => { ensureAudio(); addTower(n); },
      bonus: (n) => { ensureAudio(); sim.queueBonus(n); },
      credits: (n) => { state.credits += n; emit(); },
      yen: (n) => { purse.yen += n; },
      broke: () => { state.credits = 0; state.over = true; emit(); },
      fill: (n) => sim.fillStage(n, 1.5),
    },
  };
  return api;
}
