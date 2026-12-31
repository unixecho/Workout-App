import type { FuelKind } from "@/lib/validation";

export const FUEL_LOOK: Record<FuelKind, { emoji: string; color: string }> = {
  water: { emoji: "💧", color: "#4aa3ff" }, protein: { emoji: "🍗", color: "#ff8f5a" }, whey: { emoji: "🥤", color: "#c99bff" }, creatine: { emoji: "⚡", color: "#ffd152" },
  aminos: { emoji: "🧬", color: "#5fe0c0" }, calories: { emoji: "🔥", color: "#ff9f0a" }, vitamins: { emoji: "💊", color: "#ff7fa8" }, custom: { emoji: "✨", color: "#7ab0ff" },
};
