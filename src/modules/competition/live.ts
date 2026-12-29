import type { TournamentStatus } from "@/modules/tournaments/status";

/** Lo que necesita `LiveUpdates`. Un torneo terminado o cancelado ya no cambia: no se escucha. */
export function liveUpdates(tournaments: { id: string; status: TournamentStatus }[]) {
  const active = tournaments.filter(({ status }) => status === "published" || status === "in_progress");
  return {
    tournamentIds: [...new Set(active.map(({ id }) => id))].sort(),
    renderedAt: Date.now(),
  };
}
