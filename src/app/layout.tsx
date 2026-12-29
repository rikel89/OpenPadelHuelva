import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { getPublicEnv, isTestSite } from "@/lib/env";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["700", "800"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  metadataBase: new URL(getPublicEnv().NEXT_PUBLIC_SITE_URL),
  title: { default: "Open Pádel Huelva", template: "%s | Open Pádel Huelva" },
  description: "Torneos de pádel por parejas organizados por Open Pádel Huelva.",
  applicationName: "Open Pádel Huelva",
  appleWebApp: { capable: true, title: "Pádel Huelva", statusBarStyle: "black-translucent" },
  ...(isTestSite && { robots: { index: false, follow: false } }),
};

export const viewport: Viewport = { themeColor: "#06172E", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${barlow.variable} antialiased`}
    >
      <body className="min-h-dvh font-sans">
        <a
          href="#contenido"
          className="sr-only z-50 rounded-lg bg-lime px-4 py-3 font-semibold text-navy focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Saltar al contenido
        </a>
        {isTestSite && (
          <p className="bg-lime px-4 py-2 text-center text-sm font-semibold text-navy">
            Versión de pruebas: los torneos y las inscripciones no son reales.
          </p>
        )}
        {children}
      </body>
    </html>
  );
}
