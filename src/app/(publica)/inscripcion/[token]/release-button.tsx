"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { releasePlace } from "@/modules/registrations/actions";
import type { FormState } from "@/modules/tournaments/form-state";

export function ReleaseButton({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState>(() => releasePlace(token), { status: "idle" });
  return (
    <form action={action}>
      <p className="text-sm text-muted-foreground">
        ¿Te has equivocado en algún dato? Libera la plaza y vuelve a rellenar el formulario.
      </p>
      <Button type="submit" variant="outline" className="mt-3" disabled={pending}>
        {pending ? "Liberando…" : "Liberar la plaza"}
      </Button>
      <p role="alert" className="mt-3 text-sm font-medium text-destructive empty:hidden">
        {state.status === "error" && state.message}
      </p>
    </form>
  );
}
