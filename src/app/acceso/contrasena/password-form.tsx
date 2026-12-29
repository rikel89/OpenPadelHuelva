"use client";

import Link from "next/link";
import { Field } from "@/components/form/field";
import { useFormAction } from "@/components/form/use-form-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { savePassword } from "@/modules/auth/actions";

export function PasswordForm({ email, destination }: { email: string; destination: string }) {
  const { formProps, pending, saved, message, errors } = useFormAction(savePassword);

  if (saved) {
    return (
      <div role="status" className="mt-6 rounded-lg bg-card p-6 text-foreground">
        <h2 className="title text-3xl">Contraseña guardada</h2>
        <p className="mt-3 leading-relaxed">
          Desde ahora entras con <strong className="break-all">{email}</strong> y tu contraseña.
        </p>
        <Button asChild size="lg" className="mt-5 w-full">
          <Link href={destination}>Continuar</Link>
        </Button>
      </div>
    );
  }

  return (
    <form {...formProps} className="mt-6 grid gap-5 rounded-lg bg-card p-6 text-foreground">
      <p className="leading-relaxed text-muted-foreground">
        Es para la cuenta <strong className="break-all text-foreground">{email}</strong>.
      </p>
      {/* Para que el gestor de contraseñas sepa a qué cuenta corresponde. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field name="password" label="Contraseña nueva" hint="Al menos 8 caracteres, con letras y números." error={errors.password}>
        {(props) => <Input {...props} type="password" autoComplete="new-password" required />}
      </Field>
      <Field name="confirm" label="Repite la contraseña" error={errors.confirm}>
        {(props) => <Input {...props} type="password" autoComplete="new-password" required />}
      </Field>
      {message && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Guardando…" : "Guardar contraseña"}
      </Button>
      <p className="text-sm">
        <Link href={destination} className="text-blue underline underline-offset-4">
          Ahora no
        </Link>
      </p>
    </form>
  );
}
