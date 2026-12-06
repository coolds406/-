import { seeded } from './rng';
import type { MonsterKind, Vec } from './types';

// ───────── 심연: 무작위 던전 (층 구조) ─────────
// 들어갈 때마다 시드로 새 층을 만든다. 같은 시드면 같은 층이 나오므로
// 파티·온라인에서는 서버(또는 방장)가 시드만 나눠 주면 모두 같은 던전을 본다.
// 지도는 2m 칸 격자: 방을 흩뿌리고 복도로 잇는다. 마지막 방에 내려가는 계단이 있다.
export const CELL = 2;
const DX = -1200;                          // world.ts의 DX와 같은 값 (순환 import를 피하려고 따로 둔다)
export const GRID = 60;                    // 60 × 60 칸 = 120m × 120m
const ORIGIN = { x: DX - (GRID * CELL) / 2, z: -(GRID * CELL) / 2 };

export interface Room { x: number; y: number; w: number; h: number }
export interface Floor {
  depth: number; seed: number;
  solid: Uint8Array;                       // 1 = 벽(지나갈 수 없음)
  rooms: Room[];
  start: Vec; stairs: Vec;                 // 들어온 자리 · 내려가는 계단
  spawns: { pos: Vec; kind: MonsterKind; elite: boolean; boss?: boolean }[];
  level: number;                           // 몬스터 레벨
}

// 깊이에 따른 몬스터 레벨: 1층 Lv.3, 한 층마다 +2 (15층이면 Lv.31)
export const depthLevel = (depth: number) => 1 + depth * 2;
// 5층마다 감시자(보스)가 계단을 지킨다
export const bossFloor = (depth: number) => depth % 5 === 0;

export const cellCenter = (cx: number, cy: number): Vec => ({ x: ORIGIN.x + (cx + 0.5) * CELL, z: ORIGIN.z + (cy + 0.5) * CELL });
export const cellOf = (p: Vec) => [Math.floor((p.x - ORIGIN.x) / CELL), Math.floor((p.z - ORIGIN.z) / CELL)] as const;

export function generateFloor(depth: number, seed: number): Floor {
  const rnd = seeded(seed), solid = new Uint8Array(GRID * GRID).fill(1);
  const carve = (x: number, y: number) => { if (x > 0 && y > 0 && x < GRID - 1 && y < GRID - 1) solid[y * GRID + x] = 0; };
  const rooms: Room[] = [];
  const want = 9 + Math.floor(rnd() * 5);
  for (let guard = 0; rooms.length < want && guard < 400; guard++) {
    const w = 5 + Math.floor(rnd() * 6), h = 5 + Math.floor(rnd() * 6);
    const x = 2 + Math.floor(rnd() * (GRID - w - 4)), y = 2 + Math.floor(rnd() * (GRID - h - 4));
    if (rooms.some((r) => x < r.x + r.w + 2 && r.x < x + w + 2 && y < r.y + r.h + 2 && r.y < y + h + 2)) continue;
    rooms.push({ x, y, w, h });
  }
  // 가까운 순서로 줄 세워 앞 방과 L자 복도로 잇는다 (폭 2칸) + 가끔 지름길
  const c = (r: Room) => [r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2)];
  const order = [rooms.shift()!];
  while (rooms.length) {
    const [lx, ly] = c(order[order.length - 1]);
    rooms.sort((a, b) => Math.hypot(c(a)[0] - lx, c(a)[1] - ly) - Math.hypot(c(b)[0] - lx, c(b)[1] - ly));
    order.push(rooms.shift()!);
  }
  for (const r of order) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) carve(x, y);
  const corridor = (a: Room, b: Room) => {
    const [ax, ay] = c(a), [bx, by] = c(b), hFirst = rnd() < 0.5;
    const hl = (y: number, x0: number, x1: number) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) { carve(x, y); carve(x, y + 1); } };
    const vl = (x: number, y0: number, y1: number) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) { carve(x, y); carve(x + 1, y); } };
    if (hFirst) { hl(ay, ax, bx); vl(bx, ay, by); } else { vl(ax, ay, by); hl(by, ax, bx); }
  };
  for (let i = 1; i < order.length; i++) corridor(order[i - 1], order[i]);
  for (let i = 0; i < 2; i++) { const a = order[Math.floor(rnd() * order.length)], b = order[Math.floor(rnd() * order.length)]; if (a !== b) corridor(a, b); }

  const first = order[0], last = order[order.length - 1];
  const start = cellCenter(...(c(first) as [number, number])), stairs = cellCenter(...(c(last) as [number, number]));
  const level = depthLevel(depth);
  // 깊이에 따라 나오는 몬스터가 바뀐다
  const pool: MonsterKind[] = depth <= 3 ? ['minion', 'stalker', 'ghoul', 'boneArcher', 'wolf']
    : depth <= 7 ? ['ghoul', 'boneArcher', 'shade', 'stalker', 'caster', 'bandit']
      : depth <= 11 ? ['ghoul', 'shade', 'wraith', 'frostKnight', 'boneArcher', 'cultist']
        : ['shade', 'cinderKnight', 'imp', 'magmaGolem', 'hellhound', 'ghoul'];
  const spawns: Floor['spawns'] = [];
  for (const r of order.slice(1)) {
    const n = Math.min(7, 2 + Math.floor(rnd() * 3) + Math.floor(depth / 4));
    const elite = rnd() < 0.18 + depth * 0.01;
    for (let k = 0; k < n; k++) {
      const p = cellCenter(r.x + 1 + Math.floor(rnd() * (r.w - 2)), r.y + 1 + Math.floor(rnd() * (r.h - 2)));
      spawns.push({ pos: p, kind: pool[Math.floor(rnd() * pool.length)], elite: elite && k === 0 });
    }
  }
  if (bossFloor(depth)) spawns.push({ pos: { x: stairs.x + 3, z: stairs.z }, kind: 'depthLord', elite: false, boss: true });
  return { depth, seed, solid, rooms: order, start, stairs, spawns, level };
}

