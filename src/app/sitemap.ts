import { createClient } from "@supabase/supabase-js";
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/library", "/legal/privacy", "/legal/terms", "/legal/accessibility"].map((p) => ({ url: `${SITE_URL}${p || "/"}`, priority: p === "" ? 1 : 0.6 }));
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key } = process.env;
  if (!url || !key) return pages;
  const { data } = await createClient(url, key, { auth: { persistSession: false } }).from("exercises").select("slug").order("slug");
  return [...pages, ...(data ?? []).map(({ slug }) => ({ url: `${SITE_URL}/library/${slug}`, priority: 0.5 }))];
}
