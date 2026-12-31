import type { Metadata, Viewport } from "next";
import { AppEffects } from "@/components/glass/motion";
import { Toaster } from "@/components/glass/controls";
import { NativeBridge } from "@/components/NativeBridge";
import { isRtl } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { getI18n } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/site";
import "glisse/styles.css";
import "./globals.css";
import "@/components/glass/glass.css";
import "@/components/screens.css";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.landing.metaTitle, template: "%s · RepUp" },
    description: t.landing.metaDescription,
    applicationName: "RepUp",
    appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "RepUp" },
    icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
    openGraph: { type: "website", siteName: "RepUp", title: t.landing.metaTitle, description: t.landing.metaDescription, locale: locale === "he" ? "he_IL" : "en_GB" },
    twitter: { card: "summary_large_image" },
    formatDetection: { telephone: false },
  };
}

// Zooming stays allowed: some people need it to read.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0a0d12", colorScheme: "dark" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale } = await getI18n();
  return (
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"}>
      <body>
        <I18nProvider locale={locale}>
          {children}
          <Toaster />
          <AppEffects />
          <NativeBridge />
        </I18nProvider>
      </body>
    </html>
  );
}
