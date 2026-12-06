import { seeded } from './rng';
import type { Vec } from './types';

// ───────── 월드 지도 ─────────
// 화면 위쪽(북쪽)이 z 음수. 남쪽 마을에서 시작해 북문으로 나가면
// 속삭이는 숲(Lv1~4) → 잿빛 묘지(Lv5~9) → 수호자의 무덤(보스) 순서로 이어진다.
export const BOUNDS = { minX: -70, maxX: 70, minZ: -98, maxZ: 92 };
export const WORLD_HALF = 70; // (호환용)

export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }

// 마을: 몬스터가 들어올 수 없는 안전 지대
export const TOWN: Rect = { minX: -40, maxX: 40, minZ: 32, maxZ: 88 };
export const GATE = { x: 0, z: 32, half: 3.2 }; // 북문
export const SPAWN_POINT: Vec = { x: 0, z: 60 };
export const FOUNTAIN: Vec = { x: 0, z: 53 }; // 광장 분수  // 마을 광장 (부활 장소)
export const BOSS_HOME: Vec = { x: 0, z: -84 };

export interface Zone { id: string; name: string; minZ: number; maxZ: number; lv: [number, number]; safe?: boolean }
export const ZONES: Zone[] = [
  { id: 'town', name: '잿불 마을', minZ: 32, maxZ: 999, lv: [0, 0], safe: true },
  { id: 'forest', name: '속삭이는 숲', minZ: -22, maxZ: 32, lv: [1, 4] },
  { id: 'grave', name: '잿빛 묘지', minZ: -72, maxZ: -22, lv: [5, 9] },
  { id: 'crypt', name: '수호자의 무덤', minZ: -999, maxZ: -72, lv: [12, 12] },
];
export const inRect = (p: Vec, r: Rect, m = 0) => p.x > r.minX - m && p.x < r.maxX + m && p.z > r.minZ - m && p.z < r.maxZ + m;
export const inTown = (p: Vec, m = 0) => inRect(p, TOWN, m);
export function zoneAt(p: Vec): Zone {
  if (inTown(p)) return ZONES[0];
  return ZONES.slice(1).find((z) => p.z >= z.minZ && p.z < z.maxZ) ?? ZONES[1];
}
// 지역 안에서도 북쪽으로 갈수록 몬스터 레벨이 오른다
export function levelAt(p: Vec) {
  const z = zoneAt(p);
  if (z.safe) return 1;
  const t = Math.min(1, Math.max(0, (z.maxZ - p.z) / (z.maxZ - z.minZ)));
  return Math.round(z.lv[0] + (z.lv[1] - z.lv[0]) * t);
}

// ───────── 마을 건물과 NPC ─────────
export type ShopKind = 'potion' | 'weapon' | 'smith' | 'exchange' | 'inn' | 'talk';
export interface Building {
  id: string; label: string; x: number; z: number; w: number; d: number; // w, d: 벽 개수 (1칸 = 2m)
  face: 'n' | 's' | 'e' | 'w';  // 문 방향
  style: 'plaster' | 'brick'; roof: string; chimney?: boolean; deco?: boolean; // deco: 들어갈 수 없는 민가
}
export const BUILDINGS: Building[] = [
  { id: 'potion', label: '물약상점', x: -17, z: 44, w: 3, d: 3, face: 'e', style: 'plaster', roof: 'Roof_RoundTiles_6x6' },
  { id: 'weapon', label: '무기상점', x: 17, z: 44, w: 3, d: 3, face: 'w', style: 'plaster', roof: 'Roof_RoundTiles_6x6' },
  { id: 'smith', label: '대장간', x: -17, z: 62, w: 3, d: 3, face: 'e', style: 'brick', roof: 'Roof_RoundTiles_6x6', chimney: true },
  { id: 'exchange', label: '거래소', x: 17, z: 62, w: 3, d: 4, face: 'w', style: 'brick', roof: 'Roof_RoundTiles_6x8' },
  { id: 'inn', label: '여관', x: 0, z: 78, w: 4, d: 3, face: 'n', style: 'plaster', roof: 'Roof_RoundTiles_8x8', chimney: true },
  // 민가
  { id: 'h1', label: '', x: -32, z: 42, w: 2, d: 2, face: 'e', style: 'plaster', roof: '', deco: true },
  { id: 'h2', label: '', x: -32, z: 58, w: 2, d: 3, face: 'e', style: 'brick', roof: '', chimney: true, deco: true },
  { id: 'h3', label: '', x: 32, z: 42, w: 2, d: 2, face: 'w', style: 'brick', roof: '', deco: true },
  { id: 'h4', label: '', x: 32, z: 58, w: 2, d: 3, face: 'w', style: 'plaster', roof: '', chimney: true, deco: true },
  { id: 'h5', label: '', x: -30, z: 78, w: 3, d: 2, face: 'n', style: 'plaster', roof: '', deco: true },
  { id: 'h6', label: '', x: 30, z: 78, w: 3, d: 2, face: 'n', style: 'brick', roof: '', chimney: true, deco: true },
  { id: 'h7', label: '', x: -15, z: 80, w: 2, d: 2, face: 'n', style: 'brick', roof: '', deco: true },
  { id: 'h8', label: '', x: 15, z: 80, w: 2, d: 2, face: 'n', style: 'plaster', roof: '', chimney: true, deco: true },
];

