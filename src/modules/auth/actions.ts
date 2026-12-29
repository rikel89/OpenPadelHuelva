"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { allowRequest } from "@/modules/limits/allow-request";
import { safeNext } from "./safe-next";

export type AccessState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email: string };

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export async function requestAccess(_: AccessState, formData: FormData): Promise<AccessState> {
  const raw = String(formData.get("email") ?? "");
  const email = emailSchema.safeParse(raw);
  if (!email.success) {
    return {
      status: "error",
      message: "Escribe un correo válido, por ejemplo nombre@correo.es.",
      email: raw,
    };
  }

  if (!(await allowRequest("access"))) {
    return {
      status: "error",
      message: "Desde esta conexión se han pedido muchos enlaces. Espera un rato y vuelve a intentarlo.",
      email: raw,
    };
  }

  const confirmUrl = new URL("/auth/confirm", getPublicEnv().NEXT_PUBLIC_SITE_URL);
  confirmUrl.searchParams.set("next", safeNext(formData.get("next")));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: confirmUrl.toString() },
  });
  if (error) {
    console.error("requestAccess", error.code, error.status);
    return {
      status: "error",
      message:
        error.status === 429
          ? "Has pedido varios enlaces seguidos. Espera un minuto y vuelve a intentarlo."
          : "No se ha podido enviar el enlace. Vuelve a intentarlo en unos minutos.",
      email: raw,
    };
  }
  // La respuesta es la misma exista o no un jugador con ese correo.
  return { status: "sent", email: email.data };
}

export async function confirmAccess(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const tokenHash = String(formData.get("token_hash") ?? "");
  const code = String(formData.get("code") ?? "");

  const supabase = await createClient();
  // `code` llega con el correo propio de Supabase, sin nuestra plantilla. Solo vale en el navegador que lo pidió.
  const { error } = tokenHash
    ? await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash })
    : await supabase.auth.exchangeCodeForSession(code);
  if (error) redirect(`/acceso?error=enlace&next=${encodeURIComponent(next)}`);
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
