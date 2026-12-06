import './style.css';
import { Game } from './core/game';
import { autoInput } from './core/ai';
import { CLASSES } from './data/classes';
import { loadSave, writeSave } from './core/save';
import { Scene3D } from './render/scene';
import { Controls } from './ui/input';
import { Hud, glyph, hex } from './ui/hud';
import { loadAll } from './render/assets';
import { HUMAN_FILES } from './render/models';
import { ShopUI } from './ui/shop';
import { DialogWindow, Inventory, QuestLog, SkillWindow, WaypointWindow, AbyssWindow } from './ui/panels';
import * as world from './core/world';
import type { ClassDef } from './core/types';
import { sound } from './audio/sound';
import { NetSession } from './net/session';
import { playEvent, updateAmbience } from './audio/events';

const $ = (id: string) => document.getElementById(id)!;
const scene = new Scene3D($('view'));
const hud = new Hud();
const controls = new Controls();
let game: Game | null = null;
let paused = false;
let saveT = 0;
let propsAdded = false;
const shop = new ShopUI(() => game);
const inv = new Inventory(() => game);
const skillWin = new SkillWindow(() => game);
const wpWin = new WaypointWindow(() => game);
const abyssWin = new AbyssWindow(() => game);
const dlg = new DialogWindow(() => game);
const qlog = new QuestLog(() => game);
const resume = () => { paused = false; if (game) writeSave(game); };
shop.onClose = resume; inv.onClose = resume; skillWin.onClose = resume; wpWin.onClose = resume; abyssWin.onClose = resume; dlg.onClose = resume; qlog.onClose = resume;
dlg.onShop = (n) => { paused = true; shop.show(n); };
// 대화 중 퀘스트 알림이 생기면 바로 보여 준다
const flushEvents = () => { if (!game) return; for (const e of game.events) { scene.handle(e); hud.handle(e); playEvent(e, game); } game.events.length = 0; };
document.getElementById('dlgOpts')!.addEventListener('click', () => setTimeout(flushEvents, 0));
addEventListener('ashen:flush', () => setTimeout(flushEvents, 0));
const anyOpen = () => shop.open || inv.open || skillWin.open || wpWin.open || abyssWin.open || dlg.open || qlog.open;
addEventListener('ashen:save', () => { if (game) writeSave(game); });

// ───── 직업 선택 화면 ─────
function renderCards() {
  $('cards').innerHTML = CLASSES.map((c) => {
    const s = loadSave(c.id);
    return `<button class="card" data-id="${c.id}">
      ${s ? `<span class="save">이어하기 Lv.${s.level}</span>` : ''}
      <span class="glyph" style="background:radial-gradient(circle at 40% 35%, ${hex(c.color)}, #1a1520)">${glyph(c)}</span>
      <h3>${c.name}</h3><span class="t">${c.title}</span>
      <p>${c.desc}</p>
      <div class="sk">${[c.attack, ...c.skills.slice(0, 4)].map((k) => `<span>${k.name}</span>`).join('')}<span>+ 액티브 ${c.skills.length}개 · 패시브 ${c.passives.length}개</span></div>
      <div class="br">Lv.10 전직 · ${c.branches.map((b) => `<b>${b.name}</b>(${b.role})`).join(' / ')}</div>
    </button>`;
  }).join('');
  $('cards').querySelectorAll<HTMLButtonElement>('.card').forEach((b) => b.addEventListener('click', () => start(CLASSES.find((c) => c.id === b.dataset.id)!)));
}

let ready = false;
const COMMON = [...HUMAN_FILES, 'village', 'nature', 'city', 'crypt', 'mon_minion', 'mon_rogue', 'mon_mage', 'mon_warrior', 'wolf', 'w_blade', 'w_axe', 'w_staff', 'w_shield', 'w_bolt',
  'tree_dead_large', 'tree_dead_medium', 'tree_pine_orange_large', 'tree_pine_orange_medium', 'tree_pine_yellow_medium', 'gravestone',
  'grave_A', 'grave_B', 'grave_A_destroyed', 'pillar', 'fence_pillar_broken', 'coffin', 'post_lantern',
  'skull', 'bone_A', 'bone_B', 'ribcage', 'candle_triple', 'gravemarker_A', 'gravemarker_B', 'fence_broken'];

function setLoading(text: string | null, frac = 0) {
  const el = $('loading');
  el.hidden = text === null;
  if (text !== null) { $('loadText').textContent = text; ($('loadFill') as HTMLElement).style.transform = `scaleX(${frac})`; }
}

async function start(cls: ClassDef) {
  if (!ready) return;
  const g = new Game(cls, loadSave(cls.id));
  const net = new NetSession(g); // 지금은 혼자 하기 (LocalTransport). 서버가 생기면 WebSocketTransport로 바꾼다
  g.net = net;
  if (!propsAdded) {
    setLoading('마을을 짓는 중…', 0.9);
    await new Promise((r) => setTimeout(r, 30));
    scene.addProps(g.props); propsAdded = true;
    setLoading(null);
  }
  game = g;
  if (import.meta.env.DEV) Object.assign(window, { __net: net, __game: g, __scene: scene, __world: world }); // 테스트용
  scene.setHero(game);
  hud.setup(game);
  $('select').hidden = true;
  $('hud').hidden = false;
  paused = false;
  hud.toast(`${world.zoneAt(g.player.pos).name} · 안전 지대`);
}

controls.onToggleAuto = () => {
  if (!game) return;
  game.auto = !game.auto;
  hud.toast(game.auto ? '자동전투 켜짐' : '자동전투 꺼짐');
};

