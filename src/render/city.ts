import * as THREE from 'three';
import { CITY, CITY_BUILDINGS, CITY_SHOPS, CX, MAPS, onCityRoad } from '../core/world';
import { seeded } from '../core/rng';
import { cloneProp, piece } from './assets';
import { label } from './town';

// 루멘 시티: KayKit City Builder Bits(CC0) 조각으로 현대식 도시를 짓는다.
// 모델 단위는 칸 2 = 바닥 타일 한 장. 도로는 3.5배(7m), 건물은 CITY_BUILDINGS의 s배.

const ROAD = 3.5; // 도로 타일 배율 (2 → 7m)
const NEON = ['#ff4ad8', '#4ae8ff', '#ffd24a', '#7aff6a', '#ff7a4a', '#a88aff'];

function put(parent: THREE.Object3D, name: string, x: number, z: number, ry = 0, s = 1, y = 0) {
  const o = piece('city', name);
  if (!o) return null;
  o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s);
  parent.add(o);
  return o;
}

export interface Car { obj: THREE.Object3D; axis: 'x' | 'z'; lane: number; pos: number; dir: 1 | -1; speed: number; cur: number }

export function buildCity(scene: THREE.Scene) {
  const stat = new THREE.Group();       // 합쳐서 그릴 것 (도로·가로등·소품)
  const tall: { o: THREE.Object3D; x: number; z: number; h: number; w: number; box: THREE.Box3 }[] = []; // 주인공을 가리면 반투명해질 건물
  const lights: [number, number][] = [];
  const rnd = seeded(404);
  const B = MAPS.city.bounds, P = MAPS.city.town.plaza;
  const nearPlaza = (x: number, z: number, r = CITY.plazaR) => Math.hypot(x - P.x, z - P.z) < r;

  // ── 도로: 대로·거리를 7m 타일로 깐다. 교차로는 사거리 타일, 그 앞은 횡단보도 ──
  const T = ROAD * 2;
  for (const ax of CITY.avenues) for (let z = B.minZ + T / 2; z < B.maxZ + T; z += T) {
    const atSt = CITY.streets.find((s) => Math.abs(s - z) < T / 2);
    const zz = atSt ?? z;
    if (nearPlaza(ax, zz, CITY.plazaR + 2)) continue;
    if (atSt !== undefined) { put(stat, 'road_junction', ax, atSt, 0, ROAD); continue; }
    const cross = CITY.streets.some((s) => Math.abs(Math.abs(s - z) - T) < T / 2);
    put(stat, cross ? 'road_straight_crossing' : 'road_straight', ax, z, cross && CITY.streets.some((s) => s < z && z - s < T * 1.5) ? Math.PI : 0, ROAD);
  }
  for (const sz of CITY.streets) for (let x = B.minX + T / 2; x < B.maxX + T; x += T) {
    if (CITY.avenues.some((a) => Math.abs(a - x) < T / 2) || nearPlaza(x, sz, CITY.plazaR + 2)) continue;
    const cross = CITY.avenues.some((a) => Math.abs(Math.abs(a - x) - T) < T / 2);
    put(stat, cross ? 'road_straight_crossing' : 'road_straight', x, sz, Math.PI / 2, ROAD);
  }

  // ── 건물 ──
  CITY_BUILDINGS.forEach((b, i) => {
    const o = put(scene, b.model, b.x, b.z, b.rot, b.s);
    if (!o) return;
    const box = new THREE.Box3().setFromObject(o);
    tall.push({ o, x: b.x, z: b.z, h: box.max.y, w: b.s * 0.9, box: box.clone().expandByScalar(-0.3) });
    // 일부 건물 벽에 네온 간판
    if (i % 3 === 0) {
      const col = new THREE.Color(NEON[i % NEON.length]);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(b.s * 0.9, b.s * 0.32), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.2), toneMapped: false }));
      const fwd = new THREE.Vector3(Math.sin(b.rot), 0, Math.cos(b.rot));
      sign.position.set(b.x + fwd.x * b.s * 0.68, Math.min(box.max.y - 1, b.s * 1.1), b.z + fwd.z * b.s * 0.68);
      sign.rotation.y = b.rot;
      stat.add(sign);
    }
  });
  // 도시 바깥 둘레: 높은 건물을 둘러 세워 맵 끝을 가린다
  const ring: [number, number][] = [];
  for (let x = B.minX - 6; x <= B.maxX + 6; x += 10) ring.push([x, B.minZ - 7], [x, B.maxZ + 7]);
  for (let z = B.minZ + 4; z <= B.maxZ; z += 10) ring.push([B.minX - 7, z], [B.maxX + 7, z]);
  ring.forEach(([x, z], i) => put(stat, `building_${'CDGH'[i % 4]}`, x, z, Math.floor(rnd() * 4) * Math.PI / 2, 5.4));

  // ── 광장: 둥근 포장 + 빛나는 분수 + 공원(나무·벤치·덤불) ──
  const plazaGeo = new THREE.CircleGeometry(CITY.plazaR, 48).rotateX(-Math.PI / 2);
  const plaza = new THREE.Mesh(plazaGeo, new THREE.MeshStandardMaterial({ color: 0x8e9098, roughness: 0.7 }));
  plaza.position.set(P.x, 0.03, P.z); plaza.receiveShadow = true; stat.add(plaza);
  const ringGeo = new THREE.RingGeometry(CITY.plazaR - 0.4, CITY.plazaR, 64).rotateX(-Math.PI / 2);
  const ringM = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4ae8ff).multiplyScalar(0.9), toneMapped: false }));
  ringM.position.set(P.x, 0.05, P.z); stat.add(ringM);
  const stone = new THREE.MeshStandardMaterial({ color: 0xd8d8de, roughness: 0.35, metalness: 0.2 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.6, 0.6, 40), stone); basin.position.set(P.x, 0.3, P.z);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 3.2, 16), stone); pillar.position.set(P.x, 1.6, P.z);
  stat.add(basin, pillar);
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.25, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a7aa8, emissive: 0x0a4a7a, roughness: 0.05, metalness: 0.4 }));
  water.position.set(P.x, 0.62, P.z); scene.add(water);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8af0ff).multiplyScalar(2.5), toneMapped: false }));
  orb.position.set(P.x, 3.7, P.z); scene.add(orb);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2, r = 13.5 + (i % 2) * 2.5;
    const x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
    if (onCityRoad({ x, z }, 0.6)) { put(stat, 'bench', x, z, a + Math.PI, 4); continue; }
    const t = cloneProp(i % 3 ? 'nature:tree_simple_dark' : 'nature:tree_pineTallA', 5 + (i % 3));
    t.position.set(x, 0, z); stat.add(t);
    put(stat, 'bush', x + 1.6, z + 0.8, i, 4.2);
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; put(stat, 'bench', P.x + Math.sin(a) * 7.8, P.z + Math.cos(a) * 7.8, a + Math.PI, 4.5); }

  // ── 가로등 · 신호등 · 소화전 · 쓰레기통 · 세워 둔 차 ──
  const side = CITY.half + 1.4;
  for (const ax of CITY.avenues) for (let z = B.minZ + 6; z < B.maxZ; z += 13) {
    if (nearPlaza(ax, z, CITY.plazaR + 3) || CITY.streets.some((s) => Math.abs(s - z) < 5)) continue;
    for (const sd of [-1, 1]) { put(stat, 'streetlight', ax + sd * side, z, sd > 0 ? Math.PI : 0, 4.6); lights.push([ax + sd * (side - 1), z]); }
    if (rnd() < 0.5) put(stat, 'firehydrant', ax + side, z + 3, 0, 4);
  }
  for (const sz of CITY.streets) for (let x = B.minX + 8; x < B.maxX; x += 13) {
    if (nearPlaza(x, sz, CITY.plazaR + 3) || CITY.avenues.some((a) => Math.abs(a - x) < 5)) continue;
    for (const sd of [-1, 1]) { put(stat, 'streetlight', x, sz + sd * side, sd > 0 ? -Math.PI / 2 : Math.PI / 2, 4.6); lights.push([x, sz + sd * (side - 1)]); }
    if (rnd() < 0.4) put(stat, 'trash_A', x + 3, sz + side, 0, 4);
  }
  for (const ax of CITY.avenues) for (const sz of CITY.streets) {
    if (nearPlaza(ax, sz, CITY.plazaR + 2)) continue;
    put(stat, 'trafficlight_B', ax + side, sz + side, Math.PI, 4.4);
    put(stat, 'trafficlight_B', ax - side, sz - side, 0, 4.4);
  }
  const parked = ['car_sedan', 'car_hatchback', 'car_stationwagon', 'car_taxi'];
  for (let i = 0; i < 22; i++) {
    const onAve = i % 2 === 0, base = onAve ? CITY.avenues[i % 3] : CITY.streets[i % 3];
    const along = (onAve ? B.minZ + 4 : B.minX + 4) + rnd() * (onAve ? B.maxZ - B.minZ - 8 : B.maxX - B.minX - 8);
    const x = onAve ? base + (i % 4 < 2 ? 2.6 : -2.6) : along, z = onAve ? along : base + (i % 4 < 2 ? 2.6 : -2.6);
    if (nearPlaza(x, z, CITY.plazaR + 4) || (onAve ? CITY.streets.some((s) => Math.abs(s - z) < 7) : CITY.avenues.some((a) => Math.abs(a - x) < 7))) continue;
    put(stat, parked[i % parked.length], x, z, onAve ? 0 : Math.PI / 2, 4);
  }
  put(stat, 'watertower', CX + 40, 84, 0, 9);
  put(stat, 'dumpster', CX - 34, 12, 0.3, 4); put(stat, 'dumpster', CX + 34, 80, 1.2, 4);

  // ── 상점 노점: 계산대 + 차양 + 네온 간판 ──
  for (const sp of CITY_SHOPS) {
    const col = new THREE.Color(sp.color);
    const dx = sp.pos.x - P.x, dz = sp.pos.z - P.z, ry = Math.atan2(dx, dz);
    const back = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).multiplyScalar(1.6);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 0.9), new THREE.MeshStandardMaterial({ color: 0x30343e, roughness: 0.4, metalness: 0.5 }));
    counter.position.set(sp.pos.x + back.x * 0.55, 0.52, sp.pos.z + back.z * 0.55); counter.rotation.y = ry; stat.add(counter);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.08, 0.92), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2), toneMapped: false }));
    strip.position.set(counter.position.x, 1.07, counter.position.z); strip.rotation.y = ry; stat.add(strip);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4, 0.12, 2.6), new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.55), roughness: 0.5 }));
    roof.position.set(sp.pos.x + back.x, 2.9, sp.pos.z + back.z); roof.rotation.y = ry; stat.add(roof);
    for (const s of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 8), new THREE.MeshStandardMaterial({ color: 0xb0b4bc, metalness: 0.8, roughness: 0.3 }));
      const side2 = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry)).multiplyScalar(1.85 * s);
      pole.position.set(sp.pos.x + back.x * 0.2 + side2.x, 1.45, sp.pos.z + back.z * 0.2 + side2.z); stat.add(pole);
    }
    const sign = label(sp.label, null, sp.color, 1.05);
    sign.position.set(sp.pos.x + back.x, 3.7, sp.pos.z + back.z);
    sign.userData.townSign = true;
    scene.add(sign);
    lights.push([sp.pos.x + back.x, sp.pos.z + back.z]);
  }
  const welcome = label('루멘 시티', '안전 지대 · 웨이포인트', '#8af0ff', 1.1);
  welcome.position.set(P.x, 6, P.z); welcome.userData.townSign = true; scene.add(welcome);

  // ── 달리는 차: 바깥 대로와 남·북 거리만 (광장 쪽 길은 보행자 구역) ──
  const cars: Car[] = [];
  const kinds = ['car_taxi', 'car_sedan', 'car_police', 'car_hatchback', 'car_stationwagon', 'car_taxi'];
  const lanes: [Car['axis'], number, 1 | -1][] = [
    ['z', CITY.avenues[0] + 1.75, 1], ['z', CITY.avenues[0] - 1.75, -1], ['z', CITY.avenues[2] + 1.75, 1], ['z', CITY.avenues[2] - 1.75, -1],
    ['x', CITY.streets[0] - 1.75, 1], ['x', CITY.streets[0] + 1.75, -1], ['x', CITY.streets[2] - 1.75, 1], ['x', CITY.streets[2] + 1.75, -1],
  ];
  lanes.forEach(([axis, lane, dir], i) => {
    for (let k = 0; k < 2; k++) {
      const o = piece('city', kinds[(i + k * 3) % kinds.length]);
      if (!o) continue;
      o.scale.setScalar(4);
      o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; });
      scene.add(o);
      const span = axis === 'z' ? [B.minZ - 8, B.maxZ + 8] : [B.minX - 8, B.maxX + 8];
      cars.push({ obj: o, axis, lane, dir, speed: 7 + rnd() * 4, cur: 0, pos: span[0] + ((k * 0.5 + rnd() * 0.3) % 1) * (span[1] - span[0]) });
    }
  });
  return { stat, tall, lights, cars, orb };
}

