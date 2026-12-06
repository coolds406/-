import type { Game } from '../core/game';
import type { GameEvent } from '../core/types';
import { MONSTERS } from '../data/monsters';
import { skillById } from '../data/classes';
import { inSafe, mapOf, zoneAt } from '../core/world';
import { sound, type Mood } from './sound';

// 게임 사건 → 소리
const hue = (c: number) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return r > 200 && g < 170 && b < 120 ? 'fire' : b > 200 && r < 200 ? 'cold' : g > 200 && r < 190 && b < 140 ? 'poison' : r > 150 && b > 200 && g < 140 ? 'dark' : r > 230 && g > 220 && b < 200 ? 'holy' : 'plain'; };

export function playEvent(e: GameEvent, g: Game) {
  const p = g.player;
  sound.listener = p.pos;
  switch (e.type) {
    case 'cast': {
      const s = skillById(p.cls, e.skill);
      if (!s) return;
      const id = p.cls.id;
      if (s === p.cls.attack) { if (id === 'archer') sound.bow(); else if (id === 'mage') sound.bolt(); else sound.swing(id === 'warrior'); return; }
      switch (s.kind) {
        case 'melee': sound.swing(true); break;
        case 'projectile': if (id === 'archer') sound.bow(); else if (id === 'mage') { const h = hue(s.color); if (h === 'fire') sound.fire(); else if (h === 'cold') sound.ice(); else sound.bolt(); } else sound.whoosh(0.7); break;
        case 'dash': case 'leap': case 'whirl': sound.whoosh(); break;
        case 'buff': if (id === 'warrior') sound.shout(); else sound.buff(); break;
        case 'heal': sound.heal(); break;
        case 'chain': sound.zap(); break;
        case 'meteor': sound.whoosh(0.8); break;
        case 'volley': sound.bow(0.7); break;
        case 'rain': if (id === 'archer') sound.bow(); else sound.whoosh(0.6); break;
        default: break;
      }
      return;
    }
    case 'fx': {
      const v = 1;
      switch (e.fx) {
        case 'blast': if (hue(e.color) === 'fire') { sound.fire(v); sound.boom(false, v); } else if (hue(e.color) === 'dark') { sound.dark(v); sound.boom(false, 0.6); } else sound.boom(false, v); break;
        case 'meteor': sound.boom(true, v); break;
        case 'frost': sound.ice(v); break;
        case 'chain': sound.zap(v); break;
        case 'bolt': sound.thunder(v); break;
        case 'holy': sound.holy(v); sound.boom(false, 0.5); break;
        case 'shock': sound.boom(false, v); break;
        case 'field': { const st = e.style; if (st === 'fire') sound.fire(); else if (st === 'poison') sound.poison(); else if (st === 'holy') sound.holy(); else if (st === 'frost') sound.ice(); else if (st === 'dark') sound.dark(); else sound.whoosh(0.5); break; }
        case 'heal': if (e.color === 0xff5a5a) sound.potion(); else sound.heal(); break;
        case 'drain': sound.dark(v); break;
        case 'ring': if (hue(e.color) === 'dark') sound.dark(); else sound.whoosh(0.8); break;
        case 'smoke': sound.whoosh(0.5); break;
        case 'teleport': case 'portal': sound.teleport(); break;
        case 'advance': sound.holy(); sound.levelup(); break;
        case 'slam': sound.windup(); break;
        case 'rainDrop': sound.hit(false, 0.4); break;
      }
      return;
    }
    case 'damage': if (e.toPlayer) sound.hurt(); else sound.hit(e.crit, Math.min(1, 1 / (1 + Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) / 14))); return;
    case 'death': sound.monsterDie(e.kind ? MONSTERS[e.kind].family : 'undead', e.boss); return;
    case 'levelup': sound.levelup(); return;
    case 'loot': if (e.text.includes('골드')) sound.coin(); else if (e.text.includes('물약')) sound.pickup(); else sound.pickup(e.rarity); return;
    case 'quest': sound.quest(e.state === 'done'); return;
    case 'learn': sound.pickup('rare'); return;
    case 'playerDied': sound.death(); return;
    case 'teleport': sound.teleport(); return;
  }
}

// 매 프레임: 지역에 맞는 음악·바람·새소리·발소리
export function updateAmbience(g: Game, dt: number) {
  const p = g.player, z = zoneAt(p.pos), map = mapOf(p.pos), snow = map.snow;
  const bossNear = g.monsters.some((m) => m.boss && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 26);
  const calm = g.flags.has('ashEnd') || g.flags.has('frostLordDead');
  let mood: Mood = 'forest';
  if (bossNear) mood = 'boss';
  else if (inSafe(p.pos)) mood = 'town';
  else if (z.id === 'grave' || z.id === 'crypt') mood = 'grave';
  else if (z.id === 'ruins') mood = 'ruins';
  else if (snow) mood = 'frost';
  else if (calm) mood = 'calm';
  const town = inSafe(p.pos) && z.id !== 'camp';
  sound.listener = p.pos;
  sound.update(dt, {
    mood, wind: snow ? 1 : z.id === 'grave' || z.id === 'crypt' ? 0.7 : town ? 0.25 : 0.5, snow,
    birds: !snow && (z.id === 'forest' || z.id === 'camp' || z.id === 'town' || z.id === 'banditCamp'), crows: z.id === 'grave' || z.id === 'crypt',
    moving: p.dead ? 0 : Math.hypot(p.vel.x, p.vel.z), surface: town ? 'stone' : snow ? 'snow' : 'grass',
  });
}
