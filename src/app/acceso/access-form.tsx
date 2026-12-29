"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestAccess, type AccessState } from "@/modules/auth/actions";

export function AccessForm({ next, linkFailed }: { next: string; linkFailed: boolean }) {
  const [state, action, pending] = useActionState<AccessState, FormData>(requestAccess, {
    status: "idle",
  });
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
          Hemos enviado un enlace de acceso a <strong className="break-all">{state.email}</strong>.
          Caduca en una hora. Si no lo ves, mira en la carpeta de correo no deseado.
        </p>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="mt-6 rounded-lg bg-card p-6 text-foreground">
      <p className="mb-5 leading-relaxed text-muted-foreground">
        Te enviamos un enlace seguro. Usa el correo con el que te inscribiste.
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
        defaultValue={state.status === "error" ? state.email : ""}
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
        ¿Es tu primera vez? Tu cuenta se crea al inscribirte.{" "}
        <Link href="/torneos" className="text-blue underline underline-offset-4">
          Ver torneos
        </Link>
      </p>
    </form>
  );
}
