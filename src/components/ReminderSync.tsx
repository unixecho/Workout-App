"use client";

import { useEffect } from "react";
import type { Nudge } from "@/lib/coach/nudges";
import { scheduleToday } from "@/lib/reminders";

/** Inside the installed app, hands today's nudges to the phone. Does nothing on the web. */
export function ReminderSync({ nudges, hour }: { nudges: Nudge[]; hour: number }) {
  const key = JSON.stringify([nudges, hour]);
  useEffect(() => {
    const [list, now] = JSON.parse(key) as [Nudge[], number];
    void scheduleToday(list, now);
  }, [key]);
  return null;
}