// ───────── 지금 층 (게임과 렌더러가 함께 본다) ─────────
let current: Floor | null = null;
export const dungeon = () => current;
export const setFloor = (f: Floor | null) => { current = f; };

export function isSolid(p: Vec) {
  if (!current) return false;
  const [cx, cy] = cellOf(p);
  if (cx < 0 || cy < 0 || cx >= GRID || cy >= GRID) return true;
  return current.solid[cy * GRID + cx] === 1;
}

// 원을 벽 칸 밖으로 밀어낸다
export function collideDungeon(pos: Vec, radius: number) {
  if (!current) return;
  const [cx, cy] = cellOf(pos);
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
    if (x >= 0 && y >= 0 && x < GRID && y < GRID && current.solid[y * GRID + x] !== 1) continue;
    const minX = ORIGIN.x + x * CELL, minZ = ORIGIN.z + y * CELL;
    const nx = Math.max(minX, Math.min(minX + CELL, pos.x)), nz = Math.max(minZ, Math.min(minZ + CELL, pos.z));
    const dx = pos.x - nx, dz = pos.z - nz, d = Math.hypot(dx, dz);
    if (d >= radius) continue;
    if (d > 1e-4) { pos.x = nx + (dx / d) * radius; pos.z = nz + (dz / d) * radius; }
    else { // 칸 한가운데에 끼었으면 들어온 방향의 반대로
      const ccx = minX + CELL / 2, ccz = minZ + CELL / 2;
      if (Math.abs(pos.x - ccx) > Math.abs(pos.z - ccz)) pos.x = pos.x > ccx ? minX + CELL + radius : minX - radius;
      else pos.z = pos.z > ccz ? minZ + CELL + radius : minZ - radius;
    }
  }
}
export const DUNGEON_ORIGIN = ORIGIN;

// 자동 전투용 길찾기: 벽을 피해 목표로 가는 다음 지점 (칸 단위 너비 우선 탐색)
export function stepToward(from: Vec, to: Vec): Vec | null {
  if (!current) return null;
  const [sx, sy] = cellOf(from), [tx, ty] = cellOf(to);
  const N = GRID, prev = new Int32Array(N * N).fill(-1), q = [sy * N + sx];
  prev[sy * N + sx] = sy * N + sx;
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === ty * N + tx) break;
    const x = c % N, y = (c / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * N + nx;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || prev[k] !== -1 || current.solid[k]) continue;
      prev[k] = c; q.push(k);
    }
  }
  if (prev[ty * N + tx] === -1) return null;
  // 목표에서 거꾸로 따라가며 3칸 앞 지점을 고른다
  const path: number[] = [];
  for (let c = ty * N + tx; c !== sy * N + sx; c = prev[c]) path.push(c);
  const pick = path[Math.max(0, path.length - 3)] ?? ty * N + tx;
  return cellCenter(pick % N, (pick / N) | 0);
}
