import type { ClassId, Item, ItemSlot, PassiveStat, Rarity, Slot } from './types';
import { allMods, runeById, runeWordOf } from './runes';
import { pick, rand } from './rng';

// ───────── 아이템 ─────────
// 부위 7곳: 무기 · 투구 · 갑옷 · 장갑 · 장화 · 반지 · 목걸이
// 기본 장비는 직업마다 부위별 3단계(아이템 레벨 1~6 / 7~13 / 14~)가 있고 모양과 재질이 다르다.
// 마법·희귀·전설 등급은 무작위 추가 능력치(옵션)가 붙고, 세트 아이템은 모아 입으면 세트 효과가 켜진다.

export const SLOTS: Slot[] = ['weapon', 'helm', 'armor', 'gloves', 'boots', 'ring', 'amulet'];
export const SLOT_NAME: Record<ItemSlot, string> = { weapon: '무기', helm: '투구', armor: '갑옷', gloves: '장갑', boots: '장화', ring: '반지', amulet: '목걸이', rune: '룬' };
export const RARITY_NAME: Record<Rarity, string> = { common: '일반', magic: '마법', rare: '희귀', legendary: '전설', set: '세트' };
export const RARITY_COLOR: Record<Rarity, string> = { common: '#d9d4c7', magic: '#6aa8ff', rare: '#ffd84a', legendary: '#ff8a2a', set: '#5ae07a' };
const MULT: Record<Rarity, number> = { common: 1, magic: 1.3, rare: 1.65, legendary: 2.2, set: 1.9 };
const MOD_COUNT: Record<Rarity, [number, number]> = { common: [0, 0], magic: [1, 2], rare: [3, 4], legendary: [4, 5], set: [0, 0] };

// 아이콘: [game-icons 그림, 재질]. 재질은 tools/build-icons.mjs의 MATS
export interface Base { name: string; icon: string; mat: string; size: [number, number] }
const B = (name: string, icon: string, mat: string, size: [number, number]): Base => ({ name, icon, mat, size });
const S1: [number, number] = [1, 1], S2: [number, number] = [2, 2], S3: [number, number] = [2, 3], W: [number, number] = [1, 3], D: [number, number] = [1, 2], BOW: [number, number] = [2, 3];

