import * as THREE from 'three';
import type { ClassId, MonsterKind, SkillDef } from '../core/types';
import { Animator, attach, cloneChar, composeHuman, HumanAnimator, pieceSized, type AnyAnimator, type HumanSpec } from './assets';

// 직업·몬스터별 모델 파일과 동작(애니메이션) 이름.
// 모델을 바꾸고 싶으면 이 표만 고치면 된다.

// 사람 캐릭터: 실제 사람 비율(약 7.5등신)의 Quaternius 모델을 몸·옷·머리카락·무기로 조립한다.
type Grip = [bone: string, piece: string, length: number, rot: [number, number, number], off?: [number, number, number]];
export interface HumanLook extends HumanSpec { weapons: Grip[] }

const UP = Math.PI + 0.35; // 칼날이 위·앞을 향하게 쥔다
export const GRIPS = {
  swordR: ['hand_r', 'claymore', 1.3, [UP, 0, 0]] as Grip,
  shieldL: ['lowerarm_l', 'shield', 0.8, [0, Math.PI / 2, 0], [0.05, 0.2, 0.12]] as Grip,
  daggerR: ['hand_r', 'dagger', 0.5, [UP, 0, 0]] as Grip,
  daggerL: ['hand_l', 'dagger', 0.5, [0, 0, 0]] as Grip,
  bowL: ['hand_l', 'bow', 1.4, [-Math.PI / 2, 0, 0]] as Grip,
  staffR: ['hand_r', 'staff', 1.75, [0, 0, 0]] as Grip,
  hammerR: ['hand_r', 'hammer', 0.55, [UP, 0, 0]] as Grip,
  axeR: ['hand_r', 'axe', 0.9, [UP, 0, 0]] as Grip,
};

export const HERO_LOOK: Record<ClassId, HumanLook> = {
  warrior: { base: 'm', outfit: 'o_ranger_m', hair: ['hair_buzzed', 'hair_beard'], hairColor: 0x3a281a, tint: 0xa8b4c8, weapons: [GRIPS.swordR, GRIPS.shieldL] },
  rogue: { base: 'm', outfit: 'o_ranger_m', hood: true, hair: [], tint: 0x5a5866, weapons: [GRIPS.daggerR, GRIPS.daggerL] },
  archer: { base: 'f', outfit: 'o_ranger_f', hair: ['hair_long'], hairColor: 0x7a4422, tint: 0x9ab882, weapons: [GRIPS.bowL] },
  mage: { base: 'f', outfit: 'o_peasant_f', hair: ['hair_buns'], hairColor: 0x2a2228, tint: 0xa088e0, weapons: [GRIPS.staffR] },
};
// 사람 모델에 필요한 파일 (먼저 불러 둔다)
export const HUMAN_FILES = ['h_base_m', 'h_base_f', 'h_anims', 'o_ranger_m', 'o_ranger_f', 'o_peasant_m', 'o_peasant_f',
  'hair_beard', 'hair_buns', 'hair_buzzed', 'hair_long', 'hair_simpleparted', 'weapons'];

// 동작 이름 (Universal Animation Library)
export const HA = { idle: 'Idle_Loop', combatIdle: 'Sword_Idle', run: 'Jog_Fwd_Loop', walk: 'Walk_Loop', sprint: 'Sprint_Loop', hit: 'Hit_Chest', death: 'Death01' };
// 걷기·달리기·질주 동작의 원래 이동 속도(m/s) — 발이 미끄러지지 않게 재생 속도를 맞춘다 (tools 측정값)
export const GAIT = { walk: 1.1, jog: 4.4, sprint: 7.0 };
// 직업별 전투 대기 자세
export const COMBAT_IDLE: Record<ClassId, string> = { warrior: 'Sword_Idle', rogue: 'Sword_Idle', archer: 'Pistol_Idle_Loop', mage: 'Spell_Simple_Idle_Loop' };

