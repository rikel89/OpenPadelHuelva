"use client";

import { useLayoutEffect, useRef } from "react";

/** Por debajo de esta escala no se leería: el cuadro se queda ahí y se desplaza de lado. */
const MIN_SCALE = 0.64;

/**
 * Reduce el contenido lo justo para que se vea entero, sin barra horizontal. Si ni así cabe, empieza
 * por el centro, donde está la primera ronda.
 */
export function FitWidth({ label, children }: { label: string; children: React.ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const centeredAt = useRef(0);

  useLayoutEffect(() => {
    const [outer, inner] = [frame.current, content.current];
    if (!outer || !inner) return;
    const fit = () => {
      if (outer.clientWidth === 0) return;
      inner.style.zoom = "1";
      const scale = Math.max(MIN_SCALE, Math.min(1, outer.clientWidth / inner.scrollWidth));
      // Redondear hacia abajo evita que un decimal vuelva a sacar la barra.
      inner.style.zoom = String(Math.floor(scale * 100) / 100);
      // Solo al abrir o al cambiar de ancho: guardar un resultado no mueve lo que se está mirando.
      if (centeredAt.current === outer.clientWidth) return;
      centeredAt.current = outer.clientWidth;
      outer.scrollLeft = (outer.scrollWidth - outer.clientWidth) / 2;
    };
    fit();
    let width = outer.clientWidth;
    const observer = new ResizeObserver(() => {
      if (outer.clientWidth === width) return;
      width = outer.clientWidth;
      fit();
    });
    observer.observe(outer);
    // Las tipografías cambian el ancho de los nombres al terminar de cargar.
    let active = true;
    document.fonts.ready.then(() => active && fit());
    return () => {
      active = false;
      observer.disconnect();
    };
  });

  return (
    <div ref={frame} role="region" aria-label={label} tabIndex={0} className="overflow-x-auto">
      <div ref={content}>{children}</div>
    </div>
  );
}
