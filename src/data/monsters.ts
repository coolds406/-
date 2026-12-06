import type { MonsterKind } from '../core/types';

export interface MonsterDef {
  kind: MonsterKind;
  name: string;
  hp: number; atk: number; def: number; speed: number;
  radius: number; range: number; attackCd: number; xp: number;
  ranged?: boolean;
  shot?: number;   // 원거리 공격 색
  family: 'undead' | 'beast' | 'human';
}

// 레벨에 따라 체력·공격력이 오른다 (game.ts의 makeMonster 참고). 어디에 나오는지는 world.ts의 ZONES가 정한다.
export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  // 잿빛 묘지: 잠든 왕의 병사들이 해골이 되어 깨어난다
  minion:  { kind: 'minion',  name: '해골 졸병',   hp: 40,  atk: 7,  def: 2, speed: 2.6, radius: 0.55, range: 1.5, attackCd: 1.4, xp: 8,  family: 'undead' },
  stalker: { kind: 'stalker', name: '해골 추적자', hp: 32,  atk: 6,  def: 1, speed: 4.4, radius: 0.5,  range: 1.4, attackCd: 0.9, xp: 9,  family: 'undead' },
  caster:  { kind: 'caster',  name: '해골 주술사', hp: 30,  atk: 9,  def: 1, speed: 2.6, radius: 0.5,  range: 9,   attackCd: 2.2, xp: 12, ranged: true, shot: 0x9dff7a, family: 'undead' },
  warden:  { kind: 'warden',  name: '무덤 수호자', hp: 900, atk: 22, def: 6, speed: 2.7, radius: 1.4,  range: 3.4, attackCd: 2.6, xp: 300, family: 'undead' },
  // 속삭이는 숲: 잿가루에 사나워진 늑대와 길목을 노리는 도적
  wolf:        { kind: 'wolf',        name: '잿빛 늑대',    hp: 30,  atk: 6,  def: 1, speed: 5.2, radius: 0.55, range: 1.3, attackCd: 1.1, xp: 8,   family: 'beast' },
  alphaWolf:   { kind: 'alphaWolf',   name: '잿송곳니',     hp: 520, atk: 15, def: 3, speed: 5.6, radius: 1.0,  range: 2.0, attackCd: 1.5, xp: 160, family: 'beast' },
  bandit:      { kind: 'bandit',      name: '숲 도적',      hp: 44,  atk: 8,  def: 3, speed: 3.7, radius: 0.5,  range: 1.5, attackCd: 1.3, xp: 10,  family: 'human' },
  banditArcher:{ kind: 'banditArcher',name: '도적 궁수',    hp: 32,  atk: 8,  def: 1, speed: 3.5, radius: 0.5,  range: 10,  attackCd: 2.1, xp: 11,  ranged: true, shot: 0xffd8a0, family: 'human' },
  banditChief: { kind: 'banditChief', name: '「붉은 손」 바르칸', hp: 700, atk: 19, def: 6, speed: 3.6, radius: 0.9, range: 2.4, attackCd: 2.0, xp: 220, family: 'human' },
  // 서리송곳 고원
  frostWolf:   { kind: 'frostWolf',   name: '서리늑대',     hp: 40,  atk: 7,  def: 2, speed: 5.3, radius: 0.55, range: 1.3, attackCd: 1.1, xp: 9,   family: 'beast' },
  raider:      { kind: 'raider',      name: '서리 약탈자',  hp: 54,  atk: 9,  def: 4, speed: 3.5, radius: 0.55, range: 1.6, attackCd: 1.4, xp: 11,  family: 'human' },
  raiderArcher:{ kind: 'raiderArcher',name: '약탈자 궁수',  hp: 38,  atk: 9,  def: 2, speed: 3.4, radius: 0.5,  range: 10,  attackCd: 2.0, xp: 12,  ranged: true, shot: 0xd0e8ff, family: 'human' },
  wraith:      { kind: 'wraith',      name: '얼음 망령',    hp: 36,  atk: 10, def: 2, speed: 2.8, radius: 0.5,  range: 9,   attackCd: 2.2, xp: 12,  ranged: true, shot: 0x8ad8ff, family: 'undead' },
  frostKnight: { kind: 'frostKnight', name: '얼어붙은 기사', hp: 72,  atk: 11, def: 6, speed: 2.7, radius: 0.8,  range: 2.0, attackCd: 1.8, xp: 15,  family: 'undead' },
  frostLord:   { kind: 'frostLord',   name: '서리 군주',    hp: 1500,atk: 30, def: 9, speed: 2.9, radius: 1.5,  range: 3.6, attackCd: 2.4, xp: 700, family: 'undead' },
};