// 스킬 id → [동작 이름, 재생 속도, 옵션]
// full: 움직이는 중에도 온몸으로 (구르기·도약·돌진), upper: 서 있어도 상체만 (외침·방어)
type SA = [string, number, { full?: boolean; upper?: boolean; then?: [string, number] }?];
export const SKILL_ANIM: Record<string, SA> = {
  w1: ['Sword_Regular_C', 1.7], w2: ['Sword_Regular_Combo', 1.9], w3: ['Shield_Dash_RM', 1.5, { full: true }],
  w4: ['Sword_Block', 1.3, { upper: true }], w5: ['NinjaJump_Land', 1.4, { full: true }], w6: ['Idle_Rail_Call', 1.5, { upper: true }], w7: ['Sword_Regular_Combo', 2.2],
  r1: ['Punch_Jab', 1.5], r2: ['Melee_Hook', 1.4], r3: ['NinjaJump_Land', 1.6, { full: true }],
  r4: ['Roll', 1.7, { full: true }], r5: ['OverhandThrow', 1.7], r6: ['OverhandThrow', 1.5], r7: ['Spell_Simple_Enter', 1.6],
  a1: ['Pistol_Shoot', 1.0], a2: ['Pistol_Shoot', 1.2], a3: ['Roll', 1.6, { full: true }],
  a4: ['Spell_Simple_Shoot', 1.4], a5: ['Pistol_Shoot', 1.1], a6: ['Pistol_Shoot', 1.2], a7: ['Pistol_Shoot', 2.4],
  m1: ['Spell_Simple_Shoot', 1.2], m2: ['Spell_Simple_Enter', 1.4, { upper: true }], m3: ['Spell_Simple_Shoot', 1.5],
  m4: ['Spell_Simple_Enter', 1.6], m5: ['Spell_Simple_Enter', 1.8], m6: ['Spell_Simple_Enter', 1.4, { upper: true }], m7: ['Spell_Simple_Enter', 1.0],
};
// 표에 없는 스킬(전직 스킬)은 직업과 스킬 종류로 동작을 고른다
export function skillAnim(cls: ClassId, s: SkillDef): SA {
  const w = cls === 'warrior', r = cls === 'rogue', a = cls === 'archer';
  switch (s.kind) {
    case 'melee': return (s.count ?? 1) > 1 ? (w ? ['Sword_Regular_Combo', 1.9] : ['Melee_Hook', 1.5]) : w ? ['Sword_Regular_C', 1.7] : ['Punch_Cross', 1.6];
    case 'projectile': return a ? ['Pistol_Shoot', 1.1] : w ? ['Sword_Regular_B', 1.6] : r ? ['OverhandThrow', 1.6] : ['Spell_Simple_Shoot', 1.3];
    case 'nova': return w ? ['Sword_Regular_Combo', 1.9] : ['Spell_Simple_Enter', 1.6];
    case 'dash': return w ? ['Sword_Dash_RM', 1.5, { full: true }] : ['Roll', 1.7, { full: true }];
    case 'leap': return ['NinjaJump_Land', 1.6, { full: true }];
    case 'whirl': return ['Sword_Regular_Combo', 2.2];
    case 'volley': return ['Pistol_Shoot', 2.4];
    case 'buff': case 'heal': return w || a ? ['Idle_Rail_Call', 1.5, { upper: true }] : ['Spell_Simple_Enter', 1.4, { upper: true }];
    case 'drain': return ['Spell_Simple_Enter', 1.6];
    default: return a ? ['Spell_Simple_Shoot', 1.4] : w ? ['Idle_Rail_Call', 1.5, { upper: true }] : r ? ['OverhandThrow', 1.5] : ['Spell_Simple_Enter', 1.4];
  }
}

// 기본 공격 연속기: 이어서 누르면 다음 동작, 멈추면 마무리(회수) 동작으로 자연스럽게 돌아간다
export const COMBO: Record<ClassId, SA[]> = {
  warrior: [['Sword_Regular_A', 1.5, { then: ['Sword_Regular_A_Rec', 1.4] }], ['Sword_Regular_B', 1.5, { then: ['Sword_Regular_B_Rec', 1.4] }], ['Sword_Regular_C', 1.9]],
  rogue: [['Punch_Jab', 1.8], ['Punch_Cross', 1.7], ['Melee_Hook', 1.6]],
  archer: [['Pistol_Shoot', 1.6]],
  mage: [['Spell_Simple_Shoot', 1.6]],
};

export function attachGrip(model: THREE.Object3D, g: Grip) {
  const bone = model.getObjectByName(g[0]);
  const w = pieceSized('weapons', g[1], g[2]);
  if (!bone || !w) return;
  w.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = (m.material as THREE.Material).clone(); m.castShadow = true; } });
  // 뼈대 쪽 크기(모델 축척)를 되돌려 실제 길이로 맞춘다
  const ws = new THREE.Vector3(); bone.getWorldScale(ws);
  const pivot = new THREE.Group();
  pivot.scale.setScalar(1 / (ws.x || 1));
  pivot.rotation.set(...g[3]);
  if (g[4]) pivot.position.set(...g[4]).multiplyScalar(1 / (ws.x || 1));
  pivot.add(w);
  bone.add(pivot);
}

