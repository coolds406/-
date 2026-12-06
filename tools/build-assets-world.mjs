// 사람 캐릭터(Quaternius Universal), 마을 건물(Quaternius Medieval Village MegaKit),
// 숲 소품(Kenney Nature Kit)을 게임용으로 가볍게 변환한다. 모두 CC0.
// 사용법: node tools/build-assets-world.mjs <moorfall-assets 폴더> <village 폴더> <kaykit 폴더> [Fox.glb]
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, textureCompress, mergeDocuments, unpartition, weld, simplify } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [MOOR, VIL, KAY, FOX] = process.argv.slice(2).map((p) => path.resolve(p));
const OUT = path.resolve('public/models');
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const shrink = (size = 512) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 82 });

async function write(name, doc) {
  await io.write(`${OUT}/${name}.glb`, doc);
  return fs.statSync(`${OUT}/${name}.glb`).size;
}

// 노멀·거칠기 맵은 버린다 (모바일 용량과 성능을 위해 색 텍스처만 사용)
function dropExtraMaps(doc) {
  for (const m of doc.getRoot().listMaterials()) {
    m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null);
    m.setMetallicFactor(0); m.setRoughnessFactor(0.9);
  }
}

// ───── 사람 캐릭터 몸·옷·머리카락 ─────
const people = {
  h_base_m: `${MOOR}/characters/Superhero_Male.glb`, h_base_f: `${MOOR}/characters/Superhero_Female.glb`,
  o_ranger_m: `${MOOR}/outfits/Male_Ranger.glb`, o_ranger_f: `${MOOR}/outfits/Female_Ranger.glb`,
  o_peasant_m: `${MOOR}/outfits/Male_Peasant.glb`, o_peasant_f: `${MOOR}/outfits/Female_Peasant.glb`,
};
for (const h of fs.readdirSync(`${MOOR}/hair`)) people[`hair_${h.replace('Hair_', '').replace('.glb', '').toLowerCase()}`] = `${MOOR}/hair/${h}`;
await MeshoptSimplifier.ready;
// 모바일을 위해 삼각형 수를 줄인다 (몸·옷 약 1/3, 머리카락 약 1/2)
const RATIO = { h_base_m: 0.35, h_base_f: 0.35 };
for (const [name, src] of Object.entries(people)) {
  const doc = await io.read(src);
  dropExtraMaps(doc);
  const ratio = RATIO[name] ?? (name.startsWith('hair') ? 0.5 : 0.3);
  await doc.transform(prune(), dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: name.startsWith('o_ranger') ? 0.01 : 0.004, lockBorder: true }), shrink(512));
  console.log(name, ((await write(name, doc)) / 1e3).toFixed(0), 'KB');
}

// ───── 애니메이션 묶음 (뼈대만, 필요한 동작만) ─────
const CLIPS = {
  UAL1: ['Idle_Loop', 'Jog_Fwd_Loop', 'Walk_Loop', 'Sword_Idle', 'Sword_Attack', 'Spell_Simple_Shoot', 'Spell_Simple_Enter', 'Punch_Jab',
    'Punch_Cross', 'Pistol_Shoot', 'Pistol_Idle_Loop', 'Roll', 'Hit_Chest', 'Death01', 'Idle_Talking_Loop', 'Interact', 'Fixing_Kneeling', 'Sitting_Idle_Loop',
    'Sprint_Loop', 'Hit_Head', 'Spell_Simple_Idle_Loop', 'Pistol_Aim_Neutral', 'Walk_Formal_Loop', 'Crouch_Idle_Loop'],
  UAL2: ['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'Sword_Regular_Combo', 'Shield_Dash_RM', 'Idle_Rail_Call', 'OverhandThrow',
    'NinjaJump_Land', 'Idle_FoldArms_Loop', 'Idle_Lantern_Loop', 'Idle_Shield_Loop', 'Consume', 'Yes',
    'Sword_Regular_A_Rec', 'Sword_Regular_B_Rec', 'Sword_Block', 'Sword_Dash_RM', 'Melee_Hook', 'Hit_Knockback', 'Idle_Shield_Break', 'Zombie_Scratch'],
};
const animDocs = [];
for (const [file, keep] of Object.entries(CLIPS)) {
  const doc = await io.read(`${MOOR}/animations/${file}.glb`);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) {
    if (!keep.includes(a.getName())) { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((s) => s.dispose()); a.dispose(); continue; }
    // 제자리 동작으로: 루트 이동(root motion) 트랙 제거
    for (const ch of a.listChannels()) {
      const n = ch.getTargetNode()?.getName();
      if (ch.getTargetPath() === 'translation' && (n === 'root' || (a.getName().endsWith('_RM') && n === 'pelvis' && false))) { ch.getSampler().dispose(); ch.dispose(); }
    }
  }
  // 마네킹 메시는 필요 없다 (뼈대만 남김)
  for (const n of root.listNodes()) if (n.getMesh()) { n.getMesh().listPrimitives().forEach((p) => p.dispose()); n.getMesh().dispose(); n.setMesh(null); n.setSkin(null); }
  for (const s of root.listSkins()) s.dispose();
  await doc.transform(resample({ tolerance: 5e-4 }), prune({ keepLeaves: true }), dedup());
  for (const a of root.listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
  animDocs.push(doc);
}
// 두 파일의 동작을 하나로 합친다: 두 번째 문서의 애니메이션을 첫 문서의 같은 이름 뼈에 다시 연결
{
  const [a, b] = animDocs;
  const byName = new Map(a.getRoot().listNodes().map((n) => [n.getName(), n]));
  const bBuf = a.getRoot().listBuffers()[0];
  for (const anim of b.getRoot().listAnimations()) {
    const na = a.createAnimation(anim.getName());
    for (const ch of anim.listChannels()) {
      const target = byName.get(ch.getTargetNode()?.getName());
      if (!target) continue;
      const s = ch.getSampler();
      const copy = (acc) => a.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(bBuf);
      const ns = a.createAnimationSampler().setInput(copy(s.getInput())).setOutput(copy(s.getOutput())).setInterpolation(s.getInterpolation());
      na.addSampler(ns).addChannel(a.createAnimationChannel().setTargetNode(target).setTargetPath(ch.getTargetPath()).setSampler(ns));
    }
  }
  await a.transform(dedup(), unpartition());
  console.log('anims', ((await write('h_anims', a)) / 1e3).toFixed(0), 'KB', a.getRoot().listAnimations().length, 'clips');
}

