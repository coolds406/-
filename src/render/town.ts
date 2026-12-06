import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS, FOUNTAIN, MAPS, NPCS, TOWNS, type Building, type NpcDef } from '../core/world';
import { cloneProp, piece } from './assets';
import { GRIPS, makeHuman, type HumanLook, type Rig } from './models';

// 마을: Quaternius Medieval Village MegaKit 조각(벽 2m 단위)으로 건물을 조립한다.

const WALL_H = 3.12;

function put(parent: THREE.Object3D, name: string, x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) {
  const o = piece('village', name);
  if (!o) return null;
  o.position.set(x, y, z); o.rotation.y = ry; o.scale.set(sx, sy, sz);
  parent.add(o);
  return o;
}

export interface Roof { b: Building; obj: THREE.Object3D; mats: THREE.Material[]; fade: number }

export function buildHouse(b: Building, roofs: Roof[]) {
  const g = new THREE.Group();
  const hw = b.w, hd = b.d; // 반폭(m)
  const wall = b.style === 'brick' ? 'Wall_UnevenBrick' : 'Wall_Plaster';
  const win = b.style === 'brick' ? `${wall}_Window_Wide_Round` : `${wall}_Window_Wide_Round`;
  // 네 면: [면, 칸 수, 회전, 칸 위치 계산]
  const sides: ['n' | 's' | 'e' | 'w', number][] = [['n', b.w], ['s', b.w], ['e', b.d], ['w', b.d]];
  for (const [side, n] of sides) {
    for (let i = 0; i < n; i++) {
      const t = -((n - 1)) + i * 2; // 칸 중심 (-n+1 … n-1)
      const mid = i === Math.floor(n / 2);
      let kind = (i % 2 === 1 || n < 3) && !mid ? win : `${wall}_Straight`;
      if (b.style === 'plaster' && !mid && i % 2 === 0) kind = 'Wall_Plaster_WoodGrid';
      const isDoor = side === b.face && mid;
      if (isDoor) kind = `${wall}_Door_Round`;
      let x = 0, z = 0, ry = 0;
      if (side === 'n') { x = t; z = -hd; ry = Math.PI; }
      if (side === 's') { x = -t; z = hd; ry = 0; }
      if (side === 'e') { x = hw; z = t; ry = Math.PI / 2; }
      if (side === 'w') { x = -hw; z = -t; ry = -Math.PI / 2; }
      put(g, kind, x, 0, z, ry);
      if (isDoor) {
        const out = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
        put(g, 'Door_1_Round', x - Math.cos(ry) * 0.53 + out.x * 0.05, 0, z + Math.sin(ry) * 0.53 + out.z * 0.05, ry);
        put(g, 'Roof_Wooden_2x1', x + out.x * 0.1, WALL_H - 0.6, z + out.z * 0.1, ry); // 문 위 차양
      }
    }
  }
  const corner = b.style === 'brick' ? 'Corner_Exterior_Brick' : 'Corner_Exterior_Wood';
  for (const [cx, cz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) put(g, corner, cx, 0, cz, Math.atan2(cx, cz) + Math.PI * 0.25);
  // 지붕: 6x6 지붕을 건물 크기에 맞게 늘린다
  // 지붕은 따로 둔다: 플레이어가 건물 뒤로 가면 반투명해진다
  const roof = new THREE.Group();
  put(roof, 'Roof_RoundTiles_6x6', 0, WALL_H, 0, 0, hw / 3, 1, hd / 3);
  for (const s of [-1, 1]) put(roof, b.style === 'brick' ? 'Roof_Front_Brick6' : 'Roof_Front_Brick6', 0, WALL_H, s * hd * 0.99, s > 0 ? 0 : Math.PI, hw / 3, 1, 1);
  if (b.chimney) put(roof, 'Prop_Chimney', hw * 0.45, WALL_H + 1.2, -hd * 0.3);
  roof.position.set(b.x, 0, b.z);
  const mats: THREE.Material[] = [];
  roof.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.material = (m.material as THREE.Material).clone();
    m.material.transparent = true; mats.push(m.material);
    m.castShadow = true; m.receiveShadow = true;
  });
  roofs.push({ b, obj: roof, mats, fade: 1 });
  g.position.set(b.x, 0, b.z);
  return g;
}

