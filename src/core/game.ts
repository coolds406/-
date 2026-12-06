import type { ClassDef, Drop, GameEvent, Input, Item, Listing, Monster, MonsterKind, Player, Projectile, SkillDef, Slot, Vec } from './types';
import { MONSTERS } from '../data/monsters';
import { angleDiff, angleOf, dist, fromAngle, norm, sub } from './vec';
import { rand } from './rng';
import { ABYSS_GATES, BOSSES, MAPS, inRect, inSafe, inTown, levelAt, makeProps, mapOf, npcVisible, NPCS, PASSES, resolve, SPAWN_POINT, spawnCamps, WAYPOINTS, zoneAt, type BossDef, type NpcDef, type Prop, type Waypoint } from './world';
import { QUESTS, questById, type ChoiceOpt, type QuestDef } from './quests';
import { MAX_RANK, rankMult } from '../data/classes';
import { ADV_LEVEL, branchOf, respecCost } from '../data/branches';
import { buyPrice, enhanceCost, ENH_RATE, itemName, itemScore, itemSize, makeItem, makeSetItem, MAX_PLUS, rollRarity, RARITY_NAME, sellPrice, eff, setById, setCounts, makeRune, maxSockets } from './loot';
import { allMods, nextRune, rollRune, runeById, runeWordOf } from './runes';
import type { SaveData } from './save';
import { bossFloor, dungeon, generateFloor, isSolid, setFloor } from './dungeon';

export const xpToNext = (lvl: number) => Math.round(40 * Math.pow(lvl, 1.6));
export const BAG_W = 12, BAG_H = 10;
export const SLOT_COUNT = 6;
export const RUNE_STACK = 99;
export const potionPrice = (lvl: number) => 12 + lvl * 3;

export class Game {
  player: Player;
  monsters: Monster[] = [];
  projectiles: Projectile[] = [];
  drops: Drop[] = [];
  events: GameEvent[] = [];
  props: Prop[] = makeProps();
  auto = false;
  time = 0;
  bossCounter = 0;
  bossCd: Record<string, number> = {}; // 보스별 다시 나타나기까지 남은 시간
  // 퀘스트: 진행 중 · 끝낸 것 · 세계 상태 플래그
  quests: { id: string; step: number; n: number; got: number[] }[] = [];
  done = new Set<string>();
  flags = new Set<string>();
  tracked: string | null = null;
  private passMsgT = 0;
  zone = '';
  shopStock: Item[] = [];
  market: Listing[] = [];
  waypoints = new Set<string>(['town', 'city']);
  portal: { field: Vec; town: Vec } | null = null; // 열려 있는 마을 포탈 (필드 쪽 위치)
  private pending: { t: number; kind: 'strike' | 'shot'; pos: Vec; s: SkillDef; fx: string }[] = [];
  private rageAmt = 0;
  private hasteAmt = 0;
  // 장판 (성역 · 독 웅덩이 · 불바다 …)
  fields: { pos: Vec; s: SkillDef; t: number; next: number }[] = [];
  private stockLevel = 0;
  private marketT = 0;
  private nextId = 1;

  constructor(cls: ClassDef, save?: SaveData) {
    this.player = {
      id: 0, pos: { ...SPAWN_POINT }, facing: 0, hp: 1, maxHp: 1, radius: 0.5, speed: cls.speed, hitFlash: 0,
      cls, level: save?.level ?? 1, xp: save?.xp ?? 0, mp: 1, maxMp: 1, atk: 1, def: 0, crit: 0, critDmg: cls.critDmg,
      gold: save?.gold ?? 0, potions: save?.potions ?? 5, potionCd: 0, cds: {}, attackTimer: 0, actionLock: 0, swing: 0,
      guard: 0, stealth: 0, dash: null, equip: save?.equip ?? {}, bag: [], kills: save?.kills ?? 0, dead: false,
      ranks: { ...(save?.ranks ?? {}) }, slots: save?.slots ?? Array(SLOT_COUNT).fill(null), skillPoints: save?.skillPoints ?? Math.max(0, (save?.level ?? 1) - 1),
      rage: 0, barrier: 0, bonus: {}, whirl: null, vel: { x: 0, z: 0 }, branch: save?.branch ?? null, haste: 0,
    };
    while (this.player.slots.length < SLOT_COUNT) this.player.slots.push(null);
    for (const it of save?.bag ?? []) this.toBag(it, it.gx, it.gy);
    for (const w of save?.waypoints ?? []) this.waypoints.add(w);
    this.learnUpTo(true);
    this.autoStart();
    this.bossCounter = save?.bossCounter ?? 0;
    if (save?.quests) {
      this.quests = save.quests.active.filter((q) => questById(q.id));
      save.quests.done.forEach((d) => this.done.add(d));
      save.quests.flags.forEach((f) => this.flags.add(f));
      this.tracked = save.quests.tracked ?? null;
    }
    this.market = save?.listings ?? [];
    this.abyssBest = save?.abyssBest ?? 0;
    this.recalc(true);
  }

  // ───────── 능력치 ─────────
  recalc(full = false) {
    const p = this.player, c = p.cls, g = c.growth, l = p.level - 1;
    const eq = Object.values(p.equip) as Item[];
    const sum = (k: 'atk' | 'def' | 'hp' | 'crit') => eq.reduce((s, i) => s + eff(i)[k], 0);
    p.maxHp = Math.round(c.hp + g.hp * l + sum('hp'));
    p.maxMp = Math.round(c.mp + g.mp * l);
    p.atk = Math.round(c.atk + g.atk * l + sum('atk'));
    p.def = Math.round(c.def + g.def * l + sum('def'));
    // 패시브 스킬: 단계 × 1단계당 증가량
    const b: Record<string, number> = {};
    for (const s of this.passiveSkills()) {
      const r = p.ranks[s.id] ?? 0;
      if (r > 0) for (const [k, v] of Object.entries(s.passive ?? {})) b[k] = (b[k] ?? 0) + v * r;
    }
    for (const [k, v] of Object.entries(this.branchDef()?.bonus ?? {})) b[k] = (b[k] ?? 0) + v;
    // 장비 추가 능력치 + 세트 효과
    for (const it of eq) for (const [k, v] of Object.entries(allMods(it))) b[k] = (b[k] ?? 0) + (v ?? 0);
    for (const [id, n] of Object.entries(setCounts(p.equip))) for (const [need, mods] of setById(id)?.bonus ?? []) if (n >= need) for (const [k, v] of Object.entries(mods)) b[k] = (b[k] ?? 0) + (v ?? 0);
    p.bonus = b;
    if (this.flags?.has('shrineBlessing')) { b.hpPct = (b.hpPct ?? 0) + 0.05; b.atkPct = (b.atkPct ?? 0) + 0.05; }
    p.maxHp = Math.round(p.maxHp * (1 + (b.hpPct ?? 0)));
    p.maxMp = Math.round(p.maxMp * (1 + (b.mpPct ?? 0)));
    p.atk = Math.round(p.atk * (1 + (b.atkPct ?? 0)));
    p.def = Math.round(p.def * (1 + (b.defPct ?? 0)));
    p.crit = Math.min(0.75, c.crit + sum('crit') + (b.crit ?? 0));
    p.critDmg = c.critDmg + (b.critDmg ?? 0);
    p.speed = c.speed * (1 + (b.speedPct ?? 0));
    if (full) { p.hp = p.maxHp; p.mp = p.maxMp; }
    p.hp = Math.min(p.hp, p.maxHp);
  }

  // ───────── 스킬 배우기 · 단계 · 스킬 바 ─────────
  rank(id: string) { return this.player.ranks[id] ?? 0; }

  // ───────── 전직 ─────────
  branchDef() { return branchOf(this.player.cls.id, this.player.branch); }
  activeSkills() { return [...this.player.cls.skills, ...(this.branchDef()?.skills ?? [])]; }
  passiveSkills() { return [...this.player.cls.passives, ...(this.branchDef()?.passives ?? [])]; }
  canAdvance() { return this.player.level >= ADV_LEVEL && !this.player.branch; }
  // 갈래 고르기 (처음은 무료, 바꿀 때는 골드)
  chooseBranch(id: string): { ok: boolean; msg: string } {
    const p = this.player, b = branchOf(p.cls.id, id);
    if (!b) return { ok: false, msg: '없는 갈래입니다.' };
    if (p.level < ADV_LEVEL) return { ok: false, msg: `Lv.${ADV_LEVEL}부터 전직할 수 있습니다.` };
    if (p.branch === id) return { ok: false, msg: '이미 이 길을 걷고 있습니다.' };
    if (p.branch) {
      const cost = respecCost(p.level);
      if (p.gold < cost) return { ok: false, msg: `갈래를 바꾸려면 ${cost} 골드가 필요합니다.` };
      p.gold -= cost;
      // 예전 갈래 스킬: 올린 단계만큼 포인트를 돌려받고 스킬 바에서 뺀다
      const old = this.branchDef()!;
      for (const s of [...old.skills, ...old.passives]) {
        const r = this.rank(s.id);
        if (r > 1) p.skillPoints += r - 1;
        delete p.ranks[s.id];
        const i = p.slots.indexOf(s.id); if (i >= 0) p.slots[i] = null;
      }
    }
    p.branch = id;
    this.learnUpTo();
    this.recalc();
    p.hp = p.maxHp; p.mp = p.maxMp;
    this.events.push({ type: 'fx', fx: 'advance', pos: { ...p.pos }, radius: 3, color: b.color }, { type: 'toast', text: `전직: ${b.name}` });
    return { ok: true, msg: `${b.name}의 길을 걷기 시작했습니다.` };
  }

  // 레벨에 도달한 스킬을 자동으로 배운다 (1단계). 새 액티브 스킬은 빈 스킬 칸에 넣는다
  private learnUpTo(silent = false) {
    const p = this.player;
    for (const s of [...this.activeSkills(), ...this.passiveSkills()]) {
      if ((s.req ?? 1) > p.level || this.rank(s.id) > 0) continue;
      p.ranks[s.id] = 1;
      if (s.type !== 'passive' && !p.slots.includes(s.id)) {
        const i = p.slots.indexOf(null);
        if (i >= 0) p.slots[i] = s.id;
      }
      if (!silent) this.events.push({ type: 'learn', skill: s });
    }
    this.recalc();
  }

