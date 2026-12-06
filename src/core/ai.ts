import { dungeon, stepToward } from './dungeon';
import type { Game } from './game';
import type { Input, SkillDef } from './types';
import { SLOT_COUNT } from './game';
import { dist, norm, sub } from './vec';
import { inSafe, inTown, mapOf, PASSES, townAt } from './world';

// 자동전투. 사람이 조작하는 것과 똑같이 Input을 만들어 낸다.
// 그래서 수동 조작(조이스틱)과 자동전투가 같은 규칙으로 움직이고, 수동 입력이 있으면 그쪽이 우선이다.
let wander = { x: 0, z: 0 }, wanderT = 0;

export function autoInput(g: Game, dt: number): Input {
  const p = g.player, c = p.cls;
  const input: Input = { move: { x: 0, z: 0 }, attack: false, skills: Array(SLOT_COUNT).fill(false), potion: false };
  if (p.dead) return input;

  const hpPct = p.hp / p.maxHp;
  if (hpPct < 0.35 && p.potions > 0) input.potion = true;

  const near = g.monsters.filter((m) => dist(m.pos, p.pos) < 5).length;
  const target = g.nearest(p.pos, 18);
  // 스킬 바에 올린 스킬만 쓴다 (사람이 누르는 것과 같은 규칙)
  const slots: [SkillDef, number][] = [];
  for (let i = 0; i < SLOT_COUNT; i++) {
    const s = g.skillAt(i);
    if (s && (p.cds[s.id] ?? 0) <= 0 && p.mp >= g.scaled(s).mp) slots.push([s, i]);
  }

  // 생존 · 강화 스킬
  for (const [s, i] of slots) {
    if (s.role === 'survival') {
      if (s.kind === 'heal' && hpPct < 0.6) input.skills[i] = true;
      else if (s.buff === 'barrier' && (hpPct < 0.75 || near >= 3) && p.barrier <= 0) input.skills[i] = true;
      else if (s.kind === 'buff' && (hpPct < 0.5 || (c.id === 'warrior' && near >= 4))) input.skills[i] = true;
      else if (s.kind === 'dash' && near >= 2 && target && dist(target.pos, p.pos) < 3) input.skills[i] = true;
      else if (s.kind === 'nova' && near >= 3) input.skills[i] = true;
    }
    if (s.role === 'buff' && target && dist(target.pos, p.pos) < 6 && p.rage <= 0) input.skills[i] = true;
  }

  // 근처에 적이 없으면 전리품부터 줍는다
  const loot = g.drops.filter((d) => d.age > 0.35).sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[0];
  const close = target && dist(target.pos, p.pos) - target.radius < 6;
  if (loot && !close && dist(loot.pos, p.pos) < 12) {
    input.move = norm(sub(loot.pos, p.pos));
    return input;
  }

  // 마을 안에서는 북문으로 걸어 나간다
  // 마을 안에서는 북문으로 걸어 나간다 (광장 장식을 돌아서)
  const town = townAt(p.pos);
  if (town) {
    const G = { x: town.gates[0].at, z: town.rect.minZ }, O = town.obstacle, cx = (O.minX + O.maxX) / 2;
    let goal = Math.abs(p.pos.x - G.x) > 2 && p.pos.z > G.z + 3 ? { x: G.x, z: G.z + 2 } : { x: G.x, z: G.z - 6 };
    if (p.pos.z > O.minZ - 2 && p.pos.z < O.maxZ + 6 && Math.abs(p.pos.x - cx) < 4.5) goal = { x: cx + (p.pos.x >= cx ? 4.5 : -4.5), z: O.minZ - 3 };
    input.move = norm(sub(goal, p.pos));
    return input;
  }

  if (!target) {
    // 레벨에 맞는 사냥터로 이동한 뒤 그 근처를 돌아다닌다 (길이 열렸고 충분히 강하면 고원으로)
    const M = mapOf(p.pos);
    if (M.modern) { input.move = { x: 0, z: 0 }; return input; } // 도시에는 사냥터가 없다
    // 심연: 계단을 향해 벽을 돌아서 간다
    if (M.theme === 'dungeon') {
      const f = dungeon(), st = f && stepToward(p.pos, f.stairs);
      input.move = st ? norm(sub(st, p.pos)) : { x: 0, z: 0 };
      return input;
    }
    let goal: { x: number; z: number };
    const toEmber = PASSES.find((x) => x.id === 'toEmber')!;
    if (M.id === 'vale' && p.level >= 12 && g.flags.has('passOpen')) { const ps = PASSES[0]; goal = { x: ps.rect.maxX, z: (ps.rect.minZ + ps.rect.maxZ) / 2 }; }
    else if (M.id === 'frost' && p.level >= 21) goal = { x: toEmber.rect.maxX, z: (toEmber.rect.minZ + toEmber.rect.maxZ) / 2 };
    else {
      const goalZ = M.id === 'ember' ? (p.level >= 27 ? -60 : p.level >= 24 ? -20 : 30)
        : M.id === 'frost' ? (p.level >= 17 ? -50 : p.level >= 13 ? 0 : 40) : p.level >= 9 ? -60 : p.level >= 5 ? -40 : 8;
      goal = { x: M.pathX(goalZ), z: goalZ };
    }
    wanderT -= dt;
    if (wanderT <= 0) { wanderT = 3; const a = Math.random() * Math.PI * 2; wander = { x: Math.sin(a), z: Math.cos(a) }; }
    if (dist(goal, p.pos) > 16 || inSafe(p.pos, 6)) wander = norm(sub(goal, p.pos));
    input.move = wander;
    return input;
  }

  const d = dist(target.pos, p.pos) - target.radius;
  const range = Math.abs(c.attack.range);
  if (c.ranged) {
    // 원거리 직업: 너무 붙으면 물러나고(카이팅), 멀면 다가간다
    if (d < 3.2) {
      input.move = norm(sub(p.pos, target.pos));
      // 마을 쪽으로 물러나면 몬스터가 쫓지 않아 전투가 멈추므로 옆으로 피한다
      if (inTown({ x: p.pos.x + input.move.x * 2, z: p.pos.z + input.move.z * 2 }, 1)) input.move = { x: p.pos.x >= target.pos.x ? 1 : -1, z: -0.3 };
    }
    else if (d > range * 0.8) input.move = norm(sub(target.pos, p.pos));
  } else if (d > range * 0.8) {
    input.move = norm(sub(target.pos, p.pos));
  }

  if (d <= range) {
    input.attack = true;
    slots.forEach(([s, i]) => {
      if (s.role === 'survival' || s.role === 'buff') return;
      const sr = s.kind === 'nova' || s.kind === 'drain' || s.kind === 'whirl' ? (s.radius ?? 3) : Math.abs(s.range);
      if (s.role === 'aoe' && (near >= 2 || target.elite || target.boss) && d <= sr) input.skills[i] = true;
      if (s.role === 'attack' && d <= sr) input.skills[i] = true;
      if (s.role === 'mobility' && s.kind === 'leap' && d <= sr) input.skills[i] = true;
      if (s.role === 'mobility' && s.kind === 'dash' && d > 2 && d < s.range) input.skills[i] = true;
    });
  } else {
    // 사거리 밖이어도 돌진·도약으로 거리를 좁힌다
    slots.forEach(([s, i]) => {
      if (s.role === 'mobility' && d < Math.abs(s.range)) input.skills[i] = true;
    });
  }
  return input;
}