// 간판: 건물 이름을 문 위에 띄운다
export function label(text: string, sub: string | null, color = '#ffd88a', scale = 1) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const x = c.getContext('2d')!;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 64px "Noto Sans KR", sans-serif';
  x.lineWidth = 12; x.strokeStyle = 'rgba(10,8,12,0.9)';
  const y = sub ? 58 : 80;
  x.strokeText(text, 256, y); x.fillStyle = color; x.fillText(text, 256, y);
  if (sub) {
    x.font = '700 40px "Noto Sans KR", sans-serif';
    x.lineWidth = 9; x.strokeText(sub, 256, 122); x.fillStyle = '#e8e0d0'; x.fillText(sub, 256, 122);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, fog: false }));
  sp.scale.set(3.2 * scale, 1 * scale, 1);
  sp.renderOrder = 20;
  return sp;
}

export function buildTown(scene: THREE.Scene) {
  const stat = new THREE.Group();
  const roofs: Roof[] = [];
  for (const b of BUILDINGS) {
    stat.add(buildHouse(b, roofs));
    if (b.deco) continue;
    const sign = label(b.label, null, '#ffd88a', 1.1);
    const off = b.face === 'e' ? [b.w + 0.2, 0] : b.face === 'w' ? [-b.w - 0.2, 0] : b.face === 'n' ? [0, -b.d - 0.2] : [0, b.d + 0.2];
    sign.position.set(b.x + off[0], 4.3, b.z + off[1]);
    sign.userData.townSign = true;
    scene.add(sign);
  }
  // 울타리 (북문만 열림)
  const fence = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 2.06), ry = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      put(stat, i % 2 ? 'Prop_WoodenFence_Extension1' : 'Prop_WoodenFence_Single', x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, ry, len / n / 2.06, 1.7, 1);
    }
  };
  for (const tw of TOWNS) {
    if (Object.values(MAPS).find((m) => m.town === tw)?.modern) continue; // 도시는 울타리 없음
    const { minX, maxX, minZ, maxZ } = tw.rect;
    const edge = (side: 'n' | 's' | 'e' | 'w', a0: number, a1: number, line: (a: number) => [number, number]) => {
      const cuts = tw.gates.filter((g) => g.side === side).map((g) => [g.at - g.half, g.at + g.half]).sort((a, b) => a[0] - b[0]);
      let cur = a0;
      for (const [c0, c1] of [...cuts, [a1, a1]]) { if (c0 > cur) { const [x0, z0] = line(cur), [x1, z1] = line(c0); fence(x0, z0, x1, z1); } cur = c1; }
    };
    edge('n', minX, maxX, (a) => [a, minZ]); edge('s', minX, maxX, (a) => [a, maxZ]);
    edge('w', minZ, maxZ, (a) => [minX, a]); edge('e', minZ, maxZ, (a) => [maxX, a]);
    // 문: 기둥 두 개와 아치
    for (const g of tw.gates) {
      const horiz = g.side === 'n' || g.side === 's';
      const gx = horiz ? g.at : g.side === 'w' ? minX : maxX, gz = horiz ? (g.side === 'n' ? minZ : maxZ) : g.at;
      const ry = horiz ? 0 : Math.PI / 2;
      for (const s2 of [-1, 1]) put(stat, 'Corner_Exterior_Brick', gx + (horiz ? s2 * (g.half + 0.2) : 0), 0, gz + (horiz ? 0 : s2 * (g.half + 0.2)), 0, 2.4, 1.5, 2.4);
      put(stat, 'Wall_Arch', gx, 0, gz, ry, g.half + 0.4, 1.45, 3);
      const gateSign = label(tw.name, '안전 지대', '#ffe2a0', 0.9);
      gateSign.position.set(gx, 4.8, gz);
      gateSign.userData.townSign = true;
      scene.add(gateSign);
    }
  }
  // 광장 소품
  const deco: [string, number, number, number][] = [
    ['Prop_Wagon', 11, 51, 0.6], ['Prop_Crate', 11, 47.5, 0], ['Prop_Crate', 12, 48.5, 0.5], ['Prop_Crate', -11, 47.5, 0.3],
    ['Prop_Crate', -11.5, 66, 0.2], ['Prop_Crate', 11, 67, 0.8], ['Prop_Wagon', -9, 74, 1.4], ['Prop_Wagon', 25, 50, 2.2],
    ['Prop_Crate', -25, 50, 0.4], ['Prop_Crate', -26, 51.2, 1.1], ['Prop_Crate', 24, 68, 0.3], ['Prop_Crate', -24, 69, 0.9],
    ['Prop_Crate', 34, 49, 0.2], ['Prop_Crate', -35, 67, 0.6], ['Prop_Wagon', 22, 84, 0.1], ['Prop_Crate', -22, 85, 0.5],
  ];
  for (const [n, x, z, r] of deco) put(stat, n, x, 0, z, r);
  // 광장 분수
  const stone = new THREE.MeshStandardMaterial({ color: 0x7a7470, roughness: 0.85 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.7, 28), stone);
  basin.position.set(FOUNTAIN.x, 0.35, FOUNTAIN.z);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.8, 12), stone);
  inner.position.set(FOUNTAIN.x, 0.9, FOUNTAIN.z);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.5, 0.35, 20), stone);
  bowl.position.set(FOUNTAIN.x, 1.85, FOUNTAIN.z);
  stat.add(basin, inner, bowl);
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.15, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a5a8a, emissive: 0x0a2a4a, roughness: 0.1, metalness: 0.3 }));
  water.position.set(FOUNTAIN.x, 0.66, FOUNTAIN.z);
  scene.add(water);
  for (const r of roofs) scene.add(r.obj);
  // 가로등
  const lamps: [number, number][] = [[-4.5, 35], [4.8, 33.5], [-10, 54], [10, 54], [-3, 66], [3, 66], [-26, 45.5], [26, 45.5], [-26, 63.5], [26, 63.5], [-3, 74], [3, 74]];
  for (const [x, z] of lamps) {
    const o = cloneProp('post_lantern', 3);
    o.position.set(x, 0, z);
    stat.add(o);
  }
  // 은빛서리 요새 가로등과 짐수레
  const holdLamps: [number, number][] = [[396, 52], [404, 52.5], [381, 66], [381, 70], [394, 70], [406, 70], [394, 62], [406, 62]];
  for (const [x, z] of holdLamps) { const o = cloneProp('post_lantern', 3); o.position.set(x, 0, z); stat.add(o); }
  for (const [n, x, z, r] of [['Prop_Wagon', 410, 70, 0.4], ['Prop_Crate', 389, 66, 0.2], ['Prop_Crate', 389.8, 67.2, 1], ['Prop_Crate', 412, 82, 0.5]] as [string, number, number, number][]) put(stat, n, x, 0, z, r);
  // 불씨 전초기지: 가로등 · 천막 대신 짐수레와 상자
  const E = 800, emberLamps: [number, number][] = [[E - 4.5, 52.5], [E + 4.5, 52.5], [E - 18.5, 66], [E - 18.5, 74], [E - 6, 70], [E + 6, 70], [E - 6, 82], [E + 6, 82]];
  for (const [x, z] of emberLamps) { const o = cloneProp('post_lantern', 3); o.position.set(x, 0, z); stat.add(o); }
  for (const [n, x, z, r] of [['Prop_Wagon', E + 14, 62, 0.8], ['Prop_Crate', E - 15, 60, 0.3], ['Prop_Crate', E - 14.2, 61.2, 1.1], ['Prop_Crate', E + 15, 82, 0.5], ['Prop_Wagon', E - 15, 83, 2.6]] as [string, number, number, number][]) put(stat, n, x, 0, z, r);
  return { stat, roofs, lights: [...lamps.filter((_, i) => i !== 1), ...holdLamps, ...emberLamps] };
}

