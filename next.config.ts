import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // La web local se abre en 127.0.0.1 (README). Sin esto, Next no activa ahí los formularios al desarrollar.
  allowedDevOrigins: ["127.0.0.1"],
  // Carteles y logotipos. El navegador reduce antes los que pasan de MAX_UPLOAD_BYTES (modules/images/limits.ts).
  experimental: { serverActions: { bodySizeLimit: "4.3mb" } },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