// ───────── 웨이포인트 · 마을 포탈 ─────────
export interface Waypoint { id: string; name: string; pos: Vec }
export const WAYPOINTS: Waypoint[] = [
  { id: 'town', name: '잿불 마을', pos: { x: -7, z: 48 } },
  { id: 'forest', name: '속삭이는 숲', pos: { x: Math.sin(5 * 0.05) * 9 + 5, z: 5 } },
  { id: 'grave', name: '잿빛 묘지', pos: { x: Math.sin(-32 * 0.05) * 9 + 5, z: -32 } },
  { id: 'crypt', name: '무덤 입구', pos: { x: Math.sin(-64 * 0.05) * 9 + 5, z: -64 } },
];
export const nearWaypoint = (p: Vec, r: number) => WAYPOINTS.some((w) => Math.hypot(w.pos.x - p.x, w.pos.z - p.z) < r);
export const TOWN_PORTAL: Vec = { x: 7, z: 48 }; // 마을 포탈이 열리는 곳

export interface NpcDef {
  id: string; name: string; title: string; shop: ShopKind; pos: Vec; facing: number;
  look: { base: 'm' | 'f'; outfit: 'peasant' | 'ranger'; hair?: string; beard?: boolean; tint?: number; hood?: boolean; tool?: string; idle: string };
  lines: string[];
}
const faceTo = (from: Vec, to: Vec) => Math.atan2(to.x - from.x, to.z - from.z);
const door = (b: Building, out = 2.2): Vec => {
  const hw = b.w, hd = b.d; // 반폭(m) = 칸수
  return b.face === 'e' ? { x: b.x + hw + out, z: b.z } : b.face === 'w' ? { x: b.x - hw - out, z: b.z }
    : b.face === 'n' ? { x: b.x, z: b.z - hd - out } : { x: b.x, z: b.z + hd + out };
};
const plaza = { x: 0, z: 54 };
const npcAt = (id: string) => { const p = door(BUILDINGS.find((b) => b.id === id)!); return { pos: p, facing: faceTo(p, plaza) }; };

