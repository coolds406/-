import type { Item, PassiveStat } from './types';

// ───────── 룬 ─────────
// 룬은 몬스터에게서 떨어지는 작은 돌이다. 장비의 빈 소켓에 끼우면 능력치가 붙는다.
// 무기에 끼울 때와 방어구(투구·갑옷)에 끼울 때 효과가 다르다.
// 같은 룬 3개를 대장장이에게 맡기면 한 단계 위 룬 1개로 합성한다.
// 일반(흰색) 장비의 소켓을 정해진 순서로 가득 채우면 '룬어'가 완성되어 큰 효과가 더 붙는다.
type Mods = Partial<Record<PassiveStat, number>>;
export interface RuneDef { id: string; name: string; glyph: string; lv: number; color: string; weapon: Mods; armor: Mods }

export const RUNES: RuneDef[] = [
  { id: 'ash', name: '재의 룬', glyph: 'ᚨ', lv: 1, color: '#b8b0a4', weapon: { atkPct: 0.04 }, armor: { hpPct: 0.03 } },
  { id: 'ember', name: '불씨의 룬', glyph: 'ᚲ', lv: 3, color: '#ff8a3a', weapon: { critDmg: 0.1 }, armor: { mpRegenPct: 0.15 } },
  { id: 'bone', name: '뼈의 룬', glyph: 'ᛒ', lv: 5, color: '#e8dcc0', weapon: { leech: 0.015 }, armor: { defPct: 0.06 } },
  { id: 'wind', name: '바람의 룬', glyph: 'ᚹ', lv: 7, color: '#9ae3c8', weapon: { speedPct: 0.04 }, armor: { dodge: 0.025 } },
  { id: 'frost', name: '서리의 룬', glyph: 'ᛁ', lv: 9, color: '#8ad8ff', weapon: { crit: 0.02 }, armor: { hpPct: 0.06 } },
  { id: 'blood', name: '피의 룬', glyph: 'ᚦ', lv: 11, color: '#d83a3a', weapon: { leech: 0.03 }, armor: { hpRegen: 0.004 } },
  { id: 'shade', name: '그림자의 룬', glyph: 'ᛉ', lv: 13, color: '#a08aff', weapon: { critDmg: 0.2 }, armor: { dodge: 0.04 } },
  { id: 'star', name: '별의 룬', glyph: 'ᛋ', lv: 16, color: '#ffe08a', weapon: { atkPct: 0.1 }, armor: { mpPct: 0.12 } },
  { id: 'gold', name: '황금의 룬', glyph: 'ᚷ', lv: 19, color: '#ffc83a', weapon: { gf: 0.3 }, armor: { mf: 0.2 } },
  { id: 'storm', name: '천둥의 룬', glyph: 'ᛏ', lv: 22, color: '#7ab8ff', weapon: { crit: 0.04, atkPct: 0.05 }, armor: { cdr: 0.05 } },
  { id: 'crown', name: '왕관의 룬', glyph: 'ᛟ', lv: 26, color: '#ffd86a', weapon: { atkPct: 0.16 }, armor: { defPct: 0.15, hpPct: 0.05 } },
  { id: 'abyss', name: '심연의 룬', glyph: 'ᛞ', lv: 30, color: '#c04aff', weapon: { critDmg: 0.4, leech: 0.03 }, armor: { cdr: 0.08, hpPct: 0.08 } },
];
export const runeById = (id?: string) => RUNES.find((r) => r.id === id);
export const nextRune = (id: string) => RUNES[RUNES.findIndex((r) => r.id === id) + 1];

// 룬어: 일반 장비 + 소켓 수가 룬 개수와 정확히 같고 + 순서대로 끼웠을 때
export interface RuneWord { id: string; name: string; runes: string[]; slots: ('weapon' | 'armor' | 'helm')[]; mods: Mods; desc: string }
export const RUNEWORDS: RuneWord[] = [
  { id: 'oath', name: '맹세', runes: ['ash', 'bone'], slots: ['weapon', 'armor', 'helm'], mods: { atkPct: 0.12, leech: 0.02 }, desc: '공격력과 생명력 흡수' },
  { id: 'fortune', name: '행운', runes: ['gold', 'wind'], slots: ['helm', 'armor'], mods: { mf: 0.5, gf: 0.5 }, desc: '더 좋은 아이템과 더 많은 골드' },
  { id: 'emberVow', name: '잿불 서약', runes: ['ember', 'ash', 'wind'], slots: ['weapon'], mods: { speedPct: 0.1, critDmg: 0.25, atkPct: 0.1 }, desc: '빠르고 뜨거운 일격' },
  { id: 'winterCrown', name: '겨울 왕관', runes: ['frost', 'star', 'crown'], slots: ['helm', 'armor'], mods: { hpPct: 0.15, defPct: 0.2, cdr: 0.1 }, desc: '단단한 몸과 빠른 재사용' },
  { id: 'bloodMoon', name: '핏빛 달', runes: ['blood', 'shade', 'blood'], slots: ['weapon'], mods: { leech: 0.05, crit: 0.05, critDmg: 0.3 }, desc: '치명적인 흡혈' },
  { id: 'abyssSong', name: '심연의 노래', runes: ['shade', 'blood', 'abyss', 'storm'], slots: ['weapon', 'armor'], mods: { atkPct: 0.35, crit: 0.05, critDmg: 0.5, leech: 0.04 }, desc: '가장 깊은 곳에서 들려오는 노래' },
];

const add = (out: Mods, m: Mods) => { for (const [k, v] of Object.entries(m)) out[k as PassiveStat] = (out[k as PassiveStat] ?? 0) + (v ?? 0); };
const isWeapon = (it: Item) => it.slot === 'weapon';

// 완성된 룬어 (없으면 undefined)
export function runeWordOf(it: Item): RuneWord | undefined {
  const r = it.runes ?? [];
  if (it.rarity !== 'common' || !it.sockets || r.length !== it.sockets) return;
  return RUNEWORDS.find((w) => w.runes.length === r.length && w.runes.every((id, i) => id === r[i]) && (w.slots as string[]).includes(it.slot));
}
// 소켓(룬 + 룬어)이 주는 능력치
export function socketMods(it: Item): Mods {
  const out: Mods = {};
  for (const id of it.runes ?? []) { const d = runeById(id); if (d) add(out, isWeapon(it) ? d.weapon : d.armor); }
  const w = runeWordOf(it);
  if (w) add(out, w.mods);
  return out;
}
// 장비의 모든 추가 능력치 (옵션 + 소켓)
export function allMods(it: Item): Mods {
  const out: Mods = { ...(it.mods ?? {}) };
  add(out, socketMods(it));
  return out;
}

// 몬스터 레벨에 맞는 룬 하나: 가장 낮은 룬과 그 지역에 맞는 높은 룬이 흔하고, 중간은 드물다
export function rollRune(level: number): string {
  const ok = RUNES.filter((r) => r.lv <= level + 2), n = ok.length;
  const w = ok.map((_, i) => Math.pow(0.55, i) + Math.pow(0.6, n - 1 - i) * 0.8);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n; i++) { r -= w[i]; if (r <= 0) return ok[i].id; }
  return ok[0].id;
}
