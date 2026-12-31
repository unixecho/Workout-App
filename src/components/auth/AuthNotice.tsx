"use client";

import { useEffect } from "react";
import { toast } from "@/components/glass/controls";
import { useI18n } from "@/lib/i18n/client";

/** Explains a sign-in that came back with ?auth=… and cleans the address. */
export function AuthNotice() {
  const { t } = useI18n();
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("auth");
    if (code !== "exists" && code !== "cancelled" && code !== "failed") return;
    toast(t.auth.problems[code], code === "cancelled" ? "info" : "bad");
    url.searchParams.delete("auth");
    window.history.replaceState(window.history.state, "", url);
  }, [t]);
  return null;
}
