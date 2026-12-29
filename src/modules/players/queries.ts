import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MatchState } from "@/modules/competition/bracket";
import { getDraw } from "@/modules/competition/queries";
import { matchTitle, pairPath, slotText } from "@/modules/competition/view";
import { getTournamentBySlug, getVisiblePairs, listVisiblePairs } from "@/modules/tournaments/queries";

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
         tournament_categories!inner (id, categories (slug, short_name),
           tournaments (id, slug, name, status, starts_on, ends_on, clubs (name),
             poster:images (id, width, height))))`,
    )
    .eq("player_id", playerId)
    .is("replaced_at", null);
  if (error) throw new Error("No se han podido cargar tus inscripciones", { cause: error });

  return data
    .map((row) => row.registrations)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Añade el nombre de la pareja y los de sus rivales. Hace una consulta por torneo. */
export async function withPairs(registrations: Awaited<ReturnType<typeof getMyRegistrations>>) {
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

export type MyRegistration = Awaited<ReturnType<typeof withPairs>>[number];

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

/**
 * Torneo en el que juega la persona, con las parejas confirmadas de sus categorías.
 * Null si no tiene ninguna inscripción confirmada en él.
 */
export async function getMyTournament(playerId: string, slug: string) {
  const registrations = (await getMyRegistrations(playerId)).filter(
    ({ status, tournament_categories: { tournaments } }) => status === "confirmed" && tournaments.slug === slug,
  );
  if (registrations.length === 0) return null;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) return null;

  const pairs = await listVisiblePairs(tournament.id);
  // La base de datos también muestra a cada cual sus inscripciones canceladas, y a administración todas.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registrations")
    .select("id, tournament_categories!inner (tournament_id)")
    .eq("tournament_categories.tournament_id", tournament.id)
    .neq("status", "confirmed");
  if (error) throw new Error("No se han podido cargar las parejas", { cause: error });
  const notPlaying = new Set(data.map(({ id }) => id));

  return {
    tournament,
    entries: registrations.map((registration) => ({
      id: registration.id,
      categoryId: registration.tournament_categories.id,
      category: registration.tournament_categories.categories,
      pair: pairs.find(({ id }) => id === registration.id)?.name ?? "Pareja sin nombre visible",
      reference: registration.reference,
      pairs: pairs
        .filter(
          (pair) => pair.categoryId === registration.tournament_categories.id && !notPlaying.has(pair.id),
        )
        .sort((a, b) => a.name.localeCompare(b.name, "es")),
    })),
  };
}
