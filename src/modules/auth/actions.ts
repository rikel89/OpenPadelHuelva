"use server";

import { redirect } from "next/navigation";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { allowRequest } from "@/modules/limits/allow-request";
import { formError, invalidForm, type FormState } from "@/modules/tournaments/form-state";
import { safeNext, withNext } from "./safe-next";
import { emailSchema, newPasswordSchema, signInSchema } from "./schema";
import { homeOf } from "./session";

export type LinkState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string };

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error, undefined, "Revisa los campos marcados.");

  if (!(await allowRequest("password"))) {
    return formError("Desde esta conexión se ha intentado entrar muchas veces. Espera un rato y vuelve a intentarlo.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return formError("Hay muchos intentos seguidos. Espera unos minutos y vuelve a intentarlo.");
    // El mismo mensaje en todos los casos: no dice si ese correo tiene cuenta.
    if (error.status === 400) return formError("El correo o la contraseña no son correctos.");
    console.error("signIn", error.code, error.status);
    return formError("No se ha podido entrar. Vuelve a intentarlo en unos minutos.");
  }
  redirect(safeNext(formData.get("next"), "") || (await homeOf(supabase, data.user.id)));
}

/**
 * Envía el enlace para crear la contraseña. Sirve para la primera vez y para quien la ha olvidado:
 * nadie elige contraseña sin demostrar antes que el correo es suyo.
 */
export async function requestPasswordLink(_: LinkState, formData: FormData): Promise<LinkState> {
  const email = emailSchema.safeParse(formData.get("email") ?? "");
  if (!email.success) return { status: "error", message: email.error.issues[0].message };

  if (!(await allowRequest("access"))) {
    return {
      status: "error",
      message: "Desde esta conexión se han pedido muchos enlaces. Espera un rato y vuelve a intentarlo.",
    };
  }

  const confirmUrl = new URL("/auth/confirm", getPublicEnv().NEXT_PUBLIC_SITE_URL);
  // La plantilla del correo añade `&token_hash=`: la dirección debe llevar siempre algún parámetro.
  confirmUrl.searchParams.set("next", safeNext(formData.get("next"), ""));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: confirmUrl.toString() },
  });
  if (error) {
    console.error("requestPasswordLink", error.code, error.status);
    return {
      status: "error",
      message:
        error.status === 429
          ? "Has pedido varios enlaces seguidos. Espera un minuto y vuelve a intentarlo."
          : "No se ha podido enviar el enlace. Vuelve a intentarlo en unos minutos.",
    };
  }
  // La respuesta es la misma exista o no una cuenta con ese correo.
  return { status: "sent", email: email.data };
}

/** Consume el enlace del correo y lleva a elegir la contraseña. */
export async function confirmLink(formData: FormData) {
  const next = safeNext(formData.get("next"), "");
  const tokenHash = String(formData.get("token_hash") ?? "");
  const code = String(formData.get("code") ?? "");

  const supabase = await createClient();
  // `code` llega con el correo propio de Supabase, sin nuestra plantilla. Solo vale en el navegador que lo pidió.
  const { error } = tokenHash
    ? await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash })
    : await supabase.auth.exchangeCodeForSession(code);
  if (error) redirect(withNext("/acceso/enlace?error=enlace", next));
  redirect(withNext("/acceso/contrasena", next));
}

/** Guarda la contraseña de quien tiene la sesión abierta. Supabase cierra sus demás sesiones. */
export async function savePassword(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidForm(parsed.error);

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return formError("La sesión ha caducado. Pide otro enlace para crear la contraseña.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return formError("Revisa los campos marcados. No se ha guardado nada.", { password: "Es la contraseña que ya tenías. Elige otra." });
    }
    if (error.code === "weak_password") {
      return formError("Revisa los campos marcados. No se ha guardado nada.", { password: "Es fácil de adivinar. Elige otra." });
    }
    console.error("savePassword", error.code, error.status);
    return formError("No se ha podido guardar la contraseña. Vuelve a intentarlo en unos minutos.");
  }
  return { status: "saved" };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
