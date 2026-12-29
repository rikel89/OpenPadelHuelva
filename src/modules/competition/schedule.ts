/**
 * Conflictos de horario. Funciones puras: no conocen la base de datos ni la interfaz.
 * Un partido por jugar ocupa su pista y a sus jugadores desde `start` durante `minutes`.
 */
import { hasGame, type MatchState, type SlotState } from "./bracket";

const MINUTE = 60_000;

export type Booking = {
  id: string;
  /** Cuadro al que pertenece. Null si es de otro torneo: solo importa la pista que ocupa. */
  drawId: string | null;
  /** Milisegundos desde 1970, o null si no tiene hora. */
  start: number | null;
  courtId: string | null;
  minutes: number;
  /** Null si el descanso mínimo está sin decidir: entonces no se comprueba. */
  rest: number | null;
  /** Jugadores seguros y jugadores que llegarían según los resultados que faltan. */
  players: string[];
  possiblePlayers: string[];
  /** Partidos sin jugar de los que salen sus parejas. */
  feeders: string[];
};

export type ConflictKind = "court" | "player" | "order" | "rest" | "possible" | "venue" | "dates";
export type Conflict = {
  kind: ConflictKind;
  /** Los errores no pueden ocurrir en la realidad. Lo demás lo decide la organización. */
  severity: "error" | "warning";
  /** El segundo, si existe, empieza a la vez o más tarde. */
  matchIds: [string] | [string, string];
  players: string[];
};

const ERRORS: ReadonlySet<ConflictKind> = new Set(["court", "player", "order"]);

/** Partidos pendientes de un cuadro, con quién los juega o puede llegar a jugarlos. */
export function toBookings(
  draw: {
    id: string;
    states: readonly MatchState[];
    schedule: ReadonlyMap<string, { at: string | null; courtId: string | null }>;
  },
  { minutes, rest }: { minutes: number; rest: number | null },
  playersOf: (registrationId: string) => string[],
): Booking[] {
  const byId = new Map(draw.states.map((state) => [state.node.id, state]));
  const possible = (slot: SlotState): string[] => {
    if (slot.kind === "pair") return playersOf(slot.id);
    if (slot.kind === "empty") return [];
    const source = byId.get(slot.from.matchId);
    if (!source) return [];
    return slot.from.as === "loser"
      ? source.consolationFor.flatMap(playersOf)
      : [...possible(source.a), ...possible(source.b)];
  };
  /** Partidos de los que sale una pareja, saltando los que nadie juega porque falta un rival. */
  const feeders = (slot: SlotState): string[] => {
    if (slot.kind !== "pending") return [];
    const source = byId.get(slot.from.matchId);
    return !source || hasGame(source) ? [slot.from.matchId] : [...feeders(source.a), ...feeders(source.b)];
  };
  return draw.states
    .filter((state) => state.status !== "finished" && hasGame(state))
    .map(({ node, a, b }) => {
      const time = draw.schedule.get(node.id);
      return {
        id: node.id,
        drawId: draw.id,
        start: time?.at ? Date.parse(time.at) : null,
        courtId: time?.courtId ?? null,
        minutes,
        rest,
        players: [a, b].flatMap((slot) => (slot.kind === "pair" ? playersOf(slot.id) : [])),
        possiblePlayers: [...possible(a), ...possible(b)],
        feeders: [...new Set([...feeders(a), ...feeders(b)])],
      };
    });
}

type Timed = Booking & { start: number };
const endOf = (booking: Timed) => booking.start + booking.minutes * MINUTE;
const overlap = (a: Timed, b: Timed) => a.start < endOf(b) && b.start < endOf(a);

