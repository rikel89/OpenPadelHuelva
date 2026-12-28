import { expect, it } from "vitest";
import { resolveBracket, type MatchResult } from "./bracket";
import { buildMatches, drawEntries } from "./draw";
import { matchTitle, pairPath, roundsOf, slotText } from "./view";

it("explica de dónde saldrá cada pareja", () => {
  let n = 0;
  const entries = drawEntries(["a", "b", "c", "d", "e", "f"], "x").map((e, i) => ({ ...e, registrationId: "abcdef"[i] }));
  // Seis parejas: `a` y `d` pasan sin jugar a semifinales.
  const states = resolveBracket(
    buildMatches(entries, { consolation: true, byeLosers: true }, () => `m${++n}`),
    new Map(),
  );
  const names = (bracket: "main" | "consolation") =>
    roundsOf(states, bracket).map(({ name, matches }) => [
      name,
      ...matches.flatMap(({ a, b }) => [a, b].map((slot) => slotText(slot, states, (id) => id))),
    ]);
  expect(names("main").slice(1)).toEqual([
    ["Semifinales", "a", "Ganador de cuartos 2", "d", "Ganador de cuartos 4"],
    ["Final", "Ganador de semifinal 1", "Ganador de semifinal 2"],
  ]);
  expect(names("consolation")).toEqual([
    ["Semifinales", "a, si pierde", "Perdedor de cuartos 2", "d, si pierde", "Perdedor de cuartos 4"],
    ["Final", "Ganador de semifinal 1", "Ganador de semifinal 2"],
  ]);
});

it("dice qué partido juega una pareja y cuál vendría si gana o si pierde", () => {
  let n = 0;
  const entries = Array.from("abcdefgh", (registrationId, i) => ({ registrationId, position: i + 1 }));
  const nodes = buildMatches(entries, { consolation: true, byeLosers: false }, () => `m${++n}`);
  const results = new Map<string, MatchResult>();
  const path = (id: string) => {
    const states = resolveBracket(nodes, results);
    const { next, ifWins, ifLoses } = pairPath(states, id);
    return [next, ifWins, ifLoses].map((state) => state && matchTitle(state, states));
  };
  expect(path("a")).toEqual(["Cuartos 1", "Semifinal 1", "Semifinal 1 de consolación"]);
  const first = nodes.find(({ entryA }) => entryA === "a")!;
  results.set(first.id, { pairA: "a", pairB: "b", winnerId: "a", outcome: "played", sets: [], loserContinues: true });
  expect(path("a")).toEqual(["Semifinal 1", "Final", null]);
  expect(path("b")).toEqual(["Semifinal 1 de consolación", "Final de consolación", null]);
});
