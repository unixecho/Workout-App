/** Weights are stored in kilograms; people see their own unit. */
export type UnitPref = "metric" | "imperial";
const LB = 2.2046226218;

/** kg → the number to show: half steps in kg, whole pounds. */
export function showWeight(kg: number, unit: UnitPref): number {
  return unit === "imperial" ? Math.round(kg * LB) : Math.round(kg * 2) / 2;
}
/** What someone typed or stepped to → kg, exact enough to come back unchanged. */
export function toKg(value: number, unit: UnitPref): number {
  return Math.round((unit === "imperial" ? value / LB : value) * 100) / 100;
}
export const weightStep = (unit: UnitPref) => (unit === "imperial" ? 5 : 2.5);
export const unitLabel = (unit: UnitPref, t: { common: { kg: string; lb: string } }) => (unit === "imperial" ? t.common.lb : t.common.kg);
export const weightText = (kg: number, unit: UnitPref, t: { common: { kg: string; lb: string } }) => `${showWeight(kg, unit)} ${unitLabel(unit, t)}`;
export function heightText(cm: number, unit: UnitPref, cmLabel: string): string {
  if (unit === "metric") return `${Math.round(cm)} ${cmLabel}`;
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
}
/** Wheel rows for people who use pounds and feet: every whole pound or inch. */
export const poundRows = (min: number, max: number) => rows(Math.ceil(min * LB), Math.floor(max * LB), (lb) => toKg(lb, "imperial"));
export const inchRows = (min: number, max: number) => rows(Math.ceil(min / 2.54), Math.floor(max / 2.54), (inch) => Math.round(inch * 2.54));
const rows = (from: number, to: number, make: (n: number) => number) => Array.from({ length: to - from + 1 }, (_, i) => make(from + i));
