import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

const { POST } = await import("./route");

const SECRET = "whsec_prueba";
const paid = {
  id: "evt_1",
  object: "event",
  type: "checkout.session.completed",
  data: {
    object: { id: "cs_1", payment_status: "paid", payment_intent: "pi_1", amount_total: 4000, currency: "eur" },
  },
};
const stripe = new Stripe("clave_de_prueba");
const send = (event: object, { secret = SECRET, body = JSON.stringify(event) } = {}) =>
  POST(
    new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body,
      headers: {
        "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload: JSON.stringify(event), secret }),
      },
    }),
  );

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "clave_de_prueba");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockReset().mockResolvedValue({ data: "confirmed", error: null });
});

describe("webhook de Stripe", () => {
  it("aplica un aviso con firma válida", async () => {
    const response = await send(paid);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: "confirmed" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith(
      "apply_stripe_checkout_event",
      expect.objectContaining({ p_event_id: "evt_1", p_session_id: "cs_1", p_paid: true, p_amount_cents: 4000 }),
    );
  });

  it("rechaza una firma falsa, un contenido alterado o la falta de firma", async () => {
    const forged = await send(paid, { secret: "whsec_otra" });
    const altered = await send(paid, { body: JSON.stringify({ ...paid, id: "evt_2" }) });
    const unsigned = await POST(new Request("http://localhost/", { method: "POST", body: JSON.stringify(paid) }));
    expect([forged.status, altered.status, unsigned.status]).toEqual([400, 400, 400]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("pide a Stripe que repita el aviso si la base de datos falla", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "amount_mismatch" } });
    expect((await send(paid)).status).toBe(500);
  });

  it("acepta sin hacer nada los avisos que no interesan, y ninguno sin configurar", async () => {
    expect((await send({ ...paid, type: "charge.updated" })).status).toBe(200);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect((await send(paid)).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
  });
});
