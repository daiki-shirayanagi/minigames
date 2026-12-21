// 峠タイムアタック本体: 描画（空・霧・画面効果・自動解像度）、カメラ、レースの進行、ゴースト。
import * as THREE from 'three/webgpu';
import {
  pass, mrt, output, normalView, velocity, packNormalToRGB, unpackRGBToNormal, sample, vec3, vec4, float, uniform, mix, smoothstep,
  normalWorldGeometry, texture, equirectUV, positionWorld, cameraPosition, max, pow, length, screenUV, fog, densityFogFactor, clamp,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { preload, manager, tex, loadCar } from './assets.js';
import { buildCourse } from './course.js';
import { buildTerrain, buildFarTerrain, terrainMaterial, buildRoad, roadMaterial, railSides, buildRails, buildSigns, buildForest } from './world3d.js';
import { createCar, createCarModel, poseCar } from './car.js';
import { createAudio } from './audio.js';

const QUALITY = {
  high: { pr: 2, minPr: 0.7, shadow: 2048, ao: true, bloom: true, trees: 9000, spacing: 3 },
  low: { pr: 2, minPr: 0.5, shadow: 1024, ao: false, bloom: false, trees: 3200, spacing: 4 },
};
const SPLITS = [0.25, 0.5, 0.75];
const GHOST_HZ = 15;

export async function createTouge(canvas, { quality = 'high', onStatus, onEvent, onHud } = {}) {
  const P = new URLSearchParams(location.search);
  quality = P.get('q') || quality;
  const Q = QUALITY[quality] ?? QUALITY.high;
  const lite = quality === 'low';
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: /[?&]webgl\b/.test(location.search) });
  manager.onProgress = (_, done, total) => onStatus?.({ loading: `読み込み中… ${done}/${total}` });
  const [, , carScene] = await Promise.all([renderer.init(), preload(lite ? 4 : 8), loadCar().catch((e) => { console.warn(e); return null; })]);
  onStatus?.({ loading: 'コースを作っています…' });
  await new Promise((r) => setTimeout(r, 0));
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  const dpr = window.devicePixelRatio || 1;
  const maxPr = Math.min(dpr, Q.pr), minPr = Math.min(maxPr, Q.minPr);
  const prKey = 'touge-pr-' + quality;
  let saved = 0;
  try { saved = +localStorage.getItem(prKey) || 0; } catch {}
  let pr = Math.max(minPr, Math.min(maxPr, +P.get('pr') || saved || (lite ? 0.9 : 1.25)));
  renderer.setPixelRatio(pr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.15, 5000);

  // ---- 夕方の光 ----
  const SUN = new THREE.Vector3(-0.62, 0.25, 0.55).normalize();
  const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.72, 0.45), 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  const sc = sun.shadow.camera;
  sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 420;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // ---- 空（箱庭と同じ作り。雲の濃淡は空の写真から） ----
  const uZenith = uniform(new THREE.Color(0.17, 0.27, 0.52)), uHorizon = uniform(new THREE.Color(0.9, 0.66, 0.5));
  const uSunDir = uniform(SUN), uSunCol = uniform(new THREE.Color(1.0, 0.7, 0.42));
  const uCloudLit = uniform(new THREE.Color(1.0, 0.72, 0.52));
  const skyTex = tex('sky');
  const skyColor = (d, sunAmt) => {
    const up = smoothstep(-0.02, 0.5, d.y);
    let c = mix(uHorizon, uZenith, pow(up, 0.6));
    const L = texture(skyTex, equirectUV(d)).r.mul(2.5);
    const cloud = smoothstep(0.95, 1.9, L).mul(smoothstep(0.0, 0.18, d.y)).mul(0.75);
    c = mix(c.mul(mix(float(1), L.div(1.25), 0.3)), uCloudLit.mul(L.mul(0.7)), cloud);
    const sd = max(d.dot(uSunDir), 0);
    // 太陽の方は明るく黄色く
    c = c.add(uSunCol.mul(pow(sd, 6).mul(0.45)));
    return c.add(uSunCol.mul(pow(sd, 900).mul(sunAmt)));
  };
  const bgDir = normalWorldGeometry.normalize();
  scene.backgroundNode = skyColor(vec3(bgDir.x, max(bgDir.y, -0.02), bgDir.z).normalize(), 30);
  // 霧（空の地平線と同じ色。太陽の方角は明るく）
  const viewDir = positionWorld.sub(cameraPosition).normalize();
  const fogCol = skyColor(vec3(viewDir.x, clamp(viewDir.y, 0.0, 0.08), viewDir.z).normalize(), 0);
  scene.fogNode = fog(fogCol, densityFogFactor(0.00085));
  const envScene = new THREE.Scene();
  const envMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  envMat.colorNode = skyColor(positionWorld.normalize(), 0).mul(smoothstep(-0.4, 0.05, positionWorld.normalize().y).mul(0.7).add(0.3));
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), envMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0, 0.1, 200, { size: 256 });
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;

  // ---- コースと景色 ----
  const C = buildCourse();
  const T = buildTerrain(C, { spacing: Q.spacing });
  const tMat = terrainMaterial({ lite });
  const terrain = new THREE.Mesh(T.geometry, tMat);
  terrain.receiveShadow = true;
  const far = new THREE.Mesh(buildFarTerrain(T.bbox), tMat);
  const startS = 10, finishS = C.N - 21;
  const road = new THREE.Mesh(buildRoad(C), roadMaterial({ lite, startS, finishS }));
  road.receiveShadow = true;
  const rail = railSides(C);
  const rails = buildRails(C, rail, { lite });
  const signs = buildSigns(C, rail);
  const forest = buildForest(C, T, { count: Q.trees, rail });
  scene.add(terrain, far, road, rails, signs, forest.group);

  // ---- 車とゴースト ----
  const model = createCarModel();
  if (carScene && !P.has('boxcar')) model.useMeshy(carScene, { front: P.get('front') === '1' ? 1 : -1 });
  scene.add(model.root);
  const car = createCar(C, rail);
  const ghostModel = createCarModel({ ghost: true });
  ghostModel.root.visible = false;
  scene.add(ghostModel.root);
  const ghostState = { x: 0, y: 0, z: 0, h: 0, n: 0, steer: 0, latAcc: 0, lonAcc: 0, wheelRot: 0 };
  let best = null;
  try { best = JSON.parse(localStorage.getItem('touge-best') || 'null'); } catch {}

  // ---- 画面効果 ----
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  scenePass.setMRT(Q.ao ? mrt({ output, normal: packNormalToRGB(normalView), velocity }) : mrt({ output, velocity }));
  const sColor = scenePass.getTextureNode('output');
  const sDepth = scenePass.getTextureNode('depth');
  const sVel = scenePass.getTextureNode('velocity');
  let lit = sColor;
  if (Q.ao) {
    const nt = scenePass.getTextureNode('normal');
    scenePass.getTexture('normal').type = THREE.UnsignedByteType;
    const aoPass = ao(sDepth, sample((uv) => unpackRGBToNormal(nt.sample(uv))), camera);
    aoPass.resolutionScale = 0.5;
    aoPass.radius.value = 1.2;
    aoPass.distanceExponent.value = 1.5;
    aoPass.thickness.value = 2.0;
    lit = vec4(sColor.rgb.mul(mix(float(1), aoPass.getTextureNode().r, 0.8)), sColor.a);
  }
  const aa = P.has('notraa') ? lit : traa(lit, sDepth, sVel, camera);
  const glow = Q.bloom ? bloom(aa, 0.15, 0.4, 0.9) : null;
  const vig = float(1).sub(pow(length(screenUV.sub(0.5)).mul(1.3), 2.6).mul(0.5));
  pipeline.outputNode = P.has('nopost') ? sColor : vec4((glow ? aa.rgb.add(glow.rgb) : aa.rgb).mul(vig), 1);

  // ---- カメラ ----
  const cam = { h: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), shake: 0, orbit: 0, fovBase: 62, far: 1 };
  function snapCamera() {
    const st = car.st;
    cam.h = st.h;
    cam.pos.set(st.x - Math.sin(st.h) * 6.4, st.y + 2.3, st.z - Math.cos(st.h) * 6.4);
    cam.look.set(st.x, st.y + 1.0, st.z);
  }
  function updateCamera(dt) {
    const st = car.st;
    if (state === 'ready') {
      // スタート前は車のまわりをゆっくり回る
      cam.orbit += dt * 0.25;
      const a = st.h + Math.PI * 0.8 + Math.sin(cam.orbit) * 0.9;
      camera.position.set(st.x + Math.sin(a) * 6.5 * cam.far, st.y + 1.6, st.z + Math.cos(a) * 6.5 * cam.far);
      camera.lookAt(st.x, st.y + 0.7, st.z);
      camera.fov = cam.fovBase;
      camera.updateProjectionMatrix();
      cam.h = st.h; snapCamera();
      return;
    }
    // 車の向きを少し遅れて追う（ドリフトの角度が見える）
    let d = st.h - cam.h;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    cam.h += d * Math.min(1, dt * 3.2);
    const dist = (6.0 + st.speed * 0.025) * cam.far, up = (2.0 + st.speed * 0.008) * cam.far;
    const want = new THREE.Vector3(st.x - Math.sin(cam.h) * dist, st.y + up, st.z - Math.cos(cam.h) * dist);
    cam.pos.lerp(want, Math.min(1, dt * 10));
    // 地面にめり込まないように
    const gy = T.heightAt(cam.pos.x, cam.pos.z) + 0.8;
    if (cam.pos.y < gy) cam.pos.y = gy;
    const lookAhead = 3 + st.speed * 0.05;
    cam.look.set(st.x + Math.sin(st.h) * lookAhead, st.y + 1.1, st.z + Math.cos(st.h) * lookAhead);
    camera.position.copy(cam.pos);
    cam.shake = Math.max(cam.shake * Math.exp(-dt * 6), st.hit * 0.25);
    const rough = st.offroad ? 0.04 * Math.min(1, st.speed / 15) : 0;
    const s = cam.shake + rough;
    if (s > 0.001) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
    camera.lookAt(cam.look);
    camera.fov = cam.fovBase + Math.min(14, st.speed * 0.3);
    camera.updateProjectionMatrix();
  }

  // ---- 影は車のまわりだけ ----
  function updateSun() {
    const st = car.st;
    const cx = st.x + Math.sin(st.h) * 20, cz = st.z + Math.cos(st.h) * 20;
    sun.target.position.set(cx, st.y, cz);
    sun.position.set(cx + SUN.x * 200, st.y + SUN.y * 200, cz + SUN.z * 200);
  }

  // ---- レースの進行 ----
  let state = 'ready'; // ready → countdown → run → finish
  let raceT = 0, countT = 0, splitIdx = 0;
  const splits = [];
  let rec = [];
  const input = { steer: 0, brake: 0 };
  const audio = createAudio();
  function emit(e) { onEvent?.(e); }
  function setState(s) { state = s; emit({ type: 'state', state: s }); }
  const atN = +P.get('at') || 6; // デバッグ: ?at=n で途中から
  function start() {
    audio.start();
    car.reset(atN);
    snapCamera();
    raceT = 0; countT = 3; splitIdx = 0; splits.length = 0; rec = [];
    ghostModel.root.visible = !!best?.g;
    setState('countdown');
    emit({ type: 'count', n: 3 });
  }
  function fmt(t) { return t.toFixed(2); }
  function progress() { return Math.min(1, Math.max(0, (car.st.n - startS) / (finishS - startS))); }

  function ghostAt(t) {
    const g = best?.g;
    if (!g) return false;
    const f = t * GHOST_HZ, i = Math.floor(f), u = f - i;
    if (i + 1 >= g.length / 4) return false;
    const a = i * 4, b = a + 4;
    ghostState.x = g[a] + (g[b] - g[a]) * u;
    ghostState.y = g[a + 1] + (g[b + 1] - g[a + 1]) * u;
    ghostState.z = g[a + 2] + (g[b + 2] - g[a + 2]) * u;
    let dh = g[b + 3] - g[a + 3];
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    ghostState.h = g[a + 3] + dh * u;
    ghostState.wheelRot += 0.5;
    return true;
  }

  function tick(dt) {
    const st = car.st;
    let throttle = 0, brake = 0, steer = 0;
    if (state === 'countdown') {
      const before = Math.ceil(countT);
      countT -= dt;
      const now = Math.ceil(countT);
      if (now !== before && now > 0) emit({ type: 'count', n: now });
      if (countT <= 0) { setState('run'); emit({ type: 'count', n: 0 }); }
      brake = 1;
    } else if (state === 'run') {
      throttle = 1; brake = input.brake; steer = input.steer;
      raceT += dt;
      if (rec.length / 4 <= raceT * GHOST_HZ) rec.push(+st.x.toFixed(2), +st.y.toFixed(2), +st.z.toFixed(2), +st.h.toFixed(3));
      const p = progress();
      if (splitIdx < SPLITS.length && p >= SPLITS[splitIdx]) {
        const prev = best?.s?.[splitIdx];
        splits.push(raceT);
        emit({ type: 'split', idx: splitIdx, time: raceT, delta: prev != null ? raceT - prev : null });
        splitIdx++;
      }
      if (st.n >= finishS) {
        const isBest = !best || raceT < best.t;
        const prevBest = best?.t ?? null;
        if (isBest) {
          best = { t: raceT, s: splits.slice(), g: rec };
          try { localStorage.setItem('touge-best', JSON.stringify(best)); } catch {}
        }
        setState('finish');
        emit({ type: 'finish', time: raceT, best: best.t, prevBest, isBest });
      }
    } else if (state === 'finish') {
      brake = 0.45; steer = input.steer * 0.5;
      // ゴール後は道なりに少しハンドルを当てる
      const ta = Math.atan2(C.tx[st.n], C.tz[st.n]);
      let d = ta - st.h;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      steer += Math.max(-1, Math.min(1, -d * 3 - st.side * 0.15));
    } else {
      brake = 1;
    }
    // 物理は細かい刻みで
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < sub; i++) car.step(dt / sub, { steer, brake, throttle });
    model.uBrake.value = brake > 0 && state !== 'ready' ? 1 : 0;
    audio.update({ speed: st.speed, throttle, slip: st.slip, hit: st.hit, running: state === 'run' });
    // ゴースト
    if (ghostModel.root.visible) {
      const t = state === 'run' ? raceT : state === 'finish' ? raceT : 0;
      if (ghostAt(t)) {
        ghostModel.root.position.set(ghostState.x, ghostState.y, ghostState.z);
        ghostModel.root.rotation.set(0, ghostState.h - Math.PI / 2, 0);
      }
    }
  }

  // ---- 大きさ ----
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    cam.fovBase = w / h < 0.8 ? 66 : 58;
    cam.far = w / h < 0.8 ? 1.45 : 1; // 縦長の画面は少し引いて車を小さく
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  car.reset();
  poseCar(model, C, car.st, 1);
  snapCamera();
  updateSun();

  if (atN !== 6) { car.reset(atN); poseCar(model, C, car.st, 1); snapCamera(); }

  // ---- ループ ----
  let last = performance.now();
  let fpsT = last, frames = 0, goodSecs = 0, holdUp = 0, settle = 2, hudT = 0;
  const fixedPr = P.has('fixedpr');
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(dt);
    poseCar(model, C, car.st, dt);
    updateCamera(dt);
    updateSun();
    pipeline.render();
    hudT += dt;
    if (hudT > 0.05) {
      hudT = 0;
      const st = car.st;
      const along = Math.sin(st.h) * C.tx[st.n] + Math.cos(st.h) * C.tz[st.n];
      onHud?.({ time: state === 'countdown' || state === 'ready' ? 0 : raceT, speed: Math.round(st.speed * 3.6), progress: progress(), wrong: state === 'run' && along < -0.3 && st.speed > 3 });
    }
    frames++;
    if (now - fpsT > 1000) {
      const fps = frames * 1000 / (now - fpsT);
      if (settle > 0) settle--;
      else if (!fixedPr && document.visibilityState === 'visible') {
        let next = pr;
        if (fps < 50) { next = pr * Math.max(0.75, Math.sqrt(fps / 60)); holdUp = 10; }
        else if (holdUp > 0) holdUp--;
        else if (fps > 70) next = pr * Math.min(1.25, Math.sqrt(fps / 62));
        else if (fps >= 58 && ++goodSecs >= 4) { next = pr * 1.05; goodSecs = 0; }
        if (fps < 58) goodSecs = 0;
        next = Math.max(minPr, Math.min(maxPr, next));
        if (Math.abs(next - pr) > 0.01) {
          pr = next; renderer.setPixelRatio(pr); resize(); settle = 1;
          try { localStorage.setItem(prKey, pr.toFixed(3)); } catch {}
        }
      }
      onStatus?.({ fps: Math.round(fps), backend, res: Math.round(pr / dpr * 100) });
      frames = 0; fpsT = now;
    }
  });

  return {
    backend, scene, camera, renderer, car, course: C,
    get state() { return state; },
    get best() { return best?.t ?? null; },
    input, start,
    retry() { start(); },
    toReady() { car.reset(); state = 'ready'; emit({ type: 'state', state }); },
    clearBest() { best = null; try { localStorage.removeItem('touge-best'); } catch {} },
    audio,
    stats: { trees: forest.count, length: C.length },
    fmt,
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      audio.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
      envRT.dispose(); pmrem.dispose();
      pipeline.dispose?.();
      renderer.dispose();
    },
  };
}
