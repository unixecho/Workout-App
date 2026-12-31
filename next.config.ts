import type { NextConfig } from "next";

/**
 * Headers every response carries. The Content-Security-Policy is separate:
 * it needs a fresh nonce per request, so src/proxy.ts sets it.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // camera: kept for this site only, for the planned form check (docs/FD.md §14).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  // Don't tell scanners which framework's advisories to try.
  poweredByHeader: false,
  experimental: {
    // A tab seen in the last minutes shows at once; every save revalidates it.
    staleTimes: { dynamic: 180, static: 600 },
    serverActions: { bodySizeLimit: "200kb" },
    optimizePackageImports: ["glisse"],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
      { source: "/.well-known/:file*", headers: [{ key: "Content-Type", value: "application/json" }] },
    ];
  },
};

export default nextConfig;
