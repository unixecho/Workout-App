import {
  AmbientLight, BoxGeometry, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Quaternion, Scene, SphereGeometry, Vector3, WebGLRenderer, type BufferGeometry, type Material,
} from "three";
import { framesOf, type Move } from "./moves";
import { add, cross, mix, poseAt, SIZE, solve, sub, unit, len, type Limb, type Skeleton, type V3 } from "./solver";

const GOOD = new Color("#3d8bfd"), BAD = new Color("#ff6b5e");
/** Muscle names in the library → the shapes that light up. */
const ZONES: Record<string, string[]> = {
  Quads: ["quads"], Hamstrings: ["hams"], Glutes: ["glutes"], Hip: ["glutes"], Calves: ["calves"], Chest: ["chest"], Back: ["back"], Delts: ["delts"], Shoulders: ["delts"],
  Triceps: ["triceps"], Biceps: ["biceps"], Arms: ["biceps", "triceps"], Core: ["abs"], Forearms: ["forearms"],
};

const v = (a: V3) => new Vector3(a[0], a[1], a[2]);
const UP = new Vector3(0, 1, 0);

export interface FigureScene {
  setWrong(wrong: boolean): void;
  setPlaying(playing: boolean): void;
  turn(dx: number, dy: number): void;
  resize(): void;
  dispose(): void;
}

