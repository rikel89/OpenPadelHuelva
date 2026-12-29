import { afterEach, expect, it, vi } from "vitest";
import { getTransport, resendOutcome } from "./transport";

const email = { id: "id-1", to: "jugador@example.com", subject: "Hola", text: "Hola", html: "<p>Hola</p>" };
const resend = { RESEND_API_KEY: "re_prueba", EMAIL_FROM: "Avisos <avisos@ejemplo.es>" };
const cloud = { NEXT_PUBLIC_SUPABASE_URL: "https://ejemplo.supabase.co" };

afterEach(() => vi.unstubAllGlobals());

it("con Supabase local nunca sale un correo real, aunque haya clave de Resend", async () => {
  const fetch = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  for (const host of ["127.0.0.1", "localhost"]) {
    const transport = getTransport({ NEXT_PUBLIC_SUPABASE_URL: `http://${host}:54321`, ...resend })!;
    expect(transport.name).toBe("local");
    await transport.send(email);
    expect(fetch).toHaveBeenLastCalledWith(`http://${host}:54324/api/v1/send`, expect.anything());
  }
});

it("sin clave o sin remitente no hay envío", () => {
  expect(getTransport(cloud)).toBeNull();
  expect(getTransport({ ...cloud, RESEND_API_KEY: "re_prueba" })).toBeNull();
});

it("identifica cada envío en Resend y lee el motivo de un rechazo", async () => {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json({ name: "daily_quota_exceeded" }, { status: 429 }),
  );
  vi.stubGlobal("fetch", fetch);
  const transport = getTransport({ ...cloud, ...resend, EMAIL_REPLY_TO: "hola@ejemplo.es" })!;
  expect(await transport.send(email)).toEqual({ result: "retry", error: "429 daily_quota_exceeded", stop: true });
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("https://api.resend.com/emails");
  expect(init.headers).toMatchObject({ "Idempotency-Key": "id-1", Authorization: "Bearer re_prueba" });
  expect(JSON.parse(String(init.body))).toMatchObject({ to: [email.to], reply_to: "hola@ejemplo.es" });
});

it("solo reintenta lo que puede arreglarse, y no repite lo ya aceptado", () => {
  expect(resendOutcome(422, "missing_required_field").result).toBe("failed");
  expect(resendOutcome(500, "application_error")).toEqual({ result: "retry", error: "500 application_error" });
  expect(resendOutcome(403, "validation_error")).toMatchObject({ result: "retry", stop: true });
  expect(resendOutcome(409, "concurrent_idempotent_requests").result).toBe("retry");
  expect(resendOutcome(409, "invalid_idempotent_request").result).toBe("sent");
});
