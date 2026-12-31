import { NextResponse } from "next/server";
import { isAppOrigin } from "@/lib/app-origins";
import { asLocale, negotiateLocale } from "@/lib/i18n";
import { APP_ACTIONS } from "@/lib/server/app-actions";
import { asApp } from "@/lib/server/app-request";
import { ActionError, getLocalNow, rateLimit, requireUser } from "@/lib/server/guard";
import { logError } from "@/lib/server/log";
import { exportData } from "@/lib/server/export";
import { loadBadges } from "@/lib/server/screens/badges";
import { loadFriends } from "@/lib/server/screens/friends";
import { loadFuel } from "@/lib/server/screens/fuel";
import { loadAllExercises, loadExercise, loadLibrary } from "@/lib/server/screens/library";
import { loadPlan } from "@/lib/server/screens/plan";
import { loadProfile } from "@/lib/server/screens/profile";
import { loadSession } from "@/lib/server/screens/session";
import { loadOnboarding, loadTabs, loadWelcome } from "@/lib/server/screens/start";
import { loadStats } from "@/lib/server/screens/stats";
import { loadToday } from "@/lib/server/screens/today";
import { loadWorkout } from "@/lib/server/screens/workout";
import { addDays } from "@/lib/time";
import { publicConfig } from "./config";

/**
 * The installed app's door to the server. The app brings its own screens and
 * asks here for what goes on them; every answer comes from the same code as
 * the website's pages and actions, so there is one set of rules.
 */
const TABS: Record<string, () => Promise<object>> = { today: loadToday, plan: loadPlan, fuel: loadFuel, stats: loadStats, friends: loadFriends, profile: loadProfile };

async function screen(path: string): Promise<object> {
  const url = new URL(path, "https://app.invalid");
  const [name, id, ...rest] = url.pathname.split("/").filter(Boolean);
  const pick = url.searchParams.get("pick");
  if (rest.length) return { missing: true };
  if (!id) {
    if (Object.hasOwn(TABS, name)) { const [props, tabs] = await Promise.all([TABS[name](), loadTabs()]); return { props, tabs }; }
    if (name === "badges") return { props: await loadBadges() };
    if (name === "library") return { props: await loadLibrary(pick) };
    if (name === "onboarding") return { props: await loadOnboarding() };
    if (name === "welcome") return { props: await loadWelcome() };
  } else {
    if (name === "workout") return { props: await loadWorkout(id) };
    if (name === "sessions") return { props: await loadSession(id) };
    if (name === "library") return { props: await loadExercise(id, pick) };
  }
  return { missing: true };
}

/** What a gym in a basement needs: the coming week, its workouts and the library. */
async function offline() {
  const { user } = await requireUser();
  await rateLimit(`offline:${user.id}`, 60, 3600);
  const [now, plan, fuel, exercises, library] = await Promise.all([getLocalNow(), loadPlan(), loadFuel(), loadAllExercises(), loadLibrary()]);
  const [todays, workouts] = await Promise.all([
    Promise.all(Array.from({ length: 7 }, (_, i) => loadToday(i).then((props) => ({ date: addDays(now.date, i), props })))),
    Promise.all(plan.days.filter((d) => !d.is_rest_day).map(async (d) => [`/workout/${d.id}`, await loadWorkout(d.id)] as const)),
  ]);
  return { todays, screens: { "/plan": plan, "/fuel": fuel, "/library": library, ...exercises, ...Object.fromEntries(workouts) } };
}

async function action(request: Request): Promise<object> {
  const text = await request.text();
  if (text.length > 64_000) throw new ActionError("invalid");
  const body = JSON.parse(text) as { name?: unknown; args?: unknown };
  const run = typeof body.name === "string" && Object.hasOwn(APP_ACTIONS, body.name) ? APP_ACTIONS[body.name] : null;
  if (typeof run !== "function" || !Array.isArray(body.args) || body.args.length > 8) throw new ActionError("invalid");
  return { value: (await run(...body.args)) ?? null };
}

/** redirect() and notFound() travel as errors; the app follows them itself. */
function answerFor(error: unknown): [object, number] {
  const digest = String((error as { digest?: unknown } | null)?.digest ?? "");
  if (digest.startsWith("NEXT_REDIRECT")) return [{ redirect: digest.split(";").slice(2, -2).join(";") }, 200];
  if (digest === "NEXT_HTTP_ERROR_FALLBACK;404") return [{ missing: true }, 200];
  if (error instanceof ActionError) return [{ error: error.code }, error.code === "signed_out" ? 401 : error.code === "slow_down" ? 429 : 400];
  if (error instanceof SyntaxError) return [{ error: "invalid" }, 400];
  logError("app", error);
  return [{ error: "failed" }, 500];
}

const cors = (request: Request): Record<string, string> => {
  const origin = request.headers.get("origin");
  return isAppOrigin(origin) ? { "Access-Control-Allow-Origin": origin!, "Access-Control-Allow-Headers": "authorization, content-type, x-repup-locale, x-repup-tz", "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Max-Age": "7200", Vary: "Origin" } : { Vary: "Origin" };
};

async function handle(request: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params;
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
  const locale = asLocale(request.headers.get("x-repup-locale")) ?? negotiateLocale(request.headers.get("accept-language"));
  let answer: object, status = 200;
  try {
    answer = await asApp({ token, locale, tz: request.headers.get("x-repup-tz") }, async () => {
      if (request.method === "POST") return what === "action" ? action(request) : { missing: true };
      if (what === "config") return publicConfig();
      if (what === "screen") return screen(new URL(request.url).searchParams.get("path") ?? "/");
      if (what === "offline") return offline();
      if (what === "export") return exportData();
      return { missing: true };
    });
  } catch (error) {
    [answer, status] = answerFor(error);
  }
  return NextResponse.json(answer, { status, headers: { ...cors(request), "Cache-Control": "no-store" } });
}
export const GET = handle;
export const POST = handle;
export const OPTIONS = (request: Request) => new NextResponse(null, { status: 204, headers: cors(request) });
