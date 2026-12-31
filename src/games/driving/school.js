// 教習所コース
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { V3, M4, Q, Y, one, ROAD_Y, flat, box, yawQ, random, signboard, addClouds } from './kit.js';

const BOUND = { x: 108, z: 66 };
const CURB_H = 0.16; // 縁石の高さ（乗り越えられる）

export function buildSchool({ scene, world, fixed, garage, hit }) {
  const rnd = random(7), C = RAPIER.ColliderDesc;
  let gateClosed = false;

  // =====================================================================
  // コース: 走れるのは「道路」だけ。道路以外の敷地は縁石で囲まれた植え込み。
  //   外周路 / 構内道路（信号交差点・一時停止）/ S字 / クランク / 縦列駐車 /
  //   方向転換 / 坂道 / 踏切 / 車庫入れ / 急制動の直線 / 発着点
  // 敷地: x -100..95, z -56..54（+z が南）
  // =====================================================================
  const shapes = []; // {k:'r',x0,z0,x1,z1,g} / {k:'c',ax,az,bx,bz,hw,g}
  let gid = 0;
  const rect = (x0, z0, x1, z1, o = {}) => {
    const s = { k: 'r', x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), g: gid++, draw: o.draw !== false };
    shapes.push(s); return s;
  };
  // 中心線つきの2車線道路（矩形）
  const centerLines = [];
  const street = (x0, z0, x1, z1, hw, o) => {
    const s = x0 === x1 ? rect(x0 - hw, z0, x1 + hw, z1, o) : rect(x0, z0 - hw, x1, z1 + hw, o);
    centerLines.push({ pts: [[x0, z0], [x1, z1]], g: s.g });
    return s;
  };
  const path = (pts, hw, smooth, center) => {
    const g = gid++;
    let p = pts;
    if (smooth) {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new V3(x, 0, z)));
      p = c.getSpacedPoints(Math.ceil(c.getLength() / 1.2)).map((v) => [v.x, v.z]);
    }
    const segs = [];
    for (let i = 0; i < p.length - 1; i++) {
      const s = { k: 'c', ax: p[i][0], az: p[i][1], bx: p[i + 1][0], bz: p[i + 1][1], hw, g };
      shapes.push(s); segs.push(s);
    }
    if (center) centerLines.push({ pts: p, g });
    return { g, segs, pts: p, hw };
  };
  const sdShape = (s, x, z) => {
    if (s.k === 'r') {
      const dx = Math.max(s.x0 - x, x - s.x1), dz = Math.max(s.z0 - z, z - s.z1);
      return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
    }
    const vx = s.bx - s.ax, vz = s.bz - s.az, wx = x - s.ax, wz = z - s.az;
    const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz || 1)));
    return Math.hypot(wx - vx * t, wz - vz * t) - s.hw;
  };
  // 道路の符号付き距離（負=道路の中）
  const sdf = (x, z, skipG = -1) => {
    let d = 1e9;
    for (const s of shapes) if (s.g !== skipG) { const v = sdShape(s, x, z); if (v < d) d = v; }
    return d;
  };
  const inGroup = (grp, x, z) => shapes.some((s) => grp.includes(s.g) && sdShape(s, x, z) < 0);

  // 角の丸い長方形の中心線
  const rr = (x0, z0, x1, z1, r, n = 8) => {
    const pts = [];
    for (const [cx, cz, a0] of [[x1 - r, z0 + r, -Math.PI / 2], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, Math.PI / 2], [x0 + r, z0 + r, Math.PI]])
      for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (Math.PI / 2); pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
    pts.push(pts[0]);
    return pts;
  };

  // --- 外周路（2車線, 幅8m）
  const loop = path(rr(-85, -41, 57, 45, 14), 4, false, true);
  // --- 構内道路（幅7m）
  const stA = street(-12, -41, -12, 45, 3.5);  // 南北の幹線
  const stB = street(-85, 16, 57, 16, 3.5);    // 東西の幹線
  const stC = street(-85, -14, -12, -14, 3.5); // 西の東西道路 → 一時停止で幹線へ
  const stD = street(22, -41, 22, 16, 3.5, { draw: false }); // 坂道のある南北道路
  const stE = street(22, 4, 57, 4, 3.5);   // 踏切のある東西道路
  // --- 急制動の直線（外周の東側）
  const brakeLane = rect(70.5, -45, 77.5, 49);
  const bkN = rect(48, -45, 77.5, -37), bkS = rect(48, 41, 77.5, 49);
  // --- 発着点
  const startArea = rect(-99, -32, -88, 8);
  // --- S字（幅5.2m）: 西の道路(C) → 外周の北側へ抜ける
  const sPts = [];
  for (let z = -15; z > -27; z -= 1) sPts.push([-72, z]);
  const arc = (cx, cz, a0, a1) => { const n = Math.ceil(Math.abs(a1 - a0) * 6 / 0.5); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; sPts.push([cx + 6 * Math.cos(a), cz + 6 * Math.sin(a)]); } };
  arc(-66, -27, Math.PI, 2 * Math.PI);  // 右へ半周（北側を回る）
  arc(-54, -27, Math.PI, 0);            // 左へ半周（南側を回る）
  for (let z = -28; z >= -39; z -= 1) sPts.push([-48, z]);
  const sCurve = path(sPts, 2.6, false);
  // --- クランク（幅5.6m）: 幹線(B) → 外周の南側へ抜ける
  const crankPts = [[-72, 17], [-72, 27], [-58, 27], [-58, 35], [-44, 35], [-44, 42.5]];
  const crank = crankPts.slice(0, -1).map((p, i) => rect(p[0] - 2.8, p[1] - 2.8, crankPts[i + 1][0] + 2.8 * Math.sign(crankPts[i + 1][0] - p[0] || 1), crankPts[i + 1][1] + 2.8 * Math.sign(crankPts[i + 1][1] - p[1] || 1)));
  // 内側の角を少し丸めて、切り返さなくても曲がれるようにする
  for (let i = 1; i < crankPts.length - 1; i++) {
    const [px, pz] = crankPts[i];
    const d1 = [Math.sign(px - crankPts[i - 1][0]), Math.sign(pz - crankPts[i - 1][1])];
    const d2 = [Math.sign(crankPts[i + 1][0] - px), Math.sign(crankPts[i + 1][1] - pz)];
    const tx = px + 2.8 * (d2[0] - d1[0]), tz = pz + 2.8 * (d2[1] - d1[1]);
    const cx = tx + (d1[0] - d2[0]) * 1.1, cz = tz + (d1[1] - d2[1]) * 1.1;
    const c = { k: 'c', ax: cx, az: cz, bx: cx, bz: cz, hw: 2.4, g: crank[i].g };
    shapes.push(c);
  }
  const crankG = crank.map((s) => s.g);
  // --- 縦列駐車の待避スペース（幹線Bの南側）
  const parallel = rect(-40, 19, -18, 22.8);
  // --- 方向転換（幹線Aの東側に袋小路）
  const turnPocket = rect(-9, -31, 2, -24.5);
  // --- 車庫入れ（幹線Bから入る広場 + 6つの車庫）
  const garageDrive = rect(14, 19, 22, 23.5);
  const garagePad = rect(-2, 23, 46, 31.5);
  const garages = [0, 1, 2, 3, 4, 5].map((i) => rect(1 + i * 7.6, 31, 4.6 + i * 7.6, 37.5));
  const garageG = [garageDrive, garagePad, ...garages].map((s) => s.g);

  // 坂道の高さ（道路Dの一部, z -34..-6）
  const RAMP = { x0: 18.5, x1: 25.5 };
  const heightAt = (x, z) => {
    if (x < RAMP.x0 - 0.01 || x > RAMP.x1 + 0.01) return 0;
    if (z <= -6 && z > -16) return (-6 - z) * 0.2;
    if (z <= -16 && z >= -24) return 2;
    if (z < -24 && z >= -34) return (z + 34) * 0.2;
    return 0;
  };

  // ---- 地面 ----
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(BOUND.x * 2 + 160, BOUND.z * 2 + 160), flat(0x5fae4a));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  box(195, 0.04, 110, 0x5aa83f, -2.5, 0.0, -1, scene); // 植え込み（夏の芝）
  const ASPH = flat(0x6a6c74);
  for (const s of shapes) if (s.k === 'r' && s.draw) box(s.x1 - s.x0, 0.04, s.z1 - s.z0, ASPH, (s.x0 + s.x1) / 2, ROAD_Y - 0.02, (s.z0 + s.z1) / 2, scene);
  {
    const cs = shapes.filter((s) => s.k === 'c');
    const segM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.04, 1), ASPH, cs.length);
    const jM = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.04, 16), ASPH, cs.length);
    const m = new M4(), q = new Q();
    cs.forEach((s, i) => {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
      q.setFromAxisAngle(Y, Math.atan2(s.bx - s.ax, s.bz - s.az));
      m.compose(new V3((s.ax + s.bx) / 2, ROAD_Y - 0.02, (s.az + s.bz) / 2), q, new V3(s.hw * 2, 1, len)); segM.setMatrixAt(i, m);
      m.compose(new V3(s.bx, ROAD_Y - 0.021, s.bz), q, new V3(s.hw, 1, s.hw)); jM.setMatrixAt(i, m);
    });
    scene.add(segM, jM);
  }
  // 道路D（坂道以外）と坂道
  box(7, 0.04, 7, ASPH, 22, ROAD_Y - 0.02, -37.5, scene);
  box(7, 0.04, 22, ASPH, 22, ROAD_Y - 0.02, 5, scene);
  {
    const sh = new THREE.Shape([[-6, 0], [-16, 2], [-24, 2], [-34, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
    const ramp = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 7.6, bevelEnabled: false }), ASPH);
    ramp.rotation.y = -Math.PI / 2; ramp.position.set(RAMP.x1 + 0.3, ROAD_Y, 0); // 縁石が載る分だけ道より広い
    scene.add(ramp);
  }

  // ---- 白線・縁石 ----
  const lines = []; // [x,y,z,ang,len,w,color,pitch]
  const lean = (q, yaw, pitch) => q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const seg = (x1, z1, x2, z2, w = 0.15, color = 0xffffff) => {
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, h1 = heightAt(x1, z1), h2 = heightAt(x2, z2), len = Math.hypot(x2 - x1, z2 - z1);
    lines.push([mx, ROAD_Y + 0.015 + (h1 + h2) / 2, mz, Math.atan2(x2 - x1, z2 - z1), Math.hypot(len, h2 - h1), w, color, Math.atan2(h1 - h2, len)]);
  };
  // 中央の破線（交差点の中は引かない）
  for (const cl of centerLines) {
    const p = cl.pts;
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1], len = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < len; s += 5) {
        const t0 = s / len, t1 = Math.min(1, (s + 2.5) / len);
        const x = ax + (bx - ax) * (t0 + t1) / 2, z = az + (bz - az) * (t0 + t1) / 2;
        if (sdf(x, z, cl.g) < 0.8) continue;
        seg(ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1);
      }
    }
  }
  // 道路の縁を一周サンプリングして、外が植え込みなら縁石と外側線を置く
  const curbs = [];
  const edge = (ax, az, bx, bz, nx, nz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.9));
    const ang = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (sdf(x + nx * 0.3, z + nz * 0.3) <= 0.05 || sdf(x - nx * 0.3, z - nz * 0.3) > 0) continue;
      const hAt = (k) => heightAt(ax + (bx - ax) * k / n - nx * 0.3, az + (bz - az) * k / n - nz * 0.3), h1 = hAt(i), h2 = hAt(i + 1); // 坂では前後の高さに合わせて傾ける
      curbs.push([x + nx * 0.15, z + nz * 0.15, ang, Math.hypot(len / n, h2 - h1), (h1 + h2) / 2, Math.atan2(h1 - h2, len / n)]);
      seg(x - nx * 0.45 - (bx - ax) / n * 0.45, z - nz * 0.45 - (bz - az) / n * 0.45, x - nx * 0.45 + (bx - ax) / n * 0.45, z - nz * 0.45 + (bz - az) / n * 0.45, 0.12);
    }
  };
  for (const s of shapes) {
    if (s.k === 'r') {
      edge(s.x0, s.z0, s.x1, s.z0, 0, -1); edge(s.x1, s.z0, s.x1, s.z1, 1, 0);
      edge(s.x1, s.z1, s.x0, s.z1, 0, 1); edge(s.x0, s.z1, s.x0, s.z0, -1, 0);
    } else if (s.ax === s.bx && s.az === s.bz) {
      const n = Math.ceil((2 * Math.PI * s.hw) / 0.5);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI, am = (a0 + a1) / 2;
        edge(s.ax + s.hw * Math.cos(a0), s.az + s.hw * Math.sin(a0), s.ax + s.hw * Math.cos(a1), s.az + s.hw * Math.sin(a1), Math.cos(am), Math.sin(am));
      }
    } else {
      const L = Math.hypot(s.bx - s.ax, s.bz - s.az), px = -(s.bz - s.az) / L, pz = (s.bx - s.ax) / L;
      for (const sg of [1, -1]) edge(s.ax + px * s.hw * sg, s.az + pz * s.hw * sg, s.bx + px * s.hw * sg, s.bz + pz * s.hw * sg, px * sg, pz * sg);
    }
  }
  {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, CURB_H, 1), flat(0xffffff), curbs.length);
    const m = new M4(), q = new Q(), col = new THREE.Color();
    curbs.forEach((c, i) => {
      lean(q, c[2], c[5]); m.compose(new V3(c[0], ROAD_Y + CURB_H / 2 + c[4], c[1]), q, new V3(1, 1, c[3] * 0.98)); im.setMatrixAt(i, m);
      im.setColorAt(i, col.setHex(i % 2 ? 0xd9d6cc : 0xbdb9ae));
    });
    scene.add(im);
  }
  // 停止線・横断歩道など（左側通行: 進行方向の左車線だけに停止線）
  const stopX = (x, z0, z1) => seg(x, z0, x, z1, 0.45);
  const stopZ = (z, x0, x1) => seg(x0, z, x1, z, 0.45);
  const zebraX = (cx, z0, z1) => { for (let z = z0 + 0.5; z < z1; z += 1) seg(cx - 1.5, z, cx + 1.5, z, 0.45); };
  const zebraZ = (cz, x0, x1) => { for (let x = x0 + 0.5; x < x1; x += 1) seg(x, cz - 1.5, x, cz + 1.5, 0.45); };
  // 信号交差点 (-12, 16)
  zebraX(-19, 12.5, 19.5); zebraX(-5, 12.5, 19.5); zebraZ(9, -15.5, -8.5); zebraZ(23, -15.5, -8.5);
  stopX(-21.3, 12.5, 16); stopX(-2.7, 16, 19.5); stopZ(6.7, -12, -8.5); stopZ(25.3, -15.5, -12);
  // 一時停止（道路C→幹線A、道路D→幹線B、S字/クランクの出口、方向転換）
  stopX(-17, -17.5, -14); stopZ(11.5, 22, 25.5); stopX(52.5, 0.5, 4);
  // 踏切の停止線と線路
  stopX(34, 0.5, 4); stopX(46, 4, 7.5);
  // 縦列駐車の枠
  seg(-34, 19.6, -34, 22.6, 0.12); seg(-24, 19.6, -24, 22.6, 0.12);
  // 急制動: 制動開始のライン と 停止目標
  stopZ(0, 70.5, 77.5); seg(70.8, 11, 77.2, 11, 0.3, 0xffd23f);
  // 発着点の駐車枠
  for (const z of [-30, -24, -18, -12]) seg(-99, z, -93, z, 0.12);
  {
    const geo = new THREE.BoxGeometry(1, 0.02, 1), byColor = new Map();
    for (const l of lines) (byColor.get(l[6]) || byColor.set(l[6], []).get(l[6])).push(l);
    for (const [c, list] of byColor) {
      const im = new THREE.InstancedMesh(geo, flat(c), list.length), m = new M4(), q = new Q();
      list.forEach((l, i) => { lean(q, l[3], l[7]); m.compose(new V3(l[0], l[1], l[2]), q, new V3(l[5], 1, l[4])); im.setMatrixAt(i, m); });
      scene.add(im);
    }
  }
  // 線路（踏切）
  for (const dx of [-0.75, 0.75]) box(0.15, 0.12, 50, 0x8a8f99, 40 + dx, 0.1, -12.5, scene);
  {
    const sl = [];
    for (let z = -37; z <= 12; z += 1.2) sl.push(z);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.08, 0.35), flat(0x6b4d33), sl.length), m = new M4(), q = new Q();
    sl.forEach((z, i) => { m.compose(new V3(40, 0.06, z), q, one); im.setMatrixAt(i, m); });
    scene.add(im);
  }

  // ---- 障害物（道路上の物）と植え込み ----
  const obstacles = []; // {x,z,hx,hz} / {x,z,r}
  // 植え込みの低木
  {
    const bushes = [];
    for (let k = 0; k < 6000 && bushes.length < 260; k++) {
      const x = -99 + rnd() * 193, z = -55 + rnd() * 108;
      const d = sdf(x, z);
      if (d < 4.5 || (Math.abs(x - 40) < 2.2 && z > -38 && z < 13)) continue;
      bushes.push([x, z, Math.min(1.5, 0.5 + rnd() * (d - 4) * 0.4)]);
    }
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), flat(0xffffff), bushes.length);
    const m = new M4(), q = new Q(), col = new THREE.Color(), tn = [0x3f8f3a, 0x4fa846, 0x2f7d32, 0x6cbf4f, 0x3a9a48];
    bushes.forEach(([x, z, s], i) => { obstacles.push({ x, z, r: s * 0.7 }); m.compose(new V3(x, s * 0.4, z), q, new V3(s, s * 0.75, s)); im.setMatrixAt(i, m); im.setColorAt(i, col.setHex(rnd() < 0.06 ? [0xff8fc0, 0xfff07a, 0xffffff][(rnd() * 3) | 0] : tn[(rnd() * 5) | 0])); });
    scene.add(im);
  }
  // 外灯（植え込みの中）
  for (const [x, z] of [[-78, -30], [-20, -30], [-78, 30], [-25, 33], [8, -36], [48, -30], [30, -6], [50, 36], [-30, 7], [65, -20], [65, 30]]) {
    box(0.25, 9, 0.25, 0x666b73, x, 4.5, z, scene); obstacles.push({ x, z, r: 0.15 }); box(1.4, 0.3, 0.5, 0xfff3b0, x, 9, z, scene);
  }
  // 信号機（日本式の横型3灯）: 渡った先の横断歩道の向こう、左側に柱を立て、車線の上へ腕を伸ばす。
  // 運転者から見て左から青・黄・赤。灯器はローカル +z が手前（運転者側）
  const lamps = [], POLE = flat(0xa3a8ae), HEAD = flat(0xc3c7cb);
  const LENS = [[0x00e0a4, 0x0d3b33], [0xffb81c, 0x40310d], [0xff2b2b, 0x401212]]; // [点灯, 消灯]
  const lensGeo = new THREE.CircleGeometry(0.21, 20);
  const hoodGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.32, 14, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
  const HOOD = flat(0x8d9298, { side: THREE.DoubleSide });
  const signal = (x, z, ry, axis) => {
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; scene.add(grp);
    box(0.2, 4.9, 0.2, POLE, 0, 2.45, 0, grp); obstacles.push({ x, z, r: 0.12 });
    box(3.6, 0.1, 0.1, POLE, 1.75, 4.3, 0, grp); box(3.3, 0.07, 0.07, POLE, 1.6, 4.65, 0, grp).rotation.z = -0.1;
    box(1.85, 0.62, 0.22, HEAD, 2.75, 4.15, 0.16, grp);
    lamps.push({ axis, mats: LENS.map(([, off], i) => {
      const m = new THREE.MeshBasicMaterial({ color: off }), l = new THREE.Mesh(lensGeo, m), hood = new THREE.Mesh(hoodGeo, HOOD);
      l.position.set(2.75 + (i - 1) * 0.58, 4.15, 0.28); hood.position.set(l.position.x, 4.15, 0.42);
      grp.add(l, hood); return m;
    }) });
  };
  signal(-2.8, 11.5, -Math.PI / 2, 'x'); signal(-17.2, 20.5, Math.PI / 2, 'x'); // 東行き・西行き（西は縦列駐車の手前）
  signal(-7.5, 25.2, Math.PI, 'z'); signal(-16.5, 6.8, 0, 'z'); // 南行き・北行き
  // 一時停止の標識（赤い逆三角）
  const stopFace = (front) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 224; const g = c.getContext('2d');
    g.lineJoin = 'round';
    const tri = (m, w, color) => { g.beginPath(); g.moveTo(m * 1.7, m); g.lineTo(256 - m * 1.7, m); g.lineTo(128, 224 - m * 1.9); g.closePath(); g.lineWidth = w; g.strokeStyle = g.fillStyle = color; g.fill(); g.stroke(); };
    tri(16, 22, front ? '#ffffff' : '#9aa0a8');
    if (front) { tri(25, 16, '#d7202a'); g.fillStyle = '#fff'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.fillText('止まれ', 128, 84); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5 });
  };
  const STOP = [stopFace(true), stopFace(false)];
  const stopSign = (x, z, yaw) => { // yaw: 標識の正面の向き（近づいてくる車のほう）
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; scene.add(grp); obstacles.push({ x, z, r: 0.08 });
    box(0.09, 2.95, 0.09, 0xb4b9c0, 0, 1.475, 0, grp);
    STOP.forEach((mat, i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.05), mat); p.position.set(0, 2.4, i ? 0.05 : 0.07); p.rotation.y = i ? Math.PI : 0; grp.add(p); });
  };
  stopSign(-17.8, -18.5, -Math.PI / 2); stopSign(26.5, 11, Math.PI); stopSign(53, -0.5, -Math.PI / 2);
  // 踏切（遮断機と警報灯）
  const gates = [], xingLamps = [];
  const gate = (px, pz, dz) => {
    box(0.25, 3.2, 0.25, 0xeeeeee, px, 1.6, pz, scene);
    for (const s of [1, -1]) { const b = box(1.6, 0.15, 0.08, 0xffffff, px, 2.9, pz, scene); b.rotation.z = (s * Math.PI) / 4; }
    for (const dy of [0, 0]) {}
    const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0x441111 }));
    const l2 = l1.clone(); l2.material = l1.material.clone();
    l1.position.set(px, 2.3, pz - 0.35); l2.position.set(px, 2.3, pz + 0.35); scene.add(l1, l2); xingLamps.push(l1, l2);
    const pivot = new THREE.Group(); pivot.position.set(px, 1.1, pz);
    for (let i = 0; i < 4; i++) box(0.12, 0.12, 1, i % 2 ? 0x222222 : 0xffd23f, 0, 0, dz * (i + 0.5), pivot);
    scene.add(pivot);
    gates.push({ pivot, dz, ob: { x: px, z: pz + dz * 2, hx: 0.2, hz: 2 } });
  };
  gate(35.5, 0, 1); gate(44.5, 8, -1);
  // 縦列駐車のポール
  for (const x of [-34, -24]) { box(0.2, 1.2, 0.2, 0xff7a2f, x, 0.6, 22.5, scene); obstacles.push({ x, z: 22.5, r: 0.15 }); }

  // 案内看板（地上の看板 + 真上視点用のラベル）
  const labels = [];
  const label = (text, x, z, ry = 0) => {
    const { grp, sprite: sp } = signboard(text);
    grp.position.set(x, 0, z); grp.rotation.y = ry; scene.add(grp);
    obstacles.push(ry ? { x, z, hx: 0.1, hz: 1.6 } : { x, z, hx: 1.6, hz: 0.1 });
    sp.position.set(x, 4, z); scene.add(sp);
    labels.push(sp);
  };
  label('S字', -77, -18); label('クランク', -77, 21); label('縦列駐車', -29, 25.5);
  label('方向転換', 6, -28, Math.PI / 2); label('坂道', 15, -20, Math.PI / 2); label('踏切', 31, -2.5);
  label('車庫入れ', -5, 34, Math.PI / 2); label('急制動', 66, -6, Math.PI / 2); label('発着点', -94, -36);
  label('信号交差点', -24, 9);

  // 発着点に停めてある教習車
  const parkedSpots = [[-96, -27], [-96, -21], [-96, -15]];
  for (const [x, z] of parkedSpots) {
    obstacles.push({ x, z, hx: 2.2, hz: 1 });
    const p = garage.build('car'); p.cockpit.visible = false; p.root.position.set(x, ROAD_Y, z); p.root.rotation.y = Math.PI / 2; scene.add(p.root);
  }

  // コーン（急制動の開始位置 / 方向転換の奥）
  const cones = [];
  const coneAt = (x, z) => cones.push({ x, z, down: false });
  coneAt(70.9, 0); coneAt(77.1, 0); coneAt(70.9, -2); coneAt(77.1, -2);
  coneAt(1.5, -30.5); coneAt(1.5, -25);
  const coneGeo = new THREE.ConeGeometry(0.28, 0.75, 6); coneGeo.translate(0, 0.375, 0);
  const coneMesh = new THREE.InstancedMesh(coneGeo, flat(0xff7a2f), cones.length);
  const stripeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 6).translate(0, 0.4, 0), flat(0xffffff), cones.length);
  scene.add(coneMesh, stripeMesh);
  const cm = new M4(), cq = new Q(), cp = new V3();
  function placeCone(c, i) {
    if (c.down) { cq.setFromEuler(new THREE.Euler(0, c.ry || 0, Math.PI / 2 * 0.95)); cp.set(c.x, 0.25, c.z); }
    else { cq.identity(); cp.set(c.x, ROAD_Y, c.z); }
    cm.compose(cp, cq, one);
    coneMesh.setMatrixAt(i, cm); stripeMesh.setMatrixAt(i, cm);
  }
  const resetCones = () => { cones.forEach((c, i) => { c.down = false; placeCone(c, i); }); coneMesh.instanceMatrix.needsUpdate = stripeMesh.instanceMatrix.needsUpdate = true; };
  resetCones();

  // 建物（敷地の外）
  const building = (x, z, w, d, h, wall, roof) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    box(w, h, d, wall, 0, h / 2, 0, g);
    if (Math.max(w, d) / Math.min(w, d) > 2) box(w + 0.6, 0.5, d + 0.6, roof, 0, h + 0.25, 0, g);
    else {
      const r = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.6, h * 0.35, 4), flat(roof));
      r.rotation.y = Math.PI / 4; r.scale.set(w / Math.hypot(w, d) * 1.4, 1, d / Math.hypot(w, d) * 1.4);
      r.position.y = h + h * 0.175; g.add(r);
    }
    for (let i = -Math.floor(w / 6); i <= Math.floor(w / 6); i++) box(2.2, 2, 0.2, 0x7fc8ff, i * 5, h * 0.55, d / 2 + 0.05, g);
    scene.add(g);
  };
  building(-78, -61, 34, 8, 9, 0xf3efe2, 0x3f86c9);   // 校舎
  building(-104, 0, 6, 40, 12, 0xe8e6e0, 0x8a8f99);   // 隣のマンション
  building(20, 60, 40, 8, 5, 0xe7e1f5, 0x6a5ca8);
  // 敷地外の木
  {
    const trees = [];
    for (let i = 0; i < 70; i++) {
      const x = -106 + rnd() * 212, z = -64 + rnd() * 128;
      if (x > -101 && x < 96 && z > -57 && z < 55) continue;
      if (Math.abs(x + 78) < 19 && Math.abs(z + 61) < 6) continue;
      if (Math.abs(x + 104) < 5 && Math.abs(z) < 22) continue;
      if (Math.abs(x - 20) < 22 && Math.abs(z - 60) < 6) continue;
      trees.push([x, z, 0.9 + rnd() * 0.7]);
    }
    const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 5, 6).translate(0, 4.5, 0), flat(0x2fae4f), trees.length);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.4, 2, 5).translate(0, 1, 0), flat(0x8a5a35), trees.length);
    const m = new M4(), q = new Q();
    trees.forEach(([x, z, s], i) => { m.compose(new V3(x, 0, z), q, new V3(s, s, s)); crown.setMatrixAt(i, m); trunk.setMatrixAt(i, m); });
    scene.add(crown, trunk);
  }
  // フェンス
  const fenceMat = flat(0xbfc7d1);
  for (const [x, z, w, d] of [[-2.5, -56.5, 196, 0.2], [-2.5, 54.5, 196, 0.2], [-100.5, -1, 0.2, 111], [95.5, -1, 0.2, 111]]) box(w, 1.8, d, fenceMat, x, 0.9, z, scene);
  const clouds = addClouds(scene, rnd);

  // いまいるエリア名
  const ZONES = [
    ['信号交差点', (x, z) => x > -22 && x < -2 && z > 6 && z < 26],
    ['S字', (x, z) => inGroup([sCurve.g], x, z)],
    ['クランク', (x, z) => inGroup(crankG, x, z)],
    ['縦列駐車', (x, z) => x > -40 && x < -18 && z > 12.5 && z < 23],
    ['方向転換', (x, z) => inGroup([turnPocket.g], x, z)],
    ['坂道', (x, z) => x > 18 && x < 26 && z > -35 && z < -5],
    ['踏切', (x, z) => x > 33 && x < 47 && z > 0 && z < 8],
    ['車庫入れ', (x, z) => inGroup(garageG, x, z)],
    ['急制動', (x, z) => inGroup([brakeLane.g, bkN.g, bkS.g], x, z)],
    ['発着点', (x, z) => inGroup([startArea.g], x, z)],
    ['外周', (x, z) => inGroup([loop.g], x, z)],
  ];
  const areaAt = (x, z) => (ZONES.find(([, f]) => f(x, z)) || ['構内道路'])[0];

  // ---------- 当たり判定 ----------
  world.createCollider(C.cuboid(400, 0.5, 400).setTranslation(0, ROAD_Y - 0.5, 0).setFriction(1), fixed);
  const curbSet = new Set();
  for (const c of curbs) {
    const col = world.createCollider(C.cuboid(0.15, CURB_H / 2, (c[3] * 0.98) / 2).setTranslation(c[0], ROAD_Y + CURB_H / 2 + c[4], c[1]).setRotation(lean(new Q(), c[2], c[5])), fixed);
    curbSet.add(col.handle);
  }
  {
    const v = [];
    for (const x of [RAMP.x0 - 0.3, RAMP.x1 + 0.3]) for (const [z, y] of [[-6, 0], [-16, 2], [-24, 2], [-34, 0]]) v.push(x, ROAD_Y + y, z);
    world.createCollider(C.convexHull(new Float32Array(v)).setFriction(1.2), fixed);
  }
  for (const o of obstacles) {
    if (o.r) world.createCollider(C.cylinder(1.5, o.r).setTranslation(o.x, 1.5, o.z), fixed);
    else world.createCollider(C.cuboid(o.hx, 0.9, o.hz).setTranslation(o.x, 0.9, o.z), fixed);
  }
  for (const [x, z, w, d] of [[-2.5, -56.5, 196, 0.2], [-2.5, 54.5, 196, 0.2], [-100.5, -1, 0.2, 111], [95.5, -1, 0.2, 111]])
    world.createCollider(C.cuboid(w / 2, 1, d / 2).setTranslation(x, 1, z), fixed);
  for (const g of gates) { g.col = world.createCollider(C.cuboid(g.ob.hx, 0.6, g.ob.hz).setTranslation(g.ob.x, 1.1, g.ob.z), fixed); g.col.setEnabled(false); }
  // コーン（倒れる）
  for (const c of cones) {
    c.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(c.x, ROAD_Y + 0.375, c.z).setCanSleep(true));
    world.createCollider(C.cone(0.375, 0.28).setDensity(40).setFriction(0.8), c.body);
  }
  const resetConesPhys = () => {
    for (const c of cones) {
      c.body.setTranslation({ x: c.x, y: ROAD_Y + 0.375, z: c.z }, true); c.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      c.body.setLinvel({ x: 0, y: 0, z: 0 }, true); c.body.setAngvel({ x: 0, y: 0, z: 0 }, true); c.down = false;
    }
  };


  return {
    start: { x: -92, y: ROAD_Y, z: -4, th: Math.PI / 2 },
    curbSet, areaAt, sdf,
    offRoad: (x, z) => sdf(x, z) > 0.2,
    setView(v) { labels.forEach((l) => (l.visible = v === 2)); clouds.forEach((c) => (c.visible = v !== 2)); },
    reset: resetConesPhys,
    step() {
      for (const c of cones) {
        if (c.down) continue;
        const r = c.body.rotation();
        if (1 - 2 * (r.x * r.x + r.z * r.z) < 0.6) { c.down = true; hit(); }
      }
    },
    sync(t) {
      // コーン
      cones.forEach((c, i) => {
        const p = c.body.translation(), q = c.body.rotation();
        cm.compose(cp.set(p.x, p.y - 0.375 * 0.5, p.z), cq.set(q.x, q.y, q.z, q.w), one);
        coneMesh.setMatrixAt(i, cm); stripeMesh.setMatrixAt(i, cm);
      });
      coneMesh.instanceMatrix.needsUpdate = stripeMesh.instanceMatrix.needsUpdate = true;
      // 信号: 24秒周期（青→黄→赤）
      const ph = (t / 1000) % 24;
      for (const l of lamps) {
        const go = l.axis === 'x' ? ph < 10 : ph >= 12 && ph < 22;
        const yellow = l.axis === 'x' ? ph >= 10 && ph < 12 : ph >= 22;
        const lit = go ? 0 : yellow ? 1 : 2;
        l.mats.forEach((m, i) => m.color.set(LENS[i][i === lit ? 0 : 1]));
      }
      // 踏切: 30秒ごとに 警報 → 遮断機が下りる
      const xp = (t / 1000) % 30, warn = xp > 20, blink = warn && Math.floor(t / 400) % 2;
      const closed = xp > 22 && xp < 29;
      if (closed !== gateClosed) { gateClosed = closed; gates.forEach((g) => g.col.setEnabled(closed)); }
      xingLamps.forEach((l, i) => l.material.color.set(warn && (i % 2) === blink ? 0xff2a2a : 0x441111));
      for (const g of gates) {
        const target = gateClosed ? 0 : -g.dz * Math.PI * 0.47;
        g.pivot.rotation.x += (target - g.pivot.rotation.x) * 0.06;
      }
  
    },
  };
}
