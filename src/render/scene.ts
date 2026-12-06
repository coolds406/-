import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Game } from '../core/game';
import type { Drop, GameEvent, Vec } from '../core/types';
import { RARITY_COLOR } from '../core/loot';
import { BOUNDS, BOSS_HOME, TOWN, WAYPOINTS, inTown, onPath, pathX, propType, makeDecor, zoneAt } from '../core/world';
import { TEX, Vfx } from './vfx';
import { seeded } from '../core/rng';
import { cloneProp, get } from './assets';
import { HA, makeHero, makeMonster, MONSTER_LOOK, SKILL_ANIM, type Rig } from './models';
import { bake, buildNpcs, buildTown, label, type NpcRig, type Roof } from './town';

// 지역별 분위기: 안개색, 안개 시작·끝 거리, 하늘빛 세기
const AMBIENCE: Record<string, { fog: number; near: number; far: number; hemi: number; sun: number }> = {
  town: { fog: 0x4a4250, near: 30, far: 75, hemi: 1.25, sun: 2.0 },
  forest: { fog: 0x2c3830, near: 24, far: 58, hemi: 1.05, sun: 1.7 },
  grave: { fog: 0x221d26, near: 18, far: 48, hemi: 0.9, sun: 1.5 },
  crypt: { fog: 0x1a1220, near: 14, far: 42, hemi: 0.8, sun: 1.2 },
};


const DECOR_H: Record<string, number> = {
  'nature:mushroom_redGroup': 0.45, 'nature:mushroom_tanGroup': 0.45, 'nature:plant_bushDetailed': 0.9, 'nature:stone_tallB': 0.9, 'nature:log': 0.4, 'nature:stump_old': 0.45,
  skull: 0.35, bone_A: 0.15, bone_B: 0.15, ribcage: 0.5, candle_triple: 0.6, gravemarker_A: 1.1, gravemarker_B: 1.1, fence_broken: 1.1 };

export class Scene3D {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private hero?: Rig;
  private torch = new THREE.PointLight(0xffa860, 9, 12, 1.4);
  private sun: THREE.DirectionalLight;
  private monsters = new Map<number, Rig>();
  private corpses: Rig[] = [];
  private killed = new Set<number>();
  private projectiles = new Map<number, THREE.Object3D>();
  private drops = new Map<number, THREE.Object3D>();
  private vfx: Vfx;
  private auras: { rage: THREE.Mesh; barrier: THREE.Mesh; guard: THREE.Mesh; stealth: THREE.Mesh } | null = null;
  private wps: { id: string; rune: THREE.Mesh; glow: THREE.Mesh; pos: THREE.Vector3 }[] = [];
  private portals: THREE.Group[] = [];
  private portalKey = '';
  private snap = false;
  private ash: THREE.Points;
  private camTarget = new THREE.Vector3();
  private lastHeroPos = new THREE.Vector3();
  private shake = 0;
  private flicker: THREE.PointLight[] = [];
  private hemi: THREE.HemisphereLight;
  private npcs: NpcRig[] = [];
  private roofs: Roof[] = [];
  private lampSpots: THREE.Vector3[] = [];
  // 자동 화질: 느리면 단계적으로 낮춘다 (해상도 → 빛 번짐 → 그림자)
  private perf = { t: 0, n: 0, level: 0, warm: 2 };
  private pixelRatio = Math.min(devicePixelRatio, 2);
  private useBloom = true;
  private signsOn = true;
  private amb = { ...AMBIENCE.town };
  private fogColor = new THREE.Color(AMBIENCE.town.fog);
  highlightNpc: string | null = null;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    host.appendChild(this.renderer.domElement);