// ───────── NPC ─────────
export interface NpcRig { def: NpcDef; rig: Rig; mark: THREE.Sprite; qOffer: THREE.Sprite; qTalk: THREE.Sprite; name: THREE.Sprite }

export function npcLook(n: NpcDef): HumanLook {
  const L = n.look;
  const hair: string[] = [];
  if (L.hair) hair.push(`hair_${L.hair}`);
  if (L.beard) hair.push('hair_beard');
  const weapons = L.tool === 'hammer' ? [GRIPS.hammerR] : L.tool === 'axe' ? [GRIPS.axeR] : [];
  return { base: L.base, outfit: `o_${L.outfit}_${L.base}`, hair, tint: L.tint, hood: L.hood, hairColor: L.base === 'f' ? 0x6a3a22 : 0x4a3a2a, weapons, height: L.base === 'f' ? 1.72 : 1.82 };
}

export function buildNpcs(scene: THREE.Scene): NpcRig[] {
  return NPCS.map((def) => {
    const rig = makeHuman(npcLook(def), def.look.idle);
    rig.root.position.set(def.pos.x, 0, def.pos.z);
    rig.root.rotation.y = def.facing;
    scene.add(rig.root);
    const name = label(def.name, def.title, def.shop === 'talk' ? '#cfe0ff' : '#ffd88a', 0.75);
    name.position.set(def.pos.x, 2.55, def.pos.z);
    scene.add(name);
    const mark = label(def.shop === 'talk' ? '…' : '!', null, '#ffd24a', 0.9);
    mark.position.set(def.pos.x, 3.3, def.pos.z);
    scene.add(mark);
    // 퀘스트 표시: ! 받을 퀘스트 · ? 보고할 퀘스트
    const qOffer = label('!', null, '#ffd700', 1.25), qTalk = label('?', null, '#7af0ff', 1.25);
    for (const q of [qOffer, qTalk]) { q.position.set(def.pos.x, 3.4, def.pos.z); q.visible = false; scene.add(q); }
    return { def, rig, mark, qOffer, qTalk, name };
  });
}

