import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Web de pruebas: también para las imágenes y los PDF, que no llevan etiquetas.
  ...(process.env.TEST_SITE === "1" ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // La web local se abre en 127.0.0.1 (README). Sin esto, Next no activa ahí los formularios al desarrollar.
  allowedDevOrigins: ["127.0.0.1"],
  // El botón de desarrollo de Next tapaba el menú inferior en el móvil.
  devIndicators: false,
  // Carteles y logotipos. El navegador reduce antes los que pasan de MAX_UPLOAD_BYTES (modules/images/limits.ts).
  experimental: { serverActions: { bodySizeLimit: "4.3mb" } },
  // 90 es para la foto y el logotipo de la portada, que se ven a gran tamaño.
  images: { qualities: [75, 90] },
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
