// 極寒キャンプ: 描画のまとめ役（自動インスタンシング）
//
// ゲームのコードは今まで通り 1部品=1メッシュ で作って動かす。
// 毎フレーム、同じ形・同じ種類の材質のメッシュを InstancedMesh 1つに集めて描き、
// 元のメッシュはレイヤー1に移してカメラ（と影のカメラ）からは見えなくする。
// これでドローコールが「部品の数」から「形の種類の数」に減る。影もそのまま落ちる。
//
// まとめる対象: 不透明な MeshLambertMaterial / MeshBasicMaterial（テクスチャなし）。
// 色は材質ごとではなく instanceColor で持つので、色違いの材質も1つにまとまる。
// 透明・発光の点滅（emissive）・左右反転したものなどは、元のメッシュのまま描く。
import * as THREE from 'three';

const HIDE = 1; // まとめた元メッシュを置くレイヤー（カメラはレイヤー0だけ見る）

export function createBatcher(scene, camera, light) {
  const geoInfo = new WeakMap(); // geometry -> { key, geo, r, c } | null
  const canon = new Map(); // 中身のハッシュ -> 代表の geometry（同じ形を別々に作っていても1つに）
  const buckets = new Map(); // key -> { mesh, cap, n, geo, mat }
  const _f1 = new THREE.Frustum(), _f2 = new THREE.Frustum(), _pm = new THREE.Matrix4();
  const _s = new THREE.Sphere();
  let enabled = true;
  const stats = { batched: 0, buckets: 0, plain: 0 };

  function hashArr(h, a) {
    for (let i = 0; i < a.length; i++) h = Math.imul(h ^ Math.round(a[i] * 4096), 16777619) >>> 0;
    return h;
  }
  function infoOf(g) {
    let inf = geoInfo.get(g);
    if (inf !== undefined) return inf;
    const p = g.attributes.position;
    if (!p || p.isInterleavedBufferAttribute || g.morphAttributes.position) inf = null;
    else {
      let h = hashArr(2166136261, p.array);
      const col = g.attributes.color, nor = g.attributes.normal;
      if (col) h = hashArr(h, col.array);
      if (nor) h = hashArr(h, nor.array);
      if (g.index) h = hashArr(h, g.index.array);
      const k = `${p.count}/${g.index ? g.index.count : '-'}/${col ? 'c' : ''}${nor ? 'n' : ''}/${h.toString(36)}`;
      let geo = canon.get(k);
      if (!geo) { geo = g; canon.set(k, g); }
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      inf = { key: k, geo, r: geo.boundingSphere.radius, c: geo.boundingSphere.center };
    }
    geoInfo.set(g, inf);
    return inf;
  }
  function matKey(m) {
    if (!m || !(m.isMeshLambertMaterial || m.isMeshBasicMaterial) || m.transparent || m.map || m.alphaMap || m.alphaTest > 0 || m.wireframe || !m.visible) return null;
    const base = `${m.vertexColors ? 'v' : ''}${m.side}${m.fog ? '' : 'n'}`;
    if (m.isMeshBasicMaterial) return 'B' + base;
    const e = m.emissive;
    return `L${m.flatShading ? 'f' : ''}${base}${e.r},${e.g},${e.b}`;
  }
  function bucketFor(key, geo, m, cast, recv, need) {
    let b = buckets.get(key);
    if (b && b.cap >= need) return b;
    const cap = Math.max(16, b ? b.cap * 2 : 32, need);
    const mat = b ? b.mat : m.isMeshBasicMaterial
      ? new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: m.vertexColors, side: m.side, fog: m.fog })
      : new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: m.flatShading, vertexColors: m.vertexColors, side: m.side, fog: m.fog, emissive: m.emissive.clone() });
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; // 1つずつ自前で間引く
    mesh.castShadow = cast; mesh.receiveShadow = recv;
    mesh.userData.__batch = true;
    mesh.count = 0;
    if (b) { scene.remove(b.mesh); b.mesh.dispose(); }
    scene.add(mesh);
    b = { mesh, cap, n: 0, geo, mat };
    buckets.set(key, b);
    return b;
  }

  // 今フレームのまとめ（scene.updateMatrixWorld() の後に呼ぶ）
  const pending = new Map(); // key -> [mesh...]
  function update() {
    for (const b of buckets.values()) b.n = 0;
    for (const arr of pending.values()) arr.length = 0;
    stats.batched = 0; stats.plain = 0;
    if (enabled) {
      camera.updateMatrixWorld();
      _f1.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      light.shadow.updateMatrices(light);
      _f2.copy(light.shadow.getFrustum());
    }
    scene.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      const inf = infoOf(o.geometry);
      const mk = inf && enabled ? matKey(o.material) : null;
      if (mk === null || o.renderOrder !== 0 || o.matrixWorld.determinant() < 0) {
        if (o.layers.mask !== 1) o.layers.set(0);
        stats.plain++;
        return;
      }
      if (o.layers.mask !== 1 << HIDE) o.layers.set(HIDE);
      // 画面にも影にも入らないものは描かない
      _s.center.copy(inf.c).applyMatrix4(o.matrixWorld);
      _s.radius = inf.r * o.matrixWorld.getMaxScaleOnAxis();
      if (!(_f1.intersectsSphere(_s) || (o.castShadow && _f2.intersectsSphere(_s)))) return;
      const key = `${inf.key}|${mk}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
      let arr = pending.get(key);
      if (!arr) pending.set(key, (arr = []));
      arr.push(o);
    });
    for (const [key, arr] of pending) {
      if (!arr.length) continue;
      const o0 = arr[0];
      const b = bucketFor(key, infoOf(o0.geometry).geo, o0.material, o0.castShadow, o0.receiveShadow, arr.length);
      for (let i = 0; i < arr.length; i++) {
        b.mesh.setMatrixAt(i, arr[i].matrixWorld);
        b.mesh.setColorAt(i, arr[i].material.color);
      }
      b.n = arr.length;
      stats.batched += arr.length;
    }
    let nb = 0;
    for (const b of buckets.values()) {
      if (b.mesh.count !== b.n) b.mesh.count = b.n;
      b.mesh.visible = b.n > 0; // 空のまとめは描かない（0個でも描画命令が出てしまう）
      if (b.n) { b.mesh.instanceMatrix.needsUpdate = true; b.mesh.instanceColor.needsUpdate = true; nb++; }
    }
    stats.buckets = nb;
  }

  return {
    update,
    stats,
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; },
    dispose() {
      for (const b of buckets.values()) { scene.remove(b.mesh); b.mesh.dispose(); b.mat.dispose(); }
      buckets.clear();
    },
  };
}
