import { seeded } from './rng';
import { collideDungeon } from './dungeon';
import type { MonsterKind, Vec } from './types';

// ───────── 세계 지도 ─────────
// 잿빛 왕국은 두 지방으로 이루어진다. 두 지도는 같은 좌표계 안에서 멀리 떨어져 있고(서리송곳은 x+400),
// 고갯길을 지나면 순간이동하듯 넘어간다.
//  · 잿불 골짜기(vale): 잿불 마을 → 속삭이는 숲(사냥꾼 야영지, 도적 소굴) → 잿빛 묘지 → 수호자의 무덤
//  · 서리송곳 고원(frost): 은빛서리 요새 → 서리 고갯길 → 얼어붙은 숲(얼어붙은 호수) → 서리 폐허(서리 군주)
// 화면 위쪽(북쪽)이 z 음수.

export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
export type MapId = 'vale' | 'frost' | 'city' | 'ember' | 'dungeon';
export interface Gate { side: 'n' | 's' | 'e' | 'w'; at: number; half: number }
export interface TownDef { id: string; name: string; rect: Rect; gates: Gate[]; spawn: Vec; portal: Vec; obstacle: Rect; plaza: Vec }
export interface GameMap {
  id: MapId; name: string; bounds: Rect; town: TownDef; snow: boolean;
  pathX: (z: number) => number;       // 큰길 (북문에서 북쪽 끝까지)
  roads: Rect[];                      // 그 밖의 곧은 길
  modern?: boolean;                   // 현대식 도시 (울타리·풀·숲 소품 없음)
  theme?: 'ember' | 'dungeon';        // 잿불 황무지(용암) · 심연(무작위 던전)
}

const FX = 400; // 서리송곳 고원의 x 위치
export const CX = -400; // 루멘 시티의 x 위치
export const EX = 800;  // 잿불 황무지의 x 위치
export const DX = -1200; // 심연(무작위 던전)의 x 위치

export const MAPS: Record<MapId, GameMap> = {
  vale: {
    id: 'vale', name: '잿불 골짜기', snow: false,
    bounds: { minX: -70, maxX: 70, minZ: -98, maxZ: 92 },
    town: {
      id: 'town', name: '잿불 마을', rect: { minX: -40, maxX: 40, minZ: 32, maxZ: 88 }, gates: [{ side: 'n', at: 0, half: 3.2 }],
      spawn: { x: 0, z: 60 }, portal: { x: 7, z: 48 }, obstacle: { minX: -2.2, maxX: 2.2, minZ: 50.8, maxZ: 55.2 }, plaza: { x: 0, z: 54 },
    },
    pathX: (z) => Math.sin(z * 0.05) * 9,
    roads: [],
  },
  frost: {
    id: 'frost', name: '서리송곳 고원', snow: true,
    bounds: { minX: FX - 70, maxX: FX + 70, minZ: -98, maxZ: 92 },
    town: {
      id: 'hold', name: '은빛서리 요새', rect: { minX: FX - 22, maxX: FX + 22, minZ: 50, maxZ: 86 },
      gates: [{ side: 'n', at: FX, half: 3.2 }, { side: 'w', at: 68, half: 3.2 }],
      spawn: { x: FX, z: 74 }, portal: { x: FX + 7, z: 60 }, obstacle: { minX: FX - 1.6, maxX: FX + 1.6, minZ: 64.4, maxZ: 67.6 }, plaza: { x: FX, z: 66 },
    },
    pathX: (z) => FX + Math.sin(z * 0.06) * 10,
    roads: [{ minX: FX - 70, maxX: FX - 22, minZ: 66, maxZ: 70 }], // 서쪽 문 → 고갯길
  },
  // 옛 왕국 시절의 기술이 남아 있는 현대식 도시. 웨이포인트로만 갈 수 있고, 도시 전체가 안전 지대
  city: {
    id: 'city', name: '루멘 시티', snow: false, modern: true,
    bounds: { minX: CX - 56, maxX: CX + 56, minZ: -2, maxZ: 94 },
    town: {
      id: 'lumen', name: '루멘 시티', rect: { minX: CX - 55, maxX: CX + 55, minZ: -1, maxZ: 93 }, gates: [],
      spawn: { x: CX, z: 32 }, portal: { x: CX + 7, z: 32 }, obstacle: { minX: CX - 2.6, maxX: CX + 2.6, minZ: 43.4, maxZ: 48.6 }, plaza: { x: CX, z: 46 },
    },
    pathX: () => CX,
    roads: [],
  },
  // 서리 폐허 동쪽 고갯길 너머: 땅이 갈라져 용암이 흐르는 황무지 (Lv.20~30)
  ember: {
    id: 'ember', name: '잿불 황무지', snow: false, theme: 'ember',
    bounds: { minX: EX - 70, maxX: EX + 70, minZ: -98, maxZ: 92 },
    town: {
      id: 'outpost', name: '불씨 전초기지', rect: { minX: EX - 20, maxX: EX + 20, minZ: 54, maxZ: 86 },
      gates: [{ side: 'n', at: EX, half: 3.2 }, { side: 'w', at: 70, half: 3.2 }],
      spawn: { x: EX, z: 74 }, portal: { x: EX + 7, z: 62 }, obstacle: { minX: EX - 1.6, maxX: EX + 1.6, minZ: 64.4, maxZ: 67.6 }, plaza: { x: EX, z: 66 },
    },
    pathX: (z) => EX + Math.sin(z * 0.045) * 11,
    roads: [{ minX: EX - 70, maxX: EX - 20, minZ: 68, maxZ: 72 }],
  },
  // 심연: 들어갈 때마다 새로 만들어지는 층 구조 던전. 들어온 방이 '마을'(안전 지대) 노릇을 한다
  dungeon: {
    id: 'dungeon', name: '심연', snow: false, theme: 'dungeon',
    bounds: { minX: DX - 62, maxX: DX + 62, minZ: -62, maxZ: 62 },
    town: {
      id: 'abyssGate', name: '심연 입구', rect: { minX: DX - 1, maxX: DX + 1, minZ: -1, maxZ: 1 }, gates: [],
      spawn: { x: DX, z: 0 }, portal: { x: DX, z: 0 }, obstacle: { minX: DX, maxX: DX, minZ: 0, maxZ: 0 }, plaza: { x: DX, z: 0 },
    },
    pathX: () => DX,
    roads: [],
  },
};
export const mapOf = (p: Vec): GameMap => (p.x > 600 ? MAPS.ember : p.x > 200 ? MAPS.frost : p.x < -800 ? MAPS.dungeon : p.x < -200 ? MAPS.city : MAPS.vale);
// 마을·울타리·소품이 있는 바깥 지도 (도시·던전 제외)
export const OUTDOOR = (m: GameMap) => !m.modern && m.theme !== 'dungeon';

