import "server-only";
import { createClient } from "@/lib/supabase/server";
import { resolveBracket } from "./bracket";
import { fromRows } from "./rows";

/** Categorías de un torneo con sus sorteos. RLS solo deja ver los borradores a administración. */
export async function listDrawCategories(tournamentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tournament_categories")
    .select("id, is_open, rules, categories (slug, name, short_name, sort_order), draws (id, status)")
    .eq("tournament_id", tournamentId)
    .neq("draws.status", "superseded");
  if (error) throw new Error("No se han podido cargar los cuadros", { cause: error });
  return data
    .sort((a, b) => a.categories.sort_order - b.categories.sort_order)
    .map(({ draws, categories, ...category }) => ({
      ...category,
      slug: categories.slug,
      name: categories.name,
      shortName: categories.short_name,
      draftId: draws.find(({ status }) => status === "draft")?.id ?? null,
      publishedId: draws.find(({ status }) => status === "published")?.id ?? null,
    }));
}

export type DrawCategory = Awaited<ReturnType<typeof listDrawCategories>>[number];

/** Cuadros completos con el estado de cada partido. Los que no existen o no se pueden ver no salen. */
export async function getDraws(drawIds: string[]) {
  if (drawIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("draws")
    .select(
      `id, status, version, random_seed, rules_snapshot, published_at, tournament_category_id,
       tournament_categories (rules, tournaments (id, rules)),
       draw_entries (registration_id, position),
       matches (id, bracket, round, position, registration_a_id, registration_b_id, winner_id, status,
         outcome, loser_continues, winner_to_match_id, winner_to_slot, loser_to_match_id, loser_to_slot,
         scheduled_at, court_id, courts (name), match_sets (set_number, games_a, games_b))`,
    )
    .in("id", drawIds);
  if (error) throw new Error("No se ha podido cargar el cuadro", { cause: error });

  return data.map(({ matches, draw_entries, ...draw }) => {
    const { nodes, results } = fromRows(matches);
    return {
      ...draw,
      nodes,
      results,
      states: resolveBracket(nodes, results),
      entries: draw_entries
        .map((entry) => ({ registrationId: entry.registration_id, position: entry.position }))
        .sort((a, b) => a.position - b.position),
      schedule: new Map(
        matches.map((match) => [match.id, { at: match.scheduled_at, courtId: match.court_id, court: match.courts?.name ?? null }]),
      ),
    };
  });
}

export type Draw = Awaited<ReturnType<typeof getDraws>>[number];

/** Un cuadro, o null si no existe o no se puede ver. */
export async function getDraw(drawId: string): Promise<Draw | null> {
  return (await getDraws([drawId]))[0] ?? null;
}

/** Parejas que entrarían ahora en el sorteo. Solo las lee administración. */
export async function listConfirmedPairs(tournamentCategoryId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registrations")
    .select("id")
    .eq("tournament_category_id", tournamentCategoryId)
    .eq("status", "confirmed");
  if (error) throw new Error("No se han podido cargar las parejas", { cause: error });
  return data.map(({ id }) => id);
}
