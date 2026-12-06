import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

// 3D 모델 불러오기 · 복제 · 애니메이션 재생.
// 모델 출처: KayKit (Kay Lousberg) — CC0, 상업적 이용 가능.
const loader = new GLTFLoader();
const cache = new Map<string, GLTF>();
const pending = new Map<string, Promise<GLTF>>();

export function load(name: string): Promise<GLTF> {
  if (cache.has(name)) return Promise.resolve(cache.get(name)!);
  if (!pending.has(name)) {
    // 모델은 .glb 를 base64로 감싼 .json 파일로 배포된다 (tools/build-assets.mjs 참고)
    pending.set(name, fetch(`models/${name}.json`)
      .then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); })
      .then((j: { data: string }) => {
        const bin = Uint8Array.from(atob(j.data), (c) => c.charCodeAt(0));
        return loader.parseAsync(bin.buffer, '');
      })
      .then((g) => {
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
        });
        if (name === 'nature') recolorNature(g.scene);
        cache.set(name, g);
        return g;
      }));
  }
  return pending.get(name)!;
}

// Kenney Nature Kit의 밝은 파스텔 색을 어두운 판타지 분위기에 맞게 바꾼다
const NATURE_COLORS: Record<string, number> = {
  woodBark: 0x5e4330, woodBarkDark: 0x4a3426, woodInner: 0xa88a64, grass: 0x4a6b2c, leafsDark: 0x2f4f2a,
  stone: 0x7c7a72, colorTan: 0xb89a6a, colorRed: 0x9a3a2e,
};
function recolorNature(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const c = NATURE_COLORS[mat.name];
    if (c !== undefined) mat.color.setHex(c);
  });
}

export async function loadAll(names: string[], progress: (done: number, total: number) => void) {
  let done = 0;
  await Promise.all(names.map((n) => load(n).then(() => progress(++done, names.length))));
}

export const get = (name: string) => cache.get(name);

// 뼈대가 있는 캐릭터 복제 (각자 따로 움직이도록)
export function cloneChar(name: string, height: number) {
  const g = cache.get(name)!;
  const obj = SkeletonUtils.clone(g.scene) as THREE.Object3D;
  const holder = new THREE.Group();
  holder.add(obj);
  obj.scale.setScalar(height / charHeight(name));
  // 피격 번쩍임을 개체별로 주기 위해 재질 복제
  const mats: THREE.MeshStandardMaterial[] = [];
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      m.material = mat; mats.push(mat);
    }
  });
  return { holder, model: obj, mats, clips: g.animations };
}

const heights = new Map<string, number>();
function charHeight(name: string) {
  if (!heights.has(name)) {
    const g = cache.get(name)!;
    // 머리 뼈 높이로 키를 잰다 (무기·모자 때문에 바운딩박스는 부정확)
    g.scene.updateMatrixWorld(true);
    const head = g.scene.getObjectByName('head');
    const box = new THREE.Box3().setFromObject(g.scene);
    const h = head ? head.getWorldPosition(new THREE.Vector3()).y * 1.25 : box.max.y - box.min.y;
    heights.set(name, h || 2.4);
  }
  return heights.get(name)!;
}

// 정적인 소품: 높이를 맞춰 복제
export function cloneProp(name: string, height: number) {
  let src: THREE.Object3D | undefined;
  if (name.includes(':')) { const [pk, pc] = name.split(':'); src = cache.get(pk)?.scene.getObjectByName(pc); }
  else src = cache.get(name)?.scene;
  if (!src) return new THREE.Group();
  const o = src.clone(true);
  o.position.set(0, 0, 0);
  o.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o);
  const h = Math.max(0.01, box.max.y - box.min.y);
  const k = height / h;
  o.scale.multiplyScalar(k);
  o.position.y = -box.min.y * k; // 바닥에 딱 붙게
  const wrap = new THREE.Group();
  wrap.add(o);
  return wrap;
}

// ───────── 사람 캐릭터 조립 (Quaternius Universal: 같은 뼈대의 몸 + 옷 + 머리카락) ─────────
export interface HumanSpec {
  base: 'm' | 'f';
  outfit: string;            // o_ranger_m 등
  hair?: string[];           // hair_long 등
  tint?: number;             // 옷 색
  hairColor?: number;
  hood?: boolean;            // 레인저 두건 표시
  height?: number;
}

const headGeo = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
function headOnly(m: THREE.SkinnedMesh) {
  const src = m.geometry;
  if (!headGeo.has(src)) {
    const keep = new Set(m.skeleton.bones.map((b, i) => (/^(Head|neck_01)$/i.test(b.name) ? i : -1)).filter((i) => i >= 0));
    const si = src.getAttribute('skinIndex'), sw = src.getAttribute('skinWeight');
    const headW = (v: number) => { let w = 0; for (let k = 0; k < 4; k++) if (keep.has(si.getComponent(v, k))) w += sw.getComponent(v, k); return w; };
    const idx = src.getIndex()!, out: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      if (headW(a) + headW(b) + headW(c) > 1.2) out.push(a, b, c);
    }
    const g = src.clone(); g.setIndex(out);
    headGeo.set(src, g);
  }
  m.geometry = headGeo.get(src)!;
}

function rebind(mesh: THREE.SkinnedMesh, bones: Map<string, THREE.Bone>) {
  const sk = mesh.skeleton;
  const nb = sk.bones.map((b) => bones.get(b.name) ?? b);
  mesh.bind(new THREE.Skeleton(nb, sk.boneInverses.map((m) => m.clone())), mesh.bindMatrix.clone());
}

