import { describe, expect, it } from "vitest";
import { resolveBracket, type MatchResult } from "./bracket";
import { buildMatches } from "./draw";
import { findConflicts, reviewChanges, toBookings, type Booking } from "./schedule";

const at = (time: string) => `2027-01-23T${time}:00Z`;
const ms = (time: string) => Date.parse(at(time));
const venue = { courtIds: new Set(["p1", "p2"]), from: ms("00:00"), to: ms("00:00") + 86_400_000 };

let next = 0;
const booking = (start: string | null, courtId: string | null, extra: Partial<Booking> = {}): Booking => ({
  id: `m${++next}`,
  drawId: `cuadro${next}`,
  start: start ? ms(start) : null,
  courtId,
  minutes: 60,
  rest: null,
  players: [],
  possiblePlayers: extra.players ?? [],
  feeders: [],
  ...extra,
});
const kinds = (...bookings: Booking[]) => findConflicts(bookings, venue).map(({ kind }) => kind);

describe("conflictos entre partidos", () => {
  it("detecta dos partidos a la vez en una pista, no los seguidos ni los de pistas distintas", () => {
    expect(kinds(booking("12:00", "p1"), booking("12:30", "p1"))).toEqual(["court"]);
    expect(kinds(booking("12:00", "p1"), booking("13:00", "p1"))).toEqual([]);
    expect(kinds(booking("12:00", "p1"), booking("12:00", "p2"))).toEqual([]);
    expect(kinds(booking("12:00", null), booking("12:00", null))).toEqual([]);
    expect(kinds(booking(null, null), booking(null, null))).toEqual([]);
  });

  it("detecta a un jugador con dos partidos a la vez en categorías distintas", () => {
    const [conflict] = findConflicts(
      [booking("12:00", "p1", { players: ["ana", "eva"] }), booking("12:30", "p2", { players: ["ana", "sara"] })],
      venue,
    );
    expect(conflict).toMatchObject({ kind: "player", severity: "error", players: ["ana"] });
  });

  it("si solo podría coincidir, avisa sin impedirlo", () => {
    const [conflict, ...rest] = findConflicts(
      [booking("12:00", "p1", { players: ["ana"] }), booking("12:00", "p2", { possiblePlayers: ["ana", "eva"] })],
      venue,
    );
    expect(conflict).toMatchObject({ kind: "possible", severity: "warning", players: ["ana"] });
    expect(rest).toEqual([]);
  });

  it("solo comprueba el descanso cuando está decidido", () => {
    const pair = (rest: number | null) =>
      kinds(
        booking("12:00", "p1", { players: ["ana"], rest }),
        booking("13:20", "p2", { players: ["ana"], rest }),
      );
    expect(pair(null)).toEqual([]);
    expect(pair(20)).toEqual([]);
    expect(pair(30)).toEqual(["rest"]);
  });

  it("de otro torneo solo importa la pista", () => {
    const other = { drawId: null, players: ["ana"] };
    expect(kinds(booking("12:00", "p1", other), booking("12:00", "p1", { players: ["ana"] }))).toEqual(["court"]);
    expect(kinds(booking("12:00", "p9", other), booking("12:00", "p9", other))).toEqual([]);
  });

  it("avisa de pistas que no son de la sede y de horas fuera del torneo", () => {
    expect(kinds(booking("12:00", "p9"))).toEqual(["venue"]);
    expect(kinds(booking("12:00", "p1", { start: venue.to }))).toEqual(["dates"]);
  });
});

