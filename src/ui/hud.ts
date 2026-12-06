import type { Game } from '../core/game';
import { xpToNext } from '../core/game';
import type { ClassDef, GameEvent } from '../core/types';
import { RARITY_COLOR } from '../core/loot';
import type { Scene3D } from '../render/scene';
import { SLOT_COUNT } from '../core/game';
import { iconUrl } from '../data/classes';
import { BOSS_HOME, BOUNDS, BUILDINGS, GATE, NPCS, pathX, TOWN, WAYPOINTS, zoneAt } from '../core/world';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
export const glyph = (c: ClassDef) => ({ warrior: '劍', rogue: '影', archer: '弓', mage: '魔' })[c.id];

interface Num { el: HTMLElement; pos: { x: number; z: number }; t: number; y: number }

export class Hud {
  private nums: Num[] = [];
  private toastT = 0;
  private mapBg: HTMLCanvasElement | null = null;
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
    if (this.mapT <= 0) { this.mapT = 0.1; this.drawMap(g); }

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

  // ───── 미니맵 ─────
  private mapXY(x: number, z: number, c: HTMLCanvasElement) {
    return [((x - BOUNDS.minX) / (BOUNDS.maxX - BOUNDS.minX)) * c.width, ((z - BOUNDS.minZ) / (BOUNDS.maxZ - BOUNDS.minZ)) * c.height];
  }

  private drawBg(c: HTMLCanvasElement) {
    const bg = document.createElement('canvas');
    bg.width = c.width; bg.height = c.height;
    const x = bg.getContext('2d')!;
    const band = (z0: number, z1: number, col: string) => { const [, a] = this.mapXY(0, z0, bg), [, b] = this.mapXY(0, z1, bg); x.fillStyle = col; x.fillRect(0, a, bg.width, b - a); };
    band(BOUNDS.minZ, -72, '#2a2230'); band(-72, -22, '#3a3632'); band(-22, BOUNDS.maxZ, '#2c3a22');
    // 길
    x.strokeStyle = '#7a6040'; x.lineWidth = 3; x.beginPath();
    for (let z = BOUNDS.minZ + 4; z <= TOWN.minZ; z += 2) { const [px, py] = this.mapXY(pathX(z), z, bg); z === BOUNDS.minZ + 4 ? x.moveTo(px, py) : x.lineTo(px, py); }
    x.stroke();
    // 마을
    const [tx, ty] = this.mapXY(TOWN.minX, TOWN.minZ, bg), [tx2, ty2] = this.mapXY(TOWN.maxX, TOWN.maxZ, bg);
    x.fillStyle = '#4c5a34'; x.fillRect(tx, ty, tx2 - tx, ty2 - ty);
    x.strokeStyle = '#c8a060'; x.lineWidth = 1.5; x.strokeRect(tx, ty, tx2 - tx, ty2 - ty);
    const [gx, gy] = this.mapXY(GATE.x - GATE.half, GATE.z, bg), [gx2] = this.mapXY(GATE.x + GATE.half, GATE.z, bg);
    x.fillStyle = '#4c5a34'; x.fillRect(gx, gy - 2, gx2 - gx, 4);
    x.fillStyle = '#8a6a4a';
    for (const b of BUILDINGS) { const [a1, b1] = this.mapXY(b.x - b.w, b.z - b.d, bg), [a2, b2] = this.mapXY(b.x + b.w, b.z + b.d, bg); x.fillRect(a1, b1, a2 - a1, b2 - b1); }
    // 웨이포인트
    for (const w of WAYPOINTS) { const [a, b] = this.mapXY(w.pos.x, w.pos.z, bg); x.fillStyle = '#7ab8ff'; x.fillRect(a - 2.5, b - 2.5, 5, 5); }
    // 보스 무덤
    const [bx, by] = this.mapXY(BOSS_HOME.x, BOSS_HOME.z, bg);
    x.fillStyle = '#c8302a'; x.font = 'bold 12px sans-serif'; x.textAlign = 'center'; x.fillText('☠', bx, by + 4);
    return bg;
  }

  private drawMap(g: Game) {
    const c = $('minimap') as HTMLCanvasElement;
    if (!this.mapBg) this.mapBg = this.drawBg(c);
    const x = c.getContext('2d')!;
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(this.mapBg, 0, 0);
    x.fillStyle = '#ffd24a';
    for (const n of NPCS) { const [a, b] = this.mapXY(n.pos.x, n.pos.z, c); x.fillRect(a - 1, b - 1, 2.5, 2.5); }
    for (const m of g.monsters) {
      const [a, b] = this.mapXY(m.pos.x, m.pos.z, c);
      x.fillStyle = m.boss ? '#ff3b2f' : m.elite ? '#ffc14a' : '#e0584e';
      x.beginPath(); x.arc(a, b, m.boss ? 3.5 : 1.6, 0, Math.PI * 2); x.fill();
    }
    if (g.portal) { const [a, b] = this.mapXY(g.portal.field.x, g.portal.field.z, c); x.fillStyle = '#4aa0ff'; x.beginPath(); x.arc(a, b, 3, 0, Math.PI * 2); x.fill(); }
    const p = g.player, [px, py] = this.mapXY(p.pos.x, p.pos.z, c);
    x.save(); x.translate(px, py); x.rotate(-p.facing + Math.PI);
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(0, -5); x.lineTo(3.5, 3.5); x.lineTo(-3.5, 3.5); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }
}
