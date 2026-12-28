"use client";

import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Input } from "@/components/ui/input";
import { saveScheduleRules } from "@/modules/competition/schedule-actions";

export function SettingsForm({
  tournamentId,
  minutes,
  rest,
}: {
  tournamentId: string;
  minutes?: number;
  rest?: number;
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(saveScheduleRules.bind(null, tournamentId));
  return (
    <form {...formProps} className="grid gap-5 border-t p-5 sm:grid-cols-2">
      <Field
        name="matchMinutes"
        label="Duración de cada partido, en minutos"
        hint="El tiempo que se reserva la pista."
        error={errors.matchMinutes}
      >
        {(field) => <Input {...field} inputMode="numeric" maxLength={3} defaultValue={minutes} required />}
      </Field>
      <Field
        name="restMinutes"
        label="Descanso mínimo entre partidos, en minutos"
        hint="Si lo dejas vacío, no se avisa del descanso."
        error={errors.restMinutes}
      >
        {(field) => <Input {...field} inputMode="numeric" maxLength={3} defaultValue={rest} />}
      </Field>
      <div className="sm:col-span-2">
        <FormFooter label="Guardar tiempos" pending={pending} saved={saved} message={message} />
      </div>
    </form>
  );
}
