import "server-only";
import { createClient } from "@/lib/supabase/server";
import { compareMatches } from "@/modules/competition/bracket";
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
           tournaments (id, slug, name, starts_on, ends_on)))`,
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

/** Cuadros publicados en los que participa la pareja, con su próximo partido. */
export async function getMyDraw(registrationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("draw_entries")
    .select(
      `draws!inner (status, matches (id, bracket, round, position, registration_a_id, registration_b_id,
         status, scheduled_at, courts (name)))`,
    )
    .eq("registration_id", registrationId)
    .eq("draws.status", "published")
    .maybeSingle();
  if (error) throw new Error("No se ha podido cargar tu cuadro", { cause: error });
  if (!data) return null;

  const { matches } = data.draws;
  const mine = matches
    .filter((m) => m.registration_a_id === registrationId || m.registration_b_id === registrationId)
    .sort(compareMatches);
  const next = mine.find((m) => m.status !== "finished" && m.status !== "cancelled") ?? null;
  const current = next ?? mine.at(-1) ?? null;

  return {
    next,
    current,
    totalRounds: current
      ? Math.max(...matches.filter((m) => m.bracket === current.bracket).map((m) => m.round))
      : 0,
    rivalId: next
      ? next.registration_a_id === registrationId
        ? next.registration_b_id
        : next.registration_a_id
      : null,
  };
}
