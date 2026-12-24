// 物語の場面の人物: 正面から見た 3D。左に店長、右に話し相手。背景は透けて、後ろの通りが見える
import { THREE, mkPerson, setMood } from './scene3d.js';
import { CAST } from './people.js';

const VIEW = 1.78, BOTTOM = -0.62; // 画面の縦に入る長さと、下の端（ひざの上）
export function createTalk(canvas, cast) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(14, 1, 1, 30);
  const hemi = new THREE.HemisphereLight(0xfff4e0, 0x8a6a50, 1.7), sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-3, 5, 6); scene.add(hemi, sun);
  const all = new Map(); // だれ → 立っている人
  let half = 1, t = 0;
  function get(who, side) {
    let p = all.get(who);
    if (!p) { p = { P: mkPerson(CAST[who].look), side, a: 0, lit: 1, talk: 0, seed: all.size * 1.7, mood: 'ok' }; p.P.calm = true; p.P.g.position.y = CAST[who].look.kid ? 0.06 : 0; scene.add(p.P.g); all.set(who, p); }
    return p;
  }
  for (const w of cast) get(w, w === 'me' ? -1 : 1); // この場面に出る人を、先に読み込んでおく
  // now: [{ who, side: -1 | 1, mood, lit }]、talking: いま文字が出ている途中か
  function draw(now, talking, dt) {
    t += dt; renderer.clear();
    for (const c of now) Object.assign(get(c.who, c.side), { mood: c.mood, on: c.lit });
    for (const [who, p] of all) {
      const here = now.some((c) => c.who === who), { P } = p, k = 1 - Math.exp(-dt * 9);
      p.a = Math.max(0, Math.min(1, p.a + (here ? dt / 0.5 : -dt / 0.3)));
      P.g.visible = p.a > 0; if (!P.g.visible) continue;
      p.lit += ((here && p.on ? 1 : 0) - p.lit) * k; p.talk += ((here && p.on && talking ? 1 : 0) - p.talk) * k;
      const e = 1 - (1 - p.a) ** 2, x = Math.min(0.52, half * 0.5);
      P.g.position.x = p.side * (x + (1 - e) * (half + 0.5)); P.g.position.z = p.lit * 0.25;
      P.g.rotation.y = -p.side * (0.34 + (1 - e) * 0.7); // 相手のほうを少し向く
      P.step = p.a < 1 ? t * 11 : null;
      setMood(P, p.mood, t, p.seed);
      // 話しているあいだ: 口が動いて、うなずき、手が少し出る
      P.mouth.scale.y *= 1 + p.talk * 0.9 * Math.sin(t * 17); P.head.rotation.x += p.talk * Math.sin(t * 5.5) * 0.045;
      if (P.bones) P.bones[p.side < 0 ? 'armL' : 'armR'].rotation.x -= p.talk * (0.45 + Math.sin(t * 4) * 0.12);
    }
    // 話していない人は暗く。明かりを変えて、1人ずつ描く
    const ps = [...all.values()].filter((p) => p.P.g.visible).sort((a, b) => a.lit - b.lit);
    for (const p of ps) { for (const q of ps) q.P.g.visible = q === p; const l = 0.5 + p.lit * 0.5; hemi.intensity = 1.7 * l; sun.intensity = 1.6 * l; renderer.render(scene, cam); }
    for (const p of ps) p.P.g.visible = true;
  }
  function resize(w, h) {
    if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; half = (VIEW * cam.aspect) / 2;
    const d = VIEW / 2 / Math.tan((cam.fov * Math.PI) / 360), y = BOTTOM + VIEW / 2; cam.position.set(0, y + 0.25, d); cam.lookAt(0, y, 0); cam.updateProjectionMatrix();
  }
  return { draw, resize, destroy: () => { renderer.dispose(); renderer.forceContextLoss?.(); } };
}
