import { expect, it } from "vitest";
import { selectTournament } from "./select-tournament";

const t = (slug: string, status: string, day: string) => ({ slug, status, starts_on: day, ends_on: day });
const list = [
  t("pasado", "finished", "2027-01-10"),
  t("proximo", "published", "2027-02-10"),
  t("borrador", "draft", "2027-02-01"),
];

it("elige el torneo pedido, el que se juega o el siguiente", () => {
  expect(selectTournament(list, "borrador", "2027-01-20")?.slug).toBe("borrador");
  expect(selectTournament(list, "no-existe", "2027-01-20")?.slug).toBe("proximo");
  const playing = [...list, t("ahora", "in_progress", "2027-01-20")];
  expect(selectTournament(playing, undefined, "2027-01-20")?.slug).toBe("ahora");
  expect(selectTournament(list, undefined, "2028-01-01")?.slug).toBe("proximo");
  expect(selectTournament([], undefined, "2028-01-01")).toBeUndefined();
});
