import { redirect } from "next/navigation";
import { Landing } from "@/components/landing/Landing";
import { getViewer } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";
import { APP_STORE_URL, PLAY_STORE_URL, SITE_URL } from "@/lib/site";

export const metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [{ profile }, { locale, t }] = await Promise.all([getViewer(), getI18n()]);
  if (profile) redirect("/today");
  const about = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", name: "RepUp", url: SITE_URL, inLanguage: ["he", "en"], applicationCategory: "HealthApplication", operatingSystem: "Web, iOS, Android",
    description: t.landing.metaDescription, offers: { "@type": "Offer", price: "0", priceCurrency: "ILS" },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about).replace(/</g, "\\u003c") }} />
      <Landing locale={locale} t={t} appStore={APP_STORE_URL} playStore={PLAY_STORE_URL} />
    </>
  );
}
