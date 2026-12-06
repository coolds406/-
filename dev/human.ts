import * as THREE from 'three';
import { loadAll } from '../src/render/assets';
import { GRIPS, HERO_LOOK, HUMAN_FILES, makeHuman } from '../src/render/models';
const q = new URLSearchParams(location.search);
const anim = q.get('a') ?? 'Idle_Loop', t = Number(q.get('t') ?? 0.3), view = q.get('v') ?? 'front';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight);
document.getElementById('v')!.appendChild(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color(0x556070);
s.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 5, 4); s.add(d);
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
if (view === 'top') { cam.position.set(0, 14, 11); cam.lookAt(0, 1, 0); } else { cam.position.set(0, 1.2, 9); cam.lookAt(0, 1, 0); }
const g = new THREE.GridHelper(10, 10); s.add(g);
(async () => {
  await loadAll(HUMAN_FILES, () => {});
  const ids = ['warrior', 'rogue', 'archer', 'mage'] as const;
  const rots = q.get('rots')?.split(';').map((r) => r.split(',').map(Number) as [number, number, number]);
  ids.forEach((id, i) => {
    const look = { ...HERO_LOOK[id] };
    if (rots) { const g = [...GRIPS[q.get('g') as keyof typeof GRIPS]] as typeof GRIPS.swordR; g[3] = rots[i]; look.weapons = [g]; look.base = 'm'; look.outfit = 'o_ranger_m'; look.hair = ['hair_buzzed']; }
    const h = makeHuman(look);
    h.root.position.x = (i - 1.5) * 1.6;
    if (view === 'side') h.root.rotation.y = Math.PI / 2;
    s.add(h.root);
    h.anim.play(anim, 1);
    h.anim.update(t);
  });
  r.render(s, cam);
  document.body.classList.add('done');
})();
