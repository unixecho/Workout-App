import "server-only";
import * as friends from "@/app/(tabs)/friends/actions";
import * as fuel from "@/app/(tabs)/fuel/actions";
import * as plan from "@/app/(tabs)/plan/actions";
import * as profile from "@/app/(tabs)/profile/actions";
import * as stats from "@/app/(tabs)/stats/actions";
import * as library from "@/app/library/actions";
import * as onboarding from "@/app/onboarding/actions";
import * as sessions from "@/app/sessions/[dayId]/actions";
import * as workout from "@/app/workout/[dayId]/actions";

/**
 * What the installed app may ask the server to do: exactly the website's own
 * server actions, each of which checks the person and every value itself.
 * tests/unit/app.test.ts fails when an action is missing here.
 */
export const APP_ACTIONS: Record<string, unknown> = { ...friends, ...fuel, ...plan, ...profile, ...stats, ...library, ...onboarding, ...sessions, ...workout };
