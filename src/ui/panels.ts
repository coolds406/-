import type { Game } from '../core/game';
import { BAG_H, BAG_W, SLOT_COUNT } from '../core/game';
import { iconUrl, MAX_RANK } from '../data/classes';
import { itemIcon, itemMods, itemName, itemSize, itemStats, RARITY_COLOR, RARITY_NAME, sellPrice, setById, setCounts, SLOT_NAME, socketLine, modText } from '../core/loot';
import { runeById, runeWordOf, RUNEWORDS } from '../core/runes';
import type { Item, SkillDef, Slot } from '../core/types';
import { mapOf, MAPS, npcLines, NPCS, WAYPOINTS, type NpcDef } from '../core/world';
import { KIND_NAME, QUESTS, type QuestDef, type QuestKind } from '../core/quests';
import { ADV_LEVEL, respecCost } from '../data/branches';

// 스킬 창 · 가방(칸 격자) · 웨이포인트 창
const $ = (id: string) => document.getElementById(id)!;
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const KIND: Record<string, string> = {
  melee: '근접', projectile: '투사체', nova: '주변 범위', blast: '지점 범위', dash: '돌진', leap: '도약', heal: '회복', buff: '강화',
  drain: '흡수', whirl: '회전', rain: '연속 낙하', chain: '연쇄', volley: '연속 사격', meteor: '낙하', field: '장판',
};
const STAT: Record<string, [string, number, string]> = {
  hpPct: ['최대 체력', 100, '%'], mpPct: ['최대 마나', 100, '%'], atkPct: ['공격력', 100, '%'], defPct: ['방어력', 100, '%'], crit: ['치명타 확률', 100, '%p'],
  critDmg: ['치명타 피해', 100, '%p'], speedPct: ['이동 속도', 100, '%'], leech: ['생명력 흡수', 100, '%'], dodge: ['회피', 100, '%'], mpRegenPct: ['마나 회복', 100, '%'],
  mf: ['마법 아이템 발견', 100, '%'], gf: ['골드 획득', 100, '%'], hpRegen: ['초당 체력 회복', 100, '%'], cdr: ['재사용 대기시간 감소', 100, '%'],
};
// 아이템 그림: 룬은 글자를 새긴 돌, 장비는 아이콘
export const itemImg = (it: Item) => it.rune ? `<span class="rune-ic" style="--rc:${runeById(it.rune)?.color}">${runeById(it.rune)?.glyph}</span>${(it.qty ?? 1) > 1 ? `<span class="qty">${it.qty}</span>` : ''}`
  : `<img src="${iconUrl(itemIcon(it))}" alt="${esc(itemName(it))}">`;
const sockDots = (it: Item) => it.sockets ? `<span class="sk">${Array.from({ length: it.sockets }, (_, k) => `<i class="${it.runes?.[k] ? 'on' : ''}" style="${it.runes?.[k] ? `--rc:${runeById(it.runes[k])?.color}` : ''}"></i>`).join('')}</span>` : '';

