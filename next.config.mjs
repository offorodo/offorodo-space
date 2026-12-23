/** @type {import('next').NextConfig} */
const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, "");

export default {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      // The admin pages must never sit inside someone else's frame.
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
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
