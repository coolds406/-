import type { Vec } from './types';
export const v = (x = 0, z = 0): Vec => ({ x, z });
export const len = (a: Vec) => Math.hypot(a.x, a.z);
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, z: a.z - b.z });
export const norm = (a: Vec): Vec => { const l = len(a) || 1; return { x: a.x / l, z: a.z / l }; };
export const fromAngle = (a: number): Vec => ({ x: Math.sin(a), z: Math.cos(a) });
export const angleOf = (a: Vec) => Math.atan2(a.x, a.z);
export const angleDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