export function composeHuman(spec: HumanSpec) {
  const base = cache.get(`h_base_${spec.base}`)!;
  const model = SkeletonUtils.clone(base.scene) as THREE.Object3D;
  const bones = new Map<string, THREE.Bone>();
  model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); });
  const armature = model.getObjectByName('Armature') ?? model;
  // 몸 메시는 머리·목만 남긴다 (옷 아래로 몸이 비쳐 보이는 것 방지)
  model.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && /Superhero/i.test(m.name)) headOnly(m); });
  const tint = spec.tint !== undefined ? new THREE.Color(spec.tint) : null;
  for (const part of [spec.outfit, ...(spec.hair ?? [])]) {
    const g = cache.get(part);
    if (!g) continue;
    const meshes: THREE.SkinnedMesh[] = [];
    g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    for (const src of meshes) {
      if (!spec.hood && /Hood/.test(src.name)) continue;
      const m = src.clone() as THREE.SkinnedMesh;
      const isCloth = part === spec.outfit;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mt) => {
        const c = (mt as THREE.MeshStandardMaterial).clone();
        // 옷이 몸보다 살짝 앞에 그려지게 (몸이 옷을 뚫고 나오는 것 방지)
        if (isCloth) { c.polygonOffset = true; c.polygonOffsetFactor = -2; c.polygonOffsetUnits = -4; }
        if (isCloth && tint && !/Regular|Superhero/.test(c.name)) c.color.multiply(tint);
        if (!isCloth && spec.hairColor !== undefined) c.color.setHex(spec.hairColor);
        return c;
      });
      m.material = Array.isArray(m.material) ? mats : mats[0];
      armature.add(m);
      rebind(m, bones);
    }
  }
  const holder = new THREE.Group();
  holder.add(model);
  model.scale.setScalar((spec.height ?? 1.8) / 1.81);
  const mats: THREE.MeshStandardMaterial[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true; m.frustumCulled = false;
    const list = Array.isArray(m.material) ? m.material : [m.material];
    const cl = list.map((mt) => (mats.includes(mt as THREE.MeshStandardMaterial) ? mt : (mt as THREE.MeshStandardMaterial).clone()));
    m.material = Array.isArray(m.material) ? cl : cl[0];
    cl.forEach((c) => mats.push(c as THREE.MeshStandardMaterial));
  });
  return { holder, model, mats, clips: cache.get('h_anims')?.animations ?? [] };
}

// 묶음 파일(village, nature, weapons)에서 조각 하나를 꺼낸다
export function piece(pack: string, name: string): THREE.Object3D | null {
  const src = cache.get(pack)?.scene.getObjectByName(name);
  return src ? src.clone(true) : null;
}

// 조각을 원하는 크기(가장 긴 변 길이)로 맞춰 꺼낸다
const pieceSize = new Map<string, THREE.Vector3>();
export function pieceSized(pack: string, name: string, longest: number) {
  const o = piece(pack, name);
  if (!o) return null;
  const key = `${pack}:${name}`;
  if (!pieceSize.has(key)) { o.position.set(0, 0, 0); o.updateMatrixWorld(true); pieceSize.set(key, new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3())); }
  const s = pieceSize.get(key)!;
  o.scale.multiplyScalar(longest / Math.max(s.x, s.y, s.z));
  return o;
}
export function pieceBox(pack: string, name: string) {
  const o = piece(pack, name);
  if (!o) return new THREE.Box3();
  o.position.set(0, 0, 0); o.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(o);
}

export function attach(model: THREE.Object3D, bone: string, item: string, scale = 1, rot?: THREE.Euler) {
  const slot = model.getObjectByName(bone);
  const g = cache.get(item);
  if (!slot || !g) return;
  const w = g.scene.clone(true);
  w.scale.setScalar(scale);
  if (rot) w.rotation.copy(rot);
  slot.add(w);
}

// ───────── 애니메이션 ─────────
export class Animator {
  mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private cur: THREE.AnimationAction | null = null;
  private baseName = '';
  private onceAct: THREE.AnimationAction | null = null;
  dead = false;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c));
    this.mixer.addEventListener('finished', (e) => {
      if (e.action !== this.onceAct || this.dead) return;
      this.onceAct = null;
      this.fade(this.actions.get(this.baseName) ?? null, 0.2);
    });
  }

  has(name: string) { return this.actions.has(name); }
  get busy() { return !!this.onceAct; }

  private fade(next: THREE.AnimationAction | null, t: number) {
    if (!next || next === this.cur) return;
    next.reset().setEffectiveWeight(1).fadeIn(t).play();
    if (this.cur) this.cur.fadeOut(t);
    this.cur = next;
  }

  // 반복 동작 (대기·달리기)
  loop(name: string, speed = 1) {
    const a = this.actions.get(name);
    if (!a) return;
    a.setLoop(THREE.LoopRepeat, Infinity);
    a.timeScale = speed;
    if (this.baseName === name) return;
    this.baseName = name;
    if (!this.onceAct && !this.dead) this.fade(a, 0.2);
  }

  // 한 번만 재생하는 동작 (공격·피격·사망)
  play(name: string, speed = 1, fade = 0.08) {
    const a = this.actions.get(name);
    if (!a || this.dead) return;
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.timeScale = speed;
    if (this.cur === a) { a.reset().play(); this.onceAct = a; return; }
    this.fade(a, fade);
    this.onceAct = a;
  }

  die(name: string, speed = 1) {
    this.play(name, speed, 0.1);
    this.dead = true;
  }

  revive() {
    this.dead = false; this.onceAct = null;
    const base = this.actions.get(this.baseName);
    if (base) { this.cur?.stop(); this.cur = null; this.fade(base, 0.1); }
  }

  update(dt: number) { this.mixer.update(dt); }
}
