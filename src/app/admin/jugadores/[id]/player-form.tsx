"use client";

import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Input } from "@/components/ui/input";
import { savePlayer } from "@/modules/players/admin-actions";
import type { PlayerInput } from "@/modules/players/schema";

export function PlayerForm({ id, player }: { id: string; player: PlayerInput }) {
  const { formProps, errors, message, pending, saved } = useFormAction(savePlayer.bind(null, id));
  return (
    <form {...formProps} className="grid gap-6 rounded-lg border bg-card p-5 md:p-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field name="firstName" label="Nombre" error={errors.firstName}>
          {(field) => <Input {...field} defaultValue={player.firstName} maxLength={80} required />}
        </Field>
        <Field name="lastName" label="Apellidos" error={errors.lastName}>
          {(field) => <Input {...field} defaultValue={player.lastName} maxLength={120} required />}
        </Field>
        <Field name="phone" label="Teléfono" error={errors.phone}>
          {(field) => <Input {...field} type="tel" defaultValue={player.phone} required />}
        </Field>
        <Field name="birthDate" label="Fecha de nacimiento" error={errors.birthDate}>
          {(field) => <Input {...field} type="date" defaultValue={player.birthDate} required />}
        </Field>
        <Field
          name="email"
          label="Correo"
          hint="Con él entra en su área y recibe los avisos. Si lo cambias, con el anterior deja de ver sus datos."
          error={errors.email}
          className="sm:col-span-2"
        >
          {(field) => <Input {...field} type="email" defaultValue={player.email} required />}
        </Field>
      </div>
      <FormFooter label="Guardar datos" pending={pending} saved={saved} message={message} />
    </form>
  );
}
