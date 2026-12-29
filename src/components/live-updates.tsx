"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/** Con mucho público, reparte las recargas para que no lleguen todas a la vez al servidor. */
const SPREAD_MS = 1_500;
const RETRY_MS = 10_000;
/** Cubre lo que se guardó mientras se preparaba la página y la diferencia entre relojes. */
const MARGIN_MS = 10_000;

/** Si el servidor no responde, `router.refresh` cambia la página por el error del navegador. */
const isReachable = () =>
  fetch("/manifest.webmanifest", { method: "HEAD", cache: "no-store" }).then(
    ({ ok }) => ok,
    () => false,
  );

/**
 * Vuelve a pedir la página cuando la organización anota un resultado o cambia un horario, sin perder
 * el sitio por el que se iba. Solo escucha mientras la pestaña se ve: al volver, o al recuperar la
 * conexión, Supabase repite los avisos perdidos.
 */
export function LiveUpdates({
  tournamentIds,
  renderedAt,
  hidden = false,
  className,
}: {
  tournamentIds: string[];
  /** Hora del servidor al preparar la página. */
  renderedAt: number;
  /** Sin el letrero «En directo». */
  hidden?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [isLive, setIsLive] = useState(false);
  const since = useRef(renderedAt - MARGIN_MS);
  const topics = tournamentIds.map((id) => `torneo:${id}`).join(" ");

  useEffect(() => {
    if (!topics) return;
    const seen = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let disconnect: (() => void) | undefined;
    let isActive = false;

    const refreshIn = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const reachable = await isReachable();
        if (!isActive) return;
        if (!reachable) return refreshIn(RETRY_MS);
        timer = undefined;
        router.refresh();
      }, delay);
    };

    const start = async () => {
      isActive = true;
      const { RealtimeClient } = await import("@supabase/realtime-js");
      if (!isActive || disconnect) return;
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/^http/, "ws").replace(/\/$/, "");
      const client = new RealtimeClient(`${url}/realtime/v1`, {
        params: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      });
      const joined = new Set<string>();
      let isCurrent = true;
      for (const topic of topics.split(" ")) {
        client
          .channel(topic, { config: { private: true, broadcast: { replay: { since: since.current } } } })
          .on("broadcast", { event: "cambio" }, ({ payload }) => {
            // Al volver a conectar se repiten también los que ya se habían visto.
            if (seen.has(payload.id)) return;
            seen.add(payload.id);
            refreshIn(Math.random() * SPREAD_MS);
          })
          .subscribe((status) => {
            if (status === "SUBSCRIBED") joined.add(topic);
            else joined.delete(topic);
            if (isCurrent) setIsLive(joined.size > 0);
          });
      }
      disconnect = () => {
        isCurrent = false;
        void client.disconnect();
      };
    };
    const stop = () => {
      // Una recarga a medias se repite al volver.
      if (timer !== undefined) seen.clear();
      isActive = false;
      clearTimeout(timer);
      timer = undefined;
      disconnect?.();
      disconnect = undefined;
      setIsLive(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stop();
      else if (!isActive) void start();
    };

    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [topics, router]);

  if (hidden || !topics) return null;
  // Mientras conecta guarda el sitio, para que la página no dé un salto.
  return (
    <p className={cn("flex w-fit items-center gap-2 text-sm font-semibold", !isLive && "invisible", className)}>
      <span aria-hidden className="size-2.5 rounded-full bg-lime ring-2 ring-navy motion-safe:animate-pulse" />
      En directo
      <span className="font-normal text-muted-foreground">Se actualiza solo</span>
    </p>
  );
}