// ───────── 루멘 시티 도로망 ─────────
// 남북 대로 3개 × 동서 거리 3개 (폭 7m). 사이사이가 건물 블록, 가운데 교차로는 광장
export const CITY = {
  avenues: [CX - 27, CX, CX + 27], streets: [20, 46, 72], half: 3.5, plazaR: 10,
  blocksX: [[CX - 54, CX - 30.5], [CX - 23.5, CX - 3.5], [CX + 3.5, CX + 23.5], [CX + 30.5, CX + 54]] as [number, number][],
  blocksZ: [[0, 16.5], [23.5, 42.5], [49.5, 68.5], [75.5, 92]] as [number, number][],
};
export const onCityRoad = (p: Vec, m = 0) => CITY.avenues.some((x) => Math.abs(p.x - x) < CITY.half + m) || CITY.streets.some((z) => Math.abs(p.z - z) < CITY.half + m);
// 건물 자리: 블록마다 2×2 (광장에 붙은 네 블록은 광장 쪽 한 칸을 공원으로 비운다)
export interface CityBuilding { x: number; z: number; model: string; rot: number; s: number; shop?: string }
export const CITY_BUILDINGS: CityBuilding[] = (() => {
  const out: CityBuilding[] = [], S = 4.6, models = ['building_A', 'building_B', 'building_C', 'building_D', 'building_E', 'building_F', 'building_G', 'building_H'];
  let k = 0;
  CITY.blocksX.forEach(([x0, x1], bi) => CITY.blocksZ.forEach(([z0, z1], bj) => {
    for (const fx of [0.27, 0.73]) for (const fz of [0.27, 0.73]) {
      const x = x0 + (x1 - x0) * fx, z = z0 + (z1 - z0) * fz;
      if (Math.hypot(x - CX, z - 46) < 19) continue; // 광장 둘레 공원
      // 가장 가까운 길을 바라보게
      const toAve = Math.min(...CITY.avenues.map((a) => Math.abs(a - x))), toSt = Math.min(...CITY.streets.map((t) => Math.abs(t - z)));
      const rot = toAve < toSt ? (CITY.avenues.some((a) => a > x && a - x === toAve) ? Math.PI / 2 : -Math.PI / 2) : (CITY.streets.some((t) => t > z && t - z === toSt) ? 0 : Math.PI);
      const tall = Math.abs(x - CX) < 30 && z > 40 ? 4 : 0; // 도심일수록 높은 건물
      out.push({ x, z, model: models[(k * 5 + bi * 3 + bj + tall) % 8], rot, s: S });
      k++;
    }
  }));
  return out;
})();
export const CITY_SHOPS: { id: string; label: string; pos: Vec; sign: Vec; color: string }[] = [
  { id: 'cpotion', label: '24시 약국', pos: { x: CX - 7, z: 52 }, sign: { x: CX - 13, z: 55 }, color: '#7affb0' },
  { id: 'cweapon', label: '장비 매장', pos: { x: CX + 7, z: 52 }, sign: { x: CX + 13, z: 55 }, color: '#7ad8ff' },
  { id: 'csmith', label: '강화 공방', pos: { x: CX + 7, z: 40 }, sign: { x: CX + 13, z: 37 }, color: '#ffb07a' },
  { id: 'cexchange', label: '거래소', pos: { x: CX - 7, z: 40 }, sign: { x: CX - 13, z: 37 }, color: '#d8a8ff' },
  { id: 'cinn', label: '루멘 호텔', pos: { x: CX + 4.5, z: 60 }, sign: { x: CX + 4.5, z: 64 }, color: '#ffe08a' },
];
export const TOWNS = Object.values(MAPS).filter((m) => m.theme !== 'dungeon').map((m) => m.town);

// 예전 코드와의 호환용 (잿불 골짜기 기준)
export const BOUNDS = MAPS.vale.bounds;
export const TOWN = MAPS.vale.town.rect;
export const GATE = { x: 0, z: 32, half: 3.2 };
export const SPAWN_POINT: Vec = MAPS.vale.town.spawn;
export const FOUNTAIN: Vec = { x: 0, z: 53 };
export const TOWN_PORTAL: Vec = MAPS.vale.town.portal;
export const BOSS_HOME: Vec = { x: 0, z: -84 };

// ───────── 지역 ─────────
// mobs: [몬스터, 비율, 이 플래그가 켜지면 더는 나오지 않음]
export type Mob = [MonsterKind, number, string?];
export interface Zone { id: string; name: string; map: MapId; minZ: number; maxZ: number; rect?: Rect; lv: [number, number]; safe?: boolean; mobs: Mob[] }

// 특별한 장소 (사각형)
export const CAMP: Rect = { minX: -51, maxX: -33, minZ: 5, maxZ: 19 };       // 사냥꾼 야영지 (안전)
export const BANDIT_CAMP: Rect = { minX: 36, maxX: 62, minZ: -6, maxZ: 18 }; // 도적 소굴
export const LAKE: Rect = { minX: FX - 64, maxX: FX - 36, minZ: -56, maxZ: -30 }; // 얼어붙은 호수

const SKEL: Mob[] = [['minion', 5], ['stalker', 3], ['caster', 2]];
export const ZONES: Zone[] = [
  { id: 'town', name: '잿불 마을', map: 'vale', minZ: 0, maxZ: 0, rect: MAPS.vale.town.rect, lv: [0, 0], safe: true, mobs: [] },
  { id: 'camp', name: '사냥꾼 야영지', map: 'vale', minZ: 0, maxZ: 0, rect: CAMP, lv: [0, 0], safe: true, mobs: [] },
  { id: 'banditCamp', name: '도적 소굴', map: 'vale', minZ: 0, maxZ: 0, rect: BANDIT_CAMP, lv: [4, 6], mobs: [['bandit', 5, 'banditsGone'], ['banditArcher', 3, 'banditsGone'], ['wolf', 1]] },
  { id: 'forest', name: '속삭이는 숲', map: 'vale', minZ: -22, maxZ: 999, lv: [1, 4], mobs: [['wolf', 5], ['bandit', 2, 'banditsGone'], ['banditArcher', 1, 'banditsGone']] },
  { id: 'grave', name: '잿빛 묘지', map: 'vale', minZ: -72, maxZ: -22, lv: [5, 9], mobs: SKEL },
  { id: 'crypt', name: '수호자의 무덤', map: 'vale', minZ: -999, maxZ: -72, lv: [11, 12], mobs: SKEL },
  { id: 'lumen', name: '루멘 시티', map: 'city', minZ: 0, maxZ: 0, rect: MAPS.city.town.rect, lv: [0, 0], safe: true, mobs: [] },
  { id: 'hold', name: '은빛서리 요새', map: 'frost', minZ: 0, maxZ: 0, rect: MAPS.frost.town.rect, lv: [0, 0], safe: true, mobs: [] },
  { id: 'lake', name: '얼어붙은 호수', map: 'frost', minZ: 0, maxZ: 0, rect: LAKE, lv: [15, 17], mobs: [['wraith', 3], ['frostWolf', 2]] },
  { id: 'pass', name: '서리 고갯길', map: 'frost', minZ: 50, maxZ: 999, lv: [10, 12], mobs: [['frostWolf', 4], ['raider', 2]] },
  { id: 'frostwood', name: '얼어붙은 숲', map: 'frost', minZ: -30, maxZ: 50, lv: [12, 16], mobs: [['frostWolf', 4], ['raider', 3], ['raiderArcher', 2], ['wraith', 1]] },
  { id: 'ruins', name: '서리 폐허', map: 'frost', minZ: -999, maxZ: -30, lv: [16, 20], mobs: [['frostKnight', 3], ['wraith', 3], ['raider', 1]] },
  { id: 'outpost', name: '불씨 전초기지', map: 'ember', minZ: 0, maxZ: 0, rect: MAPS.ember.town.rect, lv: [0, 0], safe: true, mobs: [] },
  { id: 'scorched', name: '그을린 평원', map: 'ember', minZ: 0, maxZ: 999, lv: [20, 23], mobs: [['hellhound', 3], ['cultist', 2], ['imp', 2]] },
  { id: 'lavaFields', name: '용암 들판', map: 'ember', minZ: -45, maxZ: 0, lv: [23, 26], mobs: [['imp', 3], ['magmaGolem', 1], ['cultistArcher', 2]] },
  { id: 'citadel', name: '잿빛 성채', map: 'ember', minZ: -999, maxZ: -45, lv: [26, 30], mobs: [['cinderKnight', 3], ['magmaGolem', 1], ['imp', 2]] },
  { id: 'abyss', name: '심연', map: 'dungeon', minZ: -999, maxZ: 999, lv: [1, 99], mobs: [] },
];
export const inRect = (p: Vec, r: Rect, m = 0) => p.x > r.minX - m && p.x < r.maxX + m && p.z > r.minZ - m && p.z < r.maxZ + m;
// 어느 마을이든 마을 안인가
export const inTown = (p: Vec, m = 0) => TOWNS.some((t) => inRect(p, t.rect, m));
export const townAt = (p: Vec, m = 0) => TOWNS.find((t) => inRect(p, t.rect, m)) ?? null;
// 몬스터가 들어올 수 없는 곳 (마을·야영지)
const SAFE_RECTS = [...TOWNS.map((t) => t.rect), CAMP];
export const inSafe = (p: Vec, m = 0) => SAFE_RECTS.some((r) => inRect(p, r, m));

