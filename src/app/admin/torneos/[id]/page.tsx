import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { EmptyState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getManagedTournament, listClubs, listSponsors } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { TOURNAMENT_STATUS } from "@/modules/labels";
import { statusChanges } from "@/modules/tournaments/status";
import { TournamentForm } from "../tournament-form";
import { CategoriesForm } from "./categories-form";
import { PosterForm } from "./poster-form";
import { PrizesForm } from "./prizes-form";
import { SponsorsForm } from "./sponsors-form";
import { StatusPanel } from "./status-panel";

export const metadata: Metadata = { title: "Gestionar torneo" };

type Tournament = NonNullable<Awaited<ReturnType<typeof getManagedTournament>>>;

/** Lo que falta para que alguien pueda inscribirse. No impide publicar. */
function missingForRegistration(tournament: Tournament): string[] {
  return [
    !tournament.categories.some((c) => c.included && c.isOpen) && "alguna categoría que admita parejas",
    !tournament.registration_opens_at && "el plazo de inscripción",
    !tournament.club_id && "la sede",
  ].filter((item) => item !== false);
}

export default async function ManageTournamentPage({ params }: PageProps<"/admin/torneos/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/torneos/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [tournament, clubs, sponsors] = await Promise.all([
    getManagedTournament(id),
    listClubs(),
    listSponsors(),
  ]);
  if (!tournament) notFound();

  const status = TOURNAMENT_STATUS[tournament.status];
  const isUpcoming = tournament.status === "draft" || tournament.status === "published";
  const missing = isUpcoming ? missingForRegistration(tournament) : [];
  const prizeCategories = tournament.categories.flatMap(({ tournamentCategoryId, name }) =>
    tournamentCategoryId ? [{ id: tournamentCategoryId, name }] : [],
  );

  return (
    <>
      <Link href="/admin/torneos" className="text-sm text-blue underline underline-offset-4">
        Todos los torneos
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="headline text-5xl md:text-6xl">{tournament.name}</h1>
        <Badge variant={status.variant}>{status.text}</Badge>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href={`/admin?torneo=${tournament.slug}`}>Ver resumen</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/torneos/${tournament.slug}`}>
            {tournament.status === "draft" ? "Vista previa" : "Ver en la web"}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/admin/torneos/${tournament.id}/duplicar`}>Duplicar</Link>
        </Button>
      </div>

      {missing.length > 0 && (
        <p className="mt-6 rounded-lg border-l-4 border-blue bg-accent p-4">
          Para abrir inscripciones falta {new Intl.ListFormat("es").format(missing)}.
        </p>
      )}

      <div className="mt-10 grid max-w-4xl gap-12">
        <section aria-labelledby="datos">
          <h2 id="datos" className="title mb-4 text-3xl">
            Datos del torneo
          </h2>
          <TournamentForm tournament={tournament} clubs={clubs} />
        </section>

        <section aria-labelledby="cartel">
          <h2 id="cartel" className="title mb-4 text-3xl">
            Cartel
          </h2>
          <PosterForm tournamentId={tournament.id} name={tournament.name} poster={tournament.poster} />
        </section>

        <section aria-labelledby="categorias">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 id="categorias" className="title text-3xl">
              Categorías, plazas y precios
            </h2>
            <Link href="/admin/torneos/categorias" className="text-sm text-blue underline underline-offset-4">
              Editar la lista de categorías
            </Link>
          </div>
          {tournament.categories.length > 0 ? (
            <CategoriesForm tournamentId={tournament.id} categories={tournament.categories} />
          ) : (
            <EmptyState
              title="No hay categorías creadas"
              description="Crea primero las categorías de la organización y después elige aquí las de este torneo."
            />
          )}
        </section>

        <section aria-labelledby="premios">
          <h2 id="premios" className="title mb-4 text-3xl">
            Premios
          </h2>
          <PrizesForm
            // Si cambian las categorías del torneo, la lista se vuelve a cargar con las actuales.
            key={prizeCategories.map(({ id }) => id).join()}
            tournamentId={tournament.id}
            categories={prizeCategories}
            prizes={tournament.prizes}
          />
        </section>

        <section aria-labelledby="patrocinadores">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 id="patrocinadores" className="title text-3xl">
              Patrocinadores
            </h2>
            <Link href="/admin/torneos/patrocinadores" className="text-sm text-blue underline underline-offset-4">
              Crear o editar patrocinadores
            </Link>
          </div>
          {sponsors.length > 0 ? (
            <SponsorsForm tournamentId={tournament.id} sponsors={sponsors} selectedIds={tournament.sponsorIds} />
          ) : (
            <EmptyState
              title="No hay patrocinadores creados"
              description="Crea primero los patrocinadores de la organización y después elige aquí los de este torneo."
            />
          )}
        </section>

        <section aria-labelledby="estado">
          <h2 id="estado" className="title mb-4 text-3xl">
            Estado
          </h2>
          <StatusPanel
            // Al cambiar de estado se descarta cualquier confirmación a medias.
            key={tournament.status}
            tournamentId={tournament.id}
            status={tournament.status}
            changes={statusChanges(tournament.status, tournament.hasRegistrations)}
          />
        </section>
      </div>
    </>
  );
}
