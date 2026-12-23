/** @type {import('next').NextConfig} */
const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, "");

export default {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    // The homepage editor lives inside Admin now; keep old links working.
    return [{ source: "/homepage", destination: "/admin?tab=homepage", permanent: false }];
  },
  async rewrites() {
    return apiOrigin ? [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }] : [];
  },
};
