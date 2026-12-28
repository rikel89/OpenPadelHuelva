"use client";

import { useEffect, useRef } from "react";

/** Contenedor con desplazamiento lateral que empieza en el centro, donde está la primera ronda. */
export function ScrollCenter({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollLeft = (element.scrollWidth - element.clientWidth) / 2;
  }, []);
  return (
    <div ref={ref} role="region" aria-label={label} tabIndex={0} className="overflow-x-auto pb-3">
      {children}
    </div>
  );
}