export function zoneAt(p: Vec): Zone {
  const map = mapOf(p).id;
  const list = ZONES.filter((z) => z.map === map);
  return list.find((z) => z.rect && inRect(p, z.rect)) ?? list.find((z) => !z.rect && p.z >= z.minZ && p.z < z.maxZ) ?? list[list.length - 1];
}
// 지역 안에서도 북쪽으로 갈수록 몬스터 레벨이 오른다
export function levelAt(p: Vec) {
  const z = zoneAt(p);
  if (z.safe) return 1;
  if (z.rect) return Math.round((z.lv[0] + z.lv[1]) / 2);
  const top = Math.min(z.maxZ, mapOf(p).bounds.maxZ), bot = Math.max(z.minZ, mapOf(p).bounds.minZ);
  const t = Math.min(1, Math.max(0, (top - p.z) / (top - bot)));
  return Math.round(z.lv[0] + (z.lv[1] - z.lv[0]) * t);
}

// ───────── 보스 ─────────
// 근처에 가면 깨어나고, 쓰러뜨리면 respawn 초 뒤에 다시 나타난다
export interface BossDef { id: string; kind: MonsterKind; home: Vec; lv: number; wake: number; leash: number; respawn: number; toast: string; unless?: string; label: string }
export const BOSSES: BossDef[] = [
  { id: 'alpha', kind: 'alphaWolf', home: { x: -58, z: -14 }, lv: 5, wake: 20, leash: 18, respawn: 240, toast: '늑대 우두머리 「잿송곳니」가 울부짖습니다!', label: '늑대 굴' },
  { id: 'chief', kind: 'banditChief', home: { x: 50, z: 6 }, lv: 6, wake: 18, leash: 16, respawn: 300, toast: '도적 두목 「붉은 손」 바르칸이 나타났습니다!', unless: 'banditsGone', label: '도적 두목' },
  { id: 'warden', kind: 'warden', home: { x: 0, z: -84 }, lv: 12, wake: 30, leash: 24, respawn: 300, toast: '무덤 수호자가 깨어났습니다!', label: '수호자의 무덤' },
  { id: 'frostLord', kind: 'frostLord', home: { x: FX, z: -84 }, lv: 20, wake: 30, leash: 24, respawn: 420, toast: '서리 군주가 얼음 왕좌에서 일어섭니다!', label: '얼음 왕좌' },
  { id: 'cinderKing', kind: 'cinderKing', home: { x: EX, z: -84 }, lv: 30, wake: 30, leash: 26, respawn: 480, toast: '잿불 왕 이그니스가 불타는 왕좌에서 몸을 일으킵니다!', label: '불타는 왕좌' },
];

// ───────── 고갯길 (두 지도를 잇는 길) ─────────
export interface Pass { id: string; rect: Rect; to: Vec; flag?: string; blocked?: string; name: string; sign: Vec }
export const PASSES: Pass[] = [
  { id: 'toFrost', name: '서리송곳 고갯길', rect: { minX: 66.5, maxX: 72, minZ: -52, maxZ: -44 }, sign: { x: 65, z: -48 }, to: { x: FX - 64, z: 68 }, flag: 'passOpen',
    blocked: '무너진 바위와 얼음이 고갯길을 막고 있습니다. 길을 여는 방법을 아는 사람이 있을지도…' },
  { id: 'toVale', name: '잿불 골짜기', rect: { minX: FX - 72, maxX: FX - 66.5, minZ: 64, maxZ: 72 }, sign: { x: FX - 65, z: 68 }, to: { x: 63, z: -48 } },
  { id: 'toEmber', name: '잿불 황무지 (Lv.20~)', rect: { minX: FX + 66.5, maxX: FX + 72, minZ: -52, maxZ: -44 }, sign: { x: FX + 65, z: -48 }, to: { x: EX - 64, z: 70 } },
  { id: 'toFrostE', name: '서리송곳 고원', rect: { minX: EX - 72, maxX: EX - 66.5, minZ: 66, maxZ: 74 }, sign: { x: EX - 65, z: 70 }, to: { x: FX + 63, z: -48 } },
];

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
  // 은빛서리 요새
  { id: 'fpotion', label: '약초상', x: FX - 13, z: 58, w: 3, d: 3, face: 'e', style: 'brick', roof: 'Roof_RoundTiles_6x6', chimney: true },
  { id: 'fweapon', label: '병참관', x: FX + 13, z: 58, w: 3, d: 3, face: 'w', style: 'brick', roof: 'Roof_RoundTiles_6x6' },
  { id: 'hq', label: '지휘소', x: FX, z: 80, w: 4, d: 3, face: 'n', style: 'brick', roof: 'Roof_RoundTiles_8x8', chimney: true },
  { id: 'h9', label: '', x: FX - 14, z: 76, w: 2, d: 3, face: 'e', style: 'brick', roof: '', chimney: true, deco: true },
  { id: 'h10', label: '', x: FX + 14, z: 76, w: 2, d: 3, face: 'w', style: 'brick', roof: '', deco: true },
];

// ───────── 웨이포인트 ─────────
export interface Waypoint { id: string; name: string; pos: Vec; map: MapId }
const vx = MAPS.vale.pathX, fx = MAPS.frost.pathX;
export const WAYPOINTS: Waypoint[] = [
  { id: 'town', name: '잿불 마을', pos: { x: -7, z: 48 }, map: 'vale' },
  { id: 'camp', name: '사냥꾼 야영지', pos: { x: -38, z: 10 }, map: 'vale' },
  { id: 'forest', name: '속삭이는 숲', pos: { x: vx(5) + 5, z: 5 }, map: 'vale' },
  { id: 'grave', name: '잿빛 묘지', pos: { x: vx(-32) + 5, z: -32 }, map: 'vale' },
  { id: 'crypt', name: '무덤 입구', pos: { x: vx(-64) + 5, z: -64 }, map: 'vale' },
  { id: 'hold', name: '은빛서리 요새', pos: { x: FX - 8, z: 62 }, map: 'frost' },
  { id: 'frostwood', name: '얼어붙은 숲', pos: { x: fx(10) + 5, z: 10 }, map: 'frost' },
  { id: 'ruins', name: '서리 폐허', pos: { x: fx(-50) + 5, z: -50 }, map: 'frost' },
  { id: 'city', name: '루멘 시티', pos: { x: CX - 7, z: 32 }, map: 'city' },
  { id: 'outpost', name: '불씨 전초기지', pos: { x: EX - 8, z: 62 }, map: 'ember' },
  { id: 'lavaFields', name: '용암 들판', pos: { x: MAPS.ember.pathX(-12) + 5, z: -12 }, map: 'ember' },
  { id: 'citadel', name: '잿빛 성채', pos: { x: MAPS.ember.pathX(-58) + 5, z: -58 }, map: 'ember' },
];
export const nearWaypoint = (p: Vec, r: number) => WAYPOINTS.some((w) => Math.hypot(w.pos.x - p.x, w.pos.z - p.z) < r);

// ───────── 이야기 속 장소 (퀘스트 목표 · 소품) ─────────
export const SPOTS = {
  bell: { x: -30, z: -44 },            // 묘지의 종탑
  shrine: { x: 61, z: 27 },            // 잊힌 사당 (숨겨진 곳)
  treasure: { x: -61, z: -62 },        // 보물지도의 표시
  smuggler: { x: 62, z: -38 },         // 밀수꾼 토비의 은신처
  lakeEcho: { x: FX - 50, z: -43 },    // 얼어붙은 호수 한가운데
  throne: { x: FX, z: -90 },
};
// 퀘스트 채집 지점
export const NODES = {
  mushrooms: [{ x: -20, z: 22 }, { x: 24, z: 24 }, { x: -28, z: -6 }, { x: 26, z: -14 }, { x: -12, z: -17 }, { x: 18, z: 10 }, { x: -60, z: 26 }, { x: 64, z: -16 }],
  braziers: [0, 1, 2].map((i) => ({ x: SPOTS.shrine.x + Math.sin(i * 2.094 + 0.5) * 2.6, z: SPOTS.shrine.z + Math.cos(i * 2.094 + 0.5) * 2.6 })),
  supplies: [{ x: FX - 30, z: 30 }, { x: FX + 28, z: 18 }, { x: FX - 18, z: -4 }, { x: FX + 34, z: -18 }, { x: FX - 46, z: 4 }, { x: FX + 50, z: 36 }],
  crown: [{ x: FX - 40, z: -70 }, { x: FX + 36, z: -64 }, { x: FX + 18, z: -40 }],
};