export function findConflicts(
  bookings: readonly Booking[],
  venue: {
    /** Pistas que se pueden usar. */
    courtIds: ReadonlySet<string>;
    /** Desde el comienzo del primer día hasta el final del último. */
    from: number;
    to: number;
  },
): Conflict[] {
  const conflicts: Conflict[] = [];
  const add = (kind: ConflictKind, matchIds: Conflict["matchIds"], players: string[] = []) =>
    conflicts.push({ kind, severity: ERRORS.has(kind) ? "error" : "warning", matchIds, players });

  const byId = new Map(bookings.map((booking) => [booking.id, booking]));
  const timed = bookings
    .filter((booking): booking is Timed => booking.start !== null)
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));

  /** Partidos previos más cercanos que tienen hora, saltando los que no la tienen. */
  const previous = (booking: Booking): Timed[] =>
    booking.feeders.flatMap((id) => {
      const feeder = byId.get(id);
      if (!feeder) return [];
      return feeder.start === null ? previous(feeder) : [feeder as Timed];
    });

  for (const match of timed) {
    if (match.drawId === null) continue;
    if (match.courtId && !venue.courtIds.has(match.courtId)) add("venue", [match.id]);
    if (match.start < venue.from || match.start >= venue.to) add("dates", [match.id]);
    for (const feeder of new Set(previous(match))) {
      if (match.start < endOf(feeder)) add("order", [feeder.id, match.id]);
      else if (match.start < endOf(feeder) + restBetween(feeder, match)) add("rest", [feeder.id, match.id]);
    }
  }

  timed.forEach((a, index) => {
    for (const b of timed.slice(index + 1)) {
      if (a.drawId === null && b.drawId === null) continue;
      if (a.courtId && a.courtId === b.courtId && overlap(a, b)) add("court", [a.id, b.id]);
      // Dentro de un cuadro, una pareja solo juega dos partidos si uno lleva al otro: es el caso anterior.
      if (a.drawId === null || b.drawId === null || a.drawId === b.drawId) continue;

      const certain = shared(a.players, b.players);
      if (overlap(a, b)) {
        if (certain.length > 0) add("player", [a.id, b.id], certain);
        const possible = shared(a.possiblePlayers, b.possiblePlayers).filter((id) => !certain.includes(id));
        if (possible.length > 0) add("possible", [a.id, b.id], possible);
      } else if (certain.length > 0 && b.start < endOf(a) + restBetween(a, b)) {
        add("rest", [a.id, b.id], certain);
      }
    }
  });
  return conflicts;
}

const restBetween = (a: Booking, b: Booking) => Math.max(a.rest ?? 0, b.rest ?? 0) * MINUTE;
const shared = (a: string[], b: string[]) => [...new Set(a.filter((id) => b.includes(id)))];

/** Identifica un conflicto para saber si ya existía o si ya se ha aceptado. */
export const conflictKey = ({ kind, matchIds, players }: Conflict) =>
  [kind, ...matchIds, ...[...players].sort()].join("/");

export type ScheduleChange = { matchId: string; start: number | null; courtId: string | null };

/**
 * Lo que impide guardar unos cambios y lo que conviene confirmar antes. Solo cuentan los partidos que
 * cambian, y de los avisos, los que no estaban ya.
 */
export function reviewChanges(
  bookings: readonly Booking[],
  changes: readonly ScheduleChange[],
  venue: Parameters<typeof findConflicts>[1],
): { errors: Conflict[]; warnings: Conflict[] } {
  const changed = new Map(changes.map((change) => [change.matchId, change]));
  const known = new Set(findConflicts(bookings, venue).map(conflictKey));
  const after = findConflicts(
    bookings.map((booking) => {
      const change = changed.get(booking.id);
      return change ? { ...booking, start: change.start, courtId: change.courtId } : booking;
    }),
    venue,
  ).filter(({ matchIds }) => matchIds.some((id) => changed.has(id)));
  return {
    errors: after.filter(({ severity }) => severity === "error"),
    warnings: after.filter((conflict) => conflict.severity === "warning" && !known.has(conflictKey(conflict))),
  };
}
