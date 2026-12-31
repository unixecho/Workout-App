import type { Instrumentation } from "next";

/** Answers our own actions give on purpose (src/lib/server/guard.ts), not faults. */
const EXPECTED = new Set(["signed_out", "invalid", "forbidden", "slow_down", "failed", "guest"]);

/** Whatever no one caught. The route's pattern is logged, never the address with its ids. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || EXPECTED.has((error as Error)?.message)) return;
  const { logError } = await import("@/lib/server/log");
  logError(`${context.routeType} ${context.routePath}`, error);
};