export const BASES: Record<ClassId, Partial<Record<Slot, Base[]>>> = {
  warrior: {
    weapon: [B('장검', 'broadsword', 'iron', W), B('대검', 'two-handed-sword', 'steel', W), B('왕의 검', 'relic-blade', 'gold', W)],
    helm: [B('철모', 'light-helm', 'iron', S2), B('기사 투구', 'visored-helm', 'steel', S2), B('군주의 투구', 'overlord-helm', 'dark', S2)],
    armor: [B('사슬 갑옷', 'layered-armor', 'iron', S3), B('판금 흉갑', 'breastplate', 'steel', S3), B('성기사 갑옷', 'chest-armor', 'gold', S3)],
    gloves: [B('가죽 장갑', 'gloves', 'leather', S2), B('강철 건틀릿', 'gauntlet', 'steel', S2), B('금빛 건틀릿', 'gauntlet', 'gold', S2)],
    boots: [B('가죽 장화', 'leather-boot', 'leather', S2), B('강철 장화', 'metal-boot', 'steel', S2), B('군주의 장화', 'steeltoe-boots', 'dark', S2)],
  },
  rogue: {
    weapon: [B('단검', 'plain-dagger', 'iron', D), B('굽은 단검', 'curvy-knife', 'steel', D), B('그림자 단검', 'broad-dagger', 'shadow', D)],
    helm: [B('두건', 'hood', 'leather', S2), B('복면 두건', 'executioner-hood', 'darkleather', S2), B('그림자 가면', 'ninja-mask', 'shadow', S2)],
    armor: [B('가죽 조끼', 'leather-vest', 'leather', S3), B('가죽 갑옷', 'leather-armor', 'darkleather', S3), B('그림자 갑옷', 'ninja-armor', 'shadow', S3)],
    gloves: [B('가죽 장갑', 'gloves', 'leather', S2), B('토시', 'bracers', 'darkleather', S2), B('그림자 토시', 'bracer', 'shadow', S2)],
    boots: [B('가죽 신', 'walking-boot', 'leather', S2), B('사냥 장화', 'leather-boot', 'darkleather', S2), B('그림자 장화', 'fur-boot', 'shadow', S2)],
  },
  archer: {
    weapon: [B('짧은 활', 'bow-arrow', 'wood', BOW), B('장궁', 'bow-arrow', 'darkwood', BOW), B('황금 활', 'bow-arrow', 'gold', BOW)],
    helm: [B('사냥 모자', 'robin-hood-hat', 'forest', S2), B('사냥꾼 두건', 'hood', 'forest', S2), B('매의 투구', 'crested-helmet', 'steel', S2)],
    armor: [B('경갑', 'armor-vest', 'leather', S3), B('사냥꾼 갑옷', 'leather-armor', 'forest', S3), B('바람 망토 갑옷', 'cape-armor', 'gold', S3)],
    gloves: [B('털장갑', 'winter-gloves', 'leather', S2), B('궁수 토시', 'bracers', 'forest', S2), B('매 건틀릿', 'gauntlet', 'steel', S2)],
    boots: [B('털 장화', 'fur-boot', 'leather', S2), B('숲 장화', 'leather-boot', 'forest', S2), B('바람 장화', 'walking-boot', 'gold', S2)],
  },
  mage: {
    weapon: [B('마법봉', 'lunar-wand', 'wood', W), B('지팡이', 'wizard-staff', 'arcane', W), B('수정 지팡이', 'crystal-wand', 'gold', W)],
    helm: [B('수련생 두건', 'hood', 'cloth', S2), B('마법 고깔', 'pointy-hat', 'arcane', S2), B('대마법사 두건', 'warlock-hood', 'shadow', S2)],
    armor: [B('수련생 로브', 'robe', 'cloth', S3), B('마도 로브', 'robe', 'arcane', S3), B('대마법사 로브', 'robe', 'gold', S3)],
    gloves: [B('천 장갑', 'gloves', 'cloth', S2), B('마도 토시', 'bracers', 'arcane', S2), B('룬 장갑', 'winter-gloves', 'gold', S2)],
    boots: [B('천 신', 'walking-boot', 'cloth', S2), B('마도 장화', 'leather-boot', 'arcane', S2), B('별빛 장화', 'chelsea-boot', 'gold', S2)],
  },
};
const JEWEL: Partial<Record<Slot, Base[]>> = {
  ring: [B('반지', 'ring', 'gold', S1), B('보석 반지', 'diamond-ring', 'gold', S1), B('힘의 반지', 'big-diamond-ring', 'arcane', S1)],
  amulet: [B('목걸이', 'primitive-necklace', 'leather', S1), B('보석 목걸이', 'gem-pendant', 'gold', S1), B('왕가의 목걸이', 'intricate-necklace', 'gold', S1)],
};
export const baseFor = (cls: ClassId, slot: Slot, tier: number): Base => (BASES[cls][slot] ?? JEWEL[slot]!)[Math.min(2, tier)];
export const tierOf = (ilvl: number) => (ilvl >= 14 ? 2 : ilvl >= 7 ? 1 : 0);
export const iconId = (icon: string, mat: string) => `x_${icon}_${mat}`;

