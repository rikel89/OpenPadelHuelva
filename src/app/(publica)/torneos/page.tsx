import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { TournamentList } from "@/components/tournament-list";
import { listPublicTournaments } from "@/modules/tournaments/queries";

export const metadata: Metadata = { title: "Torneos" };

export default async function TournamentsPage() {
  const tournaments = await listPublicTournaments();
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
    </div>
  );
}
