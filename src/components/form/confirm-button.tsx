"use client";

import { useId, useState, useTransition } from "react";
import { useKeepFocus } from "@/components/form/use-keep-focus";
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

  const questionId = useId();
  const box = useKeepFocus<HTMLDivElement>([confirming, pending].join());

  function run() {
    setConfirming(false);
    setError(undefined);
    startTransition(async () => {
      const result = await action();
      if (result.status === "error") setError(result.message);
    });
  }

  return (
    <div ref={box} className="flex flex-wrap items-center gap-3 text-sm">
      {confirming ? (
        <>
          <p id={questionId} className="max-w-prose">{question}</p>
          <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
            No
          </Button>
          <Button type="button" variant="secondary" autoFocus aria-describedby={questionId} onClick={run}>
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
