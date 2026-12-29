import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = { id: string; email: string; isAdmin: boolean; isPlayer: boolean };

/** Usuario verificado de la petición. `cache` evita repetir la consulta al pintar una página. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;

  const [staff, player] = await Promise.all([
    supabase.from("staff_members").select("role").eq("user_id", data.claims.sub).maybeSingle(),
    supabase.from("player_private").select("player_id").eq("user_id", data.claims.sub).maybeSingle(),
  ]);
  const error = staff.error ?? player.error;
  if (error) throw new Error("No se han podido comprobar los permisos", { cause: error });

  return {
    id: data.claims.sub,
    email: data.claims.email ?? "",
    isAdmin: staff.data?.role === "admin",
    isPlayer: player.data !== null,
  };
});

export async function requireUser(next: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/acceso?next=${encodeURIComponent(next)}`);
  return user;
}

/** Página de inicio de cada persona al entrar: el panel para la organización y su competición para el resto. */
export async function homeOf(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data } = await supabase.from("staff_members").select("role").eq("user_id", userId).maybeSingle();
  return data?.role === "admin" ? "/admin" : "/mi";
}

/** Debe llamarse en cada página y acción de administración, no solo en el layout. */
export async function requireAdmin(next = "/admin"): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!user.isAdmin) redirect("/mi");
  return user;
}
