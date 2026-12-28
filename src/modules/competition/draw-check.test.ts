import { expect, it } from "vitest";
import { drawProblem } from "./draw-check";

it("exige el mínimo de parejas y solo las reglas que ese sorteo necesita", () => {
  const rules = { minPairs: 8, consolationEnabled: true };
  expect(drawProblem(7, rules)).toMatchObject({ reason: "pairs" });
  expect(drawProblem(1, {})).toMatchObject({ reason: "pairs" });
  expect(drawProblem(8, rules)).toBeNull();
  expect(drawProblem(12, rules)).toMatchObject({ reason: "rules" });
  expect(drawProblem(12, { ...rules, byeLoserGoesToConsolation: false })).toBeNull();
  expect(drawProblem(12, { ...rules, consolationEnabled: false })).toBeNull();
  expect(drawProblem(8, { minPairs: 8 })).toMatchObject({ reason: "rules" });
});
