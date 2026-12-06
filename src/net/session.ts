import type { Game } from '../core/game';
import { createParty } from './party';
import type { PartyState, PlayerId, PlayerView } from './protocol';
import { PROTOCOL_VERSION } from './protocol';
import { LocalTransport, type Transport } from './transport';
import { mapOf } from '../core/world';
import { dungeon } from '../core/dungeon';

// 기기마다 한 번 만드는 플레이어 id (온라인에서 내 캐릭터를 구별한다)
export function playerId(): PlayerId {
  const K = 'ashen-realm:pid';
  try {
    let id = localStorage.getItem(K);
    if (!id) { id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`); localStorage.setItem(K, id); }
    return id;
  } catch { return 'local'; }
}

// 게임과 전송 계층 사이의 다리. 지금은 혼자 하기(LocalTransport)로 돌고, 파티는 나 혼자인 파티다.
export class NetSession {
  readonly id = playerId();
  party: PartyState;
  constructor(private game: Game, readonly transport: Transport = new LocalTransport()) {
    this.party = createParty(this.view());
    transport.onMessage((m) => {
      if (m.t === 'floor') game.enterAbyss(m.depth, m.seed);
      else if (m.t === 'party') this.party = m.party ?? createParty(this.view());
    });
    const p = game.player;
    transport.send({ t: 'hello', v: PROTOCOL_VERSION, id: this.id, name: p.cls.name, cls: p.cls.id, level: p.level });
  }
  // 던전 입장은 시드를 받아서 한다 (온라인이면 서버가, 혼자면 LocalTransport가 정한다)
  enterAbyss(depth: number) { this.transport.send({ t: 'enterAbyss', depth }); }
  view(): PlayerView {
    const p = this.game.player, f = dungeon();
    return { id: this.id, name: p.cls.name, cls: p.cls.id, level: p.level, branch: p.branch, pos: { ...p.pos }, facing: p.facing, hp: p.hp, maxHp: p.maxHp,
      region: this.game.inAbyss && f ? `abyss:${f.seed}:${f.depth}` : mapOf(p.pos).id };
  }
}