// ───────── 추가 능력치 ─────────
// [이름, 표시 배율, 단위, 레벨 1 기준 값 범위, 레벨당 증가]
export const MOD_INFO: Record<PassiveStat, [string, number, string, number, number, number]> = {
  atkPct: ['공격력', 100, '%', 0.03, 0.07, 0.002], defPct: ['방어력', 100, '%', 0.04, 0.09, 0.003], hpPct: ['최대 체력', 100, '%', 0.03, 0.07, 0.002],
  mpPct: ['최대 마나', 100, '%', 0.05, 0.1, 0.003], crit: ['치명타 확률', 100, '%', 0.01, 0.025, 0.0006], critDmg: ['치명타 피해', 100, '%', 0.06, 0.14, 0.004],
  speedPct: ['이동 속도', 100, '%', 0.02, 0.05, 0.001], leech: ['생명력 흡수', 100, '%', 0.008, 0.02, 0.0005], dodge: ['회피', 100, '%', 0.01, 0.03, 0.0008],
  mpRegenPct: ['마나 회복', 100, '%', 0.1, 0.25, 0.006],
  mf: ['마법 아이템 발견', 100, '%', 0.06, 0.15, 0.004], gf: ['골드 획득', 100, '%', 0.1, 0.25, 0.006],
  hpRegen: ['초당 체력 회복', 100, '%', 0.002, 0.005, 0.0001], cdr: ['재사용 대기시간 감소', 100, '%', 0.02, 0.05, 0.001],
};
// 옵션 이름: 첫 옵션은 앞말(접두), 둘째 옵션은 뒷말(접미)이 된다 — 예) 날카로운 장검 · 여우의
const AFFIX: Record<PassiveStat, [string, string]> = {
  atkPct: ['날카로운', '힘의'], defPct: ['단단한', '거북의'], hpPct: ['튼튼한', '곰의'], mpPct: ['푸른', '현자의'], crit: ['정확한', '매의'],
  critDmg: ['잔인한', '처형자의'], speedPct: ['날랜', '여우의'], leech: ['굶주린', '흡혈귀의'], dodge: ['흐릿한', '그림자의'], mpRegenPct: ['맑은', '샘물의'],
  mf: ['운 좋은', '행운의'], gf: ['탐욕스러운', '상인의'], hpRegen: ['되살아나는', '트롤의'], cdr: ['재빠른', '시간의'],
};
// 희귀 아이템 이름: 두 낱말을 무작위로
const RARE_A = ['잿불', '망령', '폭풍', '서리', '피', '뼈', '그림자', '심연', '천둥', '해골', '까마귀', '늑대'];
const RARE_B = ['송곳니', '울음', '손길', '맹세', '사슬', '눈', '심장', '날개', '발톱', '속삭임', '왕관', '낫'];
export const TIER_NAME = ['', 'I', 'II', 'III', 'IV', 'V'];
// 부위마다 잘 붙는 옵션
const MOD_POOL: Record<Slot, PassiveStat[]> = {
  weapon: ['atkPct', 'crit', 'critDmg', 'leech', 'speedPct', 'cdr'], helm: ['hpPct', 'defPct', 'mpPct', 'mpRegenPct', 'mf', 'cdr', 'hpRegen'], armor: ['hpPct', 'defPct', 'dodge', 'hpRegen', 'mpPct'],
  gloves: ['atkPct', 'crit', 'leech', 'critDmg', 'gf'], boots: ['speedPct', 'dodge', 'defPct', 'mf', 'gf', 'hpRegen'], ring: ['crit', 'critDmg', 'atkPct', 'mpRegenPct', 'leech', 'mf', 'cdr'],
  amulet: ['hpPct', 'atkPct', 'mpPct', 'critDmg', 'speedPct', 'mf', 'gf', 'cdr', 'hpRegen'],
};
// 소켓: 부위마다 최대 개수. 일반 장비일수록 소켓이 잘 붙는다 (룬어 재료)
const MAX_SOCKETS: Partial<Record<Slot, number>> = { weapon: 3, armor: 4, helm: 3 };
const SOCKET_CHANCE: Record<Rarity, [number, number]> = { common: [0.35, 4], magic: [0.2, 2], rare: [0.12, 1], legendary: [0.15, 1], set: [0, 0] };
export const maxSockets = (it: Item) => (it.slot === 'rune' ? 0 : it.slot === 'weapon' ? Math.min(4, itemSize(it)[0] * itemSize(it)[1]) : MAX_SOCKETS[it.slot] ?? 0);
const LEGEND = ['왕관 없는 왕의', '첫 불꽃의', '무덤지기의', '별을 삼킨', '잊힌 신의', '심연을 본', '마지막 기사의'];

