import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { SponsorLogo } from "@/components/sponsor-list";
import { listSponsors } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { SponsorForm } from "./sponsor-form";

export const metadata: Metadata = { title: "Patrocinadores" };

const SUMMARY =
  "flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-3 hover:bg-accent [&::-webkit-details-marker]:hidden";

export default async function SponsorsPage() {
  await requireAdmin("/admin/torneos/patrocinadores");
  const sponsors = await listSponsors();
  return (
    <div className="max-w-4xl">
      <Link href="/admin/torneos" className="text-sm text-blue underline underline-offset-4">
        Todos los torneos
      </Link>
      <h1 className="headline mt-3 text-5xl md:text-6xl">Patrocinadores</h1>
      <p className="mb-6 mt-3 max-w-prose text-muted-foreground">
        La lista común a todos los torneos. En cada torneo eliges cuáles se muestran y en qué orden. Lo
        que cambies aquí cambia en todos.
      </p>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {sponsors.map((sponsor) => (
          <li key={sponsor.id}>
            <details className="group">
              <summary className={SUMMARY}>
                {sponsor.logo && (
                  <span aria-hidden className="flex h-10 w-16 shrink-0 items-center justify-center">
                    <SponsorLogo sponsor={sponsor} />
                  </span>
                )}
                <span className="title min-w-0 flex-1 text-2xl [overflow-wrap:anywhere]">{sponsor.name}</span>
                <span className="hidden text-sm text-muted-foreground sm:block">
                  {sponsor.tournamentCount === 1 ? "1 torneo" : `${sponsor.tournamentCount} torneos`}
                </span>
                <ChevronDown aria-hidden className="size-5 shrink-0 text-blue group-open:rotate-180" />
              </summary>
              <SponsorForm sponsor={sponsor} />
            </details>
          </li>
        ))}
        {/* La clave cambia al crear uno: el formulario vuelve vacío para el siguiente. */}
        <li key={`nuevo-${sponsors.length}`}>
          <details className="group" open={sponsors.length === 0}>
            <summary className={`${SUMMARY} font-semibold text-blue`}>
              <Plus aria-hidden className="size-5 shrink-0" />
              Añadir patrocinador
            </summary>
            <SponsorForm />
          </details>
        </li>
      </ul>
    </div>
  );
}
