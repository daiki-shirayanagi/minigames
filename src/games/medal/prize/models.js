// 景品の3Dモデル。すべて手続きで作る。どれも正面が +z、底が y = 0 で、おおよそ幅 1 × 高さ 1 に収まる
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTex, star as starPath, starTile, coinFace, magicLamp, onionDome, archBoard, gemGeometry, gemMaterial } from '../theme.js';
import { mergeStatic } from '../merge.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const std = (color, roughness = 0.5, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const gold = () => std('#f0be4a', 0.28, 0.9);
const glow = (color, k = 1) => std('#000', 1, 0, { emissive: color, emissiveIntensity: k });
const glass = (color = '#dff0ff', opacity = 0.2) => new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: 0.05, clearcoat: 1, depthWrite: false });

// ぬいぐるみの布。短い毛の凹凸と、ふちの明るさをつける
let furTex;
const plush = (color) => {
  furTex ??= canvasTex(256, (g, s) => {
    g.fillStyle = '#777'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * s, y = Math.random() * s, a = Math.random() * 7;
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.25)`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke();
    }
  }, { color: false, repeat: [2, 2] });
  return new THREE.MeshPhysicalMaterial({ color, roughness: 1, bumpMap: furTex, bumpScale: 2, sheen: 0.45, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.45) });
};

const add = (parent, geo, mat, x = 0, y = 0, z = 0, scale) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  m.castShadow = !mat.transparent; m.receiveShadow = true;
  parent.add(m);
  return m;
};
const ball = (r) => new THREE.SphereGeometry(r, 36, 24);
const cyl = (a, b, h, n = 40) => new THREE.CylinderGeometry(a, b, h, n);
const rbox = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 4, r);
const lathe = (pts, n = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const tube = (pts, r, n = 32) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 14);
// 両端が丸い棒を a から b へ渡す
const limb = (parent, a, b, r, mat) => {
  const d = b.clone().sub(a), m = add(parent, new THREE.CapsuleGeometry(r, d.length(), 10, 24), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1), d.normalize());
  return m;
};
const eye = (parent, x, y, z, r, mat, shine) => {
  add(parent, ball(r), mat, x, y, z);
  add(parent, ball(r * 0.34), shine, x - r * 0.25, y + r * 0.35, z + r * 0.82);
};
const black = () => std('#17121f', 0.15);
const white = () => std('#fff', 0.3, 0, { emissive: '#fff', emissiveIntensity: 0.5 });
const smile = (parent, r, x, y, z, mat, t = 0.012) => {
  const m = add(parent, new THREE.TorusGeometry(r, t, 8, 24, Math.PI * 0.8), mat, x, y, z);
  m.rotation.z = Math.PI * 1.1;
  return m;
};

// 作る関数。keep に入れた部品は動かすので、まとめずに残す。戻り値は毎フレーム呼ぶ動き（なければ undefined）
const MAKE = {
  duck(g) {
    const y = new THREE.MeshPhysicalMaterial({ color: '#ffae00', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const o = std('#ff7a1c', 0.35), e = black(), w = white();
    add(g, ball(0.46), y, 0, 0.34, 0, [0.95, 0.74, 1.12]);
    const tail = add(g, new THREE.ConeGeometry(0.2, 0.36, 28), y, 0, 0.5, -0.46, [1.3, 1, 0.7]); tail.rotation.x = -0.75;
    for (const s of [-1, 1]) { const m = add(g, ball(0.24), y, s * 0.38, 0.4, -0.06, [0.36, 0.72, 1.2]); m.rotation.x = -0.3; }
    add(g, ball(0.32), y, 0, 0.84, 0.2);
    add(g, ball(0.15), o, 0, 0.79, 0.52, [1.15, 0.34, 0.95]);
    add(g, ball(0.12), o, 0, 0.73, 0.49, [1, 0.3, 0.8]);
    for (const s of [-1, 1]) eye(g, s * 0.14, 0.92, 0.46, 0.05, e, w);
  },
  star(g) {
    const s = new THREE.Shape(), R = 0.5, pts = [];
    for (let i = 0; i < 10; i++) { const r = i % 2 ? R * 0.6 : R, a = Math.PI / 2 + (i * Math.PI) / 5; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    // 角を丸める
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    s.moveTo(...mid(pts[9], pts[0]));
    pts.forEach((p, i) => s.quadraticCurveTo(...p, ...mid(p, pts[(i + 1) % 10])));
    const body = new THREE.Group(); g.add(body);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelThickness: 0.17, bevelSize: 0.13, bevelSegments: 14, curveSegments: 12 });
    add(body, geo, plush('#ff9f1a'), 0, 0, -0.03);
    const e = black(), w = white();
    for (const k of [-1, 1]) { eye(body, k * 0.15, 0.05, 0.2, 0.045, e, w); add(body, ball(0.06), std('#ff7f7a', 0.9), k * 0.25, -0.05, 0.185, [1, 0.6, 0.3]); }
    smile(body, 0.07, 0, 0, 0.21, e);
    body.rotation.x = -0.16; body.position.y = 0.52;
  },
  cactus(g) {
    const pot = std('#c8603a', 0.85), band = std('#1b8f96', 0.6), dot = std('#ffe2a0', 0.6);
    add(g, lathe([[0, 0], [0.24, 0], [0.33, 0.34], [0.37, 0.34], [0.38, 0.44], [0.32, 0.44], [0.31, 0.38], [0, 0.38]]), pot);
    add(g, lathe([[0.272, 0.12], [0.302, 0.23]]), band).scale.setScalar(1.012);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; add(g, ball(0.024), dot, Math.sin(a) * 0.295, 0.177, Math.cos(a) * 0.295); }
    add(g, cyl(0.31, 0.31, 0.02), std('#5b3a24', 1), 0, 0.395, 0);
    const green = std('#3f9a56', 0.75), spine = std('#fff3cf', 0.6);
    // うねのある玉
    const ribbed = (r, h) => {
      const geo = new THREE.SphereGeometry(1, 80, 32), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.08 * Math.cos(a * 10);
        p.setXYZ(i, p.getX(i) * r * k, p.getY(i) * h, p.getZ(i) * r * k);
      }
      geo.computeVertexNormals();
      return geo;
    };
    const stem = (r, h, x, y, z, tilt) => {
      const m = new THREE.Group(); m.position.set(x, y, z); m.rotation.z = tilt; g.add(m);
      add(m, ribbed(r, h), green);
      for (let i = 0; i < 10; i++) for (let j = -2; j <= 2; j++) {
        const a = (i / 10) * Math.PI * 2, b = j * 0.42, c = Math.cos(b) * r * 1.09;
        add(m, ball(0.013), spine, Math.cos(a) * c, Math.sin(b) * h, Math.sin(a) * c);
      }
      return m;
    };
    stem(0.23, 0.38, 0, 0.72, 0, 0);
    stem(0.11, 0.17, 0.27, 0.84, 0.02, -0.5);
    stem(0.1, 0.14, -0.25, 0.74, 0.03, 0.6);
    const petal = std('#ff5f9e', 0.6);
    for (const [x, y, z, r] of [[0.02, 1.1, 0.04, 0.1], [0.36, 1, 0.02, 0.06]]) {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(g, ball(r * 0.55), petal, x + Math.cos(a) * r * 0.7, y, z + Math.sin(a) * r * 0.7, [1, 0.55, 1]); }
      add(g, ball(r * 0.4), dot, x, y + r * 0.25, z);
    }
  },
  cat(g) {
    const f = plush('#3b3260'), inner = plush('#e58fb0'), cream = plush('#d9cdf0'), e = black(), w = white();
    add(g, ball(0.34), f, 0, 0.32, -0.02, [0.92, 1, 0.88]);
    add(g, ball(0.2), cream, 0, 0.32, 0.17, [0.85, 1.1, 0.6]);
    add(g, ball(0.33), f, 0, 0.84, 0.05, [1.12, 0.92, 0.92]);
    for (const s of [-1, 1]) {
      const ear = add(g, new THREE.ConeGeometry(0.14, 0.26, 28), f, s * 0.24, 1.14, 0.03, [1, 1, 0.6]); ear.rotation.z = -s * 0.3;
      const pink = add(g, new THREE.ConeGeometry(0.085, 0.17, 24), inner, s * 0.235, 1.12, 0.075, [1, 1, 0.5]); pink.rotation.z = -s * 0.3;
      add(g, ball(0.1), f, s * 0.13, 0.08, 0.28, [1, 0.8, 1.2]);
      limb(g, V(s * 0.17, 0.46, 0.18), V(s * 0.12, 0.2, 0.28), 0.07, f);
      const iris = std('#ffcf3a', 0.2, 0, { emissive: '#a86a00', emissiveIntensity: 0.4 });
      add(g, ball(0.075), iris, s * 0.14, 0.87, 0.31, [1, 1.05, 0.5]);
      add(g, ball(0.05), e, s * 0.14, 0.87, 0.335, [0.62, 1.1, 0.5]);
      add(g, ball(0.016), w, s * 0.14 - 0.018, 0.9, 0.36);
      add(g, ball(0.06), cream, s * 0.045, 0.755, 0.34, [1, 0.8, 0.7]);
    }
    add(g, ball(0.026), inner, 0, 0.795, 0.385, [1.3, 0.8, 0.8]);
    add(g, tube([V(0.2, 0.12, -0.2), V(0.44, 0.14, -0.1), V(0.52, 0.32, 0), V(0.43, 0.5, 0.02), V(0.5, 0.62, 0.02)], 0.06), f);
    add(g, ball(0.06), f, 0.5, 0.62, 0.02);
    const collar = add(g, new THREE.TorusGeometry(0.225, 0.032, 12, 40), std('#d92a4d', 0.6), 0, 0.59, 0.03, [1, 1, 1]); collar.rotation.x = Math.PI / 2 + 0.12;
    add(g, ball(0.062), gold(), 0, 0.55, 0.27);
  },
  camel(g) {
    const f = plush('#c98a3e'), d = plush('#8a5426'), cream = plush('#f4dcae'), e = black(), w = white(), au = gold();
    const c = new THREE.Group(); g.add(c); c.rotation.y = -0.5;
    add(c, ball(0.3), f, 0, 0.5, 0, [1.3, 0.85, 0.85]);
    add(c, ball(0.19), f, -0.03, 0.75, 0, [1, 1.15, 0.85]);
    add(c, ball(0.09), d, -0.03, 0.94, 0);
    for (const [x, z] of [[0.24, 0.13], [0.24, -0.13], [-0.26, 0.13], [-0.26, -0.13]]) { limb(c, V(x, 0.42, z), V(x, 0.1, z), 0.075, f); add(c, ball(0.088), d, x + 0.01, 0.06, z, [1.1, 0.7, 1]); }
    add(c, tube([V(0.3, 0.5), V(0.47, 0.52), V(0.52, 0.7), V(0.5, 0.92)], 0.095), f);
    const h = new THREE.Group(); h.position.set(0.52, 0.98, 0); h.rotation.y = -0.35; c.add(h);
    add(h, ball(0.15), f, 0, 0, 0, [1.1, 1, 1]);
    add(h, ball(0.115), cream, 0.15, -0.05, 0, [1.1, 0.85, 0.95]);
    for (const s of [-1, 1]) {
      add(h, ball(0.05), f, -0.06, 0.13, s * 0.11, [0.6, 1.2, 0.6]);
      add(h, ball(0.028), e, 0.085, 0.045, s * 0.115); add(h, ball(0.01), w, 0.1, 0.057, s * 0.137);
      add(h, ball(0.012), d, 0.262, -0.02, s * 0.04);
    }
    add(h, ball(0.07), d, -0.02, 0.14, 0, [1, 0.7, 0.9]);
    c.add(limb(c, V(-0.39, 0.52, 0), V(-0.46, 0.34, 0), 0.025, f)); add(c, ball(0.045), d, -0.47, 0.31, 0);
    // くらの布と房
    const cloth = std('#fff', 0.8, 0, { map: starTile({ bg: '#8c1230', fill: '#12858a', inner: '#c2224a', line: '#ffd772' }) });
    const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.31, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), cloth);
    saddle.scale.set(0.72, 0.95, 0.92); saddle.position.set(-0.03, 0.5, 0); saddle.castShadow = saddle.receiveShadow = true; c.add(saddle);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; add(c, ball(0.018), au, -0.03 + Math.cos(a) * 0.225, 0.445, Math.sin(a) * 0.286); }
    add(c, new THREE.TorusGeometry(0.1, 0.018, 10, 30), std('#c2224a', 0.6), 0.51, 0.8, 0).rotation.x = Math.PI / 2;
  },
  lantern(g, keep) {
    const au = gold(), n = 6;
    add(g, lathe([[0, 0], [0.27, 0], [0.28, 0.05], [0.2, 0.1], [0.24, 0.16], [0, 0.16]]), au);
    const colors = ['#ff5a3c', '#ffb02e', '#19b8a6', '#ff5a3c', '#ffb02e', '#19b8a6'];
    const R = 0.27, w = 2 * R * Math.sin(Math.PI / n), ap = R * Math.cos(Math.PI / n);
    const panels = colors.slice(0, 3).map((c) => {
      const map = canvasTex(128, (q, s) => {
        q.fillStyle = '#1c0f08'; q.fillRect(0, 0, s, s * 2);
        q.fillStyle = c; q.fillRect(10, 10, s - 20, s * 2 - 20);
        q.strokeStyle = '#3a2208'; q.lineWidth = 7;
        for (const y of [64, 192]) { starPath(q, 64, y, 50, 30, 8); q.fillStyle = '#ffe7a8'; q.fill(); q.stroke(); starPath(q, 64, y, 24, 13, 8); q.fillStyle = c; q.fill(); q.stroke(); }
      }, { h: 256 });
      return std('#222', 0.3, 0, { map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 1 });
    });
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2, p = add(g, new THREE.PlaneGeometry(w, 0.5), panels[i % 3], Math.sin(a) * ap, 0.41, Math.cos(a) * ap);
      p.rotation.y = a; p.castShadow = false;
      const b = (i / n) * Math.PI * 2; add(g, cyl(0.02, 0.02, 0.5, 12), au, Math.sin(b) * R, 0.41, Math.cos(b) * R);
    }
    add(g, lathe([[0.32, 0.65], [0.33, 0.69], [0.27, 0.72], [0.28, 0.8], [0.2, 0.92], [0.06, 1.0], [0.04, 1.06], [0, 1.08]]), au);
    add(g, new THREE.TorusGeometry(0.07, 0.014, 10, 30), au, 0, 1.14, 0);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: '#ff9d4a', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(0, 0.42, 0.1); halo.scale.setScalar(1.5); g.add(halo); keep.push(halo); halo.userData.loose = true;
    return (t) => {
      const k = 1 + Math.sin(t * 7) * 0.05 + Math.sin(t * 17) * 0.04;
      halo.material.opacity = 0.34 * k; panels.forEach((m) => (m.emissiveIntensity = 0.95 * k));
    };
  },
  hourglass(g, keep) {
    const wood = std('#6b3218', 0.4), au = gold(), sand = std('#f2b84a', 0.9);
    for (const y of [0.045, 1.035]) { add(g, cyl(0.33, 0.33, 0.07), wood, 0, y, 0); add(g, new THREE.TorusGeometry(0.33, 0.02, 10, 48), au, 0, y, 0).rotation.x = Math.PI / 2; }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 3, x = Math.sin(a) * 0.27, z = Math.cos(a) * 0.27;
      add(g, lathe([[0.022, 0], [0.03, 0.1], [0.02, 0.2], [0.034, 0.48], [0.02, 0.76], [0.03, 0.86], [0.022, 0.92]], 16), au, x, 0.08, z);
    }
    const bulb = [[0.02, 0], [0.18, 0.02], [0.215, 0.12], [0.2, 0.24], [0.11, 0.36], [0.03, 0.44], [0.022, 0.46]];
    add(g, lathe([...bulb, ...bulb.slice(0, -1).reverse().map(([x, y]) => [x, 0.92 - y])]), glass(), 0, 0.08, 0);
    add(g, lathe([[0, 0.02], [0.17, 0.025], [0.205, 0.12], [0.12, 0.17], [0, 0.25]]), sand, 0, 0.08, 0);
    add(g, lathe([[0.012, 0.46], [0.03, 0.49], [0.1, 0.565], [0.17, 0.65], [0.1, 0.63], [0, 0.6]]), sand, 0, 0.08, 0);
    const fall = add(g, cyl(0.008, 0.012, 0.3, 8), sand, 0, 0.43, 0); keep.push(fall);
    return (t) => { fall.scale.x = fall.scale.z = 1 + Math.sin(t * 23) * 0.2; };
  },
  globe(g, keep) {
    const au = gold(), base = std('#5a1c6e', 0.35);
    add(g, lathe([[0, 0], [0.4, 0], [0.42, 0.06], [0.36, 0.1], [0.33, 0.22], [0.3, 0.26], [0, 0.26]]), base);
    for (const [r, y] of [[0.41, 0.06], [0.315, 0.24]]) add(g, new THREE.TorusGeometry(r, 0.018, 10, 56), au, 0, y, 0).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.05, 0.016, 10, 30), au, 0, 0.16, 0.345);
    const snow = std('#f4f8ff', 0.9), wall = std('#f3d9a8', 0.7), dome = std('#1f8fb0', 0.35, 0.3), win = glow('#ffb84a', 1.1);
    add(g, ball(0.355), snow, 0, 0.36, 0, [1, 0.32, 1]);
    const palace = new THREE.Group(); palace.position.set(0, 0.45, 0); g.add(palace);
    const tower = (x, z, w, h, k) => {
      add(palace, cyl(w, w, h, 24), wall, x, h / 2, z);
      const d = onionDome(dome, au); d.scale.setScalar(k); d.position.set(x, h, z); palace.add(d);
      add(palace, rbox(w * 0.55, h * 0.4, 0.01, 0.004), win, x, h * 0.55, z + w);
    };
    tower(0, 0, 0.11, 0.2, 0.17); tower(-0.19, 0.02, 0.055, 0.24, 0.09); tower(0.19, 0.02, 0.055, 0.24, 0.09); tower(-0.11, 0.13, 0.045, 0.13, 0.075); tower(0.11, 0.13, 0.045, 0.13, 0.075);
    const N = 60, pos = new Float32Array(N * 3), seed = Array.from({ length: N }, () => [Math.random(), Math.random() * 7, Math.sqrt(Math.random()) * 0.3, Math.random() * 0.06 + 0.05]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const flakes = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#fff', size: 0.028, map: haloTex(), transparent: true, depthWrite: false }));
    flakes.frustumCulled = false; g.add(flakes); keep.push(flakes);
    add(g, ball(0.41), glass('#cfe6ff', 0.16), 0, 0.62, 0);
    return (t) => {
      seed.forEach(([u, a, r, v], i) => {
        const y = 1 - ((u + t * v) % 1), top = Math.sqrt(Math.max(0, 0.37 ** 2 - (0.42 + y * 0.55 - 0.62) ** 2));
        const k = Math.min(r, top), b = a + t * 0.3;
        pos.set([Math.cos(b) * k, 0.42 + y * 0.55, Math.sin(b) * k], i * 3);
      });
      geo.attributes.position.needsUpdate = true;
    };
  },
  gacha(g) {
    const red = new THREE.MeshPhysicalMaterial({ color: '#d8213c', roughness: 0.3, clearcoat: 0.7 }), chrome = std('#dfe4ee', 0.2, 0.95), cream = std('#fff1d6', 0.4);
    add(g, lathe([[0, 0], [0.32, 0], [0.33, 0.05], [0.27, 0.1], [0.25, 0.34], [0.3, 0.42], [0.31, 0.47], [0, 0.47]]), red);
    add(g, new THREE.TorusGeometry(0.305, 0.02, 10, 56), chrome, 0, 0.45, 0).rotation.x = Math.PI / 2;
    const face = add(g, rbox(0.26, 0.24, 0.08), cream, 0, 0.25, 0.24);
    add(face, cyl(0.065, 0.065, 0.04), chrome, 0, 0.045, 0.05).rotation.x = Math.PI / 2;
    add(face, rbox(0.12, 0.028, 0.03, 0.01), chrome, 0, 0.045, 0.08).rotation.z = 0.6;
    add(face, rbox(0.12, 0.07, 0.02, 0.01), std('#2a1018', 0.6), 0, -0.07, 0.036);
    // カプセル: 上は色つき、下は白
    const mats = ['#ff5a5f', '#ffc928', '#2fb7ff', '#5fd06b', '#b37bff', '#ff8fc4'].map((c) => std(c, 0.25)), wh = std('#fff', 0.35);
    const half = new THREE.SphereGeometry(0.083, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const spots = [];
    for (let tries = 0; tries < 4000 && spots.length < 46; tries++) {
      const p = V(Math.sin(tries * 12.9898) * 0.28, 0, Math.sin(tries * 78.233) * 0.28); // 毎回同じ並びになるよう、乱数を使わない
      for (p.y = 0.53; p.y < 0.98; p.y += 0.02) {
        if (p.distanceTo(V(0, 0.8, 0)) < 0.285 && spots.every((q) => q.distanceTo(p) > 0.158)) { spots.push(p); break; }
      }
    }
    spots.forEach((p, i) => {
      const c = new THREE.Group(); c.position.copy(p); c.rotation.set(i * 1.7, i * 2.3, i * 0.9); g.add(c);
      add(c, half, mats[i % mats.length]); add(c, half, wh).rotation.x = Math.PI;
    });
    add(g, ball(0.37), glass('#e8f6ff', 0.16), 0, 0.8, 0);
    add(g, lathe([[0.2, 1.1], [0.21, 1.14], [0.12, 1.2], [0, 1.21]]), red); add(g, ball(0.045), chrome, 0, 1.24, 0);
  },
  robot(g, keep) {
    const blue = std('#2f7fb8', 0.35, 0.55), red = std('#d43d33', 0.35, 0.5), tin = std('#c9ced8', 0.3, 0.85), dark = std('#1b2030', 0.4), yel = std('#ffcf3a', 0.4), eyeM = glow('#8dffb0', 1.3);
    add(g, rbox(0.5, 0.44, 0.32, 0.05), blue, 0, 0.52, 0);
    add(g, rbox(0.3, 0.24, 0.02, 0.01), tin, 0, 0.55, 0.165);
    for (const [i, c] of [[-1, red], [0, yel], [1, std('#4fc26a', 0.4)]]) add(g, cyl(0.028, 0.028, 0.03, 20), c, i * 0.08, 0.49, 0.18).rotation.x = Math.PI / 2;
    const gauge = add(g, cyl(0.055, 0.055, 0.02, 30), std('#fff4d8', 0.4), -0.07, 0.6, 0.18); gauge.rotation.x = Math.PI / 2;
    add(g, rbox(0.008, 0.045, 0.006, 0.002), red, -0.06, 0.61, 0.195).rotation.z = -0.6;
    for (let i = 0; i < 3; i++) add(g, rbox(0.09, 0.014, 0.012, 0.004), dark, 0.075, 0.575 + i * 0.026, 0.178);
    add(g, cyl(0.07, 0.07, 0.07), tin, 0, 0.77, 0);
    const head = new THREE.Group(); head.position.y = 0.93; g.add(head); keep.push(head);
    add(head, rbox(0.38, 0.28, 0.28, 0.05), tin);
    add(head, rbox(0.3, 0.11, 0.02, 0.01), dark, 0, 0.03, 0.138);
    for (const s of [-1, 1]) { add(head, ball(0.036), eyeM, s * 0.075, 0.03, 0.148); add(head, cyl(0.05, 0.05, 0.04, 24), red, s * 0.205, 0, 0).rotation.z = Math.PI / 2; }
    for (let i = -2; i <= 2; i++) add(head, rbox(0.022, 0.045, 0.012, 0.004), dark, i * 0.035, -0.08, 0.14);
    add(head, cyl(0.01, 0.01, 0.12, 10), tin, 0, 0.19, 0); add(head, ball(0.032), red, 0, 0.26, 0);
    for (const s of [-1, 1]) {
      add(g, ball(0.075), red, s * 0.29, 0.66, 0);
      for (let i = 0; i < 4; i++) add(g, new THREE.TorusGeometry(0.04, 0.016, 8, 24), tin, s * (0.32 + i * 0.006), 0.58 - i * 0.045, 0.02 + i * 0.016).rotation.x = Math.PI / 2;
      const claw = add(g, new THREE.TorusGeometry(0.05, 0.02, 10, 24, Math.PI * 1.4), red, s * 0.35, 0.36, 0.09); claw.rotation.set(-0.3, 0, -Math.PI * 0.2 + Math.PI);
      add(g, cyl(0.055, 0.055, 0.18), tin, s * 0.13, 0.22, 0);
      add(g, rbox(0.19, 0.12, 0.3, 0.04), red, s * 0.13, 0.06, 0.03);
    }
    const key = new THREE.Group(); key.position.set(0.25, 0.52, -0.02); key.rotation.y = Math.PI / 2; g.add(key); keep.push(key);
    const au = gold(); add(key, cyl(0.015, 0.015, 0.12, 12), au, 0, 0, 0.05).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) add(key, new THREE.TorusGeometry(0.036, 0.013, 8, 24), au, s * 0.042, 0, 0.11);
    return (t) => { head.rotation.y = Math.sin(t * 0.9) * 0.35; key.rotation.x = 0; key.children.forEach((m, i) => { if (i) { const a = t * 1.4 + i * Math.PI; m.position.set(Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0.11); } }); };
  },
  arcade(g) {
    const side = new THREE.Shape([[-0.32, 0], [0.3, 0], [0.3, 0.4], [0.38, 0.48], [0.36, 0.54], [0.14, 0.62], [0.05, 0.94], [0.2, 0.98], [0.2, 1.14], [-0.32, 1.14]].map(([x, y]) => new THREE.Vector2(x, y)));
    const body = std('#4a1f9e', 0.4), edge = std('#ffb22e', 0.4), dark = std('#120d26', 0.6);
    const slab = (w, mat, x, k = 1) => { const m = add(g, new THREE.ExtrudeGeometry(side, { depth: w, bevelEnabled: false }), mat, x, 0, 0, [k, k, 1]); m.rotation.y = -Math.PI / 2; return m; };
    slab(0.56, body, 0.28, 0.965); slab(0.04, edge, 0.31); slab(0.04, edge, -0.27);
    // 画面: 砂漠の夜を飛ぶドット絵のゲーム
    const screen = canvasTex(256, (q, s) => {
      q.imageSmoothingEnabled = false;
      const px = (x, y, w, h, c) => { q.fillStyle = c; q.fillRect(x * 8, y * 8, w * 8, h * 8); };
      px(0, 0, 32, 32, '#0c1140'); px(0, 18, 32, 6, '#4a1f7a'); px(0, 24, 32, 8, '#e08a3c');
      for (let i = 0; i < 26; i++) px((i * 13) % 32, (i * 7) % 17, 1, 1, i % 3 ? '#8fa8ff' : '#fff');
      px(24, 3, 4, 4, '#ffe58a'); px(23, 3, 3, 3, '#0c1140');
      for (const [x, h] of [[2, 6], [5, 9], [8, 6]]) { px(x, 24 - h, 2, h, '#1b0f3a'); px(x, 23 - h, 2, 1, '#ffcf5a'); }
      px(13, 13, 9, 1, '#ff4f7a'); px(12, 14, 9, 1, '#ffcf5a'); px(16, 9, 2, 4, '#5fe0c8'); px(16, 7, 2, 2, '#ffd9a8');
      for (const [x, y] of [[25, 14], [28, 12], [24, 19]]) { px(x, y, 2, 2, '#ffcf3a'); px(x, y, 1, 1, '#fff6c0'); }
      px(0, 27, 32, 1, '#ffb45a'); px(4, 26, 1, 2, '#2f8a4a'); px(20, 26, 1, 2, '#2f8a4a');
    });
    screen.magFilter = THREE.NearestFilter;
    const sc = add(g, new THREE.PlaneGeometry(0.44, 0.31), std('#000', 0.75, 0, { emissive: '#fff', emissiveMap: screen, emissiveIntensity: 0.95 }), 0, 0.775, 0.115); sc.rotation.x = -0.274;
    const mar = canvasTex(256, (q) => {
      const gr = q.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, '#ff2f7a'); gr.addColorStop(1, '#ff9a2e'); q.fillStyle = gr; q.fillRect(0, 0, 256, 72);
      q.font = '900 44px system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 9; q.strokeStyle = '#4a0d3a'; q.strokeText('SORATOBI', 128, 39, 236); q.fillStyle = '#fff7c9'; q.fillText('SORATOBI', 128, 39, 236);
    }, { h: 72 });
    add(g, new THREE.PlaneGeometry(0.52, 0.13), std('#000', 0.4, 0, { emissive: '#fff', emissiveMap: mar, emissiveIntensity: 0.9 }), 0, 1.055, 0.204);
    const deck = new THREE.Group(); deck.position.set(0, 0.565, 0.255); deck.rotation.x = 0.35; g.add(deck);
    add(deck, rbox(0.52, 0.015, 0.2, 0.005), dark);
    add(deck, cyl(0.012, 0.012, 0.09, 10), std('#ccd', 0.3, 0.8), -0.14, 0.05, 0.01); add(deck, ball(0.034), std('#ff2f4a', 0.2), -0.14, 0.11, 0.01);
    ['#ffd23f', '#3fd0ff', '#5fe07a'].forEach((c, i) => add(deck, cyl(0.026, 0.026, 0.025, 20), std(c, 0.25, 0, { emissive: c, emissiveIntensity: 0.25 }), 0.02 + i * 0.075, 0.015, i % 2 ? -0.02 : 0.02));
    add(g, rbox(0.3, 0.2, 0.02, 0.01), dark, 0, 0.22, 0.29);
    for (const s of [-1, 1]) add(g, rbox(0.02, 0.055, 0.01, 0.003), glow('#ffb22e', 1), s * 0.06, 0.24, 0.303);
  },
  carpet(g, keep) {
    const map = canvasTex(512, (q, s) => {
      const h = 320, frame = (i, c) => { q.fillStyle = c; q.fillRect(i, i, s - i * 2, h - i * 2); };
      frame(0, '#6d0f2c'); frame(12, '#e9b04a'); frame(20, '#0f6f78'); frame(52, '#e9b04a'); frame(58, '#9c1838');
      for (let x = 36; x < s; x += 40) for (const y of [36, h - 36]) { starPath(q, x, y, 12, 5, 4); q.fillStyle = '#ffe3a0'; q.fill(); }
      for (let y = 76; y < h - 60; y += 42) for (const x of [36, s - 36]) { starPath(q, x, y, 12, 5, 4); q.fillStyle = '#ffe3a0'; q.fill(); }
      for (const [r, c] of [[92, '#e9b04a'], [82, '#142a72'], [52, '#e9b04a'], [44, '#0f6f78'], [22, '#ffe3a0']]) { starPath(q, s / 2, h / 2, r, r * 0.72, 8); q.fillStyle = c; q.fill(); }
      for (const x of [120, s - 120]) { starPath(q, x, h / 2, 34, 22, 8); q.fillStyle = '#e9b04a'; q.fill(); starPath(q, x, h / 2, 22, 13, 8); q.fillStyle = '#142a72'; q.fill(); }
    }, { h: 320 });
    const fly = new THREE.Group(); g.add(fly); keep.push(fly);
    const geo = new THREE.PlaneGeometry(1, 0.62, 48, 20); geo.rotateX(-Math.PI / 2);
    const base = geo.attributes.position.array.slice(), p = geo.attributes.position;
    const wave = (x, z, t) => Math.sin(x * 6 + t * 2) * 0.045 + Math.sin(z * 5 + t * 1.6) * 0.02 + Math.max(0, x - 0.36) * 0.9;
    const cloth = add(fly, geo, std('#fff', 0.85, 0, { map, side: THREE.DoubleSide }));
    cloth.frustumCulled = false;
    const au = gold(), knobs = [];
    for (const x of [-0.5, 0.5]) for (let i = 0; i < 9; i++) {
      const z = -0.29 + i * 0.0725, m = add(fly, new THREE.ConeGeometry(0.014, 0.075, 8), au, x * 1.05, 0, z); m.rotation.z = Math.sign(x) * 1.35; knobs.push([m, x, z]);
    }
    fly.rotation.set(0.62, -0.32, 0); fly.position.y = 0.42;
    add(g, new THREE.TorusGeometry(0.2, 0.02, 10, 48), au, 0, 0.02, 0).rotation.x = Math.PI / 2;
    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: '#8fd4ff', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    mist.position.y = 0.1; mist.scale.set(0.8, 0.34, 1); g.add(mist); keep.push(mist); mist.userData.loose = true;
    const move = (t) => {
      for (let i = 0; i < p.count; i++) p.setY(i, wave(base[i * 3], base[i * 3 + 2], t));
      p.needsUpdate = true; geo.computeVertexNormals();
      for (const [m, x, z] of knobs) m.position.y = wave(x, z, t);
      fly.position.y = 0.46 + Math.sin(t * 1.3) * 0.045;
    };
    move(0);
    return move;
  },
  lamp(g, keep) {
    const au = gold(), pillow = std('#6a1fa8', 0.7), l = magicLamp(au, gemMaterial('#ff2f55'));
    // 座布団
    const geo = new THREE.SphereGeometry(1, 48, 32), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 / Math.max(0.001, (Math.abs(x) ** 5 + Math.abs(z) ** 5) ** 0.2 / Math.max(0.001, Math.hypot(x, z)));
      p.setXYZ(i, x * k * 0.46, y * 0.13, z * k * 0.36);
    }
    geo.computeVertexNormals();
    add(g, geo, pillow, 0, 0.13, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { add(g, ball(0.035), au, x * 0.4, 0.13, z * 0.31); const c = add(g, new THREE.ConeGeometry(0.035, 0.1, 14), au, x * 0.43, 0.07, z * 0.33); c.rotation.z = x * 0.3; }
    l.scale.setScalar(0.31); l.position.set(0.06, 0.24, 0); l.rotation.y = 0.35; g.add(l);
    const puffs = Array.from({ length: 6 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: '#7fd0ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(s); keep.push(s); s.userData.loose = true; return s;
    });
    l.updateMatrixWorld(true);
    const tip = l.userData.tip.clone().applyMatrix4(l.matrix);
    const move = (t) => puffs.forEach((s, i) => {
      const u = (t * 0.22 + i / 6) % 1;
      s.position.set(tip.x + Math.sin(u * 7 + i) * 0.05 * u, tip.y + u * 0.42, tip.z); s.scale.setScalar(0.08 + u * 0.24); s.material.opacity = 0.7 * Math.sin(u * Math.PI);
    });
    move(0);
    return move;
  },
  chest(g) {
    const wood = std('#fff', 0.65, 0, { map: canvasTex(256, (q, s) => {
      for (let i = 0; i < 4; i++) {
        q.fillStyle = ['#7a431f', '#8a4e26', '#70391a', '#84491f'][i]; q.fillRect(0, i * 64, s, 64); q.fillStyle = '#3a1c0c'; q.fillRect(0, i * 64, s, 4);
        q.strokeStyle = 'rgba(40,18,6,.35)'; q.lineWidth = 2;
        for (let k = 0; k < 5; k++) { q.beginPath(); q.moveTo(0, i * 64 + 12 + k * 11); q.bezierCurveTo(80, i * 64 + 6 + k * 12, 170, i * 64 + 20 + k * 10, s, i * 64 + 12 + k * 11); q.stroke(); }
      }
    }) }), au = gold(), dark = std('#1c0d08', 0.9);
    add(g, rbox(0.9, 0.38, 0.56, 0.03), wood, 0, 0.19, 0);
    add(g, rbox(0.8, 0.02, 0.46, 0.005), dark, 0, 0.375, 0);
    for (const x of [-0.41, -0.2, 0.2, 0.41]) add(g, rbox(0.07, 0.4, 0.59, 0.015), au, x, 0.195, 0);
    add(g, rbox(0.94, 0.05, 0.6, 0.015), au, 0, 0.36, 0); add(g, rbox(0.94, 0.05, 0.6, 0.015), au, 0, 0.03, 0);
    // 開いたふた
    const lid = new THREE.Group(); lid.position.set(0, 0.39, -0.28); lid.rotation.x = -1.15; g.add(lid);
    const arc = (r, w, mat, x) => {
      const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI); s.absarc(0, 0, r - 0.035, Math.PI, 0, true);
      const m = add(lid, new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 30 }), mat, x - w / 2, 0, 0.28); m.rotation.y = Math.PI / 2; return m;
    };
    const plank = wood.clone(); plank.map = wood.map.clone(); plank.map.wrapS = plank.map.wrapT = THREE.RepeatWrapping; plank.map.repeat.set(1.6, 1.6); plank.side = THREE.DoubleSide;
    arc(0.28, 0.9, plank, 0); for (const x of [-0.41, -0.2, 0.2, 0.41]) arc(0.295, 0.07, au, x);
    for (const s of [-1, 1]) { const cap = add(lid, new THREE.CircleGeometry(0.27, 40, 0, Math.PI), plank, s * 0.44, 0, 0.28); cap.rotation.y = Math.PI / 2; }
    // 金貨の山と宝石
    const coin = cyl(0.066, 0.066, 0.016, 28), face = std('#fff', 0.3, 0.85, { map: coinFace(false) });
    for (let i = 0; i < 90; i++) {
      const x = Math.sin(i * 12.9898) * 0.36, z = Math.sin(i * 78.233) * 0.19, top = 0.17 * Math.cos((x / 0.4) * 1.3) * Math.cos((z / 0.24) * 1.1);
      const m = new THREE.Mesh(coin, [au, face, face]); m.position.set(x, 0.38 + top * ((i % 9) / 8), z); m.rotation.set(Math.sin(i * 3.1) * 0.7, i, Math.sin(i * 5.7) * 0.6); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    [['#ff2f55', -0.2, 0.52, 0.1], ['#2f7bff', 0.12, 0.55, 0.12], ['#26d07c', 0.27, 0.49, 0.06], ['#c04bff', -0.04, 0.58, 0.02]].forEach(([c, x, y, z], i) => add(g, gemGeometry(0.062, false), gemMaterial(c), x, y, z).rotation.set(i, i * 2, 0));
    add(g, rbox(0.15, 0.17, 0.04, 0.02), au, 0, 0.29, 0.3); add(g, cyl(0.022, 0.022, 0.02, 20), dark, 0, 0.3, 0.32).rotation.x = Math.PI / 2; add(g, rbox(0.018, 0.05, 0.015, 0.004), dark, 0, 0.27, 0.322);
  },
  gem(g, keep) {
    const au = gold();
    add(g, lathe([[0, 0], [0.32, 0], [0.33, 0.05], [0.22, 0.09], [0.08, 0.15], [0.06, 0.22], [0.1, 0.26], [0, 0.27]]), au);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4, q = (r, y) => V(Math.sin(a) * r, y, Math.cos(a) * r);
      add(g, tube([q(0.06, 0.25), q(0.22, 0.36), q(0.36, 0.56), q(0.385, 0.7), q(0.34, 0.75)], 0.018), au); add(g, ball(0.028), au, ...q(0.34, 0.75).toArray());
    }
    // ブリリアントカット
    const stone = new THREE.MeshPhysicalMaterial({ color: '#1f5cff', emissive: '#0a2bd0', emissiveIntensity: 0.22, metalness: 0.75, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4, flatShading: true });
    const ring = (n, r, y, o) => Array.from({ length: n }, (_, i) => V(Math.sin(((i + o) / n) * Math.PI * 2) * r, y, Math.cos(((i + o) / n) * Math.PI * 2) * r));
    const n = 8, table = ring(n, 0.2, 0.2, 0), crown = ring(n, 0.3, 0.12, 0.5), girdle = ring(n * 2, 0.37, 0.03, 0), mid = ring(n, 0.22, -0.2, 0.5), tri = [];
    const T = V(0, 0.2), B = V(0, -0.4), at = (r, i) => r[(i + r.length) % r.length];
    for (let i = 0; i < n; i++) {
      tri.push(T, at(table, i), at(table, i + 1), at(table, i), at(crown, i), at(table, i + 1));
      const c = at(crown, i), k = i * 2;
      tri.push(at(table, i), at(girdle, k), c, at(crown, i - 1), at(girdle, k), at(table, i));
      tri.push(c, at(girdle, k), at(girdle, k + 1), c, at(girdle, k + 1), at(girdle, k + 2));
      const m = at(mid, i);
      tri.push(m, at(girdle, k + 1), at(girdle, k), m, at(girdle, k + 2), at(girdle, k + 1), at(mid, i - 1), m, at(girdle, k), B, m, at(mid, i - 1));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(tri); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(tri.length * 2), 2)); geo.computeVertexNormals();
    stone.side = THREE.DoubleSide;
    const s = add(g, geo, stone, 0, 0.7, 0); keep.push(s);
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex(), color: '#dff0ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); spark.userData.loose = true;
    g.add(spark); keep.push(spark);
    return (t) => {
      s.rotation.y = t * 0.5;
      const k = Math.floor(t / 1.6), u = (t / 1.6) % 1; // 光る場所を順に変える
      spark.position.set(Math.sin(k * 2.4) * 0.22, 0.76 + Math.cos(k * 1.7) * 0.1, 0.34); spark.scale.setScalar(0.42 * Math.sin(u * Math.PI)); spark.material.rotation = u;
    };
  },
  pusher(g, keep) {
    const au = gold(), deep = std('#c98a1e', 0.35, 0.9), red = std('#8c1230', 0.5, 0.2), teal = std('#12a3a8', 0.35, 0.3), night = std('#fff', 0.6, 0, { emissive: '#fff', emissiveIntensity: 0.6 });
    night.map = night.emissiveMap = canvasTex(256, (q, s) => {
      const gr = q.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#0a0a34'); gr.addColorStop(0.55, '#4a1f7a'); gr.addColorStop(1, '#f08a4b'); q.fillStyle = gr; q.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) { q.fillStyle = '#fff'; q.fillRect((i * 61) % s, (i * 37) % 120, 2, 2); }
      q.fillStyle = '#2a0d4a'; for (const [x, w, h] of [[128, 34, 80], [70, 18, 95], [186, 18, 95]]) { q.fillRect(x - w, s - h, w * 2, h); q.beginPath(); q.ellipse(x, s - h, w * 1.05, w * 1.1, 0, 0, 7); q.fill(); q.fillRect(x - 2, s - h - w * 1.7, 4, w); }
    });
    add(g, rbox(0.86, 0.36, 0.66, 0.03), au, 0, 0.18, 0);
    add(g, rbox(0.74, 0.2, 0.02, 0.01), red, 0, 0.18, 0.33);
    add(g, rbox(0.4, 0.07, 0.03, 0.01), std('#120812', 0.7), 0, 0.14, 0.34);
    add(g, rbox(0.9, 0.04, 0.7, 0.015), deep, 0, 0.37, 0);
    add(g, rbox(0.86, 0.62, 0.06, 0.02), au, 0, 0.69, -0.3);
    add(g, new THREE.PlaneGeometry(0.72, 0.5), night, 0, 0.7, -0.265);
    for (const s of [-1, 1]) { add(g, cyl(0.035, 0.035, 0.6, 20), au, s * 0.4, 0.68, 0.3); add(g, ball(0.05), au, s * 0.4, 0.4, 0.3); add(g, rbox(0.02, 0.56, 0.56, 0.005), glass('#ffeec0', 0.16), s * 0.4, 0.67, 0); }
    const top = add(g, archBoard(0.94, 0.12, 0.17, 0.66), au, 0, 0.98, -0.33); top.castShadow = true;
    add(g, archBoard(0.78, 0.07, 0.12, 0.02), red, 0, 1.01, 0.33);
    [['#ffc928', -0.22, 1.05], ['#ff2f55', 0, 1.1], ['#2f7bff', 0.22, 1.05]].forEach(([c, x, y]) => add(g, gemGeometry(0.05, true), gemMaterial(c, true), x, y, 0.365));
    const coin = cyl(0.045, 0.045, 0.012, 24), face = std('#fff', 0.3, 0.85, { map: coinFace(false) });
    const put = (parent, i, x, y, z) => { const m = new THREE.Mesh(coin, [au, face, face]); m.position.set(x, y, z); m.rotation.y = i; m.castShadow = m.receiveShadow = true; parent.add(m); };
    add(g, rbox(0.76, 0.02, 0.58, 0.005), red, 0, 0.392, 0);
    for (let i = 0; i < 34; i++) put(g, i, Math.sin(i * 12.9898) * 0.32, 0.41 + (i % 3) * 0.012, 0.14 + ((i * 0.618) % 1) * 0.16);
    const bed = new THREE.Group(); g.add(bed); keep.push(bed);
    add(bed, rbox(0.74, 0.08, 0.3, 0.01), teal, 0, 0.445, 0); add(bed, rbox(0.75, 0.02, 0.02, 0.005), glow('#ffd36a', 1), 0, 0.475, 0.15);
    for (let i = 0; i < 16; i++) put(bed, i, Math.sin(i * 12.9898) * 0.3, 0.493 + (i % 2) * 0.012, 0.02 + ((i * 0.618) % 1) * 0.09);
    mergeStatic(bed);
    return (t) => { bed.position.z = -0.1 + Math.sin(t * 1.5) * 0.06; };
  },
};

let halo, spark;
const haloTex = () => (halo ??= canvasTex(64, (g, s) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
}));
const sparkTex = () => (spark ??= canvasTex(128, (g) => {
  g.shadowColor = '#fff'; g.shadowBlur = 12; g.fillStyle = '#fff'; starPath(g, 64, 64, 60, 5, 4); g.fill();
}));

const FIT = { w: 0.98, h: 1.02, d: 0.86 };
// 景品を作る。戻り値の update(t) を毎フレーム呼ぶと動く
export function makePrize(id) {
  const body = new THREE.Group(), keep = [], update = MAKE[id](body, keep);
  mergeStatic(body, keep);
  // 光や湯気（loose）を除いた大きさで、棚の1マスに合わせる
  const box = new THREE.Box3(), one = new THREE.Box3();
  body.updateMatrixWorld(true);
  body.traverse((o) => { if ((o.isMesh) && !o.userData.loose) box.union(one.setFromObject(o)); });
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const k = Math.min(FIT.w / size.x, FIT.h / size.y, FIT.d / size.z);
  body.scale.setScalar(k);
  body.position.set(-mid.x * k, -box.min.y * k, -mid.z * k);
  const root = new THREE.Group(); root.add(body);
  root.userData.update = update;
  root.userData.height = size.y * k;
  return root;
}
