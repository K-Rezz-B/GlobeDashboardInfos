import type { NextConfig } from "next";
import path from "node:path";

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];
const longCache = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }];

const config: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: path.resolve(".") },
  async headers() {
    return [
      { source: "/:path*", headers: security },
      { source: "/geo/:path*", headers: longCache },
      { source: "/textures/:path*", headers: longCache },
    ];
  },
};
export default config;