// ───────── 세트 ─────────
export interface SetPiece { slot: Slot; name: string }
export interface SetDef {
  id: string; name: string; cls: ClassId | null; minLv: number; mat: string; color: string; lore: string;
  pieces: SetPiece[];
  bonus: [number, Partial<Record<PassiveStat, number>>, string][]; // [필요 개수, 능력치, 설명]
}
const P = (slot: Slot, name: string): SetPiece => ({ slot, name });
export const SETS: SetDef[] = [
  { id: 'emberGuard', name: '잿불 파수꾼', cls: 'warrior', minLv: 4, mat: 'ember', color: '#ff8a3a', lore: '잿불 마을을 처음 지켰던 파수꾼들의 갑주',
    pieces: [P('weapon', '파수꾼의 대검'), P('helm', '파수꾼의 투구'), P('armor', '파수꾼의 흉갑'), P('gloves', '파수꾼의 건틀릿'), P('boots', '파수꾼의 장화')],
    bonus: [[2, { defPct: 0.15 }, '방어력 +15%'], [3, { hpPct: 0.15 }, '최대 체력 +15%'], [5, { atkPct: 0.2, leech: 0.03 }, '공격력 +20%, 생명력 흡수 +3%']] },
  { id: 'frostTitan', name: '서리 거인의 유산', cls: 'warrior', minLv: 13, mat: 'frost', color: '#8ad8ff', lore: '서리 군주에게 맞섰던 거인 전사의 유품',
    pieces: [P('weapon', '거인의 얼음 대검'), P('helm', '거인의 왕관 투구'), P('armor', '거인의 얼음 갑옷'), P('gloves', '거인의 주먹'), P('boots', '거인의 발걸음')],
    bonus: [[2, { atkPct: 0.15 }, '공격력 +15%'], [3, { critDmg: 0.3, hpPct: 0.1 }, '치명타 피해 +30%, 최대 체력 +10%'], [5, { atkPct: 0.25, defPct: 0.25 }, '공격력 +25%, 방어력 +25%']] },
  { id: 'nightBlade', name: '밤의 칼날', cls: 'rogue', minLv: 4, mat: 'night', color: '#b08aff', lore: '숲 도적들이 두려워했던 밤의 암살자',
    pieces: [P('weapon', '밤의 송곳니'), P('helm', '밤의 두건'), P('armor', '밤의 가죽 갑옷'), P('gloves', '밤의 토시'), P('boots', '밤의 발소리')],
    bonus: [[2, { crit: 0.05 }, '치명타 확률 +5%'], [3, { dodge: 0.06, speedPct: 0.06 }, '회피 +6%, 이동 속도 +6%'], [5, { critDmg: 0.5, atkPct: 0.15 }, '치명타 피해 +50%, 공격력 +15%']] },
  { id: 'frostShade', name: '얼음 그림자', cls: 'rogue', minLv: 13, mat: 'frost', color: '#8ad8ff', lore: '얼어붙은 숲에서 사라진 정찰대의 장비',
    pieces: [P('weapon', '얼음 송곳'), P('helm', '얼음 가면'), P('armor', '서리 갑옷'), P('gloves', '서리 토시'), P('boots', '눈 위의 발자국')],
    bonus: [[2, { atkPct: 0.12 }, '공격력 +12%'], [3, { crit: 0.06, leech: 0.02 }, '치명타 확률 +6%, 생명력 흡수 +2%'], [5, { critDmg: 0.6, speedPct: 0.1 }, '치명타 피해 +60%, 이동 속도 +10%']] },
  { id: 'wildHunt', name: '야생의 사냥', cls: 'archer', minLv: 4, mat: 'wild', color: '#9ae36b', lore: '카엘의 스승이 쓰던 사냥 장비',
    pieces: [P('weapon', '사냥의 장궁'), P('helm', '사냥의 모자'), P('armor', '사냥의 경갑'), P('gloves', '사냥의 토시'), P('boots', '사냥의 장화')],
    bonus: [[2, { speedPct: 0.08 }, '이동 속도 +8%'], [3, { crit: 0.05, hpPct: 0.1 }, '치명타 확률 +5%, 최대 체력 +10%'], [5, { atkPct: 0.2, critDmg: 0.3 }, '공격력 +20%, 치명타 피해 +30%']] },
  { id: 'stormEye', name: '폭풍의 눈', cls: 'archer', minLv: 13, mat: 'storm', color: '#a8e0ff', lore: '고원의 폭풍을 길들였다는 궁수의 유산',
    pieces: [P('weapon', '폭풍의 활'), P('helm', '폭풍의 투구'), P('armor', '폭풍의 망토 갑옷'), P('gloves', '폭풍의 건틀릿'), P('boots', '폭풍의 장화')],
    bonus: [[2, { atkPct: 0.12 }, '공격력 +12%'], [3, { crit: 0.07, mpPct: 0.15 }, '치명타 확률 +7%, 최대 마나 +15%'], [5, { atkPct: 0.25, critDmg: 0.4 }, '공격력 +25%, 치명타 피해 +40%']] },
  { id: 'emberSage', name: '잿불 현자', cls: 'mage', minLv: 4, mat: 'ember', color: '#ff8a3a', lore: '잿가루의 비밀을 처음 연구한 현자의 옷',
    pieces: [P('weapon', '현자의 지팡이'), P('helm', '현자의 모자'), P('armor', '현자의 로브'), P('gloves', '현자의 장갑'), P('boots', '현자의 신')],
    bonus: [[2, { mpPct: 0.2 }, '최대 마나 +20%'], [3, { mpRegenPct: 0.4, hpPct: 0.1 }, '마나 회복 +40%, 최대 체력 +10%'], [5, { atkPct: 0.25, crit: 0.05 }, '공격력 +25%, 치명타 확률 +5%']] },
  { id: 'starWeaver', name: '별을 엮는 자', cls: 'mage', minLv: 13, mat: 'star', color: '#c8a0ff', lore: '얼음 왕좌 아래 잠든 대마법사의 유품',
    pieces: [P('weapon', '별의 지팡이'), P('helm', '별의 두건'), P('armor', '별의 로브'), P('gloves', '별의 장갑'), P('boots', '별빛 걸음')],
    bonus: [[2, { atkPct: 0.15 }, '공격력 +15%'], [3, { critDmg: 0.35, mpPct: 0.2 }, '치명타 피해 +35%, 최대 마나 +20%'], [5, { atkPct: 0.3, hpPct: 0.15 }, '공격력 +30%, 최대 체력 +15%']] },
  { id: 'kingSeal', name: '사라진 왕의 인장', cls: null, minLv: 8, mat: 'royal', color: '#ffd86a', lore: '잿빛 왕국의 마지막 왕이 지니던 장신구',
    pieces: [P('ring', '왕의 인장 반지'), P('amulet', '왕가의 목걸이')],
    bonus: [[2, { atkPct: 0.1, hpPct: 0.1, crit: 0.03 }, '공격력 +10%, 최대 체력 +10%, 치명타 확률 +3%']] },
];
export const setById = (id?: string) => SETS.find((s) => s.id === id);

