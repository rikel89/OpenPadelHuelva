import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/modules/auth/session";
import { safeNext, withNext } from "@/modules/auth/safe-next";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Contraseña nueva" };

/** Se llega con la sesión abierta: desde el enlace del correo o para cambiar la contraseña. */
export default async function PasswordPage({ searchParams }: PageProps<"/acceso/contrasena">) {
  const next = safeNext((await searchParams).next, "");
  const user = await getSessionUser();
  if (!user) redirect(withNext("/acceso/enlace", next));

  return (
    <>
      <h1 className="headline text-6xl md:text-7xl">Elige tu contraseña</h1>
      <PasswordForm email={user.email} destination={next || (user.isAdmin ? "/admin" : "/mi")} />
    </>
  );
}