$('btnRevive').addEventListener('click', () => { if (!game) return; game.revive(); scene.reviveHero(); $('dead').hidden = true; paused = false; });
$('btnEquip').addEventListener('click', () => { if (!game || anyOpen()) return; paused = true; inv.show(); });
$('btnQuests').addEventListener('click', () => { if (!game || anyOpen()) return; paused = true; qlog.show(); });
$('qTrack').addEventListener('click', () => { if (!game || anyOpen()) return; paused = true; qlog.show(); });
$('btnSkills').addEventListener('click', () => { if (!game || anyOpen()) return; paused = true; skillWin.show(); });
// 빈 스킬 칸을 누르면 스킬 창을 연다
for (let i = 0; i < 6; i++) $(`sk${i}`).addEventListener('click', () => { if (game && !game.skillAt(i) && !anyOpen()) { paused = true; skillWin.show(); } });
$('btnMenu').addEventListener('click', () => {
  if (game) writeSave(game);
  game = null;
  $('hud').hidden = true;
  renderCards();
  $('select').hidden = false;
});
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { if (shop.open) shop.close(); if (inv.open) inv.close(); if (skillWin.open) skillWin.close(); if (wpWin.open) wpWin.close(); if (abyssWin.open) abyssWin.close(); if (dlg.open) dlg.close(); if (qlog.open) qlog.close(); }
  if (!game || $('select').hidden === false) return;
  if (e.code === 'KeyI' && !shop.open && !skillWin.open && !wpWin.open) { if (inv.open) inv.close(); else { paused = true; inv.show(); } }
  if (e.code === 'KeyJ' && !shop.open && !inv.open && !skillWin.open && !wpWin.open && !dlg.open) { if (qlog.open) qlog.close(); else { paused = true; qlog.show(); } }
  if (e.code === 'KeyK' && !shop.open && !inv.open && !wpWin.open) { if (skillWin.open) skillWin.close(); else { paused = true; skillWin.show(); } }
});
// 소리: 첫 터치·키 입력에서 켠다 (브라우저 규칙). 버튼을 누르면 딸깍
addEventListener('pointerdown', (e) => { sound.unlock(); if ((e.target as HTMLElement).closest('button')) sound.click(); }, true);
addEventListener('keydown', () => sound.unlock(), true);
const SOUND_LABEL = ['소리 켬', '음악 끔', '소리 끔'];
const soundBtn = $('btnSound');
soundBtn.textContent = SOUND_LABEL[sound.mode];
soundBtn.addEventListener('click', () => { sound.unlock(); sound.setMode(((sound.mode + 1) % 3) as 0 | 1 | 2); soundBtn.textContent = SOUND_LABEL[sound.mode]; });
addEventListener('visibilitychange', () => { if (sound.ctx) { if (document.hidden) void sound.ctx.suspend(); else void sound.ctx.resume(); } });
addEventListener('visibilitychange', () => { if (document.hidden && game) writeSave(game); });

// ───── 메인 루프 ─────
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game && !paused) {
    const manual = controls.read();
    let input = manual;
    if (game.auto) {
      const ai = autoInput(game, dt);
      const moving = Math.hypot(manual.move.x, manual.move.z) > 0.1;
      // 직접 조작이 있으면 그쪽이 우선, 공격/스킬은 둘 다 반영
      input = {
        move: moving ? manual.move : ai.move,
        attack: manual.attack || (!moving && ai.attack),
        skills: ai.skills.map((s, i) => s || manual.skills[i]),
        potion: manual.potion || ai.potion,
        interact: manual.interact,
        portal: manual.portal,
      };
    }
    // 마을 NPC · 웨이포인트: 가까이 가면 대화 버튼이 뜬다
    const npc = game.nearNpc();
    const wp = npc ? null : game.nearWaypoint();
    const gate = !npc && !wp && game.nearAbyssGate();
    scene.highlightNpc = npc?.id ?? null;
    const talk = $('btnTalk');
    talk.hidden = !npc && !wp && !gate;
    if (npc) {
      talk.textContent = `${npc.name} (${npc.title}) 대화 · E`;
      input.skills = input.skills.map(() => false);
      if (input.interact) {
        paused = true;
        game.player.facing = Math.atan2(npc.pos.x - game.player.pos.x, npc.pos.z - game.player.pos.z);
        if (dlg.hasBusiness(npc)) dlg.show(npc); else shop.show(npc);
      }
    } else if (wp) {
      talk.textContent = `웨이포인트 · ${wp.name} · E`;
      if (input.interact) { paused = true; wpWin.show(); }
    } else if (gate) {
      talk.textContent = '심연의 문 · E';
      if (input.interact) { paused = true; abyssWin.show(); }
    }
    if (input.portal && world.inSafe(game.player.pos)) hud.toast('안전 지대에서는 포탈을 열 수 없습니다.');
    game.update(dt, input);
    for (const e of game.events) {
      scene.handle(e); hud.handle(e); playEvent(e, game);
      if (e.type === 'playerDied') { $('dead').hidden = false; writeSave(game); }
      if (e.type === 'levelup') writeSave(game);
    }
    game.events.length = 0;
    hud.update(game, scene, dt);
    updateAmbience(game, dt);
    saveT += dt;
    if (saveT > 10) { saveT = 0; writeSave(game); }
  }
  if (game) scene.render(game, paused ? 0 : dt, now / 1000);
  requestAnimationFrame(frame);
}

renderCards();
requestAnimationFrame(frame);
setLoading('세계를 불러오는 중…', 0);
loadAll(COMMON, (d, t) => setLoading(`세계를 불러오는 중… ${d} / ${t}`, d / t))
  .then(() => { ready = true; setLoading(null); document.body.classList.add('ready'); })
  .catch(() => setLoading('모델을 불러오지 못했습니다. 새로고침해 주세요.', 0));
