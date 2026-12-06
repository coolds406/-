import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Game } from '../core/game';
import type { Drop, GameEvent, Vec } from '../core/types';
import { RARITY_COLOR } from '../core/loot';
import { BANDIT_CAMP, BOSSES, CAMP, CAMPFIRES, LAKE, LAVA_POOLS, MAPS, NPCS, PASSES, TENTS, WAYPOINTS, inRect, inSafe, mapOf, npcVisible, onPath, propType, makeDecor, zoneAt, type GameMap } from '../core/world';
import { TEX, Vfx } from './vfx';
import { seeded } from '../core/rng';
import { cloneProp, get } from './assets';
import { COMBAT_IDLE, COMBO, GAIT, HA, makeHero, makeMonster, MONSTER_LOOK, SKILL_ANIM, skillAnim, type Rig } from './models';
import { classById, skillById } from '../data/classes';
import type { HumanAnimator } from './assets';
import { bake, buildNpcs, buildTown, label, type NpcRig, type Roof } from './town';
import { buildCity, cityGround, driveCars, type Car } from './city';
import { flickerFlames, Gore, graveFloor, graveTorches, GroundFog, LOW_END } from './grave';
import { MONSTERS } from '../data/monsters';
import { buildAbyssGates, buildLava, DungeonView } from './realm';
import { dungeon } from '../core/dungeon';

// 지역별 분위기: 안개색, 안개 시작·끝 거리, 하늘빛 세기
const AMBIENCE: Record<string, { fog: number; near: number; far: number; hemi: number; sun: number }> = {
  town: { fog: 0x4a4250, near: 30, far: 75, hemi: 1.25, sun: 2.0 },
  forest: { fog: 0x2c3830, near: 24, far: 58, hemi: 1.05, sun: 1.7 },
  grave: { fog: 0x1c1712, near: 16, far: 46, hemi: 0.55, sun: 0.85 },
  crypt: { fog: 0x140e0c, near: 13, far: 40, hemi: 0.42, sun: 0.6 },
  camp: { fog: 0x3a3a30, near: 26, far: 62, hemi: 1.1, sun: 1.8 },
  banditCamp: { fog: 0x302a26, near: 22, far: 54, hemi: 1.0, sun: 1.6 },
  hold: { fog: 0x8a94a8, near: 30, far: 80, hemi: 1.35, sun: 1.9 },
  pass: { fog: 0x9aa4b4, near: 24, far: 64, hemi: 1.3, sun: 1.8 },
  frostwood: { fog: 0x7a8698, near: 20, far: 56, hemi: 1.2, sun: 1.6 },
  lake: { fog: 0x6a8aa8, near: 20, far: 58, hemi: 1.25, sun: 1.7 },
  ruins: { fog: 0x4a5468, near: 16, far: 48, hemi: 1.0, sun: 1.3 },
  lumen: { fog: 0x3a4660, near: 40, far: 110, hemi: 1.35, sun: 2.0 },
  outpost: { fog: 0x3a2a24, near: 28, far: 70, hemi: 1.0, sun: 1.6 },
  scorched: { fog: 0x3a2620, near: 22, far: 58, hemi: 0.85, sun: 1.4 },
  lavaFields: { fog: 0x3a1e14, near: 20, far: 56, hemi: 0.85, sun: 1.3 },
  citadel: { fog: 0x2a1610, near: 17, far: 50, hemi: 0.72, sun: 1.05 },
  abyss: { fog: 0x0a070c, near: 11, far: 34, hemi: 0.5, sun: 0.4 },
};
// 화면 마감: 비네팅 · 대비/채도 · 지역별 색조 · 체력이 낮으면 붉은 맥박
const GRADE = {
  uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Vector3(1, 1, 1) }, hurt: { value: 0 }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec3 tint; uniform float hurt; uniform float time; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.12);                 // 채도
      c = (c - 0.5) * 1.07 + 0.5;                // 대비
      c *= tint;
      vec2 d = vUv - 0.5; d.x *= 1.25;
      float v = smoothstep(0.85, 0.28, length(d));
      c *= mix(0.62, 1.0, v);                    // 비네팅
      float pulse = hurt * (0.55 + 0.45 * sin(time * 5.0)) * (1.0 - v);
      c = mix(c, vec3(0.55, 0.02, 0.02), pulse * 0.6);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};