export function makeHuman(look: HumanLook, idle = HA.idle, layered = false): Rig {
  const c = composeHuman(look);
  c.holder.updateMatrixWorld(true);
  for (const g of look.weapons) attachGrip(c.model, g);
  const mats: THREE.MeshStandardMaterial[] = [];
  c.model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => { if (!mats.includes(mt as THREE.MeshStandardMaterial)) mats.push(mt as THREE.MeshStandardMaterial); });
  });
  const anim = layered ? new HumanAnimator(c.model, c.clips) : new Animator(c.model, c.clips);
  anim.loop(idle);
  return { root: c.holder, body: c.model, anim, mats, tint: new THREE.Color(0, 0, 0), windup: 0, deadT: 0, type: 'human', lunge: 0, flinch: 0 };
}

export function makeHero(id: ClassId): Rig { return makeHuman(HERO_LOOK[id], HA.idle, true); }

// ───────── 몬스터 생김새 ─────────
// kay: KayKit 해골 (땅에서 기어 나옴) · beast: 늑대 (동작은 걷기·달리기·둘러보기뿐이라 공격·피격·죽음은 몸을 직접 움직인다)
// human: 사람 모델 (도적·약탈자)
type KayLook = { type: 'kay'; model: string; height: number; walk: string; walkSpeed: number; attack: string; attackSpeed: number; weapons: [bone: string, item: string, scale: number][]; color?: number };
type BeastLook = { type: 'beast'; height: number; color: number; walkSpeed: number };
type ManLook = { type: 'human'; look: HumanLook; idle: string; walk: string; attack: string; attackSpeed: number };
export type MonsterLook = KayLook | BeastLook | ManLook;

