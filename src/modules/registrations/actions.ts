"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { today } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/modules/auth/session";
import { requireRules, resolveRules } from "@/modules/competition/rules";
import { allowRequest } from "@/modules/limits/allow-request";
import { sendEmailsAfterResponse } from "@/modules/notifications/dispatch";
import { publicDisplayName, type PlayerInput } from "@/modules/players/schema";
import { formError, invalidForm, type FormState } from "@/modules/tournaments/form-state";
import { getTournamentBySlug } from "@/modules/tournaments/queries";
import { consentDocuments } from "./consents";
import { ageProblem, pairProblem, tournamentWindow } from "./eligibility";
import { PLAYER_SLOTS, pairFormSchema, readPairForm } from "./schema";

const FAILED = "No se ha podido hacer la inscripción. Vuelve a intentarlo en unos minutos.";

const TOO_MANY = formError(
  "Desde esta conexión se han enviado muchas inscripciones seguidas. Espera una hora o avisa a la organización. No se ha guardado nada.",
);
const CLOSED = formError("El plazo de inscripción de este torneo no está abierto.");
const CATEGORY_CLOSED = formError("No se ha hecho la inscripción.", {
  categoryId: "Esta categoría ya no admite inscripciones. Elige otra.",
});

/** Rechazos de `create_pair_registration`. No dicen a cuál de los dos jugadores se refieren. */
const REJECTIONS: Record<string, FormState> = {
  registration_closed: CLOSED,
  category_not_available: CATEGORY_CLOSED,
  category_full: formError("No se ha hecho la inscripción.", {
    categoryId: "Se acaba de ocupar la última plaza de esta categoría.",
  }),
  price_changed: formError("El precio de la categoría acaba de cambiar. Revísalo y vuelve a enviar el formulario."),
  player_already_registered: formError(
    "Esta pareja no puede inscribirse aquí: alguno de los dos ya tiene una inscripción en esta categoría.",
  ),
  player_in_too_many_categories: formError(
    "Esta pareja no puede inscribirse aquí: alguno de los dos ya está en el máximo de categorías que permite este torneo.",
  ),
};

const toRow = (player: PlayerInput) => ({
  first_name: player.firstName,
  last_name: player.lastName,
  email: player.email,
  phone: player.phone,
  birth_date: player.birthDate,
  display_name: publicDisplayName(player.firstName, player.lastName),
});

/** Inscribe a una pareja. Queda confirmada al momento: se paga el día del torneo. */
export async function registerPair(slug: string, _: FormState, formData: FormData): Promise<FormState> {
  const parsed = pairFormSchema.safeParse(readPairForm(formData));
  if (!parsed.success) return invalidForm(parsed.error, (path) => path.join("."));
  const input = parsed.data;

  const tournament = await getTournamentBySlug(slug);
  if (!tournament || tournamentWindow(tournament, new Date()) !== "open") return CLOSED;
  const category = tournament.tournament_categories.find(({ id }) => id === input.categoryId);
  if (!category) return CATEGORY_CLOSED;

  const samePerson = pairProblem(input.one, input.two);
  if (samePerson) {
    return formError("Revisa los campos marcados. No se ha guardado nada.", {
      "two.email":
        samePerson === "same_email"
          ? "Cada jugador necesita su propio correo."
          : "Has escrito a la misma persona dos veces.",
    });
  }

  const rules = resolveRules(tournament.rules, category.rules);
  const ages: Record<string, string> = {};
  for (const slot of PLAYER_SLOTS) {
    const problem = ageProblem(input[slot].birthDate, today(), rules);
    if (!problem) continue;
    ages[`${slot}.birthDate`] = problem.decided
      ? `La edad mínima es de ${problem.minAge} años.`
      : "De momento solo pueden inscribirse mayores de edad. Consulta con la organización.";
  }
  if (Object.keys(ages).length > 0) {
    return formError("Revisa los campos marcados. No se ha guardado nada.", ages);
  }

  // La organización puede inscribir a muchas parejas seguidas, por ejemplo las que llaman por teléfono.
  const user = await getSessionUser();
  if (!user?.isAdmin && !(await allowRequest("registration"))) return TOO_MANY;

  const { maxCategoriesPerPlayer } = requireRules(rules, "maxCategoriesPerPlayer");
  const supabase = createAdminClient();
  const register = (idempotencyKey: string) =>
    supabase.rpc("create_pair_registration", {
      p_tournament_category_id: category.id,
      p_idempotency_key: idempotencyKey,
      p_expected_price_cents: input.priceCents,
      p_players: [toRow(input.one), toRow(input.two)],
      p_consents: consentDocuments(tournament.regulations),
      p_max_categories: maxCategoriesPerPlayer,
      p_notes: input.notes,
    });

  let result = await register(input.idempotencyKey);
  // El formulario ya sirvió para otra inscripción, por ejemplo al volver con el botón "atrás".
  if (result.error?.message === "idempotency_key_reused") result = await register(randomUUID());

  // Las plazas y los precios que se ven pueden haber cambiado, también si se rechaza.
  revalidatePath("/", "layout");
  if (result.error) {
    const rejection = REJECTIONS[result.error.message];
    if (rejection) return rejection;
    console.error("registerPair", result.error.code, result.error.message);
    return formError(FAILED);
  }
  sendEmailsAfterResponse();
  redirect(`/inscripcion/${result.data}`);
}
