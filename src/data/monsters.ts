import type { MonsterKind } from '../core/types';

export interface MonsterDef {
  kind: MonsterKind;
  name: string;
  hp: number; atk: number; def: number; speed: number;
  radius: number; range: number; attackCd: number; xp: number;
  ranged?: boolean;
  weight: number; // 등장 비율
}

// 첫 지역: 잿빛 묘지 숲. 잠든 왕의 병사들이 해골이 되어 깨어난다.
// 레벨에 따라 체력·공격력이 오른다 (game.ts의 makeMonster 참고)
export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  minion:  { kind: 'minion',  name: '해골 졸병',   hp: 40,  atk: 7,  def: 2, speed: 2.6, radius: 0.55, range: 1.5, attackCd: 1.4, xp: 8,  weight: 5 },
  stalker: { kind: 'stalker', name: '해골 추적자', hp: 32,  atk: 6,  def: 1, speed: 4.4, radius: 0.5,  range: 1.4, attackCd: 0.9, xp: 9,  weight: 3 },
  caster:  { kind: 'caster',  name: '해골 주술사', hp: 30,  atk: 9,  def: 1, speed: 2.6, radius: 0.5,  range: 9,   attackCd: 2.2, xp: 12, ranged: true, weight: 2 },
  warden:  { kind: 'warden',  name: '무덤 수호자', hp: 900, atk: 22, def: 6, speed: 2.7, radius: 1.4,  range: 3.4, attackCd: 2.6, xp: 300, weight: 0 },
};
