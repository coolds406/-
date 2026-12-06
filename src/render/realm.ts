import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../core/rng';
import { ABYSS_GATES, LAVA_POOLS } from '../core/world';
import { CELL, GRID, cellCenter, type Floor } from '../core/dungeon';
import { flagstone, LOW_END } from './grave';
import { TEX } from './vfx';

// 잿불 황무지의 용암 · 심연의 문 · 심연(무작위 던전) 렌더링
// 텍스처는 모두 코드로 그린다 (색 + 요철 + 거칠기). 외부 이미지 파일 없음.

// ───── 돌벽 (엇갈린 큰 돌, 회반죽, 그을음·이끼) ─────
export function stoneWall(size = 512) {
  const col = document.createElement('canvas'), bump = document.createElement('canvas');
  col.width = col.height = bump.width = bump.height = size;
  const c = col.getContext('2d')!, b = bump.getContext('2d')!, rnd = seeded(31);
  c.fillStyle = '#2a2420'; c.fillRect(0, 0, size, size);
  b.fillStyle = '#1a1a1a'; b.fillRect(0, 0, size, size);
  const rows = 6, rh = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -size / 6 : 0;
    while (x < size) {
      const w = size / 4 + (rnd() - 0.5) * size / 8, y = r * rh, m = 3 + rnd() * 2;
      for (const dx of [0, size]) {
        const x0 = x + m - dx, y0 = y + m, ww = w - m * 2, hh = rh - m * 2;
        if (x0 + ww < 0 || x0 > size) continue;
        const v = 70 + rnd() * 40, warm = rnd() * 8;
        c.fillStyle = `rgb(${v + warm},${v + warm * 0.4},${v - 6})`;
        c.beginPath(); c.roundRect(x0, y0, ww, hh, 6); c.fill();
        // 빛 받는 윗면 · 그늘진 아랫면
        const g = c.createLinearGradient(0, y0, 0, y0 + hh);
        g.addColorStop(0, 'rgba(255,235,210,0.12)'); g.addColorStop(0.4, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
        c.fillStyle = g; c.beginPath(); c.roundRect(x0, y0, ww, hh, 6); c.fill();
        for (let k = 0; k < 10; k++) { c.fillStyle = `rgba(0,0,0,${rnd() * 0.15})`; c.beginPath(); c.arc(x0 + rnd() * ww, y0 + rnd() * hh, 3 + rnd() * 12, 0, 7); c.fill(); }
        if (rnd() < 0.4) { c.strokeStyle = 'rgba(15,10,8,0.7)'; c.lineWidth = 1.3; c.beginPath(); let cx = x0 + rnd() * ww, cy = y0; c.moveTo(cx, cy); for (let k = 0; k < 4; k++) { cx += (rnd() - 0.5) * 30; cy += hh / 4; c.lineTo(cx, cy); } c.stroke(); }
        const bv = 150 + rnd() * 70; b.fillStyle = `rgb(${bv},${bv},${bv})`; b.beginPath(); b.roundRect(x0, y0, ww, hh, 8); b.fill();
      }
      x += w;
    }
  }
  // 아래쪽 그을음 · 이끼
  const soot = c.createLinearGradient(0, 0, 0, size); soot.addColorStop(0, 'rgba(0,0,0,0.25)'); soot.addColorStop(0.5, 'rgba(0,0,0,0)'); soot.addColorStop(1, 'rgba(20,30,10,0.3)');
  c.fillStyle = soot; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) { const v = rnd() * 255; c.fillStyle = `rgba(${v},${v},${v},0.05)`; c.fillRect(rnd() * size, rnd() * size, 2, 2); }
  const map = new THREE.CanvasTexture(col), bm = new THREE.CanvasTexture(bump);
  for (const t of [map, bm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump: bm };
}

// ───── 용암: 흐르는 노이즈 셰이더 (식은 껍질은 검게, 갈라진 틈은 밝게) ─────
const LAVA_FRAG = `
  uniform float time; varying vec3 vW; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * n(p); p = p * 2.07 + 3.1; a *= 0.5; } return v; }
  void main(){
    vec2 p = vW.xz * 0.35;
    float f = fbm(p + vec2(time * 0.05, time * 0.03) + fbm(p * 1.5 - time * 0.04));
    float crust = smoothstep(0.42, 0.62, f);
    vec3 hot = mix(vec3(1.0, 0.85, 0.35), vec3(1.0, 0.35, 0.05), smoothstep(0.2, 0.5, f));
    vec3 c = mix(hot * 2.2, vec3(0.08, 0.04, 0.03), crust);
    float edge = smoothstep(1.0, 0.8, length(vUv - 0.5) * 2.0);
    c = mix(vec3(0.05, 0.03, 0.02), c, edge);
    gl_FragColor = vec4(c, 1.0);
  }`;
