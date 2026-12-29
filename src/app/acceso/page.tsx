import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CourtSurface } from "@/components/brand/court-surface";
import { Logo } from "@/components/brand/logo";
import { getSessionUser } from "@/modules/auth/session";
import { safeNext } from "@/modules/auth/safe-next";
import { AccessForm } from "./access-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function AccessPage({ searchParams }: PageProps<"/acceso">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getSessionUser()) redirect(next);

  return (
    <CourtSurface className="flex min-h-dvh flex-col">
      <header className="px-4 py-5 md:px-6">
        <Link href="/" aria-label="Open Pádel Huelva, inicio">
          <Logo />
        </Link>
      </header>
      <main id="contenido" className="flex flex-1 items-center px-4 pb-16 md:justify-center">
        <div className="w-full max-w-md">
          <h1 className="headline text-6xl md:text-7xl">Entra en la pista</h1>
          <AccessForm next={next} linkFailed={params.error === "enlace"} />
        </div>
      </main>
    </CourtSurface>
  );
}
