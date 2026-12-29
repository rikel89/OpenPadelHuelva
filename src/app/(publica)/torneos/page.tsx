import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { TournamentList } from "@/components/tournament-list";
import { listPastTournaments, listPublicTournaments } from "@/modules/tournaments/queries";

export const metadata: Metadata = { title: "Torneos" };

export default async function TournamentsPage() {
  const [tournaments, past] = await Promise.all([listPublicTournaments(), listPastTournaments()]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-14">
      <h1 className="headline text-6xl md:text-7xl">Torneos</h1>
      {tournaments.length > 0 ? (
        <TournamentList className="mt-8 md:grid-cols-2" tournaments={tournaments} />
      ) : (
        <EmptyState
          className="mt-8"
          title="No hay torneos publicados"
          description="El próximo torneo aparecerá aquí en cuanto la organización lo publique."
        />
      )}
      {past.length > 0 && (
        <section aria-labelledby="anteriores" className="mt-14">
          <h2 id="anteriores" className="title text-4xl">
            Torneos anteriores
          </h2>
          <TournamentList className="mt-5 md:grid-cols-2" tournaments={past} />
        </section>
      )}
    </div>
  );
}
