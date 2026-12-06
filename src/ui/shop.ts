import type { Game } from '../core/game';
import { potionPrice } from '../core/game';
import { buyPrice, enhanceCost, ENH_RATE, itemMods, itemName, itemStats, MAX_PLUS, maxSockets, RARITY_COLOR, RARITY_NAME, sellPrice, SLOT_NAME, SLOTS, setById, socketLine } from '../core/loot';
import { itemImg } from './panels';
import { nextRune, RUNES } from '../core/runes';
import type { Item, Slot } from '../core/types';
import { npcLines, type NpcDef } from '../core/world';
import { sound } from '../audio/sound';

// 마을 NPC 대화창: 물약상점 · 무기상점 · 대장간 · 거래소 · 여관 · 대화
const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function itemRow(it: Item, buttons: string, extra = '') {
  return `<div class="item ic" style="--rc:${RARITY_COLOR[it.rarity]}"><span class="ii">${itemImg(it)}</span><b style="color:${RARITY_COLOR[it.rarity]}">${esc(itemName(it))}${(it.qty ?? 1) > 1 ? ` × ${it.qty}` : ''}</b>
    <div class="btns">${buttons}</div>
    <small>${SLOT_NAME[it.slot]} · ${it.set ? `${setById(it.set)?.name} 세트` : RARITY_NAME[it.rarity]} · Lv.${it.ilvl} · ${esc(itemStats(it))}${extra}</small>${it.mods ? `<small class="mods">${itemMods(it).map(esc).join(' · ')}</small>` : ''}${it.sockets ? `<small class="sock">${esc(socketLine(it))}</small>` : ''}</div>`;
}

export class ShopUI {
  private npc: NpcDef | null = null;
  private tab = '';
  private lineIdx = 0;
  onClose = () => {};

