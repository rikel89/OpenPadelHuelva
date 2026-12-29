import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientKey, clientNetwork } from "./client-key";

/**
 * Envíos por conexión. Holgados a propósito: en un club, muchas parejas comparten la misma wifi.
 * Los de contraseña cuentan también al acertar. Solo cuentan los formularios bien rellenados, no los errores al escribir.
 */
const LIMITS = {
  registration: { hour: 8, day: 20 },
  password: { hour: 60, day: 300 },
  access: { hour: 20, day: 100 },
} as const;

/** Anota el envío y dice si se admite. Si no se puede comprobar, falla: no deja pasar. */
export async function allowRequest(action: keyof typeof LIMITS): Promise<boolean> {
  // Vercel escribe esta cabecera y descarta la que envíe el navegador. En otro alojamiento hay que
  // comprobar que el servidor de entrada haga lo mismo.
  const network = clientNetwork((await headers()).get("x-forwarded-for"));
  const { data, error } = await createAdminClient().rpc("allow_request", {
    p_action: action,
    p_client_key: clientKey(network, process.env.SUPABASE_SECRET_KEY ?? ""),
    p_max_per_hour: LIMITS[action].hour,
    p_max_per_day: LIMITS[action].day,
  });
  if (error) throw new Error("No se ha podido comprobar el límite de envíos", { cause: error });
  return data;
}