const GRADE_TINT: Record<string, THREE.Vector3> = {
  town: new THREE.Vector3(1.05, 1.0, 0.94), forest: new THREE.Vector3(0.98, 1.03, 0.96), grave: new THREE.Vector3(1.06, 0.97, 0.86),
  crypt: new THREE.Vector3(1.1, 0.94, 0.82), camp: new THREE.Vector3(1.04, 1.0, 0.94), banditCamp: new THREE.Vector3(1.06, 0.98, 0.92),
  hold: new THREE.Vector3(1.0, 1.0, 1.04), pass: new THREE.Vector3(0.96, 1.0, 1.08), frostwood: new THREE.Vector3(0.95, 1.0, 1.08),
  lake: new THREE.Vector3(0.94, 1.0, 1.08), ruins: new THREE.Vector3(0.97, 0.96, 1.06), lumen: new THREE.Vector3(0.98, 1.0, 1.06),
  outpost: new THREE.Vector3(1.06, 0.98, 0.9), scorched: new THREE.Vector3(1.08, 0.96, 0.86), lavaFields: new THREE.Vector3(1.12, 0.94, 0.8), citadel: new THREE.Vector3(1.1, 0.92, 0.82),
  abyss: new THREE.Vector3(1.0, 0.94, 1.04),
};
// 서리 군주를 쓰러뜨리면 고원의 눈보라가 걷힌다
const CLEAR_SKY: Record<string, Partial<{ fog: number; near: number; far: number }>> = {
  pass: { fog: 0xa8b8cc, near: 34, far: 85 }, frostwood: { fog: 0x98aac0, near: 30, far: 78 }, lake: { fog: 0x98b4cc, near: 30, far: 78 }, ruins: { fog: 0x7a88a0, near: 26, far: 70 },
  forest: { fog: 0x3a4a3a, near: 30, far: 70 }, grave: { fog: 0x2e2a32, near: 24, far: 60 }, town: { fog: 0x5a5a68, near: 36, far: 85 },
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
  private grade: ShaderPass;
  private hero?: Rig;
  private torch = new THREE.PointLight(0xffa860, 9, 12, 1.4);
  private sun: THREE.DirectionalLight;
  private monsters = new Map<number, Rig>();
  private corpses: Rig[] = [];
  private killed = new Set<number>();
  private deathFrom = new Map<number, { x: number; z: number; shatter: boolean }>();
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
  private heroCls: Game['player']['cls']['id'] = 'warrior';
  private heroMo = { pitch: 0, roll: 0, speed: 0, acc: 0, combo: 0, comboT: 0 };
  private passRubble: THREE.Object3D[] = [];
  private fires: { pos: THREE.Vector3; flame: THREE.Sprite }[] = [];
  private graveFlames: THREE.Sprite[] = [];
  private groundFog!: GroundFog;
  private gore!: Gore;
  private heroAt = new THREE.Vector3();
  private realmMats: THREE.ShaderMaterial[] = [];
  private dview!: DungeonView;
  private qMarks = new Map<string, THREE.Object3D>();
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
    this.grade = new ShaderPass(GRADE);
    this.composer.addPass(this.grade);

    this.buildGround();
    this.ash = this.buildAsh();
    this.flies = this.buildFlies();
    this.vfx = new Vfx(this.scene);
    this.groundFog = new GroundFog(this.scene);
    this.gore = new Gore(this.scene);
    this.dview = new DungeonView(this.scene);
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
    for (const m of Object.values(MAPS)) this.buildMapGround(m);
  }

  private buildMapGround(map: GameMap) {
    if (map.modern) { this.scene.add(cityGround()); return; }
    if (map.theme === 'dungeon') return; // 심연은 층마다 따로 짓는다 (DungeonView)
    const { minX, maxX, minZ, maxZ } = map.bounds;
    const T = map.town.rect, snow = map.snow, ember = map.theme === 'ember';
    const pad = 30, w = maxX - minX + pad * 2, d = maxZ - minZ + pad * 2;
    const geo = new THREE.PlaneGeometry(w, d, Math.round(w / 1.2), Math.round(d / 1.2));
    geo.rotateX(-Math.PI / 2);
    geo.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    const rnd = seeded(snow ? 5 : 3), cols: number[] = [];
    const pos = geo.attributes.position;
    const C = (h: number) => new THREE.Color(h);
    // 골짜기: 풀밭 → 숲 → 잿빛 묘지 / 고원: 눈밭 → 얼어붙은 숲 → 잿빛 얼음 폐허
    // 황무지: 그을린 흙 → 갈라진 검은 바위 → 성채의 붉은 재
    const pick = (v: number, f: number, e: number) => C(ember ? e : snow ? f : v);
    const meadow = pick(0x5d6b34, 0xdde3ea, 0x5a4636), meadow2 = pick(0x77793e, 0xc4ccd6, 0x6a5240), forest = pick(0x3c4a26, 0xc8d0da, 0x4a3a30), forest2 = pick(0x4e5a2c, 0xb4becc, 0x5a4434);
    const ash = pick(0x4c4842, 0x8a94a4, 0x2e2624), ash2 = pick(0x5e5547, 0x9ca6b4, 0x3e2e28);
    const dirt = pick(0x5a4430, 0x8a8680, 0x6a4a34), cobble = pick(0x76706a, 0x8a8a90, 0x6a625c), crypt = pick(0x2e2a30, 0x5a6478, 0x3a1410), ice = C(0x9cc4e0), camp = C(0x6a5434), lavaGlow = C(0xa8401a);
    const tmp = new THREE.Color(), t2 = new THREE.Color();
    const gz = ember ? 0 : snow ? -30 : -22; // 숲 → 폐허/묘지 경계
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const n1 = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.31 + z * 0.17) * 0.5 + 0.5;
      if (inRect({ x, z }, T) || z > T.minZ) tmp.copy(meadow).lerp(meadow2, n1 * 0.6);
      else tmp.copy(forest).lerp(forest2, n1 * 0.7);
      const g = THREE.MathUtils.smoothstep(-z, -gz - 8, -gz + 8);
      if (g > 0) tmp.lerp(t2.copy(ash).lerp(ash2, n1 * 0.6), g);
      const c = THREE.MathUtils.smoothstep(-z, 70, 80);
      if (c > 0) tmp.lerp(crypt, c * 0.7);
      tmp.lerp(ash, n2 * (snow ? 0.06 : 0.12));
      // 큰길
      const pw = Math.abs(x - map.pathX(z));
      if (z < T.minZ + 1 && pw < 3) tmp.lerp(dirt, (1 - pw / 3) * 0.85);
      if (map.roads.some((r) => inRect({ x, z }, r, 0.5))) tmp.lerp(dirt, 0.7);
      if (!snow && !ember && (inRect({ x, z }, CAMP, 1) || inRect({ x, z }, BANDIT_CAMP, -2))) tmp.lerp(camp, 0.55 * (0.7 + n2 * 0.3));
      if (snow && inRect({ x, z }, LAKE, -1)) tmp.lerp(ice, 0.85);
      if (ember) for (const l of LAVA_POOLS) { const d = Math.hypot(x - l.x, z - l.z) - l.r; if (d < 2.2) tmp.lerp(lavaGlow, Math.max(0, 1 - d / 2.2) * 0.45); }
      // 마을 길과 광장
      if (inRect({ x, z }, T)) {
        const pl = map.town.plaza;
        const plaza = Math.hypot(x - pl.x, (z - pl.z) * 0.85);
        const road = snow ? Math.abs(x - pl.x) < 3 || Math.abs(z - 68) < 2.5
          : (Math.abs(x) < 3 && z < 75) || (Math.abs(z - 44) < 2.5 && Math.abs(x) < 34) || (Math.abs(z - 62) < 2.5 && Math.abs(x) < 34) || (Math.abs(z - 72) < 2.2 && Math.abs(x) < 30);
        const pr = snow ? 8 : 12;
        if (plaza < pr || road) tmp.lerp(cobble, plaza < pr ? 0.85 - (plaza / pr) * 0.25 : 0.7);
      }
      tmp.multiplyScalar(0.9 + rnd() * (snow ? 0.1 : 0.18));
      const out = x < minX || x > maxX || z < minZ || z > maxZ;
      if (out) tmp.multiplyScalar(snow ? 0.8 : 0.55);
      cols.push(tmp.r, tmp.g, tmp.b);
      // 맵 바깥은 언덕으로 막는다
      const ex = Math.max(minX - x, x - maxX, minZ - z, z - maxZ, 0);
      pos.setY(i, ex > 1 ? Math.min(snow ? 9 : 6, ex * 0.5) + rnd() * 1.2 : 0);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols.map((v) => Math.min(1, v * 1.14)), 3));
    // 땅 표면의 작은 굴곡 (평평한 판 느낌 줄이기)
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) === 0) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (onPath({ x, z }, 3) || inRect({ x, z }, T, 1)) continue;
      if (ember && LAVA_POOLS.some((l) => Math.hypot(x - l.x, z - l.z) < l.r * 1.25)) { pos.setY(i, -0.12); continue; } // 용암이 땅에 묻히지 않게 웅덩이는 살짝 파낸다
      pos.setY(i, (Math.sin(x * 0.7 + z * 0.3) * Math.cos(z * 0.55 - x * 0.2) + 1) * 0.07);
    }
    geo.computeVertexNormals();
    const detail = groundDetail(ember ? 'ember' : snow ? 'snow' : 'vale');
    detail.repeat.set(w / 5, d / 5);
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, bumpMap: detail, bumpScale: snow ? 0.6 : 1.4, roughness: snow ? 0.8 : 0.96 }));
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 풀 덤불 (인스턴싱) — 고원에서는 서리 맺힌 마른 풀
    const blade = new THREE.ConeGeometry(0.07, 0.5, 3); blade.translate(0, 0.25, 0);
    const n = ember ? 1400 : snow ? 2200 : 5200;
    const tuft = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    let k = 0;
    while (k < n) {
      const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ);
      if (onPath({ x, z }, 2.5)) continue;
      if (snow && inRect({ x, z }, LAKE, -1)) continue;
      const pl = map.town.plaza;
      if (inRect({ x, z }, T) && (Math.hypot(x - pl.x, z - pl.z) < 13 || Math.abs(x - pl.x) < 3.5 || (!snow && (Math.abs(z - 44) < 3 || Math.abs(z - 62) < 3 || Math.abs(z - 72) < 2.6)))) continue;
      p.set(x, 0, z);
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.7, rnd() * 6, (rnd() - 0.5) * 0.7));
      sc.set(1, 0.6 + rnd() * 1.1, 1);
      tuft.setMatrixAt(k, m.compose(p, q, sc));
      const grave = z < gz;
      if (ember) tuft.setColorAt(k, c.setHSL(0.06 + rnd() * 0.03, 0.3, 0.14 + rnd() * 0.1));
      else if (snow) tuft.setColorAt(k, c.setHSL(0.58, 0.12, 0.62 + rnd() * 0.2));
      else tuft.setColorAt(k, c.setHSL(grave ? 0.1 + rnd() * 0.04 : 0.2 + rnd() * 0.06, grave ? 0.25 : 0.45, grave ? 0.3 + rnd() * 0.12 : 0.22 + rnd() * 0.14));
      k++;
    }
    tuft.receiveShadow = true;
    this.scene.add(tuft);

    // 들꽃 (숲 풀밭) · 자갈 (길가·묘지·고원)
    const flowerGeo = new THREE.IcosahedronGeometry(0.09, 0); flowerGeo.translate(0, 0.32, 0);
    const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.32, 3); stemGeo.translate(0, 0.16, 0);
    const flowerN = snow || ember ? 0 : 1600;
    const flowers = new THREE.InstancedMesh(mergeGeos(flowerGeo, stemGeo), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: true }), Math.max(1, flowerN));
    const pebbles = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), 1400);
    const FLOWER = [0xe8d050, 0xd86a8a, 0xb8a8ff, 0xf0f0e0, 0xff9a4a];
    let fk = 0, pk = 0;
    for (let guard = 0; guard < 20000 && (fk < flowerN || pk < 1400); guard++) {
      const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ);
      const near = onPath({ x, z }, 4.2), inT = inRect({ x, z }, T, 1);
      if (inT && !near) continue;
      if (pk < 1400 && (near || z < gz || snow || ember) && rnd() < 0.6) {
        q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3)); const k2 = 0.3 + rnd() * 0.8;
        pebbles.setMatrixAt(pk, m.compose(p.set(x, 0.03, z), q, sc.set(k2, k2 * 0.6, k2)));
        pebbles.setColorAt(pk++, c.setHSL(snow ? 0.6 : 0.08, 0.08, snow ? 0.3 + rnd() * 0.15 : ember ? 0.08 + rnd() * 0.08 : 0.16 + rnd() * 0.12));
        continue;
      }
      if (fk < flowerN && !near && z > gz + 4 && !inT) {
        // 꽃은 무리 지어 핀다
        const col = FLOWER[Math.floor(Math.abs(Math.sin(Math.floor(x / 9) * 12.9 + Math.floor(z / 9) * 78.2)) * FLOWER.length)];
        for (let j = 0; j < 4 && fk < flowerN; j++) {
          q.setFromEuler(new THREE.Euler(0, rnd() * 6, (rnd() - 0.5) * 0.4)); const k2 = 0.7 + rnd() * 0.6;
          flowers.setMatrixAt(fk, m.compose(p.set(x + (rnd() - 0.5) * 1.4, 0, z + (rnd() - 0.5) * 1.4), q, sc.set(k2, k2, k2)));
          flowers.setColorAt(fk++, c.setHex(col).multiplyScalar(0.8 + rnd() * 0.3));
        }
      }
    }
    flowers.count = fk; pebbles.count = pk;
    pebbles.receiveShadow = true;
    if (fk) this.scene.add(flowers);
    this.scene.add(pebbles);
  }

  addProps(props: Game['props']) {
    const stat = new THREE.Group();
    for (const pr of props) {
      if (pr.model === 'tent' || pr.model === 'lava') continue;
      const t = pr.h ?? (pr.model === 'crypt' ? 6 : pr.model === 'pillar' ? 4.2 : propType(pr.model)?.h ?? 2);
      const o = cloneProp(pr.model, t * pr.scale);
      o.position.set(pr.pos.x, 0, pr.pos.z);
      o.rotation.y = pr.rot;
      if (pr.pos.x > 200) frostify(o);
      // 키 큰 나무는 합치지 않고 따로 둔다: 주인공을 가리면 반투명하게 하기 위해
      if (t * pr.scale >= 3.2 && pr.model !== 'crypt') { this.scene.add(o); this.tall.push({ o, x: pr.pos.x, z: pr.pos.z, h: t * pr.scale, fade: 1, mats: null }); }
      else stat.add(o);
    }
    for (const d of makeDecor()) {
      const o = cloneProp(d.model, (DECOR_H[d.model] ?? 0.5) * d.scale);
      o.position.set(d.pos.x, 0, d.pos.z); o.rotation.y = d.rot;
      if (d.pos.x > 200) frostify(o);
      stat.add(o);
    }
    // 천막: 세모 기둥 모양 천 + 기둥
    for (const t of TENTS) {
      // 네모뿔 천막 + 꼭대기 장대
      const tent = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.4, 4, 1, true).translate(0, 1.2, 0),
        new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }));
      tent.position.set(t.x, 0, t.z); tent.rotation.y = t.rot + Math.PI / 4;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5).translate(0, 2.6, 0), new THREE.MeshStandardMaterial({ color: 0x4a3626 }));
      pole.position.copy(tent.position);
      stat.add(pole);
      stat.add(tent);
    }
    // 모닥불: 통나무 + 불꽃 (불빛은 등불 조명을 빌려 쓴다)
    for (const f of CAMPFIRES) {
      for (let i = 0; i < 4; i++) {
        const log = cloneProp('nature:log', 0.35);
        log.position.set(f.x + Math.sin(i * 1.57) * 0.45, 0, f.z + Math.cos(i * 1.57) * 0.45); log.rotation.y = i * 1.57 + 0.3; log.scale.multiplyScalar(0.7);
        stat.add(log);
      }
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(0xff8a30).multiplyScalar(2.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      flame.position.set(f.x, 0.8, f.z); flame.scale.setScalar(1.8);
      this.scene.add(flame);
      this.fires.push({ pos: new THREE.Vector3(f.x, 0.5, f.z), flame });
    }
    // 고갯길: 표지판 + 길이 막혀 있을 때의 바위 더미
    for (const ps of PASSES) {
      const sign = label(ps.name, ps.id === 'toFrost' ? '동쪽 고갯길' : '서쪽 고갯길', '#cfe8ff', 0.8);
      sign.position.set(ps.sign.x, 3.6, ps.sign.z);
      this.scene.add(sign);
      if (!ps.flag) continue;
      const pile = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const r = cloneProp(i % 2 ? 'nature:rock_largeA' : 'nature:rock_tallB', 1.4 + (i % 3) * 0.5);
        r.position.set(ps.sign.x + 3 + (i % 2) * 1.2, 0, ps.sign.z - 3 + i * 1.2); r.rotation.y = i;
        pile.add(r);
      }
      this.scene.add(pile);
      this.passRubble.push(pile);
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
    const city = buildCity(this.scene);
    stat.add(city.stat);
    for (const b of city.tall) this.tall.push({ ...b, fade: 1, mats: null });
    this.cars = city.cars; this.cityOrb = city.orb;
    town.lights.push(...city.lights);
    this.scene.add(bake(stat));
    this.npcs = buildNpcs(this.scene);
    // 마을 등불 · 무덤 입구 횃불: 조명 2개를 가장 가까운 등불 자리로 옮겨 쓴다 (조명 수가 많으면 모바일이 느려짐)
    this.lampSpots = [...town.lights.map(([x, z]) => new THREE.Vector3(x, 2.6, z)), ...BOSSES.flatMap((b) => [new THREE.Vector3(b.home.x - 4, 4.5, b.home.z + 6), new THREE.Vector3(b.home.x + 4, 4.5, b.home.z + 6)]),
      ...CAMPFIRES.map((f) => new THREE.Vector3(f.x, 1.4, f.z))];
    // 묘지: 석판 바닥 + 돌기둥 화로 (불빛은 같은 조명 묶음을 빌려 쓴다. PC는 4개, 휴대폰은 2개)
    this.scene.add(graveFloor());
    const gt = graveTorches(this.scene);
    this.scene.add(gt.bowls); this.graveFlames = gt.flames; this.lampSpots.push(...gt.lights);
    // 황무지 용암 · 심연의 문
    const lava = buildLava(), gates = buildAbyssGates();
    this.scene.add(lava.group, gates.group);
    this.realmMats = [...lava.mats, ...gates.mats];
    this.lampSpots.push(...lava.glow, ...gates.lights);
    for (let i = 0; i < (LOW_END ? 2 : 4); i++) {
      const l = new THREE.PointLight(0xff8a3a, 0, 14, 1.6);
      l.userData.base = 6;
      this.scene.add(l); this.flicker.push(l);
    }
  }

  // 떠다니는 잿가루 — 지역 분위기
  private buildAsh() {
    const n = 600, arr = new Float32Array(n * 3), rnd = seeded(11);
    for (let i = 0; i < n; i++) { arr[i * 3] = (rnd() - 0.5) * 50; arr[i * 3 + 1] = rnd() * 18; arr[i * 3 + 2] = (rnd() - 0.5) * 50; }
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
    this.heroCls = g.player.cls.id;
    this.scene.add(this.hero.root);
    this.monsters.forEach((r) => this.dropRig(r.root)); this.monsters.clear();
    this.corpses.forEach((r) => this.dropRig(r.root)); this.corpses = [];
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
    this.camera.position.set(this.camTarget.x + sh, 10.3 * dist, this.camTarget.z + 8 * dist + sh);
    this.camera.lookAt(this.camTarget.x, 1, this.camTarget.z);
    this.sun.position.set(this.camTarget.x - 12, 24, this.camTarget.z + 10);
    this.sun.target.position.copy(this.camTarget);
    this.torch.position.set(p.pos.x - 1, 4.5, p.pos.z + 1.5);
    // 골짜기: 떠다니는 잿가루 (이야기가 끝나면 그친다) · 고원: 내리는 눈 (서리 군주가 쓰러지면 약해진다)
    const here = mapOf(p.pos);
    if (here.modern) {
      driveCars(this.cars, dt, new THREE.Vector3(p.pos.x, 0, p.pos.z));
      if (this.cityOrb) { this.cityOrb.position.y = 3.7 + Math.sin(t * 1.5) * 0.25; this.cityOrb.rotation.y = t * 0.6; }
    }
    const snowy = here.snow, am = this.ash.material as THREE.PointsMaterial;
    am.color.setHex(snowy ? 0xeef4ff : 0xffa060); am.size = snowy ? 0.13 : 0.08;
    am.opacity = here.modern || here.theme === 'dungeon' ? 0 : here.theme === 'ember' ? 1 : snowy ? (g.flags.has('frostLordDead') ? 0.35 : 0.9) : g.flags.has('ashEnd') ? 0 : 0.8;
    am.blending = snowy ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.ash.visible = am.opacity > 0;
    this.ash.position.set(this.camTarget.x, snowy ? -((t * 1.6) % 6) : 0, this.camTarget.z);
    this.ash.rotation.y = t * (snowy ? 0.05 : 0.02);
    const pv = new THREE.Vector3(p.pos.x, 0, p.pos.z);
    const spots = [...this.lampSpots, ...(here.theme === 'dungeon' ? this.dview.torches : [])].sort((a, b) => a.distanceToSquared(pv) - b.distanceToSquared(pv));
    this.flicker.forEach((l, i) => {
      const sp = spots[i];
      if (!sp) return;
      l.position.copy(sp);
      const far = Math.max(0, Math.min(1, (sp.distanceTo(pv) - 14) / 8)); // 멀어지면 서서히 꺼진다
      l.intensity = l.userData.base * (1 - far) * (0.85 + Math.sin(t * 13 + i * 2) * 0.08 + Math.random() * 0.07);
    });
    // 지역 분위기를 천천히 바꾼다
    const zid = zoneAt(p.pos).id;
    const clear = (mapOf(p.pos).snow ? g.flags.has('frostLordDead') : g.flags.has('ashEnd')) ? CLEAR_SKY[zid] : undefined;
    const target = { ...(AMBIENCE[zid] ?? AMBIENCE.forest), ...(clear ?? {}) }, k = 1 - Math.pow(0.3, dt);
    this.amb.near += (target.near - this.amb.near) * k; this.amb.far += (target.far - this.amb.far) * k;
    this.amb.hemi += (target.hemi - this.amb.hemi) * k; this.amb.sun += (target.sun - this.amb.sun) * k;
    this.fogColor.lerp(new THREE.Color(target.fog), k);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.fogColor); (this.scene.background as THREE.Color).copy(this.fogColor);
    fog.near = this.amb.near; fog.far = this.amb.far;
    this.hemi.intensity = this.amb.hemi; this.sun.intensity = this.amb.sun;
    const tint = GRADE_TINT[zid] ?? GRADE_TINT.forest, gu = this.grade.uniforms;
    (gu.tint.value as THREE.Vector3).lerp(tint, k);
    gu.hurt.value += ((p.hp < p.maxHp * 0.3 && !p.dead ? 1 : 0) - gu.hurt.value) * Math.min(1, dt * 3);
    gu.time.value = t;
    this.torch.intensity = inSafe(p.pos) ? 6 : 9;
    // 마을 간판은 마을 근처에서만 (카메라 앞을 가리지 않게)
    const showSigns = p.pos.z > mapOf(p.pos).town.rect.minZ - 1;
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
      const near = Math.abs(n.def.pos.x - p.pos.x) < 30 && Math.abs(n.def.pos.z - p.pos.z) < 30 && npcVisible(n.def, g.flags);
      const qm = near ? g.npcMark(n.def.id) : '';
      n.rig.root.visible = n.name.visible = near;
      n.mark.visible = near && !qm; n.qOffer.visible = qm === '!'; n.qTalk.visible = qm === '?';
      if (!near) continue;
      n.rig.anim.update(dt);
      const hl = this.highlightNpc === n.def.id;
      const bob = Math.sin(t * 3 + n.def.pos.x) * 0.1;
      n.mark.position.y = 3.3 + bob;
      n.mark.material.opacity = hl ? 1 : 0.75;
      n.mark.scale.setScalar(hl ? 1.15 : 0.9).multiply(new THREE.Vector3(3.2, 1, 1));
      for (const q of [n.qOffer, n.qTalk]) { q.position.y = 3.45 + bob * 1.5; q.scale.set(3.2 * 1.25, 1.25, 1).multiplyScalar(hl ? 1.15 : 1); }
    }

    if (this.hero) this.animateHero(g, dt);
    this.syncMonsters(g, dt);
    this.syncProjectiles(g);
    this.syncDrops(g.drops, t);
    this.updateCorpses(dt);
    this.syncWorldFx(g, t, dt);
    this.syncQuestFx(g, t, dt);
    const buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.vfx.update(dt, buf.y / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)), this.camera.quaternion);
    this.cullRigs();
    this.updateFlies(g, t);
    flickerFlames(this.graveFlames, t, pv);
    const zg = zoneAt(p.pos).id;
    this.groundFog.update(t, this.camTarget, zg === 'crypt' ? 1 : zg === 'grave' ? 0.85 : zg === 'abyss' ? 0.55 : zg === 'citadel' ? 0.45 : 0, dt);
    for (const m of this.realmMats) m.uniforms.time.value = t;
    if (here.theme === 'dungeon') this.dview.update(t, pv);
    this.heroAt.copy(pv);
    this.gore.update(dt, (q, col, size) => this.vfx.smoke.emit(q.clone(), { color: col, size, life: 0.25, alpha: 0.8 }));
    this.fadeOccluders(g, dt);
    this.adapt();
    this.bloom.enabled = this.useBloom;
    this.composer.render(dt);
  }

  // ───── 주인공 움직임: 실제 사람처럼 ─────
  // · 속도에 따라 걷기/달리기/질주를 고르고, 원래 동작의 보폭 속도에 맞춰 재생해 발이 미끄러지지 않게
  // · 몸은 정해진 속도 이상으로 홱 돌지 않고, 가속하면 앞으로 · 돌면 안쪽으로 기울어진다
  // · 달리면서 공격하면 다리는 계속 달리고 상체만 휘두른다 (HumanAnimator)
  private animateHero(g: Game, dt: number) {
    const h = this.hero!, p = g.player, mo = this.heroMo, anim = h.anim as HumanAnimator;
    h.root.position.set(p.pos.x, 0, p.pos.z);
    this.lastHeroPos.copy(h.root.position);
    const speed = p.dead ? 0 : Math.hypot(p.vel.x, p.vel.z);
    const k = dt > 0 ? 1 - Math.exp(-dt * 10) : 0;
    const acc = dt > 0 ? (speed - mo.speed) / dt : 0;
    mo.acc += (acc - mo.acc) * k; mo.speed = speed;
    // 몸 돌리기: 최대 회전 속도 제한 (공격 중에는 더 빠르게 몸을 튼다)
    const before = h.root.rotation.y;
    let d = p.facing - before;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const maxTurn = (anim.busy || p.whirl ? 22 : 11) * dt;
    const turn = Math.max(-maxTurn, Math.min(maxTurn, d * (dt > 0 ? 1 - Math.exp(-dt * 16) : 0)));
    h.root.rotation.y = p.whirl ? p.facing : before + turn;
    const yawRate = dt > 0 ? turn / dt : 0;
    // 기울기: 앞뒤(가속·속도) · 좌우(회전 × 속도)
    const pitchT = p.dead ? 0 : Math.max(-0.12, Math.min(0.2, speed * 0.016 + mo.acc * 0.006));
    const rollT = p.dead ? 0 : Math.max(-0.22, Math.min(0.22, -yawRate * speed * 0.012));
    const lk = dt > 0 ? 1 - Math.exp(-dt * 7) : 0;
    mo.pitch += (pitchT - mo.pitch) * lk; mo.roll += (rollT - mo.roll) * lk;
    if (h.body) { h.body.rotation.x = mo.pitch; h.body.rotation.z = mo.roll; }
    // 걸음걸이
    const moving = speed > 0.3 && !p.dead;
    anim.moving = moving;
    const fight = !inSafe(p.pos) && g.monsters.some((m) => Math.abs(m.pos.x - p.pos.x) + Math.abs(m.pos.z - p.pos.z) < 12);
    if (!moving) anim.loop(fight ? COMBAT_IDLE[p.cls.id] : HA.idle, 1, 0.3);
    else if (speed < 2.2) anim.loop(HA.walk, Math.max(0.7, Math.min(1.8, speed / GAIT.walk)));
    else if (speed < 6.1) anim.loop(HA.run, Math.max(0.75, Math.min(1.4, speed / GAIT.jog)));
    else anim.loop(HA.sprint, Math.max(0.8, Math.min(1.5, speed / GAIT.sprint)));
    mo.comboT -= dt;
    anim.update(dt);
    const stealth = p.stealth > 0;
    for (const m of h.mats) {
      m.transparent = stealth; m.opacity = stealth ? 0.3 : 1;
      m.emissive.setRGB(p.hitFlash * 0.6, p.hitFlash * 0.1 + (p.guard > 0 ? 0.12 : 0), p.guard > 0 ? 0.35 : 0);
    }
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
      const startAtk = m.windup > 0 && r.windup <= 0, hit = m.hitFlash >= 0.99;
      if (look.type === 'beast') {
        // 늑대: 걷기·달리기 + 몸 전체로 덤벼들기 · 움찔하기
        const sc = look.height * (m.elite ? 1.25 : 1);
        if (speed > 2.6) r.anim.loop('Run', Math.max(0.6, speed / (sc * 5.5))); else if (speed > 0.3) r.anim.loop('Walk', Math.max(0.6, speed / (sc * 1.8))); else r.anim.loop('Survey', 1);
        if (startAtk) r.lunge = 1;
        if (hit) r.flinch = 1;
        r.lunge = Math.max(0, r.lunge - dt * 2.6); r.flinch = Math.max(0, r.flinch - dt * 4);
        const ph = r.lunge > 0 ? Math.sin((1 - r.lunge) * Math.PI) : 0;
        if (r.body) {
          r.body.position.z = ph * 0.7 * sc;
          r.body.position.y = ph * 0.25 * sc;
          r.body.rotation.x = -ph * 0.3;
          r.body.rotation.z = Math.sin(r.flinch * Math.PI * 3) * 0.18 * r.flinch;
        }
      } else {
        const idle = look.type === 'human' ? look.idle : 'Idle_Combat';
        const walk = look.type === 'human' ? (speed > 2.4 ? look.walk : 'Walk_Loop') : look.walk;
        const ws = look.type === 'human' ? (speed > 2.4 ? speed / GAIT.jog : speed / GAIT.walk) : look.walkSpeed * Math.max(0.6, speed / m.speed);
        if (speed > 0.3) r.anim.loop(walk, Math.max(0.6, Math.min(1.6, ws))); else r.anim.loop(idle);
        if (startAtk) r.anim.play(look.attack, look.attackSpeed);
        else if (hit && !r.anim.busy) r.anim.play(look.type === 'human' ? HA.hit : 'Hit_A', 1.8);
      }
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
        if (r.type === 'kay') r.anim.die('Death_C_Skeletons', 1.3);
        else if (r.type === 'human') r.anim.die(HA.death, 1.2);
        else { r.anim.loop('Survey', 0); r.lunge = 0; }
        if (r.bar) r.bar.visible = false;
        for (const mat of r.mats) mat.emissive.setRGB(0, 0, 0);
        const df = this.deathFrom.get(id); this.deathFrom.delete(id);
        if (df) { const l = Math.hypot(df.x, df.z) || 1; r.root.userData.kb = new THREE.Vector3(df.x / l, 0, df.z / l).multiplyScalar(df.shatter ? 7 : 4.5); }
        this.corpses.push(r);
      } else this.dropRig(r.root);
    }
  }

  // 쓰러진 몬스터: 무너지는 동작(늑대는 옆으로 쓰러짐) 후 땅으로 가라앉는다
  // 주인공을 가리는 키 큰 나무는 반투명하게 (카메라는 남쪽 위에서 내려다본다)
  private tall: { o: THREE.Object3D; x: number; z: number; h: number; w?: number; box?: THREE.Box3; fade: number; mats: THREE.Material[] | null }[] = [];
  private occRay = new THREE.Ray();
  private cars: Car[] = [];
  private flies!: THREE.Points;
  private cityOrb: THREE.Object3D | null = null;
  private fadeOccluders(g: Game, dt: number) {
    const p = g.player.pos, k = Math.min(1, dt * 7);
    // 건물: 카메라 → 주인공(머리·가슴·발) 시선이 건물 상자를 지나면 흐리게
    const eye = this.camera.position, hit = new THREE.Vector3();
    const targets = [1.7, 1, 0.2].map((y) => new THREE.Vector3(p.x, y, p.z));
    for (const tr of this.tall) {
      const w = tr.w ?? 0, dz = tr.z - p.z, dx = Math.abs(tr.x - p.x);
      if (dx > 6 + w || dz < -3 - w || dz > 14 + w) { if (tr.fade === 1) continue; }
      // 건물(w>0)은 앞면 기준으로, 나무는 줄기 기준으로 카메라와 주인공 사이에 있는지 본다
      const hide = tr.box
        ? targets.some((tg) => { const d = tg.distanceTo(eye); this.occRay.set(eye, tg.clone().sub(eye).normalize()); return !!this.occRay.intersectBox(tr.box!, hit) && hit.distanceTo(eye) < d - 0.5; })
        : dz > -1.2 && dz < tr.h / 1.25 + 1.2 && dx < 1.6 + tr.h * 0.18;
      const want = hide ? (tr.box ? 0.16 : 0.28) : 1;
      if (Math.abs(tr.fade - want) < 0.005) continue;
      if (!tr.mats) {
        tr.mats = [];
        tr.o.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const cl = (Array.isArray(m.material) ? m.material : [m.material]).map((mt) => mt.clone());
          m.material = Array.isArray(m.material) ? cl : cl[0];
          tr.mats!.push(...cl);
        });
      }
      tr.fade += (want - tr.fade) * k;
      if (Math.abs(tr.fade - want) < 0.01) tr.fade = want;
      for (const mt of tr.mats) { mt.transparent = tr.fade < 1; mt.opacity = tr.fade; mt.depthWrite = tr.fade >= 1 || !!tr.box; }
    }
  }

  // 반딧불(숲) · 도깨비불(묘지): 주인공 주변을 떠다니는 빛
  private buildFlies() {
    const n = 70, a = new Float32Array(n * 3), rnd = seeded(8);
    for (let i = 0; i < n; i++) { a[i * 3] = (rnd() - 0.5) * 44; a[i * 3 + 1] = 0.4 + rnd() * 2.6; a[i * 3 + 2] = (rnd() - 0.5) * 34; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    g.userData.base = a.slice();
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: TEX.glow, size: 0.45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xc8ff6a }));
    pts.frustumCulled = false;
    this.scene.add(pts);
    return pts;
  }
  private updateFlies(g: Game, t: number) {
    const z = zoneAt(g.player.pos).id, kind = z === 'forest' || z === 'camp' ? 1 : z === 'grave' || z === 'crypt' || z === 'ruins' ? 2 : 0;
    this.flies.visible = kind > 0;
    if (!kind) return;
    const mt = this.flies.material as THREE.PointsMaterial;
    mt.color.setHex(kind === 1 ? 0xd8ff6a : 0x7ac8ff); mt.size = kind === 1 ? 0.42 : 0.6;
    const pos = this.flies.geometry.attributes.position as THREE.BufferAttribute, base = this.flies.geometry.userData.base as Float32Array;
    // 주인공 둘레 44×34m 안에서 감싸 돌기 (가장자리를 넘으면 반대편에 나타남)
    const cx = this.camTarget.x, cz = this.camTarget.z, wrap = (v: number, c: number, span: number) => c + ((((v - c) % span) + span * 1.5) % span) - span / 2;
    for (let i = 0; i < pos.count; i++) {
      const ph = i * 1.7;
      pos.setXYZ(i, wrap(base[i * 3] + Math.sin(t * 0.4 + ph) * 1.6, cx, 44), base[i * 3 + 1] + Math.sin(t * 0.9 + ph * 2) * 0.5, wrap(base[i * 3 + 2] + Math.cos(t * 0.33 + ph) * 1.6, cz, 34));
    }
    pos.needsUpdate = true;
    // 깜빡임은 전체 투명도로
    mt.opacity = 0.55 + Math.sin(t * 2.3) * 0.25;
  }

  // 뼈대 있는 모델은 자동 화면 밖 제외가 안 되므로 직접 숨긴다 (그림자 계산도 함께 줄어든다)
  private frustum = new THREE.Frustum();
  private cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.6);
  private cullRigs() {
    this.camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const vis = (o: THREE.Object3D, r = 2.6) => {
      this.cullSphere.center.set(o.position.x, o.position.y + 1, o.position.z); this.cullSphere.radius = r;
      o.visible = this.frustum.intersectsSphere(this.cullSphere);
    };
    for (const r of this.monsters.values()) vis(r.root, 4);
    for (const r of this.corpses) vis(r.root, 3);
  }

  // 사라진 몬스터의 GPU 자원 정리: 뼈대 텍스처 · 복제한 재질 · 개체 전용 도형
  private dropRig(root: THREE.Object3D) {
    this.scene.remove(root);
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) m.skeleton.dispose();
      if (!(m as THREE.Mesh).isMesh) return;
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => mt.dispose());
      if (m.userData.own) m.geometry.dispose();
    });
  }

  private updateCorpses(dt: number) {
    this.corpses = this.corpses.filter((r) => {
      r.deadT += dt;
      r.anim.update(dt);
      r.head?.scale.setScalar(0.62);
      if (r.type === 'beast' && r.body) {
        const f = Math.min(1, r.deadT / 0.35);
        r.body.rotation.z = f * f * Math.PI / 2; r.body.position.set(0, 0, 0); r.body.rotation.x = 0;
      }
      // 맞은 방향으로 밀려나며 쓰러진다
      const kb = r.root.userData.kb as THREE.Vector3 | undefined;
      if (kb) { r.root.position.addScaledVector(kb, dt); kb.multiplyScalar(Math.pow(0.004, dt)); }
      if (r.deadT > 5.5) r.root.position.y -= dt * 0.5;
      if (r.deadT > 7.5) { this.dropRig(r.root); return false; }
      return true;
    });
  }

  // ───── 퀘스트 표시: 채집할 것은 빛나는 구슬, 가야 할 곳은 금빛 기둥 ─────
  private syncQuestFx(g: Game, t: number, dt: number) {
    const p = g.player, want = new Set<string>();
    for (const tg of g.questTargets()) {
      if (Math.abs(tg.pos.x - p.pos.x) > 45 || Math.abs(tg.pos.z - p.pos.z) > 45) continue;
      if (NPCS.some((n) => n.pos === tg.pos)) continue; // NPC는 머리 위 표시로 충분
      const key = `${tg.id}:${tg.pos.x.toFixed(1)},${tg.pos.z.toFixed(1)}`;
      want.add(key);
      let o = this.qMarks.get(key);
      if (!o) {
        o = new THREE.Group();
        const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(0xffd860).multiplyScalar(2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
        orb.scale.setScalar(1.1); orb.position.y = 0.9;
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 9, 12, 1, true).translate(0, 4.5, 0),
          new THREE.MeshBasicMaterial({ map: TEX.column, color: 0xffc84a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        o.add(orb, beam);
        o.position.set(tg.pos.x, 0, tg.pos.z);
        this.scene.add(o); this.qMarks.set(key, o);
      }
      const orb = o.children[0] as THREE.Sprite;
      orb.position.y = 0.9 + Math.sin(t * 3 + tg.pos.x) * 0.15;
      if (Math.random() < dt * 6) this.vfx.glow.emit(new THREE.Vector3(tg.pos.x + (Math.random() - 0.5), 0.4, tg.pos.z + (Math.random() - 0.5)), { color: new THREE.Color(0xffd860).multiplyScalar(1.6), size: 0.22, life: 1, vel: new THREE.Vector3(0, 1.4, 0) });
    }
    for (const [k, o] of this.qMarks) if (!want.has(k)) { this.scene.remove(o); this.qMarks.delete(k); }
    // 모닥불 일렁임
    for (const f of this.fires) {
      if (Math.abs(f.pos.x - p.pos.x) > 40 || Math.abs(f.pos.z - p.pos.z) > 40) continue;
      f.flame.scale.setScalar(1.6 + Math.sin(t * 17 + f.pos.x) * 0.15 + Math.random() * 0.2);
      if (Math.random() < dt * 14) this.vfx.sparks({ x: f.pos.x, z: f.pos.z }, 0xff8a30, 1, 0.4, 0.4, 2.2, 0.15, 0.8, -1);
    }
    // 고갯길 바위: 길이 열리면 사라진다
    for (const r of this.passRubble) r.visible = !g.flags.has('passOpen');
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
          const r = d.item!.rarity;
          if (r !== 'common') {
            const tall = r === 'set' || r === 'legendary' ? 11 : r === 'rare' ? 8 : 5;
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.32, tall, 10, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: r === 'magic' ? 0.3 : 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
            beam.position.y = tall / 2 - 0.3; o.add(beam);
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
            ring.rotation.x = -Math.PI / 2; ring.position.y = -0.26; ring.name = 'ring'; o.add(ring);
          }
        }
        this.drops.set(d.id, o); this.scene.add(o);
      }
      const pop = Math.min(1, d.age / 0.35);
      o.position.set(d.pos.x, 0.3 + Math.sin(pop * Math.PI) * 1.2 + Math.sin(t * 3 + d.id) * 0.06, d.pos.z);
      o.children[0].rotation.y = t * 2.5;
      const ring = o.getObjectByName('ring');
      if (ring) { const k = 1 + 0.15 * Math.sin(t * 4 + d.id); ring.scale.set(k, k, k); ring.position.y = 0.04 - o.position.y; }
    }
    for (const [id, o] of this.drops) if (!alive.has(id)) { this.scene.remove(o); disposeAll(o); this.drops.delete(id); }
  }

  // ───────── 사건 처리 ─────────
  handle(e: GameEvent) {
    if (e.type === 'fx') this.spawnFx(e);
    if (e.type === 'cast' && this.hero) {
      const cls = this.hero.anim as HumanAnimator, mo = this.heroMo;
      let a = SKILL_ANIM[e.skill];
      if (!a) { const sk = skillById(classById(this.heroCls), e.skill); if (sk) a = skillAnim(this.heroCls, sk); }
      if (/^[wram]0$/.test(e.skill)) { // 기본 공격: 연속으로 누르면 다음 동작으로 이어진다
        const list = COMBO[this.heroCls];
        if (mo.comboT <= 0) mo.combo = 0;
        a = list[mo.combo % list.length]; mo.combo++; mo.comboT = 1.1;
      }
      if (a) cls.play(a[0], a[1], 0.08, a[2] ?? {});
    }
    if (e.type === 'death') {
      this.killed.add(e.id);
      const undead = e.kind ? MONSTERS[e.kind].family === 'undead' : false;
      const shatter = e.boss || Math.random() < 0.18;
      this.gore.death(e.pos, this.heroAt, undead, e.boss ? 2.2 : 1, shatter);
      this.deathFrom.set(e.id, { x: e.pos.x - this.heroAt.x, z: e.pos.z - this.heroAt.z, shatter });
      this.vfx.sparks(e.pos, e.boss ? 0xff5a2a : undead ? 0xd8d0c0 : 0x8a0a06, e.boss ? 80 : 14, e.boss ? 7 : 3, 1, 2, 0.3, 0.7);
      this.vfx.puff(e.pos, undead ? 0x7a7068 : 0x4a0806, e.boss ? 20 : shatter ? 8 : 3, 0.8, 1.1, 0.9);
      if (e.boss) this.shake = 1.2;
    }
    if (e.type === 'damage' && !e.toPlayer && e.amount > 0) this.gore.hit(e.pos, this.heroAt, false);
    if (e.type === 'damage' && e.toPlayer) {
      this.shake = Math.max(this.shake, 0.2);
      // 피격: 상체만 움찔 (달리던 다리는 멈추지 않는다). 머리·가슴 중 무작위
      if (this.hero && !this.hero.anim.busy) this.hero.anim.play(Math.random() < 0.5 ? HA.hit : 'Hit_Head', 1.5, 0.06, { upper: true });
    }
    if (e.type === 'playerDied') this.hero?.anim.die(HA.death);
    if (e.type === 'teleport') this.snap = true;
    if (e.type === 'floor') { const f = dungeon(); if (f) this.dview.build(f); }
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
      case 'field': v.field(pos, c, r, e.t ?? 5, e.style); break;
      case 'holy': v.holy(pos, c, r); break;
      case 'bolt': v.strike(pos, c, r); break;
      case 'advance': v.advance(pos, c); break;
    }
  }
}

