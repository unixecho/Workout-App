import { swap, type Pose, type V3 } from "./solver";

/**
 * Every exercise as poses. `bad` is what the common mistake looks like; it is
 * offered only when the exercise's own list of mistakes contains it (`says`),
 * so picture and words always agree.
 */
export type Held = "bar" | "ez" | "handle" | "db" | "goblet" | "band";
export type Prop =
  | { box: [x: number, y: number, z: number, w: number, h: number, d: number, tilt?: number] }
  | { rod: [x: number, y: number, length: number] } // across the body
  | { rails: [y: number, z: number] } // along the body, both sides
  | { cable: V3; thick?: boolean } // from here to the hands
  | { cables: V3 }; // one per hand, mirrored
export interface Move {
  k: Pose[];
  dur?: number; // seconds per loop
  flow?: boolean; // no pause at the end position
  held?: Held;
  props?: Prop[];
  bad?: { says: RegExp; k: Partial<Pose>[] };
  view?: number; // camera azimuth, degrees; 0 = side-on
  roll?: number; // the whole body tipped on its side
}

const STAND: Pose = { h: [0, 0.92], l: 0, foot: [0, 0.07, 0.12] };
const SEAT: Prop = { box: [0, 0.2, 0, 0.42, 0.4, 0.42] };
const BACK: Prop = { box: [-0.2, 0.78, 0, 0.07, 0.72, 0.36, 4] };
const sit = (p: Partial<Pose>): Pose => ({ h: [0, 0.5], l: 0, foot: [0.43, 0.07, 0.15], ...p });
const LOW: Pose = { h: [-0.28, 0.5], l: 36, foot: [0, 0.07, 0.17], kp: [1, 0, 0.35] };
const KNEES_IN: Partial<Pose>[] = [{}, { kp: [1, 0, -0.75], c: 0.03 }];

const squat = (hr: V3, more: Partial<Move> = {}, low: Partial<Pose> = {}, both: Partial<Pose> = {}): Move => ({
  k: [{ ...STAND, foot: LOW.foot, kp: LOW.kp, hr, ...both }, { ...LOW, hr, ...both, ...low }],
  bad: { says: /knees? cav|knees? coll/i, k: KNEES_IN }, view: 38, ...more,
});
const PLANK: Pose = { h: [-0.46, 0.42], l: 70, hand: [0, 0.04, 0.28], foot: [-1.26, 0.125, 0.08], toe: -75, kp: [0.2, -1, 0], ep: [-1, 0.3, 0.6] };
const LIE: Pose = { h: [0, 0.12], l: -90, ep: [0, 0.3, 1], foot: [0.42, 0.07, 0.14], kp: [0.2, 1, 0] };
const FOURS: Pose = { h: [0, 0.48], l: 84, hand: [0.5, 0.04, 0.19], foot: [-0.42, 0.08, 0.11], toe: 184, kp: [0.4, -1, 0] };
const HANG: Pose = { h: [0, 1.195], l: 0, hand: [0.02, 2.25, 0.32], foot: [-0.25, 0.42, 0.08], toe: -50, kp: [1, 0, 0], ep: [0, -1, 0.6] };
const HIGH_BAR: Prop = { rod: [0.02, 2.25, 1.5] };
const step = (a: Partial<Pose>, b: Partial<Pose> = {}): Pose[] => { const p = { ...STAND, ...a, ...b }; return [p, swap(p)]; };

