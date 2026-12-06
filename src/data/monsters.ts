import type { MonsterKind } from '../core/types';

export interface MonsterDef {
  kind: MonsterKind;
  name: string;
  hp: number; atk: number; def: number; speed: number;
  radius: number; range: number; attackCd: number; xp: number;
  ranged?: boolean;
  shot?: number;   // 원거리 공격 색
  family: 'undead' | 'beast' | 'human' | 'demon';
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
  // 잿불 황무지 (Lv.20~30): 땅 밑 불길에서 기어 나온 악마와 그들을 섬기는 광신도
  imp:          { kind: 'imp',          name: '잿불 임프',     hp: 34,  atk: 10, def: 2, speed: 4.0, radius: 0.45, range: 9,   attackCd: 1.9, xp: 13, ranged: true, shot: 0xff7a2a, family: 'demon' },
  hellhound:    { kind: 'hellhound',    name: '불꽃 사냥개',   hp: 44,  atk: 9,  def: 2, speed: 5.6, radius: 0.6,  range: 1.4, attackCd: 1.0, xp: 12, family: 'beast' },
  cultist:      { kind: 'cultist',      name: '잿불 광신도',   hp: 58,  atk: 11, def: 4, speed: 3.6, radius: 0.55, range: 1.6, attackCd: 1.3, xp: 13, family: 'human' },
  cultistArcher:{ kind: 'cultistArcher',name: '광신도 사수',   hp: 40,  atk: 11, def: 2, speed: 3.4, radius: 0.5,  range: 10,  attackCd: 2.0, xp: 13, ranged: true, shot: 0xffa050, family: 'human' },
  magmaGolem:   { kind: 'magmaGolem',   name: '용암 골렘',     hp: 140, atk: 16, def: 9, speed: 2.2, radius: 1.0,  range: 2.2, attackCd: 2.2, xp: 26, family: 'demon' },
  cinderKnight: { kind: 'cinderKnight', name: '잿불 기사',     hp: 82,  atk: 13, def: 7, speed: 2.9, radius: 0.8,  range: 2.0, attackCd: 1.7, xp: 17, family: 'undead' },
  cinderKing:   { kind: 'cinderKing',   name: '잿불 왕 이그니스', hp: 2200, atk: 38, def: 12, speed: 3.0, radius: 1.6, range: 3.8, attackCd: 2.3, xp: 1100, family: 'demon' },
  // 심연 (무작위 던전)
  ghoul:        { kind: 'ghoul',        name: '구울',          hp: 42,  atk: 9,  def: 2, speed: 4.6, radius: 0.5,  range: 1.4, attackCd: 0.9, xp: 11, family: 'undead' },
  shade:        { kind: 'shade',        name: '심연의 그림자', hp: 36,  atk: 11, def: 1, speed: 3.0, radius: 0.5,  range: 9,   attackCd: 2.1, xp: 12, ranged: true, shot: 0xb060ff, family: 'undead' },
  boneArcher:   { kind: 'boneArcher',   name: '해골 궁수',     hp: 34,  atk: 9,  def: 2, speed: 2.8, radius: 0.5,  range: 11,  attackCd: 2.0, xp: 11, ranged: true, shot: 0xe8e0d0, family: 'undead' },
  depthLord:    { kind: 'depthLord',    name: '심연의 감시자', hp: 1100, atk: 24, def: 8, speed: 2.8, radius: 1.4, range: 3.4, attackCd: 2.3, xp: 420, family: 'demon' },
};