export const NPCS: NpcDef[] = [
  { id: 'ella', name: '엘라', title: '물약상인', shop: 'potion', ...npcAt('potion'),
    look: { base: 'f', outfit: 'peasant', hair: 'buns', tint: 0xb8d8a8, idle: 'Idle_Lantern_Loop' },
    lines: ['숲에 나갈 거면 물약은 넉넉히 챙겨요.', '묘지 쪽 해골들은 독한 저주를 걸어요. 조심해요.'] },
  { id: 'bran', name: '브란', title: '무기상인', shop: 'weapon', ...npcAt('weapon'),
    look: { base: 'm', outfit: 'ranger', hair: 'simpleparted', beard: true, tint: 0xd0b090, idle: 'Idle_FoldArms_Loop' },
    lines: ['좋은 장비가 목숨을 살리지.', '쓸모없는 장비는 내가 사 주겠네.'] },
  { id: 'gorn', name: '고른', title: '대장장이', shop: 'smith', ...npcAt('smith'),
    look: { base: 'm', outfit: 'peasant', hair: 'buzzed', beard: true, tint: 0x9a8a7a, tool: 'hammer', idle: 'Fixing_Kneeling' },
    lines: ['강화는 운이야. 높은 단계일수록 실패가 잦지.', '+6부터는 실패하면 한 단계 떨어진다네.'] },
  { id: 'mira', name: '미라', title: '거래소 중개인', shop: 'exchange', ...npcAt('exchange'),
    look: { base: 'f', outfit: 'ranger', hair: 'long', tint: 0xc0a0d8, idle: 'Idle_Talking_Loop' },
    lines: ['다른 모험가들이 올린 물건을 살 수 있어요.', '물건을 등록하면 누군가 사 갈 거예요. 수수료는 5%예요.'] },
  { id: 'hana', name: '하나', title: '여관 주인', shop: 'inn', ...npcAt('inn', ),
    look: { base: 'f', outfit: 'peasant', hair: 'simpleparted', tint: 0xe0c0a0, idle: 'Idle_Talking_Loop' },
    lines: ['쓰러지면 이곳에서 다시 눈을 뜰 거예요.', '푹 쉬고 가요. 체력과 마나를 채워 드릴게요.'] },
  { id: 'aldo', name: '알도', title: '촌장', shop: 'talk', pos: { x: -4, z: 56 }, facing: 0.6,
    look: { base: 'm', outfit: 'peasant', hair: 'buzzed', beard: true, tint: 0x8090b0, idle: 'Idle_Talking_Loop' },
    lines: ['왕이 사라진 뒤로 잿가루가 그치질 않는구먼.', '북문을 나서면 속삭이는 숲, 더 북쪽엔 잿빛 묘지가 있네.', '묘지 끝의 무덤에는 수호자가 잠들어 있다고 하지.'] },
  { id: 'guard', name: '로웬', title: '문지기', shop: 'talk', pos: { x: 4.5, z: 35 }, facing: Math.PI,
    look: { base: 'm', outfit: 'ranger', hood: false, hair: 'buzzed', tint: 0x8898a8, tool: 'axe', idle: 'Idle_Shield_Loop' },
    lines: ['문 밖은 위험하다. 몬스터는 마을 울타리를 넘지 못하지.', '숲 깊이 들어갈수록 강한 놈들이 나온다.'] },
];

// ───────── 소품·충돌 ─────────
export interface Prop { pos: Vec; r: number; model: string; rot: number; scale: number }

// 숲: Kenney Nature, 묘지: KayKit Halloween. h = 보이는 높이(렌더러가 맞춘다)
export const PROP_TYPES: { model: string; r: number; h: number; w: number; zone: 'forest' | 'grave' }[] = [
  { model: 'nature:tree_pineTallA', r: 0.6, h: 7.5, w: 4, zone: 'forest' },
  { model: 'nature:tree_pineTallB', r: 0.6, h: 7, w: 3, zone: 'forest' },
  { model: 'nature:tree_pineTallD', r: 0.6, h: 8, w: 3, zone: 'forest' },
  { model: 'nature:tree_simple_dark', r: 0.5, h: 5.5, w: 3, zone: 'forest' },
  { model: 'nature:tree_thin_dark', r: 0.4, h: 6, w: 2, zone: 'forest' },
  { model: 'nature:rock_largeA', r: 1.2, h: 1.0, w: 2, zone: 'forest' },
  { model: 'nature:rock_tallB', r: 0.9, h: 2.2, w: 2, zone: 'forest' },
  { model: 'nature:stump_oldTall', r: 0.6, h: 1.0, w: 1, zone: 'forest' },
  { model: 'nature:log_large', r: 0.9, h: 0.8, w: 1, zone: 'forest' },
  { model: 'tree_dead_large', r: 0.6, h: 6.5, w: 3, zone: 'grave' },
  { model: 'tree_dead_medium', r: 0.5, h: 5, w: 3, zone: 'grave' },
  { model: 'tree_pine_orange_large', r: 0.7, h: 7, w: 2, zone: 'grave' },
  { model: 'gravestone', r: 0.6, h: 1.7, w: 3, zone: 'grave' },
  { model: 'grave_A', r: 0.8, h: 1.3, w: 2, zone: 'grave' },
  { model: 'grave_B', r: 0.8, h: 1.3, w: 2, zone: 'grave' },
  { model: 'grave_A_destroyed', r: 0.8, h: 1.1, w: 1, zone: 'grave' },
  { model: 'pillar', r: 0.6, h: 3.2, w: 1, zone: 'grave' },
  { model: 'fence_pillar_broken', r: 0.5, h: 1.6, w: 1, zone: 'grave' },
  { model: 'coffin', r: 0.8, h: 0.8, w: 1, zone: 'grave' },
];
export const propType = (m: string) => PROP_TYPES.find((t) => t.model === m);

