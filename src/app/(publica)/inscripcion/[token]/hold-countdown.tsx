"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Tiempo que queda de reserva. Parte del reloj del servidor, no del dispositivo. */
export function HoldCountdown({ remainingMs }: { remainingMs: number }) {
  const router = useRouter();
  const [seconds, setSeconds] = useState(Math.ceil(remainingMs / 1000));

  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => {
      const left = Math.ceil((remainingMs - (performance.now() - start)) / 1000);
      setSeconds(Math.max(0, left));
      if (left < 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [remainingMs, router]);

  const minutes = Math.floor(seconds / 60);
  return (
    <span className="whitespace-nowrap tabular-nums">
      Quedan {minutes}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}