// ───────── 정적인 물체 합치기 (모바일 성능: 그리기 호출 수를 크게 줄인다) ─────────
// 지도를 CELL m 칸으로 나눠 칸마다 합친다 → 화면 밖 칸은 그리지 않는다
const CELL = 22;
export function bake(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const remove: THREE.Object3D[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material)) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    if (m.matrixWorld.determinant() < 0) { const idx = g.getAttribute('position'); for (let i = 0; i < idx.count; i += 3) { swap(g, i); } }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    const hasColor = !!g.getAttribute('color');
    if (hasColor && g.getAttribute('color').itemSize !== 3) g.deleteAttribute('color');
    g.computeBoundingSphere();
    const c = g.boundingSphere!.center, cell = `${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`;
    const key = `${m.material.uuid}|${g.getAttribute('color') ? 'c' : ''}|${cell}`;
    if (!groups.has(key)) groups.set(key, { mat: m.material as THREE.Material, geos: [] });
    groups.get(key)!.geos.push(g);
    remove.push(m);
  });
  for (const m of remove) m.parent?.remove(m);
  const out = new THREE.Group();
  for (const { mat, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

function swap(g: THREE.BufferGeometry, i: number) {
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    for (let k = 0; k < a.itemSize; k++) {
      const t = a.getComponent(i + 1, k); a.setComponent(i + 1, k, a.getComponent(i + 2, k)); a.setComponent(i + 2, k, t);
    }
  }
}
