"use client";

import { useEffect } from "react";
import { useI18n } from "@/lib/i18n/client";

/** Something broke: say so plainly and offer a way on. Details stay in the log. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => { console.error(error.digest ?? error.message); }, [error]);
  return <main className="ob" style={{ justifyContent: "center", textAlign: "center" }}><h1 className="ob__title">{t.errors.title}</h1><p className="ob__sub">{t.errors.body}</p><button type="button" className="gl-btn gl-btn--main" onClick={reset}>{t.errors.retry}</button></main>;
}
