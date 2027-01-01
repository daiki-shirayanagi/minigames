<script>
  import ShareButton from '../ShareButton.svelte';
  import { untrack } from 'svelte';
  import * as THREE from 'three';
  import RAPIER from '@dimforge/rapier3d-compat';
  import { askAtHome } from '../pwa.svelte.js';
  import { countPlay } from '../stats.js';
  import { COURSES } from './driving/courses.js';
  import { VEHICLES, KINGPIN, trailerPhys, createGarage } from './driving/vehicles.js';
  import { createCargo, G_FIXED, G_BODY } from './driving/cargo.js';
  import { yawQ } from './driving/kit.js';
  import { createGyro, gyroSupported } from './driving/gyro.js';

  let { game } = $props();

  // ---------- 状態 ----------
  let root = $state(), canvas = $state();
  let courseId = $state(null), ready = $state(false);
  const course = $derived(COURSES.find((c) => c.id === courseId));
  askAtHome(() => !courseId);
  let speed = $state(0);
  let hits = $state(0);
  let area = $state('');
  let view = $state(0); // 0 運転席 / 1 少し高い所 / 2 真上 / 3 フォークの横
  let gear = $state('P');
  let pbrake = $state(true);       // パーキングブレーキ
  let winker = $state('');         // '' / 'L' / 'R' / 'H'(ハザード)
  let blink = $state(false);
  let toast = $state('');
  let toastTimer;
  const say = (msg, ms = 2200) => { toast = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), ms); };
  let vehicleId = $state('car');
  const V = $derived(VEHICLES[vehicleId]);
  let status = $state('');         // 計測タイムなど
  let tasks = $state(null);        // 倉庫: { rack: [済, 全部], yard: [済, 全部] }
  let guide = $state('');          // ツメ・クレーンの計器
  let alarm = $state(false);
  let tow = $state({ on: false, near: false }); // 荷台をつないでいるか / つなげる位置にいるか
  let crane = $state({ on: false, out: 0, hooked: false, near: false, safe: true });
  // ペダルの踏みこみ量 0〜1 と、ハンドルの切れ具合 -1（右いっぱい）〜1（左いっぱい）
  let pedals = $state({ gas: 0, brake: 0 });
  let turned = 0, gripped = $state(false), wheelDeg = $state(0);
  // 荷役レバーの倒し具合。手前（下）に引くと +1、奥（上）に押すと -1。離すと真ん中に戻る
  let levers = $state([0, 0, 0, 0]);
  const VIEWS = ['運転席', '後方（高め）', '真上', 'ツメの横'];
  const viewCount = $derived(V.fork ? 4 : 3);
  const FORK_LEVERS = [{ name: 'リフト', up: '下げ', down: '上げ' }, { name: 'ティルト', up: '前傾', down: '後傾' }, { name: 'シフト', up: '右', down: '左' }];
  const CRANE_LEVERS = [{ name: '伸縮', up: '伸', down: '縮' }, { name: 'ウインチ', up: '巻下', down: '巻上' }, { name: '起伏', up: '伏', down: '起' }, { name: '旋回', up: '左', down: '右' }];
  const leverSet = $derived(V.fork ? FORK_LEVERS : crane.on ? CRANE_LEVERS : []);

  // ジャイロ視点: 端末を向けた方を見る。コースを替えても続く
  const gyro = createGyro(), canGyro = gyroSupported();
  let gyroOn = $state(false), gyroBusy = false;
  async function toggleGyro() {
    if (gyroOn) { gyroOn = false; gyro.stop(); root?.__center(); return say('ジャイロ視点を OFF にしました'); }
    if (gyroBusy) return;
    gyroBusy = true; const res = await gyro.start(); gyroBusy = false;
    if (res === 'off') return;
    if (res === 'denied') return say('センサーの使用が許可されませんでした。アプリやブラウザを開き直すと、もう一度選べます', 4500);
    if (res === 'none') return say('この端末では傾きセンサーを使えません', 3500);
    gyroOn = true; root?.__center(); say('端末を向けた方が見えます。ずれたら「正面」を押してください', 4500);
  }
  $effect(() => () => gyro.stop());

  let ac;
  function start(id) {
    vehicleId = COURSES.find((c) => c.id === id).vehicles[0];
    Object.assign(pedals, { gas: 0, brake: 0 }); levers = [0, 0, 0, 0]; turned = 0; hits = 0; winker = ''; status = ''; tasks = null; guide = ''; ready = false; crane = { on: false, out: 0, hooked: false, near: false, safe: true };
    courseId = id; countPlay(game);
  }
  function quit() { courseId = null; toast = ''; clearTimeout(toastTimer); }

  $effect(() => {
    if (!courseId || !canvas) return;
    let cleanup, dead = false;
    // 「準備中」を先に描いてから、重い準備を始める
    RAPIER.init().then(() => setTimeout(() => { if (!dead) untrack(() => { cleanup = setup(); ready = true; say(course.hint, 7000); }); }, 60));
    return () => { dead = true; cleanup?.(); };
  });
  $effect(() => () => { clearTimeout(toastTimer); ac?.close(); });

  function setup() {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 600);
    camera.rotation.order = 'YXZ';
    scene.add(new THREE.HemisphereLight(0xffffff, 0x4f8f3f, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2.5);
    sun.position.set(60, 100, 40);
    scene.add(sun, sun.target);
    const V3 = THREE.Vector3, M4 = THREE.Matrix4, Q = THREE.Quaternion;
    const garage = createGarage();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const C = RAPIER.ColliderDesc;
    // ウィンカーなどの短い音
    const tick = (f) => {
      try {
        ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume();
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.04, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.03);
        o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.04);
      } catch {}
    };
    const cargo = course.cargo ? createCargo({ scene, world, say, beep: tick }) : null;
    const trailers = []; // 荷台（切り離してあるものも全部）
    const place = course.build({ scene, world, fixed, garage, cargo, trailers, say, hit: () => hits++, vehicle: () => car.id });
    const sky = place.sky ?? 0x6ec3ff, fog = place.fog ?? [80, 260];
    scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky === 0x6ec3ff ? 0x8fd2ff : 0xb5def5, ...fog);
    camera.far = place.far ?? 600;
    if (place.shadows) {
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
      sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
      Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 });
    }
    const persistent = !!place.spawns; // 倉庫: 全部の車が置いてあり、乗り換えて使う

    const mirrorTargets = [];
    const addMirrors = (m) => { for (const k of m.mirrors) {
      const px = 384 / Math.max(k.w, k.h);
      k.rt = new THREE.WebGLRenderTarget(Math.round(k.w * px), Math.round(k.h * px), { samples: 4 }); mirrorTargets.push(k.rt);
      k.live = new THREE.MeshBasicMaterial({ map: k.rt.texture, fog: false });
    } };
    // 重くならないよう、画面に入っている鏡だけを1フレームに1枚ずつ順番に描く
    const frustum = new THREE.Frustum(), vp = new M4();
    let mirrorTurn = 0;
    function renderMirrors({ mirrors: list, cockpit }) {
      for (const k of list) k.mesh.material = view === 0 && k.drawn ? k.live : garage.MIRROR_OFF;
      if (view !== 0) return;
      scene.updateMatrixWorld(); camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const seen = list.filter((k) => frustum.intersectsObject(k.mesh));
      if (!seen.length) return;
      const k = seen[mirrorTurn++ % seen.length];
      cockpit.visible = false; // 座席で後ろが隠れないよう、車内は鏡に写さない
      renderer.setRenderTarget(k.rt); renderer.render(scene, k.cam); renderer.setRenderTarget(null);
      cockpit.visible = true;
      k.drawn = true; k.mesh.material = k.live;
    }


    // =====================================================================
    // 車両の物理（Rapier のレイキャスト車両: 車輪ごとのサスペンション）
    // unit = { id, spec, phys, model, body, ctrl, gear, pbrake, v, steer, ... , trailer? }
    // =====================================================================
    function makeBody(P, at, model) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.06, at.z).setRotation(yawQ(at.th))
        .setLinearDamping(0.05).setAngularDamping(0.6).setCanSleep(false).setCcdEnabled(P.mass < 2000));
      P.shapes.forEach(({ h: [hx, hy, hz], p }, i) => {
        const d = C.cuboid(hx, hy, hz).setTranslation(...p).setFriction(0.4).setCollisionGroups(G_BODY);
        if (i) d.setMass(0);
        else {
          const [X, Y, Z] = P.box || [1, 1, 1].map((_, k) => Math.max(...P.shapes.map((s) => Math.abs(s.p[k]) + s.h[k])) * (k === 1 ? 0.5 : 1));
          d.setMassProperties(P.mass, { x: P.com[0] - p[0], y: P.com[1] - p[1], z: P.com[2] - p[2] }, { x: P.mass * (Y * Y + Z * Z) / 3, y: P.mass * (X * X + Z * Z) / 3, z: P.mass * (X * X + Y * Y) / 3 }, { x: 0, y: 0, z: 0, w: 1 });
        }
        world.createCollider(d, body);
      });
      if (P.deck) { const D = P.deck; world.createCollider(C.cuboid(D.x, 0.03, (D.z1 - D.z0) / 2).setTranslation(0, D.y - 0.03, (D.z0 + D.z1) / 2).setMass(0).setFriction(1).setCollisionGroups(G_BODY), body); }
      const ctrl = world.createVehicleController(body);
      ctrl.indexUpAxis = 1; ctrl.setIndexForwardAxis = 2;
      const wp = P.wheels || model.wheels.map((w) => [w.steerG.position.x, w.steerG.position.z]);
      const connY = P.radius + P.rest - 9.81 / (wp.length * P.stiff); // 静止時に設計どおりの車高になるように
      wp.forEach(([x, z], i) => {
        ctrl.addWheel({ x, y: connY, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, P.rest, P.radius);
        ctrl.setWheelSuspensionStiffness(i, P.stiff);
        ctrl.setWheelSuspensionCompression(i, 2.3 * Math.sqrt(P.stiff / 32));
        ctrl.setWheelSuspensionRelaxation(i, 3.0 * Math.sqrt(P.stiff / 32));
        ctrl.setWheelMaxSuspensionTravel(i, 0.3);
        ctrl.setWheelMaxSuspensionForce(i, P.mass * 60);
        ctrl.setWheelFrictionSlip(i, P.grip || 2.2);
        ctrl.setWheelSideFrictionStiffness(i, 1.0);
      });
      return { body, ctrl, connY, phys: P, model };
    }
    const models = {}, units = {};
    const shade = (g) => { if (place.shadows) g.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial) o.castShadow = o.receiveShadow = true; }); };
    const modelOf = (id) => {
      if (models[id]) return models[id];
      const m = models[id] = garage.build(id); scene.add(m.root); addMirrors(m); shade(m.root);
      return m;
    };
    function spawn(id, at) {
      remove(id);
      const def = VEHICLES[id], m = modelOf(id), u = { id, def, spec: def.spec, ...makeBody(def.phys, at, m), x: at.x, y: at.y, z: at.z, th: at.th, v: 0, prevV: 0, steer: 0, turned: 0, lean: 0, pedal: 0, gear: def.gears.includes('P') ? 'P' : 'N', pbrake: !def.bike, winker: '', curbT: 0 };
      units[id] = u; m.root.visible = true;
      if (def.fork) cargo?.initFork(u); if (def.crane) cargo?.initCrane(u);
      return u;
    }
    function remove(id) {
      const u = units[id]; if (!u) return;
      if (u.trailer) uncouple(u);
      if (u.fork) cargo.removeFork(u); if (u.crane) cargo.removeCrane(u);
      world.removeVehicleController(u.ctrl); world.removeRigidBody(u.body);
      u.model.root.visible = false; delete units[id];
    }

    // ---------- 乗っている車 ----------
    let car = { id: vehicleId };
    const look = { yaw: 0, pitch: 0, dist: 1 };
    const VIEW_DEF = [{ pitch: 0, dist: 1 }, { pitch: 0.42, dist: 1 }, { pitch: 1.5, dist: 1 }, { pitch: 0.16, dist: 0.62, yaw: Math.PI / 2 }];
    function toggleSafe() {
      const c = car.crane; if (!c) return; c.safe = !c.safe; crane = { ...crane, safe: c.safe }; tick(c.safe ? 500 : 380);
      say(c.safe ? '過負荷防止装置を ON にしました' : '過負荷防止装置を OFF にしました。無理をすると車ごと横転します', 3000);
    }
    function setView(v) {
      view = v % (car.def.fork ? 4 : 3); look.dist = VIEW_DEF[view].dist; center();
      place.setView(view);
    }
    function center() { // 正面を向く（ジャイロは、今の端末の向きを正面にする）
      look.yaw = VIEW_DEF[view].yaw || 0; look.pitch = view === 0 && car.def.fork ? -0.12 : VIEW_DEF[view].pitch; gyro.center();
    }
    // スワイプとジャイロを合わせた視点。上下は視点ごとの範囲におさめる（車の外からの視点では、上を向くとカメラが下がる）
    const gyroPitch = () => (view === 0 ? gyro.pitch : -gyro.pitch);
    const clampPitch = (p) => Math.min(view === 0 ? 1.0 : view === 2 ? 1.57 : 1.35, Math.max(view === 0 ? -1.2 : view === 2 ? 1.1 : 0.04, p));
    function board(u) { // 乗り込む
      car = u; if (u.def.fork && u.anchored) { u.anchored = false; u.still = 0; u.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); } vehicleId = u.id; turned = u.turned; gear = u.gear; pbrake = u.pbrake; winker = u.winker; lastTh = null;
      crane = { on: !!u.crane?.on, out: u.crane?.out || 0, hooked: false, near: false, safe: true }; guide = ''; levers = [0, 0, 0, 0];
      setView(u.crane?.on && view === 0 ? 1 : view);
    }
    // ---------- 荷台の連結・切り離し ----------
    const tq = new Q(), upright = (p) => new V3(0, 1, 0).applyQuaternion(tq.copy(p.body.rotation())).y;
    function setTrailers() { // 荷台を全部はじめの位置に置く
      for (const k of trailers) { world.removeVehicleController(k.ctrl); world.removeRigidBody(k.body); scene.remove(k.model.root); k.model.root.traverse((o) => o.geometry?.dispose()); }
      trailers.length = 0;
      for (const d of place.trailers || []) {
        const m = garage.buildTrailer(d), k = { ...makeBody(trailerPhys(d.len), { ...d, y: d.y - 0.06 }, m), name: d.name, len: d.len, by: null };
        k.body.setBodyType(RAPIER.RigidBodyType.Fixed, true); scene.add(m.root); shade(m.root); trailers.push(k);
      }
    }
    const hitch = () => { const i = place.trailers?.findIndex((d) => d.coupled); if (i >= 0 && units.tractor) couple(units.tractor, trailers[i]); };
    const planar = (body, z = 0) => { const p = new V3(0, 0, z).applyQuaternion(tq.copy(body.rotation())).add(body.translation()), f = new V3(0, 0, 1).applyQuaternion(tq); return { x: p.x, z: p.z, th: Math.atan2(f.x, f.z) }; };
    // いちばん近い荷台のキングピンまでのずれ（トラクターから見て back: 後ろへ, left: 左へ）
    function pinSight(u) {
      const c = planar(u.body, KINGPIN); let best = null;
      for (const k of trailers) {
        const p = planar(k.body), dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.th), n = Math.cos(c.th), d = Math.hypot(dx, dz);
        if (!k.by && d < 9 && (!best || d < best.d)) best = { k, d, back: -(dx * s + dz * n), left: dx * n - dz * s, ang: Math.atan2(Math.sin(p.th - c.th), Math.cos(p.th - c.th)) };
      }
      if (best) best.ok = best.d < 0.32 && Math.abs(best.ang) < 1.2;
      return best;
    }
    function couple(u, k) {
      const D = RAPIER.RigidBodyType.Dynamic, a = planar(u.body, KINGPIN), b = planar(k.body), t = u.body.translation();
      u.body.setBodyType(D, true); k.body.setBodyType(D, true); u.anchored = false; u.still = 0;
      u.body.setTranslation({ x: t.x + b.x - a.x, y: t.y, z: t.z + b.z - a.z }, true); // ジョーがピンをくわえる位置へ
      u.pin = world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 1.1, z: KINGPIN }, { x: 0, y: 1.1, z: 0 }), u.body, k.body, true); u.pin.setContactsEnabled(false);
      u.trailer = k; k.by = u;
    }
    function uncouple(u) {
      const k = u.trailer; world.removeImpulseJoint(u.pin, true); u.pin = u.trailer = k.by = null;
      cargo.lash(k, false); k.body.setLinvel({ x: 0, y: 0, z: 0 }, true); k.body.setAngvel({ x: 0, y: 0, z: 0 }, true); k.body.setBodyType(RAPIER.RigidBodyType.Fixed, true); // 補助脚で立つ
    }
    function toggleTow() {
      const u = car; if (!u.def.tow) return;
      if (Math.abs(u.v) > 0.15) return say('止まってから操作してください');
      if (u.trailer) {
        if (!pbrake) return say('パーキングブレーキを ON にしてから切り離してください');
        const n = u.trailer.name; uncouple(u); tick(420); return say(`${n}の荷台を切り離しました。補助脚で立っています。前へ出られます`, 3200);
      }
      const s = pinSight(u); if (!s) return say('切り離してある荷台の前へ、まっすぐ後退してください');
      if (!s.ok) return say('キングピンに届いていません。案内を見ながら後退してください');
      couple(u, s.k); tick(760); say(`${s.k.name}の荷台を連結しました。補助脚を上げて出発できます`, 3200);
    }
    // 荷台に乗っている、ほかの車
    const onDeck = (k) => Object.values(units).find((o) => { if (o === k.by) return false; const p = new V3().copy(o.body.translation()).sub(k.body.translation()).applyQuaternion(tq.copy(k.body.rotation()).invert()), D = k.phys.deck; return p.y > 0.9 && Math.abs(p.x) < 1.8 && p.z > D.z0 - 1.6 && p.z < D.z1 + 1; });
    function setVehicle(id) {
      if (id === car.id && units[id]) return;
      if (persistent) {
        if (Math.abs(car.v) > 0.3) return say('止まってから乗り換えてください');
        car.turned = turned; car.pbrake = true; car.winker = ''; board(units[id]); say(`${VEHICLES[id].name}に乗り換えました`);
      } else { const at = { x: car.x, y: car.y, z: car.z, th: car.th }; remove(car.id); board(spawn(id, at)); }
    }
    function respawn() { // はじめの位置に戻す（倉庫は荷物も全部）
      const id = car.id;
      if (persistent) { cargo.clear(); Object.keys(units).forEach(remove); setTrailers(); for (const [k, at] of Object.entries(place.spawns)) spawn(k, at); hitch(); }
      place.reset(); hits = 0;
      if (persistent) board(units[id]); else board(spawn(id, place.start));
      groups();
    }
    // 地面や建物を「1」の組にする（ツメが引っかからないように）
    const groups = () => { if (cargo) world.forEachCollider((c) => { if ((c.collisionGroups() >>> 0) === 0xffffffff) c.setCollisionGroups(G_FIXED); }); };
    function stand() { // 倉庫で横転: 荷物はそのままに、近くの空いた場所へ起こす
      const { id, x, z, th } = car, half = new RAPIER.Cuboid(1.3, 0.8, id === 'forklift' ? 1.7 : 4); remove(id);
      let at = place.spawns[id];
      search: for (const d of [0, 3, 5, 8, 12]) for (let i = 0; i < (d ? 8 : 1); i++) {
        const p = { x: x + Math.sin(th + i * Math.PI / 4) * d, z: z + Math.cos(th + i * Math.PI / 4) * d, th }; p.y = place.floorAt(p.x, p.z);
        if (!world.intersectionWithShape({ x: p.x, y: p.y + 1.2, z: p.z }, yawQ(th), half)) { at = p; break search; }
      }
      board(spawn(id, at)); groups(); hits++;
      for (const k of trailers) if (!k.by && upright(k) < 0.9) { const p = k.body.translation(), f = new V3(0, 0, 1).applyQuaternion(bq.copy(k.body.rotation())); k.body.setTranslation({ x: p.x, y: place.start.ground, z: p.z }, true); k.body.setRotation(yawQ(Math.atan2(f.x, f.z)), true); }
      say('横転したので車を起こしました。荷物はそのままです', 3500);
    }
    function recover() { const at = place.recover(car.x, car.z, car.th); board(spawn(car.id, at)); }

    // ---------- ギア・パーキングブレーキ・ウィンカー ----------
    const brakeHeld = () => keys.has('ArrowDown') || keys.has('Space') || pedals.brake > 0;
    function shift(g) {
      if (!car.def.gears.includes(g)) { if (car.def.bike && g === 'R') say('バイクにバックギアはありません'); return; }
      if (g === gear) return;
      const kmh = Math.abs(car.v) * 3.6;
      if (!car.def.bike) {
        if (gear === 'P' && !brakeHeld()) return say('ブレーキを踏みながらシフトしてください');
        if ((g === 'P' || g === 'R' || (gear === 'R' && g !== 'N')) && kmh > 2) return say('完全に止まってからシフトしてください');
      }
      gear = car.gear = g;
    }
    function togglePbrake() {
      if (car.def.bike) return;
      if (pbrake && car.trailer) { const on = onDeck(car.trailer); if (on) return say(`${VEHICLES[on.id].name}が荷台に乗っています。先に降ろしてください`); }
      if (car.crane?.on) return say('クレーンを格納してから走行してください');
      pbrake = car.pbrake = !pbrake; tick(pbrake ? 500 : 380);
    }
    const wk = { acc: 0, armed: false };
    function setWinker(d) { winker = car.winker = winker === d ? '' : d; wk.acc = 0; wk.armed = false; }
    function toggleCrane() {
      if (!car.def.crane) return;
      if (!car.crane.on) { if (Math.abs(car.v) > 0.1) return say('止まってからクレーンに切り替えてください'); pbrake = car.pbrake = true; turned = 0; cargo.lash(car, false); gear = car.gear = 'P'; if (view === 0) setView(1); }
      cargo.setCrane(car, !(car.crane.on && !car.crane.stow));
    }
    let lastBlink = false, meterFrame = 0;
    function updateLamps(u, t) {
      const me = u === car, w = u.winker, on = !!w && Math.floor(t / 420) % 2 === 0;
      if (me && on !== lastBlink) { lastBlink = on; blink = on; if (w) tick(on ? 1700 : 1150); }
      const set = (arr, lit, c) => arr.forEach((l) => l.material.color.set(lit ? c : l.userData.off));
      for (const L of [u.model.L, u.trailer?.model.L]) if (L) {
        set(L.wl, on && (w === 'L' || w === 'H'), 0xffa21a); set(L.wr, on && (w === 'R' || w === 'H'), 0xffa21a);
        set(L.brake, me && u.pedal > 0, 0xff2a2a); set(L.rev, me && u.gear === 'R', 0xffffff);
      }
      if (me && view === 0 && ++meterFrame % 4 === 0) garage.drawMeter({ kmh: Math.round(Math.abs(u.v) * 3.6), gear, gears: u.def.gears, winker: w, blink: on, pbrake });
    }
    // 曲がり終えてハンドルを戻したらウィンカーを自動で消す
    let lastTh = null;
    function winkerAuto() {
      const th = car.th;
      if (lastTh !== null && (winker === 'L' || winker === 'R')) {
        let d = th - lastTh; d = Math.atan2(Math.sin(d), Math.cos(d));
        wk.acc += d;
        if ((winker === 'L' && wk.acc > 0.7) || (winker === 'R' && wk.acc < -0.7)) wk.armed = true;
        if (wk.armed && Math.abs(car.steer) < 0.06) { winker = car.winker = ''; wk.armed = false; }
      }
      lastTh = th;
    }
    if (persistent) { for (const [id, at] of Object.entries(place.spawns)) spawn(id, at); setTrailers(); hitch(); place.load(); board(units[vehicleId]); }
    else board(spawn(vehicleId, place.start));
    groups();
    setView(0);
    root.__shift = shift; root.__pbrake = togglePbrake; root.__winker = setWinker; root.__crane = toggleCrane; root.__hook = () => car.crane && cargo.toggleHook(car);
    root.__setVehicle = setVehicle; root.__setView = setView; root.__respawn = respawn; root.__recover = recover; root.__safe = toggleSafe; root.__tow = toggleTow; root.__center = center;

    // ---------- 入力 ----------
    const keys = new Set();
    const LEVER_KEYS = [['KeyJ', 'KeyU'], ['KeyK', 'KeyI'], ['KeyL', 'KeyO'], ['Semicolon', 'KeyP']]; // [手前, 奥]
    const kd = (e) => {
      keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyV') setView(view + 1);
      if (e.code === 'KeyT') respawn();
      if (e.code === 'KeyY' && place.recover) recover();
      if (e.code === 'KeyC') { toggleCrane(); toggleTow(); }
      if (e.code === 'KeyB') root.__hook();
      if (['KeyP', 'KeyR', 'KeyN', 'KeyD', 'KeyF'].includes(e.code) && !car.crane?.on) shift(e.code[3]);
      if (e.code === 'KeyG') togglePbrake();
      if (e.code === 'KeyQ') setWinker('L'); if (e.code === 'KeyE') setWinker('R'); if (e.code === 'KeyH') setWinker('H');
      const n = +e.code.slice(5); if (e.code.startsWith('Digit') && course.vehicles[n - 1]) setVehicle(course.vehicles[n - 1]);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    };
    const ku = (e) => keys.delete(e.code), clearKeys = () => keys.clear();
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', clearKeys);

    // スワイプで視点変更、2本指で寄る・引く
    const ptr = new Map();
    const down = (e) => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); };
    const span = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const move = (e) => {
      const p = ptr.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1], pinch = ptr.size === 2 ? span() : 0;
      p[0] = e.clientX; p[1] = e.clientY;
      if (pinch) { look.dist = Math.min(6, Math.max(0.35, look.dist * pinch / Math.max(20, span()))); return; }
      look.yaw -= dx * 0.006;
      const g = gyroPitch(); look.pitch = clampPitch(clampPitch(look.pitch + g) + (view === 0 ? -dy : dy) * 0.005) - g;
    };
    const up = (e) => ptr.delete(e.pointerId);
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { look.dist = Math.min(6, Math.max(0.35, look.dist + e.deltaY * 0.001)); }, { passive: true });

    // ---------- 運転 ----------
    const bq = new Q(), fwd = new V3();
    const DT = 1 / 60;
    let acc = 0, frame = 0, lv = [0, 0, 0, 0];
    const EX = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC;
    // まわす力とブレーキを車輪へ。車輪は（倉庫では）荷物やほかの車に乗り上げない
    const wheels = (p, dt, force, hold, all) => {
      const n = p.ctrl.numWheels(), D = p.phys.driveIdx;
      for (let i = 0; i < n; i++) { p.ctrl.setWheelEngineForce(i, all ? force / n : D.includes(i) ? force / D.length : 0); p.ctrl.setWheelBrake(i, hold); }
      p.ctrl.updateVehicle(dt, cargo ? EX : undefined, undefined, undefined);
      // Rapier の車両は横の力を重心の高さ近くにかけるので、そのままではほとんどロールしない。
      // 遠心力ぶんの傾ける力を足す（rollH: ロールの中心から重心までの高さ m。強すぎる力は頭打ちにして、舗装路では横転させない）
      if (p.phys.rollH) {
        const v = speedOf(p), a = p.body.angvel().y * v, k = p.phys.mass * p.phys.rollH * 7 * Math.tanh(a / 7) * dt; // speedOf が fwd を車の前向きにする
        p.body.applyTorqueImpulse({ x: fwd.x * k, y: fwd.y * k, z: fwd.z * k }, true);
      }
    };
    const speedOf = (p) => { const r = p.body.rotation(), l = p.body.linvel(); fwd.set(0, 0, 1).applyQuaternion(bq.set(r.x, r.y, r.z, r.w)); return l.x * fwd.x + l.y * fwd.y + l.z * fwd.z; };
    // パーキングブレーキをかけて止まった車は、荷役の間に少しずつ動かないよう、その場に固定する
    function anchor(u, still, dt) {
      if (!cargo || u.def.fork && u === car) return;
      u.still = still ? (u.still || 0) + dt : 0;
      const on = u.still > 0.8 && !u.crane?.on; // クレーンの作業中は、アウトリガーと車輪だけで立っている
      if (on === !!u.anchored) return; u.anchored = on;
      for (const p of [u, u.trailer]) p?.body.setBodyType(on ? RAPIER.RigidBodyType.Fixed : RAPIER.RigidBodyType.Dynamic, true);
    }
    function park(u, dt) { // 乗っていない車は止めておく
      anchor(u, Math.abs(u.v) < 0.05, dt);
      u.v = speedOf(u); wheels(u, dt, 0, u.phys.mass * 0.1, false);
      if (u.trailer) wheels(u.trailer, dt, 0, u.trailer.phys.mass * 0.1, false);
      cargo?.lash(u, false); if (u.trailer) cargo?.lash(u.trailer, false);
    }
    function drive(u, dt) {
      const sp = u.spec, P = u.phys, mass = P.mass + (u.trailer?.phys.mass || 0);
      const kSteer = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
      const kThr = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('Space') ? 1 : 0);
      const v = speedOf(u), t = u.body.translation();
      const rough = place.offRoad(t.x, t.z);
      // AT: アクセルは選んだギアの方向にしか進まない。ブレーキペダルは減速・停止保持だけ
      const accel = Math.max(0, kThr, pedals.gas), pedal = Math.max(0, -kThr, pedals.brake);
      u.pedal = pedal;
      const dir = gear === 'D' || gear === 'F' ? 1 : gear === 'R' ? -1 : 0;
      let force = 0, hold = 0, all = false; // force は m/s^2
      if (dir) {
        const vmax = dir > 0 ? sp.max : sp.rev || 3.5, vd = v * dir;
        if (accel > 0) force = vd < vmax ? dir * sp.acc * accel * Math.max(0.12, 1 - vd / vmax) : 0;
        else if (!pedal && vd < (u.def.fork ? 0.5 : 1.6) && !u.def.bike) force = dir * (u.def.fork ? 0.5 : 0.9); // クリープ
      }
      if (u.def.fork && dir) { // 坂: 積んだ重さに負けないトルクを出し、下りは最高速で抑える（fwd は speedOf が更新済み）
        const up = fwd.y * dir; if (accel && up > 0.02) force += dir * 9.81 * up * 1.25;
        if (v * dir > (dir > 0 ? sp.max : sp.rev) + 0.1) { force = -dir * 3; all = true; }
      }
      if (!accel && Math.abs(v) > 0.3) { force -= Math.sign(v) * (u.def.fork ? 1.4 : dir ? 0.7 : 0.25); all = true; } // エンジンブレーキ・転がり抵抗
      if (pedal) {
        if (Math.abs(v) > 0.4) { force = -Math.sign(v) * sp.brake * pedal; all = true; }
        else { force = 0; hold = 1; }
      }
      if (gear === 'P') { force = 0; hold = 1; }
      if (pbrake) {
        // 後輪を止める。かけたまま走ると強い抵抗
        if (Math.abs(v) > 0.4) { force -= Math.sign(v) * 4; all = true; }
        else { force *= 0.1; hold = 1; }
      }
      if (pbrake && accel && dir && !toast) say('パーキングブレーキが ON のままです');
      if (gear === 'N' && accel && !toast) say('ギアがニュートラルです');
      if (gear === 'P' && accel && !toast && !u.crane?.on) say('ギアがパーキングです');
      if (rough) force -= Math.sign(v) * 2.5 * (sp.rough ?? 1) * Math.min(1, Math.abs(v));
      // トレーラーのブレーキは後ろの車輪にも配る
      if (u.trailer) {
        const own = all ? P.mass / mass : 0, k = u.trailer.phys;
        wheels(u.trailer, dt, all ? force * k.mass : 0, hold * k.mass * 0.1, all);
        wheels(u, dt, all ? force * P.mass : force * mass, hold * P.mass * 0.1, all && own > 0);
      }
      // ハンドル: 握っている間はその角度のまま。離すと、走っているほど早く、止まっているとゆっくり真っすぐに戻る（フォークリフトは戻らない）
      if (sp.hold) { if (kSteer) turned = Math.max(-1, Math.min(1, turned + kSteer * dt * 0.9)); }
      else if (!gripped) {
        if (kSteer) turned += (kSteer - turned) * Math.min(1, dt * 5);
        else {
          const back = 0.8 + 2.4 * Math.min(1, Math.abs(v) / 6);
          turned -= Math.sign(turned) * Math.min(Math.abs(turned), Math.min(1, (Math.abs(turned) + 0.08) * back) * dt);
        }
      }
      const tgt = (turned * sp.steer) / (1 + Math.abs(v) / sp.fall);
      u.steer += (tgt - u.steer) * Math.min(1, dt * 12);
      for (const i of P.steerIdx) u.ctrl.setWheelSteering(i, u.steer);
      if (!u.trailer) wheels(u, dt, force * mass, hold * P.mass * 0.1, all);
      u.v = v;
      if (cargo) {
        anchor(u, pbrake && Math.abs(v) < 0.05, dt);
        const go = !pbrake || Math.abs(v) > 0.3; cargo.lash(u, go); if (u.trailer) cargo.lash(u.trailer, go);
        lv = levers.map((l, i) => l || (keys.has(LEVER_KEYS[i][0]) ? 1 : 0) - (keys.has(LEVER_KEYS[i][1]) ? 1 : 0));
        if (u.fork) cargo.stepFork(u, lv, dt);
      }
    }
    function afterStep() {
      const u = car, P = u.phys;
      // 縁石に乗り上げた回数（車輪ごとに、縁石に乗った瞬間を数える）
      if (place.curbSet) {
        let onCurb = false;
        for (let i = 0; i < u.ctrl.numWheels(); i++) { const g = u.ctrl.wheelGroundObject(i); if (g && place.curbSet.has(g.handle)) onCurb = true; }
        if (onCurb) { if (!u.curbT) hits++; u.curbT = 45; } else if (u.curbT) u.curbT--; // 1回の乗り上げを1回と数える
      }
      // 正面衝突（急減速）
      if (Math.abs(u.prevV) - Math.abs(u.v) > (P.mass > 3000 ? 1.2 : 2.5)) hits++;
      winkerAuto();
      u.prevV = u.v;
      const t = u.body.translation(); u.x = t.x; u.y = t.y; u.z = t.z;
      place.step(DT, u);
      // ひっくり返ったら起こす。コースから大きく落ちたら道に戻す
      const r = u.body.rotation(), upY = new V3(0, 1, 0).applyQuaternion(bq.set(r.x, r.y, r.z, r.w)).y;
      if (upY < 0.3 || (u.trailer && upright(u.trailer) < 0.3)) { u.flip = (u.flip || 0) + 1; if (u.flip > 90) { if (place.recover) recover(); else if (persistent) stand(); else board(spawn(u.id, { x: t.x, y: 0.1, z: t.z, th: u.th })); } }
      else u.flip = 0;
      if (place.lost?.(t.x, t.y, t.z)) { recover(); say('道に戻しました'); }
    }

    // ---------- 描画 ----------
    const camQ = new Q(), lookE = new THREE.Euler(0, 0, 0, 'YXZ'), lq = new Q(), eye = new V3(), aim = new V3();
    function drawWheels(p) {
      p.model.wheels.forEach((w, k) => {
        const i = p.phys.visual ? p.phys.visual[k] : k;
        w.pivot.rotation.x = p.ctrl.wheelRotation(i) || 0;
        w.steerG.rotation.y = p.ctrl.wheelSteering(i) || 0;
        const sl = p.ctrl.wheelSuspensionLength(i);
        if (sl != null) w.steerG.position.y = p.connY - sl;
      });
    }
    function drawUnit(u, t) {
      const m = u.model, me = u === car, tr = u.body.translation(), r = u.body.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      fwd.set(0, 0, 1).applyQuaternion(q);
      u.x = tr.x; u.y = tr.y; u.z = tr.z; u.th = Math.atan2(fwd.x, fwd.z);
      m.root.position.set(tr.x, tr.y, tr.z); m.root.quaternion.copy(q);
      m.cockpit.visible = me && view === 0;
      for (const o of m.hide) o.visible = !(me && view === 0);
      updateLamps(u, t);
      if (m.lean) { u.lean += ((-u.body.angvel().y * Math.abs(u.v) * 0.045) - u.lean) * 0.1; m.lean.rotation.z = Math.max(-0.6, Math.min(0.6, u.lean)); }
      drawWheels(u);
      if (m.sw && me) m.sw.rotation.z = -turned * u.def.lock * Math.PI / 180;
      if (m.bar) m.bar.rotation.y = u.steer * 0.8;
      if (u.fork) cargo.drawFork(u, me ? lv : []); if (u.crane) cargo.drawCrane(u, me);
    }
    function sync(t) {
      for (const u of Object.values(units)) drawUnit(u, t);
      for (const k of trailers) { const a = k.body.translation(), g = k.model; g.root.position.set(a.x, a.y, a.z); g.root.quaternion.copy(k.body.rotation()); g.legs.position.y += ((k.by ? 0.42 : 0) - g.legs.position.y) * 0.08; drawWheels(k); }
      cargo?.sync(); place.sync(t, view, car, camera.position);
      const m = car.model, sp = car.spec, yaw = look.yaw + gyro.yaw, pitch = clampPitch(look.pitch + gyroPitch());
      if (view === 0) {
        // 運転席: 車体にくっついたカメラ（段差で揺れる）
        bq.copy(m.root.quaternion);
        eye.set(...sp.eye).applyQuaternion(bq).add(m.root.position);
        camera.position.copy(eye);
        lookE.set(pitch, Math.PI + yaw, 0);
        camera.quaternion.copy(camQ.copy(bq).multiply(lq.setFromEuler(lookE)));
        camera.fov = camera.aspect < 1 ? 82 : 68; // 縦画面は横が狭いので、広く写す
      } else {
        const dist = (car.def.tow && !car.trailer ? 12 : sp.dist) * look.dist * (view === 2 ? 3.2 : 1);
        aim.set(car.x, car.y + (view === 2 ? 0 : 1.4), car.z);
        if (view === 3) aim.set(car.x + Math.sin(car.th) * 1.4, car.y + 0.4 + car.fork.lift * 0.8, car.z + Math.cos(car.th) * 1.4);
        else if (car.crane?.on) { aim.lerp(car.crane.hp, 0.5); if (view === 1) aim.y = Math.max(aim.y, 1.6); }
        const ang = car.th + Math.PI + yaw, cpp = Math.cos(pitch), sp2 = Math.sin(pitch), k = view === 2 && car.crane?.on ? 0.55 : view === 2 && car.fork ? 1.2 : 1;
        camera.position.set(aim.x + Math.sin(ang) * dist * k * cpp, aim.y + dist * k * sp2, aim.z + Math.cos(ang) * dist * k * cpp);
        const floor = place.pts ? car.y - 6 : 0.3; if (camera.position.y < floor) camera.position.y = floor;
        camera.lookAt(aim);
        camera.fov = 60;
      }
      const wide = view === 2 && !place.pts; scene.fog.near = wide ? 600 : fog[0]; scene.fog.far = wide ? 900 : fog[1];
      camera.updateProjectionMatrix();
      if (place.shadows) { sun.target.position.set(car.x + Math.sin(car.th) * 4, 0, car.z + Math.cos(car.th) * 4); sun.position.copy(sun.target.position).add(aim.set(14, 34, 12)); }
      speed = Math.round(Math.abs(car.v) * 3.6);
      wheelDeg = -turned * car.def.lock;
      if (++frame % 6 === 0) hud();
    }
    function hud() {
      area = place.areaAt(car.x, car.z);
      const s = place.status?.(); if (s && typeof s === 'object') tasks = s; else status = s || '';
      alarm = false;
      if (car.fork) {
        const f = car.fork, g = !cargo.holding(car) && cargo.sight(car), cm = (x) => `${Math.abs(Math.round(x * 100))}cm`, deg = Math.round(f.tilt * 57.3);
        guide = `ツメ ${f.lift.toFixed(2)}m ・ ${deg ? `${deg > 0 ? '前傾' : '後傾'}${Math.abs(deg)}°` : '水平'}`;
        const h = cargo.holding(car); if (h) guide += ` ・ ${h.name} ${h.mass}kg`;
        else if (g && !(g.depth > 0.12 && Math.abs(g.dy) < 0.05)) guide += ` ／ 差込口 ${Math.abs(g.dy) < 0.05 ? '高さOK' : `${g.dy > 0 ? '下へ' : '上へ'}${cm(g.dy)}`}・${Math.abs(g.dx) < 0.12 ? '左右OK' : `${g.dx > 0 ? '右へ' : '左へ'}${cm(g.dx)}`}`;
        else if (g) guide += ' ／ 奥まで入りました。リフトを上げ';
      } else if (car.crane) {
        const c = car.crane, h = cargo.hooked(); alarm = !!c.alarm;
        const n = { on: c.on, out: c.out, safe: c.safe, hooked: !!h, near: !!h || (c.on && !!cargo.hookTarget(car)) };
        if (Object.keys(n).some((k) => n[k] !== crane[k])) crane = n;
        guide = c.on ? `ブーム ${c.len.toFixed(1)}m ${Math.round(c.luff * 57.3)}° ・ 半径 ${cargo.radius(c).toFixed(1)}m ・ 荷重 ${h ? (h.mass / 1000).toFixed(1) : '0.0'} / 定格 ${cargo.rated(c).toFixed(1)}t ・ 傾き ${(c.lean * 57.3).toFixed(1)}°` : '';
      } else if (car.def.tow) {
        const s = !car.trailer && pinSight(car), n = { on: !!car.trailer, near: !!s?.ok }; if (n.on !== tow.on || n.near !== tow.near) tow = n;
        const dock = car.trailer && place.dockSight(car.trailer), cm = (x) => `${Math.abs(Math.round(x * 100))}cm`;
        guide = s ? `${s.k.name}の荷台 ・ ${s.ok ? '連結できます' : `${s.back > 0 ? '後ろへ' : '前へ'}${Math.abs(s.back).toFixed(1)}m ・ ${Math.abs(s.left) < 0.12 ? '左右OK' : `${s.left > 0 ? '左へ' : '右へ'}${cm(s.left)}`}`}`
          : dock ? `バース${dock.n} ・ ${dock.on ? '接車しました。渡し板が出ています' : dock.ready ? '接車OK。パーキングブレーキを ON に' : `あと${dock.gap.toFixed(1)}m ・ ${Math.abs(dock.side) < 0.3 ? '左右OK' : `${dock.side > 0 ? '左へ' : '右へ'}${cm(dock.side)}`}`}` : car.trailer ? `${car.trailer.name}の荷台を連結中` : '荷台なし';
      } else guide = '';
    }
    const resize = () => {
      const w = root.clientWidth, h = root.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      for (const m of Object.values(models)) if (m.room) m.room.position.x = w < h ? -0.2 : 0; // 縦画面では端で切れるので、ルームミラーを運転席側へ寄せる
    };
    resize(); addEventListener('resize', resize);
    const step = () => {
      for (const u of Object.values(units)) { if (u === car) drive(u, DT); else park(u, DT); if (u.crane) cargo.stepCrane(u, u === car ? lv : [], DT); }
      for (const k of trailers) if (!k.by) wheels(k, DT, 0, 0, false);
      world.timestep = DT; world.step(); afterStep();
    };
    let last = performance.now(), raf, held = false;
    const loopFn = (t) => {
      raf = requestAnimationFrame(loopFn);
      const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); acc += dt; last = t; gyro.update(dt);
      if (held) acc = 0;
      let n = 0;
      while (acc >= DT && n < 5) { step(); acc -= DT; n++; }
      if (n === 5) acc = 0;
      if (car.model.room) car.model.room.position.x = camera.aspect < 1 ? -0.2 : 0;
      sync(t); renderMirrors(car.model); renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loopFn);
    // 動作確認用: 描画とは別に物理だけを進められる
    root.__dbg = { get car() { return car; }, units, trailers, pinSight, place, cargo, world, hold: (h) => (held = h), step, hud, info: () => renderer.info.render, camera,
      input: (o) => { if ('turned' in o) { turned = o.turned; gripped = true; } if ('gas' in o) pedals.gas = o.gas; if ('brake' in o) pedals.brake = o.brake; if (o.levers) levers = o.levers; } };
    return () => {
      cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', clearKeys); removeEventListener('resize', resize);
      scene.traverse((o) => { o.geometry?.dispose(); });
      mirrorTargets.forEach((x) => x.dispose()); renderer.dispose(); world.free();
    };
  }

  // 指1本だけを追う。grab / slide は (event, 要素の枠) を受け取る
  function drag(grab, slide, release) {
    let id = null;
    const end = (e) => { if (e.pointerId === id) { id = null; release(); } };
    return {
      onpointerdown: (e) => {
        e.preventDefault();
        if (id !== null) return;
        id = e.pointerId;
        try { e.currentTarget.setPointerCapture(id); } catch {}
        grab(e, e.currentTarget.getBoundingClientRect());
      },
      onpointermove: (e) => { if (e.pointerId === id) slide(e, e.currentTarget.getBoundingClientRect()); },
      onpointerup: end, onpointercancel: end, onlostpointercapture: end,
    };
  }
  // ペダル: 指の高さが踏みこみ量。上へスワイプで強く、下へで弱く（触れている間は最低 0.1）
  function pedal(key) {
    const set = (e, b) => { pedals[key] = Math.min(1, Math.max(0.1, (b.bottom - b.height * 0.1 - e.clientY) / (b.height * 0.75))); };
    return drag(set, set, () => (pedals[key] = 0));
  }
  // ハンドル: ふちを持って回す。真ん中あたりを触ったときは左右のスワイプで回す
  let grip = null;
  const steering = drag(
    (e, b) => {
      const x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
      grip = { x, y, rim: Math.hypot(x, y) > b.width * 0.2 }; gripped = true;
    },
    (e, b) => {
      const x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, R = b.width / 2;
      let turn; // 右回りが正（ラジアン）
      if (grip.rim) {
        turn = Math.atan2(grip.x * y - grip.y * x, grip.x * x + grip.y * y);
        turn *= Math.min(1, Math.hypot(x, y) / (R * 0.4)); // 中心の近くを通っても急に回らない
      } else turn = (x - grip.x) / (R * 1.6) * V.lock * Math.PI / 180; // ハンドルの幅ほどでいっぱいまで
      grip.x = x; grip.y = y;
      turned = Math.max(-1, Math.min(1, turned - (turn * 180 / Math.PI) / V.lock));
    },
    () => (gripped = false),
  );
  // ウィンカーレバー: 国産車と同じく、上で左・下で右。1回のスワイプで1段だけ動く（出ているときに逆へ動かすと消える）
  const NOTCH = 18;
  let lever = null;
  const leverPos = $derived(winker === 'L' ? -1 : winker === 'R' ? 1 : 0);
  const stalk = drag(
    (e) => (lever = { y: e.clientY, done: false }),
    (e) => {
      const dy = e.clientY - lever.y;
      if (lever.done || Math.abs(dy) < NOTCH) return;
      lever.done = true;
      const dir = Math.sign(dy);
      if (dir === leverPos) return;
      root.__winker(leverPos ? winker : dir < 0 ? 'L' : 'R'); // 同じ向きをもう一度渡すと消える
    },
    () => { if (!lever.done) say('レバーを上にスワイプで左、下にスワイプで右ウィンカー'); },
  );
  // ボタンは pointerdown で即反応させる（片手でブレーキを押したまま別の指で押しても click は来ないため）
  const tap = (fn) => ({
    onpointerdown: (e) => { e.preventDefault(); fn(); },
    onclick: (e) => { if (e.detail === 0) fn(); }, // キーボード操作（Enter/Space）
  });
  const Gp = pedal('gas'), B = pedal('brake');
  // シフト: つまんで上下にスワイプし、離したところのギアに入る。押しただけなら、そのギアに入る
  let shiftTo = $state(null); // スワイプ中に選んでいるギア
  const shifter = (() => {
    let y0 = 0, from = 0, hit = 0, moved = false;
    const cell = (e, b) => Math.max(0, Math.min(V.gears.length - 1, Math.floor((e.clientY - b.top) / (b.height / V.gears.length))));
    return drag(
      (e, b) => { y0 = e.clientY; hit = cell(e, b); from = V.gears.indexOf(gear); moved = false; shiftTo = V.gears[hit]; },
      (e, b) => {
        const d = e.clientY - y0; if (!moved && Math.abs(d) < 12) return;
        moved = true;
        // 今のギアをつまんだときは指の位置、ほかの所から始めたときは動かした分だけ
        const i = hit === from ? cell(e, b) : from + Math.round(d / (b.height / V.gears.length));
        shiftTo = V.gears[Math.max(0, Math.min(V.gears.length - 1, i))];
      },
      () => { const g = shiftTo; shiftTo = null; if (g) root?.__shift(g); },
    );
  })();
  // 荷役レバー: つまんで上下に動かした分だけ倒れ、速さも変わる。離すと止まる
  const lever4 = [0, 1, 2, 3].map((i) => {
    let y0 = 0;
    return drag((e) => (y0 = e.clientY), (e, b) => { const d = (e.clientY - y0) / (b.height * 0.34); levers[i] = Math.abs(d) < 0.15 ? 0 : Math.max(-1, Math.min(1, d)); }, () => (levers[i] = 0));
  });
  // 長押しでの文字選択・メニュー（とそのバイブ）を出さない
  function noLongPress(node) {
    const ts = (e) => { if (!e.target.closest('a, .back, .gyro')) e.preventDefault(); }; // 打ち消すと click が来ないので、← とジャイロ（iPhone の許可に click が要る）は除く
    const cm = (e) => e.preventDefault();
    node.addEventListener('touchstart', ts, { passive: false });
    node.addEventListener('contextmenu', cm);
    return { destroy() { node.removeEventListener('touchstart', ts); node.removeEventListener('contextmenu', cm); } };
  }
