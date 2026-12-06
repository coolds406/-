import type { ClassId, Item, Rarity, Slot } from './types';
import { pick } from './rng';

export const RARITY_NAME: Record<Rarity, string> = { common: '일반', magic: '마법', rare: '희귀', legendary: '전설' };
export const RARITY_COLOR: Record<Rarity, string> = { common: '#d9d4c7', magic: '#6aa8ff', rare: '#ffd84a', legendary: '#ff8a2a' };
const MULT: Record<Rarity, number> = { common: 1, magic: 1.35, rare: 1.8, legendary: 2.6 };
const PREFIX: Record<Rarity, string[]> = {
  common: ['낡은', '평범한', '튼튼한'],
  magic: ['날카로운', '단단한', '푸른빛'],
  rare: ['잿불의', '망령의', '폭풍의'],
  legendary: ['왕관 없는 왕의', '첫 불꽃의', '무덤지기의'],
};
const BASE: Record<ClassId, Record<Slot, string>> = {
  warrior: { weapon: '대검', armor: '판금 흉갑', ring: '반지' },
  rogue: { weapon: '쌍단검', armor: '가죽 갑옷', ring: '반지' },
  archer: { weapon: '장궁', armor: '사냥꾼 경갑', ring: '반지' },
  mage: { weapon: '지팡이', armor: '로브', ring: '반지' },
};

let itemId = Date.now() % 1e6;

export function rollRarity(bonus = 0): Rarity {
  const r = Math.random();
  if (r < 0.02 + bonus * 0.1) return 'legendary';
  if (r < 0.12 + bonus * 0.35) return 'rare';
  if (r < 0.42 + bonus * 0.3) return 'magic';
  return 'common';
}

// 가방 칸 크기와 그림 (디아블로 2처럼 아이템 모양대로 칸을 차지한다)
const ICON_SIZE: Record<string, [number, number]> = {
  i_sword: [1, 3], i_dagger: [1, 2], i_bow: [2, 3], i_staff: [1, 3], i_plate: [2, 3], i_leather: [2, 3], i_hunter: [2, 3], i_robe: [2, 3], i_ring: [1, 1],
};
export function itemIcon(i: Item): string {
  if (i.slot === 'ring') return 'i_ring';
  const n = i.name;
  if (i.slot === 'weapon') return n.includes('단검') ? 'i_dagger' : n.includes('궁') ? 'i_bow' : n.includes('지팡이') ? 'i_staff' : 'i_sword';
  return n.includes('판금') ? 'i_plate' : n.includes('가죽') ? 'i_leather' : n.includes('사냥꾼') ? 'i_hunter' : 'i_robe';
}
export const itemSize = (i: Item) => ICON_SIZE[itemIcon(i)] ?? [1, 1];

export function makeItem(cls: ClassId, ilvl: number, rarity: Rarity, slot: Slot = pick<Slot>(['weapon', 'armor', 'ring'])): Item {
  const m = MULT[rarity] * (0.85 + Math.random() * 0.3);
  const it: Item = { id: itemId++, name: `${pick(PREFIX[rarity])} ${BASE[cls][slot]}`, slot, rarity, ilvl, atk: 0, def: 0, hp: 0, crit: 0 };
  if (slot === 'weapon') { it.atk = Math.round(ilvl * 1.6 * m + 2); if (rarity !== 'common') it.crit = 0.01 * m; }
  if (slot === 'armor') { it.def = Math.round(ilvl * 0.9 * m + 1); it.hp = Math.round(ilvl * 6 * m); }
  if (slot === 'ring') { it.crit = 0.02 * m; it.atk = Math.round(ilvl * 0.5 * m); it.hp = Math.round(ilvl * 2 * m); }
  return it;
}

// 강화 단계에 따른 능력치 배율
export const plusMult = (plus = 0) => 1 + plus * 0.1 + Math.max(0, plus - 6) * 0.08;
// 실제 적용되는 능력치 (강화 반영)
export function eff(i: Item) {
  const m = plusMult(i.plus);
  return { atk: Math.round(i.atk * m), def: Math.round(i.def * m), hp: Math.round(i.hp * m), crit: i.crit };
}
export const itemScore = (i?: Item) => { if (!i) return 0; const e = eff(i); return e.atk * 2 + e.def * 1.5 + e.hp * 0.2 + e.crit * 400; };
export const sellPrice = (i: Item) => Math.round(itemScore(i) * 0.6 + 3);
export const buyPrice = (i: Item) => Math.round(sellPrice(i) * 4 + 10);
export const itemName = (i: Item) => `${i.plus ? `+${i.plus} ` : ''}${i.name}`;

// 강화: 단계별 성공 확률과 비용. +6 이상에서 실패하면 한 단계 내려간다.
export const ENH_RATE = [1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];
export const MAX_PLUS = 10;
export const enhanceCost = (i: Item) => Math.round((i.ilvl * 6 + 20) * MULT[i.rarity] * (1 + (i.plus ?? 0) * 0.6));

export function itemStats(i: Item) {
  const e = eff(i), s: string[] = [];
  if (e.atk) s.push(`공격력 +${e.atk}`);
  if (e.def) s.push(`방어력 +${e.def}`);
  if (e.hp) s.push(`체력 +${e.hp}`);
  if (e.crit) s.push(`치명타 +${(e.crit * 100).toFixed(1)}%`);
  return s.join(' · ');
}