export interface NpcDef {
  id: string; name: string; title: string; shop: ShopKind; pos: Vec; facing: number;
  look: { base: 'm' | 'f'; outfit: 'peasant' | 'ranger'; hair?: string; beard?: boolean; tint?: number; hood?: boolean; tool?: string; idle: string };
  lines: string[];
  // 이야기 진행에 따라 대사가 바뀐다: 앞에서부터 처음으로 조건이 맞는 것을 쓴다
  linesBy?: { flag: string; lines: string[] }[];
  show?: string; hide?: string; // 이 플래그가 있어야 보임 / 있으면 사라짐
}
const faceTo = (from: Vec, to: Vec) => Math.atan2(to.x - from.x, to.z - from.z);
const door = (b: Building, out = 2.2): Vec => {
  const hw = b.w, hd = b.d; // 반폭(m) = 칸수
  return b.face === 'e' ? { x: b.x + hw + out, z: b.z } : b.face === 'w' ? { x: b.x - hw - out, z: b.z }
    : b.face === 'n' ? { x: b.x, z: b.z - hd - out } : { x: b.x, z: b.z + hd + out };
};
const npcAt = (id: string) => {
  const b = BUILDINGS.find((x) => x.id === id)!, p = door(b);
  return { pos: p, facing: faceTo(p, townAt(p)?.plaza ?? p) };
};