// 차 움직이기: 앞에 사람이 있으면 멈추고, 길 끝에 가면 반대쪽 끝에서 다시 나타난다
export function driveCars(cars: Car[], dt: number, hero: THREE.Vector3) {
  const B = MAPS.city.bounds;
  for (const c of cars) {
    const span = c.axis === 'z' ? [B.minZ - 8, B.maxZ + 8] : [B.minX - 8, B.maxX + 8];
    const ahead = c.pos + c.dir * 4.5;
    const hx = c.axis === 'z' ? hero.x : hero.z, ha = c.axis === 'z' ? hero.z : hero.x;
    const blocked = Math.abs(hx - c.lane) < 2 && (ha - c.pos) * c.dir > 0 && Math.abs(ha - ahead) < 3.5;
    const others = cars.some((o) => o !== c && o.axis === c.axis && o.lane === c.lane && (o.pos - c.pos) * c.dir > 0 && Math.abs(o.pos - c.pos) < 7);
    const want = blocked || others ? 0 : c.speed;
    c.cur += (want - c.cur) * Math.min(1, dt * (want < c.cur ? 5 : 1.2));
    c.pos += c.cur * c.dir * dt;
    if (c.dir > 0 && c.pos > span[1]) c.pos = span[0];
    if (c.dir < 0 && c.pos < span[0]) c.pos = span[1];
    if (c.axis === 'z') { c.obj.position.set(c.lane, 0, c.pos); c.obj.rotation.y = c.dir > 0 ? 0 : Math.PI; }
    else { c.obj.position.set(c.pos, 0, c.lane); c.obj.rotation.y = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  }
}

// 도시 바닥: 보도 블록 회색 + 공원 잔디 + 맵 밖 어두운 아스팔트 (언덕 대신 건물로 막는다)
export function cityGround() {
  const B = MAPS.city.bounds, P = MAPS.city.town.plaza, pad = 30;
  const w = B.maxX - B.minX + pad * 2, d = B.maxZ - B.minZ + pad * 2;
  const geo = new THREE.PlaneGeometry(w, d, Math.round(w / 1.5), Math.round(d / 1.5)).rotateX(-Math.PI / 2);
  geo.translate((B.minX + B.maxX) / 2, 0, (B.minZ + B.maxZ) / 2);
  const pos = geo.attributes.position, cols: number[] = [], c = new THREE.Color(), rnd = seeded(77);
  const pave = new THREE.Color(0x6e7078), pave2 = new THREE.Color(0x80828a), grass = new THREE.Color(0x3e5a32), asphalt = new THREE.Color(0x2c2e34);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const tile = (Math.floor(x / 3) + Math.floor(z / 3)) % 2 === 0;
    c.copy(tile ? pave : pave2);
    const pr = Math.hypot(x - P.x, z - P.z);
    if (pr > CITY.plazaR + 0.5 && pr < 19 && !onCityRoad({ x, z }, 0.8)) c.lerp(grass, 0.85);
    if (onCityRoad({ x, z })) c.copy(asphalt);
    if (x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ) c.copy(asphalt).multiplyScalar(0.8);
    c.multiplyScalar(0.94 + rnd() * 0.08);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  m.position.y = -0.02;
  m.receiveShadow = true;
  return m;
}
