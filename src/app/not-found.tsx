import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return <main className="ob" style={{ justifyContent: "center", textAlign: "center" }}><h1 className="ob__title">{t.errors.missingTitle}</h1><p className="ob__sub">{t.errors.missingBody}</p><Link href="/today" className="gl-btn gl-btn--main">{t.errors.home}</Link></main>;
}