const ICE = 0x9ec8ff;
const bandit = (tint: number, weapons: Grip[], base: 'm' | 'f' = 'm', height = 1.78): HumanLook => ({ base, outfit: `o_ranger_${base}`, hood: true, hair: [], tint, weapons, height });
export const MONSTER_LOOK: Record<MonsterKind, MonsterLook> = {
  minion: { type: 'kay', model: 'mon_minion', height: 1.5, walk: 'Walking_D_Skeletons', walkSpeed: 1.2, attack: '1H_Melee_Attack_Chop', attackSpeed: 1.6, weapons: [['handslot.r', 'w_blade', 1]] },
  stalker: { type: 'kay', model: 'mon_rogue', height: 1.55, walk: 'Running_C', walkSpeed: 1.0, attack: '1H_Melee_Attack_Stab', attackSpeed: 1.9, weapons: [['handslot.r', 'w_blade', 1], ['handslot.l', 'w_blade', 1]] },
  caster: { type: 'kay', model: 'mon_mage', height: 1.6, walk: 'Walking_D_Skeletons', walkSpeed: 1.1, attack: 'Spellcast_Shoot', attackSpeed: 1.4, weapons: [['handslot.r', 'w_staff', 1]] },
  warden: { type: 'kay', model: 'mon_warrior', height: 3.6, walk: 'Walking_D_Skeletons', walkSpeed: 0.9, attack: '1H_Melee_Attack_Jump_Chop', attackSpeed: 1.0, weapons: [['handslot.r', 'w_axe', 1.3], ['handslot.l', 'w_shield', 1.1]] },
  wolf: { type: 'beast', height: 1.05, color: 0x8c8478, walkSpeed: 1 },
  alphaWolf: { type: 'beast', height: 1.6, color: 0x3a3430, walkSpeed: 0.8 },
  frostWolf: { type: 'beast', height: 1.15, color: 0xe4ecf6, walkSpeed: 1 },
  bandit: { type: 'human', look: bandit(0x6a5a48, [GRIPS.swordR]), idle: 'Sword_Idle', walk: 'Jog_Fwd_Loop', attack: 'Sword_Regular_A', attackSpeed: 1.3 },
  banditArcher: { type: 'human', look: bandit(0x5a6248, [GRIPS.bowL], 'f', 1.7), idle: 'Pistol_Idle_Loop', walk: 'Jog_Fwd_Loop', attack: 'Pistol_Shoot', attackSpeed: 1.2 },
  banditChief: { type: 'human', look: { base: 'm', outfit: 'o_ranger_m', hood: false, hair: ['hair_buzzed', 'hair_beard'], hairColor: 0x7a2a18, tint: 0xa04838, weapons: [GRIPS.axeR, GRIPS.shieldL], height: 2.15 }, idle: 'Sword_Idle', walk: 'Jog_Fwd_Loop', attack: 'Sword_Regular_C', attackSpeed: 1.5 },
  raider: { type: 'human', look: bandit(0x7a8aa4, [GRIPS.axeR, GRIPS.shieldL]), idle: 'Sword_Idle', walk: 'Jog_Fwd_Loop', attack: 'Sword_Regular_B', attackSpeed: 1.3 },
  raiderArcher: { type: 'human', look: bandit(0x8a98b0, [GRIPS.bowL], 'f', 1.72), idle: 'Pistol_Idle_Loop', walk: 'Jog_Fwd_Loop', attack: 'Pistol_Shoot', attackSpeed: 1.2 },
  wraith: { type: 'kay', model: 'mon_mage', height: 1.7, walk: 'Walking_D_Skeletons', walkSpeed: 1.1, attack: 'Spellcast_Shoot', attackSpeed: 1.4, weapons: [['handslot.r', 'w_staff', 1]], color: ICE },
  frostKnight: { type: 'kay', model: 'mon_warrior', height: 2.1, walk: 'Walking_D_Skeletons', walkSpeed: 1.0, attack: '1H_Melee_Attack_Chop', attackSpeed: 1.3, weapons: [['handslot.r', 'w_axe', 1.1], ['handslot.l', 'w_shield', 1]], color: ICE },
  frostLord: { type: 'kay', model: 'mon_warrior', height: 3.9, walk: 'Walking_D_Skeletons', walkSpeed: 0.9, attack: '1H_Melee_Attack_Jump_Chop', attackSpeed: 1.0, weapons: [['handslot.r', 'w_axe', 1.4], ['handslot.l', 'w_shield', 1.2]], color: 0x7ab0ff },
  // 잿불 황무지
  imp: { type: 'kay', model: 'mon_rogue', height: 1.25, walk: 'Running_C', walkSpeed: 1.1, attack: 'Spellcast_Shoot', attackSpeed: 1.6, weapons: [], color: 0xff6a3a },
  hellhound: { type: 'beast', height: 1.2, color: 0x4a1a10, walkSpeed: 1.1 },
  cultist: { type: 'human', look: bandit(0x8a2a1a, [GRIPS.axeR]), idle: 'Sword_Idle', walk: 'Jog_Fwd_Loop', attack: 'Sword_Regular_B', attackSpeed: 1.4 },
  cultistArcher: { type: 'human', look: bandit(0x7a3020, [GRIPS.bowL], 'f', 1.72), idle: 'Pistol_Idle_Loop', walk: 'Jog_Fwd_Loop', attack: 'Pistol_Shoot', attackSpeed: 1.2 },
  magmaGolem: { type: 'kay', model: 'mon_warrior', height: 2.7, walk: 'Walking_D_Skeletons', walkSpeed: 0.8, attack: '1H_Melee_Attack_Jump_Chop', attackSpeed: 0.9, weapons: [], color: 0xff5a1a },
  cinderKnight: { type: 'kay', model: 'mon_warrior', height: 2.1, walk: 'Walking_D_Skeletons', walkSpeed: 1.0, attack: '1H_Melee_Attack_Chop', attackSpeed: 1.3, weapons: [['handslot.r', 'w_axe', 1.1], ['handslot.l', 'w_shield', 1]], color: 0xc85a30 },
  cinderKing: { type: 'kay', model: 'mon_warrior', height: 4.2, walk: 'Walking_D_Skeletons', walkSpeed: 0.9, attack: '1H_Melee_Attack_Jump_Chop', attackSpeed: 1.0, weapons: [['handslot.r', 'w_axe', 1.5], ['handslot.l', 'w_shield', 1.3]], color: 0xff4a1a },
  // 심연
  ghoul: { type: 'kay', model: 'mon_minion', height: 1.45, walk: 'Running_C', walkSpeed: 1.2, attack: '1H_Melee_Attack_Stab', attackSpeed: 2.0, weapons: [['handslot.r', 'w_blade', 0.8]], color: 0x9ab87a },
  shade: { type: 'kay', model: 'mon_mage', height: 1.7, walk: 'Walking_D_Skeletons', walkSpeed: 1.0, attack: 'Spellcast_Shoot', attackSpeed: 1.4, weapons: [['handslot.r', 'w_staff', 1]], color: 0x8a5aff },
  boneArcher: { type: 'kay', model: 'mon_rogue', height: 1.55, walk: 'Walking_D_Skeletons', walkSpeed: 1.0, attack: 'Spellcast_Shoot', attackSpeed: 1.3, weapons: [['handslot.r', 'w_blade', 0.7]] },
  depthLord: { type: 'kay', model: 'mon_warrior', height: 3.6, walk: 'Walking_D_Skeletons', walkSpeed: 0.9, attack: '1H_Melee_Attack_Jump_Chop', attackSpeed: 1.0, weapons: [['handslot.r', 'w_axe', 1.3], ['handslot.l', 'w_shield', 1.1]], color: 0x9a5aff },
};
export const isBeast = (k: MonsterKind) => MONSTER_LOOK[k].type === 'beast';