export function buildLava() {
  const group = new THREE.Group(), mats: THREE.ShaderMaterial[] = [];
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: LAVA_FRAG,
  });
  mats.push(mat);
  const crust = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.95 });
  const rnd = seeded(5);
  const geos: THREE.BufferGeometry[] = [], rims: THREE.BufferGeometry[] = [];
  for (const l of LAVA_POOLS) {
    // 가장자리를 흔든 원
    const g = new THREE.CircleGeometry(l.r, 28).rotateX(-Math.PI / 2), pos = g.attributes.position;
    const k = [rnd() * 6, rnd() * 6];
    for (let i = 1; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x), s = 1 + Math.sin(a * 3 + k[0]) * 0.12 + Math.sin(a * 5 + k[1]) * 0.07; pos.setXYZ(i, x * s, 0, z * s); }
    g.translate(l.x, 0.06, l.z); geos.push(g);
    const rim = new THREE.TorusGeometry(l.r * 1.02, 0.35, 5, 28).rotateX(Math.PI / 2);
    rim.scale(1, 0.5, 1); rim.translate(l.x, 0.08, l.z); rims.push(rim);
  }
  if (geos.length) {
    group.add(new THREE.Mesh(mergeGeometries(geos), mat));
    const r = new THREE.Mesh(mergeGeometries(rims), crust); r.receiveShadow = true; group.add(r);
  }
  // 가까운 용암만 실제 빛을 낸다 (조명 묶음을 빌려 쓴다)
  const glow = LAVA_POOLS.map((l) => new THREE.Vector3(l.x, 1.2, l.z));
  return { group, mats, glow };
}

