"use client";

import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { CATEGORY_GENDER } from "@/modules/labels";
import { saveCatalogCategory } from "@/modules/tournaments/actions";

type Category = {
  id: string;
  name: string;
  short_name: string;
  gender: keyof typeof CATEGORY_GENDER;
  sort_order: number;
  is_active: boolean;
};

export function CategoryForm({
  category,
  nextOrder,
}: {
  category?: Category;
  nextOrder?: number;
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    saveCatalogCategory.bind(null, category?.id ?? null),
  );
  // Hay varios formularios en la página: cada campo necesita un id propio.
  const id = (field: string) => `${category?.id ?? "nueva"}-${field}`;

  return (
    <form {...formProps} className="grid gap-5 p-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name={id("name")} label="Nombre" error={errors.name}>
          {(field) => (
            <Input {...field} name="name" defaultValue={category?.name} maxLength={80} required />
          )}
        </Field>
        <Field
          name={id("shortName")}
          label="Nombre corto"
          hint="El que se ve en listados, por ejemplo 5ª Masculina."
          error={errors.shortName}
        >
          {(field) => (
            <Input
              {...field}
              name="shortName"
              defaultValue={category?.short_name}
              maxLength={30}
              required
            />
          )}
        </Field>
        <Field name={id("gender")} label="Modalidad" error={errors.gender}>
          {(field) => (
            <Select {...field} name="gender" defaultValue={category?.gender ?? ""}>
              {!category && <option value="">Elige una</option>}
              {Object.entries(CATEGORY_GENDER).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          name={id("sortOrder")}
          label="Posición en la lista"
          hint="Las categorías se ordenan de menor a mayor."
          error={errors.sortOrder}
        >
          {(field) => (
            <Input
              {...field}
              name="sortOrder"
              inputMode="numeric"
              defaultValue={category?.sort_order ?? nextOrder}
              required
            />
          )}
        </Field>
      </div>
      <Label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="isActive"
          className="size-5 shrink-0 accent-blue"
          defaultChecked={category?.is_active ?? true}
        />
        Disponible para nuevos torneos
      </Label>
      <FormFooter
        label={category ? "Guardar categoría" : "Crear categoría"}
        pending={pending}
        saved={saved}
        message={message}
      />
    </form>
  );
}
