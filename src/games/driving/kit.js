// ローポリの部品箱: どのコース・車両からも使う形とマテリアル
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V3 = THREE.Vector3, M4 = THREE.Matrix4, Q = THREE.Quaternion, Y = new V3(0, 1, 0), one = new V3(1, 1, 1);
export const ROAD_Y = 0.06;
export const flat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o });
export const yawQ = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
// 種を決めた乱数（毎回同じ景色になる）
export const random = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const box = (w, h, d, c, x = 0, y = 0, z = 0, parent) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'number' ? flat(c) : c);
  m.position.set(x, y, z);
  parent?.add(m);
  return m;
};

// 側面のシルエットを押し出して作る（ローポリだけど車らしい形に）
export const ext = (pts, width, color, bevel = 0.03) => {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const d = Math.max(0.01, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.rotateY(-Math.PI / 2); g.translate(d / 2, 0, 0);
  return new THREE.Mesh(g, typeof color === 'number' ? flat(color) : color);
};
// 多角形を z0..z1 の範囲で切り取る
export const clipZ = (poly, z0, z1) => {
  const clip = (p, keep, zc) => {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], ia = keep(a[0]), ib = keep(b[0]);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (zc - a[0]) / (b[0] - a[0]); out.push([zc, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  };
  return clip(clip(poly, (z) => z >= z0, z0), (z) => z <= z1, z1);
};
export const beam = (a, b, t, color, parent, t2 = t) => {
  const A = new V3(...a), B = new V3(...b);
  const m = new THREE.Mesh(new THREE.BoxGeometry(t, t2, A.distanceTo(B)), typeof color === 'number' ? flat(color) : color);
  m.position.copy(A).add(B).multiplyScalar(0.5); m.lookAt(B);
  parent?.add(m); return m;
};
const lampMat = (off) => new THREE.MeshBasicMaterial({ color: off });
export const lamp = (off, w, h, d, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lampMat(off)); m.position.set(x, y, z); parent.add(m); m.userData.off = off; return m; };
export const cyl = (r, len, color, axis, x, y, z, parent, seg = 10) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), typeof color === 'number' ? flat(color) : color);
  if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z); parent?.add(m); return m;
};
const TIRE = flat(0x1b1c20), RIM = flat(0xc9ced6), DARKM = flat(0x24262c);
export function wheel(r, w, parent, x, y, z, o = {}) {
  const steerG = new THREE.Group(); steerG.position.set(x, y, z);
  const pivot = new THREE.Group(); steerG.add(pivot);
  const offs = o.dual ? [-w * 0.55, w * 0.55] : [0];
  for (const dx of offs) {
    cyl(r, w, TIRE, 'x', dx, 0, 0, pivot, 14);
    cyl(r * 0.62, w + 0.02, RIM, 'x', dx, 0, 0, pivot, 10);
    cyl(r * 0.2, w + 0.05, DARKM, 'x', dx, 0, 0, pivot, 6);
  }
  if (o.spokes) for (let i = 0; i < 5; i++) { const s = box(0.03, r * 1.15, 0.03, 0x2b2d33, 0, 0, 0, pivot); s.rotation.x = (i / 5) * Math.PI; }
  parent.add(steerG);
  return { steerG, pivot, front: !!o.front };
}

// まとめて置く（インスタンス）。list: [{p:[x,y,z], yaw, s:[x,y,z], c}]
export function scatter(geo, mat, list, parent) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, list.length), m = new M4(), q = new Q(), col = new THREE.Color(), e = new THREE.Euler();
  list.forEach((o, i) => {
    q.setFromEuler(e.set(o.pitch || 0, o.yaw || 0, 0, 'YXZ'));
    m.compose(new V3(...o.p), q, o.s ? new V3(...o.s) : one); im.setMatrixAt(i, m);
    if (o.c != null) im.setColorAt(i, col.setHex(o.c));
  });
  im.frustumCulled = false; parent?.add(im); return im;
}

// 同じグループの単色メッシュを1枚にまとめて、描画の回数を減らす。keep に入れたものは残す
const BAKED = flat(0xffffff, { vertexColors: true });
export function bake(group, keep = new Set()) {
  const groups = []; group.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const ms = g.children.filter((o) => o.isMesh && !o.isInstancedMesh && !o.children.length && !keep.has(o) && o.material.isMeshLambertMaterial && !o.material.map && o.material.side === THREE.FrontSide && !o.material.transparent);
    if (ms.length < 2) continue;
    const geos = ms.map((o) => {
      o.updateMatrix();
      let geo = o.geometry.clone(); if (geo.index) geo = geo.toNonIndexed();
      for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal') geo.deleteAttribute(n);
      geo.applyMatrix4(o.matrix);
      const n = geo.attributes.position.count, c = new Float32Array(n * 3), k = o.material.color;
      for (let i = 0; i < n; i++) { c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return geo;
    });
    ms.forEach((o) => { g.remove(o); o.geometry.dispose(); });
    g.add(new THREE.Mesh(mergeGeometries(geos), BAKED));
  }
  return group;
}

// 青い案内看板（地上の看板 + 真上視点用のラベル）
export function signboard(text, bg = '#1d5fc4') {
  const c = document.createElement('canvas'); c.width = 320; c.height = 110;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 320, 110); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(7, 7, 306, 96);
  g.fillStyle = '#fff'; let fs = 60; g.font = `bold ${fs}px sans-serif`;
  while (g.measureText(text).width > 280) g.font = `bold ${(fs -= 4)}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 160, 58);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: tex });
  for (const r of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.1), mat); p.position.y = 2.4; p.position.z = r ? -0.06 : 0.06; p.rotation.y = r; grp.add(p); }
  box(0.1, 2.4, 0.1, 0x888888, -1.2, 1.2, 0, grp); box(0.1, 2.4, 0.1, 0x888888, 1.2, 1.2, 0, grp);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.scale.set(11, 3.8, 1); sprite.renderOrder = 10; sprite.visible = false;
  return { grp, sprite };
}

// 雲
export function addClouds(scene, rnd, spread = [400, 300], y = 70) {
  const clouds = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(8 + rnd() * 6, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    c.scale.set(1.6, 1.0, 1.2); c.position.set((rnd() - 0.5) * spread[0], y + rnd() * 20, (rnd() - 0.5) * spread[1]); scene.add(c); clouds.push(c);
  }
  return clouds;
}
