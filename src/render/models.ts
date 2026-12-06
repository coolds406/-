import * as THREE from 'three';
import type { ClassId, MonsterKind } from '../core/types';
import { Animator, attach, cloneChar, composeHuman, pieceSized, type HumanSpec } from './assets';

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
export const HA = { idle: 'Idle_Loop', combatIdle: 'Sword_Idle', run: 'Jog_Fwd_Loop', walk: 'Walk_Loop', hit: 'Hit_Chest', death: 'Death01' };

// 스킬 id → [동작 이름, 재생 속도]
export const SKILL_ANIM: Record<string, [string, number]> = {
  w0: ['Sword_Regular_A', 1.6], w1: ['Sword_Regular_C', 1.5], w2: ['Sword_Regular_Combo', 1.8], w3: ['Sword_Regular_B', 1.4],
  w4: ['Idle_Rail_Call', 1.6], w5: ['NinjaJump_Land', 1.4], w6: ['Idle_Rail_Call', 1.4], w7: ['Sword_Regular_Combo', 2.2],
  r0: ['Punch_Jab', 1.8], r1: ['Punch_Jab', 1.4], r2: ['Punch_Cross', 1.6], r3: ['NinjaJump_Land', 1.6],
  r4: ['Roll', 1.7], r5: ['OverhandThrow', 1.7], r6: ['OverhandThrow', 1.5], r7: ['Spell_Simple_Enter', 1.6],
  a0: ['Pistol_Shoot', 1.6], a1: ['Pistol_Shoot', 1.0], a2: ['Pistol_Shoot', 1.2], a3: ['Roll', 1.6],
  a4: ['Spell_Simple_Shoot', 1.4], a5: ['Pistol_Shoot', 1.1], a6: ['Pistol_Shoot', 1.2], a7: ['Pistol_Shoot', 2.4],
  m0: ['Spell_Simple_Shoot', 1.6], m1: ['Spell_Simple_Shoot', 1.2], m2: ['Spell_Simple_Enter', 1.4], m3: ['Spell_Simple_Shoot', 1.5],
  m4: ['Spell_Simple_Enter', 1.6], m5: ['Spell_Simple_Enter', 1.8], m6: ['Spell_Simple_Enter', 1.4], m7: ['Spell_Simple_Enter', 1.0],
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

export function makeHuman(look: HumanLook, idle = HA.idle): Rig {
  const c = composeHuman(look);
  c.holder.updateMatrixWorld(true);
  for (const g of look.weapons) attachGrip(c.model, g);
  const mats: THREE.MeshStandardMaterial[] = [];
  c.model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => { if (!mats.includes(mt as THREE.MeshStandardMaterial)) mats.push(mt as THREE.MeshStandardMaterial); });
  });
  const anim = new Animator(c.model, c.clips);
  anim.loop(idle);
  return { root: c.holder, anim, mats, tint: new THREE.Color(0, 0, 0), windup: 0, deadT: 0 };
}

export function makeHero(id: ClassId): Rig { return makeHuman(HERO_LOOK[id]); }

export interface MonsterLook {
  model: string; height: number; walk: string; walkSpeed: number; attack: string; attackSpeed: number;
  weapons: [bone: string, item: string, scale: number][];
}
export const MONSTER_LOOK: Record<MonsterKind, MonsterLook> = {
  minion: { model: 'mon_minion', height: 1.5, walk: 'Walking_D_Skeletons', walkSpeed: 1.2, attack: '1H_Melee_Attack_Chop', attackSpeed: 1.6, weapons: [['handslot.r', 'w_blade', 1]] },
  stalker: { model: 'mon_rogue', height: 1.55, walk: 'Running_C', walkSpeed: 1.0, attack: '1H_Melee_Attack_Stab', attackSpeed: 1.9, weapons: [['handslot.r', 'w_blade', 1], ['handslot.l', 'w_blade', 1]] },
  caster: { model: 'mon_mage', height: 1.6, walk: 'Walking_D_Skeletons', walkSpeed: 1.1, attack: 'Spellcast_Shoot', attackSpeed: 1.4, weapons: [['handslot.r', 'w_staff', 1]] },
  warden: { model: 'mon_warrior', height: 3.6, walk: 'Walking_D_Skeletons', walkSpeed: 0.9, attack: '1H_Melee_Attack_Jump_Chop', attackSpeed: 1.0, weapons: [['handslot.r', 'w_axe', 1.3], ['handslot.l', 'w_shield', 1.1]] },
};

export interface Rig {
  root: THREE.Group;
  anim: Animator;
  mats: THREE.MeshStandardMaterial[];
  bar?: THREE.Group;
  barFill?: THREE.Mesh;
  tint: THREE.Color;   // 기본 발광색 (정예 몬스터는 금빛)
  windup: number;      // 직전 프레임의 공격 예고 값
  deadT: number;       // 쓰러진 뒤 경과 시간
  head?: THREE.Object3D;
}

export function makeMonster(kind: MonsterKind, elite: boolean): Rig {
  const look = MONSTER_LOOK[kind];
  const c = cloneChar(look.model, look.height * (elite ? 1.25 : 1));
  for (const [bone, item, s] of look.weapons) attach(c.model, bone, item, s);
  const anim = new Animator(c.model, c.clips);
  anim.loop('Idle_Combat');
  anim.play('Spawn_Ground_Skeletons', 1.6); // 땅에서 기어 나온다
  const tint = new THREE.Color(0, 0, 0);
  if (elite) {
    tint.setRGB(0.35, 0.22, 0.02);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 32), new THREE.MeshBasicMaterial({ color: 0xffc14a, transparent: true, opacity: 0.75, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
    c.holder.add(ring);
  }
  // 무기 재질도 번쩍이도록 다시 모은다
  const mats: THREE.MeshStandardMaterial[] = [];
  c.model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      if (!c.mats.includes(m.material as THREE.MeshStandardMaterial)) m.material = (m.material as THREE.MeshStandardMaterial).clone();
      mats.push(m.material as THREE.MeshStandardMaterial);
    }
  });

  // 체력바 (피격 후에만 보임)
  const bar = new THREE.Group();
  bar.position.y = look.height * (elite ? 1.25 : 1) + 0.35;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.13), new THREE.MeshBasicMaterial({ color: 0x14110f, depthTest: false, transparent: true, opacity: 0.85 }));
  const fillGeo = new THREE.PlaneGeometry(1.06, 0.09); fillGeo.translate(0.53, 0, 0);
  const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: elite ? 0xffc14a : 0xd8352a, depthTest: false, transparent: true }));
  fill.position.set(-0.53, 0, 0.001);
  bg.renderOrder = 10; fill.renderOrder = 11;
  bar.add(bg, fill); bar.visible = false;
  c.holder.add(bar);
  return { root: c.holder, anim, mats, bar, barFill: fill, tint, windup: 0, deadT: 0, head: c.model.getObjectByName('head') };
}
