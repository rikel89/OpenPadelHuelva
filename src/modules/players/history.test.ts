import { describe, expect, it } from "vitest";
import { resolveBracket, type MatchResult, type Outcome } from "@/modules/competition/bracket";
import { buildMatches } from "@/modules/competition/draw";
import { pairRecord, placement, totalsByPartner, totalsOf, type Participation } from "./history";

const entries = Array.from({ length: 8 }, (_, i) => ({ registrationId: `p${i + 1}`, position: i + 1 }));
let id = 0;
const nodes = buildMatches(entries, { consolation: true, byeLosers: true }, () => `m${id++}`);

/** Juega en orden: cada elemento es quién gana el siguiente partido, con su desenlace. */
function play(...winners: (string | [string, Outcome])[]) {
  const results = new Map<string, MatchResult>();
  for (const entry of winners) {
    const [winnerId, outcome] = typeof entry === "string" ? [entry, "played" as const] : entry;
    const match = resolveBracket(nodes, results).find(
      ({ status, a, b }) =>
        status === "ready" && [a, b].some((slot) => slot.kind === "pair" && slot.id === winnerId),
    )!;
    if (match.a.kind !== "pair" || match.b.kind !== "pair") throw new Error("Cruce sin decidir");
    const aWins = match.a.id === winnerId;
    results.set(match.node.id, {
      pairA: match.a.id, pairB: match.b.id, winnerId, outcome, loserContinues: true,
      sets: outcome === "walkover" ? [] : [aWins ? { a: 6, b: 2 } : { a: 2, b: 6 }],
    });
  }
  return resolveBracket(nodes, results);
}

const participation = (
  states: ReturnType<typeof play>, pair: string, partner = "Ana", tournamentId = "t1",
): Participation => ({ ...pairRecord(states, pair), tournamentId, partner: { id: partner, name: partner } });

describe("historial de una pareja", () => {
  // p1 gana el absoluto a p5; p2 gana la consolación a p6.
  const states = play("p1", "p3", "p5", "p7", "p1", "p5", "p1", "p2", "p6", "p2");

  it("recoge sus partidos en orden y con el marcador desde su lado", () => {
    const { matches } = pairRecord(states, "p2");
    expect(matches.map(({ title, rivalId, won }) => [title, rivalId, won])).toEqual([
      ["Cuartos 1", "p1", false],
      ["Semifinal 1 de consolación", "p4", true],
      ["Final de consolación", "p6", true],
    ]);
    expect(matches[0].sets).toEqual([{ a: 2, b: 6 }]);
  });

  it("distingue finales y títulos de cada cuadro", () => {
    const summary = (pair: string) => {
      const record = pairRecord(states, pair);
      return [record.finals, record.titles, placement(record, true)];
    };
    expect(summary("p1")).toEqual([["main"], ["main"], "Campeones del absoluto"]);
    expect(summary("p5")).toEqual([["main"], [], "Finalistas del absoluto"]);
    expect(summary("p2")).toEqual([["consolation"], ["consolation"], "Campeones de consolación"]);
    expect(summary("p3")).toEqual([[], [], "Último partido: semifinal 1"]);
  });

  it("con una sustitución, cada partido y cada título es de quien lo jugó", () => {
    const first = pairRecord(states, "p1").matches[0].id;
    const before = pairRecord(states, "p1", (id) => id === first);
    const after = pairRecord(states, "p1", (id) => id !== first);
    expect([before.matches.length, before.titles, before.finals]).toEqual([1, [], []]);
    expect([after.matches.length, after.titles, after.finals]).toEqual([2, ["main"], ["main"]]);
  });

  it("no da por terminada a una pareja que sigue en juego", () => {
    expect(placement(pairRecord(play("p1"), "p2"), false)).toBeNull();
    expect(pairRecord(play("p1"), "p3").matches).toEqual([]);
  });

  it("cuenta un abandono o una incomparecencia como victoria de una pareja y derrota de la otra", () => {
    const partial = play(["p1", "walkover"], "p3", ["p1", "retirement"]);
    expect(pairRecord(partial, "p1").matches).toHaveLength(2);
    expect(totalsOf([participation(partial, "p1")])).toMatchObject({ won: 2, lost: 0 });
    expect(totalsOf([participation(partial, "p2"), participation(partial, "p3")])).toMatchObject({ won: 1, lost: 2 });
  });
});

it("suma por jugador y por compañero, y cuenta una vez el torneo con dos categorías", () => {
  const states = play("p1", "p3", "p5", "p7", "p1", "p5", "p1");
  const all = [
    participation(states, "p1", "Ana", "t1"),
    participation(states, "p2", "Eva", "t1"),
    participation(states, "p5", "Eva", "t2"),
  ];
  expect(totalsOf(all)).toEqual({
    tournaments: 2, won: 5, lost: 2, finals: 2, titles: { main: 1, consolation: 0 },
  });
  expect(totalsByPartner(all).map(({ name, tournaments, won, lost }) => [name, tournaments, won, lost])).toEqual([
    ["Eva", 2, 2, 2],
    ["Ana", 1, 3, 0],
  ]);
});
