import "server-only";
import { after } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { contactPhones } from "./contact";
import { renderEmail } from "./message";
import { getTransport, type SendResult } from "./transport";

/** Deja margen para que el servidor no corte un envío a medias. Lo que falte sale en el siguiente. */
const MAX_MS = 50_000;

/** Envía lo que haya en la cola, de uno en uno. Se puede llamar a la vez desde varios sitios. */
export async function dispatchEmails(): Promise<number> {
  const transport = getTransport();
  if (!transport) {
    console.warn("dispatchEmails: faltan RESEND_API_KEY o EMAIL_FROM; los avisos esperan en la cola");
    return 0;
  }
  const supabase = createAdminClient();
  const siteUrl = getPublicEnv().NEXT_PUBLIC_SITE_URL;
  const phones = contactPhones();
  const deadline = Date.now() + MAX_MS;
  let sent = 0;

  while (Date.now() < deadline) {
    const { data, error } = await supabase.rpc("claim_email");
    if (error) throw new Error("No se ha podido leer la cola de correos", { cause: error });
    const message = data[0];
    if (!message) break;

    let outcome: SendResult;
    try {
      const email = renderEmail(
        { kind: message.kind, payload: message.payload, firstName: message.first_name },
        siteUrl,
        phones,
      );
      outcome = await transport.send({ id: message.id, to: message.email, ...email }).catch(
        // Sin respuesta no se sabe si salió. El identificador evita que Resend lo repita.
        (): SendResult => ({ result: "retry", error: "sin_respuesta" }),
      );
    } catch {
      outcome = { result: "failed", error: "no_se_puede_redactar" };
    }

    const failure = outcome.result === "sent" ? null : outcome;
    const finished = await supabase.rpc("finish_email", {
      p_id: message.id,
      p_result: outcome.result,
      p_error: failure?.error,
    });
    if (finished.error) throw new Error("No se ha podido anotar un envío", { cause: finished.error });
    if (failure) console.error("dispatchEmails", message.id, message.kind, failure.error);
    else sent += 1;
    if (failure?.stop) break;
  }
  return sent;
}

/** Envía los avisos cuando la persona ya tiene su respuesta: un fallo del correo no afecta a lo guardado. */
export function sendEmailsAfterResponse() {
  after(() => dispatchEmails().catch((error) => console.error("dispatchEmails", error)));
}
