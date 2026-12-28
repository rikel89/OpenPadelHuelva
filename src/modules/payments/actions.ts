"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getPublicEnv } from "@/lib/env";
import { getStripe, paymentsEnabled } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRegistrationByToken } from "@/modules/registrations/queries";
import { formError, type FormState } from "@/modules/tournaments/form-state";
import { checkoutParams } from "./checkout";

const FAILED = formError("No se ha podido abrir el pago. No se te ha cobrado nada. Vuelve a intentarlo en unos minutos.");
const NOT_AVAILABLE = formError("Esta reserva ya no se puede pagar. Actualiza la página para ver cómo está.");

/** Lleva a la página de pago de Stripe. Repetirlo vuelve a la misma página, nunca abre un segundo cobro. */
export async function startPayment(token: string): Promise<FormState> {
  if (!paymentsEnabled()) return formError("El pago en línea no está activo.");
  if (!z.uuid().safeParse(token).success) return NOT_AVAILABLE;

  const supabase = createAdminClient();
  const [registration, started] = await Promise.all([
    getRegistrationByToken(token),
    supabase.rpc("start_stripe_payment", { p_token: token }).single(),
  ]);
  if (started.error || !registration) {
    revalidatePath("/", "layout");
    if (!registration || started.error?.message === "payment_not_available") return NOT_AVAILABLE;
    console.error("startPayment", started.error?.code, started.error?.message);
    return FAILED;
  }

  const payment = started.data;
  const returnUrl = new URL(`/inscripcion/${token}`, getPublicEnv().NEXT_PUBLIC_SITE_URL).toString();
  let destination: string | null = null;
  try {
    const { sessions } = getStripe().checkout;
    const session = payment.session_id
      ? await sessions.retrieve(payment.session_id)
      : await sessions.create(
          checkoutParams({
            paymentId: payment.payment_id,
            amountCents: payment.amount_cents,
            expiresAt: payment.expires_at,
            reference: registration.reference,
            tournament: registration.tournament.name,
            category: registration.category.name,
            returnUrl,
          }),
          // Dos pulsaciones a la vez reciben la misma página.
          { idempotencyKey: `checkout-${payment.payment_id}` },
        );

    if (!payment.session_id) {
      const { data, error } = await supabase
        .from("payments")
        .update({ stripe_checkout_session_id: session.id })
        .eq("id", payment.payment_id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      // Sin este dato, el aviso del cobro no encontraría la inscripción: no se envía a nadie a pagar.
      if (error) throw error;
      if (!data) {
        // La reserva se liberó mientras se abría la página de pago.
        await sessions.expire(session.id);
        revalidatePath("/", "layout");
        return NOT_AVAILABLE;
      }
    }
    if (session.status === "open") destination = session.url;
    else if (session.status === "complete") destination = `${returnUrl}?pago=enviado`;
    else return NOT_AVAILABLE;
  } catch (error) {
    console.error("startPayment", error instanceof Error ? error.message : error);
    return FAILED;
  }
  if (!destination) return FAILED;
  redirect(destination);
}
