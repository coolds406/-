import type { Command, ServerMsg } from './protocol';
import { PROTOCOL_VERSION } from './protocol';

// ───────── 전송 계층 ─────────
// 게임은 Transport 하나만 안다. 지금은 LocalTransport(혼자 하기), 나중에 WebSocketTransport로 바꾸면 된다.
export interface Transport {
  readonly online: boolean;
  send(c: Command): void;
  onMessage(fn: (m: ServerMsg) => void): () => void;
  close(): void;
}

// 혼자 할 때: 서버 역할을 흉내 낸다 (지금 필요한 것: 접속 인사와 던전 시드)
export class LocalTransport implements Transport {
  readonly online = false;
  private subs = new Set<(m: ServerMsg) => void>();
  send(c: Command) {
    const reply = (m: ServerMsg) => queueMicrotask(() => this.subs.forEach((f) => f(m)));
    if (c.t === 'hello') reply({ t: 'welcome', v: PROTOCOL_VERSION, you: c.id, tick: 0 });
    else if (c.t === 'enterAbyss') reply({ t: 'floor', depth: c.depth, seed: (Math.random() * 1e9) | 0 });
  }
  onMessage(fn: (m: ServerMsg) => void) { this.subs.add(fn); return () => this.subs.delete(fn); }
  close() { this.subs.clear(); }
}

// 서버가 생기면: new WebSocketTransport('wss://…') 로 바꿔 끼운다
export class WebSocketTransport implements Transport {
  readonly online = true;
  private ws: WebSocket;
  private subs = new Set<(m: ServerMsg) => void>();
  private queue: string[] = [];
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.onopen = () => { for (const q of this.queue) this.ws.send(q); this.queue = []; };
    this.ws.onmessage = (e) => { try { const m = JSON.parse(String(e.data)) as ServerMsg; this.subs.forEach((f) => f(m)); } catch { /* 깨진 메시지는 버린다 */ } };
  }
  send(c: Command) { const s = JSON.stringify(c); if (this.ws.readyState === WebSocket.OPEN) this.ws.send(s); else this.queue.push(s); }
  onMessage(fn: (m: ServerMsg) => void) { this.subs.add(fn); return () => this.subs.delete(fn); }
  close() { this.ws.close(); this.subs.clear(); }
}
