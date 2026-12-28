import type { Database } from "@/lib/supabase/database.types";
import type { MatchNode, MatchResult, MatchState, Slot, SlotState } from "./bracket";

type Row = Database["public"]["Tables"]["matches"]["Row"];
export type MatchRow = Pick<
  Row,
  | "id" | "bracket" | "round" | "position" | "registration_a_id" | "registration_b_id" | "winner_id"
  | "status" | "outcome" | "loser_continues" | "winner_to_match_id" | "winner_to_slot"
  | "loser_to_match_id" | "loser_to_slot"
> & { match_sets: { set_number: number; games_a: number; games_b: number }[] };

const target = (matchId: string | null, slot: number | null) =>
  matchId && slot ? { matchId, slot: slot as Slot } : null;

/** Cuadro y resultados tal como los entiende el motor. */
export function fromRows(rows: readonly MatchRow[]) {
  const nodes = rows.map((row): MatchNode => {
    // Las demás parejas guardadas son el efecto de los resultados: el motor las vuelve a calcular.
    const isEntry = row.bracket === "main" && row.round === 1;
    return {
      id: row.id,
      bracket: row.bracket,
      round: row.round,
      position: row.position,
      entryA: isEntry ? row.registration_a_id : null,
      entryB: isEntry ? row.registration_b_id : null,
      winnerTo: target(row.winner_to_match_id, row.winner_to_slot),
      loserTo: target(row.loser_to_match_id, row.loser_to_slot),
    };
  });
  const results = new Map<string, MatchResult>();
  for (const row of rows) {
    if (row.status !== "finished" || row.outcome === null || row.outcome === "bye") continue;
    if (!row.registration_a_id || !row.registration_b_id || !row.winner_id) continue;
    results.set(row.id, {
      pairA: row.registration_a_id,
      pairB: row.registration_b_id,
      winnerId: row.winner_id,
      outcome: row.outcome,
      sets: [...row.match_sets]
        .sort((a, b) => a.set_number - b.set_number)
        .map((set) => ({ a: set.games_a, b: set.games_b })),
      loserContinues: row.loser_continues,
    });
  }
  return { nodes, results };
}

const pairId = (slot: SlotState) => (slot.kind === "pair" ? slot.id : null);

/** Partido como lo esperan `save_draft_draw` y `save_match_result`. */
export function toRow({ node, a, b, status, winnerId, result }: MatchState) {
  return {
    id: node.id,
    bracket: node.bracket,
    round: node.round,
    position: node.position,
    winner_to_match_id: node.winnerTo?.matchId ?? null,
    winner_to_slot: node.winnerTo?.slot ?? null,
    loser_to_match_id: node.loserTo?.matchId ?? null,
    loser_to_slot: node.loserTo?.slot ?? null,
    registration_a_id: pairId(a),
    registration_b_id: pairId(b),
    winner_id: winnerId,
    state: status === "void" ? "void" : winnerId ? "finished" : "pending",
    outcome: status === "bye" ? ("bye" as const) : (result?.outcome ?? null),
    loser_continues: result?.loserContinues ?? true,
    sets: result?.sets ?? [],
  };
}

/** Solo los partidos que un resultado ha cambiado. */
export function changedRows(before: readonly MatchState[], after: readonly MatchState[]) {
  const previous = new Map(before.map((state) => [state.node.id, JSON.stringify(toRow(state))]));
  return after.map(toRow).filter((row) => previous.get(row.id) !== JSON.stringify(row));
}
