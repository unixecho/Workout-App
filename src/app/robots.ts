import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ["/$", "/library", "/legal/"], disallow: ["/api/", "/auth/", "/today", "/plan", "/fuel", "/stats", "/friends", "/profile", "/workout/", "/sessions/", "/welcome"] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
