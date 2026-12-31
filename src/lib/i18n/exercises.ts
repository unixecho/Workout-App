import { HE_EXERCISES, HE_SENTENCES } from "./exercises.he";
import type { Locale } from "./index";

/** Library content in the person's language. The database holds English. Server-side only: the map is large. */
export const exerciseName = (e: { slug: string; name: string }, locale: Locale) => (locale === "he" ? (HE_EXERCISES[e.slug]?.[0] ?? e.name) : e.name);
export const exerciseCue = (e: { slug: string; form_cues?: string | null }, locale: Locale) => (locale === "he" ? (HE_EXERCISES[e.slug]?.[1] ?? e.form_cues ?? null) : (e.form_cues ?? null));
export const sentence = <T extends string | null>(text: T, locale: Locale): T => (locale === "he" && text ? ((HE_SENTENCES[text] ?? text) as T) : text);
/** "a; b; c." → ["A", "B", "C"] */
export const cueSteps = (cue: string | null) => (cue ?? "").split(";").map((s) => s.trim().replace(/\.$/, "")).filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1));
