import { revalidatePath } from "next/cache";
import type Stripe from "stripe";
import { getStripe, paymentsEnabled } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkoutOutcome } from "@/modules/payments/events";

/** Avisos de Stripe. Es el único sitio que confirma una inscripción de pago. */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!paymentsEnabled() || !secret) return new Response("Pagos sin configurar", { status: 503 });

  let event: Stripe.Event;
  try {
    // La firma se calcula sobre el texto recibido, sin interpretar.
    event = await getStripe().webhooks.constructEventAsync(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      secret,
    );
  } catch {
    return new Response("Firma no válida", { status: 400 });
  }

  const outcome = checkoutOutcome(event);
  if (!outcome) return Response.json({ result: "ignored" });

  const { data, error } = await createAdminClient().rpc("apply_stripe_checkout_event", {
    p_event_id: event.id,
    p_event_type: event.type,
    p_session_id: outcome.sessionId,
    p_paid: outcome.paid,
    // Los tipos generados no reflejan que la función admite nulos; con un importe nulo no confirma.
    p_payment_intent_id: outcome.paymentIntentId as string,
    p_amount_cents: outcome.amountCents as number,
    p_currency: outcome.currency as string,
  });
  if (error) {
    // Con un 500, Stripe vuelve a enviar el aviso más tarde.
    console.error("stripe webhook", event.id, event.type, error.code, error.message);
    return new Response("No se ha podido procesar", { status: 500 });
  }
  if (data === "paid_without_place") {
    console.error("stripe webhook", event.id, "pago recibido sin plaza disponible", outcome.sessionId);
  }
  revalidatePath("/", "layout");
  return Response.json({ result: data });
}
