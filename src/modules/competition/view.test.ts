import { expect, it } from "vitest";
import { resolveBracket } from "./bracket";
import { buildMatches, drawEntries } from "./draw";
import { roundsOf, slotText } from "./view";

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
