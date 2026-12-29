import "server-only";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { ExportRow } from "@/modules/exports/registrations";
import { submittedPlayerSchema } from "@/modules/players/schema";
import { getAvailability, getVisiblePairs } from "@/modules/tournaments/queries";

function unwrap<T>(result: { data: T | null; error: unknown }, what: string): T {
  if (result.error || result.data === null) {
    throw new Error(`No se han podido cargar ${what}`, { cause: result.error });
  }
  return result.data;
}

const courtOrder = new Intl.Collator("es", { numeric: true });

type Timed = { scheduled_at: string | null; courts: { name: string } | null };
const byTimeAndCourt = (a: Timed, b: Timed) =>
  (a.scheduled_at ?? "\uffff").localeCompare(b.scheduled_at ?? "\uffff") ||
  courtOrder.compare(a.courts?.name ?? "\uffff", b.courts?.name ?? "\uffff");

export async function getDashboard(tournamentId: string) {
  const supabase = await createClient();
  const [categories, availability, payments, matches, pairs] = await Promise.all([
    supabase
      .from("tournament_categories")
      .select("id, categories (slug, short_name, sort_order)")
      .eq("tournament_id", tournamentId),
    getAvailability(tournamentId),
    supabase
      .from("payments")
      .select("amount_cents, refunded_cents, registrations!inner (tournament_categories!inner (tournament_id))")
      .in("status", ["succeeded", "partially_refunded"])
      .eq("registrations.tournament_categories.tournament_id", tournamentId),
    supabase
      .from("matches")
      .select(
        `id, status, outcome, scheduled_at, registration_a_id, registration_b_id, courts (name),
         draws!inner (status, tournament_categories!inner (tournament_id, categories (slug, short_name)))`,
      )
      .eq("draws.status", "published")
      .eq("draws.tournament_categories.tournament_id", tournamentId)
      .order("scheduled_at", { nullsFirst: false }),
    getVisiblePairs(tournamentId),
  ]);

  const paid = unwrap(payments, "los pagos");
  // Los pases sin rival y los cruces a los que no llega nadie no son partidos que jugar.
  const allMatches = unwrap(matches, "los partidos").filter(
    (match) => match.outcome !== "bye" && match.status !== "cancelled",
  );
  const rows = unwrap(categories, "las categorías")
    .sort((a, b) => a.categories.sort_order - b.categories.sort_order)
    .map((row) => {
      const places = availability.get(row.id);
      return {
        id: row.id,
        slug: row.categories.slug,
        name: row.categories.short_name,
        capacity: places?.capacity ?? 0,
        confirmed: places?.confirmed ?? 0,
      };
    });
  const confirmedPairs = rows.reduce((sum, row) => sum + row.confirmed, 0);

  return {
    categories: rows,
    confirmedPairs,
    confirmedPayments: paid.length,
    revenueCents: paid.reduce((sum, p) => sum + p.amount_cents - p.refunded_cents, 0),
    matchCount: allMatches.length,
    finishedMatches: allMatches.filter((m) => m.status === "finished").length,
    upcoming: allMatches
      .filter((m) => m.status === "scheduled" && m.registration_a_id && m.registration_b_id)
      .sort(byTimeAndCourt)
      .slice(0, 6)
      .map((m) => ({
        id: m.id,
        scheduledAt: m.scheduled_at,
        category: m.draws.tournament_categories.categories.short_name,
        categorySlug: m.draws.tournament_categories.categories.slug,
        pairA: pairs.get(m.registration_a_id ?? "") ?? "Por decidir",
        pairB: pairs.get(m.registration_b_id ?? "") ?? "Por decidir",
        court: m.courts?.name ?? "Sin pista",
      })),
  };
}

