// 箱庭ワールド本体: レンダラー、カメラ、光、空、画面効果、時間帯、ピント合わせ。
import * as THREE from 'three/webgpu';
import {
  pass, mrt, output, normalView, velocity, packNormalToRGB, unpackRGBToNormal, sample, vec3, vec4, float,
  uniform, mix, smoothstep, normalWorldGeometry, texture, equirectUV, positionWorld, max, min, vec2, pow, screenUV, hash, time, length, clamp, sin,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTerrain } from './terrain.js';
import { N2 } from './noisetex.js';
import { createGrass } from './grass.js';
import { createTrees } from './trees.js';
import { createRocks, createWater } from './props.js';
import { createLife } from './life.js';
import { height } from './layout.js';
import { preload, manager, skyTexture } from './assets.js';
import { createProps, propSpots } from './models.js';

// high: パソコン向け / low: スマホ向け（鏡面反射・AO・ブルームなし、影は止める、草は少なめ）
const QUALITY = {
  high: { pr: 3, minPr: 0.75, shadow: 4096, ao: true, bloom: true, refl: 0.5, grass: 1, liveShadow: true, fastDof: false },
  low: { pr: 3, minPr: 0.55, shadow: 1024, ao: false, bloom: false, refl: 0, grass: 0.3, liveShadow: false, fastDof: true },
};

