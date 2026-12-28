import type Stripe from "stripe";

export type CheckoutOutcome = {
  sessionId: string;
  paid: boolean;
  paymentIntentId: string | null;
  amountCents: number | null;
  currency: string | null;
};

/** Qué significa un aviso de Stripe para una inscripción, o `null` si no cambia nada. */
export function checkoutOutcome(event: Stripe.Event): CheckoutOutcome | null {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      // Terminar el formulario no basta: hay métodos que cobran después y avisan aparte.
      return event.data.object.payment_status === "paid" ? outcome(event.data.object, true) : null;
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      return outcome(event.data.object, false);
    default:
      return null;
  }
}

function outcome(session: Stripe.Checkout.Session, paid: boolean): CheckoutOutcome {
  const intent = session.payment_intent;
  return {
    sessionId: session.id,
    paid,
    paymentIntentId: typeof intent === "string" ? intent : (intent?.id ?? null),
    amountCents: session.amount_total,
    currency: session.currency,
  };
}
