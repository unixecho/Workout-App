/**
 * The 3D trainer's skeleton. A pose says where hips, hands and feet are;
 * elbows and knees are solved (two-bone IK), so limbs keep their length in
 * every frame of every exercise. Pure maths: no three.js here, so all 98
 * exercises can be checked by a unit test.
 *
 * Space: metres. x = the way the person faces, y = up, z = their right.
 */
export type V3 = [number, number, number];

export interface Pose {
  h: [number, number, number?]; // hip centre
  l: number; // torso lean from upright, degrees: + forward, - back
  s?: number; // sideways lean
  t?: number; // torso twist
  c?: number; // spine: + rounded, - arched (metres at mid-back)
  n?: number; // neck: + chin down
  sh?: [number, number]; // shoulders forward / up (shrug, roll)
  hand?: V3; handL?: V3; // in the room
  hr?: V3; hrL?: V3; // or relative to the chest: [forward, up, out]
  foot?: V3; footL?: V3; // ankle
  toe?: number; toeL?: number; // foot pitch
  ep?: V3; epL?: V3; // which way elbows point
  kp?: V3; kpL?: V3; // which way knees point
}

export interface Limb { root: V3; mid: V3; end: V3; bend: V3 }
export interface Skeleton {
  hip: V3; spine: V3; chest: V3; neck: V3; head: V3;
  up: V3; front: V3; right: V3;
  arms: [Limb, Limb]; legs: [Limb, Limb]; // right, left
  toes: [V3, V3];
}

export const SIZE = { torso: 0.5, upperArm: 0.3, forearm: 0.27, thigh: 0.43, shin: 0.43, foot: 0.17, shoulder: 0.19, hip: 0.1 } as const;

const rad = (d: number) => (d * Math.PI) / 180;
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => add(a, b, -1);
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.sqrt(dot(a, a));
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: V3, b: V3, k: number): V3 => add(a, sub(b, a), k);
const flip = (v: V3): V3 => [v[0], v[1], -v[2]];

function limb(root: V3, target: V3, upper: number, lower: number, pole: V3): Limb {
  const to = sub(target, root);
  const dist = Math.min(upper + lower - 0.002, Math.max(Math.abs(upper - lower) + 0.01, len(to)));
  const dir = unit(to);
  // The pole's part at right angles to the limb is the way the joint points.
  let bend = add(pole, dir, -dot(pole, dir));
  if (len(bend) < 1e-3) bend = add([0.1, 1, 0.05], dir, -dot([0.1, 1, 0.05], dir));
  bend = unit(bend);
  const along = (upper * upper - lower * lower + dist * dist) / (2 * dist);
  const off = Math.sqrt(Math.max(0, upper * upper - along * along));
  return { root, mid: add(add(root, dir, along), bend, off), end: add(root, dir, dist), bend };
}

