import * as THREE from 'three';
import { GRAVE_TORCHES, MAPS, SPOTS } from '../core/world';
import { seeded } from '../core/rng';
import type { Vec } from '../core/types';
import { TEX } from './vfx';

// 잿빛 묘지: 어둡고 낡은 고딕풍 연출
//  · 갈라진 석판 바닥 (흙 위에 군데군데 깔림, 요철 조명)
//  · 돌기둥 화로 횃불 (불꽃·불씨, 조명은 가까운 것부터 몇 개만 실제로 켬)
//  · 낮게 깔리는 바닥 안개 (움직이는 노이즈)
//  · 핏자국 · 살점/뼛조각 · 피 방울 (사망 연출)

export const LOW_END = typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || innerWidth < 900);

// ───── 석판 질감 (색 + 요철) ─────
export function flagstone(size = 1024) {
  const col = document.createElement('canvas'), bump = document.createElement('canvas');
  col.width = col.height = bump.width = bump.height = size;
  const c = col.getContext('2d')!, b = bump.getContext('2d')!, rnd = seeded(66);
  c.fillStyle = '#3a332c'; c.fillRect(0, 0, size, size);  // 틈새(흙)
  b.fillStyle = '#202020'; b.fillRect(0, 0, size, size);
  const rows = 7, rh = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 120;
    while (x < size) {
      const w = 90 + rnd() * 120, y = r * rh;
      // 모서리를 조금씩 흔든 다각형 (닳은 돌)
      const pad = 4 + rnd() * 3, j = () => (rnd() - 0.5) * 9;
      const pts: [number, number][] = [[x + pad + j(), y + pad + j()], [x + w * 0.5 + j(), y + pad * 0.6 + j()], [x + w - pad + j(), y + pad + j()],
        [x + w - pad * 0.6 + j(), y + rh * 0.5 + j()], [x + w - pad + j(), y + rh - pad + j()], [x + w * 0.5 + j(), y + rh - pad * 0.6 + j()],
        [x + pad + j(), y + rh - pad + j()], [x + pad * 0.6 + j(), y + rh * 0.5 + j()]];
      for (const dx of [0, size, -size]) for (const dy of [0, size, -size]) {
        if (dx && (x + w < size - 10 && x > 10)) continue;
        if (dy) continue;
        const path = () => { c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px + dx, py + dy) : c.moveTo(px + dx, py + dy))); c.closePath(); };
        const v = 92 + rnd() * 46, warm = rnd() * 10;
        path(); c.fillStyle = `rgb(${v + warm},${v + warm * 0.6},${v - 6})`; c.fill();
        // 빛 받는 위 모서리 · 그늘진 아래 모서리
        c.save(); path(); c.clip();
        const g = c.createLinearGradient(x + dx, y, x + dx + w * 0.3, y + rh);
        g.addColorStop(0, 'rgba(255,240,220,0.16)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
        c.fillStyle = g; c.fillRect(x + dx, y, w, rh);
        // 얼룩 · 이끼
        for (let k = 0; k < 14; k++) { const s2 = 4 + rnd() * 16, a = rnd() * 0.12; c.fillStyle = rnd() < 0.2 ? `rgba(60,70,40,${a * 1.5})` : `rgba(0,0,0,${a})`; c.beginPath(); c.arc(x + dx + rnd() * w, y + rnd() * rh, s2, 0, 7); c.fill(); }
        // 금
        if (rnd() < 0.55) {
          c.strokeStyle = 'rgba(20,16,12,0.8)'; c.lineWidth = 1.2 + rnd();
          let cx = x + dx + rnd() * w, cy = y + rnd() * rh; c.beginPath(); c.moveTo(cx, cy);
          for (let k = 0; k < 5; k++) { cx += (rnd() - 0.5) * 40; cy += (rnd() - 0.5) * 30; c.lineTo(cx, cy); }
          c.stroke();
        }
        c.restore();
        b.beginPath(); pts.forEach(([px, py], i) => (i ? b.lineTo(px + dx, py + dy) : b.moveTo(px + dx, py + dy))); b.closePath();
        const bv = 170 + rnd() * 60; b.fillStyle = `rgb(${bv},${bv},${bv})`; b.fill();
      }
      x += w;
    }
  }
  // 전체에 고운 알갱이
  for (let i = 0; i < 9000; i++) { const v = rnd() * 255; c.fillStyle = `rgba(${v},${v * 0.95},${v * 0.9},0.06)`; c.fillRect(rnd() * size, rnd() * size, 2, 2); }
  const map = new THREE.CanvasTexture(col), bm = new THREE.CanvasTexture(bump);
  for (const t of [map, bm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump: bm };
}