// 큰 길: 북문에서 무덤까지 구불구불 이어진다 (소품을 놓지 않음)
export const pathX = (z: number) => Math.sin(z * 0.05) * 9;
export const onPath = (p: Vec, w = 3.5) => p.z < TOWN.minZ + 2 && Math.abs(p.x - pathX(p.z)) < w;

export function makeProps(seed = 7): Prop[] {
  const rnd = seeded(seed);
  const props: Prop[] = [
    // 무덤 입구
    { pos: { x: -4, z: -78 }, r: 0.7, model: 'pillar', rot: 0, scale: 1.3 },
    { pos: { x: 4, z: -78 }, r: 0.7, model: 'pillar', rot: 0, scale: 1.3 },
    { pos: { x: 0, z: -93 }, r: 3.2, model: 'crypt', rot: 0, scale: 1 },
  ];
  for (const zone of ['forest', 'grave'] as const) {
    const bag = PROP_TYPES.filter((t) => t.zone === zone).flatMap((t) => Array(t.w).fill(t));
    const z0 = zone === 'forest' ? -22 : -72, z1 = zone === 'forest' ? TOWN.minZ - 3 : -22;
    const want = zone === 'forest' ? 190 : 150;
    let n = 0, guard = 0;
    while (n < want && guard++ < 6000) {
      const pos = { x: BOUNDS.minX + 2 + rnd() * (BOUNDS.maxX - BOUNDS.minX - 4), z: z0 + rnd() * (z1 - z0) };
      if (onPath(pos, 4.5) || nearWaypoint(pos, 5)) continue;
      const t = bag[Math.floor(rnd() * bag.length)];
      const scale = 0.85 + rnd() * 0.4, r = t.r * scale;
      if (props.some((p) => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < p.r + r + 2.2)) continue;
      props.push({ pos, r, model: t.model, rot: rnd() * Math.PI * 2, scale }); n++;
    }
  }
  // 마을 바깥쪽 남·동·서 가장자리에도 나무를 둘러 숲 느낌을 준다
  for (let i = 0; i < 70; i++) {
    const side = i % 3;
    const pos = side === 0 ? { x: -60 + rnd() * 120, z: TOWN.maxZ + 1.5 + rnd() * 3 }
      : side === 1 ? { x: TOWN.maxX + 2 + rnd() * 28, z: TOWN.minZ + rnd() * 60 } : { x: TOWN.minX - 2 - rnd() * 28, z: TOWN.minZ + rnd() * 60 };
    if (props.some((p) => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < p.r + 2.5)) continue;
    const t = PROP_TYPES[Math.floor(rnd() * 5)];
    props.push({ pos, r: t.r, model: t.model, rot: rnd() * 6, scale: 0.9 + rnd() * 0.4 });
  }
  return props;
}

