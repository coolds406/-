import type { BranchDef, ClassId, SkillDef } from '../core/types';

// 전직: Lv.10이 되면 직업마다 세 갈래 중 하나를 고른다.
// 갈래마다 새 액티브 4개(Lv.10·13·16·20)와 패시브 2개(Lv.11·15), 전직 즉시 붙는 능력치 보너스가 있다.
// 고른 뒤에도 골드를 내고 다른 갈래로 바꿀 수 있다 (갈래 스킬에 쓴 포인트는 돌려받는다).
export const ADV_LEVEL = 10;

const A = (o: Omit<SkillDef, 'icon' | 'type'>): SkillDef => ({ type: 'active', ...o, icon: o.id });
const P = (id: string, name: string, req: number, desc: string, passive: SkillDef['passive']): SkillDef =>
  ({ id, name, icon: id, type: 'passive', req, kind: 'buff', cd: 0, mp: 0, range: 0, power: 0, color: 0x9fb4d0, desc, role: 'buff', passive });

export const BRANCHES: Record<ClassId, BranchDef[]> = {
  warrior: [
    {
      id: 'guardian', name: '수호기사', role: '탱커', color: 0xffd86a,
      desc: '방패와 신성한 빛으로 버틴다. 적을 끌어모으고 쓰러지지 않는다.',
      perk: '방어력 +15%, 최대 체력 +10%', bonus: { defPct: 0.15, hpPct: 0.1 },
      skills: [
        A({ id: 'wg1', req: 10, name: '신성한 일격', kind: 'melee', cd: 4, mp: 12, range: 2.8, arc: 1.8, power: 3.0, selfHeal: 0.06, color: 0xffe08a, desc: '빛을 실은 일격. 맞히면 최대 체력의 6%를 회복한다', role: 'attack' }),
        A({ id: 'wg2', req: 13, name: '도발의 외침', kind: 'nova', cd: 10, mp: 15, range: 0, radius: 6, power: 1.2, slow: 3, guardT: 3, color: 0xffc860, desc: '주변 적을 끌어모아 둔화시키고 3초간 받는 피해를 줄인다', role: 'survival' }),
        A({ id: 'wg3', req: 16, name: '성역', kind: 'field', cd: 16, mp: 28, range: 0, radius: 4.5, duration: 6, power: 0.45, field: { every: 0.5, style: 'holy', heal: 0.015 }, color: 0xfff0a0, desc: '발밑에 6초간 성역을 펼친다. 안의 적은 불타고 나는 회복한다', role: 'survival' }),
        A({ id: 'wg4', req: 20, name: '천벌의 빛', kind: 'meteor', cd: 12, mp: 35, range: 12, radius: 5, power: 5.5, delay: 0.7, holy: true, color: 0xfff0a0, desc: '하늘에서 거대한 빛기둥을 내리꽂는다', role: 'aoe' }),
      ],
      passives: [
        P('wgp1', '수호의 맹세', 11, '방어력 +6% / 단계', { defPct: 0.06 }),
        P('wgp2', '신성한 가호', 15, '최대 체력 +5% / 단계', { hpPct: 0.05 }),
      ],
    },
    {
      id: 'berserker', name: '광전사', role: '근접 딜러', color: 0xff3a2a,
      desc: '자기 피를 대가로 폭발적인 힘을 낸다. 약해진 적을 끝장내는 데 강하다.',
      perk: '공격력 +15%, 생명력 흡수 +2%', bonus: { atkPct: 0.15, leech: 0.02 },
      skills: [
        A({ id: 'wb1', req: 10, name: '처형', kind: 'melee', cd: 5, mp: 10, range: 2.6, arc: 1.4, power: 3.2, execute: 1.5, color: 0xff5a3a, desc: '체력이 35% 아래인 적에게 2.5배 피해', role: 'attack' }),
        A({ id: 'wb2', req: 13, name: '광란의 연타', kind: 'melee', cd: 6, mp: 14, range: 2.6, arc: 2.4, power: 0.95, count: 4, color: 0xff7a4a, desc: '앞의 적들을 네 번 연달아 후려친다', role: 'attack' }),
        A({ id: 'wb3', req: 16, name: '피의 광기', kind: 'buff', buff: 'rage', cd: 20, mp: 0, range: 0, radius: 6, power: 0.6, duration: 8, hpCost: 0.12, color: 0xff2a1a, desc: '체력 12%를 바쳐 8초간 공격력 60% 증가', role: 'buff' }),
        A({ id: 'wb4', req: 20, name: '대지 파괴', kind: 'nova', cd: 9, mp: 25, range: 0, radius: 6, power: 4.2, hpCost: 0.06, shockFx: true, color: 0xff6a2a, desc: '체력 6%를 바쳐 땅을 부수고 주변을 날려 버린다', role: 'aoe' }),
      ],
      passives: [
        P('wbp1', '피의 갈증', 11, '생명력 흡수 +1% / 단계', { leech: 0.01 }),
        P('wbp2', '광기', 15, '공격력 +5% / 단계', { atkPct: 0.05 }),
      ],
    },
    {
      id: 'blademaster', name: '검성', role: '기동 딜러', color: 0x9fd8ff,
      desc: '검기를 날리고 바람처럼 베고 지나간다. 빠르고 치명적이다.',
      perk: '치명타 확률 +6%, 이동 속도 +8%', bonus: { crit: 0.06, speedPct: 0.08 },
      skills: [
        A({ id: 'wm1', req: 10, name: '질풍 베기', kind: 'dash', cd: 6, mp: 12, range: 9, radius: 1.6, power: 2.8, color: 0xbfe8ff, desc: '바람처럼 앞으로 베고 지나간다', role: 'mobility' }),
        A({ id: 'wm2', req: 13, name: '검기', kind: 'projectile', cd: 4, mp: 14, range: 12, power: 2.4, count: 3, spread: 0.35, pierce: true, color: 0x9fd8ff, desc: '관통하는 검기 세 줄기를 날린다', role: 'attack' }),
        A({ id: 'wm3', req: 16, name: '천검', kind: 'rain', cd: 11, mp: 26, range: 11, radius: 4, power: 1.4, hits: 8, color: 0xd8f0ff, desc: '하늘에서 검 여덟 자루가 쏟아진다', role: 'aoe' }),
        A({ id: 'wm4', req: 20, name: '무한 검무', kind: 'whirl', cd: 13, mp: 32, range: 0, radius: 3.8, power: 1.0, hits: 14, duration: 3, color: 0x8fd0ff, desc: '3초 동안 검의 폭풍이 되어 열네 번 벤다', role: 'aoe' }),
      ],
      passives: [
        P('wmp1', '검의 길', 11, '치명타 확률 +1.5% / 단계', { crit: 0.015 }),
        P('wmp2', '바람의 발', 15, '이동 속도 +3% / 단계', { speedPct: 0.03 }),
      ],
    },
  ],
  rogue: [
    {
      id: 'assassin', name: '암살자', role: '단일 폭딜', color: 0xc040ff,
      desc: '한 번에 하나씩, 확실하게. 치명타와 처형으로 강한 적을 순식간에 끝낸다.',
      perk: '치명타 피해 +30%, 치명타 확률 +5%', bonus: { critDmg: 0.3, crit: 0.05 },
      skills: [
        A({ id: 'ra1', req: 10, name: '급소 찌르기', kind: 'melee', cd: 6, mp: 12, range: 2.2, arc: 1.2, power: 3.0, sureCrit: true, color: 0xe0a0ff, desc: '반드시 치명타가 터지는 찌르기', role: 'attack' }),
        A({ id: 'ra2', req: 13, name: '암살', kind: 'leap', cd: 8, mp: 16, range: 10, power: 4.2, execute: 1.5, color: 0xa060ff, desc: '등 뒤로 나타나 찌른다. 약해진 적에게 2.5배 피해', role: 'mobility' }),
        A({ id: 'ra3', req: 16, name: '그림자 폭발', kind: 'blast', cd: 7, mp: 18, range: 10, radius: 3, power: 3.2, color: 0x9040ff, desc: '대상 주변에 어둠을 터뜨린다', role: 'aoe' }),
        A({ id: 'ra4', req: 20, name: '처형의 춤', kind: 'melee', cd: 10, mp: 30, range: 2.6, arc: 2.2, power: 1.0, count: 7, execute: 1.0, color: 0xd070ff, desc: '일곱 번 베어 들어간다. 약해진 적에게 2배 피해', role: 'attack' }),
      ],
      passives: [
        P('rap1', '냉혹함', 11, '치명타 피해 +8% / 단계', { critDmg: 0.08 }),
        P('rap2', '암살 본능', 15, '공격력 +5% / 단계', { atkPct: 0.05 }),
      ],
    },
    {
      id: 'shadowdancer', name: '그림자무희', role: '회피 · 연속 공격', color: 0x7a6aff,
      desc: '멈추지 않고 춤추듯 싸운다. 맞지 않고, 계속 벤다.',
      perk: '회피 +8%, 이동 속도 +10%', bonus: { dodge: 0.08, speedPct: 0.1 },
      skills: [
        A({ id: 'rs1', req: 10, name: '그림자 질주', kind: 'dash', cd: 5, mp: 10, range: 10, radius: 1.4, power: 2.2, color: 0x8a7aff, desc: '그림자가 되어 적 사이를 꿰뚫고 지나간다', role: 'mobility' }),
        A({ id: 'rs2', req: 13, name: '칼춤', kind: 'whirl', cd: 10, mp: 22, range: 0, radius: 3.2, power: 0.9, hits: 10, duration: 2.2, color: 0xb0a0ff, desc: '빙글빙글 돌며 주변을 열 번 벤다', role: 'aoe' }),
        A({ id: 'rs3', req: 16, name: '그림자 칼날', kind: 'projectile', cd: 5, mp: 16, range: 11, power: 1.8, count: 5, spread: 0.9, pierce: true, color: 0x9a8aff, desc: '관통하는 그림자 칼날 다섯 개', role: 'aoe' }),
        A({ id: 'rs4', req: 20, name: '환영 무도', kind: 'buff', buff: 'haste', cd: 20, mp: 25, range: 0, power: 0.4, duration: 8, color: 0x6a5aff, desc: '8초간 이동·공격 속도 40% 증가, 잠시 모습을 감춘다', role: 'buff' }),
      ],
      passives: [
        P('rsp1', '그림자 걸음', 11, '회피 +2% / 단계', { dodge: 0.02 }),
        P('rsp2', '무희의 발', 15, '이동 속도 +3% / 단계', { speedPct: 0.03 }),
      ],
    },
    {
      id: 'poisoner', name: '독술사', role: '지속 피해 · 범위', color: 0x7dff5a,
      desc: '독과 덫으로 전장을 오염시킨다. 적은 스스로 녹아내린다.',
      perk: '공격력 +8%, 최대 체력 +8%', bonus: { atkPct: 0.08, hpPct: 0.08 },
      skills: [
        A({ id: 'rv1', req: 10, name: '독침', kind: 'projectile', cd: 3, mp: 10, range: 11, power: 1.6, count: 3, spread: 0.4, dot: 3, color: 0x8aff5a, desc: '독침 세 개. 맞은 적은 3초간 독에 시달린다', role: 'attack' }),
        A({ id: 'rv2', req: 13, name: '독 덫', kind: 'field', cd: 9, mp: 16, range: 10, radius: 3, duration: 6, power: 0.35, slow: 1, field: { every: 0.5, style: 'poison' }, color: 0x7aff4a, desc: '대상 자리에 6초간 독 웅덩이를 깐다', role: 'aoe' }),
        A({ id: 'rv3', req: 16, name: '역병', kind: 'chain', cd: 6, mp: 18, range: 11, power: 1.6, count: 6, dot: 2.5, color: 0x9aff6a, desc: '적에서 적으로 여섯 번 옮아가는 역병', role: 'aoe' }),
        A({ id: 'rv4', req: 20, name: '맹독 구름', kind: 'field', cd: 16, mp: 30, range: 0, radius: 5.5, duration: 7, power: 0.55, dot: 2, field: { every: 0.5, style: 'poison' }, color: 0x6aff3a, desc: '주변에 7초간 맹독 구름을 퍼뜨린다', role: 'aoe' }),
      ],
      passives: [
        P('rvp1', '독 숙련', 11, '공격력 +4% / 단계', { atkPct: 0.04 }),
        P('rvp2', '해독 체질', 15, '최대 체력 +5% / 단계', { hpPct: 0.05 }),
      ],
    },
  ],
  archer: [
    {
      id: 'marksman', name: '명사수', role: '저격', color: 0xffe070,
      desc: '가장 멀리서, 가장 정확하게. 한 발 한 발이 치명상이다.',
      perk: '치명타 확률 +8%, 치명타 피해 +20%', bonus: { crit: 0.08, critDmg: 0.2 },
      skills: [
        A({ id: 'am1', req: 10, name: '저격', kind: 'projectile', cd: 5, mp: 14, range: 20, power: 5, pierce: true, color: 0xfff0a0, desc: '먼 곳까지 꿰뚫는 강력한 한 발', role: 'attack' }),
        A({ id: 'am2', req: 13, name: '관통 사격', kind: 'projectile', cd: 4, mp: 14, range: 15, power: 2.2, count: 3, spread: 0.12, pierce: true, color: 0xffe070, desc: '거의 한 줄로 날아가는 관통 화살 세 발', role: 'attack' }),
        A({ id: 'am3', req: 16, name: '집중', kind: 'buff', buff: 'rage', cd: 18, mp: 15, range: 0, radius: 4, power: 0.45, duration: 8, color: 0xffd040, desc: '8초간 공격력 45% 증가', role: 'buff' }),
        A({ id: 'am4', req: 20, name: '탄막', kind: 'volley', cd: 11, mp: 32, range: 15, power: 1.5, count: 14, color: 0xfff0a0, desc: '주변 적들에게 화살 열네 발을 퍼붓는다', role: 'aoe' }),
      ],
      passives: [
        P('amp1', '정조준', 11, '치명타 확률 +1.5% / 단계', { crit: 0.015 }),
        P('amp2', '숨 고르기', 15, '치명타 피해 +8% / 단계', { critDmg: 0.08 }),
      ],
    },
    {
      id: 'hunter', name: '사냥꾼', role: '덫 · 생존', color: 0xc8a060,
      desc: '숲에서 살아남는 법을 안다. 덫으로 묶고 독화살로 몰아붙인다.',
      perk: '최대 체력 +10%, 이동 속도 +8%', bonus: { hpPct: 0.1, speedPct: 0.08 },
      skills: [
        A({ id: 'ah1', req: 10, name: '올가미 덫', kind: 'field', cd: 8, mp: 12, range: 11, radius: 2.8, duration: 5, power: 0.3, slow: 2, field: { every: 0.5, style: 'trap' }, color: 0xd8b070, desc: '대상 자리에 덫을 깔아 5초간 묶어 둔다', role: 'survival' }),
        A({ id: 'ah2', req: 13, name: '폭발 덫', kind: 'blast', cd: 7, mp: 18, range: 11, radius: 3.6, power: 3.4, color: 0xff8a30, desc: '대상 발밑의 덫이 폭발한다', role: 'aoe' }),
        A({ id: 'ah3', req: 16, name: '독화살 비', kind: 'rain', cd: 10, mp: 24, range: 12, radius: 4, power: 1.0, hits: 8, dot: 1.5, color: 0x9ae36b, desc: '독화살 여덟 발을 비처럼 내린다', role: 'aoe' }),
        A({ id: 'ah4', req: 20, name: '사냥 개시', kind: 'buff', buff: 'haste', cd: 18, mp: 20, range: 0, power: 0.35, duration: 8, color: 0xd0e080, desc: '8초간 이동·공격 속도 35% 증가', role: 'buff' }),
      ],
      passives: [
        P('ahp1', '야생의 몸', 11, '최대 체력 +5% / 단계', { hpPct: 0.05 }),
        P('ahp2', '추적자', 15, '이동 속도 +3% / 단계', { speedPct: 0.03 }),
      ],
    },
    {
      id: 'spiritarcher', name: '정령궁수', role: '원소 범위', color: 0x8ad8ff,
      desc: '정령의 힘을 화살에 싣는다. 번개·불꽃·서리로 무리를 쓸어 낸다.',
      perk: '공격력 +10%, 최대 마나 +15%', bonus: { atkPct: 0.1, mpPct: 0.15 },
      skills: [
        A({ id: 'ae1', req: 10, name: '번개 화살', kind: 'chain', cd: 4, mp: 16, range: 13, power: 2.0, count: 5, color: 0xa8e8ff, desc: '맞은 적에서 다섯 번 튀는 번개 화살', role: 'aoe' }),
        A({ id: 'ae2', req: 13, name: '불꽃 화살비', kind: 'rain', cd: 10, mp: 26, range: 12, radius: 4.5, power: 1.3, hits: 8, color: 0xff7a30, desc: '불붙은 화살 여덟 발이 쏟아진다', role: 'aoe' }),
        A({ id: 'ae3', req: 16, name: '서리 폭풍', kind: 'field', cd: 13, mp: 28, range: 12, radius: 4.5, duration: 5, power: 0.5, slow: 1.5, field: { every: 0.5, style: 'frost' }, color: 0x9fe8ff, desc: '대상 자리에 5초간 눈보라를 일으켜 얼린다', role: 'aoe' }),
        A({ id: 'ae4', req: 20, name: '폭풍 화살', kind: 'projectile', cd: 9, mp: 30, range: 13, power: 2.0, count: 16, spread: Math.PI * 2, pierce: true, color: 0xc8f0ff, desc: '사방으로 폭풍 화살 열여섯 발', role: 'aoe' }),
      ],
      passives: [
        P('aep1', '정령 친화', 11, '최대 마나 +6% / 단계', { mpPct: 0.06 }),
        P('aep2', '원소 화살', 15, '공격력 +4% / 단계', { atkPct: 0.04 }),
      ],
    },
  ],
  mage: [
    {
      id: 'elementalist', name: '원소술사', role: '광역 마법', color: 0xff7a2e,
      desc: '불과 얼음과 번개. 전장 전체를 원소의 폭풍으로 덮는다.',
      perk: '공격력 +15%, 최대 마나 +10%', bonus: { atkPct: 0.15, mpPct: 0.1 },
      skills: [
        A({ id: 'me1', req: 10, name: '얼음 창', kind: 'projectile', cd: 3.5, mp: 16, range: 13, power: 3, pierce: true, slow: 2, color: 0x9fe8ff, desc: '꿰뚫는 얼음 창. 맞은 적은 2초간 얼어붙는다', role: 'attack' }),
        A({ id: 'me2', req: 13, name: '화염 폭풍', kind: 'field', cd: 11, mp: 28, range: 12, radius: 4.5, duration: 5, power: 0.6, field: { every: 0.5, style: 'fire' }, color: 0xff6a1a, desc: '대상 자리를 5초간 불바다로 만든다', role: 'aoe' }),
        A({ id: 'me3', req: 16, name: '번개 폭풍', kind: 'rain', cd: 12, mp: 32, range: 12, radius: 5, power: 1.4, hits: 10, bolt: true, color: 0xa8e0ff, desc: '대상 주변에 벼락이 열 번 떨어진다', role: 'aoe' }),
        A({ id: 'me4', req: 20, name: '대유성우', kind: 'meteor', cd: 16, mp: 50, range: 13, radius: 4.5, power: 4.5, delay: 1, count: 3, color: 0xff5a1a, desc: '유성 세 개를 적들 위로 떨어뜨린다', role: 'aoe' }),
      ],
      passives: [
        P('mep1', '원소 집중', 11, '공격력 +4% / 단계', { atkPct: 0.04 }),
        P('mep2', '마력 순환', 15, '마나 회복 +15% / 단계', { mpRegenPct: 0.15 }),
      ],
    },
    {
      id: 'priest', name: '사제', role: '치유 · 보호', color: 0xfff1a8,
      desc: '빛으로 지키고 빛으로 벌한다. 혼자서도 쓰러지지 않는 마법사.',
      perk: '최대 체력 +15%, 방어력 +15%', bonus: { hpPct: 0.15, defPct: 0.15 },
      skills: [
        A({ id: 'mh1', req: 10, name: '성스러운 빛', kind: 'nova', cd: 6, mp: 20, range: 0, radius: 5, power: 1.8, selfHeal: 0.15, holy: true, color: 0xffe890, desc: '주변을 빛으로 태우고 최대 체력의 15%를 회복', role: 'aoe' }),
        A({ id: 'mh2', req: 13, name: '신의 방벽', kind: 'buff', buff: 'barrier', cd: 18, mp: 30, range: 0, power: 0.9, duration: 12, color: 0xfff0b0, desc: '최대 체력 90%만큼 피해를 막는 방벽 (12초)', role: 'survival' }),
        A({ id: 'mh3', req: 16, name: '빛의 성역', kind: 'field', cd: 18, mp: 30, range: 0, radius: 5, duration: 8, power: 0.4, field: { every: 0.5, style: 'holy', heal: 0.02 }, color: 0xfff0a0, desc: '8초간 성역을 펼쳐 적을 태우고 나를 회복', role: 'survival' }),
        A({ id: 'mh4', req: 20, name: '심판', kind: 'meteor', cd: 10, mp: 35, range: 12, radius: 5, power: 5, delay: 0.6, holy: true, color: 0xfff6c0, desc: '하늘의 심판이 빛기둥으로 떨어진다', role: 'aoe' }),
      ],
      passives: [
        P('mhp1', '믿음', 11, '최대 체력 +5% / 단계', { hpPct: 0.05 }),
        P('mhp2', '축복', 15, '방어력 +6% / 단계', { defPct: 0.06 }),
      ],
    },
    {
      id: 'warlock', name: '흑마법사', role: '저주 · 흡혈', color: 0x9b4dff,
      desc: '금지된 마법. 적의 생명을 빼앗아 내 것으로 만든다.',
      perk: '생명력 흡수 +3%, 공격력 +10%', bonus: { leech: 0.03, atkPct: 0.1 },
      skills: [
        A({ id: 'mw1', req: 10, name: '뼈의 창', kind: 'projectile', cd: 3.5, mp: 16, range: 12, power: 2.0, count: 3, spread: 0.3, pierce: true, color: 0xe8e0d0, desc: '관통하는 뼈의 창 세 개', role: 'attack' }),
        A({ id: 'mw2', req: 13, name: '저주의 늪', kind: 'field', cd: 12, mp: 24, range: 12, radius: 4, duration: 6, power: 0.45, slow: 1.5, dot: 1, field: { every: 0.5, style: 'dark' }, color: 0x8a3aff, desc: '대상 자리에 6초간 적을 잡아끄는 저주의 늪', role: 'aoe' }),
        A({ id: 'mw3', req: 16, name: '영혼 흡수', kind: 'drain', cd: 8, mp: 26, range: 0, radius: 6.5, power: 3.0, color: 0xb06aff, desc: '넓은 범위의 적에게서 생명을 크게 빼앗는다', role: 'aoe' }),
        A({ id: 'mw4', req: 20, name: '죽음의 파동', kind: 'nova', cd: 11, mp: 35, range: 0, radius: 7, power: 4.5, hpCost: 0.08, color: 0x7a2aff, desc: '체력 8%를 바쳐 죽음의 파동을 퍼뜨린다', role: 'aoe' }),
      ],
      passives: [
        P('mwp1', '어둠의 계약', 11, '생명력 흡수 +0.8% / 단계', { leech: 0.008 }),
        P('mwp2', '저주 숙련', 15, '공격력 +4% / 단계', { atkPct: 0.04 }),
      ],
    },
  ],
};

export const branchOf = (cls: ClassId, id?: string | null) => (id ? BRANCHES[cls].find((b) => b.id === id) : undefined);
// 갈래를 바꾸는 비용
export const respecCost = (level: number) => 300 + level * 60;
