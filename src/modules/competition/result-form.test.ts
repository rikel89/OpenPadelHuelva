import { describe, expect, it } from "vitest";
import { resolveRules } from "./rules";
import { readResultForm, resultFormSchema, toResult } from "./result-form";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
function submit(fields: Record<string, string>, rules = resolveRules({})) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ pairA: A, pairB: B, outcome: "played", ...fields })) data.set(name, value);
  return toResult(resultFormSchema.parse(readResultForm(data)), rules);
}
const score = (...games: [string, string][]) =>
  Object.fromEntries(games.flatMap(([a, b], i) => [[`sets.${i}.a`, a], [`sets.${i}.b`, b]]));

describe("formulario de resultado", () => {
  it("el ganador sale del marcador, aunque llegue otro elegido", () => {
    expect(submit({ ...score(["4", "6"], ["3", "6"]), winner: "a" })).toMatchObject({
      result: { winnerId: B, sets: [{ a: 4, b: 6 }, { a: 3, b: 6 }] },
    });
  });

  it("señala los sets a medias, también si queda un hueco", () => {
    expect(submit(score(["6", ""]))).toMatchObject({ problem: { field: "sets" } });
    expect(submit(score(["6", "4"], ["", ""], ["6", "4"]))).toMatchObject({
      problem: { message: "Completa el set 2." },
    });
    expect(submit({})).toMatchObject({ problem: { field: "sets" } });
  });

  it("en un abandono guarda lo jugado y exige elegir ganador", () => {
    const partial = { outcome: "retirement", ...score(["6", "4"], ["2", "2"]) };
    expect(submit(partial)).toMatchObject({ problem: { field: "winner" } });
    expect(submit({ ...partial, winner: "b" })).toMatchObject({
      result: { winnerId: B, sets: [{ a: 6, b: 4 }, { a: 2, b: 2 }], loserContinues: false },
    });
  });

  it("quien abandona o no se presenta queda eliminado, salvo que el torneo decida otra cosa", () => {
    for (const outcome of ["retirement", "walkover"]) {
      expect(submit({ outcome, winner: "a" })).toMatchObject({ result: { loserContinues: false } });
      expect(submit({ outcome, winner: "a" }, resolveRules({ retiredGoesToConsolation: true }))).toMatchObject({
        result: { loserContinues: true },
      });
    }
    expect(submit(score(["6", "4"], ["6", "3"]))).toMatchObject({ result: { loserContinues: true } });
  });

  it("si no se presentan, no hay marcador", () => {
    expect(submit({ outcome: "walkover", winner: "a", ...score(["6", "0"]) })).toMatchObject({
      result: { winnerId: A, sets: [] },
    });
  });
});
