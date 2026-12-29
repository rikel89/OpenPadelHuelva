"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Json } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/modules/auth/session";
import { sendEmailsAfterResponse } from "@/modules/notifications/dispatch";
import { formError, invalidForm, type FormState } from "@/modules/tournaments/form-state";
import { competitionRulesSchema } from "./rules";
import { conflictKey, reviewChanges } from "./schedule";
import { courtsSchema, readCourtRows, readScheduleForm, scheduleRulesSchema } from "./schedule-form";
import { getPlanner } from "./schedule-queries";
import { conflictText } from "./schedule-view";

const PATH = "/admin/horarios";
const FAILED = "No se ha podido guardar. Vuelve a intentarlo en unos minutos.";
const CHANGED = "El horario ha cambiado mientras lo editabas. Recarga la página para ver el actual.";

function failed(action: string, error: { code: string; message: string }): FormState {
  console.error(action, error.code, error.message);
  return formError(FAILED);
}

/**
 * Guarda las horas y pistas que hayan cambiado. Un conflicto seguro lo impide; los avisos se guardan
 * cuando llega `confirm` con esos mismos avisos.
 */
export async function saveSchedule(tournamentId: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await requireAdmin(PATH);
  const version = Number(formData.get("version"));
  const planner = z.uuid().safeParse(tournamentId).success ? await getPlanner(tournamentId) : null;
  if (!planner) return formError("Este torneo ya no existe.");
  if (planner.version !== version) return formError(CHANGED);
  if (!planner.bookings) return formError("Indica antes cuánto dura cada partido.");

  const { rows, errors } = readScheduleForm(formData, planner.days);
  if (Object.keys(errors).length > 0) {
    return formError("Revisa los campos marcados. No se ha guardado nada.", errors);
  }
  const current = new Map(planner.bookings.flatMap((b) => (b.drawId === null ? [] : [[b.id, b] as const])));
  // Un partido que ya no está pendiente se ha jugado o se ha vuelto a sortear.
  if (rows.some(({ matchId }) => !current.has(matchId))) return formError(CHANGED);
  const changes = rows.filter(({ matchId, start, courtId }) => {
    const booking = current.get(matchId)!;
    return booking.start !== start || booking.courtId !== courtId;
  });
  if (changes.length === 0) return { status: "saved" };

  const review = reviewChanges(planner.bookings, changes, planner.venue);
  const isError = review.errors.length > 0;
  const confirm = review.warnings.map(conflictKey).sort().join("|");
  if (isError || (confirm && formData.get("confirm") !== confirm)) {
    const fields: Record<string, string> = {};
    for (const conflict of isError ? review.errors : review.warnings) {
      for (const { matchId } of changes) {
        if (!conflict.matchIds.includes(matchId)) continue;
        const text = conflictText(conflict, matchId, planner.labels);
        const key = `match.${matchId}`;
        fields[key] = fields[key] ? `${fields[key]} ${text}` : text;
      }
    }
    return isError
      ? formError("No se ha guardado nada: hay partidos que no pueden jugarse así.", fields)
      : formError("Revisa los avisos de los partidos marcados. Puedes guardar el horario así si te parece bien.", {
          ...fields,
          confirm,
        });
  }

  const { error } = await createAdminClient().rpc("save_match_schedule", {
    p_tournament_id: tournamentId,
    p_expected_version: version,
    p_actor_id: user.id,
    p_changes: changes.map(({ matchId, start, courtId }) => ({
      match_id: matchId,
      scheduled_at: start === null ? null : new Date(start).toISOString(),
      court_id: courtId,
    })),
  });
  if (error?.message === "schedule_changed") return formError(CHANGED);
  if (error?.message === "court_not_available") {
    return formError("Una de las pistas ya no está disponible. Recarga la página.");
  }
  if (error) return failed("saveSchedule", error);
  sendEmailsAfterResponse();
  revalidatePath("/", "layout");
  return { status: "saved" };
}

export async function saveScheduleRules(tournamentId: string, _: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin(PATH);
  const parsed = scheduleRulesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);
  const supabase = await createClient();
  const current = await supabase.from("tournaments").select("rules").eq("id", tournamentId).maybeSingle();
  if (current.error) return failed("saveScheduleRules read", current.error);
  if (!current.data) return formError("Este torneo ya no existe.");
  const rules = { ...competitionRulesSchema.parse(current.data.rules), ...parsed.data };
  const { error } = await supabase
    .from("tournaments")
    // JSON descarta las claves sin valor: quedan sin decidir en este torneo.
    .update({ rules: JSON.parse(JSON.stringify(rules)) as Json & object })
    .eq("id", tournamentId);
  if (error) return failed("saveScheduleRules", error);
  revalidatePath("/", "layout");
  return { status: "saved" };
}

export async function saveCourts(clubId: string, _: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("/admin/horarios/pistas");
  const { keys, rows } = readCourtRows(formData);
  const parsed = courtsSchema.safeParse(rows);
  if (!parsed.success) {
    return invalidForm(parsed.error, ([index, field]) => `${String(field)}.${keys[Number(index)]}`);
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_club_courts", {
    p_club_id: clubId,
    p_courts: parsed.data.map(({ id, name, isActive }) => ({ id, name, is_active: isActive })),
  });
  if (error?.message === "court_in_use") {
    return formError(
      `No se ha guardado nada: ${error.details} tiene partidos asignados. Recarga la página y desmárcala en lugar de quitarla.`,
    );
  }
  if (error) return failed("saveCourts", error);
  revalidatePath("/", "layout");
  return { status: "saved" };
}
