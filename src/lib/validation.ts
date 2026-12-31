import { z } from "zod";
import { LEVELS } from "@/lib/plan/level";

/**
 * Every value that reaches the server from a browser is checked here first.
 * A server action is a public endpoint: TypeScript types do not exist at run
 * time, so without this anyone can post anything. The same limits exist as
 * database constraints (migration 0018), as a second lock.
 */
export const LIMITATIONS = ["Knee", "Shoulder", "Back", "Wrist", "Hip", "Ankle", "Neck", "Elbow"] as const;
export const GEAR = ["dumbbells", "barbell", "bench", "pullup_bar", "kettlebell", "bands", "cable"] as const;
export type Gear = (typeof GEAR)[number];
export const TONES = ["gentle", "coach", "relentless"] as const;
export type Tone = (typeof TONES)[number];
export const FUEL_KINDS = ["water", "protein", "whey", "creatine", "aminos", "calories", "vitamins", "custom"] as const;
export type FuelKind = (typeof FUEL_KINDS)[number];
export const FUEL_UNITS = ["ml", "g", "scoop", "kcal", "pill", "x"] as const;

// Visible text only: no control characters and no bidi overrides, which can
// make a name display as something it is not.
const text = (max: number) =>
  z.string().transform((s) => s.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim()).pipe(z.string().min(1).max(max));
const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const int = (min: number, max: number) => num(min, max).int();

export const uuid = z.uuid();
/** A moment in the last seven days: what a phone may report once it is back online. */
export const recentTime = z.iso.datetime().refine((t) => { const age = Date.now() - Date.parse(t); return age > -300_000 && age < 7 * 86_400_000; });
export const uuids = z.array(uuid).max(100);
export const handle = z.string().trim().toLowerCase().regex(/^[a-z0-9_.]{3,30}$/);
export const displayName = text(40);
export const goal = z.enum(["lose_weight", "build_muscle", "get_stronger", "endurance", "stay_healthy"]);
export const equipment = z.enum(["none", "park", "basic", "full_gym"]);
export const experience = z.enum(LEVELS);
export const visibility = z.enum(["friends", "private"]);
export const units = z.enum(["metric", "imperial"]);
export const limitations = z.array(text(40)).max(12);
export const gear = z.array(z.enum(GEAR)).max(GEAR.length);
export const age = int(13, 110).nullable();
export const heightCm = num(80, 260).nullable();
export const weightKg = num(20, 500);
export const weekdays = z.array(int(0, 6)).max(7).transform((d) => [...new Set(d)].sort((a, b) => a - b));

export const onboarding = z.object({
  handle: handle.nullable(), // null = guest, no account yet
  displayName,
  age, heightCm,
  weightKg: weightKg.nullable(),
  unitPref: units,
  goal,
  experience: experience.default("regular"),
  targetWeightKg: weightKg.nullable(),
  activeDays: z.array(z.boolean()).length(7).refine((d) => d.some(Boolean)),
  equipment,
  gear: gear.default([]),
  limitations,
  why: text(160).nullable().default(null),
});

export const loggedSets = z.array(z.union([
  num(0, 7200),
  z.object({ reps: int(0, 500).optional(), seconds: int(0, 7200).optional(), weight: num(0, 700).optional() }),
])).max(40);

export const doseUpdates = z.array(z.object({
  id: uuid,
  order_index: int(0, 200),
  sets: int(1, 20),
  reps_min: int(1, 500).nullable(),
  reps_max: int(1, 500).nullable(),
  seconds: int(1, 7200).nullable(),
  rest_seconds: int(0, 1800),
})).max(60);
export const sessionTitle = text(80);

export const fuelItem = z.object({
  kind: z.enum(FUEL_KINDS),
  name: text(40).nullable(),
  unit: z.enum(FUEL_UNITS),
  dailyTarget: num(0.1, 20000),
  step: num(0.1, 5000),
  remindHours: z.array(int(0, 23)).max(12).transform((h) => [...new Set(h)].sort((a, b) => a - b)),
}).refine((i) => (i.kind === "custom") === (i.name !== null));
export const fuelAmount = num(0.1, 5000);

export const coachSettings = z.object({
  tone: z.enum(TONES),
  why: z.union([text(160), z.literal("").transform(() => null), z.null()]),
  quietStart: int(0, 23),
  quietEnd: int(0, 23),
  reminderHour: int(0, 23),
}).partial();

export const reportReason = z.enum(["name", "harassment", "spam", "other"]);
export const pushSubscription = z.object({
  endpoint: z.string().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
