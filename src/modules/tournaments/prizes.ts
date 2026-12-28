type Prize = {
  id: string;
  title: string;
  bracket: "main" | "consolation" | null;
  tournament_category_id: string | null;
  sort_order: number;
};
type Category = { id: string; categories: { short_name: string; sort_order: number } };

export type PrizeGroup = { id: string; heading: string | null; prizes: Prize[] };

const BRACKET_ORDER = { main: 0, consolation: 1 };
const bracketOrder = ({ bracket }: Prize) => (bracket ? BRACKET_ORDER[bracket] : 2);

/** Premios por categoría, con el absoluto antes que la consolación. Los comunes van primero. */
export function groupPrizes(prizes: Prize[], categories: Category[]): PrizeGroup[] {
  const of = (categoryId: string | null) =>
    prizes
      .filter((prize) => prize.tournament_category_id === categoryId)
      .sort((a, b) => bracketOrder(a) - bracketOrder(b) || a.sort_order - b.sort_order);
  const groups = [...categories]
    .sort((a, b) => a.categories.sort_order - b.categories.sort_order)
    .map(({ id, categories: { short_name } }) => ({ id, heading: short_name, prizes: of(id) }))
    .filter((group) => group.prizes.length > 0);

  const common = of(null);
  if (common.length === 0) return groups;
  return [
    { id: "todas", heading: groups.length > 0 ? "Todas las categorías" : null, prizes: common },
    ...groups,
  ];
}