// ───── 심연의 문: 돌 아치 + 소용돌이 ─────
export function buildAbyssGates() {
  const group = new THREE.Group(), mats: THREE.ShaderMaterial[] = [];
  const { map, bump } = stoneWall(256);
  map.repeat.set(1, 2); bump.repeat.set(1, 2);
  const stone = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2, roughness: 0.9 });
  const swirl = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float time; varying vec2 vUv;
      void main(){ vec2 d = vUv - 0.5; float r = length(d) * 2.0, a = atan(d.y, d.x);
        float s = sin(a * 3.0 + r * 9.0 - time * 3.0) * 0.5 + 0.5;
        vec3 c = mix(vec3(0.35, 0.1, 0.8), vec3(0.9, 0.6, 1.0), s * (1.0 - r));
        gl_FragColor = vec4(c * 1.6, smoothstep(1.0, 0.6, r) * (0.55 + s * 0.45)); }`,
  });
  mats.push(swirl);
  for (const g of ABYSS_GATES) {
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.6, 0.8), stone); p.position.set(g.x + s * 1.6, 1.8, g.z); p.castShadow = true; group.add(p); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 1), stone); top.position.set(g.x, 3.9, g.z); top.castShadow = true; group.add(top);
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 2), stone); step.position.set(g.x, 0.12, g.z); group.add(step);
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), swirl); sw.position.set(g.x, 1.95, g.z); group.add(sw);
  }
  return { group, mats, lights: ABYSS_GATES.map((g) => new THREE.Vector3(g.x, 2, g.z + 1.2)) };
}

// ───── 심연 (층마다 새로 짓는다) ─────
export class DungeonView {
  readonly group = new THREE.Group();
  flames: THREE.Sprite[] = [];
  torches: THREE.Vector3[] = [];
  private wallMat: THREE.MeshStandardMaterial;
  private floorMat: THREE.MeshStandardMaterial;
  private stairsMat: THREE.ShaderMaterial;
  private cut = { hero: { value: new THREE.Vector3() } };
  constructor(scene: THREE.Scene) {
    const w = stoneWall(LOW_END ? 256 : 512), f = flagstone(LOW_END ? 512 : 1024);
    w.map.repeat.set(1, 1.5); w.bump.repeat.set(1, 1.5);
    this.wallMat = new THREE.MeshStandardMaterial({ map: w.map, bumpMap: w.bump, bumpScale: 3, roughness: 0.92, color: 0xb8aca0 });
    // 주인공 앞(카메라 쪽) 벽은 체크무늬로 뚫어서 안이 보이게
    this.wallMat.onBeforeCompile = (sh) => {
      sh.uniforms.hero = this.cut.hero;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec3 hero;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { vec2 d = vWp.xz - hero.xz; float front = step(0.3, d.y) * (1.0 - smoothstep(5.0, 8.0, d.y)) * (1.0 - smoothstep(2.5, 4.0, abs(d.x)));
          float dither = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0);
          if (front > 0.5 && vWp.y > 0.5 && dither > 0.5) discard; }`);
    };
    f.map.repeat.set(GRID * CELL / 9, GRID * CELL / 9); f.bump.repeat.copy(f.map.repeat);
    this.floorMat = new THREE.MeshStandardMaterial({ map: f.map, bumpMap: f.bump, bumpScale: 2.4, roughness: 0.85, color: 0x9a948e });
    this.stairsMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float time; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; float p = 0.6 + 0.4 * sin(time * 2.5 - r * 6.0); gl_FragColor = vec4(vec3(1.0, 0.75, 0.3) * p, smoothstep(1.0, 0.3, r) * 0.7); }',
    });
    scene.add(this.group);
    this.group.visible = false;
  }

  build(f: Floor) {
    // 앞 층 정리
    for (const o of [...this.group.children]) { this.group.remove(o); (o as THREE.Mesh).geometry?.dispose(); if ((o as THREE.Sprite).isSprite) ((o as THREE.Sprite).material as THREE.Material).dispose(); }
    this.flames = []; this.torches = [];
    const solid = (x: number, y: number) => x < 0 || y < 0 || x >= GRID || y >= GRID || f.solid[y * GRID + x] === 1;
    // 바닥: 한 장
    const o = cellCenter(0, 0), span = GRID * CELL;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2), this.floorMat);
    floor.position.set(o.x - CELL / 2 + span / 2, 0, o.z - CELL / 2 + span / 2); floor.receiveShadow = true;
    this.group.add(floor);
    // 벽: 바닥에 닿은 벽 칸만 상자로 세워 한 덩어리로 합친다. 높이를 조금씩 달리해 손으로 쌓은 느낌
    const rnd = seeded(f.seed), boxes: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      if (!solid(x, y)) continue;
      const edge = !solid(x + 1, y) || !solid(x - 1, y) || !solid(x, y + 1) || !solid(x, y - 1);
      const p = cellCenter(x, y);
      if (edge) {
        const h = 3 + rnd() * 0.5;
        boxes.push(new THREE.BoxGeometry(CELL, h, CELL).translate(p.x, h / 2, p.z));
        // 횃불: 바닥 쪽을 향한 벽면에 가끔
        if (rnd() < 0.05) {
          const dir = !solid(x, y + 1) ? [0, 1] : !solid(x, y - 1) ? [0, -1] : !solid(x + 1, y) ? [1, 0] : [-1, 0];
          const tp = new THREE.Vector3(p.x + dir[0] * (CELL / 2 + 0.25), 2.2, p.z + dir[1] * (CELL / 2 + 0.25));
          if (!this.torches.some((t) => t.distanceTo(tp) < 7)) this.torches.push(tp);
        }
      } else caps.push(new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2).translate(p.x, 3.2, p.z));
    }
    const walls = new THREE.Mesh(mergeGeometries(boxes), this.wallMat);
    walls.castShadow = !LOW_END; walls.receiveShadow = true;
    this.group.add(walls);
    if (caps.length) this.group.add(new THREE.Mesh(mergeGeometries(caps), new THREE.MeshBasicMaterial({ color: 0x050405 })));
    // 횃불: 쇠받침 + 불꽃
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.7, roughness: 0.5 });
    const holders: THREE.BufferGeometry[] = [];
    for (const t of this.torches) {
      holders.push(new THREE.CylinderGeometry(0.08, 0.05, 0.6, 6).translate(t.x, t.y - 0.25, t.z));
      for (let k = 0; k < 2; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(k ? 0xffd070 : 0xff7a2a).multiplyScalar(k ? 2.6 : 2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
        s.position.set(t.x, t.y + 0.2 + k * 0.1, t.z); s.scale.setScalar(k ? 0.6 : 1.1);
        s.userData.k = k; s.userData.seed = t.x * 3.1 + t.z;
        this.group.add(s); this.flames.push(s);
      }
    }
    if (holders.length) this.group.add(new THREE.Mesh(mergeGeometries(holders), iron));
    // 내려가는 계단: 바닥의 어두운 구멍 + 계단 + 금빛 표시
    const st = f.stairs;
    const hole = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 2.6), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    hole.position.set(st.x, 0.02, st.z); this.group.add(hole);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 0.55), this.wallMat);
      s.position.set(st.x, 0.04 - i * 0.12, st.z - 0.9 + i * 0.6); this.group.add(s);
    }
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), this.stairsMat);
    mark.position.set(st.x, 0.08, st.z); this.group.add(mark);
    this.torches.push(new THREE.Vector3(st.x, 1.6, st.z));
    this.group.visible = true;
  }

  update(t: number, hero: THREE.Vector3) {
    this.cut.hero.value.copy(hero);
    this.stairsMat.uniforms.time.value = t;
    for (const fl of this.flames) {
      const s = fl.userData.seed, k = fl.userData.k, v = 0.85 + Math.sin(t * 11 + s) * 0.08 + Math.sin(t * 23 + s * 2) * 0.06;
      fl.scale.set((k ? 0.55 : 1.05) * v, (k ? 0.75 : 1.3) * v, 1);
    }
  }
}
