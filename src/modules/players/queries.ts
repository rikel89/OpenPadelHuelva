import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MatchState } from "@/modules/competition/bracket";
import { getDraw } from "@/modules/competition/queries";
import { matchTitle, pairPath, slotText } from "@/modules/competition/view";
import { getVisiblePairs } from "@/modules/tournaments/queries";

export async function getMyPlayer(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("player_private")
    .select("player_id, first_name, last_name, email, phone, birth_date")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("No se ha podido cargar tu perfil", { cause: error });
  return data;
}

export async function getMyRegistrations(playerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registration_players")
    .select(
      `registrations!inner (id, reference, status, created_at, access_token,
         tournament_categories!inner (categories (slug, short_name),
           tournaments (id, slug, name, status, starts_on, ends_on, clubs (name))))`,
    )
    .eq("player_id", playerId)
    .is("replaced_at", null);
  if (error) throw new Error("No se han podido cargar tus inscripciones", { cause: error });

  const registrations = data
    .map((row) => row.registrations)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const tournamentIds = [...new Set(registrations.map((r) => r.tournament_categories.tournaments.id))];
  const pairs = new Map(
    (await Promise.all(tournamentIds.map(getVisiblePairs))).flatMap((map) => [...map]),
  );
  return registrations.map((registration) => ({
    ...registration,
    pair: pairs.get(registration.id) ?? "Pareja sin nombre visible",
    pairs,
  }));
}

export type MyRegistration = Awaited<ReturnType<typeof getMyRegistrations>>[number];

/** Cuadro publicado de la pareja: su próximo partido y lo que vendría después. Null si no hay. */
export async function getMyDraw(registrationId: string, pairs: Map<string, string>) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("draw_entries")
    .select("draws!inner (id, status)")
    .eq("registration_id", registrationId)
    .eq("draws.status", "published")
    .maybeSingle();
  if (error) throw new Error("No se ha podido cargar tu cuadro", { cause: error });
  const draw = data && (await getDraw(data.draws.id));
  if (!draw) return null;

  const { next, current, ifWins, ifLoses } = pairPath(draw.states, registrationId);
  const describe = (state: MatchState | null) =>
    state && { title: matchTitle(state, draw.states), ...draw.schedule.get(state.node.id)! };
  const rival =
    next && (next.a.kind === "pair" && next.a.id === registrationId ? next.b : next.a);

  return {
    next: describe(next),
    rival: rival && slotText(rival, draw.states, (id) => pairs.get(id) ?? "Pareja"),
    ifWins: describe(ifWins),
    ifLoses: describe(ifLoses),
    current: current && { bracket: current.node.bracket, round: current.node.round },
    totalRounds: current
      ? Math.max(...draw.states.filter((s) => s.node.bracket === current.node.bracket).map((s) => s.node.round))
      : 0,
  };
}
