import { currentLocale } from "./locale";
import { createClient } from "./session";

/** No answer from the server: no reception, or a gym's wifi that leads nowhere. */
export class Offline extends Error {}
/** The server answered no. */
export class Refused extends Error {
  constructor(public code: string) { super(code); }
}
export interface Answer { props?: unknown; tabs?: unknown; value?: unknown; redirect?: string; missing?: boolean; error?: string }

const API = process.env.APP_API_URL!;
let quietUntil = 0; // after a failure the next few calls don't each wait for a timeout
export const reachable = () => navigator.onLine !== false && Date.now() >= quietUntil;
export const tryAgain = () => { quietUntil = 0; };

function late<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Offline()), ms))]);
}

async function token(): Promise<string | null> {
  const { data, error } = await createClient().auth.getSession();
  if (error?.name === "AuthRetryableFetchError") throw new Offline();
  return data.session?.access_token ?? null;
}

export async function ask<T = Answer>(what: string, body?: unknown, { signedIn = true, ms = 15_000 } = {}): Promise<T> {
  if (!reachable()) throw new Offline();
  try {
    const bearer = signedIn ? await late(token(), 10_000) : null;
    const res = await fetch(`${API}/api/app/${what}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...(bearer && { authorization: `Bearer ${bearer}` }), ...(body !== undefined && { "content-type": "application/json" }), "x-repup-locale": currentLocale(), "x-repup-tz": Intl.DateTimeFormat().resolvedOptions().timeZone ?? "" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(ms),
    });
    if (!(res.headers.get("content-type") ?? "").includes("json") || [502, 503, 504].includes(res.status)) throw new Offline();
    const answer = (await res.json()) as Answer;
    if (answer.error) throw new Refused(answer.error);
    return answer as T;
  } catch (error) {
    if (error instanceof Refused) throw error;
    quietUntil = Date.now() + 8_000;
    throw new Offline();
  }
}
