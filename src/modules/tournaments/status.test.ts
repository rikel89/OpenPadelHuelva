import { expect, it } from "vitest";
import { canChangeStatus, statusChanges } from "./status";

it("un torneo publicado vuelve a borrador solo si no tiene inscripciones", () => {
  const targets = (hasRegistrations: boolean) =>
    statusChanges("published", hasRegistrations).map(({ to }) => to);
  expect(targets(false)).toContain("draft");
  expect(targets(true)).not.toContain("draft");
});

it("un borrador solo se puede publicar, y cancelar pide confirmación", () => {
  expect(statusChanges("draft", false).map(({ to }) => to)).toEqual(["published"]);
  expect(canChangeStatus("draft", "finished")).toBe(false);
  expect(statusChanges("published", true).find(({ to }) => to === "cancelled")?.confirm).toBe(true);
});
