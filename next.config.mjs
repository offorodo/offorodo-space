/** @type {import('next').NextConfig} */
const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, "");

export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // The app pages are prebuilt shells that load their data themselves, so a prefetched one stays good.
  experimental: { staleTimes: { static: 3600 } },
  // The gallery reads this folder when a page is requested, so ship it with the server.
  outputFileTracingIncludes: { "/photographs": ["./public/photographs/**/*"] },
  async headers() {
    return [{ source: "/:path*", headers: [
      // The admin pages must never sit inside someone else's frame.
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
    ] },
    // PDF previews of the owner's own files.
    { source: "/blob/files/:id", headers: [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'self'" },
    ] },
    // The theme picker previews the homepage in a frame on this same site.
    { source: "/", has: [{ type: "query", key: "preview" }], headers: [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
    ] }];
  },
  async redirects() {
    // The homepage editor lives inside Admin now; keep old links working.
    return [{ source: "/homepage", destination: "/admin?tab=homepage", permanent: false }];
  },
  async rewrites() {
    return apiOrigin ? [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }] : [];
  },
};
