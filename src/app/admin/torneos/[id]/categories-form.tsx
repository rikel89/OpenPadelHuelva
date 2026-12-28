"use client";

import { useState } from "react";
import { FieldError } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveTournamentCategories } from "@/modules/tournaments/actions";
import { CAPACITY_LIMITS } from "@/modules/tournaments/schema";

type Category = {
  id: string;
  name: string;
  included: boolean;
  capacity: number | null;
  priceCents: number | null;
  isOpen: boolean;
  taken: number;
  hasRegistrations: boolean;
};

const toRow = (category: Category) => ({
  included: category.included,
  capacity: category.capacity === null ? "" : String(category.capacity),
  price: category.priceCents === null ? "" : centsToInput(category.priceCents),
  isOpen: category.isOpen,
});
type Row = ReturnType<typeof toRow>;

export function CategoriesForm({
  tournamentId,
  categories,
}: {
  tournamentId: string;
  categories: Category[];
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    saveTournamentCategories.bind(null, tournamentId),
  );
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(categories.map((category) => [category.id, toRow(category)])),
  );
  const rowOf = (category: Category) => rows[category.id] ?? toRow(category);
  const update = (category: Category, changes: Partial<Row>) =>
    setRows({ ...rows, [category.id]: { ...rowOf(category), ...changes } });

  /** Al añadir una categoría se proponen las plazas y el precio de otra ya incluida. */
  function toggle(category: Category, included: boolean) {
    const row = rowOf(category);
    const model = categories.map(rowOf).find((other) => other.included && other.capacity && other.price);
    update(category, {
      included,
      ...(included && !row.capacity && !row.price && model
        ? { capacity: model.capacity, price: model.price }
        : {}),
    });
  }

  return (
    <form {...formProps} className="rounded-lg border bg-card">
      <ul className="divide-y">
        {categories.map((category) => {
          const row = rowOf(category);
          const names = {
            included: `included.${category.id}`,
            capacity: `capacity.${category.id}`,
            price: `price.${category.id}`,
            isOpen: `isOpen.${category.id}`,
          };
          const control = (name: string) => ({
            id: name,
            name,
            "aria-invalid": errors[name] ? (true as const) : undefined,
            "aria-describedby": errors[name] ? `${name}-error` : undefined,
          });
          return (
            <li
              key={category.id}
              className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_7rem_8rem_9rem] lg:items-start"
            >
              <input type="hidden" name="categoryId" value={category.id} />
              <div className={cn(row.included && "lg:pt-6")}>
                <Label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-blue"
                    {...control(names.included)}
                    checked={row.included}
                    disabled={category.hasRegistrations}
                    onChange={(event) => toggle(category, event.target.checked)}
                  />
                  <span className="title text-2xl">{category.name}</span>
                </Label>
                {category.hasRegistrations && (
                  <>
                    {/* Una casilla desactivada no se envía. */}
                    <input type="hidden" name={names.included} value="on" />
                    <p className="text-sm text-muted-foreground">
                      {category.taken === 1 ? "1 plaza ocupada" : `${category.taken} plazas ocupadas`}
                    </p>
                  </>
                )}
                <FieldError id={`${names.included}-error`}>{errors[names.included]}</FieldError>
              </div>
              {row.included && (
                <div className="grid grid-cols-2 gap-4 lg:contents">
                  <div>
                    <Label htmlFor={names.capacity} className="mb-1.5 block">
                      Parejas
                    </Label>
                    <Input
                      {...control(names.capacity)}
                      inputMode="numeric"
                      autoComplete="off"
                      value={row.capacity}
                      onChange={(event) => update(category, { capacity: event.target.value })}
                    />
                    <FieldError id={`${names.capacity}-error`}>{errors[names.capacity]}</FieldError>
                  </div>
                  <div>
                    <Label htmlFor={names.price} className="mb-1.5 block">
                      € por pareja
                    </Label>
                    <Input
                      {...control(names.price)}
                      inputMode="decimal"
                      autoComplete="off"
                      value={row.price}
                      onChange={(event) => update(category, { price: event.target.value })}
                    />
                    <FieldError id={`${names.price}-error`}>{errors[names.price]}</FieldError>
                  </div>
                  <Label className="col-span-2 flex min-h-11 items-center gap-3 lg:col-span-1 lg:mt-6 lg:h-12">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-blue"
                      name={names.isOpen}
                      checked={row.isOpen}
                      onChange={(event) => update(category, { isOpen: event.target.checked })}
                    />
                    Admite parejas
                  </Label>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="grid gap-4 border-t p-5">
        <p className="text-sm text-muted-foreground">
          Cada categoría admite de {CAPACITY_LIMITS.min} a {CAPACITY_LIMITS.max} parejas. Si quitas una, se
          borran también sus premios. Una categoría con inscripciones no se puede quitar, pero sí dejar de admitir parejas. Un cambio
          de precio solo se aplica a las inscripciones nuevas.
        </p>
        <FormFooter label="Guardar categorías" pending={pending} saved={saved} message={message} />
      </div>
    </form>
  );
}
