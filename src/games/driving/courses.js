// コースの一覧。増やすときは build（場所を作る関数）を書いて、ここに1件足す。
// build は { start または spawns, areaAt, offRoad, setView, reset, step, sync } を返す（school.js / mountain.js / warehouse.js を参照）
import { buildSchool } from './school.js';
import { buildMountain } from './mountain.js';
import { buildWarehouse } from './warehouse.js';

export const COURSES = [
  { id: 'school', name: '教習所', icon: '🔰', color: '#7cc4ff', desc: 'S字・クランク・縦列駐車・坂道・踏切。教習車で場内を自由に走る',
    vehicles: ['car', 'bike', 'truck'], build: buildSchool, resetLabel: '発着点へ', hint: 'ブレーキを踏みながら D に入れ、パーキングブレーキを OFF にして発進' },
  { id: 'mountain', name: '山道', icon: '⛰️', color: '#8fd18a', desc: '榛名山の下りをモチーフにした約2.6kmの峠。5連ヘアピンを抜けてふもとまで、タイムも計れる',
    vehicles: ['roadster', 'suv', 'dirt'], build: buildMountain, recover: true, resetLabel: '頂上へ', hint: '駐車場を出ると計測スタート。下りは早めにブレーキを' },
  { id: 'warehouse', name: '倉庫', icon: '🏭', color: '#ffb86b', desc: 'トレーラーの荷をフォークリフトで棚へ、クレーン車の資材を置場へ。荷役のしごと',
    vehicles: ['forklift', 'crane', 'tractor'], build: buildWarehouse, cargo: true, resetLabel: '最初から', hint: 'トレーラーのパレットをフォークリフトで降ろして棚へ。レバーは手前に引くと上げ・後傾' },
];
