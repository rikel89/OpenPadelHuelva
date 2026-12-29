import "server-only";
import { createClient } from "@/lib/supabase/server";
import { dayOf, daysBetween, localToInstant } from "@/lib/dates";
import { getVisiblePairs } from "@/modules/tournaments/queries";
import type { MatchState, SlotState } from "./bracket";
import { getDraws, listDrawCategories, type Draw, type DrawCategory } from "./queries";
import { resolveRules } from "./rules";
import { toBookings, type Booking } from "./schedule";
import { matchTitle, slotText } from "./view";

export type ScheduleItem = {
  id: string;
  category: { slug: string; shortName: string };
  title: string;
  pairA: string;
  pairB: string;
  winner: "a" | "b" | null;
  outcome: "played" | "retirement" | "walkover" | null;
  sets: { a: number; b: number }[];
  at: string | null;
  day: string | null;
  courtId: string | null;
  court: string | null;
};

const isPlayable = ({ status }: MatchState) => status !== "bye" && status !== "void";

function toItems(category: DrawCategory, draw: Draw, pairs: Map<string, string>): ScheduleItem[] {
  const name = (id: string) => pairs.get(id) ?? "Pareja";
  // Fuera del cuadro no se ve de cuál de los dos se habla.
  const slotName = (slot: SlotState) => {
    const source = slot.kind === "pending" && draw.states.find(({ node }) => node.id === slot.from.matchId);
    const text = slotText(slot, draw.states, name);
    return source && source.node.bracket === "consolation" ? `${text} de consolación` : text;
  };
  return draw.states.filter(isPlayable).map((state) => {
    const time = draw.schedule.get(state.node.id);
    const { a, b, result, winnerId } = state;
    return {
      id: state.node.id,
      category: { slug: category.slug, shortName: category.shortName },
      title: matchTitle(state, draw.states),
      pairA: slotName(a),
      pairB: slotName(b),
      winner: winnerId === null ? null : a.kind === "pair" && a.id === winnerId ? "a" : "b",
      outcome: result?.outcome ?? null,
      sets: result?.sets ?? [],
      at: time?.at ?? null,
      day: time?.at ? dayOf(time.at) : null,
      courtId: time?.courtId ?? null,
      court: time?.court ?? null,
    };
  });
}

const courtOrder = new Intl.Collator("es", { numeric: true });

/** Por hora y pista; los que no tienen hora, al final. */
const byTime = (a: ScheduleItem, b: ScheduleItem) =>
  (a.at ? Date.parse(a.at) : Infinity) - (b.at ? Date.parse(b.at) : Infinity) ||
  courtOrder.compare(a.court ?? "\uffff", b.court ?? "\uffff");

async function loadDraws(tournamentId: string, pick: (category: DrawCategory) => string | null) {
  const [categories, pairs] = await Promise.all([listDrawCategories(tournamentId), getVisiblePairs(tournamentId)]);
  const loaded = await getDraws(categories.flatMap((category) => pick(category) ?? []));
  const draws = categories.flatMap((category) => {
    const draw = loaded.find(({ id }) => id === pick(category));
    return draw ? [{ category, draw }] : [];
  });
  return { categories, pairs, draws };
}

/** Partidos con hora de los cuadros publicados. Solo lo que RLS deja ver a quien consulta. */
export async function getPublicSchedule(tournamentId: string) {
  const { draws, pairs } = await loadDraws(tournamentId, ({ publishedId }) => publishedId);
  return draws
    .flatMap(({ category, draw }) => toItems(category, draw, pairs))
    .filter(({ at }) => at !== null)
    .sort(byTime);
}

/**
 * Todo lo que necesita el panel para planificar. En una categoría con borrador se planifica el
 * borrador, que es el que se publicará. Null si el torneo no existe.
 */
