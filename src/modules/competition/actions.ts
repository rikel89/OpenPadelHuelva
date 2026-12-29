"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Json } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/modules/auth/session";
import { sendEmailsAfterResponse } from "@/modules/notifications/dispatch";
import { formError, invalidForm, type FormState } from "@/modules/tournaments/form-state";
import { applyResult, resolveBracket } from "./bracket";
import { buildMatches, drawEntries, swapEntries, type Entry } from "./draw";
import { drawProblem } from "./draw-check";
import { getDraw, listConfirmedPairs } from "./queries";
import { readResultForm, resultFormSchema, toResult } from "./result-form";
import { changedRows, toRow } from "./rows";
import { competitionRulesSchema, provisionalRules, resolveRules, type CompetitionRules } from "./rules";
import { FORMATS, rulesFormSchema } from "./rules-form";

const PATH = "/admin/cuadros";
const FAILED = "No se ha podido guardar. Vuelve a intentarlo en unos minutos.";
const REJECTIONS: Record<string, string> = {
  entries_changed: "La lista de parejas confirmadas ha cambiado. Repite el sorteo para incluir las actuales.",
  draw_has_results: "El cuadro publicado ya tiene partidos jugados y no se puede volver a sortear.",
  not_a_draft: "Este borrador ya no existe. Recarga la página para ver el cuadro actual.",
  tournament_not_public: "Publica antes el torneo: mientras sea un borrador, nadie vería el cuadro.",
  draw_changed: "Alguien ha cambiado este cuadro mientras tanto. Revisa cómo está ahora y vuelve a intentarlo.",
  category_not_available: "Esta categoría ya no existe en el torneo.",
};

function finish(action: string, error: { code: string; message: string } | null): FormState {
  // También al rechazar: la pantalla puede estar mostrando algo que ya no es así.
  revalidatePath("/", "layout");
  if (!error) {
    // Publicar o anotar un resultado puede haber dejado avisos en la cola.
    sendEmailsAfterResponse();
    return { status: "saved" };
  }
  const known = REJECTIONS[error.message];
  if (!known) console.error(action, error.code, error.message);
  return formError(known ?? FAILED);
}

async function saveDraft(
  draw: { categoryId: string; actorId: string; seed: string; rules: CompetitionRules; entries: Entry[] },
  action: "draw" | "adjust",
) {
  const nodes = buildMatches(
    draw.entries,
    {
      consolation: draw.rules.consolationEnabled === true,
      byeLosers: draw.rules.byeLoserGoesToConsolation === true,
    },
    randomUUID,
  );
  const { error } = await createAdminClient().rpc("save_draft_draw", {
    p_tournament_category_id: draw.categoryId,
    p_actor_id: draw.actorId,
    p_random_seed: draw.seed,
    p_rules: draw.rules,
    p_entries: draw.entries.map(({ registrationId, position }) => ({
      registration_id: registrationId,
      position,
    })),
    p_matches: resolveBracket(nodes, new Map()).map(toRow),
    p_action: action,
  });
  return finish(`saveDraft ${action}`, error);
}

/** Sortea la categoría y deja el resultado en borrador, en lugar del que hubiera. */
export async function createDraw(categoryId: string): Promise<FormState> {
  const user = await requireAdmin(PATH);
  if (!z.uuid().safeParse(categoryId).success) return formError(REJECTIONS.category_not_available);
  const supabase = await createClient();
  const { data: category, error } = await supabase
    .from("tournament_categories")
    .select("rules, tournaments (rules)")
    .eq("id", categoryId)
    .maybeSingle();
  if (error) return finish("createDraw", error);
  if (!category) return formError(REJECTIONS.category_not_available);

  const rules = resolveRules(category.tournaments.rules, category.rules);
  // Un formato provisional no se fija en el sorteo: al confirmarse, valdrá también para este cuadro.
  if (provisionalRules(category.tournaments.rules, category.rules).includes("scoring")) delete rules.scoring;
  const pairs = await listConfirmedPairs(categoryId);
  const problem = drawProblem(pairs.length, rules);
  if (problem) return formError(problem.message);

  const seed = randomUUID();
  return saveDraft({ categoryId, actorId: user.id, seed, rules, entries: drawEntries(pairs, seed) }, "draw");
}

/** Ajuste manual del borrador. Queda anotado en el registro de cambios. */
export async function swapPairs(drawId: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await requireAdmin(PATH);
  const parsed = z
    .object({ one: z.uuid("Elige una pareja."), two: z.uuid("Elige una pareja.") })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);
  const { one, two } = parsed.data;
  if (one === two) return formError("Elige dos parejas distintas.", { two: "Es la misma pareja." });

  const draw = await getDraw(drawId);
  if (draw?.status !== "draft") return formError(REJECTIONS.not_a_draft);
  if (![one, two].every((id) => draw.entries.some(({ registrationId }) => registrationId === id))) {
    return formError(REJECTIONS.entries_changed);
  }
  return saveDraft(
    {
      categoryId: draw.tournament_category_id,
      actorId: user.id,
      seed: draw.random_seed,
      rules: competitionRulesSchema.parse(draw.rules_snapshot),
      entries: swapEntries(draw.entries, one, two),
    },
    "adjust",
  );
}