// ───────── 스킬 창 ─────────
export class SkillWindow {
  private tab: 'active' | 'passive' | 'branch' = 'active';
  onClose = () => {};
  constructor(private game: () => Game | null) {
    $('btnCloseSkill').addEventListener('click', () => this.close());
    $('skTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.tab) { this.tab = b.dataset.tab as 'active' | 'passive' | 'branch'; this.render(); }
    });
    $('skList').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'), g = this.game();
      if (!b || !g) return;
      if (b.dataset.up) g.rankUp(b.dataset.up);
      if (b.dataset.slot) {
        const i = Number(b.dataset.slot), id = b.dataset.id!;
        g.setSlot(i, g.player.slots[i] === id ? null : id);
      }
      // 브라우저 confirm()은 아티팩트(샌드박스) 안에서 막히므로 게임 안 확인창을 쓴다
      if (b.dataset.branch) { this.pending = b.dataset.branch; this.msg = ''; }
      if (b.dataset.advNo !== undefined) this.pending = null;
      if (b.dataset.advYes !== undefined && this.pending) {
        const r = g.chooseBranch(this.pending);
        this.pending = null;
        this.msg = r.msg;
        if (r.ok) { this.tab = 'active'; dispatchEvent(new Event('ashen:flush')); }
      }
      this.render();
    });
    $('slotBar').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'), g = this.game();
      if (!b || !g || b.dataset.i === undefined) return;
      g.setSlot(Number(b.dataset.i), null);
      this.render();
    });
  }
  private msg = '';
  private pending: string | null = null;
  get open() { return !$('skillWin').hidden; }
  show() { const g = this.game(); this.pending = null; if (g?.canAdvance()) this.tab = 'branch'; $('skillWin').hidden = false; this.render(); }
  close() { $('skillWin').hidden = true; this.msg = ''; this.onClose(); }

  private row(g: Game, s: SkillDef) {
    const p = g.player, r = g.rank(s.id), locked = r === 0;
    const req = s.req ?? 1;
    let info = '';
    if (s.type === 'passive') {
      info = Object.entries(s.passive ?? {}).map(([k, v]) => { const [n, m, u] = STAT[k]; return `${n} +${+(v * m * Math.max(1, r)).toFixed(1)}${u}${r < MAX_RANK ? ` → +${+(v * m * (r + 1)).toFixed(1)}${u}` : ''}`; }).join(' · ');
    } else {
      const cur = g.scaled(s);
      const pow = (x: number) => `${Math.round(x * 100)}%`;
      let nextPow = '';
      if (r < MAX_RANK && !locked) { p.ranks[s.id] = r + 1; nextPow = ` → ${pow(g.scaled(s).power)}`; p.ranks[s.id] = r; }
      info = `${KIND[s.kind]} · 마나 ${s.mp}${s.hpCost ? ` · 체력 ${Math.round(s.hpCost * 100)}%` : ''} · 재사용 ${cur.cd.toFixed(1)}초${s.power ? ` · 위력 ${pow(cur.power)}${nextPow}` : ''}`;
    }
    const slotBtns = s.type === 'passive' || locked ? '' : `<div class="sl">${Array.from({ length: SLOT_COUNT }, (_, i) =>
      `<button data-slot="${i}" data-id="${s.id}" class="${p.slots[i] === s.id ? 'on' : ''}" aria-label="${i + 1}번 칸">${i + 1}</button>`).join('')}</div>`;
    const up = locked ? '' : `<button class="up" data-up="${s.id}" ${p.skillPoints <= 0 || r >= MAX_RANK ? 'disabled' : ''} aria-label="단계 올리기">+</button>`;
    return `<div class="srow ${locked ? 'locked' : ''}"><img src="${iconUrl(s.id)}" alt="">
      <div><b>${esc(s.name)}</b><span class="rk">${locked ? `Lv.${req}에 배움` : `${r} / ${MAX_RANK}`}</span>
      <small>${esc(s.desc)}</small><small class="req">${info}</small></div>
      <div class="btns">${up}${slotBtns}</div></div>`;
  }

  private branchTab(g: Game) {
    const p = g.player, cur = g.branchDef();
    const head = p.level < ADV_LEVEL
      ? `<p class="adv-note">Lv.${ADV_LEVEL}이 되면 세 갈래 가운데 하나를 골라 전직합니다. 갈래마다 새 스킬 4개와 패시브 2개를 배웁니다. 지금 Lv.${p.level}</p>`
      : cur ? `<p class="adv-note">지금 <b style="color:${hex(cur.color)}">${cur.name}</b>의 길을 걷고 있습니다. 다른 갈래로 바꾸려면 ${respecCost(p.level)} 골드가 듭니다.</p>`
        : '<p class="adv-note on">전직할 수 있습니다! 걸어갈 길을 고르세요.</p>';
    const pb = this.pending ? p.cls.branches.find((b) => b.id === this.pending) : null;
    const ask = pb ? `<div class="adv-ask" style="--bc:${hex(pb.color)}"><p>${p.branch
      ? `<b>${pb.name}</b>(으)로 갈래를 바꿀까요? <b>${respecCost(p.level)} 골드</b>가 들고, 지금 갈래 스킬에 쓴 포인트는 돌려받습니다.`
      : `<b>${pb.name}</b>(으)로 전직할까요? 나중에 골드를 내고 바꿀 수 있습니다.`}</p>
      <div class="row"><button class="alt" data-adv-no>취소</button><button class="primary" data-adv-yes>전직하기</button></div></div>` : '';
    return head + (this.msg ? `<p class="adv-msg">${esc(this.msg)}</p>` : '') + ask + `<div class="adv-cards">${p.cls.branches.map((b) => {
      const mine = b.id === p.branch;
      const btn = mine ? '<span class="adv-cur">지금 갈래</span>' : `<button class="primary" data-branch="${b.id}" ${p.level < ADV_LEVEL ? 'disabled' : ''}>${p.branch ? '이 갈래로 바꾸기' : '이 길을 걷는다'}</button>`;
      return `<div class="adv-card${mine ? ' mine' : ''}" style="--bc:${hex(b.color)}">
        <h3>${b.name}<small>${b.role}</small></h3><p>${esc(b.desc)}</p><p class="perk">전직 보너스 · ${b.perk}</p>
        <div class="adv-sk">${[...b.skills, ...b.passives].map((s) => `<div title="${esc(s.desc)}"><img src="${iconUrl(s.id)}" alt=""><span>${esc(s.name)}<small>Lv.${s.req}${s.type === 'passive' ? ' · 패시브' : ''}</small></span></div>`).join('')}</div>
        ${btn}</div>`;
    }).join('')}</div>`;
  }

  render() {
    const g = this.game();
    if (!g) return;
    const p = g.player, c = p.cls;
    $('spCount').textContent = String(p.skillPoints);
    $('slotBar').innerHTML = p.slots.map((id, i) => `<button data-i="${i}" title="${id ? '눌러서 비우기' : '빈 칸'}" style="${id ? `background-image:url(${iconUrl(id)})` : ''}">${id ? '' : '+'}<span>${i + 1}</span></button>`).join('');
    const tabName = { active: '액티브', passive: '패시브', branch: g.canAdvance() ? '전직 !' : '전직' };
    $('skTabs').innerHTML = (['active', 'passive', 'branch'] as const).map((t) => `<button data-tab="${t}" class="${this.tab === t ? 'on' : ''}${t === 'branch' && g.canAdvance() ? ' glow' : ''}">${tabName[t]}</button>`).join('');
    if (this.tab === 'branch') { $('skList').innerHTML = this.branchTab(g); document.querySelector('.adv-ask')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const br = g.branchDef();
    const base = this.tab === 'active' ? c.skills : c.passives;
    const extra = br ? (this.tab === 'active' ? br.skills : br.passives) : [];
    $('skList').innerHTML = (this.tab === 'active' ? `<div class="srow"><img src="${iconUrl(c.attack.id)}" alt=""><div><b>${c.attack.name}</b><span class="rk">기본 공격</span><small>${c.attack.desc}</small></div></div>` : '')
      + base.map((s) => this.row(g, s)).join('')
      + (br ? `<div class="sk-sep" style="--bc:${hex(br.color)}">${br.name} 스킬</div>` + extra.map((s) => this.row(g, s)).join('') : '');
  }
}

