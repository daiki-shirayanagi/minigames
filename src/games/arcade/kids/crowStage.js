// カラスのカーくんの3D: 夕やけの木の枝。坂を転がるメダルを、くちばしでつかんで宝箱へ運ぶ
import { createStage, model, ball, cone, rod, clamp, smooth, rnd, TAU } from '../stage3d.js';
import { CHESTS, RAIL, CARRY } from './crow.js';
import { canvasTex } from '../../medal/theme.js';

const CR = 0.46, PICK = { x: RAIL[1][0], y: RAIL[1][1] + CR };      // メダルの半径 / くちばしがつかむ所
const PERCH = [2.2, 4.25, -0.35];                                   // カーくんの足元
const CHEST_Y = -2.6, chestX = (i) => (i - (CHESTS.length - 1) / 2) * 1.95;

export function createCrowStage(canvas, S) {
  const K = createStage(canvas, {
    sky: ['#6a4a8f', '#d9786a', '#f2b56a'], fog: '#d98a6a', sun: '#ffd9a8', hemi: ['#ffd8c8', '#5a4a6a'],
    fit: { y: 1.5, z: 0, w: 5.5, h: 6.6, tilt: 0.16 },
    vendor: { trim: '#ffe07a', ruby: '#ff6a3f', dome: '#8f6fe0', carpet: ['#7a4a2a', '#c27a3f', '#5a3420', '#ffe0a0'], wall: ['#4a2f5a', '#7a4f8f', '#ffcf8a'] },
  });
  const { THREE, scene, add, paint } = K;
  // 夕日、丘、地面
  const sunM = new THREE.Mesh(new THREE.CircleGeometry(5.4, 64), new THREE.MeshBasicMaterial({ color: '#ffe2a0', fog: false })); sunM.position.set(-5.5, 4.2, -34); scene.add(sunM);
  const hill = (x, y, z, r, c) => { const m = add(ball(r, 40, 24), new THREE.MeshStandardMaterial({ color: c, roughness: 1 }), scene, x, y, z); m.castShadow = false; };
  hill(-13, -13, -26, 15, '#8a5a78'); hill(12, -15, -24, 17, '#7a4f72'); hill(0, -21, -14, 18, '#6a6a4a');
  add(new THREE.PlaneGeometry(80, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7f8a4a', roughness: 1 }), scene, 0, CHEST_Y - 0.62, -4);

  // ---------- 木と、メダルの坂 ----------
  const bark = '#7a5236', leaf = ['#e08a3a', '#d9662f', '#e8a83f'];
  add(model([
    [rod(0.75, 1.15, 14, 20), bark, 5.9, 3, -1.7], [rod(0.28, 0.42, 6.4, 14), bark, 3.2, 4.02, -0.55, [1, 1, 1], [0, 0, Math.PI / 2 - 0.05]],
    ...Array.from({ length: 22 }, () => [ball(rnd(0.8, 1.5), 16, 12), leaf[Math.floor(rnd(0, 3))], rnd(2.6, 8), rnd(8.6, 11.5), rnd(-3.6, -1)]),
  ]), paint);
  const plank = (a, b, color) => { const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); return [new THREE.BoxGeometry(len + 0.1, 0.2, 0.7), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.1, 0, [1, 1, 1], [0, 0, Math.atan2(dy, dx)]]; };
  add(model([plank(RAIL[0], RAIL[1], '#d9a05a'), plank(RAIL[1], RAIL[2], '#d9a05a'), ...[RAIL[0], [-2.2, 3.28], RAIL[1], [2.2, 1.42]].map(([x, y]) => [rod(0.12, 0.15, y - CHEST_Y + 0.5, 12), '#a86f3a', x, (y + CHEST_Y - 0.6) / 2 - 0.1, -0.5])]), paint);
  // つかむ所の目じるし
  const spot = add(new THREE.TorusGeometry(0.66, 0.06, 10, 44), new THREE.MeshBasicMaterial({ color: '#fff6c0' }), scene, PICK.x, PICK.y, 0.05); spot.castShadow = false;
  add(model([[new THREE.BoxGeometry(1.2, 1.2, 0.9), '#c2543a', RAIL[0][0] - 0.25, RAIL[0][1] + 0.7, 0], [new THREE.BoxGeometry(1.4, 0.2, 1.1), '#ffcf5a', RAIL[0][0] - 0.25, RAIL[0][1] + 1.35, 0]]), paint);

  // ---------- 宝箱 ----------
  const chests = CHESTS.map((c, i) => {
    const g = new THREE.Group(); g.position.set(chestX(i), CHEST_Y, 0.7); scene.add(g);
    const hex = ['#9a6a42', '#5f9ad0', '#5cb86a', '#b06fe0', '#ffbf33'][i];
    add(model([[new THREE.BoxGeometry(1.55, 0.85, 1.0), hex, 0, -0.18, 0], [new THREE.BoxGeometry(1.62, 0.12, 1.07), '#ffe08a', 0, 0.2, 0], [new THREE.BoxGeometry(0.14, 0.86, 1.05), '#ffe08a', -0.6, -0.18, 0], [new THREE.BoxGeometry(0.14, 0.86, 1.05), '#ffe08a', 0.6, -0.18, 0]]), paint, g);
    const lid = new THREE.Group(); lid.position.set(0, 0.26, -0.5); g.add(lid);
    add(model([[new THREE.CylinderGeometry(0.5, 0.5, 1.55, 28, 1, false, 0, Math.PI), hex, 0, 0, 0.5, [1, 1, 1], [0, 0, Math.PI / 2]], ...[-0.6, 0.6].map((x) => [new THREE.CylinderGeometry(0.53, 0.53, 0.14, 28, 1, false, 0, Math.PI), '#ffe08a', x, 0, 0.5, [1, 1, 1], [0, 0, Math.PI / 2]])]), paint, lid);
    const tag = new THREE.Mesh(new THREE.CircleGeometry(0.36, 32), new THREE.MeshBasicMaterial({ map: canvasTex(128, (q, s) => { q.fillStyle = '#fff6df'; q.fillRect(0, 0, s, s); q.fillStyle = '#5a2a14'; q.font = '900 84px system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(c.n, s / 2, s / 2 + 5); }) }));
    tag.position.set(0, -0.16, 0.53); g.add(tag);
    return { g, lid, open: 0, glow: 0 };
  });
  const light = new THREE.PointLight('#ffd97a', 0, 6, 1.5); scene.add(light);

  // ---------- カーくん ----------
  const crow = new THREE.Group(); scene.add(crow); crow.rotation.order = 'YXZ';
  const ink = '#2f3150', lit = '#474b78';
  const body = new THREE.Group(); crow.add(body);
  add(model([
    [ball(0.95), ink, 0.15, 0.95, 0, [1.15, 1, 0.92], [0, 0, 0.5]], [ball(0.7), lit, -0.3, 0.85, 0.12, [0.8, 1, 0.85]],
    [new THREE.BoxGeometry(1.35, 0.14, 0.75), ink, 1.45, 0.5, 0, [1, 1, 1], [0, 0, -0.5]], [new THREE.BoxGeometry(1.1, 0.12, 0.5), lit, 1.5, 0.66, 0, [1, 1, 1], [0, 0, -0.3]],
    [new THREE.TorusGeometry(0.52, 0.17, 12, 28), '#e8433f', -0.42, 1.62, 0, [1, 1, 1], [Math.PI / 2, 0.45, 0]], [new THREE.BoxGeometry(0.34, 0.75, 0.12), '#e8433f', -0.45, 1.2, 0.62, [1, 1, 1], [0, 0, -0.15]],
  ]), paint, body);
  const legs = add(model([-1, 1].flatMap((s) => [[rod(0.06, 0.06, 0.5, 10), '#f2a03a', 0.1, 0.12, s * 0.28], [ball(0.17, 12, 8), '#f2a03a', 0, -0.08, s * 0.28, [1.5, 0.4, 0.9]]])), paint, crow);
  const wings = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(0.1, 1.3, s * 0.72); body.add(g); add(model([[ball(0.8, 24, 16), lit, 0.35, -0.35, s * 0.06, [1.05, 0.72, 0.2], [0, 0, -0.5]], [ball(0.5, 20, 12), ink, 0.85, -0.7, s * 0.04, [1.1, 0.5, 0.2], [0, 0, -0.6]]]), paint, g); return g; });
  const head = new THREE.Group(); head.position.set(-0.55, 1.95, 0); body.add(head);
  add(model([[ball(0.68), ink, 0, 0.18, 0], ...[-1, 1].flatMap((s) => [[ball(0.25), '#ffffff', -0.3, 0.34, s * 0.45, [0.9, 1.1, 0.75]], [ball(0.13, 14, 10), '#14162a', -0.42, 0.34, s * 0.6], [ball(0.045, 8, 6), '#ffffff', -0.46, 0.4, s * 0.7], [ball(0.13, 12, 8), '#ff8f7a', -0.32, 0.02, s * 0.52, [1, 0.7, 0.4]]]), [cone(0.1, 0.42, 10), ink, 0.02, 0.94, 0, [1, 1, 1], [0, 0, -0.35]], [cone(0.09, 0.36, 10), ink, 0.2, 0.88, 0, [1, 1, 1], [0, 0, -0.75]]]), paint, head);
  // くちばし。先が PICK に届く長さ
  const beak = [1, -1].map((s) => { const g = new THREE.Group(); g.position.set(-0.5, 0.12, 0); head.add(g); add(model([[cone(0.27, 1.15, 20), s > 0 ? '#ffb53a' : '#f2952a', -0.55, s * 0.07, 0, [s > 0 ? 0.75 : 0.5, 1, 0.95], [0, 0, Math.PI / 2]]]), paint, g); return g; });
  const TIP = new THREE.Vector3(-1.45, 0.02, 0);
  const held = K.coin(CR); held.visible = false;

  const roll = K.coin(CR); roll.visible = false;
  let gape = 0.5, snap = 0, flap = 0, caw = 0, lost = null, joy = 0, from = new THREE.Vector3();
  const tip = new THREE.Vector3(), home = new THREE.Vector3(...PERCH), at = new THREE.Vector3();
  const on = {
    drop() { roll.visible = true; lost = null; },
    caw() { caw = 0.32; }, snap() { snap = 0.26; },
    catch() { snap = 0.26; roll.visible = false; held.visible = true; K.burst(PICK.x, PICK.y, 0.6, 40, '#fff2a0', 4, 3); },
    lost() { lost = { v: 2, y: 0, x: 0 }; },
    open({ n, chest, extra }) {
      held.visible = false; chests[chest].open = 1.4; const x = chestX(chest); light.position.set(x, CHEST_Y + 1, 1.6); joy = 1.1;
      K.burst(x, CHEST_Y + 0.6, 1, 30 + n * 14, '#ffd23f', 3 + n * 0.3, 5); if (n >= 5 || extra) K.confetti(x * 0.5, 1, 2, 110, 3);
    },
    home() {},
  };
  return Object.assign(K, {
    on,
    tick(dt, time) {
      const c = S.carry; snap = Math.max(0, snap - dt); caw = Math.max(0, caw - dt); joy = Math.max(0, joy - dt);
      let lean = 0, flying = false;
      if (!c) {
        // 「カー」で頭を上げ、パクッの直前に坂へ身を乗り出す
        const until = S.snapAt - S.t, after = S.t - S.snapAt;
        lean = until >= 0 ? smooth(1 - until / 0.34) : 1 - smooth((after - 0.14) / 0.4);
        crow.position.copy(home); from.copy(home);
        gape = snap > 0.05 || (after > 0 && after < 0.16) ? 0 : until > 0 && until < 0.4 ? 0.75 : caw ? 0.6 : 0.12;
        crow.rotation.z = lean * 0.92 - (caw ? Math.sin((caw / 0.32) * Math.PI) * 0.2 : 0); crow.rotation.y = 0;
        crow.position.x -= lean * 0.18; crow.position.y -= lean * 0.3;
      } else {
        // 宝箱の上を行ったり来たりしてから、決まった箱へ
        flying = true; gape = c.open ? 0.7 : 0;
        const k = clamp((c.t - 0.15) / (CARRY - 0.3)), wander = Math.sin(k * Math.PI * 3.1) * 3.6 * (1 - smooth((k - 0.45) / 0.5));
        const x = chestX(c.chest) * smooth(k * 1.2) + wander * smooth(k * 5), y = CHEST_Y + 1.6;
        at.set(x + 1.7, y, 1.3);
        if (c.open) at.lerp(home, smooth((c.t - CARRY - 0.25) / 0.8)).setY(at.y + Math.sin(clamp((c.t - CARRY) / 1.05) * Math.PI) * 0.8);
        else at.lerpVectors(from, at, smooth(k * 3));
        crow.rotation.y = 0; crow.rotation.z = 0.25; crow.position.copy(at);
      }
      flap = flying ? Math.sin(time * 24) : 0;
      wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.x = flying ? -s * (1.15 + flap * 0.6) : -s * (joy ? 0.7 : 0.05); });
      legs.visible = !flying; body.position.y = flying ? -flap * 0.12 : Math.sin(time * 2.4) * 0.025;
      beak[0].rotation.z += (-gape * 0.5 - beak[0].rotation.z) * Math.min(1, dt * 30); beak[1].rotation.z += (gape * 0.55 - beak[1].rotation.z) * Math.min(1, dt * 30);
      head.rotation.z = flying ? 0.1 : -lean * 0.12;
      if (held.visible) { crow.updateMatrixWorld(true); held.position.copy(head.localToWorld(tip.copy(TIP))); held.rotation.set(0, 0.3, 0); }
      // 転がるメダル
      if (S.coin) { const p = S.place(S.coin.t); roll.position.set(p.x, p.y + CR, 0.05); roll.rotation.z = -(p.x - RAIL[0][0]) / CR; }
      else if (lost) { lost.y -= 14 * dt; roll.position.x += 3.4 * dt; roll.position.y += lost.y * dt; roll.rotation.z -= dt * 7; if (roll.position.y < CHEST_Y - 1.4) { roll.visible = false; lost = null; } }
      spot.scale.setScalar(1 + Math.max(0, 1 - Math.abs(S.snapAt - S.t) / 0.5) * -0.2 + (c ? 0 : 0.1)); spot.visible = !c;
      let any = 0;
      chests.forEach((b) => { b.open = Math.max(0, b.open - dt); any = Math.max(any, b.open); b.lid.rotation.x = -smooth(b.open * 4) * 1.5; });
      light.intensity = any * 22;
      K.update(dt);
    },
  });
}
