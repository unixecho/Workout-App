"use client";

import { useState } from "react";
import { Exercise3D } from "@/components/Exercise3D";
import { useI18n } from "@/lib/i18n/client";

const DEMOS = [
  { slug: "barbell-back-squat", pattern: "squat", muscles: ["Quads", "Glutes"], mistakes: ["Knees caving inward"] },
  { slug: "push-up", pattern: "push", muscles: ["Chest", "Triceps"], mistakes: ["Sagging hips"] },
  { slug: "barbell-deadlift", pattern: "hinge", muscles: ["Hamstrings", "Glutes", "Back"], mistakes: ["Rounding the lower back"] },
];

/** The real 3D trainer, on the front page. */
export function ShowRoom() {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  const demo = DEMOS[i];
  return (
    <div className="gl-surf" style={{ padding: 14 }}>
      <Exercise3D key={demo.slug} {...demo} mistakeText={t.landing.demos[i].mistake} name={t.landing.demos[i].name} height={400} />
      <div className="gl-chips" role="group" aria-label={t.landing.demoLabel} style={{ marginTop: 12, justifyContent: "center" }}>
        {DEMOS.map((d, n) => <button key={d.slug} type="button" className="gl-chip" aria-pressed={n === i} onClick={() => setI(n)}>{t.landing.demos[n].name}</button>)}
      </div>
    </div>
  );
}
