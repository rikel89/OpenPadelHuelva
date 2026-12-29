import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { toLocalInput } from "@/lib/dates";
import { getManagedTournament } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { DuplicateForm } from "./duplicate-form";

export const metadata: Metadata = { title: "Duplicar torneo" };

export default async function DuplicateTournamentPage({ params }: PageProps<"/admin/torneos/[id]/duplicar">) {
  const { id } = await params;
  await requireAdmin(`/admin/torneos/${id}/duplicar`);
  const tournament = z.uuid().safeParse(id).success ? await getManagedTournament(id) : null;
  if (!tournament) notFound();

  return (
    <div className="max-w-4xl">
      <Link href={`/admin/torneos/${id}`} className="text-sm text-blue underline underline-offset-4">
        {tournament.name}
      </Link>
      <h1 className="headline mt-3 text-5xl md:text-6xl">Duplicar torneo</h1>
      <p className="mb-6 mt-3 max-w-prose text-muted-foreground">
        Se crea un borrador con la misma sede, textos, normativa, categorías, plazas, precios, premios y
        patrocinadores. No se copian el cartel, las inscripciones, los cuadros ni los horarios, y las
        categorías que ya no usas se quedan fuera con sus premios.
      </p>
      <DuplicateForm
        id={id}
        name={tournament.name}
        dates={{
          startsOn: tournament.starts_on,
          endsOn: tournament.ends_on,
          opensAt: toLocalInput(tournament.registration_opens_at),
          closesAt: toLocalInput(tournament.registration_closes_at),
        }}
      />
    </div>
  );
}
