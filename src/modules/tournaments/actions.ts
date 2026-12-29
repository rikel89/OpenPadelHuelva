"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/modules/auth/session";
import { sendEmailsAfterResponse } from "@/modules/notifications/dispatch";
import { formError, invalidForm, type FormState } from "./form-state";
import {
  catalogCategorySchema,
  readCategoryRows,
  readPrizeRows,
  tournamentCategoriesSchema,
  tournamentPrizesSchema,
  tournamentSchema,
} from "./schema";
import { slugify } from "./slug";
import { canChangeStatus, type TournamentStatus } from "./status";

const SAVE_FAILED = "No se ha podido guardar. Vuelve a intentarlo en unos minutos.";
const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type DbError = { code: string; message: string; details: string | null };

function failed(action: string, error: DbError | null): FormState {
  console.error(action, error?.code, error?.message);
  return formError(SAVE_FAILED);
}

/** El torneo se ve en la portada, en su página y en todo el panel. */
const refreshPages = () => revalidatePath("/", "layout");

/** Repite la escritura con -2, -3... mientras la dirección web esté ocupada. */
async function withFreeSlug<T extends { error: DbError | null }>(
  name: string,
  write: (slug: string) => PromiseLike<T>,
): Promise<T> {
  const base = slugify(name);
  let result = await write(base);
  for (let n = 2; n <= 20 && result.error?.code === UNIQUE_VIOLATION; n++) {
    result = await write(`${base}-${n}`);
  }
  return result;
}

/** Reutiliza un club con el mismo nombre y localidad para no duplicarlo al reintentar. */
async function resolveClub(
  supabase: Supabase,
  club: { name: string; city: string; address: string | null } | string | null,
) {
  if (club === null || typeof club === "string") return { id: club, error: null };
  const existing = await supabase
    .from("clubs")
    .select("id")
    .eq("name", club.name)
    .eq("city", club.city)
    .limit(1)
    .maybeSingle();
  if (existing.error || existing.data) {
    return { id: existing.data?.id ?? null, error: existing.error };
  }
  const created = await supabase.from("clubs").insert(club).select("id").single();
  return { id: created.data?.id ?? null, error: created.error };
}

/** Crea el torneo si `id` es null; si no, lo modifica. */
export async function saveTournament(
  id: string | null,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/torneos");
  const parsed = tournamentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);

  const supabase = await createClient();
  const club = await resolveClub(supabase, parsed.data.club);
  if (club.error) return failed("saveTournament club", club.error);
  const fields = { ...parsed.data.fields, club_id: club.id };

  if (id === null) {
    const { data, error } = await withFreeSlug(fields.name, (slug) =>
      supabase.from("tournaments").insert({ ...fields, slug }).select("id").single(),
    );
    if (error) return failed("saveTournament insert", error);
    refreshPages();
    redirect(`/admin/torneos/${data.id}`);
  }

  const current = await supabase.from("tournaments").select("name, status").eq("id", id).maybeSingle();
  if (current.error) return failed("saveTournament read", current.error);
  if (!current.data) return formError("Este torneo ya no existe.");

  // Una vez publicado, la dirección web se conserva para no romper enlaces compartidos.
  const renamedDraft = current.data.status === "draft" && current.data.name !== fields.name;
  const { error } = renamedDraft
    ? await withFreeSlug(fields.name, (slug) =>
        supabase.from("tournaments").update({ ...fields, slug }).eq("id", id),
      )
    : await supabase.from("tournaments").update(fields).eq("id", id);
  if (error) return failed("saveTournament update", error);
  refreshPages();
  return { status: "saved" };
}