  rankUp(id: string): boolean {
    const p = this.player, r = this.rank(id);
    if (p.skillPoints <= 0 || r <= 0 || r >= MAX_RANK) return false;
    p.ranks[id] = r + 1; p.skillPoints--;
    this.recalc();
    return true;
  }

  setSlot(i: number, id: string | null) {
    const p = this.player;
    if (i < 0 || i >= SLOT_COUNT) return;
    if (id) { const j = p.slots.indexOf(id); if (j >= 0) p.slots[j] = p.slots[i]; }
    p.slots[i] = id;
  }

  skillAt(i: number): SkillDef | undefined {
    const id = this.player.slots[i];
    return id ? this.activeSkills().find((s) => s.id === id) : undefined;
  }

  // 단계가 반영된 스킬 (피해 배율 증가, 재사용 대기시간 약간 감소)
  scaled(s: SkillDef): SkillDef {
    const r = Math.max(1, this.rank(s.id));
    if (r <= 1) return s;
    const pct = s.kind === 'heal' || s.kind === 'buff';
    return { ...s, power: s.power * (pct ? 1 + 0.06 * (r - 1) : rankMult(r)), cd: s.cd * (1 - 0.02 * (r - 1)), duration: s.duration ? s.duration * (1 + 0.04 * (r - 1)) : undefined };
  }

  // ───────── 웨이포인트 · 마을 포탈 ─────────
  nearWaypoint(): Waypoint | null {
    return WAYPOINTS.find((w) => dist(w.pos, this.player.pos) < 2.2) ?? null;
  }

  teleport(to: Vec) {
    const p = this.player;
    p.pos = { ...to }; p.dash = null; p.whirl = null; p.vel = { x: 0, z: 0 };
    this.monsters = this.monsters.filter((m) => m.boss); this.campLive.clear();
    this.projectiles = []; this.pending = [];
    this.events.push({ type: 'teleport' }, { type: 'fx', fx: 'teleport', pos: { ...to }, radius: 2, color: 0x7ab8ff });
  }

  useWaypoint(id: string) {
    const w = WAYPOINTS.find((x) => x.id === id);
    if (!w || !this.waypoints.has(id)) return;
    this.teleport({ x: w.pos.x, z: w.pos.z + 2.4 });
  }

  // 마을 귀환 포탈: 필드에서 열면 바로 마을로, 마을의 포탈을 타면 열었던 곳으로 돌아간다
  openPortal(): string {
    const p = this.player;
    if (p.dead) return '';
    if (inSafe(p.pos)) return '안전 지대에서는 포탈을 열 수 없습니다.';
    const at = { x: p.pos.x + Math.sin(p.facing) * 1.8, z: p.pos.z + Math.cos(p.facing) * 1.8 };
    resolve(at, 0.8, this.props);
    this.portal = { field: at, town: this.inAbyss ? { ...this.abyssHome } : { ...mapOf(p.pos).town.portal } };
    this.events.push({ type: 'fx', fx: 'portal', pos: { ...at }, radius: 1.2, color: 0x4aa0ff });
    return '';
  }

  private updatePortals() {
    const p = this.player, pt = this.portal;
    if (p.dead) return;
    for (const w of WAYPOINTS) if (!this.waypoints.has(w.id) && dist(w.pos, p.pos) < 3) {
      this.waypoints.add(w.id);
      this.events.push({ type: 'toast', text: `웨이포인트 활성화: ${w.name}` }, { type: 'fx', fx: 'teleport', pos: { ...w.pos }, radius: 2, color: 0x7ab8ff });
    }
    // 고갯길: 두 지방을 잇는다
    this.passMsgT -= 1 / 60;
    for (const ps of PASSES) if (inRect(p.pos, ps.rect)) {
      if (ps.flag && !this.flags.has(ps.flag)) {
        if (this.passMsgT <= 0) { this.passMsgT = 4; this.events.push({ type: 'toast', text: ps.blocked ?? '길이 막혀 있습니다.' }); }
      } else {
        this.teleport(ps.to);
        this.events.push({ type: 'toast', text: `${mapOf(ps.to).name}에 들어섰습니다` });
        return;
      }
    }
    if (!pt) return;
    if (dist(p.pos, pt.field) < 1.1) this.teleport({ x: pt.town.x, z: pt.town.z + 2.4 });
    else if (dist(p.pos, pt.town) < 1.1) {
      const back = { x: pt.field.x, z: pt.field.z + 2 };
      if (back.x < -800) { back.z = pt.field.z; resolve(back, 0.5, this.props); }
      this.teleport(back); this.portal = null;
      if (this.inAbyss) this.spawnFloor(); // 심연으로 돌아오면 남은 몬스터가 그대로 있다
    }
  }

  // ───────── 심연 (무작위 던전) ─────────
  abyssBest = 0;                     // 가장 깊이 내려간 층
  private abyssHome: Vec = MAPS.vale.town.portal; // 나가면 돌아갈 마을 (들어온 문의 마을)
  private floorKilled = new Set<number>();
  get inAbyss() { return this.player.pos.x < -800; }
  get depth() { return this.inAbyss ? dungeon()?.depth ?? 0 : 0; }
  nearAbyssGate() { return ABYSS_GATES.some((g) => dist(g, this.player.pos) < 2.4); }
  // 들어갈 수 있는 층: 1층, 그리고 5층 단위로 가장 깊이 간 곳까지
  abyssFloors() { const out = [1]; for (let d = 5; d <= this.abyssBest; d += 5) out.push(d); return out; }
  // 온라인 준비: 던전 시드는 '네트워크 세션'이 정해 준다 (혼자 할 때는 LocalTransport가 무작위로)
  net: { enterAbyss(depth: number): void } | null = null;
  private pendingFloor = -1;
  goAbyss(depth: number) {
    if (this.pendingFloor === depth) return;
    this.pendingFloor = depth;
    if (this.net) this.net.enterAbyss(depth); else this.enterAbyss(depth);
  }
  enterAbyss(depth: number, seed = (Math.random() * 1e9) | 0) {
    this.pendingFloor = -1;
    if (!this.inAbyss) this.abyssHome = { ...mapOf(this.player.pos).town.portal };
    const f = generateFloor(depth, seed);
    setFloor(f);
    this.floorKilled.clear();
    this.portal = null;
    this.teleport(f.start);
    this.spawnFloor();
    this.abyssBest = Math.max(this.abyssBest, depth);
    this.events.push({ type: 'floor', depth }, { type: 'zone', name: `심연 ${depth}층`, lv: [f.level, f.level + 1], safe: false });
    if (bossFloor(depth)) this.events.push({ type: 'toast', text: '심연의 감시자가 계단을 지키고 있습니다!' });
  }
  // 층의 몬스터를 세운다 (이미 쓰러뜨린 자리는 건너뛴다)
  private spawnFloor() {
    const f = dungeon();
    if (!f) return;
    f.spawns.forEach((s, i) => {
      if (this.floorKilled.has(i)) return;
      const m = this.makeMonster(s.kind, { ...s.pos }, f.level + (s.boss ? 2 : 0), s.elite);
      m.camp = -1000 - i; m.home = { ...s.pos }; m.facing = Math.random() * Math.PI * 2;
      if (s.boss) { m.boss = true; m.bossId = `depth${f.depth}`; const hp = Math.round(m.maxHp * (1 + f.depth * 0.08)); m.hp = m.maxHp = hp; }
    });
  }
  private updateAbyss() {
    const p = this.player, f = dungeon();
    if (!this.inAbyss || !f || p.dead) return;
    if (dist(p.pos, f.stairs) < 1.8) {
      if (bossFloor(f.depth) && this.monsters.some((m) => m.bossId === `depth${f.depth}`)) {
        if (this.passMsgT <= 0) { this.passMsgT = 3; this.events.push({ type: 'toast', text: '감시자를 쓰러뜨려야 내려갈 수 있습니다.' }); }
        return;
      }
      this.goAbyss(f.depth + 1);
    }
  }

  // ───────── 메인 루프 ─────────
  update(dt: number, input: Input) {
    this.time += dt;
    const p = this.player;
    if (!p.dead) this.updatePlayer(dt, input);
    this.updateMonsters(dt);
    this.updateProjectiles(dt);
    this.updateDrops(dt);
    this.spawn(dt);
    this.updateMarket(dt);
    this.updatePending(dt);
    this.updateFields(dt);
    this.updatePortals();
    this.updateAbyss();
    if (!p.dead) this.updateQuestsWorld();
    const z = zoneAt(p.pos);
    if (z.id !== this.zone) {
      if (this.zone) this.events.push({ type: 'zone', name: z.name, lv: z.lv, safe: !!z.safe });
      this.zone = z.id;
    }
  }

  get inTown() { return inTown(this.player.pos); }

  // 가까운 NPC (대화 가능 거리)
  nearNpc(): NpcDef | null {
    let best: NpcDef | null = null, bd = 3;
    for (const n of NPCS) { if (!npcVisible(n, this.flags)) continue; const d = dist(n.pos, this.player.pos); if (d < bd) { bd = d; best = n; } }
    return best;
  }