// ───────── 가방 ─────────
const RB: Record<string, string> = { common: '#2a272e', magic: '#1c2a48', rare: '#3a3418', legendary: '#44260e', set: '#123a1e' };
// 장비 칸: [부위, 가로, 세로] — 배치는 CSS grid-area (사람 모양)
const DOLL: [Slot, number, number][] = [['weapon', 2, 4], ['helm', 2, 2], ['amulet', 1.5, 1.5], ['armor', 2, 3], ['gloves', 2, 2], ['ring', 1.5, 1.5], ['boots', 2, 2]];

export class Inventory {
  private sel: { bag?: number; slot?: Slot } = {};
  private drag: { it: Item; from: number | Slot; ghost: HTMLElement; el: HTMLElement; x0: number; y0: number; moved: boolean; drop?: HTMLElement } | null = null;
  onClose = () => {};

  constructor(private game: () => Game | null) {
    $('btnCloseEquip').addEventListener('click', () => this.close());
    $('btnSort').addEventListener('click', () => { this.game()?.sortBag(); this.sel = {}; this.render(); });
    $('invInfo').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'), g = this.game();
      if (!b || !g) return;
      if (b.dataset.act === 'equip' && this.sel.bag !== undefined) { if (!g.equipFromBag(this.sel.bag)) this.say('가방에 자리가 없습니다.'); else this.sel = {}; }
      if (b.dataset.act === 'unequip' && this.sel.slot) { if (!g.unequip(this.sel.slot)) this.say('가방에 자리가 없습니다.'); else this.sel = {}; }
      if (b.dataset.act === 'drop' && this.sel.bag !== undefined) { g.sell(this.sel.bag); this.sel = {}; }
      if (b.dataset.sock && this.sel.bag !== undefined) { const r = g.socketRune(this.sel.bag, b.dataset.sock as Slot); this.msg = r.msg; if (r.ok && !g.player.bag[this.sel.bag]?.rune) this.sel = {}; }
      this.render();
    });
    for (const el of [$('bagGrid'), $('doll')]) el.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', () => this.cancel());
  }

  get open() { return !$('equip').hidden; }
  show() { this.sel = {}; $('equip').hidden = false; this.render(); }
  close() { this.cancel(); $('equip').hidden = true; this.onClose(); }
  private say(t: string) { $('invInfo').insertAdjacentHTML('beforeend', `<p class="msg bad">${t}</p>`); }

  private cell() { return $('bagGrid').getBoundingClientRect().width / BAG_W; }

  render() {
    const g = this.game();
    if (!g) return;
    const p = g.player;
    $('invGold').textContent = p.gold.toLocaleString('ko-KR');
    const img = (it: Item) => itemImg(it) + sockDots(it);
    $('doll').innerHTML = DOLL.map(([s, w, h]) => {
      const it = p.equip[s];
      return `<div class="eq ${this.sel.slot === s ? 'sel' : ''} ${it ? `r-${it.rarity}` : ''}" data-slot="${s}" style="grid-area:${s};width:calc(var(--cell)*${w});height:calc(var(--cell)*${h});${it ? `--rb:${RB[it.rarity]};--rc:${RARITY_COLOR[it.rarity]}` : ''}">
        <em>${SLOT_NAME[s]}</em>${it ? img(it) : ''}</div>`;
    }).join('');
    $('bagGrid').innerHTML = p.bag.map((it, i) => {
      const [w, h] = itemSize(it);
      return `<div class="bi r-${it.rarity} ${this.sel.bag === i ? 'sel' : ''}" data-i="${i}" style="--x:${it.gx};--y:${it.gy};--w:${w};--h:${h};--rb:${RB[it.rarity]};--rc:${RARITY_COLOR[it.rarity]}88">
        ${img(it)}${it.plus ? `<span class="pl">+${it.plus}</span>` : ''}${runeWordOf(it) ? '<span class="rw">룬어</span>' : ''}</div>`;
    }).join('');
    const st: [string, string][] = [['공격력', String(p.atk)], ['방어력', String(p.def)], ['최대 체력', String(p.maxHp)], ['최대 마나', String(p.maxMp)],
      ['치명타 확률', `${(p.crit * 100).toFixed(1)}%`], ['치명타 피해', `${Math.round(p.critDmg * 100)}%`],
      ['이동 속도', `${Math.round((p.bonus.speedPct ?? 0) * 100)}%`], ['생명력 흡수', `${((p.bonus.leech ?? 0) * 100).toFixed(1)}%`], ['회피', `${((p.bonus.dodge ?? 0) * 100).toFixed(1)}%`],
      ['재사용 감소', `${Math.round(Math.min(0.4, p.bonus.cdr ?? 0) * 100)}%`], ['마법 아이템 발견', `${Math.round((p.bonus.mf ?? 0) * 100)}%`], ['골드 획득', `${Math.round((p.bonus.gf ?? 0) * 100)}%`],
      ['초당 체력 회복', `${((p.bonus.hpRegen ?? 0) * 100).toFixed(1)}%`]];
    const sets = Object.entries(setCounts(p.equip)).map(([id, n]) => { const d = setById(id)!; return [`<i style="color:${d.color}">${d.name}</i>`, `${n} / ${d.pieces.length}`] as [string, string]; });
    st.push(...sets);
    $('statList').innerHTML = st.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    this.info(g);
  }

  private info(g: Game) {
    const p = g.player;
    const it = this.sel.bag !== undefined ? p.bag[this.sel.bag] : this.sel.slot ? p.equip[this.sel.slot] : undefined;
    if (!it) { $('invInfo').innerHTML = '<span class="empty">아이템을 누르면 정보가 보입니다. 끌어서 칸을 옮기거나 장비 칸에 놓아 장착하세요. 룬은 소켓이 있는 장비 위에 끌어다 놓으면 끼워집니다.</span>' + this.msgHtml; return; }
    if (it.rune) { this.runeInfo(g, it); return; }
    const cur = this.sel.bag !== undefined ? p.equip[it.slot as Slot] : undefined;
    const btns = this.sel.bag !== undefined
      ? `<button data-act="equip">장착</button><button data-act="drop" class="alt">버리기 (+${sellPrice(it)} 골드)</button>`
      : `<button data-act="unequip" class="alt">해제</button>`;
    const set = setById(it.set), have = setCounts(p.equip)[it.set ?? ''] ?? 0;
    const setHtml = set ? `<div class="setbox" style="--sc:${set.color}"><b>${set.name} (${have} / ${set.pieces.length})</b><small class="lore">${esc(set.lore)}</small>
      <small>${set.pieces.map((pc) => `<span class="${p.equip[pc.slot]?.set === set.id ? 'on' : ''}">${esc(pc.name)}</span>`).join(' · ')}</small>
      ${set.bonus.map(([n, , d]) => `<small class="${have >= n ? 'on' : ''}">(${n}) ${esc(d)}</small>`).join('')}</div>` : '';
    $('invInfo').innerHTML = `<b style="color:${RARITY_COLOR[it.rarity]}">${esc(itemName(it))}</b>
      <small>${SLOT_NAME[it.slot]} · ${RARITY_NAME[it.rarity]} · 아이템 레벨 ${it.ilvl}</small><small>${esc(itemStats(it))}</small>
      ${it.mods ? `<small class="mods">${itemMods(it).map(esc).join('<br>')}</small>` : ''}${it.sockets ? `<small class="sock">${esc(socketLine(it))}</small>` : ''}${runeWordOf(it) ? `<small class="mods rw">${Object.entries(runeWordOf(it)!.mods).map(([k, v]) => esc(modText(k, v ?? 0))).join('<br>')}</small>` : ''}${setHtml}
      ${cur ? `<small>지금 장착: ${esc(itemName(cur))} (${esc(itemStats(cur))})</small>` : ''}<div class="row">${btns}</div>${this.msgHtml}`;
  }

  private msg = '';
  private get msgHtml() { const m = this.msg; this.msg = ''; return m ? `<p class="msg">${esc(m)}</p>` : ''; }
  // 룬: 효과 · 끼울 수 있는 장비 · 이 룬이 들어가는 룬어
  private runeInfo(g: Game, it: Item) {
    const d = runeById(it.rune)!, p = g.player;
    const fx = (m: Record<string, number | undefined>) => Object.entries(m).map(([k, v]) => modText(k, v ?? 0)).join(', ');
    const targets = (Object.entries(p.equip) as [Slot, Item][]).filter(([, e]) => e.sockets && (e.runes?.length ?? 0) < e.sockets);
    const words = RUNEWORDS.filter((w) => w.runes.includes(d.id));
    $('invInfo').innerHTML = `<b style="color:${d.color}">${d.name}${(it.qty ?? 1) > 1 ? ` × ${it.qty}` : ''}</b><small>룬 · 레벨 ${d.lv}부터 나옴</small>
      <small class="mods">무기에 끼우면: ${esc(fx(d.weapon))}<br>투구·갑옷에 끼우면: ${esc(fx(d.armor))}</small>
      ${words.length ? `<small class="sock">들어가는 룬어: ${words.map((w) => `${w.name} (${w.runes.map((r) => runeById(r)!.name.replace('의 룬', '')).join('-')})`).join(' · ')}</small>` : ''}
      <div class="row">${targets.map(([s, e]) => `<button data-sock="${s}">${SLOT_NAME[s]}에 끼우기 (${e.runes?.length ?? 0}/${e.sockets})</button>`).join('')}
      <button data-act="drop" class="alt">팔기 (+${sellPrice(it)} 골드)</button></div>
      <small class="empty">가방 속 장비에 끼우려면 룬을 그 장비 위로 끌어다 놓으세요. 같은 룬 3개는 대장장이가 다음 룬으로 합성해 줍니다.</small>${this.msgHtml}`;
  }

  // ── 끌어다 놓기 ──
  private down(e: PointerEvent) {
    const g = this.game(), t = e.target as HTMLElement;
    if (!g) return;
    const bi = t.closest<HTMLElement>('.bi'), eq = t.closest<HTMLElement>('.eq');
    let it: Item | undefined, from: number | Slot | undefined, el: HTMLElement | null = null;
    if (bi) { from = Number(bi.dataset.i); it = g.player.bag[from]; el = bi; }
    else if (eq) { from = eq.dataset.slot as Slot; it = g.player.equip[from]; el = eq; }
    if (!it || from === undefined || !el) return;
    e.preventDefault();
    const [w, h] = itemSize(it), c = this.cell();
    const ghost = document.createElement('div');
    ghost.className = 'ghost';
    ghost.style.width = `${w * c}px`; ghost.style.height = `${h * c}px`; ghost.style.setProperty('--cell', `${c}px`);
    ghost.innerHTML = itemImg(it);
    this.drag = { it, from, ghost, el, x0: e.clientX, y0: e.clientY, moved: false };
  }

  private target(e: PointerEvent) {
    const d = this.drag!, [w, h] = itemSize(d.it), r = $('bagGrid').getBoundingClientRect(), c = r.width / BAG_W;
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      const gx = Math.round((e.clientX - r.left) / c - w / 2), gy = Math.round((e.clientY - r.top) / c - h / 2);
      return { grid: true, gx: Math.max(0, Math.min(BAG_W - w, gx)), gy: Math.max(0, Math.min(BAG_H - h, gy)) };
    }
    const eq = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('.eq');
    return { grid: false, slot: eq?.dataset.slot as Slot | undefined, gx: 0, gy: 0 };
  }

  private move(e: PointerEvent) {
    const d = this.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
    if (!d.moved) { d.moved = true; document.body.appendChild(d.ghost); d.el.classList.add('drag'); }
    const gw = d.ghost.offsetWidth, gh = d.ghost.offsetHeight;
    d.ghost.style.left = `${e.clientX - gw / 2}px`; d.ghost.style.top = `${e.clientY - gh / 2}px`;
    const t = this.target(e), [w, h] = itemSize(d.it);
    d.drop?.remove(); d.drop = undefined;
    document.querySelectorAll('.eq.hot').forEach((x) => x.classList.remove('hot'));
    if (t.grid) {
      const g = this.game()!, p = g.player;
      const free = !p.bag.some((o) => o !== d.it && t.gx < o.gx! + itemSize(o)[0] && o.gx! < t.gx + w && t.gy < o.gy! + itemSize(o)[1] && o.gy! < t.gy + h);
      d.drop = document.createElement('div');
      d.drop.className = `drop ${free ? '' : 'bad'}`;
      d.drop.style.cssText = `--x:${t.gx};--y:${t.gy};--w:${w};--h:${h}`;
      $('bagGrid').appendChild(d.drop);
    } else if (t.slot === d.it.slot) document.querySelector(`.eq[data-slot="${t.slot}"]`)?.classList.add('hot');
  }

  private up(e: PointerEvent) {
    const d = this.drag, g = this.game();
    if (!d || !g) return;
    if (!d.moved) {
      this.sel = typeof d.from === 'number' ? { bag: d.from } : { slot: d.from };
      this.cancel(); this.render();
      return;
    }
    const t = this.target(e);
    // 룬을 장비 위에 놓으면 소켓에 끼운다
    if (d.it.rune && typeof d.from === 'number') {
      d.ghost.style.display = 'none';
      const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const bi = under?.closest<HTMLElement>('.bi'), eq = under?.closest<HTMLElement>('.eq');
      const dest = bi && Number(bi.dataset.i) !== d.from ? Number(bi.dataset.i) : eq?.dataset.slot as Slot | undefined;
      if (dest !== undefined && !g.itemAt(dest)?.rune && g.itemAt(dest)) {
        const r = g.socketRune(d.from, dest); this.msg = r.msg || this.msg;
        this.sel = {}; this.cancel(); this.render(); return;
      }
    }
    if (typeof d.from === 'number') {
      if (t.grid) g.moveInBag(d.from, t.gx, t.gy);
      else if (t.slot === d.it.slot) g.equipFromBag(d.from);
    } else if (t.grid) {
      g.unequip(d.from, t.gx, t.gy);
    }
    this.sel = {};
    this.cancel(); this.render();
  }

  private cancel() {
    const d = this.drag;
    if (!d) return;
    d.ghost.remove(); d.drop?.remove(); d.el.classList.remove('drag');
    document.querySelectorAll('.eq.hot').forEach((x) => x.classList.remove('hot'));
    this.drag = null;
  }
}

