import type { Input } from '../core/types';

// 키보드 + 터치(가상 조이스틱, 버튼)를 하나의 Input으로 합친다.
export class Controls {
  private keys = new Set<string>();
  private stick = { x: 0, z: 0 };
  private stickId: number | null = null;
  private held = { attack: false, skills: [false, false, false, false, false, false], potion: false };
  private taps = { skills: [false, false, false, false, false, false], potion: false, interact: false, portal: false };
  onToggleAuto = () => {};

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.repeat && (e.code === 'KeyT')) return;
      this.keys.add(e.code);
      if (e.code === 'KeyT') this.onToggleAuto();
      if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) this.taps.interact = true;
      if (e.code === 'KeyP' && !e.repeat) this.taps.portal = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    const zone = document.getElementById('stickZone')!, base = document.getElementById('stick')!, knob = document.getElementById('knob')!;
    let cx = 0, cy = 0;
    const R = 55;
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      this.stickId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const zr = zone.getBoundingClientRect();
      // 누른 곳으로 조이스틱이 따라온다 (플로팅 조이스틱)
      base.style.left = `${e.clientX - zr.left - 65}px`;
      base.style.bottom = `${zr.bottom - e.clientY - 65}px`;
      cx = e.clientX; cy = e.clientY;
      base.classList.add('on');
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.stick = l < 8 ? { x: 0, z: 0 } : { x: dx / R, z: dy / R };
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null; this.stick = { x: 0, z: 0 };
      knob.style.transform = ''; base.style.left = ''; base.style.bottom = '';
      base.classList.remove('on');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    const hold = (id: string, set: (v: boolean) => void, tap?: () => void) => {
      const el = document.getElementById(id)!;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); set(true); tap?.(); el.classList.add('press'); });
      const up = () => { set(false); el.classList.remove('press'); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold('btnAttack', (v) => (this.held.attack = v));
    [0, 1, 2, 3, 4, 5].forEach((i) => hold(`sk${i}`, (v) => (this.held.skills[i] = v), () => (this.taps.skills[i] = true)));
    hold('btnPotion', (v) => (this.held.potion = v), () => (this.taps.potion = true));
    document.getElementById('btnAuto')!.addEventListener('click', () => this.onToggleAuto());
    document.getElementById('btnPortal')!.addEventListener('click', () => (this.taps.portal = true));
    document.getElementById('btnTalk')!.addEventListener('click', () => (this.taps.interact = true));
  }

  read(): Input {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    if (x || z) { const l = Math.hypot(x, z); x /= l; z /= l; } else { x = this.stick.x; z = this.stick.z; }
    const skill = (i: number) => this.held.skills[i] || this.taps.skills[i] || k.has(`Digit${i + 1}`) || k.has(`Numpad${i + 1}`);
    const input: Input = {
      move: { x, z },
      attack: this.held.attack || k.has('Space') || k.has('KeyJ'),
      skills: [0, 1, 2, 3, 4, 5].map(skill),
      potion: this.held.potion || this.taps.potion || k.has('KeyF'),
      interact: this.taps.interact,
      portal: this.taps.portal,
    };
    this.taps = { skills: [false, false, false, false, false, false], potion: false, interact: false, portal: false };
    return input;
  }

}