export const MOVES: Record<string, Move> = {
  // ── squats and legs
  squat: squat([0.42, -0.06, 0.12]),
  backsquat: squat([-0.07, 0.05, 0.34], { held: "bar" }),
  frontsquat: squat([0.13, 0.03, 0.17], { held: "bar", bad: { says: /elbows drop/i, k: [{ ep: [0.1, -1, 0] }, { ep: [0.1, -1, 0], l: 44, c: 0.06 }] } }, { h: [-0.2, 0.48], l: 22 }, { ep: [1, 0.15, 0.1] }),
  goblet: squat([0.2, -0.16, 0.05], { held: "goblet" }, { h: [-0.24, 0.48], l: 28 }),
  smithsquat: squat([-0.07, 0.05, 0.34], { held: "bar", props: [{ box: [-0.06, 1.1, 0.78, 0.05, 2.2, 0.05] }, { box: [-0.06, 1.1, -0.78, 0.05, 2.2, 0.05] }] }, { h: [-0.2, 0.5], l: 20 }),
  hacksquat: {
    k: [{ h: [-0.1, 0.9], l: -14, foot: [0.18, 0.07, 0.15], hr: [0.08, 0.02, 0.24], kp: [1, 0, 0.3] }, { h: [0.0, 0.46], l: -14, foot: [0.18, 0.07, 0.15], hr: [0.08, 0.02, 0.24], kp: [1, 0.2, 0.3] }],
    props: [{ box: [-0.24, 0.95, 0, 0.07, 1.7, 0.4, 14] }], bad: { says: /knees? cav/i, k: [{}, { kp: [1, 0, -0.75] }] }, view: 38,
  },
  legpress: {
    k: [{ h: [0, 0.42], l: -42, foot: [0.74, 0.82, 0.15], toe: 70, kp: [0, 1, 0.3], hand: [0.02, 0.4, 0.3] }, { h: [0, 0.42], l: -42, foot: [0.46, 0.68, 0.15], toe: 70, kp: [0, 1, 0.3], hand: [0.02, 0.4, 0.3] }],
    props: [{ box: [0, 0.16, 0, 0.5, 0.3, 0.4] }, { box: [-0.3, 0.62, 0, 0.09, 0.8, 0.4, 42] }], bad: { says: /hips lift/i, k: [{}, { h: [0.05, 0.54], l: -36, c: 0.07 }] }, view: 25,
  },
  lunge: {
    k: [{ h: [0, 0.8], l: 4, foot: [0.42, 0.07, 0.11], footL: [-0.42, 0.16, -0.11], toeL: -50, kpL: [0.7, -1, 0] }, { h: [0, 0.5], l: 6, foot: [0.42, 0.07, 0.11], footL: [-0.42, 0.16, -0.11], toeL: -50, kpL: [0.7, -1, 0] }],
    bad: { says: /collaps|cav/i, k: [{}, { kp: [1, 0, -0.95], l: 18 }] }, view: 38,
  },
  reverselunge: {
    k: [{ ...STAND, footL: [0, 0.07, -0.12], toeL: 0, kpL: [1, 0, -0.1] }, { h: [-0.12, 0.5], l: 6, foot: [0.28, 0.07, 0.11], footL: [-0.56, 0.16, -0.11], toeL: -50, kpL: [0.7, -1, 0] }],
    bad: { says: /short/i, k: [{}, { h: [0.02, 0.6], foot: [0.12, 0.07, 0.11], footL: [-0.2, 0.18, -0.11] }] }, view: 25,
  },
  stepup: {
    k: [{ h: [-0.04, 0.88], l: 14, foot: [0.36, 0.47, 0.1], footL: [-0.05, 0.07, -0.1], toeL: 0 }, { h: [0.34, 1.32], l: 2, foot: [0.36, 0.47, 0.1], footL: [0.36, 0.47, -0.1], toeL: 0 }],
    props: [{ box: [0.42, 0.2, 0, 0.5, 0.4, 0.6] }], bad: { says: /knee.*(cav|in)|lean/i, k: [{ l: 38 }, { l: 24 }] }, view: 25,
  },
  wallsit: {
    k: [{ h: [0, 0.5], l: 0, foot: [0.43, 0.07, 0.13], hr: [0.05, -0.5, 0.26] }, { h: [0, 0.495], l: 0, foot: [0.43, 0.07, 0.13], hr: [0.07, -0.5, 0.26] }],
    props: [{ box: [-0.2, 0.8, 0, 0.08, 1.6, 1.2] }], bad: { says: /hands on/i, k: [{ hr: [0.3, -0.42, 0.14], l: 6 }, { hr: [0.3, -0.42, 0.14], l: 6 }] }, dur: 4, flow: true, view: 25,
  },
  jumpsquat: {
    k: [{ ...LOW, hr: [-0.1, -0.5, 0.26] }, { h: [0, 1.14], l: 0, foot: [0, 0.28, 0.12], toe: -55, hr: [0.1, 0.5, 0.2] }],
    dur: 1.7, flow: true, bad: { says: /locked/i, k: [{ h: [0, 0.92], l: 4, kp: [1, 0, 0] }, {}] }, view: 25,
  },
  calfraise: { k: [{ ...STAND }, { ...STAND, h: [0.02, 1.01], foot: [0.04, 0.16, 0.12], toe: -42 }], bad: { says: /ankles? roll|rolling/i, k: [{}, { foot: [0.04, 0.14, 0.22] }] }, view: 20 },
  seatedcalf: { k: [sit({ hr: [0.3, -0.36, 0.14] }), sit({ hr: [0.3, -0.32, 0.14], foot: [0.45, 0.16, 0.15], toe: -42 })], props: [SEAT, { box: [0.38, 0.62, 0, 0.12, 0.08, 0.44] }], bad: { says: /rocking/i, k: [{ l: 12 }, { l: -20 }] }, view: 20 },
  legext: {
    k: [{ h: [0, 0.6], l: -8, foot: [0.45, 0.19, 0.12], kp: [1, 1, 0], hand: [0, 0.6, 0.27] }, { h: [0, 0.6], l: -8, foot: [0.84, 0.64, 0.12], toe: 70, kp: [0, 1, 0], hand: [0, 0.6, 0.27] }],
    props: [{ box: [0.08, 0.26, 0, 0.5, 0.52, 0.42] }, { box: [-0.24, 0.9, 0, 0.07, 0.7, 0.36, 8] }], bad: { says: /momentum|hips/i, k: [{}, { h: [0.08, 0.68], l: -32 }] }, view: 20,
  },
  legcurl: {
    k: [{ h: [0, 0.62], l: 88, foot: [-0.85, 0.62, 0.1], toe: 186, kp: [-0.4, -1, 0], hand: [0.72, 0.42, 0.16], ep: [0, -0.4, 1] }, { h: [0, 0.62], l: 88, foot: [-0.32, 0.98, 0.1], toe: 100, kp: [-1, -0.6, 0], hand: [0.72, 0.42, 0.16], ep: [0, -0.4, 1] }],
    props: [{ box: [0.08, 0.42, 0, 1.15, 0.14, 0.42] }, { box: [0.08, 0.18, 0, 0.12, 0.36, 0.3] }], bad: { says: /hips/i, k: [{}, { h: [-0.02, 0.8], l: 104 }] }, view: 15,
  },
  seatedlegcurl: {
    k: [{ h: [0, 0.6], l: -10, foot: [0.84, 0.62, 0.12], toe: 60, kp: [0, 1, 0], hand: [0.05, 0.62, 0.27] }, { h: [0, 0.6], l: -10, foot: [0.32, 0.22, 0.12], toe: -20, kp: [1, 1, 0], hand: [0.05, 0.62, 0.27] }],
    props: [{ box: [0.08, 0.26, 0, 0.44, 0.52, 0.42] }, { box: [-0.25, 0.9, 0, 0.07, 0.7, 0.36, 10] }], bad: { says: /hips/i, k: [{}, { h: [0.08, 0.72], l: -28 }] }, view: 20,
  },
  abduction: { k: [sit({ foot: [0.43, 0.07, 0.08], kp: [1, 1, 0] }), sit({ foot: [0.38, 0.07, 0.42], kp: [1, 1, 1.3] })], props: [SEAT, BACK], bad: { says: /leaning back|momentum/i, k: [{ l: -8 }, { l: -30 }] }, view: 62 },
  adduction: { k: [sit({ foot: [0.38, 0.07, 0.42], kp: [1, 1, 1.3] }), sit({ foot: [0.43, 0.07, 0.08], kp: [1, 1, 0] })], props: [SEAT, BACK], bad: { says: /wider/i, k: [{ foot: [0.25, 0.07, 0.62], kp: [0.6, 1, 2.2] }, {}] }, view: 62 },
  kickback: {
    k: [{ h: [0, 0.9], l: 38, hand: [0.62, 1.05, 0.2], foot: [0, 0.07, 0.1], footL: [0, 0.07, -0.1], toeL: 0, kpL: [1, 0, 0] }, { h: [0, 0.9], l: 38, hand: [0.62, 1.05, 0.2], foot: [-0.66, 0.5, 0.1], toe: -30, footL: [0, 0.07, -0.1], toeL: 0, kp: [0.4, -1, 0], kpL: [1, 0, 0] }],
    props: [{ rod: [0.62, 1.05, 0.7] }], bad: { says: /arch/i, k: [{}, { c: -0.1, l: 18, foot: [-0.6, 0.66, 0.1] }] }, view: 15,
  },
  legswing: {
    k: [{ ...STAND, foot: [0.6, 0.36, 0.12], toe: 20, footL: [0, 0.07, -0.1], toeL: 0, handL: [0.1, 1.15, -0.55] }, { ...STAND, l: 6, foot: [-0.5, 0.32, 0.12], toe: -40, footL: [0, 0.07, -0.1], toeL: 0, handL: [0.1, 1.15, -0.55] }],
    props: [{ box: [0.1, 0.57, -0.62, 0.5, 1.14, 0.06] }], dur: 1.8, flow: true, bad: { says: /arch/i, k: [{}, { c: -0.1, l: 22 }] }, view: 15,
  },

  // ── hinges
  deadlift: {
    k: [{ h: [-0.24, 0.6], l: 58, foot: [0, 0.07, 0.13], hand: [0.15, 0.33, 0.24], kp: [1, 0, 0.2] }, { ...STAND, hand: [0.1, 0.86, 0.24] }],
    held: "bar", bad: { says: /round/i, k: [{ c: 0.15, l: 66, n: 20 }, { c: 0.05 }] }, view: 22,
  },
  rdl: {
    k: [{ ...STAND, hand: [0.1, 0.86, 0.24] }, { h: [-0.24, 0.84], l: 68, foot: [0, 0.07, 0.12], hand: [0.17, 0.5, 0.24] }],
    held: "bar", bad: { says: /squat/i, k: [{}, { h: [-0.2, 0.52], l: 42, hand: [0.16, 0.33, 0.24] }] }, view: 22,
  },
  pullthrough: {
    k: [{ h: [-0.22, 0.82], l: 66, foot: [0, 0.07, 0.2], hand: [-0.12, 0.5, 0.05] }, { ...STAND, foot: [0, 0.07, 0.2], hand: [0.12, 0.88, 0.05] }],
    props: [{ cable: [-1.3, 0.25, 0] }], bad: { says: /squat/i, k: [{ h: [-0.16, 0.5], l: 34, hand: [-0.02, 0.38, 0.05] }, {}] }, view: 22,
  },
  backext: {
    k: [{ h: [0, 0.86], l: 132, foot: [-0.7, 0.44, 0.1], toe: -30, hr: [0.12, -0.08, 0.02], kp: [0.6, -1, 0] }, { h: [0, 0.86], l: 60, foot: [-0.7, 0.44, 0.1], toe: -30, hr: [0.12, -0.08, 0.02], kp: [0.6, -1, 0] }],
    props: [{ box: [0.02, 0.68, 0, 0.3, 0.12, 0.42, -30] }, { box: [-0.05, 0.32, 0, 0.1, 0.62, 0.1] }, { rod: [-0.78, 0.4, 0.5] }], bad: { says: /hyper/i, k: [{}, { l: 22, c: -0.08 }] }, view: 15,
  },
  hipthrust: {
    k: [{ h: [-0.03, 0.2], l: -57, foot: [0.46, 0.07, 0.15], hand: [0.02, 0.33, 0.27], kp: [0.2, 1, 0.1] }, { h: [0.05, 0.47], l: -92, foot: [0.46, 0.07, 0.15], hand: [0.04, 0.6, 0.27], kp: [0.2, 1, 0.1] }],
    held: "bar", props: [{ box: [-0.62, 0.19, 0, 0.36, 0.38, 1.1] }], bad: { says: /overarch|arch/i, k: [{}, { h: [0.05, 0.54], l: -101, c: -0.1, hand: [0.04, 0.66, 0.27] }] }, view: 15,
  },
  bridge: {
    k: [{ ...LIE, hand: [0.05, 0.04, 0.27] }, { h: [-0.07, 0.4], l: -121, n: 25, ep: [0, 0.3, 1], foot: [0.42, 0.07, 0.14], hand: [0.05, 0.04, 0.27], kp: [0.2, 1, 0] }],
    bad: { says: /arch/i, k: [{}, { h: [-0.05, 0.47], l: -128, c: -0.1 }] }, view: 15,
  },
  bridge1: {
    k: [{ ...LIE, hand: [0.05, 0.04, 0.27], footL: [0.8, 0.42, -0.1], toeL: 60, kpL: [0, 1, 0] }, { h: [-0.07, 0.4], l: -121, n: 25, ep: [0, 0.3, 1], foot: [0.42, 0.07, 0.14], hand: [0.05, 0.04, 0.27], kp: [0.2, 1, 0], footL: [0.66, 0.82, -0.1], toeL: 70, kpL: [0, 1, 0] }],
    bad: { says: /rotat|drop/i, k: [{}, { s: -13, h: [-0.07, 0.36, -0.03], footL: [0.7, 0.6, -0.1] }] }, view: 18,
  },

  // ── pushing
  pushup: { k: [PLANK, { ...PLANK, h: [-0.41, 0.17], l: 86 }], bad: { says: /sag/i, k: [{ h: [-0.44, 0.27], l: 55, c: -0.05 }, { h: [-0.4, 0.09], l: 78, c: -0.04 }] }, view: 15 },
  inclinepushup: {
    k: [{ h: [-0.366, 0.71], l: 47, hand: [0.12, 0.5, 0.26], foot: [-0.99, 0.126, 0.08], toe: -65, kp: [0.4, -1, 0] }, { h: [-0.217, 0.49], l: 65, hand: [0.12, 0.5, 0.26], foot: [-0.99, 0.126, 0.08], toe: -65, kp: [0.4, -1, 0] }],
    props: [{ box: [0.26, 0.23, 0, 0.42, 0.46, 1.0] }], bad: { says: /sag/i, k: [{ h: [-0.3, 0.58], l: 34, c: -0.05 }, { h: [-0.2, 0.38], l: 52, c: -0.05 }] }, view: 15,
  },
  pike: {
    k: [{ h: [-0.3, 0.845], l: 140, hand: [0.32, 0.04, 0.26], foot: [-0.75, 0.12, 0.1], toe: -50, ep: [-0.6, 0.2, 1] }, { h: [-0.2, 0.77], l: 147, hand: [0.32, 0.04, 0.26], foot: [-0.75, 0.12, 0.1], toe: -50, ep: [-0.6, 0.2, 1] }],
    bad: { says: /knees/i, k: [{ h: [-0.36, 0.72], l: 128 }, { h: [-0.3, 0.58], l: 130 }] }, view: 15,
  },
  bench: {
    k: [{ h: [0, 0.54], l: -90, foot: [0.42, 0.07, 0.24], kp: [0.6, 1, 0.2], hand: [-0.42, 1.09, 0.3], ep: [0.4, -0.7, 1] }, { h: [0, 0.54], l: -90, foot: [0.42, 0.07, 0.24], kp: [0.6, 1, 0.2], hand: [-0.36, 0.75, 0.34], ep: [0.4, -0.7, 1] }],
    held: "bar", props: [{ box: [-0.42, 0.36, 0, 1.25, 0.12, 0.3] }, { box: [-0.75, 0.15, 0, 0.08, 0.3, 0.26] }, { box: [-0.05, 0.15, 0, 0.08, 0.3, 0.26] }],
    bad: { says: /flar/i, k: [{ ep: [-0.5, -0.3, 1] }, { ep: [-0.6, 0, 1], hand: [-0.52, 0.76, 0.42] }] }, view: 40,
  },
  inclinebench: {
    k: [{ h: [0, 0.5], l: -50, foot: [0.44, 0.07, 0.2], hand: [-0.28, 1.37, 0.27], ep: [0.3, -0.8, 1] }, { h: [0, 0.5], l: -50, foot: [0.44, 0.07, 0.2], hand: [-0.17, 1.02, 0.34], ep: [0.3, -0.8, 1] }],
    held: "bar", props: [SEAT, { box: [-0.3, 0.62, 0, 0.1, 0.86, 0.32, 50] }], bad: { says: /flar/i, k: [{}, { ep: [-0.8, 0, 1], hand: [-0.34, 1.06, 0.42] }] }, view: 35,
  },
  chestpress: { k: [sit({ l: -4, hr: [0.13, -0.08, 0.3], ep: [-0.7, -0.3, 1] }), sit({ l: -4, hr: [0.53, -0.05, 0.24], ep: [-0.2, -0.6, 1] })], held: "handle", props: [SEAT, BACK], bad: { says: /shrug/i, k: [{ sh: [0.02, 0.07] }, { sh: [0.05, 0.08] }] }, view: 35 },
  dip: {
    k: [{ h: [-0.05, 1.05], l: 8, hand: [0, 1, 0.27], foot: [-0.35, 0.46, 0.07], toe: 220, kp: [1, -0.3, 0], ep: [-1, 0.1, 0.3] }, { h: [-0.09, 0.76], l: 22, hand: [0, 1, 0.27], foot: [-0.44, 0.24, 0.07], toe: 220, kp: [1, -0.3, 0], ep: [-1, 0.1, 0.3] }],
    props: [{ rails: [0.98, 0.27] }], bad: { says: /shoulders/i, k: [{ sh: [0, 0.06], h: [-0.05, 1.0] }, { h: [-0.08, 0.64], sh: [0.06, 0.08], l: 26 }] }, view: 25,
  },
  benchdip: {
    k: [{ h: [0.03, 0.5], l: -5, hand: [-0.15, 0.45, 0.2], foot: [0.77, 0.07, 0.1], toe: 65, kp: [0, 1, 0], ep: [-1, 0.2, 0] }, { h: [0.06, 0.22], l: -5, hand: [-0.15, 0.45, 0.2], foot: [0.77, 0.07, 0.1], toe: 65, kp: [0, 1, 0], ep: [-1, 0.2, 0] }],
    props: [{ box: [-0.34, 0.21, 0, 0.42, 0.42, 1] }], bad: { says: /shrug/i, k: [{}, { sh: [0.05, 0.08], h: [0.12, 0.14] }] }, view: 20,
  },
  press: {
    k: [{ ...STAND, hr: [0.1, 0.05, 0.26], ep: [0.5, -1, 0.2] }, { ...STAND, hr: [0, 0.55, 0.24], ep: [0.5, -0.4, 1] }],
    held: "bar", bad: { says: /lean|arch/i, k: [{}, { h: [0.08, 0.9], l: -18, c: -0.09, hr: [0.12, 0.54, 0.24] }] }, view: 30,
  },
  seatpress: { k: [sit({ l: -4, hr: [0.06, 0.06, 0.32], ep: [0.3, -1, 0.3] }), sit({ l: -4, hr: [0.04, 0.54, 0.22], ep: [0.4, -0.4, 1] })], held: "handle", props: [SEAT, BACK], bad: { says: /arch/i, k: [{}, { h: [0.09, 0.5], l: -16, c: -0.1 }] }, view: 30 },
  landmine: {
    k: [{ ...STAND, l: 8, hand: [0.27, 1.32, 0.05], ep: [-0.2, -1, 0.4] }, { ...STAND, l: 12, h: [0.02, 0.92], hand: [0.56, 1.72, 0.05], ep: [-0.2, -1, 0.4] }],
    props: [{ cable: [1.75, 0.05, 0], thick: true }], bad: { says: /lean/i, k: [{}, { h: [0.08, 0.9], l: -16, c: -0.08, hand: [0.4, 1.74, 0.05] }] }, view: 20,
  },
  fly: { k: [sit({ hr: [0.1, 0, 0.7], ep: [-0.4, -1, 0.2] }), sit({ hr: [0.5, 0, 0.05], ep: [0, -0.7, 1] })], held: "handle", props: [SEAT, BACK], bad: { says: /behind/i, k: [{ hr: [-0.18, 0, 0.7], c: -0.06 }, {}] }, view: 55 },
  cablefly: {
    k: [{ ...STAND, l: 12, foot: [0.18, 0.07, 0.12], footL: [-0.2, 0.07, -0.12], hr: [0.12, 0.08, 0.68], ep: [-0.6, -1, 0.2] }, { ...STAND, l: 12, foot: [0.18, 0.07, 0.12], footL: [-0.2, 0.07, -0.12], hr: [0.48, -0.16, 0.05], ep: [0, -0.7, 1] }],
    props: [{ cables: [-0.25, 1.95, 1.25] }], bad: { says: /press/i, k: [{ hr: [0.12, -0.08, 0.32], ep: [-1, -0.3, 0.6] }, {}] }, view: 55,
  },
  pushdown: {
    k: [{ ...STAND, l: 8, hr: [0.27, -0.14, 0.13], ep: [-1, -1, 0] }, { ...STAND, l: 8, hr: [0.14, -0.53, 0.15], ep: [-1, -1, 0] }],
    held: "handle", props: [{ cable: [0.55, 2.25, 0] }], bad: { says: /lean/i, k: [{ l: 26 }, { l: 38, h: [-0.12, 0.9] }] }, view: 25,
  },
  dipmachine: { k: [sit({ l: 6, hr: [0.16, -0.24, 0.26], ep: [-1, 0.1, 0.2] }), sit({ l: 6, hr: [0.1, -0.53, 0.26], ep: [-1, 0.1, 0.2] })], held: "handle", props: [SEAT, BACK], bad: { says: /shrug/i, k: [{ sh: [0, 0.08] }, { sh: [0.02, 0.08] }] }, view: 25 },
  overheadext: {
    k: [{ ...STAND, l: 10, foot: [0.16, 0.07, 0.12], footL: [-0.18, 0.07, -0.12], hr: [-0.16, 0.22, 0.07], ep: [0.6, 1, 0.1] }, { ...STAND, l: 10, foot: [0.16, 0.07, 0.12], footL: [-0.18, 0.07, -0.12], hr: [0.06, 0.54, 0.07], ep: [0.6, 1, 0.1] }],
    held: "handle", props: [{ cable: [-1.1, 0.7, 0] }], bad: { says: /flar/i, k: [{ ep: [0, 0.4, 1.4] }, { ep: [0, 0.2, 1.4], hr: [0.06, 0.46, 0.07] }] }, view: 40,
  },

  // ── pulling
  row: {
    k: [{ h: [-0.24, 0.84], l: 60, foot: [0, 0.07, 0.13], hand: [0.2, 0.55, 0.24] }, { h: [-0.24, 0.84], l: 60, foot: [0, 0.07, 0.13], hand: [0.03, 0.85, 0.24], ep: [-0.6, 1, 0.2] }],
    held: "bar", bad: { says: /stand|round/i, k: [{ c: 0.04 }, { l: 32, h: [-0.12, 0.88], hand: [0.18, 0.98, 0.24] }] }, view: 22,
  },
  dbrow: {
    k: [{ h: [-0.24, 0.84], l: 62, foot: [0, 0.07, 0.13], hand: [0.2, 0.55, 0.22] }, { h: [-0.24, 0.84], l: 62, foot: [0, 0.07, 0.13], hand: [0.02, 0.84, 0.22], ep: [-0.6, 1, 0.1] }],
    held: "db", bad: { says: /round/i, k: [{ c: 0.13, n: 18 }, { c: 0.13, n: 18 }] }, view: 22,
  },
  cablerow: {
    k: [{ h: [0, 0.35], l: 12, foot: [0.77, 0.36, 0.12], toe: 70, kp: [0, 1, 0], hand: [0.62, 0.76, 0.07] }, { h: [0, 0.35], l: -4, foot: [0.77, 0.36, 0.12], toe: 70, kp: [0, 1, 0], hand: [0.16, 0.62, 0.1], ep: [-1, -0.3, 0.3] }],
    held: "handle", props: [{ box: [-0.1, 0.13, 0, 0.6, 0.26, 0.34] }, { box: [0.86, 0.36, 0, 0.05, 0.36, 0.5] }, { cable: [1.7, 0.62, 0] }], bad: { says: /rock/i, k: [{ l: 40, hand: [0.76, 0.62, 0.07] }, { l: -30, hand: [0.0, 0.62, 0.1] }] }, view: 18,
  },
  machinerow: { k: [sit({ l: 6, hr: [0.55, -0.1, 0.16] }), sit({ l: 0, hr: [0.12, -0.28, 0.24], ep: [-1, -0.2, 0.3] })], held: "handle", props: [SEAT, { box: [0.24, 0.86, 0, 0.08, 0.34, 0.26] }], bad: { says: /lean|chest/i, k: [{}, { l: -20 }] }, view: 20 },
  bandrow: { k: [{ ...STAND, hr: [0.54, -0.12, 0.08] }, { ...STAND, hr: [0.1, -0.26, 0.24], ep: [-1, -0.2, 0.3] }], props: [{ cables: [1.6, 1.2, 0.05] }], bad: { says: /shrug/i, k: [{ sh: [0.03, 0.07] }, { sh: [0, 0.09] }] }, view: 25 },
  pulldown: {
    k: [sit({ l: -4, hand: [0.1, 1.49, 0.42], ep: [0, -1, 0.5] }), sit({ l: -10, hand: [0.1, 1.06, 0.36], ep: [-0.2, -1, 0.4] })],
    held: "handle", props: [SEAT, { cable: [0.12, 2.35, 0] }], bad: { says: /lean/i, k: [{ l: -14 }, { l: -42, hand: [-0.02, 1.0, 0.36] }] }, view: 30,
  },
  pullover: {
    k: [{ ...STAND, h: [-0.06, 0.91], l: 20, hr: [0.42, 0.34, 0.17], ep: [0, -0.5, 1] }, { ...STAND, h: [-0.03, 0.92], l: 12, hr: [0.16, -0.54, 0.17], ep: [0, -0.2, 1] }],
    held: "handle", props: [{ cable: [0.95, 2.25, 0] }], bad: { says: /bend/i, k: [{ hr: [0.27, 0.12, 0.17], ep: [-0.5, -1, 0.4] }, { hr: [0.25, -0.3, 0.17], ep: [-1, -0.8, 0.2] }] }, view: 22,
  },
  pullup: {
    k: [HANG, { ...HANG, h: [-0.13, 1.56], l: 5, foot: [-0.42, 0.82, 0.08] }], props: [HIGH_BAR],
    bad: { says: /kip|swing/i, k: [{ h: [-0.14, 1.21], l: 18, foot: [-0.55, 0.55, 0.08] }, { h: [0.1, 1.58], l: -24, foot: [0.42, 0.9, 0.08] }] }, view: 30,
  },
  chinup: {
    k: [{ ...HANG, hand: [0.02, 2.25, 0.17], ep: [1, -0.6, 0.2] }, { ...HANG, hand: [0.02, 2.25, 0.17], ep: [1, -0.6, 0.2], h: [-0.13, 1.56], l: 4, foot: [-0.42, 0.82, 0.08] }], props: [HIGH_BAR],
    bad: { says: /swing/i, k: [{ h: [-0.14, 1.21], l: 18, foot: [-0.55, 0.55, 0.08] }, { h: [0.1, 1.58], l: -24, foot: [0.42, 0.9, 0.08] }] }, view: 30,
  },
  deadhang: { k: [HANG, { ...HANG, h: [0.02, 1.185], foot: [-0.2, 0.41, 0.08] }], props: [HIGH_BAR], dur: 4.5, flow: true, bad: { says: /shrug|ears/i, k: [{ sh: [0, 0.1], h: [0, 1.1] }, { sh: [0, 0.1], h: [0, 1.1] }] }, view: 30 },
  invrow: {
    k: [{ h: [0.483, 0.32], l: -75, hand: [0.08, 1, 0.27], foot: [1.31, 0.1, 0.1], toe: 80, kp: [0.3, 1, 0], ep: [0.4, -0.6, 1] }, { h: [0.585, 0.555], l: -58, hand: [0.08, 1, 0.27], foot: [1.31, 0.1, 0.1], toe: 80, kp: [0.3, 1, 0], ep: [0.4, -1, 0.6] }],
    props: [{ rod: [0.08, 1, 1.4] }], bad: { says: /sag/i, k: [{ h: [0.46, 0.2], l: -61 }, { h: [0.52, 0.4], l: -44 }] }, view: 18,
  },
  doorrow: {
    k: [{ h: [0, 0.86], l: -24, hand: [0.33, 1.2, 0.09], foot: [0.34, 0.07, 0.12] }, { h: [0.17, 0.9], l: -9, hand: [0.33, 1.2, 0.09], foot: [0.34, 0.07, 0.12], ep: [-1, -0.3, 0.4] }],
    props: [{ box: [0.38, 1.05, 0, 0.07, 2.1, 0.12] }], bad: { says: /pik/i, k: [{ h: [-0.22, 0.76], l: 4 }, { h: [-0.04, 0.84], l: 8 }] }, view: 22,
  },
  facepull: { k: [{ ...STAND, hr: [0.55, 0.06, 0.06] }, { ...STAND, l: -3, hr: [0.14, 0.14, 0.32], ep: [-0.4, 0.2, 1] }], props: [{ cable: [1.6, 1.65, 0] }], bad: { says: /too much|lean/i, k: [{}, { l: -20, h: [0.06, 0.9], hr: [0.26, 0.02, 0.2] }] }, view: 40 },
  pullapart: { k: [{ ...STAND, hr: [0.55, 0, 0.14], ep: [0, -1, 0.4] }, { ...STAND, hr: [0.1, 0, 0.73], ep: [-0.2, -1, 0] }], held: "band", bad: { says: /bend/i, k: [{ hr: [0.4, 0, 0.12] }, { hr: [0.26, 0, 0.42], ep: [-0.6, -0.4, 1] }] }, view: 55 },
  reversefly: { k: [sit({ l: 8, hr: [0.53, 0, 0.1], ep: [0, -0.8, 1] }), sit({ l: 8, hr: [0.0, 0, 0.73], ep: [-0.3, -1, 0] })], held: "handle", props: [SEAT, { box: [0.27, 0.86, 0, 0.08, 0.4, 0.26] }], bad: { says: /momentum/i, k: [{ l: 18 }, { l: -20 }] }, view: 55 },
  curl: {
    k: [{ ...STAND, hr: [0.04, -0.55, 0.2], ep: [-0.4, -1, 0.05] }, { ...STAND, hr: [0.23, -0.08, 0.19], ep: [-0.4, -1, 0.05] }],
    held: "ez", bad: { says: /swing/i, k: [{ l: 14, h: [-0.06, 0.91] }, { l: -18, h: [0.1, 0.9], c: -0.05 }] }, view: 30,
  },
  preacher: { k: [sit({ l: 16, hand: [0.55, 0.7, 0.17], ep: [0.2, -1, 0] }), sit({ l: 16, hand: [0.36, 1.12, 0.17], ep: [0.2, -1, 0] })], held: "ez", props: [SEAT, { box: [0.34, 0.68, 0, 0.08, 0.42, 0.5, -48] }], bad: { says: /elbows/i, k: [{}, { hand: [0.34, 1.22, 0.17], ep: [1, 0.1, 0.3], l: 4 }] }, view: 30 },
  latraise: { k: [{ ...STAND, l: 4, hr: [0.06, -0.54, 0.24], ep: [-0.6, 0, 1] }, { ...STAND, l: 4, hr: [0.1, 0, 0.73], ep: [-0.6, 0.3, 0.4] }], held: "db", bad: { says: /swing|shrug/i, k: [{ l: 12 }, { l: -14, h: [0.07, 0.9], sh: [0, 0.07] }] }, view: 62 },
  cableraise: { k: [{ ...STAND, hr: [0.1, -0.54, 0.1], hrL: [0.02, -0.35, 0.24], ep: [-0.6, 0, 1] }, { ...STAND, hr: [0.1, 0, 0.73], hrL: [0.02, -0.35, 0.24], ep: [-0.6, 0.3, 0.4] }], props: [{ cable: [0.1, 0.15, -1.1] }], bad: { says: /swing/i, k: [{ s: 6 }, { s: -16 }] }, view: 70 },
  machineraise: { k: [sit({ hr: [0.2, -0.26, 0.28], ep: [-0.2, -1, 1] }), sit({ hr: [0.24, 0, 0.5], ep: [-0.2, 0, 1] })], props: [SEAT, BACK], bad: { says: /shrug/i, k: [{ sh: [0, 0.04] }, { sh: [0, 0.1] }] }, view: 60 },

  // ── core
  plank: { k: [{ h: [-0.493, 0.262], l: 80.7, hand: [0.27, 0.04, 0.19], foot: [-1.335, 0.121, 0.08], toe: -75, kp: [0.2, -1, 0], ep: [0, -1, 0] }, { h: [-0.493, 0.255], l: 80.5, hand: [0.27, 0.04, 0.19], foot: [-1.335, 0.121, 0.08], toe: -75, kp: [0.2, -1, 0], ep: [0, -1, 0] }], dur: 4, flow: true, bad: { says: /hips too high|sag/i, k: [{ h: [-0.42, 0.56], l: 115, foot: [-1.13, 0.121, 0.08] }, { h: [-0.42, 0.55], l: 115, foot: [-1.13, 0.121, 0.08] }] }, view: 15 },
  sideplank: { k: [{ h: [0, 0.92], l: 0, foot: [0.02, 0.06, 0.04], footL: [0.02, 0.06, -0.06], toeL: 0, hand: [0.25, 1.42, 0.49], ep: [0, 0, 1], handL: [0.02, 1.0, -0.2], epL: [-0.4, 0, -1] }, { h: [0, 0.92, -0.01], l: 0, foot: [0.02, 0.06, 0.04], footL: [0.02, 0.06, -0.06], toeL: 0, hand: [0.25, 1.42, 0.49], ep: [0, 0, 1], handL: [0.02, 1.0, -0.2], epL: [-0.4, 0, -1] }], dur: 4, flow: true, roll: 73, bad: { says: /sag/i, k: [{ h: [0, 0.92, 0.13], s: -14 }, { h: [0, 0.92, 0.14], s: -15 }] }, view: 20 },
  crunch: { k: [{ ...LIE, hr: [0.06, 0.16, 0.14], ep: [0, 0.2, 1] }, { ...LIE, l: -60, c: 0.06, hr: [0.06, 0.16, 0.14], ep: [0, 0.2, 1] }], bad: { says: /neck/i, k: [{}, { l: -74, n: 62, hr: [0.14, 0.22, 0.08], ep: [1, 0.6, 0.6] }] }, view: 15 },
  cablecrunch: { k: [{ h: [0, 0.5], l: 12, foot: [-0.42, 0.08, 0.12], toe: 184, kp: [0.4, -1, 0], hr: [0.1, 0.16, 0.1], ep: [0.6, -0.4, 1] }, { h: [0, 0.5], l: 82, c: 0.1, n: 20, foot: [-0.42, 0.08, 0.12], toe: 184, kp: [0.4, -1, 0], hr: [0.1, 0.16, 0.1], ep: [0.6, -0.4, 1] }], props: [{ cable: [0.55, 2.2, 0] }], bad: { says: /arms/i, k: [{ hr: [0.2, 0.4, 0.1] }, { l: 40, c: 0, hr: [0.24, -0.1, 0.1] }] }, view: 22 },
  abmachine: { k: [sit({ l: -4, hr: [0.12, 0.1, 0.2], ep: [0.6, -0.8, 0.4] }), sit({ l: 40, c: 0.08, n: 12, hr: [0.12, 0.1, 0.2], ep: [0.6, -0.8, 0.4] })], held: "handle", props: [SEAT, BACK], bad: { says: /arms/i, k: [{}, { l: 14, c: 0, hr: [0.3, -0.25, 0.2] }] }, view: 22 },
  kneeraise: { k: [HANG, { ...HANG, l: -6, foot: [0.38, 0.93, 0.08], toe: -20, kp: [0.6, 1, 0] }], props: [HIGH_BAR], bad: { says: /swing/i, k: [{ h: [-0.16, 1.21], l: 20, foot: [-0.6, 0.6, 0.08] }, { h: [0.12, 1.24], l: -28, foot: [0.5, 1.0, 0.08] }] }, view: 25 },
  chairraise: { k: [{ h: [0, 1.05], l: 0, foot: [0.02, 0.2, 0.08], toe: -50, hand: [0.27, 1.25, 0.25], ep: [0, -1, 0.1] }, { h: [0, 1.05], l: 0, foot: [0.8, 1.2, 0.08], toe: 40, kp: [0, 1, 0], hand: [0.27, 1.25, 0.25], ep: [0, -1, 0.1] }], props: [{ box: [-0.18, 1.35, 0, 0.08, 0.8, 0.36] }, { box: [0.12, 1.18, 0.26, 0.42, 0.06, 0.12] }, { box: [0.12, 1.18, -0.26, 0.42, 0.06, 0.12] }], bad: { says: /swing|momentum/i, k: [{ foot: [-0.35, 0.3, 0.08] }, { l: -14, c: -0.08 }] }, view: 25 },
  deadbug: { k: [{ h: [0, 0.12], l: -90, foot: [0.42, 0.55, 0.11], toe: 60, kp: [0, 1, 0], hand: [-0.5, 0.67, 0.19], handL: [-0.5, 0.67, -0.19], footL: [0.42, 0.55, -0.11], toeL: 60 }, { h: [0, 0.12], l: -90, foot: [0.42, 0.55, 0.11], toe: 60, kp: [0, 1, 0], hand: [-1.03, 0.22, 0.19], handL: [-0.5, 0.67, -0.19], footL: [0.84, 0.2, -0.11], toeL: 60 }], bad: { says: /arch/i, k: [{}, { c: -0.13 }] }, view: 15 },
  birddog: { k: [{ ...FOURS, handL: [0.5, 0.04, -0.19], footL: [-0.42, 0.08, -0.11], toeL: 184 }, { ...FOURS, handL: [0.5, 0.04, -0.19], hand: [1.03, 0.6, 0.19], footL: [-0.84, 0.52, -0.11], toeL: 200 }], bad: { says: /rotat/i, k: [{}, { h: [0, 0.52, 0.09], s: -10, footL: [-0.74, 0.78, -0.2], c: -0.06 }] }, view: 22 },
  superman: { k: [{ h: [0, 0.13], l: 90, hand: [1.0, 0.08, 0.2], foot: [-0.84, 0.1, 0.1], toe: 182, kp: [0, -1, 0] }, { h: [0, 0.13], l: 77, c: -0.03, hand: [1.0, 0.42, 0.2], foot: [-0.81, 0.36, 0.1], toe: 170, kp: [0, -1, 0] }], bad: { says: /neck/i, k: [{}, { n: -62 }] }, view: 15 },
  climber: { k: (() => { const p: Pose = { ...PLANK, foot: [-0.62, 0.2, 0.1], kp: [1, -0.2, 0], footL: [-1.26, 0.125, -0.08], toeL: -75, kpL: [0.2, -1, 0], handL: [0, 0.04, -0.28] }; return [p, swap(p)]; })(), dur: 1, flow: true, bad: { says: /pik/i, k: [{ h: [-0.4, 0.66], l: 100, footL: [-1.06, 0.125, -0.08] }, { h: [-0.4, 0.66], l: 100, foot: [-1.06, 0.125, 0.08] }] }, view: 15 },
  torsotwist: { k: [{ ...STAND, t: 38, hr: [0.24, -0.12, 0.08] }, { ...STAND, t: -38, hr: [0.24, -0.12, 0.08] }], dur: 2.4, flow: true, view: 50 },
  torsomachine: { k: [sit({ t: 38, hr: [0.24, -0.1, 0.14] }), sit({ t: -38, hr: [0.24, -0.1, 0.14] })], held: "handle", props: [SEAT], dur: 3.4, view: 50 },

  // ── warm-up and cardio
  march: { k: step({ foot: [0.3, 0.52, 0.11], toe: -20, footL: [0, 0.07, -0.11], toeL: 0, hr: [-0.12, -0.5, 0.22], hrL: [0.24, -0.34, 0.2] }), dur: 1.3, flow: true, bad: { says: /look/i, k: [{ n: 45, c: 0.05 }, { n: 45, c: 0.05 }] }, view: 25 },
  highknees: { k: step({ h: [0, 0.96], foot: [0.34, 0.66, 0.11], toe: -30, footL: [0, 0.11, -0.11], toeL: -25, hr: [-0.14, -0.4, 0.22], hrL: [0.28, -0.2, 0.18] }), dur: 0.75, flow: true, bad: { says: /lean/i, k: [{ l: -20 }, { l: -20 }] }, view: 25 },
  buttkick: { k: step({ h: [0, 0.94], foot: [-0.4, 0.62, 0.11], toe: 230, kp: [1, -0.6, 0], footL: [0, 0.09, -0.11], toeL: -15, kpL: [1, 0, 0], hr: [0.24, -0.24, 0.18], hrL: [-0.12, -0.42, 0.22] }), dur: 0.8, flow: true, bad: { says: /lean/i, k: [{ l: 28 }, { l: 28 }] }, view: 20 },
  jumprope: { k: [{ ...STAND, h: [0, 0.9], hr: [0.14, -0.42, 0.42] }, { ...STAND, h: [0, 0.98], foot: [0, 0.15, 0.1], toe: -35, hr: [0.12, -0.38, 0.42] }], dur: 0.7, flow: true, held: "band", bad: { says: /high/i, k: [{ h: [0, 0.8] }, { h: [0, 1.2], foot: [-0.05, 0.46, 0.1] }] }, view: 40 },
  jumpingjack: { k: [{ ...STAND, foot: [0, 0.07, 0.09] }, { ...STAND, h: [0, 0.88], foot: [0, 0.07, 0.4], hr: [0.02, 0.5, 0.3], ep: [-0.2, 0, 1] }], dur: 1.2, flow: true, bad: { says: /stiff/i, k: [{ kp: [0.1, 0, 1] }, { h: [0, 0.94], foot: [0, 0.14, 0.3] }] }, view: 70 },
  burpee: { k: [{ ...STAND, hr: [0.03, -0.55, 0.24] }, { h: [-0.12, 0.36], l: 74, foot: [-0.1, 0.1, 0.15], hr: [0.2, -0.05, 0.2], kp: [1, 0, 0.6] }, { h: [-0.05, 0.42], l: 70, foot: [-0.85, 0.125, 0.08], toe: -75, hr: [0.52, -0.2, 0.2], kp: [0.2, -1, 0] }, { h: [-0.12, 0.36], l: 74, foot: [-0.1, 0.1, 0.15], hr: [0.2, -0.05, 0.2], kp: [1, 0, 0.6] }, { h: [0, 1.12], l: 0, foot: [0, 0.27, 0.12], toe: -50, hr: [0.06, 0.52, 0.2] }], dur: 3.4, bad: { says: /sag/i, k: [{}, {}, { h: [-0.03, 0.35], l: 64, c: -0.04, hr: [0.42, -0.22, 0.24], ep: [-0.6, 0.8, 0.6], kp: [1, 0.4, 0.6] }, {}, {}] }, view: 20 },
  walk: { k: step({ h: [0, 0.89], foot: [0.27, 0.08, 0.1], toe: 14, footL: [-0.29, 0.15, -0.1], toeL: -38, hr: [-0.18, -0.46, 0.22], hrL: [0.24, -0.4, 0.2] }), dur: 1.5, flow: true, props: [{ box: [0, -0.03, 0, 1.5, 0.06, 0.6] }, { rails: [1.0, 0.36] }], bad: { says: /hold/i, k: [{ l: 14, hand: [0.36, 1.0, 0.36], hr: undefined, hrL: undefined, handL: [0.36, 1.0, -0.36] }, { l: 14, hand: [0.36, 1.0, 0.36], hr: undefined, hrL: undefined, handL: [0.36, 1.0, -0.36] }] }, view: 25 },
  bike: { k: [0, 1, 2, 3].map((i): Pose => { const at = (n: number): [number, number] => [0.3 + 0.16 * Math.cos((n * Math.PI) / 2), 0.36 - 0.16 * Math.sin((n * Math.PI) / 2)]; return { h: [0, 0.95], l: 32, hand: [0.66, 1.08, 0.18], foot: [...at(i), 0.1], footL: [...at(i + 2), -0.1], toe: -8, toeL: -8 }; }), dur: 1.4, flow: true, props: [{ box: [-0.04, 0.86, 0, 0.26, 0.07, 0.2] }, { box: [0.02, 0.45, 0, 0.06, 0.8, 0.06] }, { rod: [0.66, 1.08, 0.42] }, { box: [0.34, 0.03, 0, 0.9, 0.06, 0.4] }], bad: { says: /low/i, k: [0, 1, 2, 3].map(() => ({ h: [0, 0.72] as [number, number], l: 44 })) }, view: 18 },
  rower: { k: [{ h: [0.18, 0.3], l: 24, foot: [0.6, 0.22, 0.1], toe: 50, kp: [0, 1, 0], hand: [0.84, 0.62, 0.1] }, { h: [-0.22, 0.3], l: -18, foot: [0.6, 0.22, 0.1], toe: 50, kp: [0, 1, 0], hand: [-0.06, 0.58, 0.12], ep: [-1, -0.2, 0.3] }], held: "handle", dur: 2.6, flow: true, props: [{ box: [0.1, 0.12, 0, 1.7, 0.06, 0.12] }, { cable: [1.05, 0.45, 0] }], bad: { says: /arms/i, k: [{ hand: [0.44, 0.62, 0.1], ep: [-1, -0.2, 0.4] }, {}] }, view: 15 },
  elliptical: { k: step({ h: [0, 0.98], l: 6, foot: [0.26, 0.2, 0.12], toe: -8, footL: [-0.26, 0.16, -0.12], toeL: -20, hand: [0.24, 1.2, 0.26], handL: [0.52, 1.3, -0.26] }), dur: 1.6, flow: true, props: [{ box: [0, 0.03, 0, 1.3, 0.06, 0.5] }], bad: { says: /lean/i, k: [{ l: 26, c: 0.05 }, { l: 26, c: 0.05 }] }, view: 22 },
  armcircle: { k: ([[0, 0.16], [0.16, 0], [0, -0.16], [-0.12, 0]] as const).map(([f, u]): Pose => ({ ...STAND, hr: [f, u, 0.72], ep: [-0.4, -1, 0] })), dur: 2, flow: true, bad: { says: /shrug/i, k: [0, 1, 2, 3].map(() => ({ sh: [0, 0.09] as [number, number] })) }, view: 62 },
  shoulderroll: { k: ([[0.05, 0], [0.01, 0.08], [-0.05, 0.03], [0, -0.02]] as const).map((sh): Pose => ({ ...STAND, sh: [...sh], hr: [0.03, -0.55, 0.24] })), dur: 2.6, flow: true, view: 40 },
  hipcircle: { k: ([[0.09, 0], [0, 0.09], [-0.09, 0], [0, -0.09]] as const).map(([x, z]): Pose => ({ ...STAND, h: [x, 0.9, z], l: -x * 90, s: -z * 90, foot: [0, 0.07, 0.17], hr: [0.02, -0.4, 0.2], ep: [-0.6, 0, 1] })), dur: 2.8, flow: true, bad: { says: /knees/i, k: [{ h: [0.02, 0.76] }, { h: [0, 0.76, 0.02], s: 0 }, { h: [-0.02, 0.76] }, { h: [0, 0.76, -0.02], s: 0 }] }, view: 40 },
  catcow: { k: [{ ...FOURS, c: -0.11, n: -40 }, { ...FOURS, h: [0, 0.5], c: 0.13, n: 48 }], dur: 5, view: 12 },
  childpose: { k: [{ ...FOURS, h: [0.1, 0.44], hand: [0.72, 0.04, 0.2], foot: [-0.3, 0.08, 0.1] }, { h: [-0.12, 0.28], l: 106, c: 0.05, n: 8, foot: [-0.14, 0.08, 0.1], toe: 184, kp: [1, -0.3, 0.1], hand: [0.86, 0.05, 0.2] }], dur: 6, view: 15 },
};