function lerpAngle(a: number, b: number, k: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

// 고원의 소품: 눈과 서리를 덮어쓴 색으로 (재질은 원본마다 하나씩만 만들어 합치기 성능 유지)
const frostMats = new Map<THREE.Material, THREE.Material>();
function frostify(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    let f = frostMats.get(m.material);
    if (!f) {
      const mm = (m.material as THREE.MeshStandardMaterial).clone();
      mm.color.lerp(new THREE.Color(0xe8f0fa), 0.55);
      frostMats.set(m.material, mm); f = mm;
    }
    m.material = f;
  });
}

function disposeAll(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => mt.dispose());
  });
}

// 꽃 머리 + 줄기를 한 도형으로 (머리는 흰색, 줄기는 초록 정점색 — 인스턴스 색이 곱해진다)
function mergeGeos(head: THREE.BufferGeometry, stem: THREE.BufferGeometry) {
  const paint = (g: THREE.BufferGeometry, col: THREE.Color) => {
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g.index ? g.toNonIndexed() : g;
  };
  const h = paint(head, new THREE.Color(1, 1, 1)), st = paint(stem, new THREE.Color(0.35, 0.6, 0.25));
  for (const g of [h, st]) g.deleteAttribute('uv');
  return mergeGeometries([h, st])!;
}

