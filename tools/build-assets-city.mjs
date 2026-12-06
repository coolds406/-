// 현대식 도시(KayKit City Builder Bits, CC0) 모델을 한 파일로 묶는다.
// 사용법: node tools/build-assets-city.mjs <kaykit-city-builder-bits-1.0 폴더>
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, mergeDocuments, unpartition, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.argv[2], 'addons/kaykit_city_builder_bits/Assets/gltf');
const OUT = path.resolve('public/models');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const PIECES = ['building_A', 'building_B', 'building_C', 'building_D', 'building_E', 'building_F', 'building_G', 'building_H',
  'base', 'road_straight', 'road_straight_crossing', 'road_junction', 'road_tsplit', 'road_corner_curved',
  'streetlight', 'trafficlight_A', 'trafficlight_B', 'bench', 'bush', 'dumpster', 'firehydrant', 'box_A', 'trash_A', 'watertower',
  'car_hatchback', 'car_police', 'car_sedan', 'car_stationwagon', 'car_taxi'];

const target = new Document();
target.createBuffer();
const tScene = target.createScene('city');
for (const piece of PIECES) {
  const doc = await io.read(`${SRC}/${piece}.gltf`);
  const before = new Set(target.getRoot().listScenes());
  mergeDocuments(target, doc);
  const scene = target.getRoot().listScenes().find((s) => !before.has(s));
  const holder = target.createNode(piece);
  for (const child of scene.listChildren()) { scene.removeChild(child); holder.addChild(child); }
  scene.dispose();
  tScene.addChild(holder);
}
for (const m of target.getRoot().listMaterials()) { m.setMetallicFactor(0); m.setRoughnessFactor(0.85); }
await target.transform(unpartition(), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 85 }));
target.getRoot().setDefaultScene(tScene);
const bin = await io.writeBinary(target);
fs.writeFileSync(`${OUT}/city.json`, JSON.stringify({ format: 'glb-base64', data: Buffer.from(bin).toString('base64') }));
console.log('city', (bin.byteLength / 1e3).toFixed(0), 'KB', PIECES.length, 'pieces');
