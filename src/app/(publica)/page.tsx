import Link from "next/link";
import { CourtSurface } from "@/components/brand/court-surface";
import { CategoryPlaces } from "@/components/category-places";
import { EmptyState } from "@/components/states";
import { TournamentList } from "@/components/tournament-list";
import { TournamentMeta } from "@/components/tournament-meta";
import { Button } from "@/components/ui/button";
import { tournamentWindow } from "@/modules/registrations/eligibility";
import {
  getAvailability,
  getTournamentBySlug,
  listPublicTournaments,
} from "@/modules/tournaments/queries";

export default async function HomePage() {
  const tournaments = await listPublicTournaments();
  const [next, ...others] = tournaments;

  if (!next) {
    return (
      <CourtSurface className="px-4 py-24 md:px-6">
        <div className="mx-auto max-w-6xl">
          <h1 className="headline text-7xl md:text-9xl">Open Pádel Tour</h1>
          <p className="mt-6 max-w-md text-lg">
            Ahora mismo no hay torneos publicados. El próximo aparecerá en esta página.
          </p>
        </div>
      </CourtSurface>
    );
  }

  const [detail, availability] = await Promise.all([
    getTournamentBySlug(next.slug),
    getAvailability(next.id),
  ]);

  return (
    <>
      <CourtSurface>
        <div className="mx-auto flex min-h-[70svh] max-w-6xl flex-col justify-end px-4 pb-10 pt-24 md:min-h-[600px] md:px-6 md:pb-16">
          <p className="font-semibold">
            {next.status === "in_progress" ? "Se está jugando" : "Próximo torneo"}
          </p>
          <h1 className="headline mt-3 max-w-[9ch] text-[clamp(4.5rem,21vw,10rem)]">{next.name}</h1>
          <TournamentMeta
            className="mt-6 text-lg"
            startsOn={next.starts_on}
            endsOn={next.ends_on}
            club={next.clubs}
          />
          <Button asChild size="lg" className="mt-8 w-full sm:w-fit">
            <Link href={`/torneos/${next.slug}`}>Ver torneo</Link>
          </Button>
        </div>
      </CourtSurface>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 md:px-6 lg:grid-cols-[3fr_2fr] lg:gap-16">
        <section aria-labelledby="plazas">
          <h2 id="plazas" className="title text-4xl">
            Plazas por categoría
          </h2>
          {detail && detail.tournament_categories.length > 0 ? (
            <CategoryPlaces
              className="mt-5"
              categories={detail.tournament_categories}
              availability={availability}
              registerPath={
                tournamentWindow(next, new Date()) === "open" ? `/torneos/${next.slug}/inscripcion` : undefined
              }
            />
          ) : (
            <EmptyState
              className="mt-5"
              title="Categorías por anunciar"
              description="La organización todavía no ha publicado las categorías de este torneo."
            />
          )}
        </section>
        {others.length > 0 && (
          <section aria-labelledby="siguientes">
            <h2 id="siguientes" className="title text-4xl">
              Siguientes torneos
            </h2>
            <TournamentList className="mt-5" tournaments={others} />
          </section>
        )}
      </div>
    </>
  );
}