let itemId = Date.now() % 1e6;

export function rollRarity(bonus = 0): Rarity {
  const r = Math.random();
  if (r < 0.015 + bonus * 0.08) return 'legendary';
  if (r < 0.1 + bonus * 0.3) return 'rare';
  if (r < 0.4 + bonus * 0.3) return 'magic';
  return 'common';
}

// 기본 능력치: 부위마다 다르다
function baseStats(it: Item, m: number) {
  const L = it.ilvl;
  switch (it.slot) {
    case 'weapon': it.atk = Math.round(L * 1.6 * m + 3); break;
    case 'helm': it.def = Math.round(L * 0.45 * m + 1); it.hp = Math.round(L * 2.5 * m); break;
    case 'armor': it.def = Math.round(L * 0.9 * m + 1); it.hp = Math.round(L * 5 * m); break;
    case 'gloves': it.atk = Math.round(L * 0.35 * m + 1); it.def = Math.round(L * 0.25 * m); break;
    case 'boots': it.def = Math.round(L * 0.35 * m + 1); it.hp = Math.round(L * 1.5 * m); break;
    case 'ring': it.atk = Math.round(L * 0.45 * m); it.crit = 0.01 * m; break;
    case 'amulet': it.hp = Math.round(L * 2.5 * m); it.atk = Math.round(L * 0.3 * m); break;
  }
}
// 옵션 등급: 아이템 레벨이 높을수록 높은 등급(I~V)이 나오고, 등급이 높을수록 값이 크다
const rollTier = (ilvl: number) => Math.max(1, Math.min(5, 1 + Math.floor(ilvl / 7) - (Math.random() < 0.4 ? 1 : 0) + (Math.random() < 0.08 ? 1 : 0)));
const modValue = (k: PassiveStat, ilvl: number, mult = 1, tier = 2) => { const [, , , lo, hi, per] = MOD_INFO[k]; return +(rand(lo, hi) * (0.55 + tier * 0.22) * mult + per * ilvl * 0.6).toFixed(4); };
function rollSockets(it: Item) {
  const [ch, most] = SOCKET_CHANCE[it.rarity], mx = Math.min(most, maxSockets(it));
  if (mx > 0 && Math.random() < ch) it.sockets = 1 + Math.floor(Math.random() * mx);
}

