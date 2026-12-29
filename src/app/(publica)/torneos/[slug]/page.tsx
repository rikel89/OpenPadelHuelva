import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourtSurface } from "@/components/brand/court-surface";
import { CategoryPlaces } from "@/components/category-places";
import { LiveUpdates } from "@/components/live-updates";
import { PrizeList } from "@/components/prize-list";
import { SponsorList } from "@/components/sponsor-list";
import { EmptyState } from "@/components/states";
import { TournamentMeta } from "@/components/tournament-meta";
import { TournamentPoster } from "@/components/tournament-poster";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { liveUpdates } from "@/modules/competition/live";
import { imageUrl } from "@/modules/images/limits";
import { tournamentWindow, type WindowState } from "@/modules/registrations/eligibility";
import { groupPrizes } from "@/modules/tournaments/prizes";
import { getAvailability, getTournamentBySlug } from "@/modules/tournaments/queries";

type Tournament = NonNullable<Awaited<ReturnType<typeof getTournamentBySlug>>>;

export async function generateMetadata({ params }: PageProps<"/torneos/[slug]">): Promise<Metadata> {
  const tournament = await getTournamentBySlug((await params).slug);
  return { title: tournament?.name ?? "Torneo no encontrado" };
}

function windowText(tournament: Tournament, state: WindowState) {
  if (tournament.status === "in_progress") return "El torneo se está jugando.";
  if (tournament.status === "finished" || tournament.status === "archived") return "Este torneo ya ha terminado.";
  if (tournament.status === "cancelled") return "Este torneo se ha cancelado.";
  switch (state) {
    case "open":
      return `Plazo de inscripción abierto hasta el ${formatDateTime(tournament.registration_closes_at!)}.`;
    case "not_open_yet":
      return `La inscripción se abre el ${formatDateTime(tournament.registration_opens_at!)}.`;
    case "closed":
      return "El plazo de inscripción ha terminado.";
    case "not_available":
      return "El plazo de inscripción está por anunciar.";
  }
}

export default async function TournamentPage({ params }: PageProps<"/torneos/[slug]">) {
  const tournament = await getTournamentBySlug((await params).slug);
  if (!tournament) notFound();
  const availability = await getAvailability(tournament.id);
  const state = tournamentWindow(tournament, new Date());
  const registerPath = state === "open" ? `/torneos/${tournament.slug}/inscripcion` : undefined;
  const hasPlaces = tournament.tournament_categories.some(
    (category) => category.is_open && (availability.get(category.id)?.available ?? 0) > 0,
  );

  const hasPairs =
    tournament.pairs_public && [...availability.values()].some(({ confirmed }) => confirmed > 0);
  const hasDraws = tournament.tournament_categories.some(({ draws }) =>
    draws.some(({ status }) => status === "published"),
  );
  const prizes = groupPrizes(tournament.tournament_prizes, tournament.tournament_categories);
  const sponsors = [...tournament.tournament_sponsors].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <>
      <LiveUpdates {...liveUpdates([tournament])} hidden />
      <CourtSurface>
        <div
          className={cn(
            "mx-auto max-w-6xl px-4 pb-10 pt-16 md:px-6 md:pb-14",
            tournament.poster ? "grid items-end gap-10 md:grid-cols-[minmax(0,1fr)_auto] md:pt-14" : "md:pt-28",
          )}
        >
          <div>
            <h1 className="headline max-w-[12ch] text-[clamp(4rem,17vw,8rem)]">{tournament.name}</h1>
            <TournamentMeta
              className="mt-6 text-lg"
              startsOn={tournament.starts_on}
              endsOn={tournament.ends_on}
              club={tournament.clubs}
            />
            <div className="mt-8 flex flex-col gap-3 empty:hidden sm:flex-row sm:flex-wrap">
              {registerPath && hasPlaces && (
                <Button asChild size="lg">
                  <Link href={registerPath}>Inscribir pareja</Link>
                </Button>
              )}
              {hasPairs && (
                <Button asChild size="lg" variant="outline">
                  <Link href={`/torneos/${tournament.slug}/parejas`}>Ver parejas</Link>
                </Button>
              )}
              {hasDraws && (
                <Button asChild size="lg" variant={registerPath && hasPlaces ? "outline" : "default"}>
                  <Link href={`/torneos/${tournament.slug}/cuadros`}>Ver cuadros</Link>
                </Button>
              )}
              {hasDraws && (
                <Button asChild size="lg" variant="outline">
                  <Link href={`/torneos/${tournament.slug}/horarios`}>Ver horarios</Link>
                </Button>
              )}
            </div>
          </div>
          {tournament.poster && (
            <a
              href={imageUrl(tournament.poster.id)}
              target="_blank"
              rel="noopener"
              aria-label="Ver el cartel a tamaño completo"
              className="w-fit max-md:mx-auto"
            >
              <TournamentPoster
                poster={tournament.poster}
                name={tournament.name}
                sizes="(min-width: 768px) 380px, 90vw"
                className="h-auto max-h-[30rem] w-auto max-w-full rounded-lg shadow-2xl md:max-w-[22rem] lg:max-w-[26rem]"
                preload
              />
            </a>
          )}
        </div>
      </CourtSurface>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-10 md:px-6 md:py-14 lg:grid-cols-[3fr_2fr] lg:gap-16">
        <section aria-labelledby="categorias">
          <h2 id="categorias" className="title text-4xl">
            Categorías
          </h2>
          <p className="mt-2 text-muted-foreground">{windowText(tournament, state)}</p>
          {tournament.tournament_categories.length > 0 ? (
            <CategoryPlaces
              className="mt-5"
              categories={tournament.tournament_categories}
              availability={availability}
              tournamentPath={`/torneos/${tournament.slug}`}
              registerPath={registerPath}
              showPlaces={state === "open" || state === "not_open_yet"}
            />
          ) : (
            <EmptyState
              className="mt-5"
              title="Categorías por anunciar"
              description="La organización todavía no ha publicado las categorías de este torneo."
            />
          )}
        </section>

        <div className="grid content-start gap-10">
          {tournament.description && (
            <section aria-labelledby="info">
              <h2 id="info" className="title text-3xl">
                El torneo
              </h2>
              <p className="mt-3 max-w-prose leading-relaxed">{tournament.description}</p>
            </section>
          )}
          <section aria-labelledby="premios">
            <h2 id="premios" className="title text-3xl">
              Premios
            </h2>
            {prizes.length > 0 ? (
              <PrizeList className="mt-3" groups={prizes} />
            ) : (
              <p className="mt-3 text-muted-foreground">La organización todavía no ha anunciado los premios.</p>
            )}
          </section>
          <section aria-labelledby="normativa">
            <h2 id="normativa" className="title text-3xl">
              Normativa
            </h2>
            <p className="mt-3 max-w-prose whitespace-pre-line leading-relaxed">
              {tournament.regulations ?? "La organización todavía no ha publicado la normativa."}
            </p>
          </section>
        </div>
      </div>

      {sponsors.length > 0 && (
        <section aria-labelledby="patrocinadores" className="mx-auto max-w-6xl px-4 pb-12 md:px-6 md:pb-16">
          <h2 id="patrocinadores" className="title text-4xl">
            Patrocinadores
          </h2>
          <SponsorList className="mt-5" sponsors={sponsors.map(({ sponsors: sponsor }) => sponsor)} />
        </section>
      )}
    </>
  );
}
