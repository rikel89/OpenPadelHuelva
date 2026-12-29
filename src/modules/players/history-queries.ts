import "server-only";
import { createClient } from "@/lib/supabase/server";
import { resolveBracket } from "@/modules/competition/bracket";
import { fromRows } from "@/modules/competition/rows";
import { pairPath } from "@/modules/competition/view";
import { getVisiblePairs } from "@/modules/tournaments/queries";
import { pairRecord, placement } from "./history";

const OVER = ["finished", "archived"];

/**
 * Nombre de un jugador y torneos que ha disputado, del más reciente al más antiguo. Lo puede pedir
 * quien haya entrado con su cuenta: `player_entries` decide qué inscripciones le enseña. El nombre es
 * null si no hay ninguna.
 */
export async function getPlayerHistory(playerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("player_entries", { p_player_id: playerId });
  if (error) throw new Error("No se ha podido cargar el historial", { cause: error });
  if (data.length === 0) return { name: null, entries: [] };

  const registrations = data.map((row) => ({
    id: row.registration_id,
    // Los tipos generados no saben que faltan si no hay compañero o sus datos están por revisar.
    partnerId: row.partner_id as string | null,
    partnerSlot: row.partner_slot as number | null,
    category: { slug: row.category_slug, name: row.category_name },
    tournament: {
      id: row.tournament_id,
      slug: row.tournament_slug,
      name: row.tournament_name,
      status: row.tournament_status,
      starts_on: row.starts_on,
      ends_on: row.ends_on,
    },
  }));
  const tournamentIds = [...new Set(registrations.map(({ tournament }) => tournament.id))];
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

  const entries = registrations
    .flatMap((registration) => {
      const { tournament, category, partnerId, partnerSlot } = registration;
      const states = statesByPair.get(registration.id) ?? [];
      const record = pairRecord(states, registration.id);
      const isFinished = OVER.includes(tournament.status);
      // Un torneo por jugar o cancelado sin partidos todavía no es historial.
      if (record.matches.length === 0 && !isFinished) return [];

      const isOver = isFinished || pairPath(states, registration.id).next === null;
      return [
        {
          id: registration.id,
          tournamentId: tournament.id,
          tournament,
          category,
          partner: partnerSlot
            ? {
                id: partnerId,
                // Los dos nombres de la pareja van en el orden de sus puestos.
                name: pairs.get(registration.id)?.split(" / ")[partnerSlot - 1] ?? "Compañero",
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
  return { name: data[0].player_name, entries };
}

export type PlayerHistory = Awaited<ReturnType<typeof getPlayerHistory>>["entries"];
