import type { Metadata } from "next";
import { Roboto_Condensed } from "next/font/google";
import { AppSection } from "@/components/landing/app-section";
import { CompetitionSection } from "@/components/landing/competition-section";
import { FaqSection } from "@/components/landing/faq-section";
import { FactsStrip, Hero } from "@/components/landing/hero";
import { ClosingCta, LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { INITIAL_CATEGORIES, TournamentSection } from "@/components/landing/tournament-section";
import styles from "@/components/landing/landing.module.css";
import { cn } from "@/lib/utils";
import { areaOf } from "@/modules/auth/area";
import { getSessionUser } from "@/modules/auth/session";
import { getAvailability, getTournamentBySlug, listPublicTournaments } from "@/modules/tournaments/queries";
import { gendersText } from "@/modules/tournaments/showcase";

// El diseño pide Arial Narrow o Roboto Condensed. La segunda se puede servir, y así el titular es igual en todos los equipos.
const landingFont = Roboto_Condensed({
  variable: "--font-landing",
  subsets: ["latin"],
  weight: "900",
  style: "italic",
});

const title = "Open Pádel Huelva | Vive la competición";
const description =
  "Torneos de pádel por parejas en Huelva: inscripción, categorías, cuadros, horarios y resultados.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "Open Pádel Huelva", locale: "es_ES", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default async function LandingPage() {
  const [user, [next, ...others]] = await Promise.all([getSessionUser(), listPublicTournaments()]);
  const [tournament, availability] = next
    ? await Promise.all([getTournamentBySlug(next.slug), getAvailability(next.id)])
    : [null, new Map()];

  const { href: areaPath, label } = areaOf(user);
  const areaLabel = areaPath === "/admin" ? label : "Área de jugador";
  const published = tournament?.tournament_categories.map(({ categories }) => categories) ?? [];
  const categories = published.length > 0 ? published : INITIAL_CATEGORIES;

  return (
    <div className={cn(styles.landing, landingFont.variable)}>
      <LandingHeader areaPath={areaPath} areaLabel={areaLabel} showAdmin={!!user?.isAdmin && areaPath !== "/admin"} />
      <main id="contenido">
        <div id="inicio">
          <Hero areaPath={areaPath} />
        </div>
        <FactsStrip
          categories={categories.length}
          genders={gendersText(categories.map(({ gender }) => gender))}
        />
        <TournamentSection
          tournament={tournament}
          availability={availability}
          others={others}
          areaPath={areaPath}
        />
        <CompetitionSection />
        <AppSection areaPath={areaPath} />
        <FaqSection />
        <ClosingCta areaPath={areaPath} areaLabel={areaLabel} />
      </main>
      <LandingFooter />
    </div>
  );
}
