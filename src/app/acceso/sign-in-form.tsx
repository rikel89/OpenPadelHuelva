"use client";

import Link from "next/link";
import { Field } from "@/components/form/field";
import { useFormAction } from "@/components/form/use-form-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn } from "@/modules/auth/actions";
import { withNext } from "@/modules/auth/safe-next";

const link = "text-blue underline underline-offset-4";

export function SignInForm({ next }: { next: string }) {
  const { formProps, pending, message, errors } = useFormAction(signIn);
  const linkPath = withNext("/acceso/enlace", next);
  return (
    <form {...formProps} className="mt-6 grid gap-5 rounded-lg bg-card p-6 text-foreground">
      <input type="hidden" name="next" value={next} />
      <Field name="email" label="Correo electrónico" error={errors.email}>
        {(props) => <Input {...props} type="email" autoComplete="username" inputMode="email" required />}
      </Field>
      <Field name="password" label="Contraseña" error={errors.password}>
        {(props) => <Input {...props} type="password" autoComplete="current-password" required />}
      </Field>
      {message && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </Button>
      <div className="grid gap-3 text-sm text-muted-foreground">
        <p>
          ¿Es tu primera vez o la has olvidado?{" "}
          <Link href={linkPath} className={link}>
            Crear contraseña
          </Link>
        </p>
        <p>
          Para inscribirte en un torneo no necesitas cuenta.{" "}
          <Link href="/torneos" className={link}>
            Ver torneos
          </Link>
        </p>
      </div>
    </form>
  );
}
