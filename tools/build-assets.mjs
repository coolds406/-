// KayKit(CC0) 원본 모델을 게임용으로 가볍게 만든다.
// 쓰지 않는 애니메이션·무기를 지우고 키프레임을 줄여 public/models 에 .glb로 저장.
// 사용법: node tools/build-assets.mjs <kaykit 폴더>
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample } from '@gltf-transform/functions';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.argv[2] ?? '../kaykit-game-assets');
const OUT = path.resolve('public/models');
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO();

const ADV = `${SRC}/kaykit-character-pack-adventures-1.0/addons/kaykit_character_pack_adventures`;
const SKL = `${SRC}/kaykit-character-pack-skeletons-1.0/addons/kaykit_character_pack_skeletons`;
const HAL = `${SRC}/kaykit-halloween-bits-1.0/addons/kaykit_halloween_bits/Assets/gltf`;

const HERO_ANIMS = ['Idle', 'Running_A', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop', '2H_Melee_Attack_Spin', 'Block', 'Cheer',
  'Dualwield_Melee_Attack_Stab', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Chop', 'Throw', '2H_Ranged_Shoot', 'Dodge_Backward',
  'Dodge_Forward', 'Spellcast_Shoot', 'Spellcast_Raise', 'Spellcasting', 'Hit_A', 'Death_A'];
const MON_ANIMS = ['Idle', 'Idle_Combat', 'Walking_D_Skeletons', 'Running_A', 'Running_C', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Stab',
  '1H_Melee_Attack_Jump_Chop', 'Spellcast_Shoot', 'Hit_A', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons'];

// 뼈대(skin)에 속하지 않은 조종용 노드(IK 컨트롤 등)의 트랙을 지운다.
function stripChannels(root) {
  const joints = new Set(root.listSkins().flatMap((s) => s.listJoints()));
  for (const a of root.listAnimations()) {
    for (const ch of a.listChannels()) {
      const node = ch.getTargetNode(), smp = ch.getSampler();
      // 값이 변하지 않는 트랙도 남긴다: 지우면 이전 동작의 자세가 남아 버린다
      const remove = !node || !joints.has(node);
      if (remove) { ch.dispose(); smp.dispose(); }
    }
  }
}

// 아무도 참조하지 않는 데이터 블록 제거 (prune이 놓치는 것)
function dropOrphans(root) {
  for (const a of root.listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
}

const chars = [
  { out: 'hero_warrior', src: `${ADV}/Characters/gltf/Knight.glb`, keep: ['1H_Sword', 'Round_Shield'], drop: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword'], anims: HERO_ANIMS },
  { out: 'hero_rogue', src: `${ADV}/Characters/gltf/Rogue_Hooded.glb`, drop: ['1H_Crossbow', '2H_Crossbow', 'Throwable'], anims: HERO_ANIMS },
  { out: 'hero_archer', src: `${ADV}/Characters/gltf/Rogue.glb`, drop: ['Knife', 'Knife_Offhand', '1H_Crossbow', 'Throwable'], anims: HERO_ANIMS },
  { out: 'hero_mage', src: `${ADV}/Characters/gltf/Mage.glb`, drop: ['Spellbook', 'Spellbook_open', '1H_Wand'], anims: HERO_ANIMS },
  { out: 'mon_minion', src: `${SKL}/Characters/gltf/Skeleton_Minion.glb`, drop: [], anims: MON_ANIMS },
  { out: 'mon_rogue', src: `${SKL}/Characters/gltf/Skeleton_Rogue.glb`, drop: [], anims: MON_ANIMS },
  { out: 'mon_mage', src: `${SKL}/Characters/gltf/Skeleton_Mage.glb`, drop: [], anims: MON_ANIMS },
  { out: 'mon_warrior', src: `${SKL}/Characters/gltf/Skeleton_Warrior.glb`, drop: [], anims: MON_ANIMS },
];

for (const c of chars) {
  const doc = await io.read(c.src);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) if (!c.anims.includes(a.getName())) {
    // 애니메이션만 지우면 그 안의 샘플러·데이터가 남으므로 함께 지운다
    a.listChannels().forEach((ch) => ch.dispose());
    a.listSamplers().forEach((sm) => sm.dispose());
    a.dispose();
  }
  for (const n of root.listNodes()) if (c.drop.includes(n.getName())) n.dispose();
  stripChannels(root);
  await doc.transform(resample({ tolerance: 1e-3 }), prune(), dedup());
  dropOrphans(root);
  await io.write(`${OUT}/${c.out}.glb`, doc);
}

// 무기·소품: 여러 gltf를 각각 glb 한 파일로
const singles = {
  w_blade: `${SKL}/Assets/gltf/Skeleton_Blade.gltf`, w_axe: `${SKL}/Assets/gltf/Skeleton_Axe.gltf`,
  w_staff: `${SKL}/Assets/gltf/Skeleton_Staff.gltf`, w_shield: `${SKL}/Assets/gltf/Skeleton_Shield_Large_A.gltf`,
  w_bolt: `${ADV}/Assets/gltf/arrow.gltf`,
};
for (const name of ['tree_dead_large', 'tree_dead_medium', 'tree_dead_small', 'tree_pine_orange_large', 'tree_pine_orange_medium',
  'tree_pine_yellow_medium', 'gravestone', 'grave_A', 'grave_B', 'grave_A_destroyed', 'gravemarker_A', 'gravemarker_B', 'pillar', 'crypt',
  'shrine_candles', 'lantern_standing', 'fence_broken', 'fence_pillar_broken', 'skull', 'bone_A', 'bone_B', 'ribcage', 'candle_triple',
  'coffin', 'post_lantern', 'arch', 'floor_dirt_grave'])
  singles[name] = `${HAL}/${name}.gltf`;

for (const [out, src] of Object.entries(singles)) {
  const doc = await io.read(src);
  await doc.transform(prune(), dedup());
  await io.write(`${OUT}/${out}.glb`, doc);
}
const files = fs.readdirSync(OUT);
const total = files.reduce((s, f) => s + fs.statSync(`${OUT}/${f}`).size, 0);
console.log(`${files.length} files, ${(total / 1e6).toFixed(2)} MB`);
for (const f of files.filter((f) => f.startsWith('hero') || f.startsWith('mon'))) console.log(f, (fs.statSync(`${OUT}/${f}`).size / 1e3).toFixed(0), 'KB');

// 게임 페이지 호스팅은 .glb 파일을 제공하지 않으므로, 같은 내용을 base64로 감싼 .json으로 바꾼다.
// (브라우저에서 assets.ts 가 다시 풀어서 그대로 읽는다)
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.glb'))) {
  const b64 = fs.readFileSync(`${OUT}/${f}`).toString('base64');
  fs.writeFileSync(`${OUT}/${f.replace(/\.glb$/, '.json')}`, JSON.stringify({ format: 'glb-base64', data: b64 }));
  fs.unlinkSync(`${OUT}/${f}`);
}
console.log('packed as .json');