export async function listRegistrations(tournamentId: string) {
  const supabase = await createClient();
  const [result, pairs] = await Promise.all([
    supabase
      .from("registrations")
      .select(
        `id, reference, status, price_cents, created_at, notes,
         registration_submissions (slot, needs_review, submitted),
         registration_players (slot, player_id, replaced_at),
         tournament_categories!inner (tournament_id, categories (slug, short_name, sort_order)),
         payments (status)`,
      )
      .eq("tournament_categories.tournament_id", tournamentId)
      .order("created_at", { ascending: false })
      .order("reference"),
    getVisiblePairs(tournamentId),
  ]);
  return unwrap(result, "las inscripciones").map((row) => ({
    ...row,
    isPaid: row.payments.some((payment) => payment.status === "succeeded"),
    pair: pairs.get(row.id) ?? "Pareja sin nombre visible",
    /** Jugadores cuyos datos enviados no coinciden con su ficha. En una cancelada ya da igual. */
    toReview:
      row.status === "confirmed"
        ? row.registration_submissions
            .filter((submission) => submission.needs_review)
            .flatMap(({ slot, submitted }) => {
              const player = row.registration_players.find((p) => p.slot === slot && p.replaced_at === null);
              return player ? [{ playerId: player.player_id, name: submittedPlayerSchema.parse(submitted).display_name }] : [];
            })
        : [],
  }));
}

/** Inscripciones con los datos personales de cada integrante, por categoría y orden de llegada. */
export async function listExportRows(tournamentId: string): Promise<ExportRow[]> {
  const supabase = await createClient();
  const result = await supabase
    .from("registrations")
    .select(
      `reference, status, price_cents, created_at, notes,
       tournament_categories!inner (tournament_id, categories (name, sort_order)),
       registration_players (slot, players (player_private (first_name, last_name, phone, email))),
       payments (status, method, amount_cents, refunded_cents, paid_at)`,
    )
    .eq("tournament_categories.tournament_id", tournamentId)
    .is("registration_players.replaced_at", null)
    .order("created_at")
    .order("reference");
  return unwrap(result, "las inscripciones")
    .sort((a, b) => a.tournament_categories.categories.sort_order - b.tournament_categories.categories.sort_order)
    .map((row) => ({
      reference: row.reference,
      category: row.tournament_categories.categories.name,
      status: row.status,
      priceCents: row.price_cents,
      createdAt: row.created_at,
      notes: row.notes,
      players: row.registration_players
        .sort((a, b) => a.slot - b.slot)
        .flatMap(({ players }) => players.player_private ?? [])
        .map((player) => ({
          firstName: player.first_name,
          lastName: player.last_name,
          phone: player.phone,
          email: player.email,
        })),
      payments: row.payments.map((payment) => ({
        status: payment.status,
        method: payment.method,
        amountCents: payment.amount_cents,
        refundedCents: payment.refunded_cents,
        paidAt: payment.paid_at,
      })),
    }));
}

export const PLAYERS_PAGE_SIZE = 25;

export async function listPlayers({ search, page }: { search: string; page: number }) {
  const supabase = await createClient();
  let query = supabase
    .from("player_private")
    .select("player_id, first_name, last_name, email, phone, birth_date", { count: "exact" })
    .order("last_name")
    .order("first_name")
    .order("player_id")
    .range((page - 1) * PLAYERS_PAGE_SIZE, page * PLAYERS_PAGE_SIZE - 1);

  // Se retiran los caracteres con significado en los filtros de PostgREST y en LIKE.
  for (const word of search.replace(/[^\p{L}\p{N}@.\s-]/gu, " ").split(/\s+/).filter(Boolean).slice(0, 5)) {
    query = query.or(
      `first_name.ilike."%${word}%",last_name.ilike."%${word}%",email.ilike."%${word}%"`,
    );
  }
  const { data, error, count } = await query;
  if (error) throw new Error("No se han podido cargar los jugadores", { cause: error });
  return { players: data, total: count ?? 0 };
}

/** Datos de contacto de un jugador, o null si no existe. */
export async function getPlayer(playerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("player_private")
    .select("player_id, first_name, last_name, email, phone, birth_date")
    .eq("player_id", playerId)
    .maybeSingle();
  if (error) throw new Error("No se ha podido cargar el jugador", { cause: error });
  return data;
}

