"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/modules/auth/session";
import { formError, type FormState } from "@/modules/tournaments/form-state";
import { dispatchEmails } from "./dispatch";

const FAILED = "No se han podido enviar. Vuelve a intentarlo en unos minutos.";

/** Vuelve a intentar los avisos de un torneo que no han salido. Espera al envío para poder contarlo. */
export async function retryEmails(tournamentId: string): Promise<FormState> {
  await requireAdmin("/admin/avisos");
  if (!z.uuid().safeParse(tournamentId).success) return formError("Este torneo ya no existe.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("retry_emails", { p_tournament_id: tournamentId });
  if (error) {
    console.error("retryEmails", error.code, error.message);
    return formError(FAILED);
  }
  try {
    await dispatchEmails();
  } catch (cause) {
    console.error("retryEmails", cause);
    return formError(FAILED);
  } finally {
    revalidatePath("/admin/avisos");
  }
  return { status: "saved" };
}
