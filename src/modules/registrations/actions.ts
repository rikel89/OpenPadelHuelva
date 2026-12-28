"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { today } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { closeCheckout } from "@/modules/payments/close-checkout";
import { resolveRules } from "@/modules/competition/rules";
import { publicDisplayName, type PlayerInput } from "@/modules/players/schema";
import { formError, invalidForm, type FormState } from "@/modules/tournaments/form-state";
import { getTournamentBySlug } from "@/modules/tournaments/queries";
import { consentDocuments } from "./consents";
import { ageProblem, pairProblem, tournamentWindow } from "./eligibility";
import { PLAYER_SLOTS, pairFormSchema, readPairForm } from "./schema";

const FAILED = "No se ha podido hacer la reserva. Vuelve a intentarlo en unos minutos.";

const CLOSED = formError("El plazo de inscripción de este torneo no está abierto.");
const CATEGORY_CLOSED = formError("No se ha hecho la reserva.", {
  categoryId: "Esta categoría ya no admite inscripciones. Elige otra.",
});

/** Rechazos de `create_pair_registration`. No dicen a cuál de los dos jugadores se refieren. */
const REJECTIONS: Record<string, FormState> = {
  registration_closed: CLOSED,
  category_not_available: CATEGORY_CLOSED,
  category_full: formError("No se ha hecho la reserva.", {
    categoryId: "Se acaba de ocupar la última plaza de esta categoría.",
  }),
  price_changed: formError("El precio de la categoría acaba de cambiar. Revísalo y vuelve a enviar el formulario."),
  player_already_registered: formError(
    "Esta pareja no puede inscribirse aquí: alguno de los dos ya tiene una inscripción o una reserva en esta categoría. Si es una reserva sin pagar, caduca sola.",
  ),
  player_in_other_category: formError(
    "Esta pareja no puede inscribirse aquí: alguno de los dos ya está en otra categoría de este torneo, y la organización no ha habilitado jugar en varias.",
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

/** Reserva plaza para una pareja. La inscripción solo se confirma con el pago. */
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

  const supabase = createAdminClient();
  const register = (idempotencyKey: string) =>
    supabase.rpc("create_pair_registration", {
      p_tournament_category_id: category.id,
      p_idempotency_key: idempotencyKey,
      p_expected_price_cents: input.priceCents,
      p_players: [toRow(input.one), toRow(input.two)],
      p_consents: consentDocuments(tournament.regulations),
      p_notes: input.notes,
    });

  let result = await register(input.idempotencyKey);
  // El formulario ya sirvió para otra reserva, por ejemplo al volver con el botón "atrás".
  if (result.error?.message === "idempotency_key_reused") result = await register(randomUUID());

  // Las plazas y los precios que se ven pueden haber cambiado, también si se rechaza.
  revalidatePath("/", "layout");
  if (result.error) {
    const rejection = REJECTIONS[result.error.message];
    if (rejection) return rejection;
    console.error("registerPair", result.error.code, result.error.message);
    return formError(FAILED);
  }
  redirect(`/inscripcion/${result.data}`);
}

const RELEASE_FAILED = formError("No se ha podido liberar la plaza. Vuelve a intentarlo en unos minutos.");

/**
 * Libera la plaza de una reserva sin pagar. Quien tiene el enlace de la reserva puede hacerlo.
 * Antes anula la página de pago abierta, para que nadie pague una plaza que ya no tiene.
 */
export async function releasePlace(token: string): Promise<FormState> {
  if (!z.uuid().safeParse(token).success) return formError("Esta reserva no existe.");
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("registrations")
    .select(
      `tournament_category_id, tournament_categories (tournaments (slug)),
       payments (status, stripe_checkout_session_id)`,
    )
    .eq("access_token", token)
    .maybeSingle();
  if (error) {
    console.error("releasePlace", error.code, error.message);
    return RELEASE_FAILED;
  }
  if (!data) return formError("Esta reserva no existe.");

  const sessionId = data.payments.find(
    (payment) => payment.status === "pending" && payment.stripe_checkout_session_id,
  )?.stripe_checkout_session_id;
  if (sessionId) {
    try {
      const closed = await closeCheckout(sessionId);
      if (!closed) return formError("El pago de esta reserva ya se ha enviado, así que no se puede liberar.");
    } catch (cause) {
      console.error("releasePlace", cause instanceof Error ? cause.message : cause);
      return RELEASE_FAILED;
    }
  }

  const released = await supabase.rpc("release_registration", {
    p_token: token,
    p_closed_session_id: sessionId ?? undefined,
  });
  revalidatePath("/", "layout");
  if (released.error) {
    console.error("releasePlace", released.error.code, released.error.message);
    return RELEASE_FAILED;
  }
  if (!released.data) return formError("Esta reserva ya no está pendiente de pago.");
  redirect(
    `/torneos/${data.tournament_categories.tournaments.slug}/inscripcion?categoria=${data.tournament_category_id}`,
  );
}