// 흙 위에 석판이 군데군데 (길·종탑·무덤 입구 주변은 빽빽하게). 정점 알파로 가장자리를 흐린다
export function graveFloor() {
  const V = MAPS.vale.bounds, z0 = -26, z1 = V.minZ;
  const w = V.maxX - V.minX, d = z0 - z1;
  const geo = new THREE.PlaneGeometry(w, d, Math.round(w / 1.2), Math.round(d / 1.2)).rotateX(-Math.PI / 2);
  geo.translate((V.minX + V.maxX) / 2, 0, (z0 + z1) / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv, cols: number[] = [];
  const n2 = (x: number, z: number) => Math.sin(x * 0.13 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.11 - x * 0.05) * 0.5 + 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    uv.setXY(i, x / 9, z / 9); // 9m마다 반복
    const path = Math.max(0, 1 - Math.abs(x - MAPS.vale.pathX(z)) / 7);
    const bell = Math.max(0, 1 - Math.hypot(x - SPOTS.bell.x, z - SPOTS.bell.z) / 11);
    const crypt = Math.max(0, Math.min(1, (-72 - z) / 6));
    let a = THREE.MathUtils.smoothstep(n2(x, z) + n2(x * 2.3, z * 2.1) * 0.35, 0.62, 0.85);
    a = Math.max(a, path * 0.95, bell, crypt);
    a *= THREE.MathUtils.smoothstep(z0 - z, 0, 5);  // 숲 쪽 가장자리
    const tone = 0.75 + n2(x * 3, z * 3) * 0.3;
    cols.push(tone, tone * 0.97, tone * 0.93, a);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 4));
  const { map, bump } = flagstone(LOW_END ? 512 : 1024);
  const mat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, vertexColors: true, transparent: true, roughness: 0.92, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.025; m.receiveShadow = true; m.renderOrder = -1;
  return m;
}

// ───── 횃불: 화로 + 불꽃 스프라이트 ─────
export function graveTorches(scene: THREE.Scene) {
  const flames: THREE.Sprite[] = [];
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.7, roughness: 0.5 });
  const coal = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a20).multiplyScalar(1.6), toneMapped: false });
  const bowls = new THREE.Group();
  for (const t of GRAVE_TORCHES) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.3, 10, 1, true), iron);
    bowl.position.set(t.x, 2.25, t.z); bowls.add(bowl);
    const ember = new THREE.Mesh(new THREE.CircleGeometry(0.36, 10).rotateX(-Math.PI / 2), coal);
    ember.position.set(t.x, 2.32, t.z); bowls.add(ember);
    for (let k = 0; k < 2; k++) {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(k ? 0xffd070 : 0xff7a2a).multiplyScalar(k ? 2.6 : 2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      f.position.set(t.x, 2.7 + k * 0.15, t.z); f.scale.setScalar(k ? 0.8 : 1.5);
      f.userData.k = k; f.userData.seed = t.x * 3.1 + t.z;
      scene.add(f); flames.push(f);
    }
  }
  return { bowls, flames, lights: GRAVE_TORCHES.map((t) => new THREE.Vector3(t.x, 3, t.z)) };
}
export function flickerFlames(flames: THREE.Sprite[], t: number, near: THREE.Vector3) {
  for (const f of flames) {
    if (Math.abs(f.position.x - near.x) > 30 || Math.abs(f.position.z - near.z) > 26) continue;
    const s = f.userData.seed, k = f.userData.k;
    const fl = 0.85 + Math.sin(t * 11 + s) * 0.08 + Math.sin(t * 23 + s * 2) * 0.06;
    f.scale.set((k ? 0.75 : 1.45) * fl, (k ? 0.95 : 1.7) * fl, 1);
    f.position.y = (k ? 2.85 : 2.75) + Math.sin(t * 7 + s) * 0.04;
  }
}

