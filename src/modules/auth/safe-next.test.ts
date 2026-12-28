import { expect, it } from "vitest";
import { safeNext } from "./safe-next";

it.each([
  ["/admin/jugadores?q=ana", "/admin/jugadores?q=ana"],
  ["https://malo.example", "/mi"],
  ["//malo.example", "/mi"],
  ["/\\malo.example", "/mi"],
  ["/\t/malo.example", "/mi"],
  [undefined, "/mi"],
])("%s lleva a %s", (value, expected) => {
  expect(safeNext(value)).toBe(expected);
});