export function makeItem(cls: ClassId, ilvl: number, rarity: Rarity, slot: Slot = pick<Slot>(['weapon', 'weapon', 'helm', 'armor', 'armor', 'gloves', 'boots', 'ring', 'amulet'])): Item {
  const m = MULT[rarity] * (0.85 + Math.random() * 0.3);
  const base = baseFor(cls, slot, tierOf(ilvl));
  const it: Item = { id: itemId++, name: base.name, slot, rarity, ilvl, atk: 0, def: 0, hp: 0, crit: 0, icon: iconId(base.icon, base.mat), cls };
  baseStats(it, m);
  const [lo, hi] = MOD_COUNT[rarity], n = lo + Math.floor(Math.random() * (hi - lo + 1));
  const keys: PassiveStat[] = [];
  if (n) {
    const pool = [...MOD_POOL[slot]], mods: Item['mods'] = {}, tiers: Item['tiers'] = {};
    for (let i = 0; i < n && pool.length; i++) {
      const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], t = rarity === 'legendary' ? Math.min(5, rollTier(ilvl) + 1) : rollTier(ilvl);
      mods[k] = modValue(k, ilvl, rarity === 'legendary' ? 1.4 : 1, t); tiers[k] = t; keys.push(k);
    }
    it.mods = mods; it.tiers = tiers;
  }
  if (rarity === 'magic') it.name = `${AFFIX[keys[0]][0]} ${base.name}${keys[1] ? ` · ${AFFIX[keys[1]][1]}` : ''}`;
  if (rarity === 'rare') it.name = `${pick(RARE_A)} ${pick(RARE_B)} (${base.name})`;
  if (rarity === 'legendary') it.name = `${pick(LEGEND)} ${base.name}`;
  rollSockets(it);
  return it;
}

// 룬 아이템 (겹쳐 쌓인다)
export function makeRune(id: string, qty = 1): Item {
  const d = runeById(id)!;
  return { id: itemId++, name: d.name, slot: 'rune', rarity: 'common', ilvl: d.lv, atk: 0, def: 0, hp: 0, crit: 0, rune: id, qty };
}

// 세트 아이템: 직업에 맞는 세트 가운데 레벨이 되는 것. 고원 세트는 고원에서만
export function makeSetItem(cls: ClassId, ilvl: number, frost: boolean): Item | null {
  const ok = SETS.filter((s) => (s.cls === cls || s.cls === null) && ilvl >= s.minLv && (s.minLv < 13 || frost));
  if (!ok.length) return null;
  // 같은 직업 세트 가운데 높은 단계를 조금 더 자주
  const set = ok[Math.floor(Math.pow(Math.random(), 0.7) * ok.length)];
  const piece = pick(set.pieces);
  const tier = set.minLv >= 13 ? 2 : 1;
  const base = baseFor(set.cls ?? cls, piece.slot, tier);
  const it: Item = { id: itemId++, name: piece.name, slot: piece.slot, rarity: 'set', ilvl, atk: 0, def: 0, hp: 0, crit: 0, icon: iconId(base.icon, set.mat), set: set.id, cls };
  baseStats(it, MULT.set);
  // 세트 조각마다 정해진 옵션 하나씩
  const pool = MOD_POOL[piece.slot], k = pool[set.pieces.indexOf(piece) % pool.length];
  it.mods = { [k]: modValue(k, ilvl, 1.2) };
  return it;
}

// 예전 저장의 아이템: 아이콘이 없으면 이름과 부위로 추정
export function itemIcon(i: Item): string {
  if (i.rune) return '';
  if (i.icon) return i.icon;
  const cls: ClassId = i.cls ?? (i.name.includes('단검') ? 'rogue' : i.name.includes('궁') || i.name.includes('사냥꾼') ? 'archer' : i.name.includes('지팡이') || i.name.includes('로브') ? 'mage' : 'warrior');
  const b = baseFor(cls, i.slot as Slot, tierOf(i.ilvl));
  return iconId(b.icon, b.mat);
}
const SIZE_BY_ICON = new Map<string, [number, number]>();
for (const c of Object.values(BASES)) for (const list of Object.values(c)) for (const b of list!) SIZE_BY_ICON.set(b.icon, b.size);
for (const list of Object.values(JEWEL)) for (const b of list!) SIZE_BY_ICON.set(b.icon, b.size);
export const itemSize = (i: Item): [number, number] => i.rune ? [1, 1] : SIZE_BY_ICON.get(itemIcon(i).replace(/^x_/, '').replace(/_[a-z]+$/, '')) ?? [1, 1];
// 아이콘 목록 (빌드 도구가 쓴다)
export function allItemIcons(): { id: string; icon: string; mat: string; size: [number, number] }[] {
  const out = new Map<string, { id: string; icon: string; mat: string; size: [number, number] }>();
  const add = (b: Base, mat = b.mat) => out.set(iconId(b.icon, mat), { id: iconId(b.icon, mat), icon: b.icon, mat, size: b.size });
  for (const c of Object.values(BASES)) for (const list of Object.values(c)) list!.forEach((b) => add(b));
  for (const list of Object.values(JEWEL)) list!.forEach((b) => add(b));
  for (const s of SETS) for (const p of s.pieces) add(baseFor(s.cls ?? 'warrior', p.slot, s.minLv >= 13 ? 2 : 1), s.mat);
  return [...out.values()];
}

