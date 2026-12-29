import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

const submittedSchema = z.object({ display_name: z.string() });

/**
 * Inscripción a partir de su enlace secreto. Mientras los datos estén por revisar, los nombres
 * son los que se escribieron en el formulario: los del perfil podrían revelar a quién pertenece un correo.
 */
export async function getRegistrationByToken(token: string) {
  if (!z.uuid().safeParse(token).success) return null;
  const { data, error } = await createAdminClient()
    .from("registrations")
    .select(
      `reference, status, price_cents, payments (status),
       registration_submissions (slot, submitted, needs_review),
       registration_players (slot, replaced_at, players (display_name)),
       tournament_categories (id, categories (name),
         tournaments (slug, name, starts_on, ends_on, clubs (name, city)))`,
    )
    .eq("access_token", token)
    .maybeSingle();
  if (error) throw new Error("No se ha podido cargar la inscripción", { cause: error });
  if (!data) return null;

  const { registration_submissions, registration_players: members, payments, tournament_categories: category, ...registration } = data;
  return {
    ...registration,
    isPaid: payments.some((payment) => payment.status === "succeeded"),
    category: { id: category.id, name: category.categories.name },
    tournament: category.tournaments,
    players: registration_submissions
      .sort((a, b) => a.slot - b.slot)
      .map(({ slot, submitted, needs_review }) => {
        const member = members.find((m) => m.slot === slot && m.replaced_at === null);
        return needs_review || !member
          ? submittedSchema.parse(submitted).display_name
          : member.players.display_name;
      }),
  };
}
