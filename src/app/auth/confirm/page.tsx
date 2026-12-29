import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CourtSurface } from "@/components/brand/court-surface";
import { Button } from "@/components/ui/button";
import { confirmLink } from "@/modules/auth/actions";
import { safeNext, withNext } from "@/modules/auth/safe-next";

export const metadata: Metadata = {
  title: "Confirmar correo",
  robots: { index: false },
  referrer: "no-referrer",
};

/**
 * El enlace se consume al pulsar el botón, no al abrir la página: algunos servicios de correo
 * visitan los enlaces para analizarlos y dejarían el acceso gastado.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const params = await searchParams;
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : "";
  const next = safeNext(params.next, "");
  const code = typeof params.code === "string" ? params.code : "";
  if (params.error || params.error_code) {
    redirect(withNext("/acceso/enlace?error=enlace", next));
  }
  return (
    <CourtSurface className="flex min-h-dvh items-center px-4 md:justify-center">
      <main id="contenido" className="w-full max-w-md">
        {tokenHash || code ? (
          <>
            <h1 className="headline text-6xl md:text-7xl">Todo listo</h1>
            <form action={confirmLink} className="mt-8">
              <input type="hidden" name="token_hash" value={tokenHash} />
              <input type="hidden" name="code" value={code} />
              <input type="hidden" name="next" value={next} />
              <Button type="submit" size="lg" className="w-full">
                Crear mi contraseña
              </Button>
            </form>
          </>
        ) : (
          <>
            <h1 className="headline text-6xl">Falta el enlace completo</h1>
            <p className="mt-5 text-lg">Abre el enlace desde el correo o pide uno nuevo.</p>
            <Button asChild size="lg" className="mt-8">
              <Link href="/acceso/enlace">Pedir otro enlace</Link>
            </Button>
          </>
        )}
      </main>
    </CourtSurface>
  );
}
