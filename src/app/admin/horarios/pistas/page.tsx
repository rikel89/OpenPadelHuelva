import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { requireAdmin } from "@/modules/auth/session";
import { listVenues } from "@/modules/competition/schedule-queries";
import { CourtsForm } from "./courts-form";

export const metadata: Metadata = { title: "Pistas" };

export default async function CourtsPage() {
  await requireAdmin("/admin/horarios/pistas");
  const venues = await listVenues();
  return (
    <div className="max-w-4xl">
      <Link href="/admin/horarios" className="text-sm text-blue underline underline-offset-4">
        Volver a horarios
      </Link>
      <h1 className="headline mt-3 text-5xl md:text-6xl">Pistas</h1>
      <p className="mb-8 mt-3 max-w-prose text-muted-foreground">
        Las pistas de cada sede valen para todos los torneos que se jueguen en ella. Si una no se puede usar,
        desmárcala: los partidos que ya la tienen no se borran.
      </p>
      {venues.length > 0 ? (
        <div className="grid gap-10">
          {venues.map((venue) => (
            <section key={venue.id} aria-label={venue.name}>
              <h2 className="title mb-4 text-3xl">
                {venue.name}, {venue.city}
              </h2>
              <CourtsForm clubId={venue.id} courts={venue.courts} />
            </section>
          ))}
        </div>
      ) : (
        <EmptyState title="Todavía no hay sedes" description="Se crean al elegir la sede en los datos de un torneo." />
      )}
    </div>
  );
}
