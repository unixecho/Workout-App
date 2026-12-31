import type { FuelKind, Tone } from "@/lib/validation";

/** One thing a person wants to keep up with every day. */
export interface FuelItem {
  id: string;
  kind: FuelKind;
  name: string | null;
  unit: "ml" | "g" | "scoop" | "kcal" | "pill" | "x";
  dailyTarget: number;
  step: number;
  remindHours: number[];
  total: number; // logged today
}

export interface Body { weightKg: number | null; age: number | null; goal: string | null }

/**
 * Starting targets. General guidance for healthy adults, always editable and
 * labelled as such in the app: ~35 ml water per kg; protein 1.6 g/kg (1.8 when
 * losing weight or building muscle); creatine 5 g. Creatine is not suggested
 * to anyone under 18, or when the age is unknown.
 */
export function presetFor(kind: FuelKind, body: Body): Omit<FuelItem, "id" | "total" | "name" | "kind"> {
  const kg = body.weightKg ?? 72;
  const round = (n: number, step: number) => Math.round(n / step) * step;
  switch (kind) {
    case "water": return { unit: "ml", dailyTarget: Math.min(4000, Math.max(1500, round(kg * 35, 250))), step: 250, remindHours: [10, 13, 16, 19] };
    case "protein": return { unit: "g", dailyTarget: Math.min(220, round(kg * (body.goal === "build_muscle" || body.goal === "lose_weight" ? 1.8 : 1.6), 5)), step: 25, remindHours: [20] };
    case "whey": return { unit: "scoop", dailyTarget: 1, step: 1, remindHours: [18] };
    case "creatine": return { unit: "g", dailyTarget: 5, step: 5, remindHours: [9] };
    case "aminos": return { unit: "g", dailyTarget: 10, step: 10, remindHours: [17] };
    case "calories": return { unit: "kcal", dailyTarget: 2200, step: 100, remindHours: [] };
    case "vitamins": return { unit: "pill", dailyTarget: 1, step: 1, remindHours: [9] };
    default: return { unit: "x", dailyTarget: 1, step: 1, remindHours: [] };
  }
}

export function suggestedKinds(body: Body): FuelKind[] {
  const adult = (body.age ?? 0) >= 18;
  return ["water", "protein", "whey", ...(adult ? (["creatine", "aminos"] as const) : []), "vitamins", "calories"];
}
/** What a new person starts with; the rest is one tap away. */
export const starterKinds = (): FuelKind[] => ["water", "protein"];

/**
 * How far along the day should be: water and food are spread over waking hours,
 * a supplement is due at its reminder. Used to stay quiet when all is well.
 */
export function isBehind(item: Pick<FuelItem, "kind" | "total" | "dailyTarget">, hour: number, tone: Tone = "coach"): boolean {
  if (item.total >= item.dailyTarget) return false;
  if (!["water", "protein", "calories"].includes(item.kind)) return true;
  const expected = Math.min(1, Math.max(0, (hour - 7) / 14));
  const slack = tone === "relentless" ? 0.95 : tone === "coach" ? 0.8 : 0.6;
  return item.total / item.dailyTarget < expected * slack;
}
