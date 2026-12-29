"use client";

import { Field, FieldError } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { substitutePlayer } from "@/modules/registrations/admin-actions";

export function SubstitutionForm({
  registrationId,
  players,
  today,
}: {
  registrationId: string;
  players: { id: string; name: string }[];
  today: string;
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    substitutePlayer.bind(null, registrationId),
  );
  return (
    <form {...formProps} className="grid gap-6 rounded-lg border bg-card p-5 md:p-6">
      <fieldset aria-describedby={errors.out ? "out-error" : undefined}>
        <legend className="title text-2xl">¿Quién sale?</legend>
        {players.map(({ id, name }) => (
          <Label key={id} className="flex min-h-11 items-center gap-3">
            <input type="radio" name="out" value={id} required className="size-5 shrink-0 accent-blue" />
            {name}
          </Label>
        ))}
        <FieldError id="out-error">{errors.out}</FieldError>
      </fieldset>
      <fieldset>
        <legend className="title text-2xl">¿Quién entra?</legend>
        <p className="mt-1 text-sm text-muted-foreground">
          Si ya ha jugado algún torneo, usa su mismo correo para que conserve su historial.
        </p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <Field name="firstName" label="Nombre" error={errors.firstName}>
            {(field) => <Input {...field} autoComplete="off" maxLength={80} required />}
          </Field>
          <Field name="lastName" label="Apellidos" error={errors.lastName}>
            {(field) => <Input {...field} autoComplete="off" maxLength={120} required />}
          </Field>
          <Field name="email" label="Correo electrónico" error={errors.email}>
            {(field) => <Input {...field} type="email" autoComplete="off" required />}
          </Field>
          <Field name="phone" label="Teléfono móvil" error={errors.phone}>
            {(field) => <Input {...field} type="tel" autoComplete="off" required />}
          </Field>
          <Field name="birthDate" label="Fecha de nacimiento" error={errors.birthDate}>
            {(field) => <Input {...field} type="date" max={today} autoComplete="off" required />}
          </Field>
        </div>
      </fieldset>
      <div>
        <Label className="flex min-h-11 items-center gap-3 leading-relaxed">
          <input
            type="checkbox"
            name="agrees"
            required
            aria-describedby={errors.agrees ? "agrees-error" : undefined}
            className="size-5 shrink-0 accent-blue"
          />
          Quien entra está de acuerdo en jugar y en que demos sus datos, y acepta la normativa y la privacidad.
        </Label>
        <FieldError id="agrees-error">{errors.agrees}</FieldError>
      </div>
      <FormFooter label="Sustituir" pending={pending} saved={saved} message={message} />
    </form>
  );
}