// ───────── 웨이포인트 ─────────
export class WaypointWindow {
  onClose = () => {};
  constructor(private game: () => Game | null) {
    $('btnCloseWp').addEventListener('click', () => this.close());
    $('wpList').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'), g = this.game();
      if (!b?.dataset.wp || !g) return;
      g.useWaypoint(b.dataset.wp);
      this.close();
    });
  }
  get open() { return !$('wpWin').hidden; }
  show() {
    const g = this.game();
    if (!g) return;
    const here = g.nearWaypoint()?.id;
    $('wpList').innerHTML = WAYPOINTS.map((w, i) => {
      const on = g.waypoints.has(w.id);
      const head = i === 0 || WAYPOINTS[i - 1].map !== w.map ? `<h3 class="sub">${MAPS[w.map].name}${mapOf(g.player.pos).id === w.map ? ' <span>현재 지방</span>' : ''}</h3>` : '';
      return `${head}<div class="item"><b style="color:${on ? '#9fd0ff' : '#6f6757'}">${w.name}</b><div class="btns">
        <button data-wp="${w.id}" ${!on || w.id === here ? 'disabled' : ''}>${w.id === here ? '현재 위치' : on ? '이동' : '미발견'}</button></div>
        <small>${on ? '활성화됨' : '가 본 적 없음'}</small></div>`;
    }).join('');
    $('wpWin').hidden = false;
  }
  close() { $('wpWin').hidden = true; this.onClose(); }
}

