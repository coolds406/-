import type { ClassId, Vec } from '../core/types';

// ───────── 온라인·파티 준비: 주고받는 메시지 약속 ─────────
// 지금 게임은 혼자 하는 로컬 게임이지만, 나중에 서버를 붙일 때 이 파일만 보면
// "누가 무엇을 보내는가"를 알 수 있도록 미리 정해 둔다.
// 원칙
//  1) 클라이언트는 '하고 싶은 일(명령)'만 보낸다. 결과(데미지·드롭·경험치)는 서버가 정한다.
//  2) 모든 메시지는 JSON으로 직렬화할 수 있는 평범한 객체다 (함수·클래스·Map 없음).
//  3) 무작위 던전은 시드만 나눠 주면 모두가 같은 층을 만든다 (core/dungeon.ts).
export const PROTOCOL_VERSION = 1;

export type PlayerId = string;   // 기기마다 한 번 만들어 저장하는 무작위 id
export type EntityId = number;   // 한 지역(맵·던전 층) 안에서만 유일한 몬스터·투사체·드롭 id

// 다른 사람 화면에 보여 줄 최소한의 플레이어 모습
export interface PlayerView {
  id: PlayerId; name: string; cls: ClassId; level: number; branch: string | null;
  pos: Vec; facing: number; hp: number; maxHp: number;
  region: string;                // 'vale' | 'frost' | 'city' | 'ember' | `abyss:${seed}:${depth}`
}

// 클라이언트 → 서버
export type Command =
  | { t: 'hello'; v: number; id: PlayerId; name: string; cls: ClassId; level: number }
  | { t: 'move'; seq: number; to: Vec }                         // 이동 목표 (서버가 경로·충돌을 다시 확인)
  | { t: 'attack'; seq: number; target: EntityId | null; dir: Vec }
  | { t: 'cast'; seq: number; skill: string; at: Vec; target: EntityId | null }
  | { t: 'pickup'; drop: EntityId }
  | { t: 'potion' }
  | { t: 'enterAbyss'; depth: number }                          // 파티장만: 서버가 시드를 정해 모두에게 알린다
  | { t: 'party'; op: 'invite'; to: PlayerId } | { t: 'party'; op: 'accept'; party: string } | { t: 'party'; op: 'leave' }
  | { t: 'party'; op: 'loot'; rule: LootRule }
  | { t: 'chat'; ch: 'say' | 'party'; text: string };

// 서버 → 클라이언트
export type ServerMsg =
  | { t: 'welcome'; v: number; you: PlayerId; tick: number }
  | { t: 'snapshot'; tick: number; ack: number; players: PlayerView[]; monsters: { id: EntityId; kind: string; pos: Vec; hp: number; maxHp: number }[] }
  | { t: 'floor'; depth: number; seed: number }                 // 모두 같은 시드로 generateFloor
  | { t: 'hit'; src: EntityId | PlayerId; dst: EntityId | PlayerId; dmg: number; crit: boolean }
  | { t: 'drop'; id: EntityId; pos: Vec; owner: PlayerId | null; kind: 'gold' | 'item' | 'potion' }
  | { t: 'party'; party: PartyState | null }
  | { t: 'chat'; from: string; ch: 'say' | 'party' | 'system'; text: string }
  | { t: 'error'; code: string; msg: string };

export type LootRule = 'free' | 'personal' | 'roundRobin';
export interface PartyState { id: string; leader: PlayerId; members: PlayerView[]; loot: LootRule }
