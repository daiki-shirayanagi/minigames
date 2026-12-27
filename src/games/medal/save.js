// 保存データの読み書き。
//   medal-wallet          全台共通: { credits, stake }。知らない項目は残す
//   medal-machine-<id>    台ごと: JP、カギ、すごろく、払い残し、盤面
//   medal-machine         前回遊んだ台
//   medal-prizes          景品と家の棚（prize/prizes.js）
//   medal-progress        1台だけだった頃のデータ。最初の1回だけ、共通の分と1台目に分けて引き継ぐ
import { MACHINES, machineOf } from './machines.js';

export const START_CREDITS = 50;
const WALLET = 'medal-wallet', LAST = 'medal-machine', OLD = 'medal-progress';
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const int = (v, d, hi = 1e9) => (Number.isInteger(v) && v >= 0 && v <= hi ? v : d);
const keyOf = (id) => `medal-machine-${id}`;

function migrate() {
  const old = get(OLD);
  if (!old || get(WALLET)) return;
  const { credits, ...rest } = old;
  // 盤面の保存がなかった頃のデータなので、盤面は新しく作られる
  set(keyOf(MACHINES[0].id), rest);
  if (Number.isInteger(credits)) set(WALLET, { credits, stake: int(old.pending?.stake, 0, 1000) });
}

// 勝負の途中で閉じた時は、賭けたメダルを返す
export function loadCredits() {
  migrate();
  const w = get(WALLET);
  return int(w?.credits, START_CREDITS) + int(w?.stake, 0, 1000);
}
export const saveCredits = (credits, stake) => set(WALLET, { ...get(WALLET), credits, stake });
// 台を開いていない時に、保有メダルから n 枚を払う。台が動いている間は engine.js が枚数を持っているので使わない
export const spendCredits = (n) => saveCredits(Math.max(0, loadCredits() - n), 0);

export function loadMachine(id) { migrate(); return get(keyOf(id)); }
export const saveMachine = (id, data) => set(keyOf(id), data);

export function lastMachine() {
  try { return machineOf(localStorage.getItem(LAST)).id; } catch { return MACHINES[0].id; }
}
export function setLastMachine(id) { try { localStorage.setItem(LAST, id); } catch {} }