// ───────── NPC 대화 (퀘스트 받기 · 보고 · 선택 · 상점) ─────────
export class DialogWindow {
  onClose = () => {};
  onShop: (n: NpcDef) => void = () => {};
  private npc: NpcDef | null = null;
  private acts: (() => void)[] = [];
  private lineIdx = 0;
  constructor(private game: () => Game | null) {
    $('dlgOpts').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.i) this.acts[Number(b.dataset.i)]?.();
    });
  }
  get open() { return !$('dlg').hidden; }
  // 퀘스트 볼일이 없으면 false (바로 상점을 연다)
  hasBusiness(n: NpcDef) {
    const g = this.game();
    if (!g) return false;
    const q = g.npcQuests(n.id);
    return n.shop === 'talk' || q.offers.length + q.talks.length + q.later.length > 0;
  }
  show(n: NpcDef) {
    this.npc = n;
    $('dlgName').textContent = n.name; $('dlgTitle').textContent = n.title;
    this.root();
    $('dlg').hidden = false;
  }
  close() { $('dlg').hidden = true; this.npc = null; this.onClose(); }
  private render(lines: string[], opts: [string, string, () => void, boolean?][]) {
    $('dlgText').innerHTML = lines.map((l) => `<p>${esc(l)}</p>`).join('');
    this.acts = opts.map((o) => o[2]);
    $('dlgOpts').innerHTML = opts.map(([label, cls, , dis], i) => `<button data-i="${i}" class="${cls}" ${dis ? 'disabled' : ''}>${label}</button>`).join('');
  }
  private root() {
    const g = this.game(), n = this.npc;
    if (!g || !n) return;
    const q = g.npcQuests(n.id), lines = npcLines(n, g.flags);
    const opts: [string, string, () => void, boolean?][] = [];
    for (const t of q.talks) {
      if (t.opts) for (const o of t.opts) opts.push([`◆ [${KIND_NAME[t.d.kind]}] ${esc(o.label)}${o.cost ? ` (${o.cost} 골드)` : ''}`, `q ${t.d.kind}`, () => {
        const r = g.choose(t.d.id, o);
        this.after(r.say, r.ok);
      }, !!o.cost && g.player.gold < o.cost]);
      else opts.push([`? [${KIND_NAME[t.d.kind]}] ${esc(t.d.title)} — 이야기하기`, `q ${t.d.kind}`, () => this.after(g.talkStep(t.d.id), true)]);
    }
    for (const d of q.offers) opts.push([`! [${KIND_NAME[d.kind]}] ${esc(d.title)}`, `q ${d.kind}`, () => this.offer(d)]);
    for (const d of q.later) opts.push([`[${KIND_NAME[d.kind]}] ${esc(d.title)} (Lv.${d.level} 필요)`, `q ${d.kind}`, () => {}, true]);
    if (n.shop !== 'talk') opts.push([{ potion: '물건 보기', weapon: '물건 보기', smith: '강화하기', exchange: '거래소 열기', inn: '쉬어 가기' }[n.shop as string] ?? '상점', 'ok', () => { const nn = n; this.close(); this.onShop(nn); }]);
    opts.push(['작별 인사', '', () => this.close()]);
    this.render([lines[this.lineIdx++ % lines.length]], opts);
  }
  private offer(d: QuestDef) {
    const g = this.game()!;
    this.render(d.offer, [
      ['수락한다', 'ok', () => { g.acceptQuest(d.id); this.root(); }],
      ['다음에 하겠다', '', () => this.root()],
    ]);
  }
  private after(say: string[], ok: boolean) {
    if (!ok && !say.length) { this.root(); return; }
    this.render(say.length ? say : ['…'], [['계속', 'ok', () => this.root()]]);
  }
}

