import { expect, it } from "vitest";
import { roundName } from "./rounds";

it("nombra las rondas desde la final", () => {
  expect([1, 2, 3].map((round) => roundName(round, 3))).toEqual(["Cuartos", "Semifinales", "Final"]);
  expect(roundName(1, 1)).toBe("Final");
  expect(roundName(1, 7)).toBe("Ronda 1");
  expect(() => roundName(4, 3)).toThrow(RangeError);
});
