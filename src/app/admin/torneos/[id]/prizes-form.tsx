"use client";

import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { BRACKET_LABEL } from "@/modules/labels";
import { saveTournamentPrizes } from "@/modules/tournaments/actions";
import { MAX_PRIZES } from "@/modules/tournaments/schema";

type Bracket = keyof typeof BRACKET_LABEL;
type Prize = {
  id: string;
  title: string;
  bracket: Bracket | null;
  tournament_category_id: string | null;
};
type Row = { key: string; title: string; categoryId: string; bracket: Bracket | "" };

export function PrizesForm({
  tournamentId,
  categories,
  prizes,
}: {
  tournamentId: string;
  categories: { id: string; name: string }[];
  prizes: Prize[];
}) {
  const { formProps, errors, markEdited, message, pending, saved } = useFormAction(
    saveTournamentPrizes.bind(null, tournamentId),
  );
  const [rows, setRows] = useState<Row[]>(() =>
    prizes.map((prize) => ({
      key: prize.id,
      title: prize.title,
      categoryId: prize.tournament_category_id ?? "",
      bracket: prize.bracket ?? "",
    })),
  );
  const added = useRef(0);
  const update = (key: string, changes: Partial<Row>) =>
    setRows(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));

  /** La fila nueva repite categoría y cuadro de la anterior, que es lo habitual al ir seguido. */
  function add() {
    const last = rows.at(-1);
    added.current += 1;
    setRows([
      ...rows,
      {
        key: `nuevo-${added.current}`,
        title: "",
        categoryId: last?.categoryId ?? "",
        bracket: last?.bracket ?? "main",
      },
    ]);
    markEdited();
  }

  function remove(key: string) {
    setRows(rows.filter((row) => row.key !== key));
    markEdited();
  }

  return (
    <form {...formProps} className="rounded-lg border bg-card">
      {rows.length > 0 ? (
        <ul className="divide-y">
          {rows.map((row, index) => (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(0,1fr)_2.75rem] gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_14rem_10rem_2.75rem]"
            >
              <input type="hidden" name="prizeKey" value={row.key} />
              <Field name={`title.${row.key}`} label="Premio" error={errors[`title.${row.key}`]}>
                {(field) => (
                  <Input
                    {...field}
                    placeholder="Pareja campeona: trofeo y…"
                    maxLength={200}
                    autoFocus={row.key.startsWith("nuevo-") && row.title === ""}
                    value={row.title}
                    onChange={(event) => update(row.key, { title: event.target.value })}
                  />
                )}
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-7 lg:order-last"
                aria-label={`Quitar premio ${index + 1}`}
                onClick={() => remove(row.key)}
              >
                <Trash2 aria-hidden />
              </Button>
              <Field name={`categoryId.${row.key}`} label="Categoría" className="max-lg:col-span-2">
                {(field) => (
                  <Select
                    {...field}
                    value={row.categoryId}
                    onChange={(event) => update(row.key, { categoryId: event.target.value })}
                  >
                    <option value="">Todas</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field name={`bracket.${row.key}`} label="Cuadro" className="max-lg:col-span-2">
                {(field) => (
                  <Select
                    {...field}
                    value={row.bracket}
                    onChange={(event) => update(row.key, { bracket: event.target.value as Row["bracket"] })}
                  >
                    <option value="main">{BRACKET_LABEL.main}</option>
                    <option value="consolation">{BRACKET_LABEL.consolation}</option>
                    <option value="">Los dos</option>
                  </Select>
                )}
              </Field>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-5 text-muted-foreground">
          Sin premios. La web dirá que la organización todavía no los ha anunciado.
        </p>
      )}
      <div className="grid gap-5 border-t p-5">
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          disabled={rows.length >= MAX_PRIZES}
          onClick={add}
        >
          <Plus aria-hidden />
          Añadir premio
        </Button>
        <FormFooter label="Guardar premios" pending={pending} saved={saved} message={message} />
      </div>
    </form>
  );
}
