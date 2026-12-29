"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/modules/auth/session";
import { formError, invalidForm, type FormState } from "@/modules/tournaments/form-state";
import { playerInputSchema, publicDisplayName, submittedPlayerSchema, type PlayerInput } from "./schema";

const UNIQUE_VIOLATION = "23505";
const SAVE_FAILED = "No se ha podido guardar. Vuelve a intentarlo en unos minutos.";

async function updatePlayer(playerId: string, player: PlayerInput): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_player", {
    p_player_id: playerId,
    p_first_name: player.firstName,
    p_last_name: player.lastName,
    p_display_name: publicDisplayName(player.firstName, player.lastName),
    p_email: player.email,
    p_phone: player.phone,
    p_birth_date: player.birthDate,
  });
  if (error?.code === UNIQUE_VIOLATION) {
    return formError("No se ha guardado nada.", { email: "Ya hay otro jugador con ese correo." });
  }
  if (error?.message === "player_not_found") return formError("Este jugador ya no existe.");
  if (error) {
    // Sin `details`: puede llevar datos personales.
    console.error("updatePlayer", error.code, error.message);
    return formError(SAVE_FAILED);
  }
  revalidatePath("/", "layout");
  return { status: "saved" };
}

export async function savePlayer(playerId: string, _: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("/admin/jugadores");
  const parsed = playerInputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);
  return updatePlayer(playerId, parsed.data);
}

const reviewSchema = z.object({
  registrationId: z.uuid(),
  slot: z.union([z.literal(1), z.literal(2)]),
  keep: z.enum(["profile", "submitted"]),
});

/** Resuelve unos datos que no coinciden: se queda la ficha como está o pasa a tener los enviados. */
export async function reviewSubmission(input: z.input<typeof reviewSchema>): Promise<FormState> {
  await requireAdmin("/admin/jugadores");
  const review = reviewSchema.safeParse(input);
  if (!review.success) return formError("Esa operación no es posible.");
  const { registrationId, slot, keep } = review.data;
  const supabase = await createClient();

  if (keep === "profile") {
    const { error } = await supabase.rpc("resolve_player_review", {
      p_registration_id: registrationId,
      p_slot: slot,
    });
    if (error) {
      console.error("reviewSubmission", error.code, error.message);
      return formError(SAVE_FAILED);
    }
    revalidatePath("/", "layout");
    return { status: "saved" };
  }

  const { data, error } = await supabase
    .from("registration_players")
    .select("player_id, players (player_private (email)), registrations (registration_submissions (slot, submitted, needs_review))")
    .eq("registration_id", registrationId)
    .eq("slot", slot)
    .is("replaced_at", null)
    .maybeSingle();
  if (error) {
    console.error("reviewSubmission", error.code, error.message);
    return formError(SAVE_FAILED);
  }
  const submission = data?.registrations.registration_submissions.find((s) => s.slot === slot && s.needs_review);
  if (!data || !submission) return formError("Estos datos ya se habían revisado. Recarga la página.");

  const submitted = submittedPlayerSchema.parse(submission.submitted);
  const player = playerInputSchema.safeParse({
    firstName: submitted.first_name,
    lastName: submitted.last_name,
    phone: submitted.phone,
    birthDate: submitted.birth_date,
    email: data.players.player_private?.email,
  });
  if (!player.success) return formError("Los datos enviados no son válidos. Corrige la ficha a mano.");
  return updatePlayer(data.player_id, player.data);
}
