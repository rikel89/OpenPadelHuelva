import { expect, it } from "vitest";
import { groupPrizes } from "./prizes";

const category = (id: string, sort_order: number) => ({ id, categories: { short_name: id, sort_order } });
const prize = (
  title: string,
  sort_order: number,
  tournament_category_id: string | null,
  bracket: "main" | "consolation" | null,
) => ({ id: title, title, sort_order, tournament_category_id, bracket });

it("agrupa por categoría, con los comunes primero y el absoluto antes que la consolación", () => {
  const groups = groupPrizes(
    [
      prize("consolación", 1, "quinta", "consolation"),
      prize("finalista", 3, "quinta", "main"),
      prize("campeones", 2, "quinta", "main"),
      prize("camiseta", 4, null, null),
      prize("jamón", 5, "segunda", "main"),
    ],
    [category("quinta", 40), category("segunda", 10), category("tercera", 20)],
  );
  expect(groups.map(({ heading, prizes }) => [heading, prizes.map(({ title }) => title)])).toEqual([
    ["Todas las categorías", ["camiseta"]],
    ["segunda", ["jamón"]],
    ["quinta", ["campeones", "finalista", "consolación"]],
  ]);
});

it("si todos los premios son comunes, no hace falta encabezado", () => {
  expect(groupPrizes([prize("trofeo", 1, null, "main")], [category("quinta", 1)])).toMatchObject([
    { heading: null },
  ]);
});
