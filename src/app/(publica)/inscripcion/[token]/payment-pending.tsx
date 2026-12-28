"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const CHECK_EVERY_MS = 2_500;
const MAX_CHECKS = 24;

/** Al volver de Stripe, espera a que llegue la confirmación. Esta página nunca confirma por sí misma. */
export function PaymentPending({ token }: { token: string }) {
  const router = useRouter();
  const [checks, setChecks] = useState(0);
  const waiting = checks < MAX_CHECKS;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      router.refresh();
      setChecks((n) => n + 1);
    }, CHECK_EVERY_MS);
    return () => clearTimeout(timer);
  }, [checks, waiting, router]);

  return (
    <section role="status" className="rounded-lg border bg-card p-5 md:p-6">
      <h2 className="title text-3xl">{waiting ? "Comprobando el pago" : "El pago está tardando"}</h2>
      <p className="mt-3 max-w-prose leading-relaxed">
        {waiting
          ? "Suele tardar unos segundos. Esta página se actualiza sola en cuanto se confirme."
          : "Si has pagado, la inscripción se confirmará en cuanto Stripe nos avise. Vuelve a abrir esta página dentro de un rato y no pagues otra vez."}
      </p>
      <Link href={`/inscripcion/${token}`} className="mt-4 inline-block font-semibold text-blue underline">
        No he llegado a pagar
      </Link>
    </section>
  );
}