/** Builds the trainer on a canvas. Draws only while playing or being turned. */
export function createFigure(canvas: HTMLCanvasElement, move: Move, muscles: readonly string[], still: boolean): FigureScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 30);
  scene.add(new HemisphereLight("#cfe0ff", "#0c1420", 1.5), new AmbientLight("#ffffff", 0.35));
  const key = new DirectionalLight("#ffffff", 2.3);
  key.position.set(2.5, 4, 3.5);
  const rim = new DirectionalLight("#7fb1ff", 1.7);
  rim.position.set(-3, 2.5, -3.5);
  scene.add(key, rim);

  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (bin.push(x), x);
  const skin = keep(new MeshStandardMaterial({ color: "#c9d3e2", roughness: 0.5, metalness: 0.05 }));
  const joint = keep(new MeshStandardMaterial({ color: "#8f9db2", roughness: 0.6 }));
  const suit = keep(new MeshStandardMaterial({ color: "#aebacd", roughness: 0.55, metalness: 0.05 }));
  const active = keep(new MeshStandardMaterial({ color: GOOD, emissive: GOOD, emissiveIntensity: 0.55, roughness: 0.42 }));
  const steel = keep(new MeshStandardMaterial({ color: "#d6dde8", roughness: 0.28, metalness: 0.75 }));
  const rubber = keep(new MeshStandardMaterial({ color: "#2b3544", roughness: 0.75 }));
  const pad = keep(new MeshStandardMaterial({ color: "#33415a", roughness: 0.8 }));

  const body = new Group();
  scene.add(body);
  const mesh = (g: BufferGeometry, m: Material) => { const x = new Mesh(keep(g), m); body.add(x); return x; };
  const ball = keep(new SphereGeometry(1, 24, 18));
  const blob = (m: Material, sx: number, sy: number, sz: number) => { const x = new Mesh(ball, m); x.scale.set(sx, sy, sz); body.add(x); return x; };
  const bone = (r: number, length: number, m: Material = skin) => mesh(new CapsuleGeometry(r, length, 6, 16), m);
  const lit = new Set(muscles.flatMap((name) => ZONES[name] ?? []));
  const zone = (name: string, fallback: Material = suit) => (lit.has(name) ? active : fallback);

  const head = blob(skin, 0.098, 0.122, 0.092), neck = bone(0.052, 0.08);
  const ribs = blob(suit, 0.125, 0.195, 0.178), waist = blob(suit, 0.102, 0.155, 0.134), pelvis = blob(suit, 0.112, 0.105, 0.148);
  const abs = blob(zone("abs"), 0.052, 0.14, 0.082);
  const pair = <T,>(make: () => T): [T, T] => [make(), make()];
  const pecs = pair(() => blob(zone("chest"), 0.058, 0.08, 0.09)), lats = pair(() => blob(zone("back"), 0.056, 0.15, 0.092)), glutes = pair(() => blob(zone("glutes"), 0.082, 0.088, 0.078));
  const delts = pair(() => blob(zone("delts"), 0.08, 0.085, 0.078));
  const upperArms = pair(() => bone(0.047, 0.21)), forearms = pair(() => bone(0.039, 0.19, zone("forearms", skin))), hands = pair(() => blob(skin, 0.044, 0.052, 0.034));
  const biceps = pair(() => blob(zone("biceps"), 0.042, 0.088, 0.042)), triceps = pair(() => blob(zone("triceps"), 0.042, 0.095, 0.044));
  const elbows = pair(() => blob(joint, 0.04, 0.04, 0.04)), knees = pair(() => blob(joint, 0.058, 0.058, 0.058));
  const thighs = pair(() => bone(0.073, 0.29)), shins = pair(() => bone(0.049, 0.34)), feet = pair(() => bone(0.04, 0.14, joint));
  const quads = pair(() => blob(zone("quads"), 0.058, 0.16, 0.068)), hams = pair(() => blob(zone("hams"), 0.055, 0.155, 0.064)), calves = pair(() => blob(zone("calves"), 0.046, 0.105, 0.05));

  // ── what is held, and what stands in the room
  const held: { at: (s: Skeleton) => void }[] = [];
  const plate = (r: number, w: number) => mesh(new CylinderGeometry(r, r, w, 28), rubber);
  const across = (m: Mesh, at: V3) => { m.position.set(...at); m.quaternion.setFromUnitVectors(UP, new Vector3(0, 0, 1)); };
  const mid = (s: Skeleton) => mix(s.arms[0].end, s.arms[1].end, 0.5);
  if (move.held === "bar" || move.held === "ez") {
    const ez = move.held === "ez";
    const rod = mesh(new CylinderGeometry(0.014, 0.014, ez ? 1.05 : 1.7, 14), steel);
    const discs = (ez ? [-0.42, 0.42] : [-0.66, -0.6, 0.6, 0.66]).map((z, i) => ({ z, m: plate(ez ? 0.11 : i === 0 || i === 3 ? 0.14 : 0.2, 0.045) }));
    held.push({ at: (s) => { const c = mid(s); across(rod, c); for (const d of discs) across(d.m, [c[0], c[1], d.z]); } });
  } else if (move.held === "handle") {
    const rod = mesh(new CylinderGeometry(0.016, 0.016, 1, 12), steel);
    held.push({ at: (s) => { across(rod, mid(s)); rod.scale.y = len(sub(s.arms[0].end, s.arms[1].end)) + 0.12; } });
  } else if (move.held === "db") {
    for (const side of [0, 1] as const) {
      const rod = mesh(new CylinderGeometry(0.014, 0.014, 0.26, 12), steel), ends = [plate(0.058, 0.07), plate(0.058, 0.07)];
      held.push({ at: (s) => { const c = s.arms[side].end; across(rod, c); across(ends[0], [c[0], c[1], c[2] + 0.1]); across(ends[1], [c[0], c[1], c[2] - 0.1]); } });
    }
  } else if (move.held === "goblet") {
    const parts = [plate(0.075, 0.07), plate(0.075, 0.07), mesh(new CylinderGeometry(0.018, 0.018, 0.2, 12), steel)];
    held.push({ at: (s) => { const c = mid(s); [0.09, -0.09, 0].forEach((dy, i) => parts[i].position.set(c[0] + 0.02, c[1] + dy, c[2])); } });
  }
  const line = (from: (s: Skeleton) => V3, to: (s: Skeleton) => V3, r: number, m: Material) => {
    const rod = mesh(new CylinderGeometry(r, r, 1, 8), m);
    held.push({ at: (s) => { const a = from(s), b = to(s); stick(rod, a, b); rod.scale.y = len(sub(b, a)); } });
  };
  if (move.held === "band") line((s) => s.arms[0].end, (s) => s.arms[1].end, 0.008, active);
  for (const p of move.props ?? []) {
    if ("box" in p) {
      const [x, y, z, w, h, d, tilt] = p.box;
      const m = mesh(new BoxGeometry(w, h, d), pad);
      m.position.set(x, y, z);
      m.rotation.z = ((tilt ?? 0) * Math.PI) / 180;
    } else if ("rod" in p) across(mesh(new CylinderGeometry(0.018, 0.018, p.rod[2], 14), steel), [p.rod[0], p.rod[1], 0]);
    else if ("rails" in p) for (const side of [1, -1]) {
      const m = mesh(new CylinderGeometry(0.02, 0.02, 0.95, 14), steel);
      m.position.set(0, p.rails[0], p.rails[1] * side);
      m.rotation.z = Math.PI / 2;
    } else if ("cable" in p) line(() => p.cable, mid, p.thick ? 0.018 : 0.006, steel);
    else for (const side of [0, 1] as const) line(() => [p.cables[0], p.cables[1], side ? -p.cables[2] : p.cables[2]], (s) => s.arms[side].end, 0.006, steel);
  }

  const floor = new Mesh(keep(new CircleGeometry(1.15, 48)), keep(new MeshBasicMaterial({ color: "#3d8bfd", transparent: true, opacity: 0.09, depthWrite: false })));
  floor.rotation.x = -Math.PI / 2;
  const shade = new Mesh(keep(new CircleGeometry(0.5, 40)), keep(new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.32, depthWrite: false })));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.004;
  scene.add(floor, shade);

  // ── posing
  const q = new Quaternion(), m4 = new Matrix4();
  function stick(m: Mesh, a: V3, b: V3) { m.position.copy(v(mix(a, b, 0.5))); m.quaternion.setFromUnitVectors(UP, v(unit(sub(b, a)))); }
  /** Shape at `at`, its y along `up`, its x toward `front`. */
  const frame = (up: V3, front: V3) => { const x = unit(add(front, up, -(front[0] * up[0] + front[1] * up[1] + front[2] * up[2]))); return q.setFromRotationMatrix(m4.makeBasis(v(x), v(up), v(cross(x, up)))).clone(); };
  const put = (m: Mesh, at: V3, rot: Quaternion) => { m.position.set(at[0], at[1], at[2]); m.quaternion.copy(rot); };
  function apply(s: Skeleton) {
    const upLow = unit(sub(s.spine, s.hip)), upHigh = unit(sub(s.chest, s.spine));
    const low = frame(upLow, s.front), high = frame(upHigh, s.front);
    const at = (o: V3, up: V3, f: number, u: number, r: number): V3 => add(add(add(o, s.front, f), up, u), s.right, r);
    put(ribs, at(s.chest, upHigh, 0, -0.13, 0), high);
    put(waist, s.spine, low);
    put(pelvis, at(s.hip, upLow, 0, 0.02, 0), low);
    put(abs, at(s.spine, upLow, 0.064, 0.0, 0), low);
    put(head, s.head, frame(unit(sub(s.head, s.neck)), s.front));
    stick(neck, s.chest, s.head);
    for (const i of [0, 1] as const) {
      const r = i ? -1 : 1;
      put(pecs[i], at(s.chest, upHigh, 0.078, -0.1, 0.075 * r), high);
      put(lats[i], at(s.chest, upHigh, -0.068, -0.15, 0.085 * r), high);
      put(glutes[i], at(s.hip, upLow, -0.062, -0.02, 0.075 * r), low);
      const arm = s.arms[i], leg = s.legs[i];
      limb(arm, upperArms[i], forearms[i], elbows[i]);
      const along = unit(sub(arm.mid, arm.root)), turn = frame(along, arm.bend);
      put(delts[i], add(arm.root, along, 0.015), turn);
      put(biceps[i], add(add(arm.root, along, 0.165), arm.bend, -0.022), turn);
      put(triceps[i], add(add(arm.root, along, 0.15), arm.bend, 0.022), turn);
      put(hands[i], add(arm.end, unit(sub(arm.end, arm.mid)), 0.02), frame(unit(sub(arm.end, arm.mid)), arm.bend));
      limb(leg, thighs[i], shins[i], knees[i]);
      const thigh = unit(sub(leg.mid, leg.root)), shin = unit(sub(leg.end, leg.mid));
      put(quads[i], add(add(leg.root, thigh, 0.2), leg.bend, 0.034), frame(thigh, leg.bend));
      put(hams[i], add(add(leg.root, thigh, 0.22), leg.bend, -0.034), frame(thigh, leg.bend));
      put(calves[i], add(add(leg.mid, shin, 0.13), leg.bend, -0.026), frame(shin, leg.bend));
      stick(feet[i], add(leg.end, unit(sub(s.toes[i], leg.end)), -0.03), s.toes[i]);
    }
    for (const h of held) h.at(s);
    shade.position.x = s.hip[0] * 0.5 + s.chest[0] * 0.5;
    shade.scale.set(0.7 + Math.abs(s.chest[0] - s.hip[0]) * 1.6, 0.75, 1);
  }
  function limb(l: Limb, a: Mesh, b: Mesh, j: Mesh) { stick(a, l.root, l.mid); stick(b, l.mid, l.end); j.position.set(...l.mid); }

  // ── framing: fit every frame of the move, so nothing leaves the picture
  let wrong = false;
  let frames = framesOf(move, false);
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const set of [framesOf(move, false), framesOf(move, true)]) for (const p of set) {
    const s = solve(p);
    for (const j of [s.head, s.hip, s.chest, ...s.toes, ...s.arms.flatMap((a) => [a.mid, a.end]), ...s.legs.flatMap((l) => [l.mid, l.end])]) j.forEach((n, i) => { lo[i] = Math.min(lo[i], n); hi[i] = Math.max(hi[i], n); });
  }
  if (move.roll) {
    // Tip the body onto its side, then turn it so its length faces the camera.
    body.rotation.set((move.roll * Math.PI) / 180, 0, 0);
    const outer = new Group();
    scene.remove(body);
    outer.add(body);
    outer.rotation.y = -Math.PI / 2;
    outer.position.set(0.7, 0.09, 0);
    scene.add(outer);
    lo[0] = -0.85; hi[0] = 0.85; lo[1] = 0; hi[1] = 0.75; lo[2] = -0.4; hi[2] = 0.4;
  }
  const centre = new Vector3((lo[0] + hi[0]) / 2, (Math.min(0, lo[1]) + hi[1] + 0.12) / 2, 0);
  const radius = Math.max(0.78, Math.hypot(hi[0] - lo[0], hi[1] + 0.12, (hi[2] - lo[2]) * 0.6) / 2);
  floor.position.x = shade.position.x = centre.x;
  let azimuth = ((move.view ?? 30) * Math.PI) / 180, height = 0.16;
  function aim() {
    const dist = (radius * 1.08) / Math.sin((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect * 1.05);
    camera.position.set(centre.x + dist * Math.sin(azimuth) * Math.cos(height), centre.y + dist * Math.sin(height), centre.z + dist * Math.cos(azimuth) * Math.cos(height));
    camera.lookAt(centre);
  }

  const dur = (move.dur ?? 3.2) * 1000;
  let playing = !still, raf = 0, clock = 0, last = 0, dead = false;
  const draw = () => { apply(solve(poseAt(frames, clock, move.flow === true))); aim(); renderer.render(scene, camera); };
  const tick = (now: number) => {
    raf = 0;
    if (dead || !playing) return;
    if (last) clock = (clock + Math.min(60, now - last) / (wrong ? dur * 1.25 : dur)) % 1;
    last = now;
    draw();
    raf = requestAnimationFrame(tick);
  };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };
  // Without motion, the working position says the most.
  if (still) clock = move.k.length === 2 ? 0.5 : 0.25;
  resize();
  if (playing) raf = requestAnimationFrame(tick);
  return {
    setWrong(next) {
      wrong = next;
      frames = framesOf(move, next);
      active.color.copy(next ? BAD : GOOD);
      active.emissive.copy(next ? BAD : GOOD);
      (floor.material as MeshBasicMaterial).color.copy(next ? BAD : GOOD);
      draw();
    },
    setPlaying(next) {
      playing = next;
      last = 0;
      if (next && !raf) raf = requestAnimationFrame(tick);
    },
    turn(dx, dy) {
      azimuth -= dx * 0.011;
      height = Math.max(-0.05, Math.min(1.1, height + dy * 0.007));
      if (!playing) draw();
    },
    resize,
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      for (const x of bin) x.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
export { SIZE };