const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function createDiorama(canvas, { quality = 'high', onStatus } = {}) {
  quality = new URLSearchParams(location.search).get('q') || quality;
  const Q = QUALITY[quality] ?? QUALITY.high;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: /[?&]webgl\b/.test(location.search) });
  // 写真テクスチャと空の HDRI を先に読む（モデルは後から順に届く）
  manager.onProgress = (_, done, total) => onStatus?.({ loading: `読み込み中… ${done}/${total}` });
  await Promise.all([renderer.init(), preload()]);
  const skyTex = skyTexture();
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  const dpr = window.devicePixelRatio || 1;
  // 解像度は fps を見て自動で上げ下げする（まずは控えめから）
  const maxPr = Math.min(dpr, Q.pr), minPr = Math.min(maxPr, Q.minPr);
  // 前回うまく回った解像度から始める（なければ控えめに）
  const prKey = 'diorama-pr-' + quality;
  let saved = 0;
  try { saved = +localStorage.getItem(prKey) || 0; } catch {}
  let pr = Math.max(minPr, Math.min(maxPr, +(new URLSearchParams(location.search).get('pr')) || saved || (quality === 'low' ? 1.0 : 1.5)));
  renderer.setPixelRatio(pr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  camera.position.set(9.5, 6.2, 11.5);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.2, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minDistance = 5.5;
  controls.maxDistance = 28;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 1.95; // 島の裏側も少し覗ける
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.8;
  controls.autoRotateSpeed = 0.35;
  controls.update();

  // ---- 光 ----
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  const sc = sun.shadow.camera;
  sc.left = -5.6; sc.right = 5.6; sc.top = 5.6; sc.bottom = -5.6; sc.near = 0.5; sc.far = 30;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.015;
  sun.shadow.radius = 2;
  sun.shadow.autoUpdate = Q.liveShadow; // スマホでは時刻を変えた時だけ影を描き直す
  scene.add(sun, sun.target);

  // ---- 空（背景と環境光は同じグラデーションを使う） ----
  const uZenith = uniform(new THREE.Color()), uHorizon = uniform(new THREE.Color()), uBelow = uniform(new THREE.Color());
  const uSunDir = uniform(new THREE.Vector3(0, 1, 0)), uSunCol = uniform(new THREE.Color());
  const uDay = uniform(1), uNight = uniform(0);
  const MOON = new THREE.Vector3(-0.45, 0.62, 0.64).normalize();
  const uMoonDir = uniform(MOON);
  const skyColor = (d, sunAmt) => {
    const up = smoothstep(-0.02, 0.5, d.y);
    const down = smoothstep(0.02, -0.6, d.y);
    let c = mix(uHorizon, uZenith, pow(up, 0.7));
    c = mix(c, uBelow, down);
    // 本物の空の写真（Poly Haven の曇り空 HDRI）から雲の濃淡だけ借りて、時間帯の色で塗る
    const L = texture(skyTex, equirectUV(d)).r.mul(2.5);
    const cloud = smoothstep(0.95, 1.9, L).mul(smoothstep(0.0, 0.18, d.y)).mul(0.8);
    c = mix(c.mul(mix(float(1), L.div(1.25), 0.35)), uCloudLit.mul(L.mul(0.75)), cloud);
    const sd = max(d.dot(uSunDir), 0);
    return c.add(uSunCol.mul(pow(sd, 8).mul(0.25).add(pow(sd, 300).mul(sunAmt))));
  };
  // 下は雲海（背景だけで描く）
  const uCloudLit = uniform(new THREE.Color());
  const cloudSea = (d) => {
    const t = float(-9).div(min(d.y, -0.002));
    const P = d.xz.mul(t);
    const drift = vec2(time.mul(0.03), time.mul(0.012));
    const q = P.mul(0.06).add(drift);
    const cl = (x) => N2(x.mul(0.25)).r.mul(0.7).add(N2(x.mul(0.9).add(0.3)).a.mul(0.3));
    const n = cl(q);
    const n2 = cl(q.add(uSunDir.xz.mul(0.22)));
    const dens = smoothstep(0.3, 0.72, n);
    const litAmt = clamp(n.sub(n2).mul(4).add(0.55), 0, 1);
    const shade = uBelow.mul(0.55);
    let c = mix(shade, mix(uBelow, uCloudLit, litAmt), dens);
    const fade = smoothstep(0.0, -0.25, d.y);
    return mix(uHorizon.mul(0.92), c, fade);
  };
  const bgDir = normalWorldGeometry.normalize();
  // 夜空: 星と月
  const starCell = bgDir.mul(260).floor();
  const sh = hash(starCell.x.add(starCell.y.mul(157.1)).add(starCell.z.mul(311.7)));
  const twinkle = sin(time.mul(2.0).add(sh.mul(80))).mul(0.35).add(0.65);
  const stars = smoothstep(0.9965, 1.0, sh).mul(twinkle).mul(smoothstep(0.0, 0.25, bgDir.y)).mul(2.5);
  const md = max(bgDir.dot(uMoonDir), 0);
  const moon = smoothstep(0.99955, 0.99975, md).mul(3).add(pow(md, 60).mul(0.08));
  const bgSky = skyColor(bgDir, 4).add(vec3(0.85, 0.9, 1.0).mul(stars.add(moon)).mul(uNight));
  scene.backgroundNode = mix(bgSky, cloudSea(bgDir).add(bgSky.sub(skyColor(bgDir, 0))), smoothstep(0.0, -0.02, bgDir.y));
  const envScene = new THREE.Scene();
  const envMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  envMat.colorNode = skyColor(positionWorld.normalize(), 0);
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), envMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  // ---- 地形 ----
  const terrain = createTerrain({ lite: quality === 'low' });
  scene.add(terrain.group);
  const pickables = [terrain.top, terrain.skirt];
  const sunU = { dirU: uSunDir, colU: uSunCol };
  const rocks = createRocks();
  const trees = createTrees({ sun: sunU });
  const uWaterLight = uniform(1);
  const water = createWater({ lightU: uWaterLight, sun: sunU, reflScale: Q.refl, skyRefl: mix(uHorizon, uZenith, 0.45) });
  const props = createProps({ uNight, lowQuality: !Q.liveShadow, onChange: () => { sun.shadow.needsUpdate = true; } });
  const grass = createGrass({ density: Q.grass, sun: sunU, avoid: [...rocks.spots, ...trees.spots, ...propSpots] });
  scene.add(rocks.group, trees.group, water.group, grass, props.group);
  if (/[?&]nograss\b/.test(location.search)) grass.visible = false;
  pickables.push(rocks.group, props.group, trees.bark, ...trees.leaves, water.mesh);
  const life = createLife({ uDay, uNight, lowQuality: !Q.liveShadow, autumnTree: { x: -2.25, z: -1.75, top: height(-2.25, -1.75) + 1.0 } });
  scene.add(life.group);

  // ---- 画面効果 ----
  const uFocus = uniform(12), uFocal = uniform(3.5), uBokeh = uniform(1.0);
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  scenePass.setMRT(Q.ao ? mrt({ output, normal: packNormalToRGB(normalView), velocity }) : mrt({ output, velocity }));
  const sColor = scenePass.getTextureNode('output');
  const sDepth = scenePass.getTextureNode('depth');
  const sVel = scenePass.getTextureNode('velocity');

  let lit = sColor;
  if (Q.ao) {
    const sNormalTex = scenePass.getTextureNode('normal');
    scenePass.getTexture('normal').type = THREE.UnsignedByteType;
    const sNormal = sample((uv) => unpackRGBToNormal(sNormalTex.sample(uv)));
    const aoPass = ao(sDepth, sNormal, camera);
    aoPass.resolutionScale = 0.5;
    aoPass.radius.value = 0.35;
    aoPass.distanceExponent.value = 1.5;
    aoPass.thickness.value = 1.0;
    const aoV = aoPass.getTextureNode().r;
    lit = vec4(sColor.rgb.mul(mix(float(1), aoV, 0.85)), sColor.a);
  }
  const DQ = new URLSearchParams(location.search);
  const aa = DQ.has('notraa') ? lit : traa(lit, sDepth, sVel, camera);
  let focused;
  if (DQ.has('nodof')) focused = aa;
  else if (Q.fastDof) {
    // 軽いピンぼけ: 1/4 解像度でぼかした絵と、ピントからの距離で混ぜる
    const blurred = gaussianBlur(aa, float(1), 2, { resolutionScale: 0.5 });
    const coc = scenePass.getViewZNode().negate().sub(uFocus).abs().div(uFocal);
    focused = mix(aa, blurred, smoothstep(0.3, 1.6, coc).mul(0.8));
  } else focused = dof(aa, scenePass.getViewZNode(), uFocus, uFocal, uBokeh);
  const glow = Q.bloom ? bloom(focused, 0.12, 0.5, 0.85) : null;
  // ビネット＋ほんの少しの粒子感
  const vig = float(1).sub(pow(length(screenUV.sub(0.5)).mul(1.25), 2.6).mul(0.55));
  const DBG = new URLSearchParams(location.search);
  pipeline.outputNode = DBG.has('nopost') ? sColor : vec4((glow ? focused.rgb.add(glow.rgb) : focused.rgb).mul(vig), 1);

  // ---- 時間帯 ----
  let hour = 16.5;
  let envDirty = true, lastEnv = 0;
  const tmp = new THREE.Vector3();
  function applyTime() {
    const a = Math.PI * (hour - 6) / 12;
    const elDeg = Math.sin(Math.PI * (hour - 5.6) / 12.8) * 62;
    const el = THREE.MathUtils.degToRad(elDeg);
    const dir = tmp.set(Math.cos(a) * Math.cos(el), Math.sin(el), -Math.sin(a) * Math.cos(el) * 0.8 - 0.25).normalize();
    const day = sstep(-4, 8, elDeg);
    const warm = 1 - sstep(4, 35, elDeg);
    const night = 1 - sstep(-6, 3, elDeg);
    uDay.value = day; uNight.value = night;
    uWaterLight.value = lerp(0.04, 1, day) * lerp(1, 0.7, warm);
    // 夜は月明かりに切り替える（同じ平行光源を使う）
    const moonUp = day < 0.03;
    const ldir = moonUp ? MOON : dir;
    sun.position.copy(ldir).multiplyScalar(14);
    sun.target.position.set(0, 0, 0);
    if (moonUp) sun.color.setRGB(0.6, 0.7, 1.0);
    else sun.color.setRGB(1.0, lerp(0.93, 0.58, warm), lerp(0.85, 0.34, warm));
    sun.intensity = moonUp ? 0.55 * night : 3.4 * day;
    uSunDir.value.copy(ldir);
    uSunCol.value.copy(sun.color).multiplyScalar(moonUp ? 0.25 * night : day);
    uZenith.value.setRGB(lerp(0.12, 0.26, warm), lerp(0.28, 0.3, warm), lerp(0.66, 0.5, warm)).lerp(new THREE.Color(0.01, 0.015, 0.04), night);
    uHorizon.value.setRGB(lerp(0.58, 0.95, warm), lerp(0.68, 0.62, warm), lerp(0.82, 0.45, warm)).lerp(new THREE.Color(0.03, 0.04, 0.08), night);
    uBelow.value.setRGB(lerp(0.5, 0.62, warm), lerp(0.56, 0.5, warm), lerp(0.66, 0.5, warm)).multiplyScalar(0.75).lerp(new THREE.Color(0.01, 0.012, 0.025), night);
    uCloudLit.value.copy(uHorizon.value).lerp(sun.color, 0.45).multiplyScalar(0.55 + 0.75 * day);
    scene.environmentIntensity = lerp(0.2, 0.55, day);
    renderer.toneMappingExposure = lerp(1.6, 1.0, day);
    sun.shadow.needsUpdate = true;
    envDirty = true;
  }
  function updateEnv(now) {
    if (!envDirty || now - lastEnv < 250) return;
    envDirty = false; lastEnv = now;
    const rt = pmrem.fromScene(envScene, 0, 0.1, 200, { size: 128 });
    if (envRT && envRT !== rt) envRT.dispose();
    envRT = rt;
    scene.environment = rt.texture;
  }
  // デバッグ用: ?cam=x,y,z&hour=h
  {
    const q = new URLSearchParams(location.search);
    if (q.get('cam')) { camera.position.fromArray(q.get('cam').split(',').map(Number)); controls.update(); }
    if (q.get('hour')) hour = +q.get('hour');
  }
  applyTime();

  // ---- ピント合わせ（タップした所に合わせる） ----
  const ray = new THREE.Raycaster();
  let focusTarget = camera.position.distanceTo(controls.target);
  let focusLocked = false;
  function viewDepth(point) {
    return -point.clone().applyMatrix4(camera.matrixWorldInverse).z;
  }
  function focusAt(nx, ny) {
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const hit = ray.intersectObjects(pickables, true)[0];
    if (!hit) { focusLocked = false; return false; }
    focusTarget = viewDepth(hit.point);
    focusLocked = hit.point.clone();
    return true;
  }

  // ---- 自動回転（しばらく触らないとゆっくり回る） ----
  let lastInput = performance.now();
  const touched = () => { lastInput = performance.now(); controls.autoRotate = false; };
  let userMoved = false;
  controls.addEventListener('start', () => { userMoved = true; touched(); });

  // ---- 大きさ ----
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 縦長画面では画角を広げ、島全体が収まる距離まで引く（まだ触っていない時だけ）
    camera.fov = w / h < 0.8 ? 48 : 30;
    camera.updateProjectionMatrix();
    if (!userMoved && !new URLSearchParams(location.search).get('cam')) {
      const halfW = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      const want = Math.max(16, 4.9 / Math.tan(halfW));
      const dir = camera.position.clone().sub(controls.target).normalize();
      camera.position.copy(controls.target).addScaledVector(dir, Math.min(want, controls.maxDistance));
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---- ループ ----
  const extras = [];
  const stats = { frames: 0 };
  let fpsT = performance.now(), frames = 0, goodSecs = 0, holdUp = 0, settle = 2;
  const fixedPr = new URLSearchParams(location.search).has('fixedpr');
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    if (now - lastInput > 7000) controls.autoRotate = true;
    controls.update();
    updateEnv(now);
    if (focusLocked) focusTarget = viewDepth(focusLocked);
    else focusTarget = camera.position.distanceTo(controls.target);
    uFocus.value += (focusTarget - uFocus.value) * 0.12;
    // 寄るほどボケを強く（ミニチュア感）
    const dist = camera.position.distanceTo(controls.target);
    uFocal.value = Math.max(2.5, 0.55 * dist);
    life.update(now / 1000);
    props.update(now / 1000);
    for (const e of extras) e.update?.(now / 1000);
    pipeline.render();
    frames++; stats.frames++;
    if (now - fpsT > 1000) {
      const fps = frames * 1000 / (now - fpsT);
      // 自動解像度（目標 60fps）: 描く画素数 ∝ 解像度² なので、fps の比の平方根で寄せる
      if (settle > 0) settle--;
      else if (!fixedPr && document.visibilityState === 'visible') {
        let next = pr;
        if (fps < 50) {
          next = pr * Math.max(0.75, Math.sqrt(fps / 60));
          holdUp = 10; // 下げた直後はしばらく上げない（行ったり来たりしないように）
        } else if (holdUp > 0) holdUp--;
        else if (fps > 70) next = pr * Math.min(1.25, Math.sqrt(fps / 62)); // 120Hz 画面で余裕がある
        else if (fps >= 58 && ++goodSecs >= 4) { next = pr * 1.05; goodSecs = 0; } // 60Hz 画面は様子を見ながら
        if (fps < 58) goodSecs = 0;
        next = Math.max(minPr, Math.min(maxPr, next));
        if (Math.abs(next - pr) > 0.01) {
          pr = next; renderer.setPixelRatio(pr); resize(); settle = 1;
          try { localStorage.setItem(prKey, pr.toFixed(3)); } catch {}
        }
      }
      onStatus?.({ fps: Math.round(fps), backend, res: Math.round(pr / dpr * 100) }); frames = 0; fpsT = now;
    }
  });

  return {
    backend,
    scene, camera, renderer, controls, pickables, extras, stats,
    get hour() { return hour; },
    setHour(h) { hour = h; applyTime(); touched(); },
    focusAt, touched,
    clearFocus() { focusLocked = false; },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
      envRT?.dispose(); pmrem.dispose();
      pipeline.dispose?.();
      renderer.dispose();
    },
  };
}
