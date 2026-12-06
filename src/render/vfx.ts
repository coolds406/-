import * as THREE from 'three';
import type { Vec } from '../core/types';

// ───────── 스킬 이펙트 ─────────
// 파티클은 큰 묶음 두 개(빛나는 것 · 연기)로 한 번에 그려서 모바일에서도 가볍게 유지한다.

const ADD = THREE.AdditiveBlending;

function canvasTex(size: number, draw: (x: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const TEX = {
  glow: canvasTex(64, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.75)'); g.addColorStop(0.6, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  }),
  smoke: canvasTex(64, (x, s) => {
    for (let i = 0; i < 6; i++) {
      const cx = s / 2 + (Math.random() - 0.5) * s * 0.3, cy = s / 2 + (Math.random() - 0.5) * s * 0.3;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, s * 0.35);
      g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }
  }),
  ring: canvasTex(256, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,.25)'); g.addColorStop(0.9, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  }),
  disc: canvasTex(128, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  }),
  // 마법진 (웨이포인트 · 유성 경고 · 포탈)
  rune: canvasTex(512, (x, s) => {
    const c = s / 2;
    x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 10;
    const circle = (r: number, w: number) => { x.lineWidth = w; x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.stroke(); };
    circle(s * 0.47, 6); circle(s * 0.42, 2.5); circle(s * 0.25, 3);
    for (let k = 0; k < 2; k++) { // 육각별
      x.lineWidth = 3; x.beginPath();
      for (let i = 0; i <= 3; i++) { const a = k * Math.PI / 3 + (i * Math.PI * 2) / 3 - Math.PI / 2; const px = c + Math.cos(a) * s * 0.42, py = c + Math.sin(a) * s * 0.42; i ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.stroke();
    }
    x.font = `bold ${s * 0.045}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      x.save(); x.translate(c + Math.cos(a) * s * 0.445, c + Math.sin(a) * s * 0.445); x.rotate(a + Math.PI / 2); x.fillText(runes[i], 0, 0); x.restore();
    }
  }),
  // 땅이 갈라진 자국
  crack: canvasTex(256, (x, s) => {
    const c = s / 2;
    const g = x.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(40,20,10,.9)'); g.addColorStop(0.5, 'rgba(30,18,12,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.strokeStyle = 'rgba(10,6,4,.95)'; x.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      let a = (i / 11) * Math.PI * 2 + Math.random() * 0.3, r = s * 0.06, px = c, py = c;
      x.lineWidth = 5; x.beginPath(); x.moveTo(px, py);
      while (r < s * 0.48) { r += s * 0.05; a += (Math.random() - 0.5) * 0.5; px = c + Math.cos(a) * r; py = c + Math.sin(a) * r; x.lineTo(px, py); x.lineWidth *= 0.85; }
      x.stroke();
    }
  }),
  // 베기 궤적: 가로 = 호를 따라, 세로 = 바깥쪽일수록 밝게
  slash: canvasTex(128, (x, s) => {
    const g = x.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,.25)'); g.addColorStop(0.85, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    const h = x.createLinearGradient(0, 0, s, 0);
    h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(0.25, 'rgba(0,0,0,0)'); h.addColorStop(0.85, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = h; x.fillRect(0, 0, s, s);
  }),
  // 기둥 (가로는 고르게, 위로 갈수록 흐려짐)
  column: canvasTex(64, (x, s) => {
    const v = x.createLinearGradient(0, 0, 0, s);
    v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(0.7, 'rgba(255,255,255,.6)'); v.addColorStop(1, '#fff');
    x.fillStyle = v; x.fillRect(0, 0, s, s);
  }),
  // 띠 (가운데가 밝은 줄)
  beam: canvasTex(64, (x, s) => {
    const g = x.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    const v = x.createLinearGradient(0, 0, 0, s);
    v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.6, 'rgba(0,0,0,0)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = v; x.fillRect(0, 0, s, s);
  }),
};

// 부채꼴 띠 (UV: x = 호를 따라, y = 반지름 방향)
export function arcGeo(r0: number, r1: number, start: number, len: number, seg = 32) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = start + len * t;
    for (const [r, v] of [[r0, 0], [r1, 1]] as const) { pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); uv.push(t, v); }
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ───────── 파티클 묶음 ─────────
interface EmitOpts { color: THREE.ColorRepresentation; size: number; life: number; vel?: THREE.Vector3; grav?: number; drag?: number; grow?: number; alpha?: number }

class ParticlePool {
  readonly points: THREE.Points;
  private n: number;
  private pos: Float32Array; private col: Float32Array; private size: Float32Array;
  private vel: Float32Array; private life: Float32Array; private max: Float32Array;
  private s0: Float32Array; private grow: Float32Array; private grav: Float32Array; private drag: Float32Array; private a0: Float32Array;
  private next = 0;
  private uScale = { value: 400 };

  constructor(n: number, tex: THREE.Texture, blending: THREE.Blending) {
    this.n = n;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1);
    this.s0 = new Float32Array(n); this.grow = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.a0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uScale: this.uScale },
      vertexShader: `attribute float size; attribute vec4 col; varying vec4 vC; uniform float uScale;
        void main(){ vC = col; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vC;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb * t.rgb, vC.a * t.a); }`,
      transparent: true, depthWrite: false, blending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  emit(p: THREE.Vector3, o: EmitOpts) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    const c = new THREE.Color(o.color);
    this.pos.set([p.x, p.y, p.z], i * 3);
    const v = o.vel ?? new THREE.Vector3();
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set([c.r, c.g, c.b, o.alpha ?? 1], i * 4);
    this.a0[i] = o.alpha ?? 1;
    this.life[i] = this.max[i] = o.life;
    this.s0[i] = this.size[i] = o.size;
    this.grow[i] = o.grow ?? 0; this.grav[i] = o.grav ?? 0; this.drag[i] = o.drag ?? 0;
  }

  update(dt: number, scale: number) {
    this.uScale.value = scale;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { if (this.size[i]) this.size[i] = 0; continue; }
      const l = (this.life[i] -= dt), k = Math.max(0, l / this.max[i]);
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= d; this.vel[i * 3 + 2] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = l <= 0 ? 0 : this.s0[i] * (1 + this.grow[i] * (1 - k)) * (this.grow[i] ? 1 : 0.4 + 0.6 * k);
      this.col[i * 4 + 3] = this.a0[i] * Math.min(1, k * 2.2);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.col.needsUpdate = g.attributes.size.needsUpdate = true;
  }
}

// ───────── 이펙트 하나하나 ─────────
interface Effect { t: number; life: number; objs: THREE.Object3D[]; tick: (k: number, dt: number, e: Effect) => void }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const bright = (c: number, m = 1.6) => new THREE.Color(c).multiplyScalar(m);

export class Vfx {
  glow = new ParticlePool(2600, TEX.glow, ADD);
  smoke = new ParticlePool(500, TEX.smoke, THREE.NormalBlending);
  private list: Effect[] = [];
  shake = 0;
  heroPos = V();

  constructor(private scene: THREE.Scene) {
    scene.add(this.glow.points, this.smoke.points);
  }

  private mat(tex: THREE.Texture, color: number, opacity = 1, blending: THREE.Blending = ADD) {
    return new THREE.MeshBasicMaterial({ map: tex, color: bright(color), transparent: true, opacity, blending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  }
  private ground(tex: THREE.Texture, color: number, r: number, pos: Vec, y = 0.05, opacity = 1, blending: THREE.Blending = ADD) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), this.mat(tex, color, opacity, blending));
    m.position.set(pos.x, y, pos.z);
    m.renderOrder = 5;
    return m;
  }
  private pillar(color: number, r: number, h: number, pos: Vec) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 24, 1, true).translate(0, h / 2, 0), this.mat(TEX.column, color, 0.9));
    m.position.set(pos.x, 0, pos.z);
    return m;
  }
  private add(life: number, objs: THREE.Object3D[], tick: Effect['tick']) {
    objs.forEach((o) => this.scene.add(o));
    this.list.push({ t: 0, life, objs, tick });
  }

  // 원형으로 퍼지는 불꽃
  sparks(pos: Vec, color: number, n: number, speed: number, y = 1, up = 2, size = 0.35, life = 0.6, grav = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * rnd(0.3, 1);
      this.glow.emit(V(pos.x, y + rnd(-0.2, 0.3), pos.z), { color: bright(color, rnd(1.2, 2.2)), size: size * rnd(0.6, 1.3), life: life * rnd(0.6, 1.2), vel: V(Math.sin(a) * s, up * rnd(0.3, 1.5), Math.cos(a) * s), grav, drag: 1.5 });
    }
  }
  puff(pos: Vec, color: number, n: number, r: number, size = 1.6, life = 1.2, y = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r;
      this.smoke.emit(V(pos.x + Math.sin(a) * d, y + Math.random(), pos.z + Math.cos(a) * d), { color, size: size * rnd(0.7, 1.3), life: life * rnd(0.7, 1.2), vel: V(Math.sin(a) * 0.8, rnd(0.2, 0.8), Math.cos(a) * 0.8), grow: 1.2, drag: 1, alpha: 0.45 });
    }
  }

  // 퍼지는 충격파 고리 + 빛 원판
  shockwave(pos: Vec, color: number, r: number, life = 0.5, disc = true) {
    const ring = this.ground(TEX.ring, color, r, pos, 0.08);
    const objs: THREE.Object3D[] = [ring];
    const d = disc ? this.ground(TEX.disc, color, r * 0.9, pos, 0.06, 0.8) : null;
    if (d) objs.push(d);
    this.add(life, objs, (k) => {
      const e = 1 - Math.pow(1 - k, 3);
      ring.scale.setScalar(0.2 + e * 0.9); (ring.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      if (d) { d.scale.setScalar(0.4 + e * 0.6); (d.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k) * (1 - k); }
    });
  }

  flash(pos: Vec, color: number, r: number, y = 1, life = 0.25) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: bright(color, 2), blending: ADD, transparent: true, depthWrite: false, fog: false }));
    s.position.set(pos.x, y, pos.z);
    this.add(life, [s], (k) => { s.scale.setScalar(r * (0.6 + k * 0.8)); s.material.opacity = 1 - k; });
  }

  // ── 스킬별 ──
  slash(pos: Vec, color: number, r: number, angle: number, arc: number, hits = 1) {
    for (let h = 0; h < Math.min(hits, 5); h++) {
      const dir = h % 2 ? -1 : 1, len = Math.max(1.2, arc) * 1.15, start = angle - len / 2 + (h ? rnd(-0.3, 0.3) : 0);
      const geo = arcGeo(r * 0.35, r * 1.05, start, len, 28);
      const m = new THREE.Mesh(geo, this.mat(TEX.slash, color, 1));
      m.position.set(pos.x, 1.0 + h * 0.12, pos.z);
      m.rotation.z = h ? rnd(-0.25, 0.25) : 0;
      const delay = h * 0.08;
      this.add(0.26 + delay, [m], (k, _dt, e) => {
        const t = Math.max(0, e.t - delay) / 0.26;
        m.visible = e.t >= delay;
        m.scale.set(dir * (0.85 + t * 0.25), 1, 0.85 + t * 0.25);
        (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t * t);
        void k;
      });
      const mid = angle + (h ? rnd(-0.4, 0.4) : 0);
      const tip = { x: pos.x + Math.sin(mid) * r * 0.8, z: pos.z + Math.cos(mid) * r * 0.8 };
      setTimeout(() => this.sparks(tip, color, 6, 3, 1, 1.5, 0.25, 0.35), delay * 1000);
    }
  }

  nova(pos: Vec, color: number, r: number) {
    this.shockwave(pos, color, r * 1.1, 0.55);
    this.shockwave(pos, 0xffffff, r * 0.7, 0.35, false);
    const blade = new THREE.Mesh(arcGeo(r * 0.5, r * 1.05, 0, Math.PI * 2, 48), this.mat(TEX.slash, color, 0.9));
    blade.position.set(pos.x, 1, pos.z);
    this.add(0.4, [blade], (k) => { blade.rotation.y = -k * 6; blade.scale.setScalar(0.7 + k * 0.4); (blade.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      this.glow.emit(V(pos.x + Math.sin(a) * r * 0.4, 1, pos.z + Math.cos(a) * r * 0.4), { color: bright(color, 2), size: 0.45, life: 0.45, vel: V(Math.sin(a) * r * 2.4, rnd(0, 2), Math.cos(a) * r * 2.4), drag: 4 });
    }
    this.shake = Math.max(this.shake, 0.25);
  }

  blast(pos: Vec, color: number, r: number, big = false) {
    this.flash(pos, color, r * (big ? 3 : 2.2), 1, big ? 0.45 : 0.3);
    this.shockwave(pos, color, r * 1.15, big ? 0.7 : 0.5);
    this.sparks(pos, color, big ? 70 : 40, r * 3.2, 0.8, 4, 0.5, 0.9, 9);
    this.sparks(pos, 0xffffff, big ? 20 : 10, r * 2, 1, 3, 0.3, 0.5);
    this.puff(pos, 0x2a2026, big ? 18 : 8, r * 0.6, big ? 2.4 : 1.6, big ? 1.8 : 1.1);
    this.shake = Math.max(this.shake, big ? 0.9 : 0.35);
  }

  scorch(pos: Vec, r: number, life = 4) {
    const d = this.ground(TEX.crack, 0xffffff, r, pos, 0.04, 0.95, THREE.NormalBlending);
    (d.material as THREE.MeshBasicMaterial).color.setRGB(1, 1, 1);
    const glow = this.ground(TEX.disc, 0xff5a10, r * 0.8, pos, 0.05, 0.9);
    this.add(life, [d, glow], (k) => {
      (d.material as THREE.MeshBasicMaterial).opacity = 0.95 * Math.min(1, (1 - k) * 4);
      (glow.material as THREE.MeshBasicMaterial).opacity = 0.9 * Math.max(0, 1 - k * 3);
    });
  }

  shock(pos: Vec, color: number, r: number) { // 대지 가르기
    this.blast(pos, color, r * 0.8);
    this.scorch(pos, r, 3);
    this.add(0.5, [this.pillar(color, r * 0.25, 6, pos)], (k, _d, e) => { e.objs[0].scale.set(1 + k, 1 - k, 1 + k); ((e.objs[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k; });
    for (let i = 0; i < 30; i++) { // 튀어 오르는 돌
      const a = Math.random() * Math.PI * 2, s = rnd(2, 6);
      this.smoke.emit(V(pos.x, 0.3, pos.z), { color: 0x4a3a2a, size: rnd(0.25, 0.5), life: rnd(0.6, 1), vel: V(Math.sin(a) * s, rnd(4, 9), Math.cos(a) * s), grav: 22, alpha: 1 });
    }
    this.shake = 1;
  }

  dash(pos: Vec, color: number, angle: number) {
    const len = 5;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, len).rotateX(-Math.PI / 2).translate(0, 0, -len / 2), this.mat(TEX.beam, color, 0.9));
    m.position.set(pos.x, 0.9, pos.z); m.rotation.y = angle + Math.PI;
    this.add(0.35, [m], (k) => { (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); m.scale.set(1 - k * 0.6, 1, 1); });
    for (let i = 0; i < 24; i++) {
      const t = Math.random() * len;
      this.glow.emit(V(pos.x + Math.sin(angle) * t + rnd(-0.4, 0.4), rnd(0.3, 1.8), pos.z + Math.cos(angle) * t + rnd(-0.4, 0.4)), { color: bright(color, 1.8), size: 0.4, life: 0.5, vel: V(0, rnd(0.5, 2), 0), drag: 2 });
    }
    this.puff(pos, 0x5a5048, 5, 0.6, 1.2, 0.7, 0.2);
  }

  heal(pos: Vec, color: number, r: number) {
    const col = this.pillar(color, r * 0.55, 7, pos);
    const ring = this.ground(TEX.rune, color, r * 1.2, pos, 0.07, 0.9);
    this.add(1.1, [col, ring], (k) => {
      col.scale.set(1 - k * 0.5, Math.min(1, k * 5), 1 - k * 0.5); (col.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      ring.rotation.y = k * 2; (ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    });
    for (let i = 0; i < 50; i++) { // 위로 감아 오르는 빛
      const a = (i / 50) * Math.PI * 6, rr = r * 0.6;
      this.glow.emit(V(pos.x + Math.sin(a) * rr, i * 0.04, pos.z + Math.cos(a) * rr), { color: bright(color, 2), size: 0.35, life: 1, vel: V(Math.cos(a) * 1.2, rnd(2, 4), -Math.sin(a) * 1.2), drag: 1 });
    }
  }

  buff(pos: Vec, color: number, r: number) {
    this.shockwave(pos, color, r, 0.6);
    const col = this.pillar(color, 1.1, 5, pos);
    this.add(0.7, [col], (k) => { col.scale.set(1 + k, 1, 1 + k); (col.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
    this.sparks(pos, color, 40, 2.5, 0.3, 6, 0.4, 0.9, 2);
  }

  frost(pos: Vec, color: number, r: number) {
    this.shockwave(pos, color, r * 1.1, 0.6);
    this.flash(pos, 0xcfefff, r * 1.5, 0.8);
    const ice = this.ground(TEX.disc, 0x9fdcff, r, pos, 0.05, 0.7);
    this.add(2.2, [ice], (k) => { (ice.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k); });
    for (let i = 0; i < 46; i++) { // 얼음 조각
      const a = Math.random() * Math.PI * 2, s = rnd(2, r * 2.2);
      this.glow.emit(V(pos.x, 0.6, pos.z), { color: new THREE.Color(0.75, 0.92, 1).multiplyScalar(1.8), size: rnd(0.2, 0.45), life: rnd(0.5, 0.9), vel: V(Math.sin(a) * s, rnd(2, 5), Math.cos(a) * s), grav: 10, drag: 1.5 });
    }
    this.puff(pos, 0xc8e8ff, 8, r * 0.7, 1.6, 1);
    this.shake = Math.max(this.shake, 0.3);
  }

  smokeBomb(pos: Vec, r: number) {
    this.puff(pos, 0x8a84a0, Math.round(4 + r * 3), r * 0.8, r > 2 ? 2.2 : 1.1, r > 2 ? 1.6 : 0.7, 0.4);
    this.sparks(pos, 0x8f7bff, 14, 2, 0.6, 1.5, 0.3, 0.6);
  }

  drain(pos: Vec, color: number, r: number, from: Vec[]) {
    this.shockwave(pos, color, r, 0.6);
    for (const f of from) {
      const len = Math.hypot(f.x - pos.x, f.z - pos.z);
      for (let i = 0; i < 12; i++) { // 적 → 나에게 흘러오는 생명
        const t = Math.random();
        const p = V(f.x + (pos.x - f.x) * t * 0.2, 1.2 + rnd(-0.3, 0.3), f.z + (pos.z - f.z) * t * 0.2);
        const speed = len / 0.55;
        this.glow.emit(p, { color: bright(color, 2), size: 0.4, life: 0.55, vel: V((pos.x - f.x) / len * speed, 0, (pos.z - f.z) / len * speed) });
      }
      this.bolt([{ x: f.x, z: f.z }, { x: pos.x, z: pos.z }], color, 0.3, 1, 0.12);
    }
  }

  // 지그재그 번개
  bolt(path: Vec[], color: number, life = 0.28, jag = 1, width = 1) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], n = 8;
      for (let k = 0; k < n; k++) {
        const t = k / n, off = k ? jag : 0;
        pts.push(V(a.x + (b.x - a.x) * t + rnd(-0.5, 0.5) * off, 1.3 + rnd(-0.3, 0.3) * off, a.z + (b.z - a.z) * t + rnd(-0.5, 0.5) * off));
      }
    }
    const last = path[path.length - 1];
    pts.push(V(last.x, 1.3, last.z));
    const objs: THREE.Object3D[] = [];
    for (const [w, c, o] of [[0.32 * width, color, 0.55], [0.1 * width, 0xffffff, 1]] as const) {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, w, 5, false), new THREE.MeshBasicMaterial({ color: bright(c, 2), transparent: true, opacity: o, blending: ADD, depthWrite: false, fog: false }));
      objs.push(tube);
    }
    this.add(life, objs, (k) => objs.forEach((o, i) => { ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (i ? 1 : 0.55) * (1 - k) * (Math.random() < 0.25 ? 0.3 : 1); }));
  }

  chain(path: Vec[], color: number) {
    this.bolt(path, color, 0.35, 1.1, 1.3);
    setTimeout(() => this.bolt(path, color, 0.2, 1.4, 0.8), 60);
    for (const p of path.slice(1)) { this.sparks(p, color, 14, 4, 1.3, 2, 0.35, 0.4); this.flash(p, color, 2.4, 1.3, 0.2); }
  }

  whirl(pos: Vec, color: number, r: number, angle: number) {
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(arcGeo(r * 0.4, r, angle + i * Math.PI, 2.2, 20), this.mat(TEX.slash, color, 1));
      m.position.set(pos.x, 0.8 + i * 0.4, pos.z);
      this.add(0.25, [m], (k) => { m.rotation.y = -k * 3; (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
    }
    this.sparks(pos, color, 10, r * 2.2, 0.9, 1, 0.3, 0.35, 3);
    this.puff(pos, 0x6a5a48, 2, r * 0.6, 1, 0.6, 0.2);
  }

  warn(pos: Vec, color: number, r: number, life: number) {
    const m = this.ground(TEX.rune, color, r, pos, 0.07, 0.9);
    const d = this.ground(TEX.disc, color, r, pos, 0.06, 0.4);
    this.add(life, [m, d], (k, _dt, e) => {
      m.rotation.y = e.t * 1.5;
      m.scale.setScalar(0.6 + Math.min(1, k * 3) * 0.4);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(e.t * 20) * 0.3;
      (d.material as THREE.MeshBasicMaterial).opacity = 0.2 + k * 0.5;
    });
  }

  meteor(pos: Vec, color: number, r: number) {
    // 하늘에서 비스듬히 떨어지는 불덩이 → 대폭발
    const fall = 0.32, from = V(pos.x - 6, 22, pos.z - 8);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: bright(0xffd080, 2.5), blending: ADD, transparent: true, depthWrite: false, fog: false }));
    core.scale.setScalar(3.4);
    this.add(fall, [core], (k) => {
      core.position.lerpVectors(from, V(pos.x, 0.5, pos.z), k);
      for (let i = 0; i < 6; i++) this.glow.emit(core.position.clone().add(V(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5))), { color: bright(i % 2 ? color : 0xffc060, 2), size: rnd(0.8, 1.6), life: 0.4, grow: 0.5 });
      if (Math.random() < 0.5) this.smoke.emit(core.position.clone(), { color: 0x2a1a14, size: 1.6, life: 1, grow: 1.5, alpha: 0.6 });
    });
    setTimeout(() => {
      this.blast(pos, color, r, true);
      this.scorch(pos, r * 1.1, 5);
      this.add(0.6, [this.pillar(0xffa040, r * 0.4, 12, pos)], (k, _d, e) => { e.objs[0].scale.set(1 + k * 1.5, 1 - k * 0.5, 1 + k * 1.5); ((e.objs[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k; });
      this.shake = 1.4;
    }, fall * 1000);
  }

  rainDrop(pos: Vec, color: number, r: number, skill?: string) {
    // 위에서 떨어지는 화살 / 그림자 칼날 여러 개
    const n = skill === 'r7' ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r * 0.7, x = pos.x + Math.sin(a) * d, z = pos.z + Math.cos(a) * d;
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 2.2), this.mat(TEX.beam, color, 1));
      streak.lookAt(0, 0, 1);
      const delay = Math.random() * 0.12;
      this.add(0.18 + delay, [streak], (_k, _dt, e) => {
        const t = Math.max(0, e.t - delay) / 0.18;
        streak.visible = e.t >= delay;
        streak.position.set(x, 9 - t * 8.4, z);
        streak.quaternion.copy(this.camQ);
      });
      setTimeout(() => this.sparks({ x, z }, color, 4, 2, 0.3, 1.5, 0.25, 0.3), (delay + 0.18) * 1000);
    }
    setTimeout(() => this.shockwave(pos, color, r * 0.7, 0.35), 180);
  }
  camQ = new THREE.Quaternion();

  hit(pos: Vec, color: number) {
    this.sparks(pos, color, 8, 3.5, 1.2, 1.5, 0.3, 0.3);
    this.flash(pos, color, 1.4, 1.2, 0.12);
  }

  teleport(pos: Vec, color: number) {
    const col = this.pillar(color, 1, 9, pos);
    const ring = this.ground(TEX.rune, color, 2.2, pos, 0.08);
    this.add(0.9, [col, ring], (k) => {
      col.scale.set(1 - k * 0.8, 1, 1 - k * 0.8); (col.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      ring.rotation.y = k * 3; (ring.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    });
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      this.glow.emit(V(pos.x + Math.sin(a) * 1.2, rnd(0, 1), pos.z + Math.cos(a) * 1.2), { color: bright(color, 2), size: 0.4, life: 0.9, vel: V(-Math.sin(a), rnd(3, 7), -Math.cos(a)), drag: 1 });
    }
  }


  // ── 전직 스킬 ──
  // 장판: 바닥에 빛나는 원과 계속 피어오르는 입자 (불·독·빛·서리·어둠·덫)
  field(pos: Vec, color: number, r: number, life: number, style = 'fire') {
    const tex = style === 'trap' ? TEX.ring : TEX.rune;
    const ring = this.ground(tex, color, r * 1.05, pos, 0.07, 0.9);
    const disc = this.ground(TEX.disc, color, r, pos, 0.06, style === 'dark' || style === 'poison' ? 0.55 : 0.4, style === 'dark' ? THREE.NormalBlending : ADD);
    if (style === 'dark') (disc.material as THREE.MeshBasicMaterial).color.setRGB(0.12, 0.02, 0.2);
    let acc = 0;
    this.add(life, [ring, disc], (k, dt, e) => {
      const fade = Math.min(1, e.t * 4) * Math.min(1, (1 - k) * life * 2);
      ring.rotation.y = e.t * (style === 'holy' ? 0.6 : 1.2);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * fade;
      (disc.material as THREE.MeshBasicMaterial).opacity = (style === 'dark' || style === 'poison' ? 0.55 : 0.4) * fade;
      acc += dt * r * r * 3;
      while (acc > 1) {
        acc -= 1;
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r, at = V(pos.x + Math.sin(a) * d, 0.1, pos.z + Math.cos(a) * d);
        if (style === 'fire') this.glow.emit(at, { color: bright(Math.random() < 0.3 ? 0xffd060 : color, 2), size: rnd(0.5, 1.1), life: rnd(0.4, 0.8), vel: V(0, rnd(2, 4.5), 0), grow: -0.6 });
        else if (style === 'poison' || style === 'dark') this.smoke.emit(at, { color: style === 'poison' ? 0x4a8a2a : 0x3a1a5a, size: rnd(1.2, 2.2), life: rnd(0.8, 1.4), vel: V(rnd(-0.3, 0.3), rnd(0.3, 0.9), rnd(-0.3, 0.3)), grow: 1, alpha: 0.4 });
        else if (style === 'frost') this.glow.emit(V(at.x + rnd(-1, 1), rnd(2, 5), at.z + rnd(-1, 1)), { color: new THREE.Color(0.8, 0.95, 1).multiplyScalar(1.6), size: rnd(0.15, 0.3), life: 0.6, vel: V(rnd(-3, 3), -6, rnd(-3, 3)) });
        else if (style === 'holy') this.glow.emit(at, { color: bright(color, 1.8), size: rnd(0.25, 0.5), life: rnd(0.8, 1.3), vel: V(0, rnd(1, 2.5), 0) });
        else this.glow.emit(V(at.x, 0.3, at.z), { color: bright(color, 1.3), size: 0.2, life: 0.4, vel: V(0, 0.5, 0) });
        if (style === 'dark' && Math.random() < 0.3) this.glow.emit(at, { color: bright(color, 1.6), size: 0.3, life: 0.8, vel: V(0, 1.5, 0) });
      }
    });
    if (style === 'holy') this.heal(pos, color, r * 0.6);
    else this.shockwave(pos, color, r, 0.45);
  }

  // 하늘에서 내리꽂는 빛기둥
  holy(pos: Vec, color: number, r: number) {
    const col = this.pillar(color, r * 0.45, 16, pos);
    const core = this.pillar(0xffffff, r * 0.18, 16, pos);
    this.add(0.7, [col, core], (k) => {
      const w = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      col.scale.set(w * 1.3, 1, w * 1.3); core.scale.set(w, 1, w);
      (col.material as THREE.MeshBasicMaterial).opacity = 0.9 * w; (core.material as THREE.MeshBasicMaterial).opacity = w;
    });
    this.flash(pos, color, r * 2.6, 1.5, 0.4);
    this.shockwave(pos, color, r * 1.2, 0.7);
    this.add(1.6, [this.ground(TEX.rune, color, r * 1.1, pos, 0.07, 1)], (k, _d, e) => { e.objs[0].rotation.y = k * 2; ((e.objs[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k; });
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(1, r * 2);
      this.glow.emit(V(pos.x, 0.5, pos.z), { color: bright(color, 2), size: rnd(0.3, 0.6), life: rnd(0.6, 1.1), vel: V(Math.sin(a) * s, rnd(1, 6), Math.cos(a) * s), drag: 2 });
    }
    this.shake = Math.max(this.shake, 0.8);
  }

  // 벼락
  strike(pos: Vec, color: number, r: number) {
    const path: Vec[] = [];
    const top = V(pos.x + rnd(-2, 2), 18, pos.z + rnd(-2, 2));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(V(top.x + (pos.x - top.x) * t + (i && i < 10 ? rnd(-0.8, 0.8) : 0), top.y * (1 - t), top.z + (pos.z - top.z) * t + (i && i < 10 ? rnd(-0.8, 0.8) : 0))); }
    void path;
    const objs: THREE.Object3D[] = [];
    for (const [w, c, o] of [[0.35, color, 0.6], [0.1, 0xffffff, 1]] as const) {
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 20, w, 5, false), new THREE.MeshBasicMaterial({ color: bright(c, 2), transparent: true, opacity: o, blending: ADD, depthWrite: false, fog: false }));
      objs.push(tube);
    }
    this.add(0.22, objs, (k) => objs.forEach((o, i) => { ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (i ? 1 : 0.6) * (1 - k) * (Math.random() < 0.3 ? 0.2 : 1); }));
    this.flash(pos, color, r * 1.8, 0.8, 0.2);
    this.sparks(pos, color, 16, 5, 0.3, 3, 0.3, 0.4);
    this.shockwave(pos, color, r * 0.6, 0.3);
    this.shake = Math.max(this.shake, 0.25);
  }

  // 전직: 발밑의 큰 마법진과 위로 솟는 빛
  advance(pos: Vec, color: number) {
    this.teleport(pos, color);
    this.heal(pos, color, 3);
    this.add(2.2, [this.ground(TEX.rune, color, 4, pos, 0.08, 1)], (k, _d, e) => { e.objs[0].rotation.y = -k * 4; e.objs[0].scale.setScalar(0.5 + k); ((e.objs[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k; });
    this.sparks(pos, color, 120, 5, 0.5, 8, 0.45, 1.4, 3);
    this.shake = Math.max(this.shake, 0.6);
  }

  // 투사체 꼬리
  trail(p: THREE.Vector3, color: number, size: number) {
    this.glow.emit(p.clone().add(V(rnd(-0.08, 0.08), rnd(-0.08, 0.08), rnd(-0.08, 0.08))), { color: bright(color, 1.6), size, life: 0.3, grow: -0.5 });
  }

  update(dt: number, scale: number, camQ: THREE.Quaternion) {
    this.camQ.copy(camQ);
    this.list = this.list.filter((e) => {
      e.t += dt;
      const k = Math.min(1, e.t / e.life);
      e.tick(k, dt, e);
      if (e.t >= e.life) {
        for (const o of e.objs) {
          this.scene.remove(o);
          const m = o as THREE.Mesh;
          m.geometry?.dispose(); (m.material as THREE.Material)?.dispose();
        }
        return false;
      }
      return true;
    });
    this.glow.update(dt, scale);
    this.smoke.update(dt, scale);
  }
}
