import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Open Pádel Huelva",
    short_name: "Pádel Huelva",
    description: "Torneos de pádel de Open Pádel Huelva",
    lang: "es",
    start_url: "/",
    display: "standalone",
    background_color: "#003D91",
    theme_color: "#06172E",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