export const NPCS: NpcDef[] = [
  { id: 'ella', name: '엘라', title: '물약상인', shop: 'potion', ...npcAt('potion'),
    look: { base: 'f', outfit: 'peasant', hair: 'buns', tint: 0xb8d8a8, idle: 'Idle_Lantern_Loop' },
    lines: ['숲에 나갈 거면 물약은 넉넉히 챙겨요.', '묘지 쪽 해골들은 독한 저주를 걸어요. 조심해요.'],
    linesBy: [{ flag: 'ashEnd', lines: ['잿가루가 그쳤어요! 이제 약초가 다시 자라겠죠.'] }] },
  { id: 'bran', name: '브란', title: '무기상인', shop: 'weapon', ...npcAt('weapon'),
    look: { base: 'm', outfit: 'ranger', hair: 'simpleparted', beard: true, tint: 0xd0b090, idle: 'Idle_FoldArms_Loop' },
    lines: ['좋은 장비가 목숨을 살리지.', '쓸모없는 장비는 내가 사 주겠네.'],
    linesBy: [{ flag: 'banditsGone', lines: ['도적들이 사라져서 숲길로 물건이 다시 들어오고 있네. 자네 덕이야.'] }] },
  { id: 'gorn', name: '고른', title: '대장장이', shop: 'smith', ...npcAt('smith'),
    look: { base: 'm', outfit: 'peasant', hair: 'buzzed', beard: true, tint: 0x9a8a7a, tool: 'hammer', idle: 'Fixing_Kneeling' },
    lines: ['강화는 운이야. 높은 단계일수록 실패가 잦지.', '+6부터는 실패하면 한 단계 떨어진다네.'] },
  { id: 'mira', name: '미라', title: '거래소 중개인', shop: 'exchange', ...npcAt('exchange'),
    look: { base: 'f', outfit: 'ranger', hair: 'long', tint: 0xc0a0d8, idle: 'Idle_Talking_Loop' },
    lines: ['다른 모험가들이 올린 물건을 살 수 있어요.', '물건을 등록하면 누군가 사 갈 거예요. 수수료는 5%예요.'] },
  { id: 'hana', name: '하나', title: '여관 주인', shop: 'inn', ...npcAt('inn'),
    look: { base: 'f', outfit: 'peasant', hair: 'simpleparted', tint: 0xe0c0a0, idle: 'Idle_Talking_Loop' },
    lines: ['쓰러지면 이곳에서 다시 눈을 뜰 거예요.', '푹 쉬고 가요. 체력과 마나를 채워 드릴게요.'] },
  { id: 'aldo', name: '알도', title: '촌장', shop: 'talk', pos: { x: -4, z: 56 }, facing: 0.6,
    look: { base: 'm', outfit: 'peasant', hair: 'buzzed', beard: true, tint: 0x8090b0, idle: 'Idle_Talking_Loop' },
    lines: ['왕이 사라진 뒤로 잿가루가 그치질 않는구먼.', '북문을 나서면 속삭이는 숲, 더 북쪽엔 잿빛 묘지가 있네.', '묘지 끝의 무덤에는 수호자가 잠들어 있다고 하지.'],
    linesBy: [
      { flag: 'ashEnd', lines: ['보게, 하늘이 맑아. 자네가 잿불 심장을 되찾아 준 덕일세.'] },
      { flag: 'sealSera', lines: ['…인장을 그 여자에게 넘겼다지. 자네 선택이니 뭐라 하진 않겠네.'] },
      { flag: 'sealAldo', lines: ['인장 덕에 고갯길을 열 수 있었네. 서리송곳 고원을 조심하게.'] },
    ] },
  { id: 'guard', name: '로웬', title: '문지기', shop: 'talk', pos: { x: 4.5, z: 35 }, facing: Math.PI,
    look: { base: 'm', outfit: 'ranger', hood: false, hair: 'buzzed', tint: 0x8898a8, tool: 'axe', idle: 'Idle_Shield_Loop' },
    lines: ['문 밖은 위험하다. 몬스터는 마을 울타리를 넘지 못하지.', '숲 깊이 들어갈수록 강한 놈들이 나온다.'],
    linesBy: [{ flag: 'banditsGone', lines: ['도적 소굴이 비었다니, 오랜만에 두 발 뻗고 자겠군.'] }] },
  { id: 'sera', name: '세라', title: '떠돌이', shop: 'talk', pos: { x: 7, z: 72.5 }, facing: -2.4, show: 'seraArrived', hide: 'seraLeft',
    look: { base: 'f', outfit: 'ranger', hood: true, hair: 'long', tint: 0x6a6a8a, idle: 'Idle_FoldArms_Loop' },
    lines: ['…왕의 인장. 그걸 찾으면 나에게 먼저 보여 줘.', '이 마을 사람들은 진실을 몰라. 잿가루가 왜 내리는지.'] },
  // 사냥꾼 야영지
  { id: 'kael', name: '카엘', title: '사냥꾼', shop: 'talk', pos: { x: -42, z: 13 }, facing: 1.2,
    look: { base: 'm', outfit: 'ranger', hood: false, hair: 'simpleparted', beard: true, tint: 0x7a8a5a, idle: 'Idle_FoldArms_Loop' },
    lines: ['늑대들이 예전보다 사나워졌어. 잿가루 때문일까.', '야영지 안에서는 쉬어도 돼. 짐승들이 불을 무서워하거든.'],
    linesBy: [{ flag: 'alphaDead', lines: ['잿송곳니가 쓰러진 뒤로 숲이 조용해졌어. 고맙다, 친구.'] }] },
  // 숨겨진 인물: 밀수꾼
  { id: 'tobi', name: '토비', title: '밀수꾼', shop: 'talk', ...{ pos: SPOTS.smuggler, facing: -1.8 },
    look: { base: 'm', outfit: 'ranger', hood: true, hair: 'buzzed', tint: 0x4a4440, idle: 'Idle_Talking_Loop' },
    lines: ['쉿, 목소리 낮춰. 여긴 아무도 모르는 길이야.'] },
  // 은빛서리 요새
  { id: 'brenna', name: '브렌나', title: '요새 사령관', shop: 'talk', pos: { x: FX - 3, z: 74 }, facing: Math.PI,
    look: { base: 'f', outfit: 'ranger', hood: false, hair: 'long', tint: 0x9aa8c8, tool: 'axe', idle: 'Idle_Shield_Loop' },
    lines: ['은빛서리 요새에 온 걸 환영한다, 골짜기의 모험가.', '서리 군주의 군대가 매일 밤 성벽을 두드리지.'],
    linesBy: [{ flag: 'frostLordDead', lines: ['서리가 물러가고 있어. 요새 사람들이 처음으로 웃는다.'] }] },
  { id: 'freya', name: '프레야', title: '약초상', shop: 'potion', ...npcAt('fpotion'),
    look: { base: 'f', outfit: 'peasant', hair: 'buns', tint: 0xa8c8e0, idle: 'Idle_Lantern_Loop' },
    lines: ['얼음 망령의 냉기에는 따뜻한 물약이 최고예요.'] },
  { id: 'ivar', name: '이바르', title: '병참관', shop: 'weapon', ...npcAt('fweapon'),
    look: { base: 'm', outfit: 'ranger', hair: 'buzzed', beard: true, tint: 0x8a96a8, idle: 'Idle_FoldArms_Loop' },
    lines: ['요새 무기고의 물건이다. 골짜기 것보다 단단하지.'] },
  // 루멘 시티
  ...([['nova', '노바', '약사', 'potion', 'cpotion', 'f', 'peasant', 'long', 0x7ad8b0, 'Idle_Lantern_Loop', ['어서 오세요, 24시 약국이에요. 물약은 늘 넉넉해요.']],
    ['rex', '렉스', '장비 판매원', 'weapon', 'cweapon', 'm', 'ranger', 'buzzed', 0x5a7aa8, 'Idle_FoldArms_Loop', ['이 도시 장비는 공장에서 찍어 내서 품질이 고르지.']],
    ['juno', '주노', '공방장', 'smith', 'csmith', 'm', 'peasant', 'simpleparted', 0x8a8a96, 'Fixing_Kneeling', ['기계 망치로 두드리면 강화도 정확하지. 그래도 운은 운이야.']],
    ['lia', '리아', '거래소 직원', 'exchange', 'cexchange', 'f', 'ranger', 'buns', 0xb08ad8, 'Idle_Talking_Loop', ['전 세계 모험가들의 물건이 여기로 모여요.']],
    ['max', '맥스', '호텔 지배인', 'inn', 'cinn', 'm', 'ranger', 'simpleparted', 0xd8c08a, 'Idle_Talking_Loop', ['루멘 호텔에 오신 걸 환영합니다. 푹 쉬고 가세요.']],
  ] as const).map(([id, name, title, shop, at, base, outfit, hair, tint, idle, lines]): NpcDef => {
    const sp = CITY_SHOPS.find((c) => c.id === at)!;
    return { id, name, title, shop, pos: sp.pos, facing: faceTo(sp.pos, { x: CX, z: 46 }), look: { base, outfit, hair, tint, idle }, lines: [...lines] };
  }),
  { id: 'iris', name: '아이리스', title: '도시 안내원', shop: 'talk', pos: { x: CX - 4, z: 36 }, facing: 0.4,
    look: { base: 'f', outfit: 'ranger', hood: false, hair: 'long', tint: 0x6a9ad8, idle: 'Idle_Talking_Loop' },
    lines: ['루멘 시티에 오신 걸 환영해요. 옛 왕국의 기술로 세운 도시예요.', '웨이포인트로 언제든 골짜기와 고원으로 돌아갈 수 있어요.', '도시 안에는 몬스터가 들어오지 못해요. 마음 놓고 쉬세요.'] },
  { id: 'sera2', name: '세라', title: '왕녀', shop: 'talk', pos: { x: FX + 6, z: 72 }, facing: -2.2, show: 'sealSera',
    look: { base: 'f', outfit: 'ranger', hood: false, hair: 'long', tint: 0x8a6ab0, idle: 'Idle_Talking_Loop' },
    lines: ['인장을 믿고 맡겨 줘서 고마워. 이제 내 이야기를 할 차례야.'] },
  // 불씨 전초기지 (잿불 황무지)
  { id: 'kira', name: '키라', title: '약초상', shop: 'potion', pos: { x: EX - 9, z: 72 }, facing: 1.4,
    look: { base: 'f', outfit: 'peasant', hair: 'buns', tint: 0xd89a6a, idle: 'Idle_Lantern_Loop' },
    lines: ['화상에는 잿불 이끼가 최고예요. 물약에 듬뿍 넣었어요.'] },
  { id: 'odo', name: '오도', title: '무기상', shop: 'weapon', pos: { x: EX + 10, z: 70 }, facing: -1.6,
    look: { base: 'm', outfit: 'ranger', hair: 'buzzed', beard: true, tint: 0x8a5a3a, idle: 'Idle_FoldArms_Loop' },
    lines: ['용암 속에서 건진 쇠는 단단하지. 값은 비싸다.'] },
  { id: 'dorn', name: '도른', title: '대장장이', shop: 'smith', pos: { x: EX - 12, z: 78 }, facing: 1.0,
    look: { base: 'm', outfit: 'peasant', hair: 'buzzed', beard: true, tint: 0x6a5a4a, tool: 'hammer', idle: 'Fixing_Kneeling' },
    lines: ['룬을 끼울 소켓이 필요하면 말해. 용암 불로 뚫어 주지.', '같은 룬 세 개를 가져오면 더 강한 룬으로 녹여 주겠네.'] },
  { id: 'rhea', name: '레아', title: '전초기지 대장', shop: 'inn', pos: { x: EX + 3, z: 80 }, facing: Math.PI,
    look: { base: 'f', outfit: 'ranger', hood: false, hair: 'long', tint: 0xa86a4a, tool: 'axe', idle: 'Idle_Shield_Loop' },
    lines: ['여기가 사람이 버티는 마지막 땅이야. 북쪽 성채에는 잿불 왕이 있다.', '쉬고 가. 여기서 쓰러지면 이 막사에서 깨어날 거야.'] },
];
// 심연의 문: 무작위 던전 입구 (잿불 마을 · 불씨 전초기지)
export const ABYSS_GATES: Vec[] = [{ x: -25, z: 70 }, { x: EX + 11, z: 76 }];
export const npcVisible = (n: NpcDef, flags: Set<string>) => (!n.show || flags.has(n.show)) && (!n.hide || !flags.has(n.hide));
export function npcLines(n: NpcDef, flags: Set<string>) {
  return n.linesBy?.find((l) => flags.has(l.flag))?.lines ?? n.lines;
}

// ───────── 소품·충돌 ─────────
export interface Prop { pos: Vec; r: number; model: string; rot: number; scale: number; h?: number }

// 숲: Kenney Nature, 묘지: KayKit Halloween. h = 보이는 높이(렌더러가 맞춘다)
type PropZone = 'forest' | 'grave' | 'frost' | 'ruin' | 'ember';
export const PROP_TYPES: { model: string; r: number; h: number; w: number; zone: PropZone[] }[] = [
  { model: 'nature:tree_pineTallA', r: 0.6, h: 7.5, w: 4, zone: ['forest', 'frost'] },
  { model: 'nature:tree_pineTallB', r: 0.6, h: 7, w: 3, zone: ['forest', 'frost'] },
  { model: 'nature:tree_pineTallD', r: 0.6, h: 8, w: 3, zone: ['forest', 'frost'] },
  { model: 'nature:tree_simple_dark', r: 0.5, h: 5.5, w: 3, zone: ['forest'] },
  { model: 'nature:tree_thin_dark', r: 0.4, h: 6, w: 2, zone: ['forest', 'frost'] },
  { model: 'nature:rock_largeA', r: 1.2, h: 1.0, w: 2, zone: ['forest', 'frost', 'ruin', 'ember'] },
  { model: 'nature:rock_tallB', r: 0.9, h: 2.2, w: 2, zone: ['forest', 'frost', 'ruin', 'ember'] },
  { model: 'nature:stump_oldTall', r: 0.6, h: 1.0, w: 1, zone: ['forest'] },
  { model: 'nature:log_large', r: 0.9, h: 0.8, w: 1, zone: ['forest', 'frost'] },
  { model: 'tree_dead_large', r: 0.6, h: 6.5, w: 3, zone: ['grave', 'ruin', 'frost', 'ember'] },
  { model: 'tree_dead_medium', r: 0.5, h: 5, w: 3, zone: ['grave', 'ruin', 'ember'] },
  { model: 'tree_pine_orange_large', r: 0.7, h: 7, w: 2, zone: ['grave'] },
  { model: 'gravestone', r: 0.6, h: 1.7, w: 3, zone: ['grave'] },
  { model: 'grave_A', r: 0.8, h: 1.3, w: 2, zone: ['grave', 'ruin'] },
  { model: 'grave_B', r: 0.8, h: 1.3, w: 2, zone: ['grave'] },
  { model: 'grave_A_destroyed', r: 0.8, h: 1.1, w: 1, zone: ['grave', 'ruin', 'ember'] },
  { model: 'pillar', r: 0.6, h: 3.2, w: 1, zone: ['grave', 'ruin', 'ruin', 'ember'] },
  { model: 'fence_pillar_broken', r: 0.5, h: 1.6, w: 1, zone: ['grave', 'ruin', 'ember'] },
  { model: 'coffin', r: 0.8, h: 0.8, w: 1, zone: ['grave'] },
];
export const propType = (m: string) => PROP_TYPES.find((t) => t.model === m);

