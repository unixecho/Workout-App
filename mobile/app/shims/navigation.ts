import { navigate, usePath } from "../router";
import { refresh } from "../store";

const router = {
  push: (to: string) => navigate(to),
  replace: (to: string) => navigate(to, { replace: true }),
  back: () => (window.history.length > 1 ? window.history.back() : navigate("/today", { replace: true })),
  forward: () => window.history.forward(),
  refresh: () => void refresh(),
  prefetch: () => undefined,
};
export const useRouter = () => router;
export const usePathname = () => usePath().split("?")[0];
/** Redirects do not travel as errors here (see actions.ts). */
export const unstable_rethrow = () => undefined;
