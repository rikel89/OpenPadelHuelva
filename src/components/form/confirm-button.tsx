"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/tournaments/form-state";

/** Botón que pregunta antes de hacer algo que no se puede deshacer. */
export function ConfirmButton({
  label,
  question,
  action,
}: {
  label: string;
  question: string;
  action: () => Promise<FormState>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function run() {
    setConfirming(false);
    setError(undefined);
    startTransition(async () => {
      const result = await action();
      if (result.status === "error") setError(result.message);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {confirming ? (
        <>
          <p className="max-w-prose">{question}</p>
          <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
            No
          </Button>
          <Button type="button" variant="secondary" autoFocus onClick={run}>
            Sí, {label.toLowerCase()}
          </Button>
        </>
      ) : (
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirming(true)}>
          {label}
        </Button>
      )}
      <p role="status" className="font-medium text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
