// 動かない部品を材質ごとに1つのメッシュへまとめて、描画の呼び出し回数を減らす
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// root の中の Mesh を root 座標に焼き込んでまとめる。keep に入れた物とその子、半透明、InstancedMesh はそのまま残す
export function mergeStatic(root, keep = []) {
  const skip = new Set(keep), found = [];
  (function walk(o) {
    if (skip.has(o)) return;
    if (o.isMesh && !o.isInstancedMesh && ![].concat(o.material).some((m) => m.transparent)) found.push(o);
    o.children.forEach(walk);
  })(root);

  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), buckets = new Map();
  for (const mesh of found) {
    let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const mats = [].concat(mesh.material), groups = mats.length > 1 ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    for (const { start, count, materialIndex } of groups) {
      const part = new THREE.BufferGeometry(), end = Math.min(g.attributes.position.count, start + count);
      for (const [k, a] of Object.entries(g.attributes)) part.setAttribute(k, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, end * a.itemSize), a.itemSize));
      const mat = mats[materialIndex], key = `${mat.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
      if (!buckets.has(key)) buckets.set(key, { mat, cast: mesh.castShadow, receive: mesh.receiveShadow, parts: [] });
      buckets.get(key).parts.push(part);
    }
  }
  for (const mesh of found) {
    // 子（看板の文字など）を持つ物は、位置だけ残した入れ物に置き換える
    if (mesh.children.length) {
      const holder = new THREE.Group();
      holder.position.copy(mesh.position); holder.quaternion.copy(mesh.quaternion); holder.scale.copy(mesh.scale);
      holder.add(...mesh.children);
      mesh.parent.add(holder);
    }
    mesh.removeFromParent();
  }
  for (const { mat, cast, receive, parts } of buckets.values()) {
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.castShadow = cast; m.receiveShadow = receive;
    root.add(m);
  }
}
