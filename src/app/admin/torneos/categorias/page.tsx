import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { listCatalog } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { CATEGORY_GENDER } from "@/modules/labels";
import { CategoryForm } from "./category-form";

export const metadata: Metadata = { title: "Categorías" };

const SUMMARY =
  "flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 hover:bg-accent [&::-webkit-details-marker]:hidden";

export default async function CatalogPage() {
  await requireAdmin("/admin/torneos/categorias");
  const categories = await listCatalog();
  const nextOrder = Math.max(0, ...categories.map((category) => category.sort_order)) + 10;
  return (
    <div className="max-w-4xl">
      <Link href="/admin/torneos" className="text-sm text-blue underline underline-offset-4">
        Todos los torneos
      </Link>
      <h1 className="headline mt-3 text-5xl md:text-6xl">Categorías</h1>
      <p className="mb-6 mt-3 max-w-prose text-muted-foreground">
        La lista común a todos los torneos. Las plazas y el precio se ponen en cada torneo. Si cambias
        un nombre, también cambia en los torneos anteriores.
      </p>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {categories.map((category) => (
          <li key={category.id}>
            <details className="group">
              <summary className={SUMMARY}>
                <span className="title min-w-0 flex-1 text-2xl">{category.name}</span>
                {!category.is_active && <Badge variant="neutral">Retirada</Badge>}
                <span className="hidden text-sm text-muted-foreground sm:block">
                  {CATEGORY_GENDER[category.gender]}
                </span>
                <ChevronDown aria-hidden className="size-5 shrink-0 text-blue group-open:rotate-180" />
              </summary>
              <CategoryForm category={category} />
            </details>
          </li>
        ))}
        {/* La clave cambia al crear una: el formulario vuelve vacío para la siguiente. */}
        <li key={`nueva-${categories.length}`}>
          <details className="group">
            <summary className={`${SUMMARY} font-semibold text-blue`}>
              <Plus aria-hidden className="size-5 shrink-0" />
              Añadir categoría
            </summary>
            <CategoryForm nextOrder={nextOrder} />
          </details>
        </li>
      </ul>
    </div>
  );
}
