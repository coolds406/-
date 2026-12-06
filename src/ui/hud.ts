import { cellCenter, dungeon, GRID } from '../core/dungeon';
import type { Game } from '../core/game';
import { xpToNext } from '../core/game';
import type { ClassDef, GameEvent } from '../core/types';
import { RARITY_COLOR } from '../core/loot';
import type { Scene3D } from '../render/scene';
import { SLOT_COUNT } from '../core/game';
import { iconUrl } from '../data/classes';
import { BANDIT_CAMP, BOSSES, BUILDINGS, CAMP, CITY, CITY_BUILDINGS, inRect, LAKE, LAVA_POOLS, mapOf, npcVisible, NPCS, PASSES, WAYPOINTS, zoneAt, type GameMap } from '../core/world';
import { KIND_NAME, questById } from '../core/quests';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
export const glyph = (c: ClassDef) => ({ warrior: '劍', rogue: '影', archer: '弓', mage: '魔' })[c.id];

interface Num { el: HTMLElement; pos: { x: number; z: number }; t: number; y: number }

export class Hud {
  private nums: Num[] = [];
  private toastT = 0;
  private mapBg = new Map<string, HTMLCanvasElement>();
  private map: GameMap | null = null;
  private trackKey = '';
  private mapT = 0;
  private zoneId = '';

  setup(g: Game) {
    const c = g.player.cls;
    $('portrait').textContent = glyph(c);
    $('portrait').style.background = `radial-gradient(circle at 40% 35%, ${hex(c.color)}, #1a1520)`;
    $('hName').textContent = c.name;
    const atk = $('btnAttack');
    atk.innerHTML = `<span class="key">SPACE</span>`;
    atk.style.background = `center/cover url(${iconUrl(c.attack.id)})`;
    atk.setAttribute('aria-label', c.attack.name);
    this.slotKey = '';
    this.refreshSlots(g);
    $('loot').innerHTML = '';
  }

