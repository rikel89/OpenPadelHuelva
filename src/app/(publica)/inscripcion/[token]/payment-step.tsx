"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { startPayment } from "@/modules/payments/actions";
import type { FormState } from "@/modules/tournaments/form-state";

type Props = { token: string; amount: string; enabled: boolean; testMode: boolean };

/** Paso de pago. Abre Stripe Checkout; la inscripción la confirma el webhook, no esta página. */
export function PaymentStep({ token, amount, enabled, testMode }: Props) {
  const [state, action, pending] = useActionState<FormState>(() => startPayment(token), { status: "idle" });
  return (
    <section aria-labelledby="pago" className="rounded-lg border bg-card p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="pago" className="title text-3xl">
          Pago
        </h2>
        <p className="title text-3xl tabular-nums">{amount}</p>
      </div>
      {enabled ? (
        <form action={action}>
          <p className="mt-3 max-w-prose leading-relaxed">
            Un solo pago con tarjeta por la pareja. Se hace en la página segura de Stripe y al terminar vuelves
            aquí.
          </p>
          {testMode && (
            <p className="mt-4 rounded-lg bg-accent p-4 text-sm text-accent-foreground">
              <strong>Modo de prueba:</strong> no se cobra dinero real. Usa la tarjeta 4242 4242 4242 4242, con
              cualquier fecha futura y cualquier CVC.
            </p>
          )}
          <Button type="submit" size="lg" className="mt-5 w-full sm:w-fit" disabled={pending}>
            {pending ? "Abriendo el pago…" : `Pagar ${amount}`}
          </Button>
          <p role="alert" className="mt-3 text-sm font-medium text-destructive empty:hidden">
            {state.status === "error" && state.message}
          </p>
        </form>
      ) : (
        <p className="mt-3 max-w-prose leading-relaxed">
          El pago en línea todavía no está activo, así que esta reserva no puede completarse aquí. No se te ha
          cobrado nada y la plaza se liberará sola al terminar el tiempo.
        </p>
      )}
    </section>
  );
}
