"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { today } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/modules/auth/session";
import { requireRules, resolveRules } from "@/modules/competition/rules";
import { sendEmailsAfterResponse } from "@/modules/notifications/dispatch";
import { playerInputSchema, toSubmittedPlayer } from "@/modules/players/schema";
import { formError, invalidForm, type FormState } from "@/modules/tournaments/form-state";
import { consentDocuments } from "./consents";
import { ageProblem, pairProblem } from "./eligibility";
import { getPairForSubstitution } from "./substitution";

const OPERATIONS = {
  pay: "record_registration_payment",
  undoPayment: "undo_registration_payment",
  cancel: "cancel_registration",
} as const;

export type RegistrationOperation = keyof typeof OPERATIONS;

const REJECTIONS: Record<string, string> = {
  registration_not_confirmed: "Esta inscripción ya no está confirmada.",
  registration_paid: "Está cobrada. Devuelve el dinero y anula el cobro antes de cancelarla.",
  registration_in_draw: "La pareja está en un sorteo, así que no se puede cancelar.",
};

/** Cobra, anula el cobro o cancela una inscripción desde el panel. */
export async function changeRegistration(id: string, operation: RegistrationOperation): Promise<FormState> {
  await requireAdmin("/admin/inscripciones");
  const input = z.object({ id: z.uuid(), operation: z.enum(["pay", "undoPayment", "cancel"]) });
  const parsed = input.safeParse({ id, operation });
  if (!parsed.success) return formError("Esa operación no es posible.");

  const supabase = await createClient();
  const { error } = await supabase.rpc(OPERATIONS[parsed.data.operation], { p_registration_id: parsed.data.id });
  revalidatePath("/", "layout");
  if (!error) {
    sendEmailsAfterResponse();
    return { status: "saved" };
  }
  if (REJECTIONS[error.message]) return formError(REJECTIONS[error.message]);
  console.error("changeRegistration", operation, error.code, error.message);
  return formError("No se ha podido guardar. Vuelve a intentarlo en unos minutos.");
}

const substitutionSchema = playerInputSchema.extend({
  out: z.uuid("Elige quién sale."),
  agrees: z.literal("on", "Necesitas su permiso para apuntarle."),
});

const SUBSTITUTION_REJECTIONS: Record<string, FormState> = {
  registration_not_confirmed: formError(REJECTIONS.registration_not_confirmed),
  tournament_over: formError("Este torneo ya ha terminado o está cancelado."),
  player_not_in_pair: formError("La pareja ha cambiado mientras tanto. Recarga la página."),
  player_already_registered: formError("No se ha guardado nada.", {
    email: "Quien tiene este correo ya juega en esta categoría.",
  }),
  player_in_too_many_categories: formError("No se ha guardado nada.", {
    email: "Quien tiene este correo ya está en el máximo de categorías de este torneo.",
  }),
  player_under_review: formError(
    "Los datos de quien sale no coinciden con su ficha y ya ha jugado partidos. Revísalos antes, desde Inscripciones.",
  ),
};

/** Cambia a un integrante de la pareja por otra persona, también con el cuadro publicado. */
export async function substitutePlayer(
  registrationId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/inscripciones");
  const parsed = substitutionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);
  const player = parsed.data;

  const pair = await getPairForSubstitution(registrationId);
  if (!pair) return formError("Esta inscripción ya no existe.");
  const mate = pair.players.find(({ id }) => id !== player.out);
  if (!mate || !pair.players.some(({ id }) => id === player.out)) return SUBSTITUTION_REJECTIONS.player_not_in_pair;
  if (pairProblem(player, mate)) {
    return formError("No se ha guardado nada.", { email: "Es la misma persona que sigue en la pareja." });
  }
  const rules = resolveRules(pair.tournament.rules, pair.categoryRules);
  const minAge = ageProblem(player.birthDate, today(), rules);
  if (minAge !== null) {
    return formError("No se ha guardado nada.", { birthDate: `La edad mínima es de ${minAge} años.` });
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("substitute_player", {
    p_registration_id: pair.id,
    p_out_player_id: player.out,
    p_player: toSubmittedPlayer(player),
    p_consents: consentDocuments(pair.tournament.regulations),
    p_max_categories: requireRules(rules, "maxCategoriesPerPlayer").maxCategoriesPerPlayer,
  });
  revalidatePath("/", "layout");
  if (error) {
    const rejection = SUBSTITUTION_REJECTIONS[error.message];
    if (rejection) return rejection;
    // Sin `details`: puede llevar datos personales.
    console.error("substitutePlayer", error.code, error.message);
    return formError("No se ha podido guardar. Vuelve a intentarlo en unos minutos.");
  }
  sendEmailsAfterResponse();
  redirect(`/admin/inscripciones?torneo=${pair.tournament.slug}`);
}