export async function saveTournamentCategories(
  tournamentId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/torneos");
  const rows = readCategoryRows(formData);
  const parsed = tournamentCategoriesSchema.safeParse(rows);
  if (!parsed.success) {
    return invalidForm(
      parsed.error,
      ([index, field]) => `${String(field)}.${rows[Number(index)]?.categoryId}`,
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_tournament_categories", {
    p_tournament_id: tournamentId,
    p_categories: parsed.data.map((row) =>
      row.included
        ? {
            category_id: row.categoryId,
            included: true,
            capacity: row.capacity,
            price_cents: row.price,
            is_open: row.isOpen,
          }
        : { category_id: row.categoryId, included: false },
    ),
  });
  if (error?.message === "capacity_below_taken") {
    return formError("No se ha guardado nada: una categoría tendría menos plazas que parejas.", {
      [`capacity.${error.details}`]: "Hay más parejas ocupando plaza. Pon un número mayor.",
    });
  }
  if (error?.message === "category_has_registrations") {
    return formError("No se ha guardado nada: una categoría que quieres quitar tiene inscripciones.", {
      [`included.${error.details}`]: "Tiene inscripciones. Ciérrala en lugar de quitarla.",
    });
  }
  if (error) return failed("saveTournamentCategories", error);
  refreshPages();
  return { status: "saved" };
}

export async function saveTournamentPrizes(
  tournamentId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/torneos");
  const { keys, rows } = readPrizeRows(formData);
  const parsed = tournamentPrizesSchema.safeParse(rows);
  if (!parsed.success) {
    return invalidForm(parsed.error, ([index, field]) => `${String(field)}.${keys[Number(index)]}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_tournament_prizes", {
    p_tournament_id: tournamentId,
    p_prizes: parsed.data.map((prize) => ({
      title: prize.title,
      tournament_category_id: prize.categoryId,
      bracket: prize.bracket,
    })),
  });
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    return formError("No se ha guardado nada: una de las categorías ya no está en el torneo. Recarga la página.");
  }
  if (error) return failed("saveTournamentPrizes", error);
  refreshPages();
  return { status: "saved" };
}

const statusSchema = z.enum(["draft", "published", "in_progress", "finished", "archived", "cancelled"]);

export async function changeTournamentStatus(
  id: string,
  from: TournamentStatus,
  to: TournamentStatus,
): Promise<FormState> {
  await requireAdmin("/admin/torneos");
  const change = z.tuple([z.uuid(), statusSchema, statusSchema]).safeParse([id, from, to]);
  if (!change.success || !canChangeStatus(from, to)) {
    return formError("Ese cambio de estado no es posible.");
  }

  const supabase = await createClient();
  // Solo cambia si nadie lo ha movido de estado mientras tanto.
  const { data, error } = await supabase
    .from("tournaments")
    .update({ status: to })
    .eq("id", id)
    .eq("status", from)
    .select("id");
  if (error?.message === "tournament_has_registrations") {
    return formError("Este torneo ya tiene inscripciones y no puede volver a borrador.");
  }
  if (error) return failed("changeTournamentStatus", error);
  refreshPages();
  if (data.length === 0) return formError("El estado ya había cambiado. Revisa el actual.");
  sendEmailsAfterResponse();
  return { status: "saved" };
}

export async function deleteDraftTournament(id: string): Promise<FormState> {
  await requireAdmin("/admin/torneos");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_draft_tournament", { p_tournament_id: id });
  if (error?.message === "not_a_draft") {
    return formError("Solo se pueden eliminar borradores. Recarga la página para ver el estado actual.");
  }
  if (error) return failed("deleteDraftTournament", error);
  refreshPages();
  redirect("/admin/torneos");
}

/** Crea la categoría del catálogo si `id` es null; si no, la modifica. */
export async function saveCatalogCategory(
  id: string | null,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/torneos/categorias");
  const parsed = catalogCategorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);

  const { name, shortName, gender, sortOrder, isActive } = parsed.data;
  const fields = {
    name,
    short_name: shortName,
    gender,
    sort_order: sortOrder,
    is_active: isActive,
  };
  const supabase = await createClient();
  const { error } =
    id === null
      ? await supabase.from("categories").insert({ ...fields, slug: slugify(name) })
      : await supabase.from("categories").update(fields).eq("id", id);
  if (error?.code === UNIQUE_VIOLATION) {
    return formError("No se ha guardado nada.", { name: "Ya existe una categoría con ese nombre." });
  }
  if (error) return failed("saveCatalogCategory", error);
  refreshPages();
  return { status: "saved" };
}
