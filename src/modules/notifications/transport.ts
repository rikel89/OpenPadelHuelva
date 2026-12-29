import { z } from "zod";

export type OutgoingEmail = { id: string; to: string; subject: string; text: string; html: string };

/** `retry`: fallo pasajero. `stop`: no tiene sentido seguir con los demás por ahora. */
export type SendResult = { result: "sent" } | { result: "retry" | "failed"; error: string; stop?: boolean };

type Transport = { name: "local" | "resend"; send: (email: OutgoingEmail) => Promise<SendResult> };
type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = ["127.0.0.1", "localhost", "[::1]"];
const resendError = z.object({ name: z.string() });

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });

/** Qué hacer con cada rechazo de Resend (https://resend.com/docs/api-reference/errors). */
export function resendOutcome(status: number, name: string): SendResult {
  // Ya se aceptó antes un correo con este identificador: repetirlo sería enviarlo dos veces.
  if (name === "invalid_idempotent_request") return { result: "sent" };
  const error = `${status} ${name}`;
  // Clave o dominio mal configurados, o cupo agotado: a los demás les pasaría lo mismo.
  if ([401, 403].includes(status) || name.endsWith("_quota_exceeded")) return { result: "retry", error, stop: true };
  if (status === 409 || status === 429 || status >= 500) return { result: "retry", error };
  return { result: "failed", error };
}

/**
 * Por dónde salen los correos. Con Supabase en el propio ordenador van siempre a su buzón de pruebas,
 * aunque haya clave de Resend: los datos de prueba no deben llegar a nadie. Null si falta configurarlo.
 */
export function getTransport(env: Env = process.env): Transport | null {
  const { hostname } = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (LOCAL_HOSTS.includes(hostname)) {
    return {
      name: "local",
      send: async ({ to, subject, text, html }) => {
        const response = await post(`http://${hostname}:54324/api/v1/send`, {
          From: { Name: "Open Pádel Huelva", Email: "avisos@openpadel.test" },
          To: [{ Email: to }],
          Subject: subject,
          Text: text,
          HTML: html,
        });
        return response.ok ? { result: "sent" } : { result: "retry", error: `${response.status} buzón local` };
      },
    };
  }

  const { RESEND_API_KEY: key, EMAIL_FROM: from, EMAIL_REPLY_TO: replyTo } = env;
  if (!key || !from) return null;
  return {
    name: "resend",
    send: async ({ id, to, subject, text, html }) => {
      const response = await post(
        "https://api.resend.com/emails",
        { from, to: [to], subject, text, html, ...(replyTo && { reply_to: replyTo }) },
        { Authorization: `Bearer ${key}`, "Idempotency-Key": id },
      );
      if (response.ok) return { result: "sent" };
      const body = resendError.safeParse(await response.json().catch(() => null));
      return resendOutcome(response.status, body.success ? body.data.name : "sin_detalle");
    },
  };
}