</script>

{#if !course}
  <div class="home" style="--accent:{game.color}">
    <div class="topbar">
      <a class="btn btn--icon" href="#/" aria-label="一覧へ戻る">←</a>
      <ShareButton {game} />
    </div>
    <h1>{game.title}</h1>
    <p class="lead">コースを選んで出発</p>
    <div class="courses">
      {#each COURSES as c}
        <button class="course" style="--c:{c.color}" onclick={() => start(c.id)}>
          <span class="art">{c.icon}</span>
          <span class="txt"><b>{c.name}</b><small>{c.desc}</small><em>{#each c.vehicles as v}<i>{VEHICLES[v].icon} {VEHICLES[v].name}</i>{/each}</em></span>
        </button>
      {/each}
    </div>
  </div>
{:else}
{#key courseId}
<div class="game" bind:this={root} use:noLongPress style="--accent:{game.color}">
  <canvas bind:this={canvas}></canvas>
  {#if !ready}<div class="loading">{course.icon} {course.name}を準備中…</div>{:else}

  <div class="hud">
    <div class="row">
      <button class="btn btn--icon back" onclick={quit} aria-label="コース選択へ戻る">←</button>
      <span class="pill"><b>{speed}</b>km/h</span>
      <span class="pill gearpill"><b>{gear}</b>{#if pbrake}<i class="pb">Ⓟ</i>{/if}<i class="wk" class:lit={blink && (winker === 'L' || winker === 'H')}>◀</i><i class="wk" class:lit={blink && (winker === 'R' || winker === 'H')}>▶</i></span>
      {#if tasks}
        <span class="pill task" class:done={tasks.rack[0] === tasks.rack[1]}>棚入れ<b>{tasks.rack[0]}/{tasks.rack[1]}</b></span>
        <span class="pill task" class:done={tasks.yard[0] === tasks.yard[1]}>資材置場<b>{tasks.yard[0]}/{tasks.yard[1]}</b></span>
      {:else}<span class="pill">接触<b>{hits}</b></span>{/if}
      {#if status}<span class="pill"><b>{status}</b></span>{/if}
      <span class="pill area">📍<b>{area}</b></span>
    </div>
    <div class="row end">
      <div class="looks">
        <button class="btn view" {...tap(() => root.__setView((view + 1) % viewCount))}>👁 {VIEWS[view]}</button>
        {#if canGyro}
          <button class="vbtn gyro" class:on={gyroOn} onclick={toggleGyro} aria-label="ジャイロ視点" aria-pressed={gyroOn}><span>📱</span><small>ジャイロ</small></button>
          {#if gyroOn}<button class="vbtn" {...tap(() => root.__center())} aria-label="今の向きを正面にする"><span>🎯</span><small>正面</small></button>{/if}
        {/if}
      </div>
      {#each course.vehicles as v}
        <button class="vbtn" class:on={vehicleId === v} {...tap(() => root.__setVehicle(v))} aria-label={VEHICLES[v].name}>
          <span>{VEHICLES[v].icon}</span><small>{VEHICLES[v].short || VEHICLES[v].name}</small>
        </button>
      {/each}
      {#if course.recover}<button class="vbtn" {...tap(() => root.__recover())}><span>↩️</span><small>道に戻る</small></button>{/if}
      <button class="vbtn" {...tap(() => root.__respawn())}><span>🏁</span><small>{course.resetLabel}</small></button>
    </div>
    {#if guide}<div class="guide" class:alarm>{guide}</div>{/if}
    {#if toast}<div class="toast">{toast}</div>{/if}
  </div>

  <div class="controls" class:work={crane.on}>
    <div class="left">
      {#if V.crane && crane.on}
        <div class="cranebtns">
          <button class="act" class:on={crane.hooked} class:near={crane.near && !crane.hooked} {...tap(() => root.__hook())}>🪝 {crane.hooked ? '玉外し' : '玉掛け'}</button>
          <button class="act" {...tap(() => root.__crane())}>🚚 格納して走行</button>
          <button class="act safe" class:off={!crane.safe} {...tap(() => root.__safe())}>過負荷防止 {crane.safe ? 'ON' : 'OFF'}</button>
        </div>
      {:else}
      <div class="gears" {...shifter} role="group" aria-label="シフト（上下にスワイプ）">
        {#each V.gears as g}
          <button class="gbtn" class:on={(shiftTo ?? gear) === g} class:moving={shiftTo && shiftTo !== gear} onclick={(e) => e.detail === 0 && root.__shift(g)} aria-label={{ F: '前進', N: 'ニュートラル', R: '後進' }[g] || g}>{g}</button>
        {/each}
      </div>
      <div class="switches">
        {#if !V.bike}
          <button class="pbk" class:on={pbrake} {...tap(() => root.__pbrake())} role="switch" aria-checked={pbrake} aria-label="パーキングブレーキ"><span>パーキング<br />ブレーキ</span><b>{pbrake ? 'ON' : 'OFF'}</b></button>
        {/if}
        <button class="haz" class:on={winker === 'H'} {...tap(() => root.__winker('H'))} aria-label="ハザード" aria-pressed={winker === 'H'}>△</button>
      </div>
      <div class="pads">
        <button class="pad brake" class:on={pedals.brake} style="--p:{pedals.brake}" {...B} aria-label="ブレーキ"><span>ブレーキ</span></button>
        <button class="pad gas" class:on={pedals.gas} style="--p:{pedals.gas}" {...Gp} aria-label="アクセル"><span>アクセル</span></button>
      </div>
      {/if}
    </div>
    <div class="rightcol">
    {#if V.tow}<button class="act" class:near={tow.near} {...tap(() => root.__tow())}>🔗 {tow.on ? '荷台を切り離す' : '荷台を連結'}</button>{/if}
    {#if V.crane && !crane.on}<button class="act" {...tap(() => root.__crane())}>🏗️ クレーン操作</button>{/if}
    {#if leverSet.length}
      <div class="levers" class:big={crane.on}>
        {#each leverSet as l, i (l.name)}
          <div class="lever" {...lever4[i]} role="slider" tabindex="0" aria-label="{l.name}レバー（奥で{l.up}、手前で{l.down}）" aria-orientation="vertical" aria-valuemin="-1" aria-valuemax="1" aria-valuenow={levers[i]}>
            <small>{l.up}</small><span class="slot"><i style="transform:translateY({levers[i] * 100}%)"></i></span><small>{l.down}</small><b>{l.name}</b>
          </div>
        {/each}
      </div>
    {/if}
    {#if !crane.on}
    <div class="right">
      <div class="stalk" {...stalk} role="slider" tabindex="0" aria-label="ウィンカーレバー（上で左、下で右）" aria-orientation="vertical"
        aria-valuemin="-1" aria-valuemax="1" aria-valuenow={leverPos} aria-valuetext={['左', '消灯', '右'][leverPos + 1]}>
        <i class:on={winker === 'L'} class:lit={blink && winker === 'L'}>◀</i>
        <i class:on={winker === 'R'} class:lit={blink && winker === 'R'}>▶</i>
      </div>
      <div class="arm" style="transform:rotate({leverPos * 15}deg)" aria-hidden="true"></div>
      <div class="wheel" class:on={gripped} {...steering} role="slider" tabindex="0" aria-label="ハンドル（回して操作）"
        aria-valuemin={-V.lock} aria-valuemax={V.lock} aria-valuenow={Math.round(wheelDeg)}>
        <svg viewBox="-50 -50 100 100" style="transform:rotate({wheelDeg}deg)" aria-hidden="true">
          {#if V.bike}
            <path d="M-34 6 L-14 -4 H14 L34 6" class="spoke" />
            <path d="M-46 11 L-31 4 M46 11 L31 4" class="rim" />
            <circle r="8" cy="-4" class="hub" />
          {:else}
            <circle r="42" class="rim" />
            <path d="M-38 0 H38 M0 0 V38" class="spoke" />
            <circle r="13" class="hub" />
            <path d="M0 -47 V-37" class="mark" />
          {/if}
        </svg>
      </div>
    </div>
    {/if}
    </div>
  </div>
  <p class="hint">ハンドルは回す、ペダルは上下のスワイプで加減 ・ 画面をスワイプで視点移動 ・ キー: ←→ ハンドル / ↑ アクセル / ↓ ブレーキ / {V.gears.join(' ')} ギア / G パーキングブレーキ / Q E ウィンカー / H ハザード / V 視点 / 1-3 車種 / T 最初から{course.recover ? ' / Y 道に戻る' : ''}{V.fork || V.crane ? ' / U-J I-K O-L P-; レバー' : ''}{V.crane ? ' / C クレーン / B 玉掛け' : ''}</p>
  {/if}
</div>
{/key}
{/if}

<style>
  .game {
    position: fixed; inset: 0; z-index: 10; background: #6ec3ff;
    touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overflow: hidden;
    -webkit-tap-highlight-color: transparent;
  }
  .game :global(*) { -webkit-touch-callout: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  button { touch-action: none; -webkit-user-select: none; user-select: none; }

  /* ---- 上部: 計器と切り替え（狭い画面では折り返す） ---- */
  .hud {
    position: absolute; top: calc(var(--safe-t) + 8px); left: calc(var(--safe-l) + 8px); right: calc(var(--safe-r) + 8px);
    display: flex; flex-direction: column; gap: 6px; pointer-events: none;
  }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .row.end { justify-content: flex-end; }
  .row > * { pointer-events: auto; }
  .back { width: 40px; min-height: 40px; }
  .pill {
    background: rgba(15, 13, 43, .72); color: #fff; min-height: 36px; padding: 0 12px; gap: 6px;
    white-space: nowrap; font-size: 12px;
  }
  .pill b { color: #fff; font-size: 16px; min-width: 2ch; text-align: right; }
  .area b { text-align: left; }
  .view { min-height: 44px; padding: 0 14px; font-size: 13px; white-space: nowrap; }
  .looks { display: flex; gap: 6px; align-items: center; margin-right: auto; }
  .vbtn {
    width: 54px; height: 48px; border: 0; border-radius: var(--r-sm); cursor: pointer;
    background: rgba(15, 13, 43, .65); color: #fff; font: 700 9.5px/1.1 var(--font); padding: 0 2px;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  }
  .vbtn span { font-size: 19px; line-height: 1; }
  .vbtn.on { background: var(--accent); color: #0f0d2b; }
  .gearpill b { color: #ffd23f; }
  .gearpill i { font-style: normal; font-size: 12px; }
  .gearpill .pb { color: #ff5a5a; font-weight: 900; }
  .wk { color: #2a4a33; }
  .wk.lit { color: #2bff6a; }
  .toast {
    align-self: center; background: rgba(15, 13, 43, .85); color: #fff; padding: 8px 16px; border-radius: 14px;
    font-size: 13px; font-weight: 700; text-align: center; max-width: 100%;
  }

  /* ---- 下部: 左=シフト・スイッチ・ペダル / 右=ハンドルとウィンカーレバー ---- */
  .controls {
    --wheel: 156px; --stalk: 50px;
    position: absolute; left: calc(var(--safe-l) + 12px); right: calc(var(--safe-r) + 12px); bottom: calc(var(--safe-b) + 22px);
    display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none;
  }
  .rightcol { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  .lever { width: 52px; display: flex; flex-direction: column; align-items: center; gap: 2px; cursor: ns-resize; touch-action: none; color: #cfd6e4; font: 700 11px/1.2 var(--font); }
  .levers { display: flex; gap: 6px; pointer-events: auto; padding: 5px; border-radius: var(--r-md); background: rgba(15, 13, 43, .7); }
  .cranebtns { display: flex; flex-direction: column; gap: 10px; grid-column: 1 / -1; }
  .left { display: grid; grid-template: 'gear sw' auto 'gear pads' auto / auto auto; gap: 8px; align-items: end; justify-content: start; }
  .left button, .gears, .stalk, .wheel { pointer-events: auto; }
  .switches { grid-area: sw; display: flex; gap: 8px; }
  .pads { grid-area: pads; display: flex; gap: 10px; }
  .pad {
    position: relative; overflow: hidden; width: 80px; height: 140px; padding: 0; white-space: nowrap; border: 0; border-radius: var(--r-md);
    font: 900 15px/1 var(--font); color: #fff; box-shadow: 0 0 0 3px rgba(255, 255, 255, .35) inset; cursor: pointer;
  }
  /* 踏みこみ量を下からの高さで見せる */
  .pad::before {
    content: ''; position: absolute; inset: 0; background: rgba(255, 255, 255, .45);
    transform: scaleY(var(--p)); transform-origin: bottom;
  }
  .pad span { position: relative; }
  .right { position: relative; flex: none; width: calc(var(--wheel) + var(--stalk)); height: var(--wheel); }
  /* ウィンカーレバー: ハンドルの裏から右へ伸びる。触れる範囲はハンドルの右側全体 */
  .stalk {
    position: absolute; right: 0; top: 0; bottom: 0; width: calc(var(--stalk) + 26px); padding: 10px 13px; border-radius: var(--r-md);
    display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end;
    background: linear-gradient(90deg, transparent, rgba(15, 13, 43, .5) 45%); cursor: ns-resize; touch-action: none;
  }
  .stalk i { font: 900 18px/1 var(--font); color: #a9b0c0; }
  .stalk i.on { color: #2f8a4d; }
  .stalk i.lit { color: #2bff6a; }
  .arm {
    position: absolute; left: calc(var(--wheel) / 2); top: calc(50% - 7px); width: calc(var(--wheel) / 2 + var(--stalk) - 6px); height: 14px;
    border-radius: 4px 7px 7px 4px; transform-origin: 0 50%; transition: transform .12s ease-out; pointer-events: none;
    background: linear-gradient(90deg, #3a3e4a 78%, #14161c 78%); box-shadow: 0 0 0 1.5px rgba(255, 255, 255, .55);
  }
  .wheel { position: absolute; left: 0; top: 0; width: var(--wheel); height: var(--wheel); border-radius: 50%; background: rgba(15, 13, 43, .4); cursor: grab; touch-action: none; }
  .wheel.on { cursor: grabbing; background: rgba(15, 13, 43, .55); }
  .wheel svg { display: block; width: 100%; height: 100%; pointer-events: none; }
  .wheel path, .wheel circle { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .wheel .rim { stroke: #f6f4ff; stroke-width: 10; }
  .wheel .spoke { stroke: #cfd6e4; stroke-width: 7; }
  .wheel .hub { fill: #cfd6e4; }
  .wheel .mark { stroke: #ff5a5a; stroke-width: 5; stroke-linecap: butt; }
  .gas { background: rgba(40, 170, 100, .78); }
  .brake { background: rgba(220, 70, 90, .78); }
  .pad.on { box-shadow: 0 0 0 3px #fff inset; }
  .haz {
    width: 48px; height: 44px; border: 0; border-radius: var(--r-sm); cursor: pointer; font: 900 18px/1 var(--font);
    background: rgba(15, 13, 43, .7); color: #ff7a7a; box-shadow: 0 0 0 2px rgba(255, 122, 122, .4) inset;
  }
  .haz.on { background: #ffb020; color: #1a1200; }
  .gears { grid-area: gear; touch-action: none; cursor: ns-resize; display: flex; flex-direction: column; background: rgba(15, 13, 43, .7); border-radius: var(--r-sm); padding: 4px; gap: 3px; }
  .gbtn {
    width: 52px; height: 44px; border: 0; border-radius: 8px; cursor: pointer; background: transparent; color: #8b93a5;
    font: 900 18px/1 var(--font);
  }
  .gbtn.on { background: #ffd23f; color: #0f0d2b; }
  .gbtn.on.moving { box-shadow: 0 0 0 3px #fff inset; }
  .pbk {
    height: 44px; border: 0; border-radius: var(--r-sm); cursor: pointer; padding: 0 10px; white-space: nowrap;
    display: flex; gap: 8px; align-items: center; justify-content: center;
    background: rgba(15, 13, 43, .7); color: #cfd6e4; font: 700 10px/1.25 var(--font);
  }
  .pbk b { font-size: 12px; min-width: 25px; color: #8b93a5; }
  .pbk.on { background: #d8344a; color: #fff; }
  .pbk.on b { color: #fff; }
  .hint {
    position: absolute; bottom: calc(var(--safe-b) + 3px); left: 0; right: 0; text-align: center; margin: 0;
    font-size: 10px; color: rgba(15, 13, 43, .7); pointer-events: none;
  }
  /* タッチ端末ではキーボードの説明を出さない */
  @media (pointer: coarse) { .hint { display: none; } }

  /* 縦持ち: 幅が足りないので、ペダルをシフトの下に置く */
  @media (max-aspect-ratio: 1/1) {
    .controls { --stalk: 46px; bottom: calc(var(--safe-b) + 16px); }
    .controls.work { flex-direction: column; align-items: flex-end; gap: 10px; }
    .controls.work .cranebtns { flex-direction: row; }
    .left { grid-template: 'gear sw' auto 'pads pads' auto / auto 1fr; }
    .switches { flex-direction: column-reverse; align-items: flex-start; width: 0; } /* 幅はペダルに合わせ、はみ出す分はハンドルの上の空きへ */
    .pads { gap: 8px; }
    .pad { width: 72px; }
  }
  /* 横持ち: 荷役レバーはハンドルの左隣に置く */
  @media (min-aspect-ratio: 1/1) {
    .rightcol { flex-direction: row; align-items: flex-end; }
  }
  @media (min-aspect-ratio: 1/1) and (max-width: 760px) {
    .controls { --wheel: 136px; --stalk: 42px; }
    .pad { width: 68px; }
    .lever { width: 46px; }
  }
  @media (max-aspect-ratio: 1/1) and (max-width: 385px) {
    .controls { --wheel: 134px; --stalk: 42px; }
    .lever { width: 42px; } .levers { gap: 4px; }
    .pad { width: 68px; font-size: 13px; }
  }
  @media (max-aspect-ratio: 1/1) and (max-width: 345px) {
    .controls { --wheel: 118px; --stalk: 38px; }
    .pad { width: 62px; font-size: 12px; }
  }

  /* ---- 荷役レバー ---- */
  .lever small { font-size: 11px; color: #ffd23f; }
  .lever b { font-size: 10px; white-space: nowrap; }
  .slot { position: relative; width: 12px; height: 64px; border-radius: 6px; background: #05060c; margin: 2px 0; }
  .slot i { position: absolute; left: -11px; top: calc(50% - 11px); width: 34px; height: 22px; border-radius: 9px; background: linear-gradient(#e8ebf2, #98a0b0); box-shadow: 0 2px 0 #05060c; }
  .levers.big .lever { width: 62px; } .levers.big .slot { height: 116px; } .levers.big .slot i { left: -15px; top: calc(50% - 17px); width: 42px; height: 34px; }
  .levers.big small { font-size: 13px; } .levers.big b { font-size: 12px; }
  .act {
    pointer-events: auto; min-height: 46px; padding: 0 14px; border: 0; border-radius: var(--r-sm); cursor: pointer; white-space: nowrap;
    background: rgba(15, 13, 43, .78); color: #fff; font: 800 13px/1.2 var(--font); box-shadow: 0 0 0 2px rgba(255, 255, 255, .3) inset;
  }
  .act.safe { font-size: 12px; opacity: 0.9; } .act.off { background: #b3261e; }
  .act.near { background: #ffd23f; color: #0f0d2b; } .act.on { background: #e8622c; }
  .guide { align-self: center; background: rgba(15, 13, 43, .82); color: #ffe9a6; padding: 6px 12px; border-radius: 12px; font: 700 12px/1.35 var(--font); font-variant-numeric: tabular-nums; text-align: center; max-width: 100%; }
  .guide.alarm { background: #d8344a; color: #fff; }
  .task.done { background: rgba(31, 122, 74, .9); }
  .loading { position: absolute; inset: 0; display: grid; place-items: center; background: #17143a; color: #fff; font-weight: 800; }

  /* ---- コース選択 ---- */
  .home { max-width: 640px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--s-4); }
  .home h1 { font-size: min(var(--fs-xl), 7.6vw); font-weight: 900; line-height: 1.2; }
  .lead { color: var(--text-dim); font-weight: 700; }
  .courses { display: grid; gap: var(--s-4); }
  .course {
    display: grid; grid-template-columns: 88px 1fr; align-items: stretch; padding: 0; border: 0; border-radius: var(--r-lg); overflow: hidden; cursor: pointer;
    background: var(--surface); color: var(--text); box-shadow: var(--lift); text-align: left; font: 500 var(--fs-sm)/1.5 var(--font);
  }
  .course:active { transform: translateY(4px); box-shadow: 0 0 0 var(--bg-deep); }
  .course .art { display: grid; place-items: center; font-size: 2.75rem; background: var(--c); }
  .course .txt { display: flex; flex-direction: column; gap: 4px; padding: var(--s-4); }
  .course .txt b { font-size: var(--fs-lg); font-weight: 900; line-height: 1.2; }
  .course small { font-size: var(--fs-sm); color: var(--text-dim); }
  .course em { display: flex; flex-wrap: wrap; gap: 6px; font-style: normal; margin-top: 4px; }
  .course em i { font-style: normal; font-weight: 700; font-size: var(--fs-xs); background: var(--surface-2); border-radius: var(--r-pill); padding: 2px 10px; white-space: nowrap; }
</style>