describe("horario de un cuadro", () => {
  let id = 0;
  const pairs = Array.from({ length: 8 }, (_, i) => ({ registrationId: `r${i + 1}`, position: i + 1 }));
  const nodes = buildMatches(pairs, { consolation: true, byeLosers: false }, () => `n${++id}`);
  const find = (bracket: string, round: number, position = 1) =>
    nodes.find((n) => n.bracket === bracket && n.round === round && n.position === position)!;
  const quarter = find("main", 1);
  const semi = find("main", 2);
  const final = find("main", 3);
  const consolation = find("consolation", 1);
  const playersOf = (registration: string) => [`${registration}a`, `${registration}b`];
  const bookings = (times: Record<string, string>, results = new Map<string, MatchResult>(), rest: number | null = null) =>
    toBookings(
      {
        id: "d",
        states: resolveBracket(nodes, results),
        schedule: new Map(Object.entries(times).map(([key, time]) => [key, { at: at(time), courtId: null }])),
      },
      { minutes: 60, rest },
      playersOf,
    );
  const conflicts = (...args: Parameters<typeof bookings>) =>
    findConflicts(bookings(...args), venue).map(({ kind, matchIds }) => [kind, ...matchIds]);

  it("un partido no puede empezar antes de que acaben los que le dan sus parejas", () => {
    expect(conflicts({ [quarter.id]: "12:00", [semi.id]: "12:30" })).toEqual([["order", quarter.id, semi.id]]);
    expect(conflicts({ [quarter.id]: "12:00", [consolation.id]: "11:00" })).toEqual([
      ["order", quarter.id, consolation.id],
    ]);
    expect(conflicts({ [quarter.id]: "12:00", [semi.id]: "13:00", [consolation.id]: "13:00" })).toEqual([]);
  });

  it("lo comprueba aunque la ronda intermedia no tenga hora", () => {
    expect(conflicts({ [quarter.id]: "12:00", [final.id]: "11:00" })).toEqual([["order", quarter.id, final.id]]);
  });

  it("aplica el descanso entre rondas", () => {
    expect(conflicts({ [quarter.id]: "12:00", [semi.id]: "13:15" }, undefined, 30)).toEqual([
      ["rest", quarter.id, semi.id],
    ]);
  });

  it("sabe quién puede llegar a cada partido, y con un resultado, quién juega seguro", () => {
    const before = bookings({}).find((b) => b.id === semi.id)!;
    expect(before.players).toEqual([]);
    expect(new Set(before.possiblePlayers)).toEqual(new Set(["r1", "r2", "r3", "r4"].flatMap(playersOf)));

    const result: MatchResult = {
      pairA: "r1", pairB: "r2", winnerId: "r1", outcome: "played", sets: [], loserContinues: true,
    };
    const after = bookings({}, new Map([[quarter.id, result]]));
    expect(after.some((b) => b.id === quarter.id)).toBe(false);
    expect(after.find((b) => b.id === semi.id)!.players).toEqual(playersOf("r1"));
    expect(after.find((b) => b.id === consolation.id)!.players).toEqual(playersOf("r2"));
  });

  it("no pide hora para un partido al que ya solo puede llegar una pareja", () => {
    const retired: MatchResult = {
      pairA: "r1", pairB: "r2", winnerId: "r1", outcome: "retirement", sets: [], loserContinues: false,
    };
    const after = bookings({}, new Map([[quarter.id, retired]]));
    expect(after.some((b) => b.id === consolation.id)).toBe(false);
    expect(after.some((b) => b.id === semi.id)).toBe(true);

    // El siguiente partido sigue teniendo que esperar al cuarto del que saldrá esa pareja.
    const other = find("main", 1, 2);
    const next = find("consolation", 2);
    expect(
      conflicts({ [other.id]: "12:00", [next.id]: "12:00" }, new Map([[quarter.id, retired]])),
    ).toContainEqual(["order", other.id, next.id]);
  });
});

describe("cambios de horario", () => {
  it("intercambiar dos pistas a la vez no es un conflicto", () => {
    const [a, b] = [booking("12:00", "p1"), booking("12:00", "p2")];
    const swap = [
      { matchId: a.id, start: ms("12:00"), courtId: "p2" },
      { matchId: b.id, start: ms("12:00"), courtId: "p1" },
    ];
    expect(reviewChanges([a, b], swap, venue)).toEqual({ errors: [], warnings: [] });
    expect(reviewChanges([a, b], swap.slice(0, 1), venue).errors).toHaveLength(1);
  });

  it("no repite avisos que ya estaban ni mezcla los de otros partidos", () => {
    const a = booking("12:00", "p1", { players: ["ana"] });
    const b = booking("12:00", null, { possiblePlayers: ["ana"] });
    const c = booking("18:00", null);
    const move = (matchId: string, time: string) => [{ matchId, start: ms(time), courtId: null }];
    expect(reviewChanges([a, b, c], move(b.id, "12:00"), venue).warnings).toEqual([]);
    expect(reviewChanges([a, b, c], move(c.id, "19:00"), venue)).toEqual({ errors: [], warnings: [] });
    expect(reviewChanges([a, { ...b, start: null }, c], move(b.id, "12:30"), venue).warnings).toHaveLength(1);
  });
});
