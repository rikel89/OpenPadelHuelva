import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourtSurface } from "@/components/brand/court-surface";
import { PrizeList } from "@/components/prize-list";
import { SponsorList } from "@/components/sponsor-list";
import { TournamentMeta } from "@/components/tournament-meta";
import { TournamentPoster } from "@/components/tournament-poster";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireUser } from "@/modules/auth/session";
import { imageUrl } from "@/modules/images/limits";
import { getMyPlayer, getMyTournament } from "@/modules/players/queries";
import { groupPrizes } from "@/modules/tournaments/prizes";

export const metadata: Metadata = { title: "Mi torneo" };

const CARD = "rounded-lg border bg-card p-5 md:p-6";

export default async function MyTournamentPage({ params }: PageProps<"/mi/torneos/[slug]">) {
  const { slug } = await params;
  const user = await requireUser(`/mi/torneos/${slug}`);
  const player = await getMyPlayer(user.id);
  const mine = player && (await getMyTournament(player.player_id, slug));
  if (!mine) notFound();

  const { tournament, entries } = mine;
  const myCategories = new Set(entries.map(({ categoryId }) => categoryId));
  const prizes = groupPrizes(
    tournament.tournament_prizes,
    tournament.tournament_categories.filter(({ id }) => myCategories.has(id)),
  );
  const sponsors = tournament.tournament_sponsors
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(({ sponsors: sponsor }) => sponsor);
  const hasDraw = (categoryId: string) =>
    tournament.tournament_categories.some(
      ({ id, draws }) => id === categoryId && draws.some(({ status }) => status === "published"),
    );

  return (
    <>
      <CourtSurface line={false}>
        <div className="mx-auto max-w-5xl px-4 pb-16 pt-8 md:px-6">
          <Link href="/mi" className="text-sm underline underline-offset-4">
            Mi competición
          </Link>
          <h1 className="headline mt-4 text-6xl md:text-7xl">{tournament.name}</h1>
          <TournamentMeta
            className="mt-5"
            startsOn={tournament.starts_on}
            endsOn={tournament.ends_on}
            club={tournament.clubs}
          />
        </div>
      </CourtSurface>

      <div
        className={cn(
          "relative mx-auto -mt-8 grid max-w-5xl items-start gap-6 px-4 pb-12 md:px-6",
          tournament.poster && "md:grid-cols-[minmax(0,1fr)_18rem]",
        )}
      >
        {tournament.poster && (
          <a
            href={imageUrl(tournament.poster.id)}
            target="_blank"
            rel="noopener"
            aria-label="Ver el cartel a tamaño completo"
            className="mx-auto w-full max-w-72 md:order-last"
          >
            <TournamentPoster
              poster={tournament.poster}
              name={tournament.name}
              sizes="288px"
              className="h-auto w-full rounded-lg border bg-card"
              preload
            />
          </a>
        )}

        <div className="grid min-w-0 gap-6">
          {entries.map((entry) => (
            <section key={entry.id} aria-labelledby={`parejas-${entry.id}`} className={CARD}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 id={`parejas-${entry.id}`} className="title text-3xl">
                  Parejas de {entry.category.short_name}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {entry.pairs.length === 1 ? "1 inscrita" : `${entry.pairs.length} inscritas`}
                </p>
              </div>
              <ol className="mt-4 divide-y border-y">
                {entry.pairs.map((pair) => (
                  <li key={pair.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className={cn("min-w-0", pair.id === entry.id && "font-semibold")}>{pair.name}</span>
                    {pair.id === entry.id && <Badge variant="info">Tu pareja</Badge>}
                  </li>
                ))}
              </ol>
              {hasDraw(entry.categoryId) && (
                <div className="mt-5 flex flex-wrap gap-3">
                  <Button asChild variant="outline">
                    <Link href={`/torneos/${slug}/cuadros?categoria=${entry.category.slug}`}>Ver el cuadro</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href={`/torneos/${slug}/horarios?categoria=${entry.category.slug}`}>Ver los horarios</Link>
                  </Button>
                </div>
              )}
            </section>
          ))}

          <section aria-labelledby="premios" className={CARD}>
            <h2 id="premios" className="title text-3xl">
              Premios
            </h2>
            {prizes.length > 0 ? (
              <PrizeList className="mt-4" groups={prizes} />
            ) : (
              <p className="mt-3 text-muted-foreground">La organización todavía no ha anunciado los premios.</p>
            )}
          </section>

          <section aria-labelledby="normativa" className={CARD}>
            <h2 id="normativa" className="title text-3xl">
              Normativa
            </h2>
            <p className="mt-3 max-w-prose whitespace-pre-line leading-relaxed">
              {tournament.regulations ?? "La organización todavía no ha publicado la normativa."}
            </p>
          </section>
        </div>

        {sponsors.length > 0 && (
          <section aria-labelledby="patrocinadores" className="md:order-last md:col-span-full">
            <h2 id="patrocinadores" className="title text-3xl">
              Patrocinadores
            </h2>
            <SponsorList className="mt-4" sponsors={sponsors} />
          </section>
        )}
      </div>
    </>
  );
}
