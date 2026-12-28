import "server-only";
import { createClient } from "@/lib/supabase/server";
import { resolveBracket } from "@/modules/competition/bracket";
import { fromRows } from "@/modules/competition/rows";
import { pairPath } from "@/modules/competition/view";
import { getVisiblePairs } from "@/modules/tournaments/queries";
import { pairRecord, placement } from "./history";

const OVER = ["finished", "archived"];

/**
 * Torneos que ha disputado un jugador, del más reciente al más antiguo. RLS decide: cada persona
 * solo puede leer su historial y administración, el de todas.
 */
export async function getPlayerHistory(playerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registration_players")
    .select(
      `registrations!inner (id, status, registration_players (player_id, slot, replaced_at),
         tournament_categories!inner (categories (slug, name),
           tournaments (id, slug, name, status, starts_on, ends_on)))`,
    )
    .eq("player_id", playerId)
    .eq("registrations.status", "confirmed")
    .is("replaced_at", null);
  if (error) throw new Error("No se ha podido cargar el historial", { cause: error });

  const registrations = data.map((row) => row.registrations);
  if (registrations.length === 0) return [];
  const tournamentIds = [...new Set(registrations.map((r) => r.tournament_categories.tournaments.id))];
  const [draws, names] = await Promise.all([
    supabase
      .from("draws")
      .select(
        `draw_entries!inner (registration_id),
         matches (id, bracket, round, position, registration_a_id, registration_b_id, winner_id, status,
           outcome, loser_continues, winner_to_match_id, winner_to_slot, loser_to_match_id, loser_to_slot,
           match_sets (set_number, games_a, games_b))`,
      )
      .eq("status", "published")
      .in("draw_entries.registration_id", registrations.map(({ id }) => id)),
    Promise.all(tournamentIds.map(getVisiblePairs)),
  ]);
  if (draws.error) throw new Error("No se han podido cargar los resultados", { cause: draws.error });

  const pairs = new Map(names.flatMap((map) => [...map]));
  const statesByPair = new Map(
    draws.data.flatMap(({ draw_entries, matches }) => {
      const { nodes, results } = fromRows(matches);
      const states = resolveBracket(nodes, results);
      return draw_entries.map(({ registration_id }) => [registration_id, states] as const);
    }),
  );

  return registrations
    .flatMap((registration) => {
      const { tournaments: tournament, categories: category } = registration.tournament_categories;
      const states = statesByPair.get(registration.id) ?? [];
      const record = pairRecord(states, registration.id);
      const isFinished = OVER.includes(tournament.status);
      // Un torneo por jugar o cancelado sin partidos todavía no es historial.
      if (record.matches.length === 0 && !isFinished) return [];

      const partner = registration.registration_players.find(
        ({ player_id, replaced_at }) => player_id !== playerId && replaced_at === null,
      );
      const isOver = isFinished || pairPath(states, registration.id).next === null;
      return [
        {
          id: registration.id,
          tournamentId: tournament.id,
          tournament,
          category,
          partner: partner
            ? {
                id: partner.player_id,
                // Los dos nombres de la pareja van en el orden de sus puestos.
                name: pairs.get(registration.id)?.split(" / ")[partner.slot - 1] ?? "Compañero",
              }
            : null,
          ...record,
          matches: record.matches.map((match) => ({ ...match, rival: pairs.get(match.rivalId) ?? "Pareja" })),
          placement: placement(record, isOver) ?? (isOver ? null : "En juego"),
        },
      ];
    })
    .sort(
      (a, b) =>
        b.tournament.starts_on.localeCompare(a.tournament.starts_on) || a.category.name.localeCompare(b.category.name, "es"),
    );
}

export type PlayerHistory = Awaited<ReturnType<typeof getPlayerHistory>>;