// 바닥 세부 질감: 풀잎·흙알갱이·작은 돌 점무늬 (5m마다 반복, 정점색에 곱해진다)
// 땅 질감: 색(밝기 곱하기)과 요철(범프)을 같은 캔버스에서 만든다.
// 실사 스캔 텍스처(Quixel 등)를 받을 수 없어서, 자갈·풀잎·갈라짐을 직접 그린다.
function groundDetail(theme: 'vale' | 'snow' | 'ember') {
  const S = LOW_END ? 256 : 512, k = S / 256, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const x = cv.getContext('2d')!, rnd = seeded(theme === 'snow' ? 91 : theme === 'ember' ? 47 : 19);
  const snow = theme === 'snow', ember = theme === 'ember';
  x.fillStyle = 'rgb(224,224,224)'; x.fillRect(0, 0, S, S);
  const wrap = (px: number, py: number, r: number, f: (ox: number, oy: number) => void) => {
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) if (px + ox > -r && px + ox < S + r && py + oy > -r && py + oy < S + r) f(px + ox, py + oy);
  };
  // 큰 얼룩
  for (let i = 0; i < 40; i++) {
    const r = (20 + rnd() * 50) * k, v = 190 + rnd() * 60, px = rnd() * S, py = rnd() * S;
    wrap(px, py, r, (cx, cy) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(${v},${v},${v},0.35)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); });
  }
  // 갈라진 땅 (황무지)
  if (ember) for (let i = 0; i < 26; i++) {
    let px = rnd() * S, py = rnd() * S, a = rnd() * Math.PI * 2;
    x.strokeStyle = `rgba(40,40,40,${0.5 + rnd() * 0.4})`; x.lineWidth = (1 + rnd() * 1.6) * k;
    x.beginPath(); x.moveTo(px, py);
    for (let s = 0; s < 8; s++) { a += (rnd() - 0.5) * 1.2; px += Math.cos(a) * 9 * k; py += Math.sin(a) * 9 * k; x.lineTo(px, py); }
    x.stroke();
  }
  // 자갈: 아래쪽 그림자 + 위쪽 하이라이트로 둥근 돌처럼
  for (let i = 0; i < (snow ? 60 : ember ? 260 : 140); i++) {
    const r = (1.2 + rnd() * (ember ? 3.6 : 2.6)) * k, px = rnd() * S, py = rnd() * S, v = 150 + rnd() * 90, rot = rnd() * 3;
    wrap(px, py, r + 2, (cx, cy) => {
      x.save(); x.translate(cx, cy); x.rotate(rot);
      x.fillStyle = 'rgba(30,30,30,0.55)'; x.beginPath(); x.ellipse(r * 0.25, r * 0.35, r * 1.1, r * 0.8, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.ellipse(-r * 0.3, -r * 0.25, r * 0.45, r * 0.3, 0, 0, Math.PI * 2); x.fill();
      x.restore();
    });
  }
  // 풀잎 / 눈 결정 / 재 가루
  for (let i = 0; i < (snow ? 900 : ember ? 1200 : 2600) * k * k; i++) {
    const px = rnd() * S, py = rnd() * S, v = snow ? 235 + rnd() * 20 : ember ? 110 + rnd() * 120 : 150 + rnd() * 105, len = (snow || ember ? 1 + rnd() * 2 : 2 + rnd() * 5) * k, a = rnd() * Math.PI;
    x.strokeStyle = `rgba(${v},${v},${v},${0.5 + rnd() * 0.5})`; x.lineWidth = snow ? 1 : 1 + rnd();
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
  }
  // 흙알갱이
  for (let i = 0; i < 1400 * k * k; i++) { const v = 120 + rnd() * 120; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace; // 곱하기용 밝기 값 (색 공간 변환 없이)
  t.anisotropy = 8;
  return t;
}
