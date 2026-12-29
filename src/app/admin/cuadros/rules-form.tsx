"use client";

import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Select } from "@/components/ui/select";
import { saveCompetitionRules } from "@/modules/competition/actions";
import { FORMATS, OTHER_FORMAT_LABEL, type Format } from "@/modules/competition/rules-form";

type Choice = "" | "yes" | "no";

export function RulesForm({
  tournamentId,
  values,
  defaults,
}: {
  tournamentId: string;
  values: { consolation: Choice; byes: Choice; scoring: Format | "" };
  /** Lo que se aplica si no se elige nada en este torneo. */
  defaults: { consolation: string; byes: string; scoring: string };
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    saveCompetitionRules.bind(null, tournamentId),
  );
  return (
    <form {...formProps} className="grid gap-5 border-t p-5">
      <Field name="consolation" label="Cuadro de consolación" error={errors.consolation}>
        {(field) => (
          <Select {...field} defaultValue={values.consolation}>
            <option value="">{defaults.consolation}</option>
            <option value="yes">Sí</option>
            <option value="no">No</option>
          </Select>
        )}
      </Field>
      <Field
        name="byes"
        label="Quien pasa sin jugar y pierde su primer partido, ¿va a consolación?"
        hint="Solo influye si no hay 8 o 16 parejas."
        error={errors.byes}
      >
        {(field) => (
          <Select {...field} defaultValue={values.byes}>
            <option value="">{defaults.byes}</option>
            <option value="yes">Sí</option>
            <option value="no">No</option>
          </Select>
        )}
      </Field>
      <Field
        name="scoring"
        label="Formato de los partidos"
        hint="Sirve para detectar marcadores imposibles. Con otro formato solo se comprueba quién gana más sets."
        error={errors.scoring}
      >
        {(field) => (
          <Select {...field} defaultValue={values.scoring}>
            <option value="">{defaults.scoring}</option>
            {Object.entries(FORMATS).map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
            <option value="other">{OTHER_FORMAT_LABEL}</option>
          </Select>
        )}
      </Field>
      <FormFooter label="Guardar reglas" pending={pending} saved={saved} message={message} />
    </form>
  );
}
