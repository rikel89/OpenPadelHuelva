import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Pareja y torneo de una inscripción, con los nombres de sus fichas. Solo los lee administración. */
export async function getPairForSubstitution(registrationId: string) {
  if (!z.uuid().safeParse(registrationId).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registrations")
    .select(
      `id, status,
       registration_players (slot, players (player_private (player_id, first_name, last_name, email, birth_date))),
       tournament_categories (rules, categories (name), tournaments (slug, name, status, rules, regulations))`,
    )
    .eq("id", registrationId)
    .is("registration_players.replaced_at", null)
    .maybeSingle();
  if (error) throw new Error("No se ha podido cargar la inscripción", { cause: error });
  if (!data) return null;
  const { tournaments: tournament, categories, rules } = data.tournament_categories;
  return {
    id: data.id,
    status: data.status,
    tournament,
    category: categories.name,
    categoryRules: rules,
    players: data.registration_players
      .sort((a, b) => a.slot - b.slot)
      .flatMap(({ players }) => players.player_private ?? [])
      .map((player) => ({
        id: player.player_id,
        name: `${player.first_name} ${player.last_name}`,
        firstName: player.first_name,
        lastName: player.last_name,
        email: player.email,
        birthDate: player.birth_date,
      })),
  };
}

export const canSubstitute = ({ status, tournament }: NonNullable<Awaited<ReturnType<typeof getPairForSubstitution>>>) =>
  status === "confirmed" && !["finished", "archived", "cancelled"].includes(tournament.status);
