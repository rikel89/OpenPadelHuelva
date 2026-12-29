"use client";

import { useState } from "react";
import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Input } from "@/components/ui/input";
import { duplicateTournament } from "@/modules/tournaments/actions";
import { shiftDates, type TournamentDates } from "@/modules/tournaments/shift-dates";

export function DuplicateForm({ id, name, dates }: { id: string; name: string; dates: TournamentDates }) {
  const { formProps, errors, message, pending, saved } = useFormAction(duplicateTournament.bind(null, id));
  const [startsOn, setStartsOn] = useState("");
  // Lo que se escribe a mano manda sobre lo que se propone a partir del primer día.
  const [edited, setEdited] = useState<Partial<TournamentDates>>({});
  const values = { ...shiftDates(dates, startsOn), ...edited };
  const dateField = (field: "endsOn" | "opensAt" | "closesAt") => ({
    value: values[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      setEdited({ ...edited, [field]: event.target.value }),
  });

  return (
    <form {...formProps} className="grid gap-6 rounded-lg border bg-card p-5 md:p-6">
      <Field name="name" label="Nombre del torneo nuevo" error={errors.name}>
        {(field) => <Input {...field} defaultValue={name} maxLength={120} required />}
      </Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field
          name="startsOn"
          label="Primer día"
          hint="Al elegirlo se proponen las demás fechas."
          error={errors.startsOn}
        >
          {(field) => (
            <Input
              {...field}
              type="date"
              required
              value={startsOn}
              onChange={(event) => setStartsOn(event.target.value)}
            />
          )}
        </Field>
        <Field name="endsOn" label="Último día" error={errors.endsOn}>
          {(field) => <Input {...field} type="date" required {...dateField("endsOn")} />}
        </Field>
        <Field
          name="opensAt"
          label="Apertura de inscripciones"
          hint="Hora de Huelva. Puedes dejarlo vacío por ahora."
          error={errors.opensAt}
        >
          {(field) => <Input {...field} type="datetime-local" {...dateField("opensAt")} />}
        </Field>
        <Field name="closesAt" label="Cierre de inscripciones" error={errors.closesAt}>
          {(field) => <Input {...field} type="datetime-local" {...dateField("closesAt")} />}
        </Field>
      </div>
      <FormFooter label="Crear borrador" pending={pending} saved={saved} message={message} />
    </form>
  );
}