// 큰 길 (소품을 놓지 않음)
export const pathX = (z: number) => MAPS.vale.pathX(z);
export function onPath(p: Vec, w = 3.5) {
  const m = mapOf(p);
  if (m.roads.some((r) => inRect(p, r, w - 2))) return true;
  return p.z < m.town.rect.minZ + 2 && Math.abs(p.x - m.pathX(p.z)) < w;
}
// 소품을 비워 둘 곳
const CLEAR: [Vec, number][] = [
  [SPOTS.bell, 6], [SPOTS.shrine, 7], [SPOTS.treasure, 3], [SPOTS.smuggler, 4], [SPOTS.lakeEcho, 4],
  ...BOSSES.map((b) => [b.home, 7] as [Vec, number]), ...PASSES.map((p) => [p.sign, 7] as [Vec, number]),
  ...Object.values(NODES).flat().map((v) => [v, 2.2] as [Vec, number]),
];
const keepClear = (p: Vec) => inRect(p, CAMP, 3) || inRect(p, BANDIT_CAMP, -2) || inRect(p, LAKE, -3) || CLEAR.some(([c, r]) => Math.hypot(c.x - p.x, c.z - p.z) < r);

// 잿빛 묘지·무덤의 횃불 기둥 (돌기둥 위 화로). 렌더러가 불꽃·조명을 붙인다
export const GRAVE_TORCHES: Vec[] = (() => {
  const out: Vec[] = [];
  for (let z = -26, i = 0; z > -76; z -= 8, i++) out.push({ x: MAPS.vale.pathX(z) + (i % 2 ? 4.6 : -4.6), z });
  for (let i = 0; i < 4; i++) out.push({ x: SPOTS.bell.x + Math.sin(i * 1.57) * 6.5, z: SPOTS.bell.z + Math.cos(i * 1.57) * 6.5 });
  out.push({ x: -7.5, z: -77 }, { x: 7.5, z: -77 }, { x: -9, z: -88 }, { x: 9, z: -88 });
  for (const [x, z] of [[-48, -30], [-22, -36], [26, -34], [48, -42], [-52, -56], [-14, -60], [22, -58], [52, -64], [-36, -70], [34, -72]]) out.push({ x, z });
  return out;
})();

// 잿불 황무지의 용암 웅덩이 (시드로 늘 같은 자리)
export const LAVA_POOLS: { x: number; z: number; r: number; rot: number }[] = (() => {
  const rnd = seeded(808), out: { x: number; z: number; r: number; rot: number }[] = [], M = MAPS.ember;
  let guard = 0;
  while (out.length < 26 && guard++ < 3000) {
    const r = 2.2 + rnd() * 3.8, x = M.bounds.minX + 6 + rnd() * (M.bounds.maxX - M.bounds.minX - 12), z = -92 + rnd() * 130;
    if (Math.abs(x - M.pathX(z)) < r + 6 || Math.hypot(x - EX, z + 84) < 16) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 5)) continue;
    out.push({ x, z, r, rot: rnd() * 6 });
  }
  return out;
})();

export function makeProps(seed = 7): Prop[] {
  const rnd = seeded(seed);
  const props: Prop[] = [
    // 무덤 입구
    { pos: { x: -4, z: -78 }, r: 0.7, model: 'pillar', rot: 0, scale: 1.3 },
    { pos: { x: 4, z: -78 }, r: 0.7, model: 'pillar', rot: 0, scale: 1.3 },
    { pos: { x: 0, z: -93 }, r: 3.2, model: 'crypt', rot: 0, scale: 1 },
    // 얼음 왕좌: 기둥이 둘러싼 폐허
    ...[-1, 1].flatMap((s) => [-78, -86, -94].map((z) => ({ pos: { x: FX + s * 7, z }, r: 0.7, model: 'pillar', rot: 0, scale: 1.4 }))),
    // 묘지의 종탑
    ...[0, 1, 2, 3].map((i) => ({ pos: { x: SPOTS.bell.x + Math.sin(i * 1.57 + 0.78) * 2.4, z: SPOTS.bell.z + Math.cos(i * 1.57 + 0.78) * 2.4 }, r: 0.5, model: 'pillar', rot: 0, scale: 1.6 })),
    // 잊힌 사당: 무너진 기둥 고리
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ pos: { x: SPOTS.shrine.x + Math.sin(i * 1.047) * 4.5, z: SPOTS.shrine.z + Math.cos(i * 1.047) * 4.5 }, r: 0.5, model: i % 2 ? 'fence_pillar_broken' : 'pillar', rot: i, scale: 1 })),
    { pos: { ...SPOTS.shrine }, r: 0.8, model: 'gravestone', rot: 0, scale: 1.3 },
    ...GRAVE_TORCHES.map((t) => ({ pos: t, r: 0.55, model: 'pillar', rot: (t.x * 7) % 6, scale: 1, h: 2.1 })),
    // 보물이 묻힌 죽은 나무
    { pos: { x: SPOTS.treasure.x - 1.5, z: SPOTS.treasure.z - 1 }, r: 0.6, model: 'tree_dead_large', rot: 2, scale: 1.2 },
  ];
  const fill = (map: GameMap, zone: PropZone, z0: number, z1: number, want: number) => {
    const bag = PROP_TYPES.filter((t) => t.zone.includes(zone)).flatMap((t) => Array(t.w).fill(t));
    const b = map.bounds;
    let n = 0, guard = 0;
    while (n < want && guard++ < 6000) {
      const pos = { x: b.minX + 2 + rnd() * (b.maxX - b.minX - 4), z: z0 + rnd() * (z1 - z0) };
      if (onPath(pos, 4.5) || nearWaypoint(pos, 5) || keepClear(pos) || inTown(pos, 3)) continue;
      const t = bag[Math.floor(rnd() * bag.length)];
      const scale = 0.85 + rnd() * 0.4, r = t.r * scale;
      if (props.some((p) => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < p.r + r + 2.2)) continue;
      props.push({ pos, r, model: t.model, rot: rnd() * Math.PI * 2, scale }); n++;
    }
  };
  const V = MAPS.vale, F = MAPS.frost;
  fill(V, 'forest', -22, V.town.rect.minZ - 3, 190);
  fill(V, 'grave', -72, -22, 150);
  // 마을 바깥쪽 남·동·서 가장자리에도 나무를 둘러 숲 느낌을 준다
  const T = V.town.rect;
  for (let i = 0; i < 70; i++) {
    const side = i % 3;
    const pos = side === 0 ? { x: -60 + rnd() * 120, z: T.maxZ + 1.5 + rnd() * 3 }
      : side === 1 ? { x: T.maxX + 2 + rnd() * 28, z: T.minZ + rnd() * 60 } : { x: T.minX - 2 - rnd() * 28, z: T.minZ + rnd() * 60 };
    if (keepClear(pos) || props.some((p) => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < p.r + 2.5)) continue;
    const t = PROP_TYPES[Math.floor(rnd() * 5)];
    props.push({ pos, r: t.r, model: t.model, rot: rnd() * 6, scale: 0.9 + rnd() * 0.4 });
  }
  fill(F, 'frost', -30, 92, 210);
  fill(F, 'ruin', -98, -30, 130);
  // 잿불 황무지: 용암 웅덩이(들어갈 수 없음) + 바위·죽은 나무·무너진 기둥
  const E = MAPS.ember;
  for (const l of LAVA_POOLS) props.push({ pos: { x: l.x, z: l.z }, r: l.r * 0.82, model: 'lava', rot: l.rot, scale: l.r });
  fill(E, 'ember', -96, E.town.rect.minZ - 3, 220);
  // 고갯길: 바위 절벽 사이의 좁은 길 (표지판에서 지도 안쪽으로)
  for (const ps of PASSES) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const b = mapOf(ps.sign).bounds, inward = ps.sign.x < (b.minX + b.maxX) / 2 ? 1 : -1;
    props.push({ pos: { x: ps.sign.x - inward * (2 + k * 1.6), z: ps.sign.z + s * (5 + k * 0.8) }, r: 1.3, model: 'nature:rock_tallB', rot: k + s, scale: 1.6 + k * 0.3 });
  }
  // 야영지·도적 소굴 천막과 상자
  for (const t of TENTS) props.push({ pos: { x: t.x, z: t.z }, r: 1.6, model: 'tent', rot: t.rot, scale: 1, h: 2.4 });
  for (const [x, z, r] of CRATES) props.push({ pos: { x, z }, r: 0.6, model: 'village:Prop_Crate', rot: r, scale: 1, h: 0.6 });
  return props;
}
export interface Tent { x: number; z: number; rot: number; color: number }
export const TENTS: Tent[] = [
  { x: -46, z: 9, rot: 0.4, color: 0x7a6a4a }, { x: -46, z: 16, rot: -0.3, color: 0x6a7a4a }, { x: -37, z: 17, rot: 3.3, color: 0x7a6a4a },
  { x: 41, z: 0, rot: 0.6, color: 0x5a2a22 }, { x: 56, z: 1, rot: -0.7, color: 0x4a2a2a }, { x: 42, z: 13, rot: 2.6, color: 0x5a3a2a }, { x: 57, z: 13, rot: -2.4, color: 0x4a2a22 },
];
const CRATES: [number, number, number][] = [[-40, 7, 0.3], [-39.2, 6.3, 0.9], [47, -2, 0.2], [48, -1, 0.7], [53, 15, 0.4], [44, 8, 1.1]];
export const CAMPFIRES: Vec[] = [{ x: -42, z: 11 }, { x: 49, z: 7 }, { x: FX, z: 66 }, { x: EX, z: 66 }];

