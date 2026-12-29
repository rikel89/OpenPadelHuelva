"use client";

import { useId, useState, useTransition } from "react";
import { useKeepFocus } from "@/components/form/use-keep-focus";
import { Button } from "@/components/ui/button";
import { changeRegistration, type RegistrationOperation } from "@/modules/registrations/admin-actions";

const CONFIRM: Partial<Record<RegistrationOperation, { question: string; yes: string }>> = {
  undoPayment: { question: "¿Anular el cobro?", yes: "Sí, anular" },
  cancel: { question: "¿Cancelar, liberar su plaza y avisar a la pareja por correo?", yes: "Sí, cancelar" },
};

/** Cobro y cancelación de una inscripción confirmada. Anular y cancelar piden confirmación. */
export function RegistrationActions({ id, pair, isPaid, isFree }: {
  id: string;
  pair: string;
  isPaid: boolean;
  isFree: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<RegistrationOperation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const questionId = useId();
  const box = useKeepFocus<HTMLDivElement>([confirming, isPaid, pending].join());

  function run(operation: RegistrationOperation) {
    setConfirming(null);
    setError(null);
    startTransition(async () => {
      const result = await changeRegistration(id, operation);
      if (result.status === "error") setError(result.message);
    });
  }

  const question = confirming && CONFIRM[confirming];
  return (
    <div ref={box} className="grid justify-items-start gap-2">
      {question ? (
        <>
          <p id={questionId} className="text-sm font-semibold">{question.question}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
              No
            </Button>
            <Button type="button" variant="secondary" autoFocus aria-describedby={questionId} onClick={() => run(confirming)}>
              {question.yes}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          {isPaid ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              aria-label={`Anular cobro de ${pair}`}
              onClick={() => setConfirming("undoPayment")}
            >
              Anular cobro
            </Button>
          ) : (
            <>
              {!isFree && (
                <Button
                  type="button"
                  disabled={pending}
                  aria-label={`Cobrar a ${pair}`}
                  onClick={() => run("pay")}
                >
                  {pending ? "Guardando…" : "Cobrar"}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                aria-label={`Cancelar la inscripción de ${pair}`}
                onClick={() => setConfirming("cancel")}
              >
                Cancelar
              </Button>
            </>
          )}
        </div>
      )}
      <p role="alert" className="max-w-60 text-sm font-medium text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
