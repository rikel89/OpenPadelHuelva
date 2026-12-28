import "server-only";
import { getStripe } from "@/lib/stripe";

/** Anula una página de pago abierta. Devuelve `false` si ya se pagó o se está cobrando. */
export async function closeCheckout(sessionId: string): Promise<boolean> {
  const { sessions } = getStripe().checkout;
  // Se consulta antes porque Stripe rechaza anular una página ya caducada o completada.
  const { status } = await sessions.retrieve(sessionId);
  if (status === "open") return (await sessions.expire(sessionId)).status === "expired";
  return status === "expired";
}