export function solve(p: Pose): Skeleton {
  const hip: V3 = [p.h[0], p.h[1], p.h[2] ?? 0];
  const l = rad(p.l), s = rad(p.s ?? 0), tw = rad(p.t ?? 0);
  const up: V3 = [Math.sin(l) * Math.cos(s), Math.cos(l) * Math.cos(s), Math.sin(s)];
  const front0: V3 = [Math.cos(l), -Math.sin(l), 0];
  const right0 = unit(cross(front0, up));
  const front = unit(add(front0, right0, Math.tan(tw)));
  const right = unit(cross(front, up));
  const chest = add(add(add(hip, up, SIZE.torso), front, p.sh?.[0] ?? 0), up, p.sh?.[1] ?? 0);
  const spine = add(mix(hip, chest, 0.48), front, -(p.c ?? 0));
  // Head follows the upper spine, so a rounded back also drops the head.
  const upper = unit(sub(chest, spine));
  const neckUp = unit(add(add(upper, up), front, Math.tan(rad(p.n ?? 0) * 0.7)));
  const neck = add(chest, neckUp, 0.09);
  const head = add(chest, neckUp, 0.25);

  const place = (hr: V3 | undefined, side: 1 | -1): V3 | null => (hr ? add(add(add(chest, front, hr[0]), up, hr[1]), right, hr[2] * side) : null);
  const handR = place(p.hr, 1) ?? p.hand ?? place([0.03, -0.55, 0.24], 1)!;
  const handL = place(p.hrL, -1) ?? p.handL ?? (p.hr ? place(p.hr, -1)! : p.hand ? flip(p.hand) : place([0.03, -0.55, 0.24], -1)!);
  const footR = p.foot ?? [0, 0.07, 0.12];
  const footL = p.footL ?? flip(footR);
  const ep = p.ep ?? [-1, -0.4, 0.35];
  const kp = p.kp ?? [1, 0, 0.12];
  const arms: [Limb, Limb] = [
    limb(add(chest, right, SIZE.shoulder), handR, SIZE.upperArm, SIZE.forearm, ep),
    limb(add(chest, right, -SIZE.shoulder), handL, SIZE.upperArm, SIZE.forearm, p.epL ?? flip(ep)),
  ];
  const legs: [Limb, Limb] = [
    limb(add(hip, [0, 0, SIZE.hip]), footR, SIZE.thigh, SIZE.shin, kp),
    limb(add(hip, [0, 0, -SIZE.hip]), footL, SIZE.thigh, SIZE.shin, p.kpL ?? flip(kp)),
  ];
  const toe = (at: V3, deg: number): V3 => add(at, [Math.cos(rad(deg)) * SIZE.foot, Math.sin(rad(deg)) * SIZE.foot - (deg === 0 ? 0.03 : 0), 0]);
  return { hip, spine, chest, neck, head, up, front, right, arms, legs, toes: [toe(legs[0].end, p.toe ?? 0), toe(legs[1].end, p.toeL ?? p.toe ?? 0)] };
}

type Key = keyof Pose;
/** Blend of two poses; fields only one of them has come from that one. */
export function blend(a: Pose, b: Pose, k: number): Pose {
  const out: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<Key>) {
    const x = a[key] ?? (typeof b[key] === "number" ? 0 : b[key]);
    const y = b[key] ?? (typeof a[key] === "number" ? 0 : a[key]);
    if (x === undefined || y === undefined) continue;
    if (typeof x === "number" && typeof y === "number") out[key] = x + (y - x) * k;
    else {
      const [from, to] = [x as number[], y as number[]];
      out[key] = Array.from({ length: Math.max(from.length, to.length) }, (_, i) => (from[i] ?? 0) + ((to[i] ?? 0) - (from[i] ?? 0)) * k);
    }
  }
  return out as unknown as Pose;
}
/** The same moment with left and right swapped. */
export const swap = (p: Pose): Pose => ({
  ...p,
  foot: p.footL && flip(p.footL), footL: p.foot && flip(p.foot),
  hand: p.handL && flip(p.handL), handL: p.hand && flip(p.hand),
  hr: p.hrL, hrL: p.hr, toe: p.toeL, toeL: p.toe,
  kp: p.kpL ? flip(p.kpL) : p.kp, kpL: p.kp && flip(p.kp),
});

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
/**
 * Where a looping move is at time 0..1. Two poses: go, hold, come back. More:
 * a cycle through all of them.
 */
export function poseAt(frames: Pose[], time: number, flow: boolean): Pose {
  if (frames.length === 2) {
    const k = flow ? ease(time < 0.5 ? time * 2 : 2 - time * 2) : time < 0.4 ? ease(time / 0.4) : time < 0.58 ? 1 : ease(1 - (time - 0.58) / 0.42);
    return blend(frames[0], frames[1], k);
  }
  const at = time * frames.length;
  const i = Math.floor(at) % frames.length;
  return blend(frames[i], frames[(i + 1) % frames.length], flow ? at - Math.floor(at) : ease(at - Math.floor(at)));
}
