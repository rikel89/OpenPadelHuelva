"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/modules/auth/session";
import { sendEmailsAfterResponse } from "@/modules/notifications/dispatch";
import { formError, type FormState } from "@/modules/tournaments/form-state";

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
