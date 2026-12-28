import "server-only";
import Stripe from "stripe";

/** Sin las dos claves no se cobra: con solo la primera, el pago entraría y nada lo confirmaría. */
export function paymentsEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
}

/** Con una clave de prueba no se mueve dinero real, y la página lo avisa. */
export function isStripeTestMode(): boolean {
  return /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "");
}

let client: Stripe | undefined;

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Falta la variable de entorno STRIPE_SECRET_KEY. Revisa .env.example.");
  // La versión de la API es la que fija el paquete: cambia solo al actualizarlo.
  return (client ??= new Stripe(key, { maxNetworkRetries: 2, timeout: 15_000 }));
}