// ───────── 퀘스트 목록 ─────────
export class QuestLog {
  onClose = () => {};
  private tab: QuestKind = 'main';
  constructor(private game: () => Game | null) {
    $('btnCloseQ').addEventListener('click', () => this.close());
    $('qTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.tab) { this.tab = b.dataset.tab as QuestKind; this.render(); }
    });
    $('qList').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'), g = this.game();
      if (b?.dataset.track && g) { g.tracked = b.dataset.track; this.render(); }
    });
  }
  get open() { return !$('qlog').hidden; }
  show() { this.render(); $('qlog').hidden = false; }
  close() { $('qlog').hidden = true; this.onClose(); }
  private render() {
    const g = this.game();
    if (!g) return;
    const all = QUESTS.filter((d) => d.kind === this.tab);
    $('qTabs').innerHTML = (['main', 'sub', 'hidden'] as QuestKind[]).map((k) => {
      const list = QUESTS.filter((d) => d.kind === k), n = list.filter((d) => g.done.has(d.id)).length;
      return `<button data-tab="${k}" class="${this.tab === k ? 'on' : ''}">${KIND_NAME[k]} ${n}/${list.length}</button>`;
    }).join('');
    const npcName = (id?: string) => NPCS.find((n) => n.id === id)?.name ?? '';
    const rows: string[] = [];
    for (const d of all) {
      const q = g.qstate(d.id), done = g.done.has(d.id);
      if (q) {
        const steps = d.steps.map((s, i) => {
          const gl = s.goal, cnt = i === q.step && (gl.t === 'kill' || gl.t === 'collect' || gl.t === 'gather') ? ` (${Math.min(q.n, gl.n)}/${gl.n})` : '';
          return `<li class="${i < q.step ? 'ok' : i === q.step ? 'cur' : ''}">${i <= q.step ? esc(s.text) + cnt : '…'}</li>`;
        }).join('');
        rows.push(`<div class="qitem"><b>${esc(d.title)}</b><small>진행 중${g.tracked === d.id ? ' · 추적 중' : ''}</small><ol>${steps}</ol>
          <div class="btns"><button data-track="${d.id}" ${g.tracked === d.id ? 'disabled' : ''}>추적</button></div></div>`);
      } else if (done) rows.push(`<div class="qitem done"><b>${esc(d.title)}</b><small>완료</small></div>`);
      else if (d.kind !== 'hidden' && d.giver) {
        const avail = g.npcQuests(d.giver).offers.includes(d);
        rows.push(`<div class="qitem${avail ? '' : ' done'}"><b>${avail ? esc(d.title) : '???'}</b><small>${avail ? `${npcName(d.giver)}에게 받을 수 있음` : '아직 조건이 맞지 않음'}${d.level && g.player.level < d.level ? ` · Lv.${d.level}` : ''}</small></div>`);
      }
    }
    if (this.tab === 'hidden') {
      const left = all.filter((d) => !g.qstate(d.id) && !g.done.has(d.id)).length;
      if (left) rows.push(`<div class="qitem done"><b>??? × ${left}</b><small>세계 어딘가에 숨겨진 이야기가 있습니다</small></div>`);
    }
    $('qList').innerHTML = rows.join('') || '<p>아직 퀘스트가 없습니다.</p>';
  }
}

// ───────── 심연의 문 (무작위 던전 입구) ─────────
export class AbyssWindow {
  onClose = () => {};
  constructor(private game: () => Game | null) {
    $('btnCloseAbyss').addEventListener('click', () => this.close());
    $('abyssList').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'), g = this.game();
      if (!b?.dataset.floor || !g) return;
      this.close();
      g.enterAbyss(Number(b.dataset.floor));
    });
  }
  get open() { return !$('abyssWin').hidden; }
  show() {
    const g = this.game();
    if (!g) return;
    $('abyssList').innerHTML = g.abyssFloors().map((d) => `<div class="item"><b style="color:#c8a0ff">심연 ${d}층</b><div class="btns"><button data-floor="${d}">내려가기</button></div>
      <small>몬스터 Lv.${1 + d * 2}${d % 5 === 0 ? ' · 감시자' : ''}</small></div>`).join('') + `<small class="empty">가장 깊이 간 곳: ${g.abyssBest ? `${g.abyssBest}층` : '없음'} · 5층마다 그 층부터 다시 시작할 수 있습니다</small>`;
    $('abyssWin').hidden = false;
  }
  close() { $('abyssWin').hidden = true; this.onClose(); }
}