  constructor(private game: () => Game | null) {
    $('btnCloseShop').addEventListener('click', () => this.close());
    $('shopBody').addEventListener('click', (e) => this.click(e));
    $('shopTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.tab) { this.tab = b.dataset.tab; this.msg(''); this.render(); }
    });
  }

  get open() { return !!this.npc; }

  show(npc: NpcDef) {
    const g = this.game();
    if (!g) return;
    this.npc = npc;
    this.tab = { weapon: 'buy', exchange: 'market', smith: 'equip' }[npc.shop as string] ?? '';
    $('shopName').textContent = npc.name;
    $('shopTitle').textContent = npc.title;
    const lines = npcLines(npc, g.flags);
    $('shopLine').textContent = `“${lines[this.lineIdx++ % lines.length]}”`;
    if (npc.shop === 'weapon') g.refreshStock();
    if (npc.shop === 'exchange') g.refreshMarket();
    this.msg('');
    this.render();
    $('shop').hidden = false;
  }

  close() {
    this.npc = null;
    $('shop').hidden = true;
    this.onClose();
  }

  private msg(text: string, kind: '' | 'good' | 'bad' = '') {
    const el = $('shopMsg');
    el.textContent = text;
    el.className = `msg ${kind}`;
  }

  private tabs(list: [string, string][]) {
    $('shopTabs').innerHTML = list.map(([id, name]) => `<button data-tab="${id}" class="${this.tab === id ? 'on' : ''}">${name}</button>`).join('');
  }

  render() {
    const g = this.game(), n = this.npc;
    if (!g || !n) return;
    const p = g.player;
    $('shopGold').textContent = p.gold.toLocaleString('ko-KR');
    $('shopTabs').innerHTML = '';
    let h = '';
    const bagHead = `<h3 class="sub">가방 <span>${p.bag.length}개</span></h3>`;
    switch (n.shop) {
      case 'potion': {
        const pr = potionPrice(p.level);
        h = `<p>회복 물약: 최대 체력의 45%를 즉시 회복합니다. 한 병 <b style="color:#ffd24a">${pr}</b> 골드. 가진 물약 <b>${p.potions}</b> / 30</p>
          <div class="row">${[1, 5, 10].map((k) => `<button data-act="potion" data-n="${k}" ${p.gold < pr * k ? 'disabled' : ''}>${k}개 사기 (${pr * k})</button>`).join('')}</div>`;
        break;
      }
      case 'weapon': {
        this.tabs([['buy', '사기'], ['sell', '팔기']]);
        if (this.tab === 'buy') {
          h = `<div class="items">${g.shopStock.map((it, i) => itemRow(it, `<button data-act="buy" data-i="${i}" ${p.gold < buyPrice(it) ? 'disabled' : ''}>${buyPrice(it)} 골드</button>`)).join('') || '<div class="empty">오늘은 다 팔렸네. 레벨이 오르면 새 물건이 들어온다네.</div>'}</div>`;
        } else {
          h = `<div class="row"><button data-act="sellAll" data-r="common">일반 모두 팔기</button><button data-act="sellAll" data-r="common,magic">일반·마법 모두 팔기</button></div>
            ${bagHead}<div class="items">${p.bag.map((it, i) => itemRow(it, `<button data-act="sell" data-i="${i}">${sellPrice(it)} 골드에 팔기</button>`)).join('') || '<div class="empty">가방이 비어 있습니다.</div>'}</div>`;
        }
        break;
      }
      case 'smith': {
        this.tabs([['equip', '장착 장비'], ['bag', '가방 장비'], ['socket', '소켓'], ['rune', '룬 합성']]);
        const rowFor = (it: Item, ref: string) => {
          const plus = it.plus ?? 0;
          if (plus >= MAX_PLUS) return itemRow(it, '<button disabled>최대</button>');
          const cost = enhanceCost(it), rate = Math.round(ENH_RATE[plus] * 100);
          const risk = plus >= 6 ? ' · 실패 시 -1단계' : '';
          return itemRow(it, `<button data-act="enh" data-ref="${ref}" ${p.gold < cost ? 'disabled' : ''}>+${plus + 1} 강화 (${cost})</button>`, ` · <b style="color:${rate >= 70 ? '#8fe08a' : rate >= 40 ? '#ffd24a' : '#ff8a7a'}">성공 ${rate}%</b>${risk}`);
        };
        // 소켓 뚫기 · 룬 빼기
        const sockRow = (it: Item, ref: string) => {
          const b: string[] = [];
          if (!it.sockets && maxSockets(it)) b.push(`<button data-act="sockAdd" data-ref="${ref}" ${p.gold < g.socketCost(it) ? 'disabled' : ''}>소켓 뚫기 (${g.socketCost(it)})</button>`);
          if (it.runes?.length) b.push(`<button data-act="sockOut" data-ref="${ref}" class="alt" ${p.gold < g.unsocketCost(it) ? 'disabled' : ''}>룬 빼기 (${g.unsocketCost(it)})</button>`);
          return b.length ? itemRow(it, b.join('')) : '';
        };
        if (this.tab === 'socket') {
          const rows = [...SLOTS.filter((s) => p.equip[s]).map((s) => sockRow(p.equip[s]!, s)), ...p.bag.map((it, i) => (it.rune ? '' : sockRow(it, String(i))))].join('');
          h = `<p class="note">무기·투구·갑옷에 소켓을 뚫을 수 있습니다 (일반 장비는 최대 4개, 나머지는 2개). 소켓이 이미 있으면 다시 뚫을 수 없습니다. 룬을 빼면 룬은 가방으로 돌아옵니다.</p><div class="items">${rows || '<div class="empty">손볼 장비가 없습니다.</div>'}</div>`;
        } else if (this.tab === 'rune') {
          const have = RUNES.filter((r) => g.runeCount(r.id) > 0);
          h = `<p class="note">같은 룬 3개를 한 단계 위 룬 1개로 합성합니다.</p><div class="items">${have.map((r) => {
            const nx = nextRune(r.id), cost = 50 + r.lv * 20, n = g.runeCount(r.id);
            return `<div class="item ic"><span class="ii"><span class="rune-ic" style="--rc:${r.color}">${r.glyph}</span></span><b style="color:${r.color}">${r.name} × ${n}</b>
              <div class="btns">${nx ? `<button data-act="runeUp" data-id="${r.id}" ${n < 3 || p.gold < cost ? 'disabled' : ''}>3개 → ${nx.name} (${cost})</button>` : '<button disabled>최고 룬</button>'}</div></div>`;
          }).join('') || '<div class="empty">가진 룬이 없습니다. 룬은 몬스터에게서 가끔 떨어집니다.</div>'}</div>`;
        } else if (this.tab === 'equip') {
          const eq = SLOTS.filter((s) => p.equip[s]);
          h = `<div class="items">${eq.map((s) => rowFor(p.equip[s]!, s)).join('') || '<div class="empty">장착한 장비가 없습니다.</div>'}</div>`;
        } else {
          h = `${bagHead}<div class="items">${p.bag.map((it, i) => (it.rune ? '' : rowFor(it, String(i)))).join('') || '<div class="empty">가방이 비어 있습니다.</div>'}</div>`;
        }
        break;
      }
      case 'exchange': {
        this.tabs([['market', '구매'], ['list', '판매 등록'], ['mine', `내 등록 (${g.market.filter((l) => l.mine).length})`]]);
        if (this.tab === 'market') {
          const others = g.market.filter((l) => !l.mine);
          h = `<div class="items">${others.map((l) => itemRow(l.item, `<button data-act="mbuy" data-i="${g.market.indexOf(l)}" ${p.gold < l.price ? 'disabled' : ''}>${l.price} 골드</button>`)).join('') || '<div class="empty">등록된 물건이 없습니다.</div>'}</div>`;
        } else if (this.tab === 'list') {
          h = `<p class="note">가격을 시세(상점가)보다 낮게 정할수록 빨리 팔립니다. 판매 수수료 5%.</p>${bagHead}
            <div class="items">${p.bag.map((it, i) => {
              const fair = buyPrice(it);
              return itemRow(it, `<button data-act="list" data-i="${i}" data-p="${Math.round(fair * 0.7)}" class="alt">${Math.round(fair * 0.7)} 빠른 판매</button><button data-act="list" data-i="${i}" data-p="${fair}">${fair} 시세</button>`);
            }).join('') || '<div class="empty">가방이 비어 있습니다.</div>'}</div>`;
        } else {
          const mine = g.market.filter((l) => l.mine);
          h = `<div class="items">${mine.map((l) => itemRow(l.item, `<button data-act="unlist" data-i="${g.market.indexOf(l)}" class="alt">등록 취소</button>`, ` · 등록가 ${l.price}`)).join('') || '<div class="empty">등록한 물건이 없습니다.</div>'}</div>`;
        }
        break;
      }
      case 'inn':
        h = `<p>쓰러지면 마을 광장에서 다시 일어납니다. 여관에서 쉬면 체력과 마나가 모두 회복되고 기록이 저장됩니다.</p>
          <div class="row"><button data-act="rest">무료로 쉬기</button></div>`;
        break;
      default:
        h = `<div class="row"><button data-act="next">이야기 더 듣기</button></div>`;
    }
    $('shopBody').innerHTML = h;
  }

  private click(e: Event) {
    const b = (e.target as HTMLElement).closest('button');
    const g = this.game();
    if (!b || !g || !b.dataset.act) return;
    const i = Number(b.dataset.i);
    switch (b.dataset.act) {
      case 'potion': { const m = g.buyPotion(Number(b.dataset.n)); this.msg(m, m.includes('샀') ? 'good' : 'bad'); break; }
      case 'buy': { const m = g.buy(i); this.msg(m, m.includes('구입') ? 'good' : 'bad'); break; }
      case 'sell': this.msg(`+${g.sell(i)} 골드`, 'good'); break;
      case 'sellAll': { const v = g.sellAll(b.dataset.r!.split(',') as Item['rarity'][]); this.msg(v ? `+${v} 골드` : '팔 물건이 없습니다.', v ? 'good' : ''); break; }
      case 'enh': {
        const ref = b.dataset.ref!;
        const r = g.enhance(/^\d+$/.test(ref) ? Number(ref) : (ref as Slot));
        sound.anvil(r.ok);
        this.msg(r.msg, r.ok ? 'good' : 'bad');
        break;
      }
      case 'sockAdd': case 'sockOut': {
        const ref = b.dataset.ref!, w = /^\d+$/.test(ref) ? Number(ref) : (ref as Slot);
        const r = b.dataset.act === 'sockAdd' ? g.addSocket(w) : g.unsocket(w);
        sound.anvil(r.ok); this.msg(r.msg, r.ok ? 'good' : 'bad'); break;
      }
      case 'runeUp': { const r = g.combineRunes(b.dataset.id!); sound.anvil(r.ok); this.msg(r.msg, r.ok ? 'good' : 'bad'); break; }
      case 'mbuy': { const m = g.buyListing(g.market[i]); this.msg(m, m.includes('구입') ? 'good' : 'bad'); break; }
      case 'list': { const m = g.list(i, Number(b.dataset.p)); this.msg(m, m.includes('등록했') ? 'good' : 'bad'); break; }
      case 'unlist': g.unlist(g.market[i]); this.msg('등록을 취소했습니다.'); break;
      case 'rest': g.rest(); this.msg('푹 쉬었습니다. 체력과 마나가 가득 찼습니다.', 'good'); window.dispatchEvent(new Event('ashen:save')); break;
      case 'next': $('shopLine').textContent = `“${this.npc!.lines[this.lineIdx++ % this.npc!.lines.length]}”`; break;
    }
    this.render();
  }
}
