import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

const SUMMARY =
  "id, slug, name, status, starts_on, ends_on, registration_opens_at, registration_closes_at, clubs (name, city), poster:images (id, width, height)" as const;

/** Torneos visibles para quien consulta; los borradores solo llegan a administración. */
export async function listTournaments() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tournaments")
    .select(SUMMARY)
    .order("starts_on", { ascending: true });
  if (error) throw new Error("No se han podido cargar los torneos", { cause: error });
  return data;
}

export async function listPublicTournaments() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tournaments")
    .select(SUMMARY)
    .in("status", ["published", "in_progress"])
    .order("starts_on", { ascending: true });
  if (error) throw new Error("No se han podido cargar los torneos", { cause: error });
  return data;
}

/** `cache` evita repetir la consulta: la piden el título de la página y su contenido. */
export const getTournamentBySlug = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tournaments")
    .select(
      `${SUMMARY}, description, regulations, rules,
       tournament_categories (id, price_cents, is_open, rules, categories (name, short_name, gender, sort_order), draws (status)),
       tournament_prizes (id, title, bracket, tournament_category_id, sort_order),
       tournament_sponsors (sort_order, sponsors (id, name, website_url, logo:images (id, width, height)))`,
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error("No se ha podido cargar el torneo", { cause: error });
  return data;
});

export async function getAvailability(tournamentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tournament_availability", {
    p_tournament_id: tournamentId,
  });
  if (error) throw new Error("No se han podido cargar las plazas", { cause: error });
  return new Map(data.map((row) => [row.tournament_category_id, row]));
}

/** Parejas que la base de datos permite ver a quien consulta. */
export async function listVisiblePairs(tournamentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("visible_pairs", { p_tournament_id: tournamentId });
  if (error) throw new Error("No se han podido cargar las parejas", { cause: error });
  return data.map((row) => ({
    id: row.registration_id,
    categoryId: row.tournament_category_id,
    name: `${row.player_one} / ${row.player_two}`,
  }));
}

/** Los nombres de esas parejas, por inscripción. */
export async function getVisiblePairs(tournamentId: string) {
  return new Map((await listVisiblePairs(tournamentId)).map(({ id, name }) => [id, name]));
}
