/** Paso de pago. Aquí irá el botón que abre Stripe Checkout; confirma el webhook, no esta página. */
export function PaymentStep({ amount }: { amount: string }) {
  return (
    <section aria-labelledby="pago" className="rounded-lg border bg-card p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="pago" className="title text-3xl">
          Pago
        </h2>
        <p className="title text-3xl tabular-nums">{amount}</p>
      </div>
      <p className="mt-3 max-w-prose leading-relaxed">
        El pago en línea todavía no está activo, así que esta reserva no puede completarse aquí. No se te ha
        cobrado nada y la plaza se liberará sola al terminar el tiempo.
      </p>
    </section>
  );
}