// 강화 단계에 따른 능력치 배율
export const plusMult = (plus = 0) => 1 + plus * 0.1 + Math.max(0, plus - 6) * 0.08;
// 실제 적용되는 능력치 (강화 반영)
export function eff(i: Item) {
  const m = plusMult(i.plus);
  return { atk: Math.round(i.atk * m), def: Math.round(i.def * m), hp: Math.round(i.hp * m), crit: i.crit };
}
const modScore = (mods?: Item['mods']) => Object.entries(mods ?? {}).reduce((s, [, v]) => s + (v ?? 0) * 300, 0);
const socketScore = (i: Item) => (i.sockets ?? 0) * 4;
export const itemScore = (i?: Item) => { if (!i) return 0; const e = eff(i); return e.atk * 2 + e.def * 1.5 + e.hp * 0.2 + e.crit * 400 + modScore(allMods(i)) + socketScore(i) + (i.set ? 25 : 0); };
export const sellPrice = (i: Item) => (i.rune ? Math.round((runeById(i.rune)?.lv ?? 1) * 8 * (i.qty ?? 1)) : Math.round(itemScore(i) * 0.6 + 3));
export const buyPrice = (i: Item) => Math.round(sellPrice(i) * 4 + 10);
export const itemName = (i: Item) => `${i.plus ? `+${i.plus} ` : ''}${i.name}`;

// 강화: 단계별 성공 확률과 비용. +6 이상에서 실패하면 한 단계 내려간다.
export const ENH_RATE = [1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];
export const MAX_PLUS = 10;
export const enhanceCost = (i: Item) => Math.round((i.ilvl * 6 + 20) * MULT[i.rarity] * (1 + (i.plus ?? 0) * 0.6));

export const modText = (k: string, v: number) => { const [n, m, u] = MOD_INFO[k as PassiveStat]; return `${n} +${+(v * m).toFixed(1)}${u}`; };
export function itemStats(i: Item) {
  const e = eff(i), s: string[] = [];
  if (e.atk) s.push(`공격력 +${e.atk}`);
  if (e.def) s.push(`방어력 +${e.def}`);
  if (e.hp) s.push(`체력 +${e.hp}`);
  if (e.crit) s.push(`치명타 +${(e.crit * 100).toFixed(1)}%`);
  return s.join(' · ');
}
export const itemMods = (i: Item) => Object.entries(i.mods ?? {}).map(([k, v]) => `${modText(k, v ?? 0)}${i.tiers?.[k as PassiveStat] ? ` [${TIER_NAME[i.tiers[k as PassiveStat]!]}]` : ''}`);
// 소켓 줄: 룬어 이름 + 끼운 룬 + 빈 소켓
export function socketLine(i: Item) {
  if (!i.sockets) return '';
  const r = i.runes ?? [], w = runeWordOf(i);
  const parts = Array.from({ length: i.sockets }, (_, k) => (r[k] ? runeById(r[k])?.name.replace('의 룬', '') : '빈 소켓'));
  return `${w ? `룬어 「${w.name}」 · ` : ''}소켓 ${r.length}/${i.sockets}: ${parts.join(' - ')}`;
}

// 장착한 세트 조각 수와 켜진 세트 효과
export function setCounts(equip: Partial<Record<Slot, Item>>) {
  const n: Record<string, number> = {};
  for (const it of Object.values(equip)) if (it?.set) n[it.set] = (n[it.set] ?? 0) + 1;
  return n;
}
