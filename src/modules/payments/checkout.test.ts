import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { checkoutParams } from "./checkout";
import { checkoutOutcome } from "./events";

describe("checkoutParams", () => {
  const params = checkoutParams({
    paymentId: "pago-1",
    amountCents: 3550,
    expiresAt: "2027-01-10T12:00:00+00:00",
    reference: "OPT-1",
    tournament: "Torneo de Enero",
    category: "Quinta masculina",
    returnUrl: "https://ejemplo.invalid/inscripcion/t",
  });

  it("cobra una vez el importe en euros, solo con tarjeta", () => {
    expect(params.line_items).toMatchObject([
      { quantity: 1, price_data: { currency: "eur", unit_amount: 3550 } },
    ]);
    expect(params.allowed_payment_method_types).toEqual(["card"]);
    expect(params.adaptive_pricing).toEqual({ enabled: false });
  });

  it("caduca cuando dice la base de datos y vuelve a la reserva", () => {
    expect(params.expires_at).toBe(Date.UTC(2027, 0, 10, 12) / 1000);
    expect(params.success_url).toBe("https://ejemplo.invalid/inscripcion/t?pago=enviado");
    expect(params.cancel_url).toBe("https://ejemplo.invalid/inscripcion/t");
  });
});

describe("checkoutOutcome", () => {
  const event = (type: string, session: object) =>
    ({ type, data: { object: { id: "cs_1", amount_total: 4000, currency: "eur", payment_intent: "pi_1", ...session } } }) as Stripe.Event;

  it("solo da por cobrada una sesión pagada", () => {
    expect(checkoutOutcome(event("checkout.session.completed", { payment_status: "paid" }))).toEqual({
      sessionId: "cs_1",
      paid: true,
      paymentIntentId: "pi_1",
      amountCents: 4000,
      currency: "eur",
    });
    expect(checkoutOutcome(event("checkout.session.completed", { payment_status: "unpaid" }))).toBeNull();
  });

  it("cierra la que caduca o falla, e ignora el resto", () => {
    for (const type of ["checkout.session.expired", "checkout.session.async_payment_failed"]) {
      expect(checkoutOutcome(event(type, { payment_status: "unpaid" }))).toMatchObject({ paid: false });
    }
    expect(checkoutOutcome(event("payment_intent.succeeded", {}))).toBeNull();
  });
});
