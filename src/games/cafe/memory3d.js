// 思い出の場面（Roll.svelte）: 店の中で、受け渡し台のむこうに、その日のお客さんが立っている。台の上は、その日の品
// 花屋の特注は、お客さんと花束を gift3d.js が前に重ねて見せるので、ここは部屋だけ
import { THREE, mkRenderer, mkPerson, setMood, mkCup, rbox, toon } from './scene3d.js';
import { mkItem, stem } from './shop3d.js';
import { flock, petalGeo } from './gift3d.js';
import { buildRoom } from './rooms.js';
import { DEFS } from './story.js';
import { openMin, closeMin } from './shops/core.js';
import { CAST } from './people.js';

const PRE = { bakery: 'bread:', grill: 'dish:' };
const TOP = -0.1, FEET = -1.1; // 台の上 / 床
const OWNER = { cafe: 'me', bakery: 'koharu', flower: 'midori', grill: 'goro', book: 'shiori' }; // 店の1日の思い出に立つ人
const PARTY = ['first', 'n100', 'hot', 'fit', 'best', 'sold']; // 花びらが舞う思い出
export const isGift = (m) => !!m.B;
const itemsOf = (m) => (m.shop === 'cafe' ? (m.want || ['hot']).map(mkCup)
  : m.shop === 'flower' ? (m.want || ['haru', 'genki']).map((k) => mkItem(DEFS.flower.menu[k].mix ? 'bouq:' + DEFS.flower.menu[k].mix.join('.') : 'stems:' + [k, k, k].join('.')))
    : m.shop === 'book' ? (m.got || [6]).map((i) => mkItem('book:' + i)) : (m.want || (m.shop === 'grill' ? ['hamb'] : ['shoku', 'anpan'])).map((k) => mkItem(PRE[m.shop] + k)));

export function createMemory(canvas) {
  const r = mkRenderer(canvas, { alpha: false }), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  let cur = null, t = 0, aspect = 1;
  const rooms = new Map(); // 店 → 部屋。同じ店の思い出が続くので、使いまわす
  function roomOf(m, deco) {
    let R = rooms.get(m.shop); if (R) return R;
    const D = DEFS[m.shop], sc = new THREE.Scene(); sc.background = new THREE.Color(D?.wall ?? 0xf3e1c6);
    sc.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6a50, 1.7)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-3, 5, 6); sc.add(sun);
    const room = buildRoom(sc, m.shop, D ? { bread: (k) => mkItem('bread:' + k), stem, color: D.color } : {}); room.level(deco);
    const top = rbox(9, 0.1, 1.1, 0.04, 0xb07a4f), front = rbox(9, 1.2, 1, 0.04, 0x7a4f33); top.position.set(0, TOP - 0.05, 0.3); front.position.set(0, TOP - 0.7, 0.3); sc.add(top, front);
    const petals = flock(sc, petalGeo(), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 40, [0xffb7cd, 0xffe08a, 0xffffff, 0xffc79a]);
    rooms.set(m.shop, (R = { sc, room, petals })); return R;
  }
  function show(m, deco = 0) {
    if (cur?.stage) cur.R.sc.remove(cur.stage);
    const R = roomOf(m, deco), stage = new THREE.Group(); let P = null;
    if (!isGift(m)) {
      P = mkPerson(m.look || CAST[OWNER[m.shop]].look); P.calm = true; P.g.scale.setScalar(1.25); P.g.position.set(0, FEET + 0.92 * 1.25, -0.75); stage.add(P.g);
      const l = itemsOf(m).slice(0, 6), w = Math.min(0.62, 1.7 / l.length);
      l.forEach((g, i) => { g.position.set((i - (l.length - 1) / 2) * w, TOP, 0.35); g.scale.multiplyScalar(m.shop === 'cafe' ? 1.25 : 1); stage.add(g); });
    }
    R.sc.add(stage); const S = { id: m.shop };
    R.room.tick(m.clock == null ? 0.8 : Math.max(0, (m.clock - openMin(S)) / (closeMin(S) - openMin(S))));
    cur = { m, R, stage, P, t: 0, party: m.ks.some((k) => PARTY.includes(k)) };
  }
  function render(dt) {
    if (!cur) return;
    t += dt; cur.t += dt; const { P, R } = cur, k = 1 - Math.exp(-cur.t * 0.35);
    if (P) {
      const got = cur.t > 1.1, hop = got && cur.t < 2.6 ? Math.abs(Math.sin((cur.t - 1.1) * 6.2)) * 0.05 : 0;
      setMood(P, got ? 'happy' : 'ok', t, 1.3); P.g.position.y = FEET + 0.92 * 1.25 + hop;
    }
    R.petals(cur.party && P ? (o, i) => { const l = (cur.t * (0.1 + (i % 7) * 0.012) + i * 0.137) % 1, a = Math.min(1, cur.t); o.position.set(((i * 0.618) % 1 - 0.5) * 4 + Math.sin(cur.t + i) * 0.12, 2.5 - l * 3.4, -3.2 + (i % 5) * 0.4); o.rotation.set(cur.t * 1.6 + i, cur.t + i, i); o.scale.setScalar(a * 1.3); } : null);
    // ゆっくり近づく。せまい画面でも、人と台の品が入る距離にする
    const w = 1 / Math.tan((cam.fov * Math.PI) / 360), H = Math.max(2.5, 2.05 / aspect), d = (H / 2) * w * (1.06 - 0.1 * k);
    cam.position.set(0.25 - 0.4 * k, 0.75, d - 0.4); cam.lookAt(0, 0.42 - (H - 2.5) * 0.16, -0.4); r.render(R.sc, cam);
  }
  return {
    show, render,
    resize(w, h) { if (!w || !h) return; r.setSize(w, h, false); aspect = w / h; cam.aspect = aspect; cam.updateProjectionMatrix(); },
    destroy() { r.dispose(); r.forceContextLoss?.(); },
  };
}