// 충돌용 사각형: 건물 + 울타리 (문만 열려 있음) + 광장 장식
export function makeWalls(): Rect[] {
  const rects: Rect[] = BUILDINGS.map((b) => ({ minX: b.x - b.w - 0.3, maxX: b.x + b.w + 0.3, minZ: b.z - b.d - 0.3, maxZ: b.z + b.d + 0.3 }));
  for (const b of CITY_BUILDINGS) { const h = b.s * 0.82; rects.push({ minX: b.x - h, maxX: b.x + h, minZ: b.z - h, maxZ: b.z + h }); }
  const t = 0.4;
  for (const tw of TOWNS) {
    const R = tw.rect;
    rects.push(tw.obstacle);
    // 네 변: 문이 있는 변은 문 양옆만 막는다
    const side = (s: Gate['side'], a0: number, a1: number, fixed: number, horiz: boolean) => {
      const cuts = tw.gates.filter((g) => g.side === s).map((g) => [g.at - g.half, g.at + g.half]).sort((a, b) => a[0] - b[0]);
      let cur = a0;
      for (const [c0, c1] of [...cuts, [a1, a1]]) {
        if (c0 > cur) rects.push(horiz ? { minX: cur, maxX: c0, minZ: fixed - t, maxZ: fixed + t } : { minX: fixed - t, maxX: fixed + t, minZ: cur, maxZ: c0 });
        cur = c1;
      }
    };
    side('n', R.minX, R.maxX, R.minZ, true); side('s', R.minX, R.maxX, R.maxZ, true);
    side('w', R.minZ, R.maxZ, R.minX, false); side('e', R.minZ, R.maxZ, R.maxX, false);
  }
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

// 원형 충돌체를 소품·건물·울타리·맵 경계 밖으로 밀어낸다. monster=true 면 마을·야영지 전체가 벽이다.
export function resolve(pos: Vec, radius: number, props: Prop[], monster = false) {
  for (const p of props) {
    const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
    const d = Math.hypot(dx, dz), min = p.r + radius;
    if (d < min && d > 0.0001) { pos.x = p.pos.x + (dx / d) * min; pos.z = p.pos.z + (dz / d) * min; }
  }
  if (pos.x < -800) { collideDungeon(pos, radius); return; } // 심연: 벽 칸만 본다
  if (monster) for (const r of SAFE_RECTS) pushOutRect(pos, radius, r);
  else if (inTown(pos, 2)) for (const w of WALLS) pushOutRect(pos, radius, w);
  const b = mapOf(pos).bounds;
  pos.x = Math.max(b.minX + radius, Math.min(b.maxX - radius, pos.x));
  pos.z = Math.max(b.minZ + radius, Math.min(b.maxZ - radius, pos.z));
}

// 충돌 없는 장식 (뼈, 해골, 버섯, 덤불 등) — 렌더러 전용
export function makeDecor(seed = 21) {
  const rnd = seeded(seed), list: { model: string; pos: Vec; rot: number; scale: number }[] = [];
  const grave = ['skull', 'bone_A', 'bone_B', 'ribcage', 'candle_triple', 'gravemarker_A', 'gravemarker_B', 'fence_broken'];
  const forest = ['nature:mushroom_redGroup', 'nature:mushroom_tanGroup', 'nature:plant_bushDetailed', 'nature:plant_bushDetailed', 'nature:stone_tallB', 'nature:log', 'nature:stump_old'];
  const frost = ['nature:stone_tallB', 'nature:plant_bushDetailed', 'nature:log', 'nature:stump_old', 'skull', 'bone_A'];
  const ember = ['skull', 'bone_A', 'bone_B', 'ribcage', 'nature:stone_tallB', 'gravemarker_B', 'candle_triple'];
  for (const m of Object.values(MAPS)) {
    if (!OUTDOOR(m)) continue;
    const b = m.bounds;
    for (let i = 0; i < 380; i++) {
      const pos = { x: b.minX + 1 + rnd() * (b.maxX - b.minX - 2), z: b.minZ + 4 + rnd() * (m.town.rect.minZ - 2 - b.minZ - 4) };
      if (onPath(pos, 2.5) || nearWaypoint(pos, 3) || inSafe(pos, 1) || inRect(pos, LAKE, -2) || LAVA_POOLS.some((l) => Math.hypot(l.x - pos.x, l.z - pos.z) < l.r + 0.5)) continue;
      const z = zoneAt(pos).id;
      const kinds = m.theme === 'ember' ? ember : m.snow ? frost : z === 'forest' || z === 'banditCamp' ? forest : grave;
      list.push({ model: kinds[Math.floor(rnd() * kinds.length)], pos, rot: rnd() * Math.PI * 2, scale: 0.8 + rnd() * 0.5 });
    }
  }
  return list;
}

// ───────── 몬스터 서식지 ─────────
// 몬스터는 플레이어 주변에 마구 생기지 않고, 지도 곳곳의 정해진 무리 자리(캠프)에 산다.
// 서식지마다 사는 몬스터가 다르다 (서쪽 숲은 늑대, 동쪽 숲은 도적 …).
// 무리를 모두 쓰러뜨리면 respawn 초 뒤, 플레이어가 멀리 있을 때 다시 채워진다.
export type PackSlot = [MonsterKind, number, number]; // [종류, 최소, 최대]
export interface Territory {
  id: string; name: string; map: MapId; rect: Rect; spacing: number; fill: number;
  packs: PackSlot[][];             // 무리 구성 후보 (하나를 고른다)
  unless?: string; alt?: PackSlot[][]; // 이 플래그가 켜지면 alt 무리로 바뀐다 (없으면 비어 버림)
  respawn: number;
}
const V = { minX: -68, maxX: 68 }, Fx = { minX: FX - 68, maxX: FX + 68 };
export const TERRITORIES: Territory[] = [
  // 잿불 골짜기 · 속삭이는 숲
  { id: 'meadow', name: '마을 밖 들판', map: 'vale', rect: { minX: V.minX, maxX: V.maxX, minZ: 20, maxZ: 31 }, spacing: 18, fill: 0.5,
    packs: [[['wolf', 1, 2]]], respawn: 70 },
  { id: 'wolfDen', name: '늑대 굴 숲', map: 'vale', rect: { minX: V.minX, maxX: -14, minZ: -22, maxZ: 20 }, spacing: 13, fill: 0.85,
    packs: [[['wolf', 2, 3]], [['wolf', 3, 4]]], respawn: 90 },
  { id: 'banditWoods', name: '도적의 숲길', map: 'vale', rect: { minX: 14, maxX: V.maxX, minZ: -22, maxZ: 20 }, spacing: 13, fill: 0.85,
    packs: [[['bandit', 1, 2], ['banditArcher', 1, 1]], [['bandit', 2, 2]], [['banditArcher', 1, 2]]],
    unless: 'banditsGone', alt: [[['wolf', 1, 2]]], respawn: 100 },
  { id: 'roadForest', name: '숲길', map: 'vale', rect: { minX: -14, maxX: 14, minZ: -22, maxZ: 20 }, spacing: 18, fill: 0.5,
    packs: [[['wolf', 1, 2]]], respawn: 90 },
  // 잿빛 묘지
  { id: 'graveWest', name: '무너진 묘역', map: 'vale', rect: { minX: V.minX, maxX: -12, minZ: -72, maxZ: -22 }, spacing: 14, fill: 0.85,
    packs: [[['minion', 2, 3]], [['minion', 2, 2], ['caster', 1, 1]]], respawn: 100 },
  { id: 'graveEast', name: '추적자의 골짜기', map: 'vale', rect: { minX: 12, maxX: V.maxX, minZ: -72, maxZ: -22 }, spacing: 14, fill: 0.85,
    packs: [[['stalker', 2, 3]], [['stalker', 1, 2], ['minion', 1, 1]]], respawn: 100 },
  { id: 'graveRoad', name: '주술사의 길', map: 'vale', rect: { minX: -12, maxX: 12, minZ: -72, maxZ: -22 }, spacing: 18, fill: 0.7,
    packs: [[['caster', 1, 2], ['minion', 1, 1]]], respawn: 100 },
  { id: 'crypt', name: '무덤 앞뜰', map: 'vale', rect: { minX: V.minX, maxX: V.maxX, minZ: -96, maxZ: -72 }, spacing: 17, fill: 0.8,
    packs: [[['minion', 2, 2], ['stalker', 1, 1], ['caster', 1, 1]], [['stalker', 2, 3]]], respawn: 110 },
  // 서리송곳 고원
  { id: 'passWolves', name: '고갯마루', map: 'frost', rect: { minX: Fx.minX, maxX: Fx.maxX, minZ: 50, maxZ: 90 }, spacing: 18, fill: 0.7,
    packs: [[['frostWolf', 2, 3]]], respawn: 100 },
  { id: 'raiderCamp', name: '약탈자 숙영지', map: 'frost', rect: { minX: Fx.minX, maxX: FX - 4, minZ: -30, maxZ: 50 }, spacing: 17, fill: 0.85,
    packs: [[['raider', 1, 2], ['raiderArcher', 1, 1]], [['raider', 2, 3]], [['raiderArcher', 2, 2]]], respawn: 110 },
  { id: 'frostwoodEast', name: '서리늑대 사냥터', map: 'frost', rect: { minX: FX + 4, maxX: Fx.maxX, minZ: -30, maxZ: 50 }, spacing: 17, fill: 0.85,
    packs: [[['frostWolf', 2, 4]], [['frostWolf', 2, 2], ['wraith', 1, 1]]], respawn: 100 },
  { id: 'lake', name: '얼어붙은 호수', map: 'frost', rect: LAKE, spacing: 12, fill: 0.9,
    packs: [[['wraith', 1, 3]]], respawn: 120 },
  { id: 'ruins', name: '서리 폐허', map: 'frost', rect: { minX: Fx.minX, maxX: Fx.maxX, minZ: -96, maxZ: -30 }, spacing: 16, fill: 0.85,
    packs: [[['frostKnight', 1, 2], ['wraith', 1, 1]], [['frostKnight', 2, 2]], [['wraith', 2, 3]]], respawn: 120 },
  // 잿불 황무지
  { id: 'scorched', name: '그을린 평원', map: 'ember', rect: { minX: EX - 68, maxX: EX + 68, minZ: 0, maxZ: 52 }, spacing: 16, fill: 0.85,
    packs: [[['hellhound', 2, 4]], [['cultist', 2, 2], ['cultistArcher', 1, 1]], [['imp', 2, 3]]], respawn: 110 },
  { id: 'lavaFields', name: '용암 들판', map: 'ember', rect: { minX: EX - 68, maxX: EX + 68, minZ: -45, maxZ: 0 }, spacing: 16, fill: 0.85,
    packs: [[['imp', 2, 3], ['magmaGolem', 0, 1]], [['magmaGolem', 1, 1], ['hellhound', 1, 2]], [['cultistArcher', 2, 2], ['cultist', 1, 1]]], respawn: 120 },
  { id: 'citadel', name: '잿빛 성채', map: 'ember', rect: { minX: EX - 68, maxX: EX + 68, minZ: -96, maxZ: -45 }, spacing: 15, fill: 0.9,
    packs: [[['cinderKnight', 2, 3]], [['cinderKnight', 1, 2], ['imp', 1, 2]], [['magmaGolem', 1, 2]]], respawn: 130 },
];

export interface SpawnCamp { id: number; pos: Vec; terr: Territory; pack: PackSlot[]; alt?: PackSlot[] }
let campCache: SpawnCamp[] | null = null;
// 캠프 자리는 항상 같다 (시드 난수). 서식지마다 격자를 깔고 칸마다 한 자리를 흔들어 고른다.
export function spawnCamps(): SpawnCamp[] {
  if (campCache) return campCache;
  const rnd = seeded(99), out: SpawnCamp[] = [];
  const blocked = (p: Vec) => inSafe(p, 8) || onPath(p, 4) || nearWaypoint(p, 8) || BOSSES.some((b) => Math.hypot(b.home.x - p.x, b.home.z - p.z) < 11)
    || PASSES.some((s) => Math.hypot(s.sign.x - p.x, s.sign.z - p.z) < 8) || Object.values(SPOTS).some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 6)
    || NPCS.some((n) => Math.hypot(n.pos.x - p.x, n.pos.z - p.z) < 10);
  for (const t of TERRITORIES) {
    const r = t.rect, s = t.spacing;
    for (let x = r.minX + s / 2; x < r.maxX; x += s) for (let z = r.minZ + s / 2; z < r.maxZ; z += s) {
      if (rnd() > t.fill) continue;
      const pos = { x: x + (rnd() - 0.5) * s * 0.6, z: z + (rnd() - 0.5) * s * 0.6 };
      if (!inRect(pos, r) || blocked(pos)) continue;
      if (t.id !== 'lake' && inRect(pos, LAKE, 2)) continue;
      if (LAVA_POOLS.some((l) => Math.hypot(l.x - pos.x, l.z - pos.z) < l.r + 3)) continue;
      const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
      out.push({ id: out.length, pos, terr: t, pack: pick(t.packs), alt: t.alt ? pick(t.alt) : undefined });
    }
  }
  return (campCache = out);
}
export const territoryAt = (p: Vec) => TERRITORIES.find((t) => t.map === mapOf(p).id && inRect(p, t.rect)) ?? null;
