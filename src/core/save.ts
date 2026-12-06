import type { ClassId, Item, Listing, Slot } from './types';
import type { Game } from './game';

// 저장은 이 파일 한 곳에서만 한다. 지금은 브라우저 localStorage,
// 모바일 앱으로 옮길 때는 여기만 기기 저장소(Capacitor Preferences)로 바꾸면 된다.
export interface SaveData {
  ver?: number;          // 저장 형식 버전 (온라인 이전·서버 이관 때 변환 기준)
  pid?: string;          // 이 기기의 플레이어 id (net/session.ts)
  level: number; xp: number; gold: number; potions: number; kills: number; bossCounter: number;
  equip: Partial<Record<Slot, Item>>;
  bag?: Item[];
  listings?: Listing[];
  ranks?: Record<string, number>;
  slots?: (string | null)[];
  skillPoints?: number;
  waypoints?: string[];
  branch?: string | null;
  abyssBest?: number;    // 심연에서 가장 깊이 내려간 층
  quests?: { active: { id: string; step: number; n: number; got: number[] }[]; done: string[]; flags: string[]; tracked?: string | null };
}

export const SAVE_VERSION = 2;
const pid = () => { try { return localStorage.getItem('ashen-realm:pid') ?? undefined; } catch { return undefined; } };
const KEY = (c: ClassId) => `ashen-realm:v1:${c}`;

export function loadSave(c: ClassId): SaveData | undefined {
  try {
    const raw = localStorage.getItem(KEY(c));
    return raw ? (JSON.parse(raw) as SaveData) : undefined;
  } catch { return undefined; }
}

export function writeSave(g: Game) {
  const p = g.player;
  const data: SaveData = { ver: SAVE_VERSION, pid: pid(), level: p.level, xp: p.xp, gold: p.gold, potions: p.potions, kills: p.kills, bossCounter: g.bossCounter, equip: p.equip,
    bag: p.bag, listings: g.market.filter((l) => l.mine), ranks: p.ranks, slots: p.slots, skillPoints: p.skillPoints, waypoints: [...g.waypoints], branch: p.branch, abyssBest: g.abyssBest,
    quests: { active: g.quests, done: [...g.done], flags: [...g.flags], tracked: g.tracked } };
  try { localStorage.setItem(KEY(p.cls.id), JSON.stringify(data)); } catch { /* 저장 불가 환경이면 무시 */ }
}

export function clearSave(c: ClassId) {
  try { localStorage.removeItem(KEY(c)); } catch { /* 무시 */ }
}