  private updatePlayer(dt: number, input: Input) {
    const p = this.player;
    for (const k in p.cds) p.cds[k] = Math.max(0, p.cds[k] - dt);
    p.attackTimer -= dt; p.actionLock -= dt; p.potionCd -= dt;
    p.swing = Math.max(0, p.swing - dt * 3.5);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 4);
    p.guard = Math.max(0, p.guard - dt);
    p.stealth = Math.max(0, p.stealth - dt);
    p.rage = Math.max(0, p.rage - dt);
    p.haste = Math.max(0, p.haste - dt);
    p.mp = Math.min(p.maxMp, p.mp + (2 + p.maxMp * 0.015) * (1 + (p.bonus.mpRegenPct ?? 0)) * dt);
    if (p.bonus.hpRegen && !p.dead) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * p.bonus.hpRegen * dt);
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.004 * dt);

    if (p.dash) { this.updateDash(dt); p.vel = p.dash ? { x: p.dash.dir.x * p.dash.speed, z: p.dash.dir.z * p.dash.speed } : { x: 0, z: 0 }; return; }
    if (p.whirl) this.updateWhirl(dt);

    // 사람처럼: 순간적으로 최고 속도가 되지 않고 가속·감속한다
    const m = input.move, ml = Math.hypot(m.x, m.z);
    let want = { x: 0, z: 0 };
    if (ml > 0.05) {
      const sp = p.speed * (p.haste > 0 ? 1 + this.hasteAmt : 1) * (p.whirl ? 0.75 : p.actionLock > 0 ? 0.35 : 1) * Math.min(1, ml);
      want = { x: (m.x / ml) * sp, z: (m.z / ml) * sp };
      if (p.actionLock <= 0) p.facing = angleOf(m);
    }
    const dx = want.x - p.vel.x, dz = want.z - p.vel.z, dl = Math.hypot(dx, dz);
    const acc = (ml > 0.05 ? 26 : 34) * dt;
    if (dl <= acc) p.vel = want; else { p.vel.x += (dx / dl) * acc; p.vel.z += (dz / dl) * acc; }
    if (Math.hypot(p.vel.x, p.vel.z) > 0.01) {
      const bx = p.pos.x, bz = p.pos.z;
      p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
      resolve(p.pos, p.radius, this.props);
      // 벽에 막히면 그 방향 속도는 사라진다
      if (dt > 0) { p.vel.x = (p.pos.x - bx) / dt; p.vel.z = (p.pos.z - bz) / dt; }
    }

    if (input.potion && p.potions > 0 && p.potionCd <= 0 && p.hp < p.maxHp) {
      p.potions--; p.potionCd = 3;
      const amt = Math.round(p.maxHp * 0.45);
      p.hp = Math.min(p.maxHp, p.hp + amt);
      this.events.push({ type: 'heal', pos: { ...p.pos }, amount: amt }, { type: 'fx', fx: 'heal', pos: { ...p.pos }, radius: 1.5, color: 0xff5a5a });
    }

    if (input.portal) this.openPortal();
    for (let i = 0; i < SLOT_COUNT; i++) {
      const base = this.skillAt(i);
      if (!base || !input.skills[i] || p.whirl) continue;
      const s = this.scaled(base);
      if ((p.cds[s.id] ?? 0) <= 0 && p.mp >= s.mp && p.actionLock <= 0.05) {
        if (this.cast(s)) { p.cds[s.id] = s.cd * (1 - Math.min(0.4, p.bonus.cdr ?? 0)); p.mp -= s.mp; this.events.push({ type: 'cast', skill: s.id }); }
      }
    }
    if (input.attack && !p.whirl && p.attackTimer <= 0 && p.actionLock <= 0.05) {
      if (this.cast(p.cls.attack)) { p.attackTimer = p.cls.attack.cd / (p.haste > 0 ? 1 + this.hasteAmt : 1); this.events.push({ type: 'cast', skill: p.cls.attack.id }); }
    }
  }

  private updateDash(dt: number) {
    const p = this.player, d = p.dash!;
    const step = Math.min(dt, d.t);
    p.pos.x += d.dir.x * d.speed * step;
    p.pos.z += d.dir.z * d.speed * step;
    resolve(p.pos, p.radius, this.props);
    d.t -= step;
    if (d.skill.power > 0) {
      for (const m of this.monsters) {
        if (d.hit.has(m.id) || dist(m.pos, p.pos) > (d.skill.radius ?? 1) + m.radius) continue;
        d.hit.add(m.id);
        this.hitMonster(m, d.skill.power);
        const push = norm(sub(m.pos, p.pos));
        m.pos.x += push.x * 2; m.pos.z += push.z * 2; m.slow = 1.2;
      }
    }
    if (d.t <= 0) p.dash = null;
  }

  private updateWhirl(dt: number) {
    const p = this.player, w = p.whirl!;
    w.t -= dt; w.next -= dt;
    p.facing += dt * 14; p.swing = 1;
    if (w.next <= 0) {
      w.next += w.every;
      for (const m of [...this.monsters]) if (dist(m.pos, p.pos) < (w.s.radius ?? 3) + m.radius) this.hitMonster(m, w.s.power, undefined, w.s);
      this.events.push({ type: 'fx', fx: 'whirl', pos: { ...p.pos }, radius: w.s.radius ?? 3, color: w.s.color, angle: p.facing });
    }
    if (w.t <= 0) p.whirl = null;
  }

  // 시간차 공격 (화살비 · 유성 · 연속 사격)
  private updatePending(dt: number) {
    if (!this.pending.length) return;
    const keep: typeof this.pending = [];
    for (const e of this.pending) {
      e.t -= dt;
      if (e.t > 0) { keep.push(e); continue; }
      const s = e.s;
      if (e.kind === 'strike') {
        for (const m of [...this.monsters]) if (dist(m.pos, e.pos) < (s.radius ?? 3) + m.radius) this.hitMonster(m, s.power, undefined, s);
        this.events.push({ type: 'fx', fx: e.fx as 'blast', pos: e.pos, radius: s.radius ?? 3, color: s.color, skill: s.id });
      } else {
        const p = this.player;
        const near = this.monsters.filter((m) => dist(m.pos, p.pos) < Math.abs(s.range));
        const t = near[Math.floor(Math.random() * near.length)];
        const dir = t ? norm(sub(t.pos, p.pos)) : fromAngle(p.facing + (Math.random() - 0.5));
        p.facing = angleOf(dir); p.swing = 1;
        this.shoot(s, angleOf(dir), 24);
        this.events.push({ type: 'cast', skill: s.id });
      }
    }
    this.pending = keep;
  }

  private updateFields(dt: number) {
    if (!this.fields.length) return;
    const p = this.player;
    for (const f of this.fields) {
      f.t -= dt; f.next -= dt;
      if (f.next > 0) continue;
      const s = f.s, r = s.radius ?? 3;
      f.next += s.field?.every ?? 0.5;
      for (const m of [...this.monsters]) if (dist(m.pos, f.pos) < r + m.radius) this.hitMonster(m, s.power, undefined, s);
      if (s.field?.heal && !p.dead && dist(p.pos, f.pos) < r) {
        const amt = Math.round(p.maxHp * s.field.heal);
        if (p.hp < p.maxHp) { p.hp = Math.min(p.maxHp, p.hp + amt); this.events.push({ type: 'heal', pos: { ...p.pos }, amount: amt }); }
      }
    }
    this.fields = this.fields.filter((f) => f.t > 0);
  }

  private shoot(s: SkillDef, a: number, speed: number) {
    const p = this.player, d = fromAngle(a);
    this.projectiles.push({
      id: this.nextId++, pos: { x: p.pos.x + d.x * 0.7, z: p.pos.z + d.z * 0.7 }, vel: { x: d.x * speed, z: d.z * speed },
      dmg: s.power, crit: this.rollCrit(), radius: s.radius ? 0.45 : 0.3, life: Math.abs(s.range) / speed, owner: 'player',
      pierce: !!s.pierce, hit: new Set(), color: s.color, explode: s.radius, skill: s.id, slow: s.slow, dot: s.dot,
    });
  }

  nearest(from: Vec, maxD: number) {
    let best: Monster | null = null, bd = maxD;
    for (const m of this.monsters) {
      const d = dist(from, m.pos) - m.radius;
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  // 스킬 사용. 대상이 필요한데 없으면 false
  private cast(s: SkillDef): boolean {
    const p = this.player;
    if (s.hpCost && p.hp <= p.maxHp * s.hpCost + 1) { this.events.push({ type: 'toast', text: '체력이 모자랍니다' }); return false; }
    const ok = this.castInner(s);
    if (ok) {
      if (s.hpCost) { const c = Math.round(p.maxHp * s.hpCost); p.hp -= c; this.events.push({ type: 'damage', pos: { ...p.pos }, amount: c, crit: false, toPlayer: true }); }
      if (s.selfHeal) { const amt = Math.round(p.maxHp * s.selfHeal); p.hp = Math.min(p.maxHp, p.hp + amt); this.events.push({ type: 'heal', pos: { ...p.pos }, amount: amt }); }
      if (s.guardT) p.guard = Math.max(p.guard, s.guardT);
    }
    return ok;
  }

  private castInner(s: SkillDef): boolean {
    const p = this.player;
    const reach = Math.max(3, Math.abs(s.range)) * 1.25;
    const target = this.nearest(p.pos, reach);
    if (target && s.kind !== 'dash') p.facing = angleOf(sub(target.pos, p.pos));
    const dir = fromAngle(p.facing);
    const atkLike = s.kind === 'melee' || s.kind === 'projectile' || s.kind === 'leap';
    if (atkLike) { p.swing = 1; p.actionLock = 0.18; }

    switch (s.kind) {
      case 'melee': {
        const hits = s.count ?? 1;
        let any = false;
        for (const m of [...this.monsters]) {
          const to = sub(m.pos, p.pos);
          if (Math.hypot(to.x, to.z) > s.range + m.radius) continue;
          if (Math.abs(angleDiff(angleOf(to), p.facing)) > (s.arc ?? 1.5) / 2) continue;
          any = true;
          for (let i = 0; i < hits && m.hp > 0; i++) this.hitMonster(m, s.power, s.sureCrit || undefined, s);
        }
        this.events.push({ type: 'fx', fx: 'slash', pos: { ...p.pos }, radius: s.range, color: s.color, angle: p.facing, arc: s.arc, skill: s.id, t: hits });
        if (hits > 1) p.actionLock = 0.35;
        return any || !s.count; // 연속 공격 스킬은 맞힐 적이 있어야 발동
      }
      case 'projectile': {
        const n = s.count ?? 1, spread = s.spread ?? 0, full = spread >= 6;
        const speed = p.cls.id === 'archer' ? 22 : 15;
        for (let i = 0; i < n; i++) this.shoot(s, p.facing + (n > 1 ? (full ? i / n : i / (n - 1) - 0.5) * spread : 0), speed);
        if (full) this.events.push({ type: 'fx', fx: 'ring', pos: { ...p.pos }, radius: 2, color: s.color, skill: s.id });
        return true;
      }
      case 'nova': {
        for (const m of [...this.monsters]) if (dist(m.pos, p.pos) < (s.radius ?? 3) + m.radius) this.hitMonster(m, s.power, undefined, s);
        this.events.push({ type: 'fx', fx: s.id === 'm5' ? 'frost' : s.id === 'r6' ? 'smoke' : s.shockFx ? 'shock' : s.holy ? 'holy' : 'ring', pos: { ...p.pos }, radius: s.radius ?? 3, color: s.color, skill: s.id });
        p.swing = 1; p.actionLock = 0.3;
        return true;
      }
      case 'blast': {
        const at = target ? { ...target.pos } : { x: p.pos.x + dir.x * s.range * 0.6, z: p.pos.z + dir.z * s.range * 0.6 };
        for (const m of [...this.monsters]) if (dist(m.pos, at) < (s.radius ?? 3) + m.radius) this.hitMonster(m, s.power, undefined, s);
        this.events.push({ type: 'fx', fx: 'blast', pos: at, radius: s.radius ?? 3, color: s.color, skill: s.id });
        p.swing = 1;
        return true;
      }
      case 'dash': {
        let dd = s.range < 0 ? { x: -dir.x, z: -dir.z } : dir;
        if (s.range < 0 && target) dd = norm(sub(p.pos, target.pos)); // 후방 도약은 적 반대쪽으로
        p.dash = { dir: dd, t: 0.25, speed: Math.abs(s.range) / 0.25, skill: s, hit: new Set() };
        this.events.push({ type: 'fx', fx: 'dash', pos: { ...p.pos }, radius: 1, color: s.color, angle: angleOf(dd), skill: s.id });
        return true;
      }
      case 'leap': {
        if (!target) return false;
        if (s.radius) { // 대지 가르기: 적 앞에 내려찍는다
          this.events.push({ type: 'fx', fx: 'dash', pos: { ...p.pos }, radius: 1, color: s.color, angle: p.facing, skill: s.id });
          const back = norm(sub(p.pos, target.pos));
          p.pos.x = target.pos.x + back.x * (target.radius + 0.8);
          p.pos.z = target.pos.z + back.z * (target.radius + 0.8);
          resolve(p.pos, p.radius, this.props);
          p.facing = angleOf(sub(target.pos, p.pos));
          for (const m of [...this.monsters]) if (dist(m.pos, target.pos) < s.radius + m.radius) this.hitMonster(m, s.power, undefined, s);
          this.events.push({ type: 'fx', fx: 'shock', pos: { ...target.pos }, radius: s.radius, color: s.color, skill: s.id });
          p.actionLock = 0.3;
          return true;
        }
        this.events.push({ type: 'fx', fx: 'smoke', pos: { ...p.pos }, radius: 1.2, color: s.color });
        const away = norm(sub(target.pos, p.pos));
        p.pos.x = target.pos.x + away.x * (target.radius + 0.9);
        p.pos.z = target.pos.z + away.z * (target.radius + 0.9);
        resolve(p.pos, p.radius, this.props);
        p.facing = angleOf(sub(target.pos, p.pos));
        this.events.push({ type: 'fx', fx: 'smoke', pos: { ...p.pos }, radius: 1.2, color: s.color });
        this.hitMonster(target, s.power, undefined, s);
        return true;
      }
      case 'heal': {
        const amt = Math.round(p.maxHp * s.power);
        p.hp = Math.min(p.maxHp, p.hp + amt);
        this.events.push({ type: 'heal', pos: { ...p.pos }, amount: amt }, { type: 'fx', fx: 'heal', pos: { ...p.pos }, radius: s.radius ?? 2, color: s.color, skill: s.id });
        return true;
      }
      case 'buff': {
        const dur = s.duration ?? 5;
        if (s.buff === 'stealth') {
          p.stealth = dur;
          this.events.push({ type: 'fx', fx: 'smoke', pos: { ...p.pos }, radius: 1.6, color: s.color, skill: s.id });
        } else if (s.buff === 'rage') {
          p.rage = dur; this.rageAmt = s.power;
          this.events.push({ type: 'fx', fx: 'buff', pos: { ...p.pos }, radius: s.radius ?? 5, color: s.color, skill: s.id, t: dur });
        } else if (s.buff === 'haste') {
          p.haste = dur; this.hasteAmt = s.power;
          if (p.cls.id === 'rogue') p.stealth = Math.max(p.stealth, 2);
          this.events.push({ type: 'fx', fx: 'buff', pos: { ...p.pos }, radius: 3, color: s.color, skill: s.id, t: dur });
        } else if (s.buff === 'barrier') {
          p.barrier = Math.round(p.maxHp * s.power);
          this.events.push({ type: 'fx', fx: 'buff', pos: { ...p.pos }, radius: 2.5, color: s.color, skill: s.id, t: dur });
        } else {
          p.guard = dur;
          const amt = Math.round(p.maxHp * s.power);
          p.hp = Math.min(p.maxHp, p.hp + amt);
          this.events.push({ type: 'heal', pos: { ...p.pos }, amount: amt }, { type: 'fx', fx: 'buff', pos: { ...p.pos }, radius: s.radius ?? 4, color: s.color, skill: s.id, t: dur });
        }
        return true;
      }
      case 'drain': {
        let total = 0;
        const victims = this.monsters.filter((m) => dist(m.pos, p.pos) < (s.radius ?? 4) + m.radius);
        const to = victims.map((m) => ({ ...m.pos }));
        for (const m of victims) total += this.hitMonster(m, s.power, undefined, s);
        this.events.push({ type: 'fx', fx: 'drain', pos: { ...p.pos }, radius: s.radius ?? 4, color: s.color, to, skill: s.id });
        if (total > 0) {
          const amt = Math.round(total * 0.35);
          p.hp = Math.min(p.maxHp, p.hp + amt);
          this.events.push({ type: 'heal', pos: { ...p.pos }, amount: amt });
        }
        return true;
      }
      case 'whirl': {
        const n = s.hits ?? 6, dur = s.duration ?? 2;
        p.whirl = { t: dur, next: 0, every: dur / n, s };
        return true;
      }
      case 'rain': {
        if (!target) return false;
        const at = { ...target.pos }, n = s.hits ?? 5;
        this.events.push({ type: 'fx', fx: 'meteorWarn', pos: at, radius: s.radius ?? 3, color: s.color, skill: s.id, t: 0.3 + n * 0.22 });
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * (s.radius ?? 3) * 0.5;
          this.pending.push({ t: 0.3 + i * (s.bolt ? 0.16 : 0.22), kind: 'strike', pos: { x: at.x + Math.sin(a) * r * (s.bolt ? 1.8 : 1), z: at.z + Math.cos(a) * r * (s.bolt ? 1.8 : 1) }, s, fx: s.bolt ? 'bolt' : 'rainDrop' });
        }
        p.swing = 1;
        return true;
      }
      case 'meteor': {
        if (!target) return false;
        const n = s.count ?? 1, delay = s.delay ?? 1;
        // 여러 개면 가까운 적들 위로 나눠 떨어진다
        const targets = [target, ...this.monsters.filter((m) => m !== target && dist(m.pos, p.pos) < s.range * 1.2).sort((a, b) => b.maxHp - a.maxHp)].slice(0, n);
        for (let i = 0; i < n; i++) {
          const tg = targets[i] ?? target, j = i && !targets[i] ? 3 : 0;
          const at = { x: tg.pos.x + (Math.random() - 0.5) * j, z: tg.pos.z + (Math.random() - 0.5) * j };
          this.events.push({ type: 'fx', fx: 'meteorWarn', pos: at, radius: s.radius ?? 4, color: s.color, skill: s.id, t: delay + i * 0.35 });
          this.pending.push({ t: delay + i * 0.35, kind: 'strike', pos: at, s, fx: s.holy ? 'holy' : 'meteor' });
        }
        p.actionLock = 0.4;
        return true;
      }
      case 'volley': {
        if (!target) return false;
        const n = s.count ?? 8;
        for (let i = 0; i < n; i++) this.pending.push({ t: i * 0.11, kind: 'shot', pos: p.pos, s, fx: '' });
        return true;
      }
      case 'field': {
        if (s.range > 0 && !target) return false;
        const at = s.range > 0 && target ? { ...target.pos } : { ...p.pos };
        this.fields.push({ pos: at, s, t: s.duration ?? 5, next: 0 });
        this.events.push({ type: 'fx', fx: 'field', pos: at, radius: s.radius ?? 3, color: s.color, skill: s.id, t: s.duration ?? 5, style: s.field?.style });
        p.swing = 1; p.actionLock = 0.25;
        return true;
      }
      case 'chain': {
        if (!target) return false;
        const chain: Vec[] = [{ ...p.pos }];
        const hit = new Set<number>();
        let cur: Monster | null = target, pw = s.power;
        for (let i = 0; i < (s.count ?? 4) && cur; i++) {
          hit.add(cur.id); chain.push({ ...cur.pos });
          this.hitMonster(cur, pw, undefined, s);
          pw *= 0.88;
          const from: Vec = cur.pos;
          cur = this.monsters.filter((m) => !hit.has(m.id) && dist(m.pos, from) < 7).sort((a, b) => dist(a.pos, from) - dist(b.pos, from))[0] ?? null;
        }
        this.events.push({ type: 'fx', fx: 'chain', pos: { ...p.pos }, radius: 1, color: s.color, to: chain, skill: s.id });
        p.swing = 1; p.actionLock = 0.2;
        return true;
      }
    }
  }

  private rollCrit() { return Math.random() < this.player.crit; }

  // 플레이어 → 몬스터 피해. 실제 들어간 피해량을 돌려준다
  private hitMonster(m: Monster, power: number, forcedCrit?: boolean, s?: Pick<SkillDef, 'slow' | 'dot' | 'execute'>): number {
    const p = this.player;
    if (m.hp <= 0) return 0;
    let crit = forcedCrit ?? this.rollCrit();
    let mult = p.rage > 0 ? 1 + this.rageAmt : 1;
    if (s?.slow) m.slow = Math.max(m.slow, s.slow);
    if (s?.dot) { m.dot = (p.atk * s.dot) / 3; m.dotT = 3; }
    if (p.stealth > 0) { crit = true; mult = 1.5; p.stealth = 0; } // 은신 중 첫 공격: 확정 치명타
    if (s?.execute && m.hp < m.maxHp * 0.35) mult *= 1 + s.execute;
    let dmg = p.atk * power * rand(0.9, 1.1) * mult;
    if (crit) dmg *= p.critDmg;
    dmg = Math.max(1, Math.round(dmg - m.def * 0.5));
    m.hp -= dmg; m.hitFlash = 1;
    this.alert(m);
    this.events.push({ type: 'damage', pos: { ...m.pos }, amount: dmg, crit, toPlayer: false });
    if (p.bonus.leech) p.hp = Math.min(p.maxHp, p.hp + dmg * p.bonus.leech);
    if (m.hp <= 0) this.kill(m);
    return dmg;
  }

  private hurtPlayer(raw: number) {
    const p = this.player;
    if (p.dead || p.dash) return;
    let dmg = raw * rand(0.9, 1.1) * (100 / (100 + p.def * 6));
    if (p.guard > 0) dmg *= 0.4;
    if (p.bonus.dodge && Math.random() < p.bonus.dodge) { this.events.push({ type: 'fx', fx: 'smoke', pos: { ...p.pos }, radius: 0.8, color: 0x8f7bff }); return; }
    if (p.barrier > 0) {
      const ab = Math.min(p.barrier, dmg);
      p.barrier -= ab; dmg -= ab;
      if (dmg <= 0.5) return;
    }
    dmg = Math.max(1, Math.round(dmg));
    p.hp -= dmg; p.hitFlash = 1;
    this.events.push({ type: 'damage', pos: { ...p.pos }, amount: dmg, crit: false, toPlayer: true });
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true;
      p.gold = Math.floor(p.gold * 0.9);
      this.events.push({ type: 'playerDied' });
    }
  }

  revive() {
    const p = this.player;
    // 심연에서 쓰러지면 들어온 마을에서 깨어난다
    const home = this.inAbyss ? mapOf(this.abyssHome).town : mapOf(p.pos).town;
    if (this.inAbyss) this.portal = null;
    p.dead = false; p.pos = { ...(home.spawn ?? SPAWN_POINT) }; p.whirl = null; p.barrier = 0; p.rage = 0; p.vel = { x: 0, z: 0 };
    this.pending = []; this.fields = [];
    this.monsters = this.monsters.filter((m) => m.boss);
    this.campLive.clear();
    this.monsters.forEach((m) => { m.pos = { ...m.home! }; m.hp = m.maxHp; });
    this.projectiles = [];
    this.recalc(true);
  }

  private kill(m: Monster) {
    const p = this.player;
    this.monsters = this.monsters.filter((x) => x !== m);
    this.events.push({ type: 'death', id: m.id, pos: { ...m.pos }, boss: m.boss, kind: m.kind });
    if (m.camp !== undefined && m.camp <= -1000) this.floorKilled.add(-1000 - m.camp);
    if (m.camp !== undefined && m.camp >= 0) this.campDied(m.camp);
    p.kills++;
    if (m.boss && m.bossId) {
      this.bossCd[m.bossId] = BOSSES.find((b) => b.id === m.bossId)?.respawn ?? 150;
      this.events.push({ type: 'toast', text: `${m.name} 처치!` });
    }
    this.bossCounter++;
    this.gainXp(m.xp);
    this.rollDrops(m);
    this.questKill(m);
  }

  gainXp(x: number) {
    const p = this.player;
    p.xp += x;
    while (p.xp >= xpToNext(p.level)) {
      p.xp -= xpToNext(p.level);
      p.level++;
      p.skillPoints++;
      this.recalc(true);
      this.events.push({ type: 'levelup', level: p.level });
      if (p.level === ADV_LEVEL && !p.branch) this.events.push({ type: 'toast', text: '전직할 수 있습니다! 스킬 창(K)에서 갈래를 고르세요' });
      this.learnUpTo();
    }
  }

  private rollDrops(m: Monster) {
    const add = (kind: Drop['kind'], amount: number, item?: Item) => {
      const a = Math.random() * Math.PI * 2, r = rand(0.3, 1.4);
      this.drops.push({ id: this.nextId++, pos: { x: m.pos.x + Math.sin(a) * r, z: m.pos.z + Math.cos(a) * r }, kind, amount, item, age: 0 });
    };
    if (Math.random() < 0.6 || m.elite || m.boss) add('gold', Math.round(m.level * rand(2, 6) * (m.elite ? 3 : m.boss ? 15 : 1) * (1 + (this.player.bonus.gf ?? 0))));
    if (Math.random() < (m.elite ? 0.4 : 0.07)) add('potion', 1);
    const itemCount = m.boss ? 3 : m.elite ? (Math.random() < 0.7 ? 1 : 0) : Math.random() < 0.08 ? 1 : 0;
    for (let i = 0; i < itemCount; i++) add('item', 1, makeItem(this.player.cls.id, m.level, rollRarity((m.boss ? 0.6 : m.elite ? 0.25 : 0) + (this.player.bonus.mf ?? 0) * 0.25)));
    // 룬: 보통 1.5%, 정예 10%, 보스 2개
    const runes = m.boss ? 2 : Math.random() < (m.elite ? 0.1 : 0.015) ? 1 : 0;
    for (let i = 0; i < runes; i++) add('item', 1, makeRune(rollRune(m.level + (m.boss ? 3 : 0))));
    // 세트 아이템: 보스 35%, 정예 4%, 보통 0.4%
    if (Math.random() < (m.boss ? 0.35 : m.elite ? 0.04 : 0.004)) {
      const it = makeSetItem(this.player.cls.id, m.level, mapOf(m.pos).id === 'frost');
      if (it) add('item', 1, it);
    }
  }

  private updateDrops(dt: number) {
    const p = this.player;
    for (const d of this.drops) d.age += dt;
    if (p.dead) return;
    this.drops = this.drops.filter((d) => {
      if (d.age < 0.35 || dist(d.pos, p.pos) > 1.7) return d.age < 90;
      if (d.kind === 'gold') { p.gold += d.amount; this.events.push({ type: 'loot', text: `+${d.amount} 골드` }); }
      if (d.kind === 'potion') { p.potions = Math.min(20, p.potions + 1); this.events.push({ type: 'loot', text: '회복 물약 +1' }); }
      if (d.kind === 'item' && d.item) this.takeItem(d.item);
      return false;
    });
  }

  // 더 좋은 장비면 자동 장착, 나머지는 가방에. 가방이 꽉 차면 자동 판매
  private takeItem(it: Item) {
    if (it.rune) {
      if (this.toBag(it)) this.events.push({ type: 'loot', text: `룬: ${it.name}`, rarity: 'rare' });
      else { this.player.gold += sellPrice(it); this.events.push({ type: 'loot', text: `가방이 가득 차 ${it.name} 판매`, rarity: 'rare' }); }
      return;
    }
    const p = this.player, cur = p.equip[it.slot as Slot];
    const tag = `[${RARITY_NAME[it.rarity]}] ${itemName(it)}`;
    if (itemScore(it) > itemScore(cur)) {
      p.equip[it.slot as Slot] = it;
      if (cur) this.toBag(cur);
      this.recalc();
      this.events.push({ type: 'loot', text: `장착: ${tag}`, rarity: it.rarity });
    } else if (this.toBag(it)) {
      this.events.push({ type: 'loot', text: `가방: ${tag}`, rarity: it.rarity });
    } else {
      const g = sellPrice(it);
      p.gold += g;
      this.events.push({ type: 'loot', text: `가방이 가득 차 ${tag} 판매 +${g}`, rarity: it.rarity });
    }
  }

  // ───────── 가방 (칸 격자) ─────────
  private bagFree(w: number, h: number, gx: number, gy: number, ignore?: Item) {
    if (gx < 0 || gy < 0 || gx + w > BAG_W || gy + h > BAG_H) return false;
    for (const o of this.player.bag) {
      if (o === ignore) continue;
      const [ow, oh] = itemSize(o);
      if (gx < o.gx! + ow && o.gx! < gx + w && gy < o.gy! + oh && o.gy! < gy + h) return false;
    }
    return true;
  }

  private findSpot(it: Item): [number, number] | null {
    const [w, h] = itemSize(it);
    for (let x = 0; x <= BAG_W - w; x++) for (let y = 0; y <= BAG_H - h; y++) if (this.bagFree(w, h, x, y)) return [x, y];
    return null;
  }

  canFit(it: Item) { return !!this.findSpot(it); }

  toBag(it: Item, gx?: number, gy?: number) {
    // 룬은 같은 룬끼리 99개까지 겹쳐 쌓는다
    if (it.rune) {
      const st = this.player.bag.find((o) => o.rune === it.rune && (o.qty ?? 1) + (it.qty ?? 1) <= RUNE_STACK);
      if (st) { st.qty = (st.qty ?? 1) + (it.qty ?? 1); return true; }
    }
    const [w, h] = itemSize(it);
    const spot: [number, number] | null = gx !== undefined && gy !== undefined && this.bagFree(w, h, gx, gy) ? [gx, gy] : this.findSpot(it);
    if (!spot) return false;
    [it.gx, it.gy] = spot;
    this.player.bag.push(it);
    return true;
  }

  // 가방 안에서 옮기기 (끌어다 놓기)
  moveInBag(i: number, gx: number, gy: number) {
    const it = this.player.bag[i];
    if (!it) return false;
    const [w, h] = itemSize(it);
    if (!this.bagFree(w, h, gx, gy, it)) return false;
    it.gx = gx; it.gy = gy;
    return true;
  }

  // 가방 정리: 큰 물건부터 다시 채운다
  sortBag() {
    const p = this.player, items = [...p.bag].sort((a, b) => itemSize(b)[0] * itemSize(b)[1] - itemSize(a)[0] * itemSize(a)[1] || b.ilvl - a.ilvl);
    p.bag = [];
    for (const it of items) if (!this.toBag(it)) p.gold += sellPrice(it);
  }

  // ───────── 마을: 상점·대장간·거래소·여관 ─────────
  equipFromBag(i: number) {
    const p = this.player, it = p.bag[i];
    if (!it || it.slot === 'rune') return false;
    const cur = p.equip[it.slot];
    p.bag.splice(i, 1);
    if (cur && !this.toBag(cur, it.gx, it.gy)) { p.bag.splice(i, 0, it); return false; }
    p.equip[it.slot] = it;
    this.recalc();
    return true;
  }

  unequip(slot: Slot, gx?: number, gy?: number) {
    const p = this.player, it = p.equip[slot];
    if (!it || !this.toBag(it, gx, gy)) return false;
    delete p.equip[slot];
    this.recalc();
    return true;
  }

  // ───────── 소켓 · 룬 ─────────
  // where: 장착 부위 또는 가방 번호
  itemAt(where: Slot | number) { return typeof where === 'number' ? this.player.bag[where] : this.player.equip[where]; }
  socketRune(runeIdx: number, where: Slot | number): { ok: boolean; msg: string } {
    const p = this.player, r = p.bag[runeIdx], it = this.itemAt(where);
    if (!r?.rune || !it || it.rune) return { ok: false, msg: '' };
    if (!it.sockets) return { ok: false, msg: '소켓이 없는 장비입니다. 대장장이에게 소켓을 뚫어 달라고 하세요.' };
    if ((it.runes?.length ?? 0) >= it.sockets) return { ok: false, msg: '빈 소켓이 없습니다.' };
    it.runes = [...(it.runes ?? []), r.rune];
    if ((r.qty ?? 1) > 1) r.qty = (r.qty ?? 1) - 1; else p.bag.splice(runeIdx, 1);
    this.recalc();
    const w = runeWordOf(it);
    return { ok: true, msg: w ? `룬어 「${w.name}」 완성! ${w.desc}` : `${r.name}을(를) ${itemName(it)}에 끼웠습니다.` };
  }
  // 대장장이: 소켓 뚫기 (소켓이 없는 무기·갑옷·투구)
  socketCost(it: Item) { return Math.round(80 + it.ilvl * 25); }
  addSocket(where: Slot | number): { ok: boolean; msg: string } {
    const p = this.player, it = this.itemAt(where);
    if (!it || it.rune) return { ok: false, msg: '' };
    const mx = maxSockets(it);
    if (!mx) return { ok: false, msg: '이 부위에는 소켓을 뚫을 수 없습니다.' };
    if (it.sockets) return { ok: false, msg: '이미 소켓이 있습니다.' };
    const cost = this.socketCost(it);
    if (p.gold < cost) return { ok: false, msg: '골드가 부족합니다.' };
    p.gold -= cost;
    it.sockets = 1 + Math.floor(Math.random() * Math.min(mx, it.rarity === 'common' ? 4 : 2));
    return { ok: true, msg: `소켓 ${it.sockets}개를 뚫었습니다!` };
  }
  // 대장장이: 룬 빼기 (룬은 가방으로 돌아온다)
  unsocketCost(it: Item) { return Math.round(40 + it.ilvl * 12) * (it.runes?.length ?? 0); }
  unsocket(where: Slot | number): { ok: boolean; msg: string } {
    const p = this.player, it = this.itemAt(where);
    if (!it?.runes?.length) return { ok: false, msg: '' };
    const cost = this.unsocketCost(it);
    if (p.gold < cost) return { ok: false, msg: '골드가 부족합니다.' };
    const back = it.runes.map((id) => makeRune(id));
    const free = BAG_W * BAG_H - p.bag.reduce((s, o) => s + itemSize(o)[0] * itemSize(o)[1], 0);
    if (free < back.length) return { ok: false, msg: '가방에 자리가 없습니다.' };
    p.gold -= cost; it.runes = [];
    for (const r of back) this.toBag(r);
    this.recalc();
    return { ok: true, msg: '룬을 모두 빼서 가방에 넣었습니다.' };
  }
  // 대장장이: 같은 룬 3개 → 다음 룬 1개
  runeCount(id: string) { return this.player.bag.filter((o) => o.rune === id).reduce((s, o) => s + (o.qty ?? 1), 0); }
  combineRunes(id: string): { ok: boolean; msg: string } {
    const p = this.player, nx = nextRune(id), cost = 50 + (runeById(id)?.lv ?? 1) * 20;
    if (!nx) return { ok: false, msg: '더 높은 룬이 없습니다.' };
    if (this.runeCount(id) < 3) return { ok: false, msg: '같은 룬이 3개 필요합니다.' };
    if (p.gold < cost) return { ok: false, msg: '골드가 부족합니다.' };
    p.gold -= cost;
    let need = 3;
    for (let i = p.bag.length - 1; i >= 0 && need > 0; i--) {
      const o = p.bag[i];
      if (o.rune !== id) continue;
      const take = Math.min(need, o.qty ?? 1); need -= take; o.qty = (o.qty ?? 1) - take;
      if (o.qty <= 0) p.bag.splice(i, 1);
    }
    this.toBag(makeRune(nx.id));
    return { ok: true, msg: `${runeById(id)!.name} 3개 → ${nx.name}!` };
  }

  sell(i: number) {
    const p = this.player, it = p.bag[i];
    if (!it) return 0;
    p.bag.splice(i, 1);
    const g = sellPrice(it);
    p.gold += g;
    return g;
  }

  sellAll(maxRarity: Item['rarity'][]) {
    let g = 0;
    for (let i = this.player.bag.length - 1; i >= 0; i--) if (maxRarity.includes(this.player.bag[i].rarity)) g += this.sell(i);
    return g;
  }

  buyPotion(n: number): string {
    const p = this.player, cost = potionPrice(p.level) * n;
    if (p.gold < cost) return '골드가 부족합니다.';
    if (p.potions + n > 30) return '물약은 30개까지만 들 수 있습니다.';
    p.gold -= cost; p.potions += n;
    return `회복 물약 ${n}개를 샀습니다. (-${cost} 골드)`;
  }

  // 무기상점 진열품: 레벨이 오르면 새로 들어온다
  refreshStock(force = false) {
    const p = this.player;
    if (!force && this.stockLevel === p.level && this.shopStock.length) return;
    this.stockLevel = p.level;
    const slots: Slot[] = ['weapon', 'weapon', 'helm', 'armor', 'armor', 'gloves', 'boots', 'ring', 'amulet'];
    this.shopStock = slots.map((s, i) => makeItem(p.cls.id, p.level + (i % 2), i % 2 ? 'magic' : 'common', s));
  }

  buy(i: number): string {
    const p = this.player, it = this.shopStock[i];
    if (!it) return '';
    const cost = buyPrice(it);
    if (p.gold < cost) return '골드가 부족합니다.';
    if (!this.toBag(it)) return '가방에 자리가 없습니다.';
    p.gold -= cost;
    this.shopStock.splice(i, 1);
    return `${itemName(it)} 구입 (-${cost} 골드). 가방에서 장착하세요.`;
  }

  // 강화: where = 'weapon' 등 장착 슬롯 또는 가방 번호
  enhance(where: Slot | number): { ok: boolean; msg: string } {
    const p = this.player;
    const it = typeof where === 'number' ? p.bag[where] : p.equip[where];
    if (!it) return { ok: false, msg: '' };
    const plus = it.plus ?? 0;
    if (plus >= MAX_PLUS) return { ok: false, msg: '이미 최대 강화 단계입니다.' };
    const cost = enhanceCost(it);
    if (p.gold < cost) return { ok: false, msg: '골드가 부족합니다.' };
    p.gold -= cost;
    if (Math.random() < ENH_RATE[plus]) {
      it.plus = plus + 1;
      this.recalc();
      return { ok: true, msg: `강화 성공! ${itemName(it)}` };
    }
    if (plus >= 6) { it.plus = plus - 1; this.recalc(); return { ok: false, msg: `강화 실패… 단계가 내려갔습니다. ${itemName(it)}` }; }
    return { ok: false, msg: '강화 실패… 장비는 무사합니다.' };
  }

  // 거래소: 다른 모험가들이 올린 물건(시뮬레이션)과 내가 올린 물건
  refreshMarket() {
    const p = this.player;
    const others = this.market.filter((l) => !l.mine && l.t > 0);
    const need = 8 - others.length;
    for (let i = 0; i < need; i++) {
      const it = makeItem(p.cls.id, Math.max(1, p.level + Math.round(rand(-1, 3))), rollRarity(0.35));
      if (Math.random() < 0.3) it.plus = Math.floor(rand(1, 6));
      this.market.push({ item: it, price: Math.round(buyPrice(it) * rand(0.7, 1.4)), mine: false, t: rand(120, 400) });
    }
  }

  buyListing(l: Listing): string {
    const p = this.player;
    if (l.mine) return '';
    if (p.gold < l.price) return '골드가 부족합니다.';
    if (!this.toBag(l.item)) return '가방에 자리가 없습니다.';
    p.gold -= l.price;
    this.market = this.market.filter((x) => x !== l);
    return `${itemName(l.item)} 구입 (-${l.price} 골드)`;
  }

  list(i: number, price: number): string {
    const p = this.player, it = p.bag[i];
    if (!it) return '';
    if (this.market.filter((l) => l.mine).length >= 5) return '한 번에 5개까지 등록할 수 있습니다.';
    p.bag.splice(i, 1);
    this.market.push({ item: it, price: Math.max(1, Math.round(price)), mine: true, t: 0 });
    return `${itemName(it)} 을(를) ${price} 골드에 등록했습니다.`;
  }

  unlist(l: Listing) {
    if (!l.mine || !this.toBag(l.item)) return;
    this.market = this.market.filter((x) => x !== l);
  }

  private updateMarket(dt: number) {
    this.marketT += dt;
    if (this.marketT < 1) return;
    const step = this.marketT; this.marketT = 0;
    for (const l of [...this.market]) {
      if (!l.mine) { l.t -= step; continue; }
      l.t += step;
      // 시세(상점가)보다 쌀수록 빨리 팔린다
      const fair = buyPrice(l.item), ratio = l.price / fair;
      const chance = step * 0.03 * Math.max(0.02, Math.min(3, Math.pow(1.6 - ratio, 3)));
      if (l.t > 8 && Math.random() < chance) {
        const net = Math.round(l.price * 0.95);
        this.player.gold += net;
        this.market = this.market.filter((x) => x !== l);
        this.events.push({ type: 'loot', text: `거래소 판매: ${itemName(l.item)} +${net} 골드`, rarity: l.item.rarity });
      }
    }
    this.market = this.market.filter((l) => l.mine || l.t > 0);
  }

  rest() {
    const p = this.player;
    p.hp = p.maxHp; p.mp = p.maxMp;
  }

  // ───────── 퀘스트 ─────────
  qstate(id: string) { return this.quests.find((q) => q.id === id) ?? null; }
  private reqOk(d: QuestDef) {
    const p = this.player;
    if (d.level && p.level < d.level) return false;
    if (d.req?.some((r) => (r.startsWith('q:') ? !this.done.has(r.slice(2)) : !this.flags.has(r)))) return false;
    if (d.not?.some((f) => this.flags.has(f))) return false;
    return true;
  }
  // 이 NPC가 줄 수 있는 퀘스트 · 이 NPC와 이야기해야 끝나는 단계
  npcQuests(npcId: string) {
    const offers = QUESTS.filter((d) => d.giver === npcId && !this.done.has(d.id) && !this.qstate(d.id) && this.reqOk(d));
    const talks: { d: QuestDef; opts?: ChoiceOpt[] }[] = [];
    for (const q of this.quests) {
      const d = questById(q.id)!, g = d.steps[q.step]?.goal;
      if (!g) continue;
      if (g.t === 'talk' && g.npc === npcId) talks.push({ d });
      if (g.t === 'choice') { const o = g.options.filter((x) => x.npc === npcId); if (o.length) talks.push({ d, opts: o }); }
    }
    // 레벨이 모자라 아직 못 받는 퀘스트 (안내용)
    const later = QUESTS.filter((d) => d.giver === npcId && !this.done.has(d.id) && !this.qstate(d.id) && !this.reqOk(d) && d.level && this.player.level < d.level
      && !d.req?.some((r) => (r.startsWith('q:') ? !this.done.has(r.slice(2)) : !this.flags.has(r))));
    return { offers, talks, later };
  }
  npcMark(npcId: string): '!' | '?' | '' {
    const q = this.npcQuests(npcId);
    return q.talks.length ? '?' : q.offers.length ? '!' : '';
  }
  acceptQuest(id: string) {
    const d = questById(id);
    if (!d || this.qstate(id) || this.done.has(id)) return;
    this.quests.push({ id, step: 0, n: 0, got: [] });
    if (!this.tracked || d.kind === 'main') this.tracked = id;
    this.events.push({ type: 'quest', kind: d.kind, title: d.title, text: d.kind === 'hidden' ? '히든 퀘스트 발견!' : '새 퀘스트', state: 'start' });
  }
  // 대화 단계 마치기 → 들을 말을 돌려준다
  talkStep(id: string): string[] {
    const q = this.qstate(id), d = questById(id);
    if (!q || !d) return [];
    const say = d.steps[q.step].say ?? [];
    this.advance(q.id);
    return say;
  }
  choose(id: string, opt: ChoiceOpt): { ok: boolean; say: string[] } {
    const q = this.qstate(id);
    if (!q) return { ok: false, say: [] };
    if (opt.cost && this.player.gold < opt.cost) return { ok: false, say: ['골드가 부족합니다.'] };
    if (opt.cost) this.player.gold -= opt.cost;
    opt.flags.forEach((f) => this.flags.add(f));
    this.advance(id);
    return { ok: true, say: opt.say };
  }
  private advance(id: string) {
    const q = this.qstate(id), d = questById(id);
    if (!q || !d) return;
    const st = d.steps[q.step];
    if (st.say && st.goal.t !== 'talk' && st.goal.t !== 'choice') this.events.push({ type: 'toast', text: st.say.join(' ') });
    q.step++; q.n = 0; q.got = [];
    if (q.step < d.steps.length) {
      this.events.push({ type: 'quest', kind: d.kind, title: d.title, text: d.steps[q.step].text, state: 'step' });
      return;
    }
    // 완료: 보상
    this.quests = this.quests.filter((x) => x !== q);
    this.done.add(id);
    const r = d.reward, p = this.player;
    p.gold += r.gold;
    if (r.potions) p.potions = Math.min(30, p.potions + r.potions);
    r.flags?.forEach((f) => this.flags.add(f));
    if (r.item) this.takeItem(makeItem(p.cls.id, p.level + 1, r.item));
    this.events.push({ type: 'quest', kind: d.kind, title: d.title, text: `완료! 경험치 ${r.xp.toLocaleString()} · 골드 ${r.gold}${r.note ? ` · ${r.note}` : ''}`, state: 'done' });
    if (this.tracked === id) this.tracked = this.quests[0]?.id ?? null;
    this.gainXp(r.xp);
    this.recalc();
    this.autoStart();
  }
  private autoStart() {
    for (const d of QUESTS) if (d.auto && !this.done.has(d.id) && !this.qstate(d.id) && this.reqOk(d)) this.acceptQuest(d.id);
  }
  private progress(q: { id: string; n: number }, d: QuestDef, need: number, item?: string) {
    q.n++;
    if (item) this.events.push({ type: 'loot', text: `${item} (${Math.min(q.n, need)}/${need})` });
    if (q.n >= need) this.advance(q.id);
  }
  private questKill(m: Monster) {
    for (const q of [...this.quests]) {
      const d = questById(q.id)!, g = d.steps[q.step]?.goal;
      if (!g) continue;
      if (g.t === 'kill' && g.kinds.includes(m.kind) && (!g.zone || zoneAt(m.pos).id === g.zone)) this.progress(q, d, g.n);
      else if (g.t === 'collect' && g.from.includes(m.kind) && Math.random() < g.chance) this.progress(q, d, g.n, g.item);
      else if (g.t === 'boss' && m.bossId === g.boss) this.advance(q.id);
    }
    // 히든: 떨어뜨린 물건으로 시작
    for (const d of QUESTS) {
      const dr = d.find?.drop;
      if (dr && dr.from.includes(m.kind) && !this.done.has(d.id) && !this.qstate(d.id) && this.reqOk(d) && Math.random() < dr.chance) {
        this.acceptQuest(d.id);
        this.events.push({ type: 'toast', text: d.offer.join(' ') });
      }
    }
  }
  // 도착 · 채집 · 히든 발견 (매 프레임)
  private updateQuestsWorld() {
    const p = this.player;
    for (const q of [...this.quests]) {
      const d = questById(q.id)!, g = d.steps[q.step]?.goal;
      if (g?.t === 'reach' && dist(p.pos, g.pos) < g.r) this.advance(q.id);
      if (g?.t === 'gather') g.nodes.forEach((n, i) => {
        if (q.got.includes(i) || dist(p.pos, n) > 1.6 || this.qstate(q.id) !== q || q.step >= d.steps.length) return;
        q.got.push(i);
        this.events.push({ type: 'fx', fx: 'heal', pos: { ...n }, radius: 1, color: 0xffd860 });
        this.progress(q, d, g.n, g.item);
      });
    }
    for (const d of QUESTS) {
      const f = d.find?.reach;
      if (f && dist(p.pos, f.pos) < f.r && !this.done.has(d.id) && !this.qstate(d.id) && this.reqOk(d)) {
        this.acceptQuest(d.id);
        this.events.push({ type: 'toast', text: d.offer.join(' ') });
      }
    }
  }
  // 지도·화면 표시용: 추적 중인 퀘스트의 목표 위치들
  questTargets(): { pos: Vec; label: string; id: string }[] {
    const out: { pos: Vec; label: string; id: string }[] = [];
    for (const q of this.quests) {
      const d = questById(q.id)!, g = d.steps[q.step]?.goal;
      if (!g) continue;
      if (g.t === 'reach') out.push({ pos: g.pos, label: d.title, id: q.id });
      if (g.t === 'gather') g.nodes.forEach((n, i) => { if (!q.got.includes(i)) out.push({ pos: n, label: g.item, id: q.id }); });
      if (g.t === 'boss') { const b = BOSSES.find((x) => x.id === g.boss); if (b) out.push({ pos: b.home, label: b.label, id: q.id }); }
      if (g.t === 'talk') { const n = NPCS.find((x) => x.id === g.npc); if (n) out.push({ pos: n.pos, label: n.name, id: q.id }); }
      if (g.t === 'choice') for (const o of g.options) { const n = NPCS.find((x) => x.id === o.npc); if (n && npcVisible(n, this.flags)) out.push({ pos: n.pos, label: n.name, id: q.id }); }
    }
    return out;
  }

  // ───────── 몬스터 ─────────
  // 캠프 상태: 다시 채워지기까지 남은 시간 / 지금 나와 있는지
  campT: Record<number, number> = {};
  private campLive = new Set<number>();
  private spawn(dt: number) {
    const p = this.player;
    for (const k in this.bossCd) this.bossCd[k] = Math.max(0, this.bossCd[k] - dt);
    for (const k in this.campT) { this.campT[k] -= dt; if (this.campT[k] <= 0) delete this.campT[k]; }
    if (p.dead) return;
    // 보스: 자기 자리 근처에 오면 깨어난다
    for (const b of BOSSES) {
      if ((this.bossCd[b.id] ?? 0) > 0 || (b.unless && this.flags.has(b.unless))) continue;
      if (dist(p.pos, b.home) < b.wake && !this.monsters.some((m) => m.bossId === b.id)) this.spawnBoss(b);
    }
    // 다른 지방으로 넘어가면 보스도 잠든다
    this.monsters = this.monsters.filter((m) => !m.boss || mapOf(m.pos) === mapOf(p.pos));
    // 멀어진 무리는 잠시 사라진다 (다시 가까이 오면 그대로 다시 나타난다)
    for (const c of spawnCamps()) {
      if (!this.campLive.has(c.id)) continue;
      if (dist(c.pos, p.pos) > 62) {
        this.monsters = this.monsters.filter((m) => m.camp !== c.id);
        this.campLive.delete(c.id);
      }
    }
    // 가까운 캠프에 무리를 세운다. 쓰러뜨린 무리는 respawn 시간이 지나고 플레이어가 보지 않을 때 다시 채워진다
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 0.5;
    for (const c of spawnCamps()) {
      if (this.campLive.has(c.id) || this.campT[c.id] || mapOf(c.pos) !== mapOf(p.pos)) continue;
      const d = dist(c.pos, p.pos);
      if (d > 46) continue;
      const flagged = c.terr.unless && this.flags.has(c.terr.unless);
      const pack = flagged ? c.alt : c.pack;
      if (!pack) continue;
      // 막 다시 채워지는 무리가 눈앞에서 솟아나지 않게: 한 번 쓰러뜨린 캠프는 멀리 있을 때만 채운다
      if (this.campCleared.has(c.id) && d < 30) continue;
      this.campCleared.delete(c.id);
      this.campLive.add(c.id);
      const lvl = levelAt(c.pos);
      const eliteLeader = Math.random() < 0.1;
      let i = 0;
      for (const [kind, lo, hi] of pack) {
        const n = lo + Math.floor(Math.random() * (hi - lo + 1));
        for (let k = 0; k < n; k++, i++) {
          const a = i * 2.4 + Math.random(), r = i === 0 ? 0 : 1.6 + Math.random() * 1.4;
          const m = this.makeMonster(kind, { x: c.pos.x + Math.sin(a) * r, z: c.pos.z + Math.cos(a) * r }, lvl + (Math.random() < 0.25 ? 1 : 0), eliteLeader && i === 0);
          m.camp = c.id; m.home = { ...c.pos }; m.facing = Math.random() * Math.PI * 2;
        }
      }
    }
  }
  private spawnT = 0;
  private campCleared = new Set<number>();

  // 무리를 다 쓰러뜨리면 다시 채워질 때까지 기다린다
  private campDied(id: number) {
    if (this.monsters.some((m) => m.camp === id)) return;
    const c = spawnCamps()[id];
    this.campLive.delete(id);
    this.campCleared.add(id);
    this.campT[id] = c.terr.respawn * rand(0.85, 1.2);
  }

  private spawnBoss(b: BossDef) {
    const m = this.makeMonster(b.kind, { ...b.home }, b.lv, false);
    m.boss = true; m.bossId = b.id; m.home = { ...b.home };
    this.events.push({ type: 'toast', text: b.toast });
  }

  private makeMonster(kind: MonsterKind, pos: Vec, lvl: number, elite: boolean) {
    const d = MONSTERS[kind];
    resolve(pos, d.radius, this.props, true);
    const boss = false;
    const hpM = (1 + 0.32 * (lvl - 1)) * (elite ? 2.8 : 1);
    const hp = Math.round(d.hp * hpM);
    this.monsters.push({
      id: this.nextId++, kind, name: (elite ? '정예 ' : '') + d.name, level: lvl, pos, facing: 0,
      hp, maxHp: hp, radius: d.radius * (elite ? 1.3 : 1), speed: d.speed * (elite ? 1.1 : 1), hitFlash: 0,
      atk: d.atk * (1 + 0.2 * (lvl - 1)) * (elite ? 1.5 : 1), def: d.def + lvl * 0.5,
      xp: Math.round(d.xp * (1 + 0.2 * (lvl - 1)) * (elite ? 4 : 1)), attackCd: rand(0.5, 1.5), windup: 0, elite, boss, slow: 0, dot: 0, dotT: 0,
    });
    return this.monsters[this.monsters.length - 1];
  }

  private updateMonsters(dt: number) {
    const p = this.player;
    const hidden = p.stealth > 0 || p.dead || inSafe(p.pos, 0.5); // 마을·야영지 안에 있으면 쫓아오지 않는다
    for (const m of this.monsters) {
      const d = MONSTERS[m.kind];
      m.hitFlash = Math.max(0, m.hitFlash - dt * 5);
      m.attackCd -= dt; m.slow = Math.max(0, m.slow - dt);
      if (m.dotT > 0) { // 독: 0.5초마다 피해
        const before = Math.ceil(m.dotT * 2);
        m.dotT -= dt;
        if (Math.ceil(m.dotT * 2) < before && m.hp > 0) {
          const dmg = Math.max(1, Math.round(m.dot * 0.5));
          m.hp -= dmg;
          this.events.push({ type: 'damage', pos: { ...m.pos }, amount: dmg, crit: false, toPlayer: false });
          if (m.hp <= 0) { this.kill(m); continue; }
        }
      }
      const to = sub(p.pos, m.pos), dd = Math.hypot(to.x, to.z);

      if (m.windup > 0) { // 공격 예고 중에는 멈춘다
        m.windup -= dt;
        if (m.windup <= 0) this.monsterStrike(m);
        continue;
      }
      if (m.boss && m.home && dist(m.pos, m.home) > (BOSSES.find((b) => b.id === m.bossId)?.leash ?? 24)) { // 보스는 자기 자리를 멀리 떠나지 않는다
        const home = norm(sub(m.home, m.pos));
        m.pos.x += home.x * m.speed * 1.5 * dt; m.pos.z += home.z * m.speed * 1.5 * dt; m.facing = angleOf(home);
        m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.1 * dt);
        continue;
      }
      if (!m.boss && m.home) {
        // 무리 몬스터: 가까이 오면 무리 전체가 덤비고, 자리에서 너무 멀어지면 돌아가 체력을 채운다
        if (!m.aggro && !hidden && dd < (d.ranged ? 12 : d.family === 'beast' ? 11 : 9.5) + (m.elite ? 2 : 0)) this.alert(m);
        const away = dist(m.pos, m.home);
        if (m.aggro && (hidden || away > 28 || dd > 30)) { m.aggro = false; m.wander = { ...m.home }; }
        if (!m.aggro) {
          if (away > 1.5 && !m.wander) m.wander = { ...m.home };
          m.wanderT = (m.wanderT ?? rand(2, 6)) - dt;
          if (m.wanderT <= 0) { m.wanderT = rand(4, 9); const a = Math.random() * Math.PI * 2, r = rand(0.5, 4); m.wander = { x: m.home.x + Math.sin(a) * r, z: m.home.z + Math.cos(a) * r }; }
          if (m.wander) {
            const w = sub(m.wander, m.pos), wd = Math.hypot(w.x, w.z);
            if (wd < 0.3) m.wander = null;
            else {
              const back = away > 6; // 끌려갔다 돌아가는 중이면 빨리 걷고 체력을 채운다
              const sp = m.speed * (back ? 1.3 : 0.35) * dt;
              m.pos.x += (w.x / wd) * Math.min(sp, wd); m.pos.z += (w.z / wd) * Math.min(sp, wd); m.facing = angleOf(w);
              if (back) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.25 * dt);
            }
          }
          continue;
        }
      }
      if (hidden || dd > 26) continue;
      m.facing = angleOf(to);
      const reach = d.range + p.radius + (m.boss ? 0 : m.radius * 0.3);
      const keep = d.ranged ? d.range * 0.7 : reach * 0.85;
      if (dd > keep) {
        const sp = m.speed * (m.slow > 0 ? 0.4 : 1) * dt;
        m.pos.x += (to.x / dd) * sp; m.pos.z += (to.z / dd) * sp;
      }
      if (dd <= reach && m.attackCd <= 0) {
        m.attackCd = d.attackCd * rand(0.85, 1.15);
        m.windup = m.boss ? 0.9 : d.ranged ? 0.4 : 0.3;
        if (m.boss && !d.ranged && d.family !== 'beast') this.events.push({ type: 'fx', fx: 'slam', pos: { ...m.pos }, radius: d.range, color: 0xff3b2f });
      }
    }
    // 몬스터끼리 겹치지 않게 살짝 밀어낸다
    for (let i = 0; i < this.monsters.length; i++) {
      const a = this.monsters[i];
      for (let j = i + 1; j < this.monsters.length; j++) {
        const b = this.monsters[j];
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dd = Math.hypot(dx, dz), min = a.radius + b.radius;
        if (dd < min && dd > 0.001) {
          const push = (min - dd) / 2;
          a.pos.x -= (dx / dd) * push; a.pos.z -= (dz / dd) * push;
          b.pos.x += (dx / dd) * push; b.pos.z += (dz / dd) * push;
        }
      }
      resolve(a.pos, a.radius, this.props, true);
    }
  }

  // 맞거나 들키면 같은 무리가 함께 덤빈다
  private alert(m: Monster) {
    if (m.aggro || m.boss) return;
    m.aggro = true; m.wander = null;
    if (m.camp !== undefined) for (const o of this.monsters) if (o.camp === m.camp && !o.aggro && dist(o.pos, m.pos) < 14) { o.aggro = true; o.wander = null; }
  }

  private monsterStrike(m: Monster) {
    const p = this.player, d = MONSTERS[m.kind];
    if (p.dead) return;
    if (d.ranged) {
      const dir = norm(sub(p.pos, m.pos)), speed = 9;
      this.projectiles.push({
        id: this.nextId++, pos: { ...m.pos }, vel: { x: dir.x * speed, z: dir.z * speed }, dmg: m.atk, crit: false, radius: 0.35,
        life: (d.range * 1.4) / speed, owner: 'monster', pierce: false, hit: new Set(), color: d.shot ?? 0x9dff7a,
      });
      return;
    }
    const range = m.boss ? d.range : d.range + p.radius + m.radius * 0.3 + 0.4;
    if (dist(m.pos, p.pos) <= range) this.hurtPlayer(m.atk);
  }

  // ───────── 투사체 ─────────
  private updateProjectiles(dt: number) {
    const p = this.player;
    const keep: Projectile[] = [];
    for (const pr of this.projectiles) {
      pr.pos.x += pr.vel.x * dt; pr.pos.z += pr.vel.z * dt; pr.life -= dt;
      let dead = pr.life <= 0 || (pr.pos.x < -800 && isSolid(pr.pos)); // 심연: 벽에 막힌다
      if (pr.owner === 'player') {
        for (const m of [...this.monsters]) {
          if (pr.hit.has(m.id) || dist(m.pos, pr.pos) > m.radius + pr.radius) continue;
          pr.hit.add(m.id);
          if (pr.explode) {
            for (const n of [...this.monsters]) if (dist(n.pos, pr.pos) < pr.explode + n.radius) this.hitMonster(n, pr.dmg, pr.crit, pr);
            this.events.push({ type: 'fx', fx: pr.slow ? 'frost' : 'blast', pos: { ...pr.pos }, radius: pr.explode, color: pr.color, skill: pr.skill });
          } else { this.hitMonster(m, pr.dmg, pr.crit, pr); this.events.push({ type: 'fx', fx: 'hit', pos: { ...pr.pos }, radius: 0.6, color: pr.color }); }
          if (!pr.pierce) { dead = true; break; }
        }
      } else if (inSafe(pr.pos)) dead = true; // 마을 울타리가 막는다
      else if (!p.dead && !p.dash && dist(p.pos, pr.pos) < p.radius + pr.radius) {
        this.hurtPlayer(pr.dmg); dead = true;
      }
      if (this.props.some((o) => !o.model.startsWith('tree_dead') && Math.abs(o.pos.x - pr.pos.x) < 3 && dist(o.pos, pr.pos) < o.r * 0.8)) dead = true;
      if (!dead) keep.push(pr);
    }
    this.projectiles = keep;
  }
}