// ───── 여러 개의 작은 모델을 한 파일로 (조각마다 이름 붙은 노드) ─────
async function pack(name, entries, { tex = 512, unlitToLit = false } = {}) {
  const target = new Document();
  target.createBuffer();
  const tScene = target.createScene(name);
  for (const [piece, src] of entries) {
    const doc = await io.read(src);
    const before = new Set(target.getRoot().listScenes());
    mergeDocuments(target, doc);
    const scene = target.getRoot().listScenes().find((s) => !before.has(s));
    const holder = target.createNode(piece);
    for (const child of scene.listChildren()) { scene.removeChild(child); holder.addChild(child); }
    scene.dispose();
    tScene.addChild(holder);
  }
  if (unlitToLit) for (const ext of target.getRoot().listExtensionsUsed()) if (ext.extensionName === 'KHR_materials_unlit') ext.dispose();
  dropExtraMaps(target);
  await target.transform(unpartition(), prune(), dedup(), shrink(tex));
  target.getRoot().setDefaultScene(tScene);
  console.log(name, ((await write(name, target)) / 1e3).toFixed(0), 'KB', entries.length, 'pieces');
}

const VILLAGE = ['Wall_Plaster_Straight', 'Wall_Plaster_Door_Round', 'Wall_Plaster_Window_Wide_Round', 'Wall_Plaster_Window_Thin_Round', 'Wall_Plaster_WoodGrid',
  'Wall_UnevenBrick_Straight', 'Wall_UnevenBrick_Door_Round', 'Wall_UnevenBrick_Window_Wide_Round', 'Corner_Exterior_Wood', 'Corner_Exterior_Brick',
  'Floor_WoodDark', 'Floor_Brick', 'Roof_RoundTiles_6x6', 'Roof_RoundTiles_6x8', 'Roof_RoundTiles_8x8', 'Roof_Front_Brick6', 'Roof_Front_Brick8',
  'Door_1_Round', 'Prop_Crate', 'Prop_Wagon', 'Prop_WoodenFence_Single', 'Prop_WoodenFence_Extension1', 'Prop_MetalFence_Ornament', 'Prop_Chimney',
  'Prop_Vine2', 'Prop_Vine4', 'Prop_Support', 'Roof_Wooden_2x1', 'Wall_Arch', 'Prop_ExteriorBorder_Straight1', 'Stairs_Exterior_Straight',
  'WindowShutters_Wide_Round_Open', 'Balcony_Simple_Straight'];
await pack('village', VILLAGE.map((p) => [p, `${VIL}/${p}.gltf`]), { tex: 512 });

const NATURE = fs.readdirSync(`${MOOR}/env`).map((f) => [f.replace('.glb', ''), `${MOOR}/env/${f}`]);
await pack('nature', NATURE, { unlitToLit: true });

// 무기 (손에 쥐는 소품)
const WEAPONS = [['claymore', `${MOOR}/weapons/Claymore.glb`], ['dagger', `${MOOR}/weapons/Dagger.glb`], ['bow', `${MOOR}/weapons/Bow_Wooden.glb`],
  ['shield', `${MOOR}/weapons/Shield_Heater.glb`], ['hammer', `${MOOR}/weapons/Hammer_Small.glb`], ['axe', `${MOOR}/weapons/Axe.glb`],
  ['arrow', `${MOOR}/weapons/Arrow.glb`],
  ['staff', `${KAY}/kaykit-character-pack-adventures-1.0/addons/kaykit_character_pack_adventures/Assets/gltf/staff.gltf`]];
await pack('weapons', WEAPONS, { tex: 256 });

// ───── 늑대: Khronos glTF 샘플 Fox (모델 CC0 PixelMannen, 리깅·동작 CC-BY 4.0 tomkranis, 변환 CC-BY 4.0 @AsoboStudio·@scurest) ─────
// 텍스처를 회색으로 바꿔 두고, 게임에서 색을 곱해 회색늑대·우두머리·서리늑대로 쓴다
if (FOX) {
  const doc = await io.read(FOX);
  for (const t of doc.getRoot().listTextures()) {
    const img = await sharp(Buffer.from(t.getImage())).modulate({ saturation: 0.08, brightness: 1.15 }).linear(1.1, -8).resize(512, 512).webp({ quality: 82 }).toBuffer();
    t.setImage(new Uint8Array(img)).setMimeType('image/webp');
  }
  dropExtraMaps(doc);
  await doc.transform(prune(), dedup(), resample({ tolerance: 5e-4 }));
  console.log('wolf', ((await write('wolf', doc)) / 1e3).toFixed(0), 'KB');
}

// .glb 를 base64 .json 으로 (호스팅이 .glb 를 제공하지 않음)
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.glb'))) {
  fs.writeFileSync(`${OUT}/${f.replace(/\.glb$/, '.json')}`, JSON.stringify({ format: 'glb-base64', data: fs.readFileSync(`${OUT}/${f}`).toString('base64') }));
  fs.unlinkSync(`${OUT}/${f}`);
}
console.log('done');
