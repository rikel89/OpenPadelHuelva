"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="contenido" className="mx-auto max-w-2xl px-4 py-24">
      <h1 className="headline text-6xl">No se ha podido cargar la página</h1>
      <p className="mt-5 text-lg text-muted-foreground">
        Comprueba tu conexión y vuelve a intentarlo. Si continúa, avisa a la organización
        {error.digest ? ` e indica el código ${error.digest}` : ""}.
      </p>
      <Button className="mt-8" size="lg" onClick={reset}>
        Volver a intentarlo
      </Button>
    </main>
  );
}
