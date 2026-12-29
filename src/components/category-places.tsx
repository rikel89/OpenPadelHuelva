import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

type Category = {
  id: string;
  price_cents: number;
  is_open: boolean;
  categories: { slug: string; name: string; short_name: string; sort_order: number };
  draws: { status: string }[];
};

export function placesText(available: number, isOpen: boolean) {
  if (!isOpen) return "Cerrada";
  if (available === 0) return "Completa";
  return available === 1 ? "Queda 1 plaza" : `Quedan ${available} plazas`;
}

export function CategoryPlaces({
  categories,
  availability,
  tournamentPath,
  registerPath,
  showPlaces,
  className,
}: {
  categories: Category[];
  availability: Map<string, { available: number }>;
  tournamentPath: string;
  /** Falso cuando ya no se puede inscribir nadie: entonces importan los cuadros, no las plazas. */
  showPlaces: boolean;
  /** Página de inscripción, solo si el plazo está abierto. */
  registerPath?: string;
  className?: string;
}) {
  const sorted = [...categories].sort((a, b) => a.categories.sort_order - b.categories.sort_order);
  return (
    <ul className={cn("divide-y rounded-lg border bg-card", className)}>
      {sorted.map((category) => {
        const available = availability.get(category.id)?.available ?? 0;
        const canJoin = category.is_open && available > 0;
        const hasDraw = category.draws.some(({ status }) => status === "published");
        return (
          <li key={category.id} className="flex items-center justify-between gap-4 px-4 py-3.5 md:px-5">
            <div>
              <p className="title text-2xl">{category.categories.short_name}</p>
              <p className="text-sm text-muted-foreground">
                {formatCents(category.price_cents)} por pareja
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-5">
              {showPlaces && (
                <p className={cn("text-sm", canJoin ? "font-semibold text-blue" : "text-muted-foreground")}>
                  {placesText(available, category.is_open)}
                </p>
              )}
              {canJoin && registerPath && (
                <Button asChild variant="outline">
                  <Link
                    href={`${registerPath}?categoria=${category.id}`}
                    aria-label={`Inscribirse en ${category.categories.name}`}
                  >
                    Inscribirse
                  </Link>
                </Button>
              )}
              {hasDraw && (
                <Button asChild variant="outline">
                  <Link
                    href={`${tournamentPath}/cuadros?categoria=${category.categories.slug}`}
                    aria-label={`Ver el cuadro de ${category.categories.name}`}
                  >
                    Ver cuadro
                  </Link>
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
