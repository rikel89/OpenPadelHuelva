import { expect, it } from "vitest";
import { formatCents } from "./money";

it("muestra céntimos como euros en formato español", () => {
  expect(formatCents(4000).replace(/\s/g, " ")).toBe("40,00 €");
  expect(formatCents(132050).replace(/\s/g, " ")).toBe("1.320,50 €");
});
