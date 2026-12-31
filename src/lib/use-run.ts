"use client";

import { unstable_rethrow } from "next/navigation";
import { useCallback, useTransition } from "react";
import { toast } from "@/components/glass/controls";
import { useI18n } from "@/lib/i18n/client";

/**
 * Runs a server action behind an optimistic update. If it fails, the person
 * is told in their own language and `undo` puts the screen back.
 */
export function useRun() {
  const { t } = useI18n();
  const [busy, start] = useTransition();
  const run = useCallback((action: () => Promise<unknown>, undo?: () => void) => {
    start(async () => {
      try {
        await action();
      } catch (error) {
        unstable_rethrow(error); // redirects travel as errors
        undo?.();
        toast(t.common.failed, "bad");
      }
    });
  }, [t]);
  return [busy, run] as const;
}
