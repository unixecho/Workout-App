import Link from "next/link";
import { Icon, type IconName } from "@/components/glass/Icon";
import type { Dictionary, Locale } from "@/lib/i18n";
import { LanguageLink } from "./LanguageLink";
import { ShowRoom } from "./ShowRoom";

const FEATURES: { key: keyof Dictionary["landing"]["features"]; icon: IconName }[] = [
  { key: "coach", icon: "bell" }, { key: "place", icon: "pin" }, { key: "learns", icon: "stats" }, { key: "fuel", icon: "drop" }, { key: "friends", icon: "friends" }, { key: "yours", icon: "shield" },
];

export function Landing({ locale, t, appStore, playStore }: { locale: Locale; t: Dictionary; appStore: string | null; playStore: string | null }) {
  const l = t.landing;
  return (
    <div className="ld">
      <header className="ld-top">
        <span className="ld-logo">RepUp</span>
        <nav aria-label={l.navLabel}>
          <Link href="/library" className="ld-top__link">{l.library}</Link>
          <LanguageLink to={locale === "he" ? "en" : "he"} />
          <Link href="/onboarding" className="gl-btn gl-btn--small">{l.signIn}</Link>
        </nav>
      </header>

      <main>
        <section className="ld-hero">
          <div>
            <h1>{l.title}</h1>
            <p className="ld-lead">{l.lead}</p>
            <div className="ld-cta">
              <Link href="/onboarding" className="gl-btn gl-btn--main" style={{ minHeight: 60, paddingInline: 30, fontSize: 18 }}>{t.onboarding.startFree}</Link>
              <span className="gl-note">{l.noSignup}</span>
            </div>
            <Stores t={t} appStore={appStore} playStore={playStore} />
          </div>
          <ShowRoom />
        </section>

        <section className="ld-nag" aria-labelledby="nag">
          <div><h2 id="nag">{l.nagTitle}</h2><p>{l.nagBody}</p></div>
          <ul>{l.nags.map((n) => <li key={n.title} className="gl-surf"><span className="ld-nag__icon" aria-hidden>{n.emoji}</span><span><b>{n.title}</b><span className="gl-note">{n.body}</span></span><time className="gl-note">{n.time}</time></li>)}</ul>
        </section>

        <section aria-labelledby="features">
          <h2 id="features">{l.featuresTitle}</h2>
          <ul className="ld-grid">{FEATURES.map(({ key, icon }) => <li key={key} className="gl-surf"><span className="gl-chipicon"><Icon name={icon} /></span><h3>{l.features[key].title}</h3><p>{l.features[key].body}</p></li>)}</ul>
        </section>

        <section aria-labelledby="how">
          <h2 id="how">{l.howTitle}</h2>
          <ol className="ld-steps">{l.steps.map((s, i) => <li key={s.title}><span aria-hidden>{i + 1}</span><h3>{s.title}</h3><p>{s.body}</p></li>)}</ol>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq">{l.faqTitle}</h2>
          <div className="gl-surf gl-surf--flush">{l.faq.map((f) => <details key={f.q} className="ld-faq gl-row--line"><summary>{f.q}<Icon name="plus" size={18} /></summary><p>{f.a}</p></details>)}</div>
        </section>

        <section className="ld-end"><h2>{l.endTitle}</h2><Link href="/onboarding" className="gl-btn gl-btn--main" style={{ minHeight: 60, paddingInline: 30, fontSize: 18 }}>{t.onboarding.startFree}</Link></section>
      </main>

      <footer className="ld-foot">
        <span className="gl-note">© RepUp</span>
        <nav aria-label={l.footerLabel}><Link href="/library">{l.library}</Link>{(["privacy", "terms", "accessibility", "delete-account"] as const).map((p) => <Link key={p} href={`/legal/${p}`}>{t.legal.titles[p]}</Link>)}</nav>
      </footer>
    </div>
  );
}

/** Real store links once the apps are out; until then it says so instead of linking nowhere. */
function Stores({ t, appStore, playStore }: { t: Dictionary; appStore: string | null; playStore: string | null }) {
  const l = t.landing;
  if (!appStore && !playStore) return <p className="gl-note" style={{ marginTop: 18 }}>{l.storesSoon}</p>;
  return (
    <div className="gl-chips" style={{ marginTop: 18 }}>
      {appStore && <a className="gl-btn" href={appStore}><bdi>App Store</bdi></a>}
      {playStore && <a className="gl-btn" href={playStore}><bdi>Google Play</bdi></a>}
    </div>
  );
}