export async function discardDraft(drawId: string): Promise<FormState> {
  const user = await requireAdmin(PATH);
  const { error } = await createAdminClient().rpc("discard_draft_draw", {
    p_draw_id: drawId,
    p_actor_id: user.id,
  });
  return finish("discardDraft", error);
}

export async function publishDraw(drawId: string): Promise<FormState> {
  const user = await requireAdmin(PATH);
  const { error } = await createAdminClient().rpc("publish_draw", {
    p_draw_id: drawId,
    p_actor_id: user.id,
  });
  return finish("publishDraw", error);
}

/**
 * Anota, corrige o borra (campo `delete`) el resultado de un partido. Si con ello se pierden otros
 * resultados, no guarda nada hasta que llega `confirm` con esos mismos partidos.
 */
export async function saveResult(
  drawId: string,
  matchId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireAdmin(PATH);
  const draw = await getDraw(drawId);
  const match = draw?.states.find(({ node }) => node.id === matchId);
  if (!draw || !match || draw.status !== "published") return formError(REJECTIONS.draw_changed);

  const parsed = resultFormSchema.safeParse(readResultForm(formData));
  if (!parsed.success) {
    return invalidForm(parsed.error, ([field]) => (field === "pairA" || field === "pairB" ? "sets" : String(field)));
  }
  // El cruce pudo cambiar desde que se abrió el formulario.
  const { a, b } = match;
  if (a.kind !== "pair" || b.kind !== "pair" || a.id !== parsed.data.pairA || b.id !== parsed.data.pairB) {
    revalidatePath("/", "layout");
    return formError(REJECTIONS.draw_changed);
  }

  let result = null;
  if (formData.get("delete") !== "on") {
    // Lo que no estaba decidido al sortear se toma de las reglas actuales del torneo.
    const { rules, tournaments } = draw.tournament_categories;
    const { scoring } = {
      ...resolveRules(tournaments.rules, rules),
      ...competitionRulesSchema.parse(draw.rules_snapshot),
    };
    const outcome = toResult(parsed.data, scoring ?? undefined);
    if ("problem" in outcome) {
      return formError("No se ha guardado nada.", { [outcome.problem.field]: outcome.problem.message });
    }
    result = outcome.result;
    const loserId = result.winnerId === a.id ? b.id : a.id;
    if (result.outcome === "played") {
      result.loserContinues = true;
    } else if (match.consolationFor.includes(loserId) && !parsed.data.loserContinues) {
      return formError("No se ha guardado nada.", {
        loserContinues: "Decide si la pareja que pierde sigue en consolación.",
      });
    }
  } else if (match.status !== "finished") {
    return formError("Este partido no tiene resultado.");
  }

  const { states, invalidated } = applyResult(draw.nodes, draw.results, matchId, result);
  const affected = invalidated.join();
  if (affected && formData.get("confirm") !== affected) {
    return formError(
      invalidated.length === 1
        ? "Este cambio borra el resultado de otro partido, porque sus parejas ya no serían las mismas."
        : `Este cambio borra los resultados de otros ${invalidated.length} partidos, porque sus parejas ya no serían las mismas.`,
      { confirm: affected },
    );
  }

  const { error } = await createAdminClient().rpc("save_match_result", {
    p_draw_id: drawId,
    p_expected_version: draw.version,
    p_actor_id: user.id,
    p_match_id: matchId,
    p_matches: changedRows(draw.states, states),
  });
  return finish("saveResult", error);
}

/** Reglas que cambian el cuadro o la validación de resultados. Vacío vuelve a lo de la empresa. */
export async function saveCompetitionRules(
  tournamentId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin(PATH);
  const parsed = rulesFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);

  const supabase = await createClient();
  const current = await supabase.from("tournaments").select("rules").eq("id", tournamentId).maybeSingle();
  if (current.error) return finish("saveCompetitionRules read", current.error);
  if (!current.data) return formError("Este torneo ya no existe.");

  const toBoolean = { "": undefined, yes: true, no: false };
  const { consolation, byes, scoring } = parsed.data;
  const rules = {
    ...competitionRulesSchema.parse(current.data.rules),
    consolationEnabled: toBoolean[consolation],
    byeLoserGoesToConsolation: toBoolean[byes],
    scoring: scoring === "other" ? null : scoring ? FORMATS[scoring].scoring : undefined,
  };
  const { error } = await supabase
    .from("tournaments")
    // JSON descarta las claves sin valor: quedan sin decidir en este torneo.
    .update({ rules: JSON.parse(JSON.stringify(rules)) as Json & object })
    .eq("id", tournamentId);
  return finish("saveCompetitionRules", error);
}
