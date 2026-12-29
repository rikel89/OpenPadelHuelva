"use client";

import { startTransition, useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordLink, type LinkState } from "@/modules/auth/actions";
import { withNext } from "@/modules/auth/safe-next";

export function LinkForm({ next, linkFailed }: { next: string; linkFailed: boolean }) {
  const [state, action, pending] = useActionState<LinkState, FormData>(requestPasswordLink, { status: "idle" });
  const error =
    state.status === "error"
      ? state.message
      : state.status === "idle" && linkFailed
        ? "Ese enlace ha caducado o ya se ha usado. Pide uno nuevo."
        : null;

  if (state.status === "sent") {
    return (
      <div role="status" className="mt-6 rounded-lg bg-card p-6 text-foreground">
        <h2 className="title text-3xl">Revisa tu correo</h2>
        <p className="mt-3 leading-relaxed">
          Hemos enviado un enlace a <strong className="break-all">{state.email}</strong> para que elijas tu
          contraseña. Caduca en una hora. Si no lo ves, mira en la carpeta de correo no deseado.
        </p>
      </div>
    );
  }

  return (
    <form
      action={action}
      // Sin esto, React vaciaría el correo escrito al fallar.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      noValidate
      className="mt-6 rounded-lg bg-card p-6 text-foreground"
    >
      <p className="mb-5 leading-relaxed text-muted-foreground">
        Te enviamos un enlace para elegirla, sea tu primera vez o la hayas olvidado. Si estás inscrito en un torneo,
        usa el correo de la inscripción.
      </p>
      <input type="hidden" name="next" value={next} />
      <Label htmlFor="email">Correo electrónico</Label>
      <Input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        className="mt-2"
        aria-invalid={state.status === "error" || undefined}
        aria-describedby={error ? "email-error" : undefined}
      />
      {error && (
        <p id="email-error" role="alert" className="mt-2 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="mt-5 w-full" disabled={pending}>
        {pending ? "Enviando enlace…" : "Enviar enlace"}
      </Button>
      <p className="mt-5 text-sm text-muted-foreground">
        ¿Ya tienes contraseña?{" "}
        <Link href={withNext("/acceso", next)} className="text-blue underline underline-offset-4">
          Entrar
        </Link>
      </p>
    </form>
  );
}