  private slotKey = '';
  // 스킬 바 6칸: 아이콘 그림 + 단계 + 재사용 대기
  refreshSlots(g: Game) {
    const p = g.player;
    const key = p.slots.map((id) => `${id}:${id ? g.rank(id) : 0}`).join(',');
    if (key === this.slotKey) return;
    this.slotKey = key;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const b = $(`sk${i}`), s = g.skillAt(i);
      b.classList.toggle('empty', !s);
      if (!s) {
        b.innerHTML = `+<span class="key">${i + 1}</span>`;
        b.style.background = ''; b.title = '빈 칸 — 스킬 창(K)에서 스킬을 넣으세요';
        b.setAttribute('aria-label', `빈 스킬 칸 ${i + 1}`);
        continue;
      }
      b.innerHTML = `<span class="rk">${g.rank(s.id)}</span><span class="key">${i + 1}</span><div class="cd"><b></b></div>`;
      b.title = `${s.name} — ${s.desc} (마나 ${s.mp})`;
      b.setAttribute('aria-label', s.name);
      b.style.background = `center/cover url(${iconUrl(s.id)})`;
    }
  }

  update(g: Game, scene: Scene3D, dt: number) {
    const p = g.player;
    $('hLv').textContent = `Lv.${p.level}`;
    ($('hpFill') as HTMLElement).style.transform = `scaleX(${p.hp / p.maxHp})`;
    ($('mpFill') as HTMLElement).style.transform = `scaleX(${p.mp / p.maxMp})`;
    ($('xpFill') as HTMLElement).style.transform = `scaleX(${p.xp / xpToNext(p.level)})`;
    $('hpText').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    $('mpText').textContent = `${Math.floor(p.mp)} / ${p.maxMp}`;
    $('gold').textContent = p.gold.toLocaleString('ko-KR');
    $('kills').textContent = String(p.kills);
    $('potions').textContent = String(p.potions);
    $('btnAuto').classList.toggle('on', g.auto);
    $('btnAuto').setAttribute('aria-pressed', String(g.auto));

    this.refreshSlots(g);
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = g.skillAt(i);
      if (!s) continue;
      const b = $(`sk${i}`), cd = p.cds[s.id] ?? 0, full = g.scaled(s).cd;
      const ov = b.querySelector('.cd') as HTMLElement;
      ov.style.setProperty('--p', `${(cd / full) * 100}%`);
      (ov.firstElementChild as HTMLElement).textContent = cd > 0 ? Math.ceil(cd).toString() : '';
      b.classList.toggle('nomp', p.mp < s.mp);
    }
    $('spBadge').hidden = p.skillPoints <= 0;
    $('spBadge').textContent = String(p.skillPoints);

    const boss = g.monsters.find((m) => m.boss && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 30);
    $('bossBar').hidden = !boss;
    if (boss) {
      $('bossName').textContent = `${boss.name} Lv.${boss.level}`;
      ($('bossHp') as HTMLElement).style.transform = `scaleX(${boss.hp / boss.maxHp})`;
    }
    const z = zoneAt(p.pos);
    if (z.id !== this.zoneId) {
      this.zoneId = z.id;
      const tag = $('zoneTag');
      tag.className = `zone-tag${z.safe ? ' safe' : ''}`;
      tag.innerHTML = `${z.name} · <b>${z.safe ? '안전 지대' : `Lv.${z.lv[0]}${z.lv[1] !== z.lv[0] ? `~${z.lv[1]}` : ''}`}</b>`;
    }
    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 0.1; this.drawMap(g); this.drawTracker(g); }

    // 피해 숫자
    this.nums = this.nums.filter((n) => {
      n.t += dt;
      const s = scene.toScreen(n.pos, n.y + n.t * 1.6);
      n.el.style.left = `${s.x}px`; n.el.style.top = `${s.y}px`;
      n.el.style.opacity = String(Math.max(0, 1 - Math.max(0, n.t - 0.45) / 0.4));
      if (n.t > 0.85) { n.el.remove(); return false; }
      return true;
    });
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').classList.remove('on'); }
  }

  handle(e: GameEvent) {
    if (e.type === 'damage') this.num(String(e.amount), e.crit ? 'crit' : e.toPlayer ? 'hurt' : '', e.pos, e.toPlayer ? 2 : 1.6);
    if (e.type === 'heal') this.num(`+${e.amount}`, 'heal', e.pos, 2.2);
    if (e.type === 'levelup') this.toast(`레벨 업! Lv.${e.level} · 스킬 포인트 +1`);
    if (e.type === 'learn') this.learnToast(e.skill.id, e.skill.name, e.skill.type === 'passive');
    if (e.type === 'toast') this.toast(e.text);
    if (e.type === 'quest') this.questBanner(e.kind, e.title, e.text, e.state);
    if (e.type === 'zone') this.toast(e.safe ? `${e.name} · 안전 지대` : `${e.name} · 권장 Lv.${e.lv[0]}${e.lv[1] !== e.lv[0] ? `~${e.lv[1]}` : ''}`);
    if (e.type === 'loot') {
      const d = document.createElement('div');
      d.textContent = e.text;
      d.style.color = e.rarity ? RARITY_COLOR[e.rarity] : '#ffd24a';
      const box = $('loot');
      box.prepend(d);
      while (box.children.length > 6) box.lastElementChild!.remove();
      setTimeout(() => d.remove(), 3300);
    }
  }

  private num(text: string, cls: string, pos: { x: number; z: number }, y: number) {
    if (this.nums.length > 60) return;
    const el = document.createElement('div');
    el.className = `num ${cls}`;
    el.textContent = text;
    $('nums').appendChild(el);
    this.nums.push({ el, pos: { x: pos.x + (Math.random() - 0.5) * 0.6, z: pos.z }, t: 0, y });
  }

  private learnToast(id: string, name: string, passive: boolean) {
    const d = document.createElement('div');
    d.className = 'learn';
    d.innerHTML = `<img src="${iconUrl(id)}" alt=""><div><small>새 ${passive ? '패시브' : '액티브'} 스킬</small><b>${esc(name)}</b></div>`;
    $('hud').appendChild(d);
    setTimeout(() => d.remove(), 3600);
  }

  toast(text: string) {
    $('toast').textContent = text;
    $('toast').classList.add('on');
    this.toastT = 2.2;
  }

  // ───── 퀘스트 알림 · 추적창 ─────
  private questBanner(kind: 'main' | 'sub' | 'hidden', title: string, text: string, state: 'start' | 'step' | 'done') {
    const d = document.createElement('div');
    d.className = `qbanner ${kind} ${state}`;
    d.innerHTML = `<small>${KIND_NAME[kind]} 퀘스트 · ${state === 'start' ? '시작' : state === 'done' ? '완료' : '진행'}</small><b>${esc(title)}</b><span>${esc(text)}</span>`;
    $('hud').appendChild(d);
    this.trackKey = '';
    setTimeout(() => d.remove(), state === 'done' ? 4200 : 3200);
  }

  private drawTracker(g: Game) {
    const list = [...g.quests].sort((a, b) => (a.id === g.tracked ? -1 : b.id === g.tracked ? 1 : 0)).slice(0, 3);
    const rows = list.map((q) => {
      const d = questById(q.id)!, st = d.steps[q.step], gl = st.goal;
      const cnt = gl.t === 'kill' || gl.t === 'collect' || gl.t === 'gather' ? ` <i>${Math.min(q.n, gl.n)}/${gl.n}</i>` : '';
      return `<div class="qt ${d.kind}${q.id === g.tracked ? ' on' : ''}" data-q="${q.id}"><b>${KIND_NAME[d.kind]} · ${esc(d.title)}</b><span>${esc(st.text)}${cnt}</span></div>`;
    }).join('');
    const key = rows;
    if (key === this.trackKey) return;
    this.trackKey = key;
    $('qTrack').innerHTML = rows;
  }

  // ───── 미니맵 (지금 있는 지방) ─────
  private mapXY(x: number, z: number, c: HTMLCanvasElement) {
    const B = (this.map ?? mapOf({ x: 0, z: 0 })).bounds;
    return [((x - B.minX) / (B.maxX - B.minX)) * c.width, ((z - B.minZ) / (B.maxZ - B.minZ)) * c.height];
  }

  private drawBg(c: HTMLCanvasElement, M: GameMap) {
    const bg = document.createElement('canvas');
    bg.width = c.width; bg.height = c.height;
    const x = bg.getContext('2d')!, B = M.bounds, T = M.town.rect;
    const band = (z0: number, z1: number, col: string) => { const [, a] = this.mapXY(0, z0, bg), [, b] = this.mapXY(0, z1, bg); x.fillStyle = col; x.fillRect(0, a, bg.width, b - a); };
    const rect = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, col: string) => { const [a, b] = this.mapXY(r.minX, r.minZ, bg), [a2, b2] = this.mapXY(r.maxX, r.maxZ, bg); x.fillStyle = col; x.fillRect(a, b, a2 - a, b2 - b); };
    if (M.modern) {
      // 도시: 회색 블록 + 밝은 도로 + 건물
      x.fillStyle = '#3a3e46'; x.fillRect(0, 0, bg.width, bg.height);
      x.fillStyle = '#7c8088';
      for (const ax of CITY.avenues) rect({ minX: ax - CITY.half, maxX: ax + CITY.half, minZ: B.minZ, maxZ: B.maxZ }, '#7c8088');
      for (const sz of CITY.streets) rect({ minX: B.minX, maxX: B.maxX, minZ: sz - CITY.half, maxZ: sz + CITY.half }, '#7c8088');
      const [px, py] = this.mapXY(T.minX + (T.maxX - T.minX) / 2, M.town.plaza.z, bg), [rx] = this.mapXY(T.minX + (T.maxX - T.minX) / 2 + 19, 0, bg);
      x.fillStyle = '#3e5a3a'; x.beginPath(); x.arc(px, py, rx - px, 0, 7); x.fill();
      x.fillStyle = '#9a9ca4'; x.beginPath(); x.arc(px, py, (rx - px) * 0.52, 0, 7); x.fill();
      for (const b of CITY_BUILDINGS) rect({ minX: b.x - b.s * 0.8, maxX: b.x + b.s * 0.8, minZ: b.z - b.s * 0.8, maxZ: b.z + b.s * 0.8 }, '#5a6a8a');
      for (const w of WAYPOINTS) { if (w.map !== M.id) continue; const [a, b] = this.mapXY(w.pos.x, w.pos.z, bg); x.fillStyle = '#7ab8ff'; x.fillRect(a - 2.5, b - 2.5, 5, 5); }
      return bg;
    }
    if (M.theme === 'dungeon') {
      // 심연: 층마다 바뀌므로 그때그때 그린다 (지나갈 수 있는 칸만)
      x.fillStyle = '#0c0a10'; x.fillRect(0, 0, bg.width, bg.height);
      const f = dungeon();
      if (f) {
        for (let cy = 0; cy < GRID; cy++) for (let cx = 0; cx < GRID; cx++) {
          if (f.solid[cy * GRID + cx]) continue;
          const p0 = cellCenter(cx, cy), [a, b] = this.mapXY(p0.x - 1, p0.z - 1, bg), [a2, b2] = this.mapXY(p0.x + 1, p0.z + 1, bg);
          x.fillStyle = '#4a4252'; x.fillRect(a, b, a2 - a + 0.5, b2 - b + 0.5);
        }
        const [sa, sb] = this.mapXY(f.stairs.x, f.stairs.z, bg);
        x.fillStyle = '#ffd24a'; x.font = 'bold 12px sans-serif'; x.textAlign = 'center'; x.fillText('▼', sa, sb + 4);
      }
      return bg;
    }
    if (M.theme === 'ember') {
      band(B.minZ, -45, '#2a1410'); band(-45, 0, '#3a2018'); band(0, B.maxZ, '#3a2a22');
      for (const l of LAVA_POOLS) { const [a, b] = this.mapXY(l.x, l.z, bg), [a2] = this.mapXY(l.x + l.r, l.z, bg); x.fillStyle = '#ff6a1a'; x.beginPath(); x.arc(a, b, a2 - a, 0, 7); x.fill(); }
    } else if (M.snow) { band(B.minZ, -30, '#4a5466'); band(-30, B.maxZ, '#8a96a8'); rect(LAKE, '#7aa8c8'); }
    else { band(B.minZ, -72, '#2a2230'); band(-72, -22, '#3a3632'); band(-22, B.maxZ, '#2c3a22'); rect(CAMP, '#5a5030'); rect(BANDIT_CAMP, '#4a3024'); }
    // 길
    x.strokeStyle = M.snow ? '#b8b0a0' : '#7a6040'; x.lineWidth = 3; x.beginPath();
    for (let z = B.minZ + 4; z <= T.minZ; z += 2) { const [px, py] = this.mapXY(M.pathX(z), z, bg); z === B.minZ + 4 ? x.moveTo(px, py) : x.lineTo(px, py); }
    x.stroke();
    for (const r of M.roads) rect(r, M.snow ? '#b8b0a0' : '#7a6040');
    // 마을
    const [tx, ty] = this.mapXY(T.minX, T.minZ, bg), [tx2, ty2] = this.mapXY(T.maxX, T.maxZ, bg);
    x.fillStyle = M.theme === 'ember' ? '#5a4030' : M.snow ? '#a8b0bc' : '#4c5a34'; x.fillRect(tx, ty, tx2 - tx, ty2 - ty);
    x.strokeStyle = '#c8a060'; x.lineWidth = 1.5; x.strokeRect(tx, ty, tx2 - tx, ty2 - ty);
    x.fillStyle = '#8a6a4a';
    for (const b of BUILDINGS) { if (!inRect(b, T)) continue; const [a1, b1] = this.mapXY(b.x - b.w, b.z - b.d, bg), [a2, b2] = this.mapXY(b.x + b.w, b.z + b.d, bg); x.fillRect(a1, b1, a2 - a1, b2 - b1); }
    // 웨이포인트 · 고갯길 · 보스
    for (const w of WAYPOINTS) { if (w.map !== M.id) continue; const [a, b] = this.mapXY(w.pos.x, w.pos.z, bg); x.fillStyle = '#7ab8ff'; x.fillRect(a - 2.5, b - 2.5, 5, 5); }
    x.font = 'bold 12px sans-serif'; x.textAlign = 'center';
    for (const ps of PASSES) { if (mapOf(ps.sign) !== M) continue; const [a, b] = this.mapXY(ps.sign.x, ps.sign.z, bg); x.fillStyle = '#cfe8ff'; x.fillText('⛰', a, b + 4); }
    for (const bs of BOSSES) { if (mapOf(bs.home) !== M) continue; const [a, b] = this.mapXY(bs.home.x, bs.home.z, bg); x.fillStyle = '#c8302a'; x.fillText('☠', a, b + 4); }
    return bg;
  }

  private drawMap(g: Game) {
    const c = $('minimap') as HTMLCanvasElement;
    const M = mapOf(g.player.pos);
    this.map = M;
    const key = M.theme === 'dungeon' ? `dungeon:${dungeon()?.seed}` : M.id;
    if (!this.mapBg.has(key)) this.mapBg.set(key, this.drawBg(c, M));
    const x = c.getContext('2d')!;
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(this.mapBg.get(key)!, 0, 0);
    const here = (p: { x: number; z: number }) => mapOf(p) === M;
    for (const n of NPCS) {
      if (!here(n.pos) || !npcVisible(n, g.flags)) continue;
      const mk = g.npcMark(n.id), [a, b] = this.mapXY(n.pos.x, n.pos.z, c);
      if (mk) { x.fillStyle = mk === '?' ? '#7af0ff' : '#ffd700'; x.font = 'bold 11px sans-serif'; x.textAlign = 'center'; x.fillText(mk, a, b + 4); }
      else { x.fillStyle = '#ffd24a'; x.fillRect(a - 1, b - 1, 2.5, 2.5); }
    }
    // 퀘스트 목표
    for (const t of g.questTargets()) {
      if (!here(t.pos) || NPCS.some((n) => n.pos === t.pos)) continue;
      const [a, b] = this.mapXY(t.pos.x, t.pos.z, c);
      x.strokeStyle = '#ffd860'; x.lineWidth = 1.5; x.beginPath(); x.arc(a, b, t.id === g.tracked ? 4 : 2.6, 0, Math.PI * 2); x.stroke();
    }
    for (const m of g.monsters) {
      const [a, b] = this.mapXY(m.pos.x, m.pos.z, c);
      x.fillStyle = m.boss ? '#ff3b2f' : m.elite ? '#ffc14a' : '#e0584e';
      x.beginPath(); x.arc(a, b, m.boss ? 3.5 : 1.6, 0, Math.PI * 2); x.fill();
    }
    if (g.portal) for (const pt of [g.portal.field, g.portal.town]) { if (!here(pt)) continue; const [a, b] = this.mapXY(pt.x, pt.z, c); x.fillStyle = '#4aa0ff'; x.beginPath(); x.arc(a, b, 3, 0, Math.PI * 2); x.fill(); }
    const p = g.player, [px, py] = this.mapXY(p.pos.x, p.pos.z, c);
    x.save(); x.translate(px, py); x.rotate(-p.facing + Math.PI);
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(0, -5); x.lineTo(3.5, 3.5); x.lineTo(-3.5, 3.5); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }
}