/** Which move shows which exercise. Anything not listed uses its old pattern key. */
const BY_SLUG: Record<string, string | [string, Partial<Move>]> = {
  "barbell-back-squat": "backsquat", "barbell-front-squat": "frontsquat", "goblet-squat": "goblet", "smith-machine-squat": "smithsquat", "hack-squat": "hacksquat", "leg-press": "legpress",
  "reverse-lunge": "reverselunge", "barbell-deadlift": "deadlift", "barbell-romanian-deadlift": "rdl", "cable-pull-through": "pullthrough", "back-extension": "backext",
  "db-rdl": ["rdl", { held: "db", bad: { says: /round/i, k: [{ c: 0.04 }, { c: 0.15, n: 20 }] } }],
  "barbell-hip-thrust": "hipthrust", "single-leg-glute-bridge": "bridge1",
  "push-up": "pushup", "incline-push-up": "inclinepushup", "barbell-bench-press": "bench", "db-bench-press": ["bench", { held: "db" }], "smith-machine-bench": "bench",
  "barbell-incline-press": "inclinebench", "incline-db-press": ["inclinebench", { held: "db" }], "chest-press-machine": "chestpress", "bench-dip": "benchdip",
  "db-shoulder-press": ["press", { held: "db" }], "shoulder-press-machine": "seatpress", "landmine-press": "landmine", "cable-fly": "cablefly", "seated-dip-machine": "dipmachine",
  "band-pull-apart": "pullapart", "band-row": "bandrow", "db-row": "dbrow", "lat-pulldown": "pulldown", "seated-cable-row": "cablerow", "seated-row-machine": ["machinerow", { bad: { says: /shrug/i, k: [{ sh: [0.03, 0.06] }, { sh: [0, 0.09] }] } }], "doorway-row": "doorrow", "chin-up": "chinup",
  "calf-raise": ["calfraise", { bad: { says: /partial/i, k: [{}, { h: [0.01, 0.95], foot: [0.015, 0.1, 0.12], toe: -16 }] } }],
  "calf-raise-machine": ["calfraise", { bad: { says: /bending the knees/i, k: [{ h: [-0.05, 0.8] }, { h: [-0.02, 0.92] }] } }],
  "dead-hang": ["deadhang", { bad: { says: /swing/i, k: [{ h: [-0.16, 1.21], l: 16, foot: [-0.6, 0.55, 0.08] }, { h: [0.14, 1.21], l: -14, foot: [0.2, 0.42, 0.08] }] }, dur: 3 }],
  "db-hammer-curl": ["curl", { held: "db" }], "cable-curl": ["curl", { held: "handle", props: [{ cable: [0.5, 0.12, 0] }] }], "preacher-curl": "preacher",
  "cable-lateral-raise": "cableraise", "lateral-raise-machine": "machineraise", "seated-leg-curl": "seatedlegcurl",
  "roman-chair-leg-raise": "chairraise", "cable-crunch": "cablecrunch", "ab-crunch-machine": "abmachine", "torso-rotation-machine": "torsomachine",
};
const BY_PATTERN: Record<string, string> = { hinge: "rdl", push: "pushup", hold: "plank", cardio: "march", treadmill: "walk", situp: "crunch" };

export function moveFor(slug: string, pattern: string): Move | null {
  const hit = BY_SLUG[slug];
  if (Array.isArray(hit)) return { ...MOVES[hit[0]], ...hit[1] };
  return MOVES[hit ?? BY_PATTERN[pattern] ?? pattern] ?? null;
}

/** The mistake this move can show, in the exercise's own words. */
export function shownMistake(move: Move, mistakes: readonly string[]): string | null {
  return move.bad ? (mistakes.find((m) => move.bad!.says.test(m)) ?? null) : null;
}
export const framesOf = (move: Move, wrong: boolean): Pose[] => (wrong && move.bad ? move.k.map((p, i) => ({ ...p, ...move.bad!.k[i] })) : move.k);
