import type { ClassDef, SkillDef } from '../core/types';
import { BRANCHES } from './branches';

// 직업 데이터. 밸런스 조정은 이 파일의 숫자만 바꾸면 된다.
// 스킬 배우는 레벨: 액티브 1·3·5·7·10·13·18·22·26·30, 패시브 2·4·8·12·24·28 (전직 스킬은 branches.ts)
const A = (o: Omit<SkillDef, 'icon'>): SkillDef => ({ type: 'active', ...o, icon: o.id });
const P = (id: string, name: string, req: number, desc: string, passive: SkillDef['passive']): SkillDef =>
  ({ id, name, icon: id, type: 'passive', req, kind: 'buff', cd: 0, mp: 0, range: 0, power: 0, color: 0x9fb4d0, desc, role: 'buff', passive });

export const MAX_RANK = 10;
export const rankMult = (r: number) => 1 + 0.15 * (Math.max(1, r) - 1);

export const CLASSES: ClassDef[] = [
  {
    branches: BRANCHES.warrior,
    id: 'warrior', name: '전사', title: '최전선의 방패이자 칼날', color: 0xc2523a,
    hp: 180, mp: 60, atk: 14, def: 8, speed: 5.2, crit: 0.08, critDmg: 1.6,
    growth: { hp: 22, mp: 4, atk: 2.4, def: 1.4 }, ranged: false,
    attack: A({ id: 'w0', name: '베기', kind: 'melee', cd: 0.55, mp: 0, range: 2.4, arc: 2.2, power: 1, color: 0xffd2a0, desc: '전방 부채꼴 베기', role: 'attack' }),
    skills: [
      A({ id: 'w1', req: 1, name: '강타', kind: 'melee', cd: 3, mp: 8, range: 2.8, arc: 1.6, power: 2.6, slow: 1.5, color: 0xffb060, desc: '무기를 내리쳐 큰 피해를 주고 적을 둔화시킨다', role: 'attack' }),
      A({ id: 'w2', req: 3, name: '회전베기', kind: 'nova', cd: 5, mp: 15, range: 0, radius: 3.6, power: 2.2, color: 0xff8a4c, desc: '주변의 모든 적을 벤다', role: 'aoe' }),
      A({ id: 'w3', req: 5, name: '방패 돌진', kind: 'dash', cd: 7, mp: 12, range: 7, radius: 1.4, power: 2.6, color: 0xffc36b, desc: '앞으로 돌진하며 경로의 적을 밀쳐낸다', role: 'mobility' }),
      A({ id: 'w4', req: 7, name: '철벽 함성', kind: 'buff', buff: 'guard', cd: 16, mp: 20, range: 0, radius: 5, power: 0.2, duration: 6, color: 0x7fb4ff, desc: '6초간 받는 피해 60% 감소, 체력 20% 회복', role: 'survival' }),
      A({ id: 'w5', req: 10, name: '대지 가르기', kind: 'leap', cd: 9, mp: 22, range: 9, radius: 4, power: 3.2, color: 0xff6a2a, desc: '적에게 뛰어올라 땅을 내리찍어 주변을 박살낸다', role: 'aoe' }),
      A({ id: 'w6', req: 13, name: '전쟁 함성', kind: 'buff', buff: 'rage', cd: 20, mp: 18, range: 0, radius: 6, power: 0.35, duration: 8, color: 0xff3a2a, desc: '8초간 공격력 35% 증가', role: 'buff' }),
      A({ id: 'w7', req: 18, name: '분노의 회오리', kind: 'whirl', cd: 12, mp: 30, range: 0, radius: 3.4, power: 1.1, hits: 8, duration: 2.4, color: 0xffa040, desc: '칼날 폭풍이 되어 회전하며 이동, 주변을 8번 벤다', role: 'aoe' }),
      A({ id: 'w8', req: 22, name: '대지진', kind: 'nova', cd: 11, mp: 34, range: 0, radius: 7, power: 3.6, slow: 2, shockFx: true, color: 0xff7a3a, desc: '땅을 내리찍어 넓은 범위를 뒤흔들고 적을 둔화시킨다', role: 'aoe' }),
      A({ id: 'w9', req: 26, name: '도끼 투척', kind: 'projectile', cd: 5, mp: 20, range: 13, power: 2.4, count: 3, spread: 0.5, pierce: true, color: 0xffc080, desc: '관통하는 도끼 세 자루를 부채꼴로 던진다', role: 'aoe' }),
      A({ id: 'w10', req: 30, name: '천둥 강타', kind: 'rain', cd: 14, mp: 40, range: 11, radius: 4.5, power: 2.2, hits: 6, bolt: true, color: 0xbad8ff, desc: '무기를 치켜들어 대상 지점에 벼락을 여섯 번 내리친다', role: 'aoe' }),
    ],
    passives: [
      P('wp1', '강인한 육체', 2, '최대 체력 +6% / 단계', { hpPct: 0.06 }),
      P('wp2', '무기 숙련', 4, '공격력 +4% / 단계', { atkPct: 0.04 }),
      P('wp3', '철갑 피부', 8, '방어력 +8% / 단계', { defPct: 0.08 }),
      P('wp4', '피의 갈망', 12, '준 피해의 1.5%를 체력으로 흡수 / 단계', { leech: 0.015 }),
      P('wp5', '불굴', 24, '초당 체력 회복 +0.2% / 단계', { hpRegen: 0.002 }),
      P('wp6', '전장의 리듬', 28, '재사용 대기시간 -2% / 단계', { cdr: 0.02 }),
    ],
    desc: '높은 체력과 방어력으로 적을 끌어안고 근접에서 큰 피해를 준다.',
  },
  {
    branches: BRANCHES.rogue,
    id: 'rogue', name: '도적', title: '그림자 속의 치명타', color: 0x6b5bd6,
    hp: 130, mp: 70, atk: 13, def: 4, speed: 6.4, crit: 0.25, critDmg: 2.0,
    growth: { hp: 15, mp: 5, atk: 2.6, def: 0.8 }, ranged: false,
    attack: A({ id: 'r0', name: '찌르기', kind: 'melee', cd: 0.38, mp: 0, range: 2.0, arc: 1.4, power: 0.85, color: 0xd6c8ff, desc: '빠른 단검 공격', role: 'attack' }),
    skills: [
      A({ id: 'r1', req: 1, name: '독 단검', kind: 'melee', cd: 3, mp: 8, range: 2.4, arc: 1.6, power: 1.4, dot: 2.0, color: 0x7dff5a, desc: '독을 바른 단검으로 찔러 3초간 독 피해', role: 'attack' }),
      A({ id: 'r2', req: 3, name: '난도질', kind: 'melee', cd: 4, mp: 12, range: 2.6, arc: 2.0, power: 0.9, count: 5, color: 0xb59bff, desc: '눈앞의 적을 5회 연속 벤다', role: 'attack' }),
      A({ id: 'r3', req: 5, name: '그림자 도약', kind: 'leap', cd: 6, mp: 14, range: 9, power: 2.8, color: 0x8f7bff, desc: '적의 등 뒤로 순간이동해 일격', role: 'mobility' }),
      A({ id: 'r4', req: 7, name: '은신', kind: 'buff', buff: 'stealth', cd: 14, mp: 18, range: 0, power: 0, duration: 4, color: 0x5a4c9e, desc: '4초간 적이 추적하지 못하고, 다음 공격은 반드시 치명타', role: 'survival' }),
      A({ id: 'r5', req: 10, name: '단검 폭풍', kind: 'projectile', cd: 6, mp: 18, range: 9, power: 1.2, count: 12, spread: Math.PI * 2, pierce: true, color: 0xe0d0ff, desc: '사방으로 단검 12자루를 던진다', role: 'aoe' }),
      A({ id: 'r6', req: 13, name: '연막탄', kind: 'nova', cd: 12, mp: 16, range: 0, radius: 4.5, power: 1.0, slow: 4, color: 0x8a8aa0, desc: '연막을 터뜨려 주변 적을 4초간 둔화', role: 'survival' }),
      A({ id: 'r7', req: 18, name: '죽음의 표식', kind: 'rain', cd: 14, mp: 30, range: 10, radius: 3.5, power: 1.3, hits: 6, color: 0xc040ff, desc: '대상 지점에 그림자 칼날이 6번 쏟아진다', role: 'aoe' }),
      A({ id: 'r8', req: 22, name: '독안개', kind: 'field', cd: 13, mp: 30, range: 0, radius: 4.5, duration: 6, power: 0.55, field: { every: 0.5, style: 'poison' }, slow: 1.5, color: 0x8aff5a, desc: '발밑에 6초간 독안개를 퍼뜨린다', role: 'aoe' }),
      A({ id: 'r9', req: 26, name: '그림자 연격', kind: 'chain', cd: 6, mp: 24, range: 10, power: 1.9, count: 7, color: 0xb060ff, desc: '그림자 칼날이 적 사이를 일곱 번 넘나든다', role: 'aoe' }),
      A({ id: 'r10', req: 30, name: '암살', kind: 'leap', cd: 10, mp: 32, range: 10, power: 6, sureCrit: true, color: 0xd040ff, desc: '적의 등 뒤로 파고들어 반드시 치명타인 일격을 꽂는다', role: 'attack' }),
    ],
    passives: [
      P('rp1', '급소 파악', 2, '치명타 확률 +1.5% / 단계', { crit: 0.015 }),
      P('rp2', '날렵함', 4, '이동 속도 +3% / 단계', { speedPct: 0.03 }),
      P('rp3', '치명 강화', 8, '치명타 피해 +8% / 단계', { critDmg: 0.08 }),
      P('rp4', '그림자 걸음', 12, '공격 회피 +2% / 단계', { dodge: 0.02 }),
      P('rp5', '독 숙련', 24, '공격력 +3% / 단계', { atkPct: 0.03 }),
      P('rp6', '그림자 순환', 28, '재사용 대기시간 -2% / 단계', { cdr: 0.02 }),
    ],
    desc: '빠른 몸놀림과 높은 치명타. 은신으로 위기를 벗어나고 급소를 노린다.',
  },
  {
    branches: BRANCHES.archer,
    id: 'archer', name: '궁수', title: '먼 곳에서 끝내는 자', color: 0x4f9a5a,
    hp: 120, mp: 80, atk: 13, def: 4, speed: 5.8, crit: 0.15, critDmg: 1.8,
    growth: { hp: 14, mp: 6, atk: 2.5, def: 0.8 }, ranged: true,
    attack: A({ id: 'a0', name: '사격', kind: 'projectile', cd: 0.5, mp: 0, range: 13, power: 1, color: 0xe8f5c8, desc: '화살 한 발', role: 'attack' }),
    skills: [
      A({ id: 'a1', req: 1, name: '강력한 사격', kind: 'projectile', cd: 3, mp: 8, range: 15, power: 2.6, pierce: true, color: 0xffe070, desc: '활시위를 끝까지 당겨 관통하는 화살을 쏜다', role: 'attack' }),
      A({ id: 'a2', req: 3, name: '부채 사격', kind: 'projectile', cd: 4.5, mp: 14, range: 13, power: 1.1, count: 7, spread: 1.0, pierce: true, color: 0xc8f07a, desc: '관통 화살 7발을 부채꼴로 쏜다', role: 'aoe' }),
      A({ id: 'a3', req: 5, name: '후방 도약', kind: 'dash', cd: 6, mp: 8, range: -6, radius: 0, power: 0, color: 0xdfffb0, desc: '뒤로 뛰어 거리를 벌린다', role: 'survival' }),
      A({ id: 'a4', req: 7, name: '화살비', kind: 'rain', cd: 8, mp: 20, range: 12, radius: 4, power: 0.9, hits: 6, color: 0x9be36b, desc: '지정 지점에 화살비를 6번 내린다', role: 'aoe' }),
      A({ id: 'a5', req: 10, name: '폭발 화살', kind: 'projectile', cd: 5, mp: 18, range: 14, radius: 3.2, power: 2.4, color: 0xff7030, desc: '맞으면 폭발하는 화살', role: 'aoe' }),
      A({ id: 'a6', req: 13, name: '얼음 화살', kind: 'projectile', cd: 6, mp: 16, range: 14, radius: 2.6, power: 1.8, slow: 3, count: 3, spread: 0.3, color: 0x8fe0ff, desc: '얼음 화살 3발, 맞은 주변 적을 3초간 얼린다', role: 'aoe' }),
      A({ id: 'a7', req: 18, name: '연속 사격', kind: 'volley', cd: 10, mp: 28, range: 14, power: 1.1, count: 10, color: 0xfff0a0, desc: '주변 적들에게 화살 10발을 연달아 쏜다', role: 'aoe' }),
      A({ id: 'a8', req: 22, name: '덫 설치', kind: 'field', cd: 12, mp: 24, range: 0, radius: 3.5, duration: 8, power: 0.9, field: { every: 0.6, style: 'trap' }, slow: 2, color: 0xd8c080, desc: '발밑에 8초간 쇠덫 지대를 깔아 들어온 적을 묶고 벤다', role: 'survival' }),
      A({ id: 'a9', req: 26, name: '번개 화살', kind: 'chain', cd: 5, mp: 22, range: 14, power: 2.0, count: 6, color: 0xa8e8ff, desc: '번개를 머금은 화살이 적 사이를 여섯 번 튄다', role: 'aoe' }),
      A({ id: 'a10', req: 30, name: '하늘을 덮는 화살', kind: 'rain', cd: 13, mp: 38, range: 13, radius: 6, power: 1.25, hits: 10, color: 0xfff0a0, desc: '넓은 지역에 화살비를 열 번 쏟아붓는다', role: 'aoe' }),
    ],
    passives: [
      P('ap1', '매의 눈', 2, '치명타 확률 +1.5% / 단계', { crit: 0.015 }),
      P('ap2', '궁술 숙련', 4, '공격력 +4% / 단계', { atkPct: 0.04 }),
      P('ap3', '바람 걸음', 8, '이동 속도 +3% / 단계', { speedPct: 0.03 }),
      P('ap4', '급소 사격', 12, '치명타 피해 +8% / 단계', { critDmg: 0.08 }),
      P('ap5', '사냥꾼의 직감', 24, '회피 +2% / 단계', { dodge: 0.02 }),
      P('ap6', '속사', 28, '재사용 대기시간 -2% / 단계', { cdr: 0.02 }),
    ],
    desc: '긴 사거리와 관통 사격. 적을 끌고 다니며 거리를 지키는 것이 핵심.',
  },
  {
    branches: BRANCHES.mage,
    id: 'mage', name: '마법사', title: '원소와 빛과 어둠을 다루는 자', color: 0x3f7fd9,
    hp: 110, mp: 140, atk: 15, def: 3, speed: 5.4, crit: 0.1, critDmg: 1.7,
    growth: { hp: 12, mp: 12, atk: 2.8, def: 0.6 }, ranged: true,
    attack: A({ id: 'm0', name: '마력탄', kind: 'projectile', cd: 0.6, mp: 0, range: 11, power: 1, color: 0x9fd0ff, desc: '마력 구체', role: 'attack' }),
    skills: [
      A({ id: 'm1', req: 1, name: '화염구', kind: 'projectile', cd: 3.5, mp: 14, range: 12, radius: 3, power: 2.4, color: 0xff7a2e, desc: '부딪히면 폭발하는 화염구', role: 'aoe' }),
      A({ id: 'm2', req: 3, name: '치유의 빛', kind: 'heal', cd: 10, mp: 25, range: 0, radius: 3, power: 0.4, color: 0xfff1a8, desc: '최대 체력의 40% 회복', role: 'survival' }),
      A({ id: 'm3', req: 5, name: '연쇄 번개', kind: 'chain', cd: 4, mp: 18, range: 11, power: 1.8, count: 5, color: 0x9fe8ff, desc: '적 사이를 5번 튀는 번개', role: 'aoe' }),
      A({ id: 'm4', req: 7, name: '생명 흡수', kind: 'drain', cd: 7, mp: 22, range: 0, radius: 4.5, power: 1.8, color: 0x9b4dff, desc: '주변 적의 생명을 빨아들인다', role: 'aoe' }),
      A({ id: 'm5', req: 10, name: '서리 고리', kind: 'nova', cd: 8, mp: 22, range: 0, radius: 5, power: 1.6, slow: 3.5, color: 0x8fdcff, desc: '얼음 폭발로 주변 적에게 피해를 주고 얼린다', role: 'aoe' }),
      A({ id: 'm6', req: 13, name: '마나 보호막', kind: 'buff', buff: 'barrier', cd: 18, mp: 30, range: 0, power: 0.5, duration: 10, color: 0x6ab0ff, desc: '최대 체력 50%만큼 피해를 흡수하는 보호막 (10초)', role: 'survival' }),
      A({ id: 'm7', req: 18, name: '유성 낙하', kind: 'meteor', cd: 12, mp: 40, range: 12, radius: 5, power: 5, delay: 1, color: 0xff5a1a, desc: '하늘에서 거대한 유성을 떨어뜨린다', role: 'aoe' }),
      A({ id: 'm8', req: 22, name: '불바다', kind: 'field', cd: 12, mp: 36, range: 0, radius: 5, duration: 6, power: 0.7, field: { every: 0.5, style: 'fire' }, color: 0xff6a1a, desc: '주변을 6초간 불바다로 만든다', role: 'aoe' }),
      A({ id: 'm9', req: 26, name: '서리 폭풍', kind: 'rain', cd: 11, mp: 34, range: 12, radius: 5, power: 1.15, hits: 8, slow: 2, color: 0x9fe0ff, desc: '대상 지점에 얼음 덩어리가 여덟 번 쏟아지고 적을 얼린다', role: 'aoe' }),
      A({ id: 'm10', req: 30, name: '암흑 구체', kind: 'projectile', cd: 7, mp: 40, range: 13, radius: 4.5, power: 4.6, pierce: true, color: 0xa04aff, desc: '꿰뚫고 날아가며 닿는 곳마다 폭발하는 암흑 구체', role: 'aoe' }),
    ],
    passives: [
      P('mp1', '마력 증폭', 2, '최대 마나 +8% / 단계', { mpPct: 0.08 }),
      P('mp2', '주문 숙련', 4, '공격력 +4% / 단계', { atkPct: 0.04 }),
      P('mp3', '명상', 8, '마나 회복 +15% / 단계', { mpRegenPct: 0.15 }),
      P('mp4', '비전 갑옷', 12, '최대 체력 +6% / 단계', { hpPct: 0.06 }),
      P('mp5', '원소 조화', 24, '치명타 피해 +6% / 단계', { critDmg: 0.06 }),
      P('mp6', '시간 왜곡', 28, '재사용 대기시간 -2% / 단계', { cdr: 0.02 }),
    ],
    desc: '공격 마법, 치유, 흑마법을 모두 다룬다. 몸은 약하지만 범위 화력이 가장 강하다.',
  },
];

export const classById = (id: string) => CLASSES.find((c) => c.id === id) ?? CLASSES[0];
export const skillById = (cls: ClassDef, id: string) => [cls.attack, ...cls.skills, ...cls.passives, ...cls.branches.flatMap((b) => [...b.skills, ...b.passives])].find((s) => s.id === id);
export const iconUrl = (id: string) => `icons/${id}.webp`;
