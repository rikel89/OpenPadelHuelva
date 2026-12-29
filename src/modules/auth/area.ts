import type { SessionUser } from "./session";

/** Quien organiza y no juega: su competición estaría siempre vacía. */
export const isOnlyAdmin = (user: SessionUser | null) => !!user && user.isAdmin && !user.isPlayer;

/** Página propia de cada persona, para los enlaces de la cabecera, la portada y la barra del móvil. */
export function areaOf(user: SessionUser | null): { href: string; label: string } {
  if (!user) return { href: "/acceso", label: "Entrar" };
  return isOnlyAdmin(user) ? { href: "/admin", label: "Administración" } : { href: "/mi", label: "Mi competición" };
}
