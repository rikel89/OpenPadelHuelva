import type { Metadata } from "next";
import Link from "next/link";
import { CourtSurface } from "@/components/brand/court-surface";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <CourtSurface className="flex min-h-dvh items-center px-4 md:px-6">
      <main id="contenido" className="mx-auto w-full max-w-6xl">
        <h1 className="headline text-7xl md:text-9xl">Bola fuera</h1>
        <p className="mt-6 max-w-md text-lg">Esta página no existe o el torneo ya no está publicado.</p>
        <Button asChild size="lg" className="mt-8">
          <Link href="/torneos">Ver torneos</Link>
        </Button>
      </main>
    </CourtSurface>
  );
}
