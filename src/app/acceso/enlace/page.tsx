import type { Metadata } from "next";
import { safeNext } from "@/modules/auth/safe-next";
import { LinkForm } from "./link-form";

export const metadata: Metadata = { title: "Crear contraseña" };

export default async function LinkPage({ searchParams }: PageProps<"/acceso/enlace">) {
  const params = await searchParams;
  return (
    <>
      <h1 className="headline text-6xl md:text-7xl">Crea tu contraseña</h1>
      <LinkForm next={safeNext(params.next, "")} linkFailed={params.error === "enlace"} />
    </>
  );
}