export interface Rig {
  root: THREE.Group;
  body?: THREE.Object3D; // 기울이기·찌르기를 줄 안쪽 모델
  anim: AnyAnimator;
  mats: THREE.MeshStandardMaterial[];
  bar?: THREE.Group;
  barFill?: THREE.Mesh;
  tint: THREE.Color;   // 기본 발광색 (정예 몬스터는 금빛)
  windup: number;      // 직전 프레임의 공격 예고 값
  deadT: number;       // 쓰러진 뒤 경과 시간
  head?: THREE.Object3D;
  type: MonsterLook['type'];
  lunge: number;       // 늑대 물기 동작 (1 → 0)
  flinch: number;      // 피격 움찔 (1 → 0)
}

function monsterBody(kind: MonsterKind, elite: boolean) {
  const look = MONSTER_LOOK[kind], k = elite ? 1.25 : 1;
  if (look.type === 'human') {
    const r = makeHuman({ ...look.look, height: (look.look.height ?? 1.8) * k }, look.idle);
    return { holder: r.root, model: r.body!, anim: r.anim, height: (look.look.height ?? 1.8) * k };
  }
  if (look.type === 'beast') {
    const c = cloneChar('wolf', look.height * k);
    for (const m of c.mats) m.color.setHex(look.color);
    const anim = new Animator(c.model, c.clips);
    anim.loop('Survey');
    return { holder: c.holder, model: c.model, anim, height: look.height * k };
  }
  const c = cloneChar(look.model, look.height * k);
  for (const [bone, item, s] of look.weapons) attach(c.model, bone, item, s);
  const anim = new Animator(c.model, c.clips);
  anim.loop('Idle_Combat');
  anim.play('Spawn_Ground_Skeletons', 1.6); // 땅에서 기어 나온다
  return { holder: c.holder, model: c.model, anim, height: look.height * k };
}

export function makeMonster(kind: MonsterKind, elite: boolean): Rig {
  const look = MONSTER_LOOK[kind];
  const c = monsterBody(kind, elite);
  const tint = new THREE.Color(0, 0, 0);
  if (elite) {
    tint.setRGB(0.35, 0.22, 0.02);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 32), new THREE.MeshBasicMaterial({ color: 0xffc14a, transparent: true, opacity: 0.75, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.userData.own = true;
    c.holder.add(ring);
  }
  // 무기 재질도 번쩍이도록 다시 모은다
  const mats: THREE.MeshStandardMaterial[] = [];
  c.model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const list = (Array.isArray(m.material) ? m.material : [m.material]).map((mt) => (mats.includes(mt as THREE.MeshStandardMaterial) ? mt : (mt as THREE.MeshStandardMaterial).clone()));
    m.material = Array.isArray(m.material) ? list : list[0];
    for (const mt of list) {
      const sm = mt as THREE.MeshStandardMaterial;
      if (mats.includes(sm)) continue;
      if (look.type === 'kay' && look.color !== undefined) sm.color.multiply(new THREE.Color(look.color));
      mats.push(sm);
    }
  });
  if (look.type === 'kay' && look.color !== undefined) tint.add(new THREE.Color(look.color).multiplyScalar(0.12));

  // 체력바 (피격 후에만 보임)
  const bar = new THREE.Group();
  bar.position.y = c.height + 0.35;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.13), new THREE.MeshBasicMaterial({ color: 0x14110f, depthTest: false, transparent: true, opacity: 0.85 }));
  const fillGeo = new THREE.PlaneGeometry(1.06, 0.09); fillGeo.translate(0.53, 0, 0);
  const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: elite ? 0xffc14a : 0xd8352a, depthTest: false, transparent: true }));
  fill.position.set(-0.53, 0, 0.001);
  bg.renderOrder = 10; fill.renderOrder = 11;
  bg.userData.own = fill.userData.own = true;
  bar.add(bg, fill); bar.visible = false;
  c.holder.add(bar);
  return { root: c.holder, body: c.model, anim: c.anim, mats, bar, barFill: fill, tint, windup: 0, deadT: 0, type: look.type, lunge: 0, flinch: 0,
    head: look.type === 'kay' ? c.model.getObjectByName('head') : undefined };
}
