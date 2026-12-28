import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Demo mode (no DATABASE_URL) runs PGlite and applies ./drizzle/*.sql at startup.
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*.sql", "./node_modules/@electric-sql/pglite/dist/**/*"] },
  experimental: {
    // File uploads (PDF/images up to 8MB as base64) go through server actions.
    serverActions: { bodySizeLimit: "14mb" },
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Lesson decks are shown inside the app's own pages.
      { source: "/lessons/:path*", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
};

export default nextConfig;