    const fog = AMBIENCE.town.fog;
    this.scene.background = new THREE.Color(fog);
    this.scene.fog = new THREE.Fog(fog, 30, 75);
    this.hemi = new THREE.HemisphereLight(0x9aa6cc, 0x3a2a1a, 1.2);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd2a0, 1.7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 80;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target, this.torch);

    // 빛 번짐(블룸): 마법·횃불·전리품 빛기둥이 빛나 보이게
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.4, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.buildGround();
    this.ash = this.buildAsh();
    this.vfx = new Vfx(this.scene);
    this.buildAuras();
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private adapt() {
    const f = this.perf, now = performance.now() / 1000;
    if (f.level >= 4) return;
    if (!f.t) { f.t = now + f.warm; f.n = 0; return; } // 처음 불러온 직후는 측정하지 않는다
    if (now < f.t) return;
    f.n++;
    if (now - f.t < 2.5) return;
    const fps = f.n / (now - f.t);
    f.t = now; f.n = 0;
    if (fps >= 40) return;
    f.level++;
    if (f.level === 1) this.pixelRatio = Math.min(this.pixelRatio, 1.25);
    if (f.level === 2) this.useBloom = false;
    if (f.level === 3) { this.sun.castShadow = false; this.pixelRatio = Math.min(this.pixelRatio, 1); }
    if (f.level === 4) this.pixelRatio = 0.75;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.composer.setPixelRatio(this.pixelRatio);
    this.resize();
    f.t = now + 1;
  }

  private buildGround() {
    const { minX, maxX, minZ, maxZ } = BOUNDS;
    const pad = 30, w = maxX - minX + pad * 2, d = maxZ - minZ + pad * 2;
    const geo = new THREE.PlaneGeometry(w, d, Math.round(w / 1.2), Math.round(d / 1.2));
    geo.rotateX(-Math.PI / 2);
    geo.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    const rnd = seeded(3), cols: number[] = [];
    const pos = geo.attributes.position;
    const C = (h: number) => new THREE.Color(h);
    const meadow = C(0x5d6b34), meadow2 = C(0x77793e), forest = C(0x3c4a26), forest2 = C(0x4e5a2c), ash = C(0x4c4842), ash2 = C(0x5e5547);
    const dirt = C(0x5a4430), cobble = C(0x76706a), crypt = C(0x2e2a30), tmp = new THREE.Color(), t2 = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const n1 = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.31 + z * 0.17) * 0.5 + 0.5;
      // 지역 색을 경계에서 부드럽게 섞는다
      const zone = zoneAt({ x, z }).id;
      if (zone === 'town' || z > TOWN.minZ) tmp.copy(meadow).lerp(meadow2, n1 * 0.6);
      else tmp.copy(forest).lerp(forest2, n1 * 0.7);
      const g = THREE.MathUtils.smoothstep(-z, 14, 30); // 숲 → 묘지
      if (g > 0) tmp.lerp(t2.copy(ash).lerp(ash2, n1 * 0.6), g);
      const c = THREE.MathUtils.smoothstep(-z, 70, 80);
      if (c > 0) tmp.lerp(crypt, c * 0.7);
      tmp.lerp(ash, n2 * 0.12);
      // 큰길
      const pw = Math.abs(x - pathX(z));
      if (z < TOWN.minZ + 1 && pw < 3) tmp.lerp(dirt, (1 - pw / 3) * 0.85);
      // 마을 길과 광장
      if (inTown({ x, z })) {
        const plaza = Math.hypot(x, (z - 53) * 0.85);
        const road = (Math.abs(x) < 3 && z < 75) || (Math.abs(z - 44) < 2.5 && Math.abs(x) < 34) || (Math.abs(z - 62) < 2.5 && Math.abs(x) < 34) || (Math.abs(z - 72) < 2.2 && Math.abs(x) < 30);
        if (plaza < 12 || road) tmp.lerp(cobble, plaza < 12 ? 0.85 - (plaza / 12) * 0.25 : 0.7);
      }
      tmp.multiplyScalar(0.9 + rnd() * 0.18);
      const out = x < minX || x > maxX || z < minZ || z > maxZ;
      if (out) tmp.multiplyScalar(0.55);
      cols.push(tmp.r, tmp.g, tmp.b);
      // 맵 바깥은 언덕으로 막는다
      const ex = Math.max(minX - x, x - maxX, minZ - z, z - maxZ, 0);
      pos.setY(i, ex > 1 ? Math.min(6, ex * 0.5) + rnd() * 1.2 : 0);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 풀 덤불 (인스턴싱) — 마을과 숲에 많고 묘지에는 마른 풀
    const blade = new THREE.ConeGeometry(0.07, 0.5, 3); blade.translate(0, 0.25, 0);
    const n = 5200;
    const tuft = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    let k = 0;
    while (k < n) {
      const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ);
      if (onPath({ x, z }, 2.5)) continue;
      if (inTown({ x, z }) && (Math.hypot(x, z - 53) < 13 || Math.abs(x) < 3.5 || Math.abs(z - 44) < 3 || Math.abs(z - 62) < 3 || Math.abs(z - 72) < 2.6)) continue;
      p.set(x, 0, z);
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.7, rnd() * 6, (rnd() - 0.5) * 0.7));
      s.set(1, 0.6 + rnd() * 1.1, 1);
      tuft.setMatrixAt(k, m.compose(p, q, s));
      const grave = z < -22;
      tuft.setColorAt(k, c.setHSL(grave ? 0.1 + rnd() * 0.04 : 0.2 + rnd() * 0.06, grave ? 0.25 : 0.45, grave ? 0.3 + rnd() * 0.12 : 0.22 + rnd() * 0.14));
      k++;
    }
    tuft.receiveShadow = true;
    this.scene.add(tuft);
  }

  addProps(props: Game['props']) {
    const stat = new THREE.Group();
    for (const pr of props) {
      const t = pr.model === 'crypt' ? 6 : pr.model === 'pillar' ? 4.2 : propType(pr.model)?.h ?? 2;
      const o = cloneProp(pr.model, t * pr.scale);
      o.position.set(pr.pos.x, 0, pr.pos.z);
      o.rotation.y = pr.rot;
      stat.add(o);
    }
    for (const d of makeDecor()) {
      const o = cloneProp(d.model, (DECOR_H[d.model] ?? 0.5) * d.scale);
      o.position.set(d.pos.x, 0, d.pos.z); o.rotation.y = d.rot;
      stat.add(o);
    }
    // 웨이포인트: 돌 받침 + 빛나는 마법진
    for (const w of WAYPOINTS) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const o = cloneProp('pillar', 1.1);
        o.position.set(w.pos.x + Math.sin(a) * 2.2, 0, w.pos.z + Math.cos(a) * 2.2);
        stat.add(o);
      }
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.25, 24), new THREE.MeshStandardMaterial({ color: 0x5a5660, roughness: 0.9 }));
      base.position.set(w.pos.x, 0.12, w.pos.z); base.receiveShadow = true;
      stat.add(base);
      const rune = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.rune, color: 0x5a9aff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      rune.position.set(w.pos.x, 0.27, w.pos.z);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 3, 20, 1, true).translate(0, 1.5, 0), new THREE.MeshBasicMaterial({ map: TEX.column, color: 0x4a8aff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      glow.position.set(w.pos.x, 0.25, w.pos.z);
      this.scene.add(rune, glow);
      this.wps.push({ id: w.id, rune, glow, pos: new THREE.Vector3(w.pos.x, 0, w.pos.z) });
      const sign = label(w.name, '웨이포인트', '#9fd0ff', 0.7);
      sign.position.set(w.pos.x, 3.4, w.pos.z);
      this.scene.add(sign);
    }
    const town = buildTown(this.scene);
    this.roofs = town.roofs;
    stat.add(town.stat);
    this.scene.add(bake(stat));
    this.npcs = buildNpcs(this.scene);
    // 마을 등불 · 무덤 입구 횃불: 조명 2개를 가장 가까운 등불 자리로 옮겨 쓴다 (조명 수가 많으면 모바일이 느려짐)
    this.lampSpots = [...town.lights.map(([x, z]) => new THREE.Vector3(x, 2.6, z)), new THREE.Vector3(-4, 4.5, BOSS_HOME.z + 6), new THREE.Vector3(4, 4.5, BOSS_HOME.z + 6)];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffa040, 0, 12, 1.8);
      l.userData.base = 5;
      this.scene.add(l); this.flicker.push(l);
    }
  }

  // 떠다니는 잿가루 — 지역 분위기
  private buildAsh() {
    const n = 600, arr = new Float32Array(n * 3), rnd = seeded(11);
    for (let i = 0; i < n; i++) { arr[i * 3] = (rnd() - 0.5) * 50; arr[i * 3 + 1] = rnd() * 12; arr[i * 3 + 2] = (rnd() - 0.5) * 50; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffa060, size: 0.08, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.scene.add(pts);
    return pts;
  }

  // 강화 효과: 분노(붉은 불꽃 고리) · 보호막(푸른 구) · 철벽(금빛 고리) · 은신(보랏빛 안개)
  private buildAuras() {
    const ring = (color: number, r: number) => new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: TEX.rune, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(0x5ab0ff).multiplyScalar(1.6) }, t: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 c; uniform float t; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); gl_FragColor = vec4(c, f * (0.85 + 0.15*sin(t*6.0)) + 0.05); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    bubble.position.y = 1;
    this.auras = { rage: ring(0xff3a1a, 1.8), barrier: bubble, guard: ring(0xffd060, 1.6), stealth: ring(0x7a5aff, 1.3) };
    for (const m of Object.values(this.auras)) { m.visible = false; this.scene.add(m); }
  }

  private makePortal() {
    const g = new THREE.Group();
    const mat = (c: number, o = 1) => new THREE.MeshBasicMaterial({ map: TEX.rune, color: new THREE.Color(c).multiplyScalar(1.8), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.6), mat(0x4aa0ff));
    ring.position.y = 1.9;
    const core = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ map: TEX.disc, color: new THREE.Color(0x2a70ff).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    core.scale.set(1.15, 1.6, 1); core.position.y = 1.9;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), mat(0x4aa0ff, 0.8));
    floor.position.y = 0.06;
    g.add(ring, core, floor);
    g.userData = { ring, core, floor };
    return g;
  }

  private syncWorldFx(g: Game, t: number, dt: number) {
    const p = g.player, a = this.auras!;
    const at = (m: THREE.Object3D, y: number) => m.position.set(p.pos.x, y, p.pos.z);
    a.rage.visible = p.rage > 0; if (a.rage.visible) { at(a.rage, 0.08); a.rage.rotation.y = t * 2; if (Math.random() < 0.5) this.vfx.sparks(p.pos, 0xff4a1a, 1, 1.2, 0.2, 3, 0.35, 0.6, -1); }
    a.guard.visible = p.guard > 0; if (a.guard.visible) { at(a.guard, 0.09); a.guard.rotation.y = -t * 1.5; }
    a.stealth.visible = p.stealth > 0; if (a.stealth.visible) { at(a.stealth, 0.07); a.stealth.rotation.y = t; }
    a.barrier.visible = p.barrier > 0; if (a.barrier.visible) { at(a.barrier, 1); ((a.barrier.material as THREE.ShaderMaterial).uniforms.t.value = t); }
    // 웨이포인트: 활성화된 곳만 밝게
    for (const w of this.wps) {
      const on = g.waypoints.has(w.id), near = w.pos.distanceToSquared(new THREE.Vector3(p.pos.x, 0, p.pos.z)) < 900;
      w.rune.visible = w.glow.visible = near;
      if (!near) continue;
      w.rune.rotation.y = t * (on ? 0.5 : 0.1);
      (w.rune.material as THREE.MeshBasicMaterial).opacity = on ? 0.85 + Math.sin(t * 3) * 0.15 : 0.25;
      (w.glow.material as THREE.MeshBasicMaterial).opacity = on ? 0.55 : 0.08;
      if (on && Math.random() < dt * 20) this.vfx.glow.emit(new THREE.Vector3(w.pos.x + (Math.random() - 0.5) * 3, 0.3, w.pos.z + (Math.random() - 0.5) * 3), { color: new THREE.Color(0x6ab0ff).multiplyScalar(2), size: 0.3, life: 1.2, vel: new THREE.Vector3(0, 1.5, 0) });
    }
    // 마을 포탈 두 개 (필드 · 마을)
    const key = g.portal ? `${g.portal.field.x},${g.portal.field.z}` : '';
    if (key !== this.portalKey) {
      this.portalKey = key;
      this.portals.forEach((o) => this.scene.remove(o)); this.portals = [];
      if (g.portal) for (const pos of [g.portal.field, g.portal.town]) { const o = this.makePortal(); o.position.set(pos.x, 0, pos.z); this.scene.add(o); this.portals.push(o); }
    }
    for (const o of this.portals) {
      const u = o.userData as { ring: THREE.Mesh; core: THREE.Mesh; floor: THREE.Mesh };
      u.ring.rotation.z = t * 1.2; u.floor.rotation.y = -t;
      (u.core.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 5) * 0.2;
      if (Math.random() < dt * 30) this.vfx.glow.emit(new THREE.Vector3(o.position.x + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 3, o.position.z), { color: new THREE.Color(0x6ab0ff).multiplyScalar(2), size: 0.3, life: 0.8, vel: new THREE.Vector3(0, 1, 0) });
    }
  }

  setHero(g: Game) {
    if (this.hero) this.scene.remove(this.hero.root);
    this.hero = makeHero(g.player.cls.id);
    this.scene.add(this.hero.root);
    this.monsters.forEach((r) => this.scene.remove(r.root)); this.monsters.clear();
    this.corpses.forEach((r) => this.scene.remove(r.root)); this.corpses = [];
    this.projectiles.forEach((o) => this.scene.remove(o)); this.projectiles.clear();
    this.drops.forEach((o) => this.scene.remove(o)); this.drops.clear();
    this.camTarget.set(g.player.pos.x, 0, g.player.pos.z);
    this.portalKey = '-';
  }

  // 미니맵용: NPC 위치
  get npcList() { return this.npcs.map((n) => n.def); }

  reviveHero() { this.hero?.anim.revive(); }

  toScreen(p: Vec, y = 1.8) {
    const v = new THREE.Vector3(p.x, y, p.z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.host.clientWidth, y: (-v.y * 0.5 + 0.5) * this.host.clientHeight, on: v.z < 1 };
  }

  // ───────── 매 프레임 ─────────
  render(g: Game, dt: number, t: number) {
    const p = g.player;
    const portrait = this.camera.aspect < 0.9;
    const dist = portrait ? 1.3 : 1;
    if (this.snap) { this.snap = false; this.camTarget.set(p.pos.x, 0, p.pos.z); }
    this.camTarget.lerp(new THREE.Vector3(p.pos.x, 0, p.pos.z), 1 - Math.pow(0.0015, dt));
    this.shake = Math.min(1.6, Math.max(this.shake, this.vfx.shake)); this.vfx.shake = 0;
    const sh = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.6 : 0;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.camera.position.set(this.camTarget.x + sh, 11.5 * dist, this.camTarget.z + 9 * dist + sh);
    this.camera.lookAt(this.camTarget.x, 1, this.camTarget.z);
    this.sun.position.set(this.camTarget.x - 12, 24, this.camTarget.z + 10);
    this.sun.target.position.copy(this.camTarget);
    this.torch.position.set(p.pos.x - 1, 4.5, p.pos.z + 1.5);
    this.ash.position.set(this.camTarget.x, 0, this.camTarget.z);
    this.ash.rotation.y = t * 0.02;
    const pv = new THREE.Vector3(p.pos.x, 0, p.pos.z);
    const spots = [...this.lampSpots].sort((a, b) => a.distanceToSquared(pv) - b.distanceToSquared(pv));
    this.flicker.forEach((l, i) => {
      const sp = spots[i];
      if (!sp) return;
      l.position.copy(sp);
      const far = Math.max(0, Math.min(1, (sp.distanceTo(pv) - 14) / 8)); // 멀어지면 서서히 꺼진다
      l.intensity = l.userData.base * (1 - far) * (0.85 + Math.sin(t * 13 + i * 2) * 0.08 + Math.random() * 0.07);
    });
    // 지역 분위기를 천천히 바꾼다
    const target = AMBIENCE[zoneAt(p.pos).id] ?? AMBIENCE.forest, k = 1 - Math.pow(0.3, dt);
    this.amb.near += (target.near - this.amb.near) * k; this.amb.far += (target.far - this.amb.far) * k;
    this.amb.hemi += (target.hemi - this.amb.hemi) * k; this.amb.sun += (target.sun - this.amb.sun) * k;
    this.fogColor.lerp(new THREE.Color(target.fog), k);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.fogColor); (this.scene.background as THREE.Color).copy(this.fogColor);
    fog.near = this.amb.near; fog.far = this.amb.far;
    this.hemi.intensity = this.amb.hemi; this.sun.intensity = this.amb.sun;
    this.torch.intensity = inTown(p.pos) ? 6 : 9;
    // 마을 간판은 마을 근처에서만 (카메라 앞을 가리지 않게)
    const showSigns = p.pos.z > TOWN.minZ - 1;
    if (showSigns !== this.signsOn) { this.signsOn = showSigns; this.scene.traverse((o) => { if (o.userData.townSign) o.visible = showSigns; }); }
    for (const r of this.roofs) {
      const b = r.b, behind = Math.abs(b.x - p.pos.x) < b.w + 3 && p.pos.z < b.z + b.d && p.pos.z > b.z - b.d - 9;
      const f = behind ? 0.18 : 1;
      if (Math.abs(r.fade - f) > 0.01) {
        r.fade += (f - r.fade) * Math.min(1, dt * 8);
        for (const m of r.mats) { m.opacity = r.fade; m.depthWrite = r.fade > 0.9; }
      }
    }
    for (const n of this.npcs) {
      const near = Math.abs(n.def.pos.x - p.pos.x) < 30 && Math.abs(n.def.pos.z - p.pos.z) < 30;
      n.rig.root.visible = n.name.visible = n.mark.visible = near;
      if (!near) continue;
      n.rig.anim.update(dt);
      const hl = this.highlightNpc === n.def.id;
      n.mark.position.y = 3.3 + Math.sin(t * 3 + n.def.pos.x) * 0.1;
      n.mark.material.opacity = hl ? 1 : 0.75;
      n.mark.scale.setScalar(hl ? 1.15 : 0.9).multiply(new THREE.Vector3(3.2, 1, 1));
    }

    if (this.hero) {
      const h = this.hero;
      h.root.position.set(p.pos.x, 0, p.pos.z);
      const speed = h.root.position.distanceTo(this.lastHeroPos) / Math.max(dt, 0.001);
      this.lastHeroPos.copy(h.root.position);
      h.root.rotation.y = lerpAngle(h.root.rotation.y, p.facing, 1 - Math.pow(0.00005, dt));
      const fight = !inTown(p.pos) && g.monsters.some((m) => Math.abs(m.pos.x - p.pos.x) + Math.abs(m.pos.z - p.pos.z) < 12);
      if (speed > 0.6) h.anim.loop(HA.run, Math.max(0.7, speed / 5.2)); else h.anim.loop(fight ? HA.combatIdle : HA.idle);
      h.anim.update(dt);
      const stealth = p.stealth > 0;
      for (const m of h.mats) {
        m.transparent = stealth; m.opacity = stealth ? 0.3 : 1;
        m.emissive.setRGB(p.hitFlash * 0.6, p.hitFlash * 0.1 + (p.guard > 0 ? 0.12 : 0), p.guard > 0 ? 0.35 : 0);
      }
    }
    this.syncMonsters(g, dt);
    this.syncProjectiles(g);
    this.syncDrops(g.drops, t);
    this.updateCorpses(dt);
    this.syncWorldFx(g, t, dt);
    const buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.vfx.update(dt, buf.y / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)), this.camera.quaternion);
    this.adapt();
    if (this.useBloom) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }

  private syncMonsters(g: Game, dt: number) {
    const alive = new Set<number>();
    for (const m of g.monsters) {
      alive.add(m.id);
      let r = this.monsters.get(m.id);
      if (!r) {
        r = makeMonster(m.kind, m.elite);
        r.root.position.set(m.pos.x, 0, m.pos.z);
        r.root.rotation.y = m.facing;
        this.monsters.set(m.id, r); this.scene.add(r.root);
      }
      const look = MONSTER_LOOK[m.kind];
      const prev = r.root.position.clone();
      r.root.position.set(m.pos.x, 0, m.pos.z);
      const speed = prev.distanceTo(r.root.position) / Math.max(dt, 0.001);
      r.root.rotation.y = lerpAngle(r.root.rotation.y, m.facing, 1 - Math.pow(0.001, dt));
      if (speed > 0.3) r.anim.loop(look.walk, look.walkSpeed * Math.max(0.6, speed / m.speed)); else r.anim.loop('Idle_Combat');
      if (m.windup > 0 && r.windup <= 0) r.anim.play(look.attack, look.attackSpeed);
      else if (m.hitFlash >= 0.99 && !r.anim.busy) r.anim.play('Hit_A', 1.8);
      r.windup = m.windup;
      r.anim.update(dt);
      r.head?.scale.setScalar(0.62); // 해골 머리를 줄여 사람과 비율을 맞춘다
      const fr = m.slow > 0 ? 0.35 : 0, ps = m.dotT > 0 ? 0.3 : 0; // 얼음(파랑) · 독(초록)
      for (const mat of r.mats) mat.emissive.setRGB(r.tint.r + m.hitFlash * 0.8, r.tint.g + m.hitFlash * 0.8 + ps + fr * 0.5, r.tint.b + m.hitFlash * 0.8 + fr);
      if (ps && Math.random() < dt * 8) this.vfx.glow.emit(new THREE.Vector3(m.pos.x, 1.4, m.pos.z), { color: new THREE.Color(0x5aff3a).multiplyScalar(1.5), size: 0.3, life: 0.6, vel: new THREE.Vector3(0, 1.2, 0) });
      if (r.bar && r.barFill) {
        r.bar.visible = m.hp < m.maxHp && !m.boss;
        r.barFill.scale.x = Math.max(0.001, m.hp / m.maxHp);
        r.bar.quaternion.copy(r.root.quaternion).invert().multiply(this.camera.quaternion);
      }
    }
    for (const [id, r] of this.monsters) {
      if (alive.has(id)) continue;
      this.monsters.delete(id);
      if (this.killed.has(id)) {
        this.killed.delete(id);
        r.anim.die('Death_C_Skeletons', 1.3);
        if (r.bar) r.bar.visible = false;
        for (const mat of r.mats) mat.emissive.setRGB(0, 0, 0);
        this.corpses.push(r);
      } else this.scene.remove(r.root);
    }
  }

  // 쓰러진 해골: 무너지는 동작 후 땅으로 가라앉는다
  private updateCorpses(dt: number) {
    this.corpses = this.corpses.filter((r) => {
      r.deadT += dt;
      r.anim.update(dt);
      r.head?.scale.setScalar(0.62);
      if (r.deadT > 1.8) r.root.position.y -= dt * 0.6;
      if (r.deadT > 3) { this.scene.remove(r.root); return false; }
      return true;
    });
  }

  private syncProjectiles(g: Game) {
    const alive = new Set<number>();
    for (const pr of g.projectiles) {
      alive.add(pr.id);
      let o = this.projectiles.get(pr.id);
      if (!o) {
        if (pr.owner === 'player' && g.player.cls.id === 'archer' && get('w_bolt')) {
          o = new THREE.Group();
          const bolt = cloneProp('w_bolt', 1);
          bolt.rotation.x = Math.PI / 2;
          o.add(bolt);
          const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.4).rotateX(-Math.PI / 2).translate(0, 0, -0.8),
            new THREE.MeshBasicMaterial({ color: pr.color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
          o.add(trail);
        } else {
          o = new THREE.Mesh(new THREE.IcosahedronGeometry(pr.radius * 0.8, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(pr.color).multiplyScalar(3) }));
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(pr.color).multiplyScalar(2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
          glow.scale.setScalar(pr.radius * (pr.explode ? 7 : 5));
          o.add(glow);
        }
        this.projectiles.set(pr.id, o); this.scene.add(o);
      }
      o.position.set(pr.pos.x, 1.25, pr.pos.z);
      o.rotation.y = Math.atan2(pr.vel.x, pr.vel.z);
      const big = pr.explode ? 2 : 1;
      for (let i = 0; i < big; i++) this.vfx.trail(o.position, pr.color, pr.owner === 'player' ? 0.35 * big : 0.3);
    }
    for (const [id, o] of this.projectiles) if (!alive.has(id)) { this.scene.remove(o); this.projectiles.delete(id); }
  }

  private syncDrops(drops: Drop[], t: number) {
    const alive = new Set<number>();
    for (const d of drops) {
      alive.add(d.id);
      let o = this.drops.get(d.id);
      if (!o) {
        o = new THREE.Group();
        if (d.kind === 'gold') {
          const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0xffc23a, metalness: 0.9, roughness: 0.25, emissive: 0x804a00 }));
          coin.rotation.x = Math.PI / 2;
          o.add(coin);
        } else if (d.kind === 'potion') {
          const b = new THREE.Group();
          b.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xb01010, roughness: 0.2 })));
          b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8).translate(0, 0.24, 0), new THREE.MeshStandardMaterial({ color: 0xd8d0c0 })));
          o.add(b);
        } else {
          const col = new THREE.Color(RARITY_COLOR[d.item!.rarity]);
          o.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4 })));
          if (d.item!.rarity !== 'common') {
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.3, 7, 10, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
            beam.position.y = 3.5; o.add(beam);
          }
        }
        this.drops.set(d.id, o); this.scene.add(o);
      }
      const pop = Math.min(1, d.age / 0.35);
      o.position.set(d.pos.x, 0.3 + Math.sin(pop * Math.PI) * 1.2 + Math.sin(t * 3 + d.id) * 0.06, d.pos.z);
      o.children[0].rotation.y = t * 2.5;
    }
    for (const [id, o] of this.drops) if (!alive.has(id)) { this.scene.remove(o); this.drops.delete(id); }
  }

  // ───────── 사건 처리 ─────────
  handle(e: GameEvent) {
    if (e.type === 'fx') this.spawnFx(e);
    if (e.type === 'cast' && this.hero) {
      const a = SKILL_ANIM[e.skill];
      if (a) this.hero.anim.play(a[0], a[1]);
    }
    if (e.type === 'death') {
      this.killed.add(e.id);
      this.vfx.sparks(e.pos, e.boss ? 0xff5a2a : 0xd8d0c0, e.boss ? 80 : 14, e.boss ? 7 : 3, 1, 2, 0.3, 0.7);
      this.vfx.puff(e.pos, 0x7a7068, e.boss ? 20 : 3, 0.8, 1.1, 0.9);
      if (e.boss) this.shake = 1.2;
    }
    if (e.type === 'damage' && e.toPlayer) {
      this.shake = Math.max(this.shake, 0.2);
      if (this.hero && !this.hero.anim.busy) this.hero.anim.play(HA.hit, 1.8);
    }
    if (e.type === 'playerDied') this.hero?.anim.die(HA.death);
    if (e.type === 'teleport') this.snap = true;
    if (e.type === 'levelup' && this.hero) {
      const p = this.hero.root.position;
      this.vfx.heal({ x: p.x, z: p.z }, 0xffd84a, 2.5);
      this.vfx.sparks({ x: p.x, z: p.z }, 0xffd84a, 50, 4, 1, 5, 0.4, 1);
    }
  }

  private spawnFx(e: Extract<GameEvent, { type: 'fx' }>) {
    const v = this.vfx, { pos, radius: r, color: c } = e, a = e.angle ?? 0;
    switch (e.fx) {
      case 'slash': v.slash(pos, c, r, a, e.arc ?? 1.5, e.t ?? 1); break;
      case 'ring': v.nova(pos, c, r); break;
      case 'blast': v.blast(pos, c, r); break;
      case 'dash': v.dash(pos, c, a); break;
      case 'heal': v.heal(pos, c, r); break;
      case 'drain': v.drain(pos, c, r, e.to ?? []); break;
      case 'smoke': v.smokeBomb(pos, r); break;
      case 'slam': v.warn(pos, 0xff2a1a, r, 0.9); break;
      case 'whirl': v.whirl(pos, c, r, a); break;
      case 'chain': v.chain(e.to ?? [pos], c); break;
      case 'meteorWarn': v.warn(pos, c, r, e.t ?? 1); break;
      case 'meteor': v.meteor(pos, c, r); break;
      case 'rainDrop': v.rainDrop(pos, c, r, e.skill); break;
      case 'buff': v.buff(pos, c, r); break;
      case 'frost': v.frost(pos, c, r); break;
      case 'shock': v.shock(pos, c, r); break;
      case 'hit': v.hit(pos, c); break;
      case 'portal': case 'teleport': v.teleport(pos, c); break;
    }
  }
}

function lerpAngle(a: number, b: number, k: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
