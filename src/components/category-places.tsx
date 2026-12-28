import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

type Category = {
  id: string;
  price_cents: number;
  is_open: boolean;
  categories: { name: string; short_name: string; sort_order: number };
};

function placesText(available: number, isOpen: boolean) {
  if (!isOpen) return "Cerrada";
  if (available === 0) return "Completa";
  return available === 1 ? "Queda 1 plaza" : `Quedan ${available} plazas`;
}

export function CategoryPlaces({
  categories,
  availability,
  className,
}: {
  categories: Category[];
  availability: Map<string, { available: number }>;
  className?: string;
}) {
  const sorted = [...categories].sort((a, b) => a.categories.sort_order - b.categories.sort_order);
  return (
    <ul className={cn("divide-y rounded-lg border bg-card", className)}>
      {sorted.map((category) => {
        const available = availability.get(category.id)?.available ?? 0;
        const canJoin = category.is_open && available > 0;
        return (
          <li key={category.id} className="flex items-center justify-between gap-4 px-4 py-3.5 md:px-5">
            <div>
              <p className="title text-2xl">{category.categories.short_name}</p>
              <p className="text-sm text-muted-foreground">
                {formatCents(category.price_cents)} por pareja
              </p>
            </div>
            <p className={cn("text-sm", canJoin ? "font-semibold text-blue" : "text-muted-foreground")}>
              {placesText(available, category.is_open)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
