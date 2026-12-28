import type Stripe from "stripe";

/** Bizum se añade aquí ("bizum") cuando Stripe lo apruebe para la cuenta de la empresa. */
const PAYMENT_METHODS: Stripe.Checkout.SessionCreateParams.AllowedPaymentMethodType[] = ["card"];

export type CheckoutInput = {
  paymentId: string;
  amountCents: number;
  /** Instante en que Stripe deja de admitir el pago. La plaza se guarda un poco más. */
  expiresAt: string;
  reference: string;
  tournament: string;
  category: string;
  /** Página de la reserva, a la que se vuelve tanto si se paga como si no. */
  returnUrl: string;
};

/** Página de pago de Stripe. El importe sale siempre de la inscripción guardada, nunca del navegador. */
export function checkoutParams(input: CheckoutInput): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    allowed_payment_method_types: PAYMENT_METHODS,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: input.amountCents,
          product_data: {
            name: `Inscripción de pareja: ${input.tournament}`,
            description: `${input.category}. Referencia ${input.reference}`,
          },
        },
      },
    ],
    // Se cobra en euros aunque la tarjeta sea de otro país: el aviso debe traer el importe exacto.
    adaptive_pricing: { enabled: false },
    locale: "es",
    submit_type: "book",
    client_reference_id: input.reference,
    // Aparece junto al cobro en el panel de Stripe. Sin datos personales.
    payment_intent_data: {
      description: `Inscripción ${input.reference}`,
      metadata: { payment_id: input.paymentId, reference: input.reference },
    },
    expires_at: Math.floor(new Date(input.expiresAt).getTime() / 1000),
    success_url: `${input.returnUrl}?pago=enviado`,
    cancel_url: input.returnUrl,
  };
}
