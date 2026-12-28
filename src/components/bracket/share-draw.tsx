"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Comparte el PDF desde el menú del móvil, donde sale WhatsApp. Si el navegador no puede enviar
 * archivos, abre WhatsApp con el enlace al cuadro.
 */
export function ShareDraw({ pdfHref, pageHref, title }: { pdfHref: string; pageHref: string; title: string }) {
  const [isBusy, setIsBusy] = useState(false);

  async function share() {
    const url = new URL(pageHref, window.location.origin).href;
    const openWhatsApp = () =>
      window.location.assign(`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`);
    const probe = new File([], "cuadro.pdf", { type: "application/pdf" });
    if (!navigator.canShare?.({ files: [probe] })) return openWhatsApp();

    setIsBusy(true);
    try {
      const response = await fetch(pdfHref);
      if (!response.ok) return openWhatsApp();
      const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "cuadro.pdf";
      const file = new File([await response.blob()], name, { type: "application/pdf" });
      await navigator.share({ files: [file], title, text: `${title}\n${url}` });
    } catch (error) {
      // Cerrar el menú sin elegir nada no es un fallo.
      if (!(error instanceof DOMException && error.name === "AbortError")) openWhatsApp();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Button type="button" variant="outline" onClick={share} disabled={isBusy}>
      <Share2 aria-hidden />
      {isBusy ? "Preparando…" : "Compartir"}
    </Button>
  );
}