// 충돌용 사각형: 건물 + 울타리 (북문만 열려 있음)
export function makeWalls(): Rect[] {
  const rects: Rect[] = BUILDINGS.map((b) => ({ minX: b.x - b.w - 0.3, maxX: b.x + b.w + 0.3, minZ: b.z - b.d - 0.3, maxZ: b.z + b.d + 0.3 }));
  rects.push({ minX: FOUNTAIN.x - 2.2, maxX: FOUNTAIN.x + 2.2, minZ: FOUNTAIN.z - 2.2, maxZ: FOUNTAIN.z + 2.2 });
  const t = 0.4;
  rects.push(
    { minX: TOWN.minX, maxX: GATE.x - GATE.half, minZ: TOWN.minZ - t, maxZ: TOWN.minZ + t },
    { minX: GATE.x + GATE.half, maxX: TOWN.maxX, minZ: TOWN.minZ - t, maxZ: TOWN.minZ + t },
    { minX: TOWN.minX, maxX: TOWN.maxX, minZ: TOWN.maxZ - t, maxZ: TOWN.maxZ + t },
    { minX: TOWN.minX - t, maxX: TOWN.minX + t, minZ: TOWN.minZ, maxZ: TOWN.maxZ },
    { minX: TOWN.maxX - t, maxX: TOWN.maxX + t, minZ: TOWN.minZ, maxZ: TOWN.maxZ },
  );
  return rects;
}

function pushOutRect(pos: Vec, radius: number, r: Rect) {
  const cx = Math.max(r.minX, Math.min(r.maxX, pos.x)), cz = Math.max(r.minZ, Math.min(r.maxZ, pos.z));
  const dx = pos.x - cx, dz = pos.z - cz, d = Math.hypot(dx, dz);
  if (d >= radius) return;
  if (d > 1e-4) { pos.x = cx + (dx / d) * radius; pos.z = cz + (dz / d) * radius; return; }
  // 사각형 안쪽: 가장 가까운 변으로 밀어낸다
  const opts = [[pos.x - r.minX, -1, 0], [r.maxX - pos.x, 1, 0], [pos.z - r.minZ, 0, -1], [r.maxZ - pos.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
  if (opts[1]) pos.x = opts[1] < 0 ? r.minX - radius : r.maxX + radius;
  else pos.z = opts[2] < 0 ? r.minZ - radius : r.maxZ + radius;
}

const WALLS = makeWalls();

// 원형 충돌체를 소품·건물·울타리·맵 경계 밖으로 밀어낸다. monster=true 면 마을 전체가 벽이다.
export function resolve(pos: Vec, radius: number, props: Prop[], monster = false) {
  for (const p of props) {
    const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
    const d = Math.hypot(dx, dz), min = p.r + radius;
    if (d < min && d > 0.0001) { pos.x = p.pos.x + (dx / d) * min; pos.z = p.pos.z + (dz / d) * min; }
  }
  if (monster) pushOutRect(pos, radius, TOWN);
  else if (inTown(pos, 2)) for (const w of WALLS) pushOutRect(pos, radius, w);
  pos.x = Math.max(BOUNDS.minX + radius, Math.min(BOUNDS.maxX - radius, pos.x));
  pos.z = Math.max(BOUNDS.minZ + radius, Math.min(BOUNDS.maxZ - radius, pos.z));
}

// 충돌 없는 장식 (뼈, 해골, 버섯, 덤불 등) — 렌더러 전용
export function makeDecor(seed = 21) {
  const rnd = seeded(seed), list: { model: string; pos: Vec; rot: number; scale: number }[] = [];
  const grave = ['skull', 'bone_A', 'bone_B', 'ribcage', 'candle_triple', 'gravemarker_A', 'gravemarker_B', 'fence_broken'];
  const forest = ['nature:mushroom_redGroup', 'nature:mushroom_tanGroup', 'nature:plant_bushDetailed', 'nature:plant_bushDetailed', 'nature:stone_tallB', 'nature:log', 'nature:stump_old'];
  for (let i = 0; i < 380; i++) {
    const pos = { x: BOUNDS.minX + 1 + rnd() * (BOUNDS.maxX - BOUNDS.minX - 2), z: BOUNDS.minZ + 4 + rnd() * (TOWN.minZ - 2 - BOUNDS.minZ - 4) };
    if (onPath(pos, 2.5) || nearWaypoint(pos, 3)) continue;
    const kinds = zoneAt(pos).id === 'forest' ? forest : grave;
    list.push({ model: kinds[Math.floor(rnd() * kinds.length)], pos, rot: rnd() * Math.PI * 2, scale: 0.8 + rnd() * 0.5 });
  }
  return list;
}
