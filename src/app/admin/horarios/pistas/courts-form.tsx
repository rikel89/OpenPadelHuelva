"use client";

import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveCourts } from "@/modules/competition/schedule-actions";
import { MAX_COURTS } from "@/modules/competition/schedule-form";

type Court = { id: string; name: string; is_active: boolean };
type Row = { key: string; name: string; isActive: boolean };

const toRows = (courts: Court[]): Row[] =>
  courts.map((court) => ({ key: court.id, name: court.name, isActive: court.is_active }));

export function CourtsForm({ clubId, courts }: { clubId: string; courts: Court[] }) {
  const { formProps, errors, markEdited, message, pending, saved } = useFormAction(saveCourts.bind(null, clubId));
  const [rows, setRows] = useState(() => toRows(courts));
  const added = useRef(0);
  // Al guardar, las pistas nuevas reciben su identificador: sin él, volver a guardar las duplicaría.
  const [loaded, setLoaded] = useState(courts);
  if (saved && loaded !== courts) {
    setLoaded(courts);
    setRows(toRows(courts));
  }
  const update = (key: string, changes: Partial<Row>) =>
    setRows(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));

  function add() {
    added.current += 1;
    const names = new Set(rows.map(({ name }) => name.trim().toLowerCase()));
    let number = rows.length + 1;
    while (names.has(`pista ${number}`)) number += 1;
    setRows([...rows, { key: `nueva-${added.current}`, name: `Pista ${number}`, isActive: true }]);
    markEdited();
  }

  return (
    <form {...formProps} className="rounded-lg border bg-card">
      {rows.length > 0 ? (
        <ul className="divide-y">
          {rows.map((row, index) => (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-x-4 gap-y-2 p-5 sm:grid-cols-[minmax(0,1fr)_auto_2.75rem]"
            >
              <input type="hidden" name="courtKey" value={row.key} />
              <Field name={`name.${row.key}`} label={`Nombre de la pista ${index + 1}`} error={errors[`name.${row.key}`]}>
                {(field) => (
                  <Input
                    {...field}
                    maxLength={40}
                    value={row.name}
                    onChange={(event) => update(row.key, { name: event.target.value })}
                  />
                )}
              </Field>
              <Label className="flex min-h-11 items-center gap-3 max-sm:order-last max-sm:col-span-2 sm:mt-7">
                <input
                  type="checkbox"
                  name={`isActive.${row.key}`}
                  className="size-5 shrink-0 accent-blue"
                  checked={row.isActive}
                  onChange={(event) => update(row.key, { isActive: event.target.checked })}
                />
                Disponible
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-7"
                aria-label={`Quitar ${row.name || `pista ${index + 1}`}`}
                onClick={() => {
                  setRows(rows.filter(({ key }) => key !== row.key));
                  markEdited();
                }}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-5 text-muted-foreground">Esta sede todavía no tiene pistas.</p>
      )}
      <div className="grid gap-5 border-t p-5">
        <Button type="button" variant="outline" className="w-fit" disabled={rows.length >= MAX_COURTS} onClick={add}>
          <Plus aria-hidden />
          Añadir pista
        </Button>
        <FormFooter label="Guardar pistas" pending={pending} saved={saved} message={message} />
      </div>
    </form>
  );
}