// ───── 바닥 안개: 주인공을 따라다니는 두 겹의 노이즈 판 ─────
export class GroundFog {
  readonly group = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  amount = 0;
  constructor(scene: THREE.Scene) {
    const layers = LOW_END ? [[0.35, 0.09, 0.7]] : [[0.3, 0.07, 0.8], [0.9, 0.11, 0.5]];
    for (const [y, sc, op] of layers) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false,
        uniforms: { time: { value: 0 }, color: { value: new THREE.Color(0x9a9088) }, op: { value: op }, sc: { value: sc }, amount: { value: 0 }, center: { value: new THREE.Vector2() } },
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `
          uniform float time, op, sc, amount; uniform vec3 color; uniform vec2 center; varying vec3 vW;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
          void main(){
            vec2 p = vW.xz * sc;
            float f = fbm(p + vec2(time * 0.05, time * 0.025)) * 0.65 + fbm(p * 1.7 - vec2(time * 0.04, -time * 0.03)) * 0.35;
            float a = smoothstep(0.38, 0.78, f) * op * amount;
            float edge = 1.0 - smoothstep(16.0, 26.0, length(vW.xz - center));
            gl_FragColor = vec4(color, a * edge);
          }`,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), mat);
      m.position.y = y; m.renderOrder = 5; m.frustumCulled = false;
      this.group.add(m); this.mats.push(mat);
    }
    scene.add(this.group);
  }
  update(t: number, at: THREE.Vector3, target: number, dt: number) {
    this.amount += (target - this.amount) * Math.min(1, dt * 0.8);
    this.group.visible = this.amount > 0.01;
    this.group.position.set(at.x, 0, at.z);
    for (const m of this.mats) { m.uniforms.time.value = t; m.uniforms.amount.value = this.amount; m.uniforms.center.value.set(at.x, at.z); }
  }
}

// ───── 핏자국 · 살점 · 피 방울 ─────
function splatTex() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S * 2;
  const x = cv.getContext('2d')!, rnd = seeded(13);
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * S, oy = Math.floor(k / 2) * S, cx = ox + S / 2, cy = oy + S / 2;
    const blob = (bx: number, by: number, r: number) => { const g = x.createRadialGradient(bx, by, 0, bx, by, r); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(bx, by, r, 0, 7); x.fill(); };
    blob(cx, cy, 34 + rnd() * 20);
    for (let i = 0; i < 9; i++) blob(cx + (rnd() - 0.5) * 70, cy + (rnd() - 0.5) * 70, 10 + rnd() * 22);
    // 튄 자국: 한쪽으로 길게
    const dir = rnd() * Math.PI * 2;
    for (let i = 0; i < 16; i++) { const d = 40 + rnd() * 80, a = dir + (rnd() - 0.5) * 1.2; blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 + rnd() * 7 * (1 - d / 130)); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Gib { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; life: number; rest: boolean }
interface Drop { p: THREE.Vector3; v: THREE.Vector3; big: number; col: number }

export class Gore {
  private tex = splatTex();
  private decals: { m: THREE.Mesh; life: number; grow: number; target: number }[] = [];
  private gibs: Gib[] = [];
  private drops: Drop[] = [];
  private gibGeo = [new THREE.DodecahedronGeometry(0.12, 0), new THREE.BoxGeometry(0.22, 0.1, 0.12), new THREE.CylinderGeometry(0.03, 0.04, 0.38, 5)];
  private flesh = new THREE.MeshStandardMaterial({ color: 0x5a0c0a, roughness: 0.35, metalness: 0.1 });
  private bone = new THREE.MeshStandardMaterial({ color: 0xcfc4ae, roughness: 0.8 });
  private maxDecals = LOW_END ? 40 : 110;
  constructor(private scene: THREE.Scene) {}

