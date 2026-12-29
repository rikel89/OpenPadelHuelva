"use client";

import { useEffect, useRef } from "react";

/**
 * Al confirmar o descartar una acción, el botón pulsado desaparece y quien usa el teclado volvería al
 * principio de la página. Cuando `state` cambia y se ha perdido el foco, lo lleva al primer botón que haya.
 */
export function useKeepFocus<T extends HTMLElement>(state: string) {
  const ref = useRef<T>(null);
  const previous = useRef(state);
  useEffect(() => {
    if (previous.current === state) return;
    previous.current = state;
    if (document.activeElement && document.activeElement !== document.body) return;
    ref.current?.querySelector<HTMLElement>("button:enabled")?.focus({ preventScroll: true });
  }, [state]);
  return ref;
}
