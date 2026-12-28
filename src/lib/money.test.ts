import { expect, it } from "vitest";
import { centsToInput, formatCents, parseEuros } from "./money";

it("muestra céntimos como euros en formato español", () => {
  expect(formatCents(4000).replace(/\s/g, " ")).toBe("40,00 €");
  expect(formatCents(132050).replace(/\s/g, " ")).toBe("1.320,50 €");
});

it.each([
  ["40", 4000],
  [" 35,5 ", 3550],
  ["35.50", 3550],
  ["0", 0],
  ["1.000", null],
  ["-5", null],
  ["35,555", null],
  ["", null],
  ["cuarenta", null],
])("lee el importe «%s»", (text, cents) => {
  expect(parseEuros(text)).toBe(cents);
});

it("escribe los céntimos de forma que se puedan volver a leer", () => {
  expect([4000, 3550, 5].map(centsToInput)).toEqual(["40", "35,50", "0,05"]);
});