  // 바닥에 핏자국 하나 (col: 피 색)
  splat(x: number, z: number, r: number, col = 0x5a0806, grow = 0.25) {
    if (this.decals.length >= this.maxDecals) { const o = this.decals.shift()!; this.scene.remove(o.m); o.m.geometry.dispose(); (o.m.material as THREE.Material).dispose(); }
    const k = Math.floor(Math.random() * 4), g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + (k % 2)) / 2, (uv.getY(i) + (k < 2 ? 1 : 0)) / 2);
    const mat = new THREE.MeshStandardMaterial({ map: this.tex, color: col, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -4 });
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, 0.04 + this.decals.length * 0.0004, z); m.rotation.y = Math.random() * Math.PI * 2;
    m.scale.setScalar(grow > 0 ? 0.01 : r * 2); m.renderOrder = 1;
    this.scene.add(m);
    this.decals.push({ m, life: 45, grow, target: r * 2 });
  }

  // 맞을 때 튀는 피
  hit(pos: Vec, from: Vec, undead: boolean) {
    const dir = new THREE.Vector3(pos.x - from.x, 0, pos.z - from.z).normalize();
    for (let i = 0; i < (undead ? 2 : 4); i++) {
      const v = dir.clone().multiplyScalar(2 + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 2, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 2));
      this.drops.push({ p: new THREE.Vector3(pos.x, 1.1, pos.z), v, big: 0.15 + Math.random() * 0.2, col: undead ? 0x2a1a10 : 0x5a0806 });
    }
  }

  // 쓰러질 때: 피 웅덩이 + 피 방울 + 살점(언데드는 뼛조각). shatter면 크게 터진다
  death(pos: Vec, from: Vec, undead: boolean, size: number, shatter: boolean) {
    const dir = new THREE.Vector3(pos.x - from.x, 0, pos.z - from.z).normalize();
    const col = undead ? 0x2a1a10 : 0x5a0806;
    this.splat(pos.x + dir.x * 0.4, pos.z + dir.z * 0.4, (undead ? 0.7 : 1.1) * size, col, 0.5);
    const nDrop = (shatter ? 18 : 9) * (LOW_END ? 0.5 : 1);
    for (let i = 0; i < nDrop; i++) {
      const v = dir.clone().multiplyScalar(2 + Math.random() * 5).add(new THREE.Vector3((Math.random() - 0.5) * 4, 2.5 + Math.random() * 3.5, (Math.random() - 0.5) * 4));
      this.drops.push({ p: new THREE.Vector3(pos.x, 1, pos.z), v, big: 0.2 + Math.random() * 0.35, col });
    }
    const nGib = Math.round((shatter ? 12 : undead ? 5 : 3) * size * (LOW_END ? 0.5 : 1));
    for (let i = 0; i < nGib; i++) {
      const useBone = undead || Math.random() < 0.25;
      const m = new THREE.Mesh(this.gibGeo[useBone ? 2 - (i % 2) * 2 : i % 2], useBone ? this.bone : this.flesh);
      m.position.set(pos.x, 1 + Math.random() * 0.6, pos.z); m.castShadow = !LOW_END;
      m.scale.setScalar(0.8 + Math.random() * 0.7 * size);
      const v = dir.clone().multiplyScalar(1.5 + Math.random() * 4).add(new THREE.Vector3((Math.random() - 0.5) * 5, 3 + Math.random() * 4, (Math.random() - 0.5) * 5));
      this.scene.add(m);
      this.gibs.push({ m, v, spin: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12), life: 14 + Math.random() * 6, rest: false });
    }
  }

  update(dt: number, emit: (p: THREE.Vector3, col: number, size: number) => void) {
    // 핏자국: 퍼지며 나타나고 오래 지나면 옅어진다
    this.decals = this.decals.filter((d) => {
      d.life -= dt;
      const s = d.m.scale.x; if (d.grow > 0 && s < d.target) d.m.scale.setScalar(Math.min(d.target, s + (d.target / d.grow) * dt));
      const mt = d.m.material as THREE.MeshStandardMaterial; mt.opacity = Math.min(0.92, d.life / 6);
      if (d.life <= 0) { this.scene.remove(d.m); d.m.geometry.dispose(); mt.dispose(); return false; }
      return true;
    });
    // 피 방울: 포물선으로 날아가 땅에 닿으면 핏자국
    this.drops = this.drops.filter((d) => {
      d.v.y -= 16 * dt; d.p.addScaledVector(d.v, dt);
      if (Math.random() < 0.25) emit(d.p, d.col, d.big);
      if (d.p.y <= 0.05) { this.splat(d.p.x, d.p.z, d.big * (0.9 + Math.random()), d.col, 0.12); return false; }
      return true;
    });
    // 살점·뼛조각: 튀고 굴러서 멈춘 뒤 잠시 남는다
    this.gibs = this.gibs.filter((g) => {
      g.life -= dt;
      if (!g.rest) {
        g.v.y -= 18 * dt; g.m.position.addScaledVector(g.v, dt);
        g.m.rotation.x += g.spin.x * dt; g.m.rotation.y += g.spin.y * dt; g.m.rotation.z += g.spin.z * dt;
        if (g.m.position.y < 0.06) {
          g.m.position.y = 0.06; g.v.y *= -0.35; g.v.x *= 0.55; g.v.z *= 0.55; g.spin.multiplyScalar(0.5);
          if (Math.abs(g.v.y) < 0.6) { g.rest = true; if (g.m.material === this.flesh && Math.random() < 0.5) this.splat(g.m.position.x, g.m.position.z, 0.22, 0x4a0605, 0.3); }
        }
      }
      if (g.life < 1.5) g.m.position.y -= dt * 0.12; // 땅으로 가라앉으며 사라짐
      if (g.life <= 0) { this.scene.remove(g.m); return false; }
      return true;
    });
  }
}
