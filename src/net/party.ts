import type { LootRule, PartyState, PlayerId, PlayerView } from './protocol';

// ───────── 파티 규칙 (서버와 로컬이 같이 쓰는 순수 함수) ─────────
export const PARTY_MAX = 4;
export const SHARE_RANGE = 40;      // 이 거리 안에 있는 파티원만 경험치·골드를 나눈다

export function createParty(leader: PlayerView): PartyState {
  return { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, leader: leader.id, members: [leader], loot: 'personal' };
}
export function canJoin(p: PartyState, who: PlayerId) { return p.members.length < PARTY_MAX && !p.members.some((m) => m.id === who); }
export function join(p: PartyState, who: PlayerView): PartyState { return canJoin(p, who.id) ? { ...p, members: [...p.members, who] } : p; }
// 파티장이 나가면 남은 사람 중 첫 번째가 파티장이 된다. 아무도 없으면 null
export function leave(p: PartyState, who: PlayerId): PartyState | null {
  const members = p.members.filter((m) => m.id !== who);
  if (!members.length) return null;
  return { ...p, members, leader: p.leader === who ? members[0].id : p.leader };
}
export const setLoot = (p: PartyState, by: PlayerId, loot: LootRule) => (p.leader === by ? { ...p, loot } : p);

// 몬스터 하나를 잡았을 때 경험치 나누기: 사람이 많을수록 합계는 늘고(+35%/명) 1인당 몫은 줄어든다.
// 레벨이 높은 사람이 조금 더 가져간다.
export function shareXp(total: number, near: PlayerView[]): Map<PlayerId, number> {
  const out = new Map<PlayerId, number>();
  if (!near.length) return out;
  const pool = total * (1 + 0.35 * (near.length - 1)), sum = near.reduce((a, m) => a + m.level, 0);
  for (const m of near) out.set(m.id, Math.round((pool * m.level) / sum));
  return out;
}
// 몬스터가 강해지는 정도: 파티원 1명마다 체력 +60%, 드롭 +25%
export const partyScale = (n: number) => ({ hp: 1 + 0.6 * (n - 1), drop: 1 + 0.25 * (n - 1) });

// 드롭 주인 정하기 (personal: 사람마다 따로 / roundRobin: 돌아가며 / free: 먼저 줍는 사람)
export function lootOwner(p: PartyState, near: PlayerView[], counter: number): PlayerId | null {
  if (p.loot === 'free' || !near.length) return null;
  if (p.loot === 'roundRobin') return near[counter % near.length].id;
  return near[Math.floor(Math.random() * near.length)].id;
}
