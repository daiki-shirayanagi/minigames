// 極寒キャンプ: 自動プレイの「プレイヤー役」。ページに読み込んで window.__frostBot(engine) で作る。
// クエストの目的地（ゲームの矢印と同じ target()）を追いかけ、建設マスには資材置き場から材料を運び、
// 足りない資材は自分で集める。寒さ・ハートが減ったら暖かい所へ戻る。村にいるときは余った資材で建物や装備を上げる。
// tools/frost-playthrough.mjs から使う。
window.__frostBot = (e) => {
  const d = e.debug, B = d.bot, S = d.S, P = d.player;
  const TYPES = ['wood', 'coal', 'meat', 'iron', 'crystal', 'obsidian', 'gear', 'star'];
  const NODE_OF = { wood: ['wood'], coal: ['coal'], meat: ['fish'], iron: ['iron'], crystal: ['crystal'], obsidian: ['obsidian'], gear: ['scrap'], star: ['star'] };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const st = {
    t: 0, mode: '', goal: null, best: 1e9, noProg: 0, side: 0, sideT: 0, warps: [], block: {}, blockQ: {}, warmUntil: false,
    decT: 0, lastQ: S.q, qStart: 0, qTimes: [], rate: 1, lastWarm: P.warmth, faints: 0, sideBuilt: [], fetch: null, act: '',
  };
  const fuelRes = { wood: 40, coal: 25 };
  const isNight = () => S.time > 100 && S.time < 146;
  // 歩く: 峠・裂け目を経由して、まっすぐ行けない所は横へよける。長く進めなければ「ワープ」して記録（自動プレイの経路の弱さで、ゲームの不具合とは限らない）
  function steer(tx, tz, stop = 0.35, dt) {
    const dd = Math.hypot(tx - P.x, tz - P.z);
    if (dd <= stop) { e.setJoy(0, 0); st.noProg = 0; st.best = 1e9; return true; }
    const key = Math.round(tx) + ',' + Math.round(tz);
    if (st.goalKey !== key) { st.goalKey = key; st.best = dd; st.noProg = 0; }
    if (dd < st.best - 0.4) { st.best = dd; st.noProg = 0; } else st.noProg += dt;
    let w = null;
    try { w = B.nav(tx, tz); } catch {}
    const gx = w ? w.x : tx, gz = w ? w.z : tz;
    let dx = gx - P.x, dz = gz - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (st.noProg > 2.5 && st.sideT <= 0) { st.side = st.side === 1 ? -1 : 1; st.sideT = 1.2 + Math.random(); }
    if (st.sideT > 0) {
      st.sideT -= dt;
      const a = 1.2 * st.side, c = Math.cos(a), s = Math.sin(a);
      [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    }
    if (st.noProg > 45) {
      st.warps.push({ q: S.q, from: [Math.round(P.x), Math.round(P.z)], to: [Math.round(tx), Math.round(tz)], act: st.act });
      P.x = tx; P.z = tz; d.pushOut(P); st.noProg = 0; st.best = 1e9;
    }
    e.setJoy(dx, dz);
    return false;
  }
  // 暖かい所（かまど・ストーブ・キャンプ・のろし台・名所・温泉）
  function warmSpots() {
    const L = [];
    if (B.lit()) L.push({ x: 0, z: 3.5, r: B.heatR() });
    for (const p of B.warmPads) { const r = B.warmR(p); if (r) L.push({ x: p.x, z: p.z + (p.kind === 'outpost' ? 2 : 0), r }); }
    return L;
  }
  function nearestWarm() {
    let best = { x: 0, z: 3.5 }, bd = 1e9;
    for (const w of warmSpots()) { const dd = Math.max(0, dist(w, P) - w.r * 0.6); if (dd < bd) { bd = dd; best = { x: w.x + (P.x - w.x) * 0, z: w.z }; best.d = dd; } }
    return best;
  }
  const speed = () => 5.6 * (P.spK || 1);
  const carried = (t) => P.carrier.count(t);
  // 建設: あと何が要るか
  function needs(p) {
    const c = B.padCost(p); if (!c) return null;
    const o = {};
    for (const t of TYPES) { const n = B.need(p, t); if (n > 0) o[t] = n; }
    return o;
  }
  // 行ける場所か（峠・裂け目がひらいているか）
  const reach = (x, z) => {
    if (Math.hypot(x, z) < 49) return true;
    const rg = B.regAt(x, z);
    if (rg) return B.regOpen(rg);
    return B.anyPass();
  };
  const nodeFor = (t) => {
    let best = null, bd = 1e9;
    for (const n of d.nodes) {
      if (!NODE_OF[t].includes(n.type) || n.amt <= 0 || !reach(n.x, n.z)) continue;
      const dd = dist(n, P); if (dd < bd) { bd = dd; best = n; }
    }
    return best;
  };
  const pileStand = (t) => ({ x: B.PILE[t].x, z: B.PILE[t].z });
  const reserveOf = () => {
    const r = { ...fuelRes };
    const p = questPad();
    if (p) { const n = needs(p) || {}; for (const t in n) r[t] = (r[t] || 0) + n[t]; }
    return r;
  };
  let qpCache = null;
  function questPad() {
    const q = d.quests[S.q]; if (!q) return null;
    let tg = null; try { tg = q.target(); } catch {}
    if (!tg || tg.amt != null) return null;
    for (const p of d.pads) {
      if (!d.padActive(p.id)) continue;
      const pp = B.padPos(p);
      if (Math.abs(pp.x - tg.x) < 0.3 && Math.abs(pp.z - tg.z) < 0.3) return p;
    }
    return null;
  }
  // 村にいるときに上げる物（上から順に）。かまどはクエストに合わせて上げる
  const SIDE_KIND = ['stoker', 'lumber', 'mine', 'hunter', 'tent', 'lodge', 'manor', 'ironmine', 'cart', 'quarry', 'obsmine', 'gearworks', 'starhut', 'vtool', 'kennel', 'tower', 'watch', 'heater', 'deco'];
  const UP_ORDER = ['coat', 'axe', 'boots', 'armor'];
  function sidePad() {
    if (!S.built.pile) return null;
    const res = reserveOf();
    const ok = (p) => {
      if (!d.padActive(p.id)) return false;
      // 飾りのマスは、置く物を3つから選んでから（ボットはその日の日付で選ぶ）
      if (p.kind === 'deco' && !S.decoPick?.[p.id]) e.pickDeco(p.id, p.slot.opts[S.day % p.slot.opts.length]);
      const n = needs(p); if (!n) return false;
      for (const t in n) if ((S.stock[t] || 0) + carried(t) - (res[t] || 0) < n[t]) return false;
      return true;
    };
    const cands = [];
    for (const p of d.pads) {
      if (p.kind === 'up') { if (ok(p)) cands.push([10 + UP_ORDER.indexOf(p.up) * 0.1 + (S.built[p.id] || 0) * 0.5, p]); continue; }
      const k = SIDE_KIND.indexOf(p.kind);
      if (k < 0) continue;
      // 遠くの建物（地方の中）は、その地方にいるときかクエストのとき
      if (Math.hypot(p.x, p.z) > 49 && dist(p, P) > 25 && p.kind !== 'ironmine' && p.kind !== 'cart') continue; // 鉄の働き場は遠くても建てに行く
      if (p.kind === 'manor' && B.freeBeds() > 12) continue;
      if (ok(p)) cands.push([k + (S.built[p.id] || 0) * 0.5, p]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    return cands[0]?.[1] || null;
  }
  // 建てる: 背負っていれば台へ、なければ資材置き場で拾う、置き場にも無ければ自分で集める
  function build(p, dt, blockKey) {
    const n = needs(p) || {};
    const short = TYPES.filter((t) => n[t] > carried(t));
    if (!short.length) { st.act = 'pay ' + p.id; steer(B.padPos(p).x, B.padPos(p).z, 0.5, dt); return; }
    // 置き場から取れる物
    const fromPile = short.find((t) => S.built.pile && S.stock[t] >= n[t] - carried(t));
    if (fromPile) {
      const ps = pileStand(fromPile);
      st.act = 'fetch ' + fromPile + ' for ' + p.id;
      if (P.dump) { e.setJoy(0, 0); return; }
      if (dist(P, ps) < 0.5) P.noPick = false;
      steer(ps.x, ps.z, 0.3, dt);
      return;
    }
    // 足りない: 自分で集める（置き場の分と合わせて足りるまで）
    const t = short[0];
    if (blockKey) { st.block[t] = (st.block[t] || 0) + dt; const k = S.q + ':' + t; st.blockQ[k] = (st.blockQ[k] || 0) + dt; }
    const nd = nodeFor(t);
    if (S.built.pile && (S.stock[t] || 0) + carried(t) >= n[t]) { const ps = pileStand(t); steer(ps.x, ps.z, 0.3, dt); return; }
    if (nd && !(t === 'star' && !isNight())) { st.act = 'gather ' + t + ' for ' + p.id; steer(nd.x, nd.z, 0.2, dt); return; }
    // 集められない（肉で魚の穴が無い等）: 村で待つ
    st.act = 'wait ' + t + ' for ' + p.id;
    steer(0, 6, 1.5, dt);
  }
  // 今の建設に要らない背負い物の数
  function extra() {
    const n = (st.sideP && d.padActive(st.sideP.id) && needs(st.sideP)) || {};
    let x = 0; for (const t of TYPES) x += Math.max(0, carried(t) - (n[t] || 0));
    return x;
  }
  function tick(dt) {
    st.t += dt;
    if (S.q !== st.lastQ) { st.qTimes.push({ q: st.lastQ, t: st.t - st.qStart, day: S.day }); st.lastQ = S.q; st.qStart = st.t; }
    if (d.cine()) { e.setJoy(0, 0); return; }
    if (S.q >= d.quests.length) { e.setJoy(0, 0); return; }
    // 寒さ: 減る速さを見て、暖かい所までの道のりに間に合ううちに戻る
    const warm = B.inHeat(P.x, P.z);
    if (!warm && P.warmth < st.lastWarm) st.rate = st.rate * 0.98 + ((st.lastWarm - P.warmth) / dt) * 0.02;
    st.lastWarm = P.warmth;
    const W = nearestWarm(), eta = (W.d || 0) / speed();
    const hpLow = P.hp <= Math.max(2, B.hpMax() * 0.4);
    if (!st.warmUntil && !warm && (P.warmth < st.rate * eta * 1.5 + 12 || hpLow)) st.warmUntil = true;
    if (!st.warmUntil && warm && P.hp < B.hpMax() * 0.6) st.warmUntil = true;
    if (st.warmUntil) {
      if (warm && P.warmth >= 97 && P.hp >= B.hpMax() - 0.05) st.warmUntil = false;
      else { st.act = 'warm'; if (warm) e.setJoy(0, 0); else steer(W.x, W.z, 0.5, dt); return; }
    }
    // 仲間（第3章〜）: 村にいるときに呼ぶ。ボスのクエストでは、仲間を連れて、いまできる修行（温泉・滝・夜のかまど）を先にすませる
    st.allyT = (st.allyT || 0) - dt;
    if (S.q >= 37 && st.allyT <= 0 && Math.hypot(P.x, P.z) < 30 && d.allies().length < d.allyMax()) { st.allyT = 5; e.callAllies(); }
    if (/たおそう|修行/.test(d.quests[S.q]?.t || '') && S.q >= 37) {
      const T = d.curTrain();
      if (!d.allies().length) { st.act = 'call allies'; steer(0, 3, 2, dt); return; }
      if (T && (T.k === 'bath' || T.k === 'fall')) { const A = B.AREAS[T.k === 'bath' ? 'spring' : 'falls']; st.act = 'train ' + T.k; steer(A.x, A.z - (T.k === 'fall' ? 1.5 : 0), 1, dt); return; }
      if (T && T.k === 'fire' && isNight()) { st.act = 'train fire'; steer(0, 3, 1.5, dt); return; }
      // 修行のクエスト（第4・6・8・10章）: オオカミは近くのを狩り、いなければ暖かい輪の外で待つ。歩く修行は雪原を回る（犬ぞりでも進む）
      if (T && /修行/.test(d.quests[S.q]?.t || '') && P.hp > B.hpMax() * 0.6) {
        if (T.k === 'wolf') {
          let best = null, bd = 60;
          for (const o of d.wolves) if (!o.boss && o.kind !== 'boss') { const dd = dist(o, P); if (dd < bd) { bd = dd; best = o; } }
          st.act = 'train wolf'; const r = B.heatR() + 6;
          if (best) steer(best.x, best.z, 1.2, dt); else steer(0, r, 1.5, dt);
          return;
        }
        if (T.k === 'run') { st.act = 'train run'; st.runA = (st.runA || 0) + dt * 0.05; const r = B.heatR() + 8; steer(Math.cos(st.runA) * r, Math.sin(st.runA) * r, 2, dt); return; }
      }
    }
    // かまどの火（火夫小屋ができるまで。できてからも、火夫の補給が追いつかず残りわずかなら自分でくべる）
    if (S.everLit && S.fuel < B.maxFuel() * (S.built.stoker ? 0.12 : 0.35)) {
      st.act = 'fuel'; if (S.built.stoker) st.selfFuel = (st.selfFuel || 0) + dt;
      if (carried('wood') + carried('coal') >= 6) { steer(0, 2.4, 0.4, dt); return; }
      if (S.built.pile && S.stock.wood + S.stock.coal >= 6) { const t = S.stock.coal >= 3 ? 'coal' : 'wood'; const ps = pileStand(t); if (dist(P, ps) < 0.5) P.noPick = false; steer(ps.x, ps.z, 0.3, dt); return; }
      const nd = nodeFor('wood'); if (nd) { steer(nd.x, nd.z, 0.2, dt); return; }
    }
    // 荷降ろし: 置き場のそばで、何も建てていないなら背負った物を置く
    st.decT -= dt;
    const q = d.quests[S.q];
    let tg = null; try { tg = q.target(); } catch {}
    const qp = questPad();
    // 背負った物が多すぎたら置き場へ（村にいて、建設の途中でないとき）
    if (S.built.pile && extra() > 120 && Math.hypot(P.x, P.z) < 49 && !questPad()) {
      st.act = 'dump';
      if (P.dump) { e.setJoy(0, 0); return; }
      if (B.nearPileArea(P.x, P.z) && dist(P, { x: 5.2, z: 4.4 }) < 2) { e.dropAll(); e.setJoy(0, 0); return; }
      steer(5.2, 4.4, 0.5, dt); return;
    }
    // ついてきている生存者がいれば村へ
    if (d.people.some((o) => o.state === 'follow')) { st.act = 'bring'; steer(0, 3, 1, dt); return; }
    // 落ちている物（オオカミの肉など）を拾う
    {
      let best = null, bd = 25;
      for (const it of B.drops) { if (it.mine) continue; const dd = dist(it, P); if (dd < bd && reach(it.x, it.z)) { bd = dd; best = it; } }
      if (best) { st.act = 'pick drop'; if (!best.away) { const a = Math.atan2(P.z - best.z, P.x - best.x); steer(best.x + Math.cos(a) * 4, best.z + Math.sin(a) * 4, 0.3, dt); } else steer(best.x, best.z, 0.2, dt); return; }
    }
    // 寝床が空いていれば、近くの生存者を助ける（課題の団体はクエストで）
    if (B.freeBeds() > 0 && B.popRoom() > 0 && !d.quests[S.q]?.grp) {
      let best = null, bd = 140;
      for (const o of d.people) if (o.state === 'wild' && !o.caravan && reach(o.x, o.z) && !(o.botNear > 20) && !(o.botT > 120)) { const dd = dist(o, P); if (dd < bd) { bd = dd; best = o; } }
      if (best && (bd < 70 || P.warmth > 60)) { st.act = 'rescue'; best.botT = (best.botT || 0) + dt; if (bd < 2.5) best.botNear = (best.botNear || 0) + dt; steer(best.x, best.z, 1.5, dt); return; }
    }
    // 夜、村のそばのオオカミ（肉）
    if (isNight() && (S.stock.meat || 0) < 60 && Math.hypot(P.x, P.z) < 50) {
      let best = null, bd = 30;
      for (const o of d.wolves) if (!o.boss && o.kind === 'den') { const dd = dist(o, P); if (dd < bd) { bd = dd; best = o; } }
      if (best && P.hp > B.hpMax() * 0.6) { st.act = 'hunt'; steer(best.x, best.z, 1.2, dt); return; }
    }
    // 村にいて、上げられる物があれば先に上げる
    const inVillage = Math.hypot(P.x, P.z) < 50;
    if (inVillage && !qp) {
      if (!st.sideP || !d.padActive(st.sideP.id) || st.decT <= 0) { st.sideP = sidePad(); st.decT = 2; }
      if (st.sideP) { build(st.sideP, dt, false); return; }
    } else if (!(st.sideP && Math.hypot(st.sideP.x, st.sideP.z) > 49 && d.padActive(st.sideP.id) && !qp)) st.sideP = null;
    if (!inVillage && st.sideP && !qp) { build(st.sideP, dt, false); return; }
    if (qp) {
      build(qp, dt, true);
      // クエストの建物を待っている間に、ほかの物を上げられれば上げる（予約分は残す）
      return;
    }
    if (!tg) { // 寒波を待つ・夜を待つなど
      st.act = 'idle q' + S.q;
      // 背負った物は置き場へ
      if (P.carrier.n && S.built.pile) { if (B.nearPileArea(P.x, P.z)) e.dropAll(); else { steer(5.2, 4.4, 0.5, dt); return; } }
      steer(0, 6, 1.5, dt); return;
    }
    if (tg.amt != null) { st.act = 'node ' + tg.type; steer(tg.x, tg.z, 0.2, dt); return; }
    // 置き場へ運ぶクエスト（鉄・氷晶など）: 着いたら降ろす
    for (const t of TYPES) {
      if (Math.abs(tg.x - B.PILE[t].x) < 0.01 && Math.abs(tg.z - (B.PILE[t].z + 0.8)) < 0.01) {
        st.act = 'deliver ' + t;
        if (B.nearPileArea(P.x, P.z) && dist(P, tg) < 2) { e.dropAll(); e.setJoy(0, 0); return; }
        steer(tg.x, tg.z, 0.5, dt); return;
      }
    }
    // ボスの巣など: 夜まで遠出しない（白い大狼）
    if (/大狼/.test(q.t) && !d.wolves.some((o) => o.kind === 'boss') && S.time < 55) { st.act = 'wait night'; steer(0, 6, 1.5, dt); return; }
    st.act = 'go q' + S.q;
    steer(tg.x, tg.z, 0.4, dt);
  }
  return { tick, st };
};