export async function getPlanner(tournamentId: string) {
  const supabase = await createClient();
  const [tournament, loaded, players] = await Promise.all([
    supabase
      .from("tournaments")
      .select("id, starts_on, ends_on, rules, schedule_version, club_id, clubs (name, courts (id, name, is_active, sort_order))")
      .eq("id", tournamentId)
      .maybeSingle(),
    loadDraws(tournamentId, ({ draftId, publishedId }) => draftId ?? publishedId),
    supabase
      .from("registration_players")
      .select("registration_id, player_id, players (display_name), registrations!inner (tournament_categories!inner (tournament_id))")
      .eq("registrations.tournament_categories.tournament_id", tournamentId)
      .is("replaced_at", null),
  ]);
  const error = tournament.error ?? players.error;
  if (error || !players.data) throw new Error("No se ha podido cargar el horario", { cause: error });
  if (!tournament.data) return null;

  const { clubs: club, rules, ...fields } = tournament.data;
  const days = daysBetween(fields.starts_on, fields.ends_on);
  const from = localToInstant(`${fields.starts_on}T00:00`);
  const nextDay = new Date(Date.parse(fields.ends_on) + 86_400_000).toISOString().slice(0, 10);
  const to = localToInstant(`${nextDay}T00:00`);
  const courts = (club?.courts ?? []).sort((a, b) => a.sort_order - b.sort_order);

  const playerNames = new Map<string, string>();
  const playersByPair = new Map<string, string[]>();
  for (const row of players.data) {
    playerNames.set(row.player_id, row.players.display_name);
    playersByPair.set(row.registration_id, [...(playersByPair.get(row.registration_id) ?? []), row.player_id]);
  }

  const own = resolveRules(rules);
  const items = loaded.draws.flatMap(({ category, draw }) => toItems(category, draw, loaded.pairs));
  const labels = new Map(
    items.map((item) => [item.id, `${item.category.shortName}, ${item.title.toLowerCase()}`]),
  );
  let bookings: Booking[] | null = null;
  if (own.matchMinutes !== undefined) {
    const others = await listOtherBookings(tournamentId, courts.map(({ id }) => id), { from, to }, own.matchMinutes);
    for (const { id, tournament } of others) labels.set(id, `otro torneo (${tournament})`);
    bookings = [
      ...loaded.draws.flatMap(({ category, draw }) => {
        const { matchMinutes, restMinutes } = resolveRules(rules, category.rules);
        return toBookings(
          draw,
          { minutes: matchMinutes ?? own.matchMinutes!, rest: restMinutes ?? null },
          (id) => playersByPair.get(id) ?? [],
        );
      }),
      ...others.map(({ booking }) => booking),
    ];
  }

  return {
    id: fields.id,
    version: fields.schedule_version,
    days,
    club: club ? { id: fields.club_id!, name: club.name } : null,
    courts,
    minutes: own.matchMinutes,
    rest: own.restMinutes,
    categories: loaded.categories.map((category) => ({
      ...category,
      isDraft: category.draftId !== null,
      items: items.filter((item) => item.category.slug === category.slug),
    })),
    items: items.sort(byTime),
    /** Null mientras no se decida cuánto se reserva la pista: sin eso no hay forma de ver conflictos. */
    bookings,
    venue: { courtIds: new Set(courts.filter((court) => court.is_active).map(({ id }) => id)), from, to },
    labels: {
      match: (id: string) => labels.get(id) ?? "otro partido",
      player: (id: string) => playerNames.get(id) ?? "Un jugador",
    },
  };
}

export type Planner = NonNullable<Awaited<ReturnType<typeof getPlanner>>>;

/** Partidos por jugar de otros torneos en las mismas pistas y días. */
async function listOtherBookings(
  tournamentId: string,
  courtIds: string[],
  { from, to }: { from: number; to: number },
  fallbackMinutes: number,
) {
  if (courtIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .select(
      `id, scheduled_at, court_id,
       draws!inner (status, tournament_categories!inner (tournament_id, rules, tournaments (name, rules)))`,
    )
    .in("court_id", courtIds)
    .in("status", ["scheduled", "in_progress"])
    .eq("draws.status", "published")
    .neq("draws.tournament_categories.tournament_id", tournamentId)
    .gte("scheduled_at", new Date(from - 86_400_000).toISOString())
    .lt("scheduled_at", new Date(to).toISOString());
  if (error) throw new Error("No se han podido cargar los partidos de otros torneos", { cause: error });
  return data.map((match) => {
    const { tournaments: other, rules } = match.draws.tournament_categories;
    const booking: Booking = {
      id: match.id,
      drawId: null,
      start: Date.parse(match.scheduled_at!),
      courtId: match.court_id,
      minutes: resolveRules(other.rules, rules).matchMinutes ?? fallbackMinutes,
      rest: null,
      players: [],
      possiblePlayers: [],
      feeders: [],
    };
    return { id: match.id, tournament: other.name, booking };
  });
}

/** Sedes con sus pistas. */
export async function listVenues() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clubs")
    .select("id, name, city, courts (id, name, is_active, sort_order)")
    .order("name");
  if (error) throw new Error("No se han podido cargar las sedes", { cause: error });
  return data.map((club) => ({ ...club, courts: club.courts.sort((a, b) => a.sort_order - b.sort_order) }));
}