/** Inscripciones vigentes en las que se escribieron de un jugador datos distintos de los de su ficha. */
export async function listPlayerReviews(player: NonNullable<Awaited<ReturnType<typeof getPlayer>>>) {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("registration_players")
      .select(
        `slot, registrations!inner (id, status, created_at, registration_submissions!inner (slot, submitted, needs_review),
           tournament_categories (categories (name), tournaments (name)))`,
      )
      .eq("player_id", player.player_id)
      .is("replaced_at", null)
      .eq("registrations.status", "confirmed")
      .eq("registrations.registration_submissions.needs_review", true),
    "los datos por revisar",
  );
  return rows
    .sort((a, b) => b.registrations.created_at.localeCompare(a.registrations.created_at))
    .flatMap(({ slot, registrations: registration }) => {
      const submission = registration.registration_submissions.find((s) => s.slot === slot);
      if (!submission || (slot !== 1 && slot !== 2)) return [];
      const submitted = submittedPlayerSchema.parse(submission.submitted);
      const { categories: category, tournaments: tournament } = registration.tournament_categories;
      const review: { registrationId: string; slot: 1 | 2; origin: string } = {
        registrationId: registration.id,
        slot,
        origin: `${tournament.name}, ${category.name}`,
      };
      return [
        {
          ...review,
          differences: [
            {
              label: "Nombre",
              profile: `${player.first_name} ${player.last_name}`,
              submitted: `${submitted.first_name} ${submitted.last_name}`,
            },
            { label: "Teléfono", profile: player.phone, submitted: submitted.phone },
            {
              label: "Nacimiento",
              profile: formatDate(player.birth_date),
              submitted: formatDate(submitted.birth_date),
            },
          ].filter(({ profile, submitted: value }) => profile !== value),
        },
      ];
    });
}

export async function listCatalog() {
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("categories")
      .select("id, name, short_name, gender, sort_order, is_active")
      .order("sort_order")
      .order("name"),
    "las categorías",
  );
}

/** Patrocinadores de todos los torneos, con cuántos los muestran. */
export async function listSponsors() {
  const supabase = await createClient();
  const sponsors = unwrap(
    await supabase
      .from("sponsors")
      .select("id, name, website_url, logo:images (id, width, height), tournament_sponsors (count)")
      .order("name"),
    "los patrocinadores",
  );
  return sponsors.map(({ tournament_sponsors: uses, ...sponsor }) => ({
    ...sponsor,
    tournamentCount: uses[0]?.count ?? 0,
  }));
}

/** Sedes de los torneos. En el panel se llaman así; la tabla es `clubs`. */
export async function listClubs() {
  const supabase = await createClient();
  return unwrap(await supabase.from("clubs").select("id, name, city").order("name"), "las sedes");
}

/** Torneo con todo lo que edita el panel, o null si no existe. */
export async function getManagedTournament(id: string) {
  const supabase = await createClient();
  const [tournament, availability, catalog] = await Promise.all([
    supabase
      .from("tournaments")
      .select(
        `id, slug, name, status, description, regulations, club_id, starts_on, ends_on,
         registration_opens_at, registration_closes_at, poster:images (id, width, height),
         tournament_sponsors (sponsor_id, sort_order),
         tournament_categories (id, category_id, capacity, price_cents, is_open, registrations (count)),
         tournament_prizes (id, title, bracket, tournament_category_id, sort_order)`,
      )
      .eq("id", id)
      .maybeSingle(),
    getAvailability(id),
    listCatalog(),
  ]);
  if (tournament.error) {
    throw new Error("No se ha podido cargar el torneo", { cause: tournament.error });
  }
  if (!tournament.data) return null;

  const {
    tournament_categories: offered,
    tournament_prizes: prizes,
    tournament_sponsors: sponsors,
    ...fields
  } = tournament.data;
  const offeredByCategory = new Map(offered.map((row) => [row.category_id, row]));
  const categories = catalog
    // Una categoría retirada del catálogo sigue en los torneos que ya la ofrecen.
    .filter((category) => category.is_active || offeredByCategory.has(category.id))
    .map((category) => {
      const row = offeredByCategory.get(category.id);
      const places = row && availability.get(row.id);
      return {
        id: category.id,
        tournamentCategoryId: row?.id ?? null,
        name: category.name,
        included: row !== undefined,
        capacity: row?.capacity ?? null,
        priceCents: row?.price_cents ?? null,
        isOpen: row?.is_open ?? true,
        taken: places ? places.confirmed + places.held : 0,
        // Incluye las canceladas: también forman parte del histórico.
        hasRegistrations: (row?.registrations[0]?.count ?? 0) > 0,
      };
    });
  return {
    ...fields,
    categories,
    prizes: prizes.sort((a, b) => a.sort_order - b.sort_order),
    sponsorIds: sponsors.sort((a, b) => a.sort_order - b.sort_order).map(({ sponsor_id }) => sponsor_id),
    hasRegistrations: categories.some((category) => category.hasRegistrations),
  };
}
