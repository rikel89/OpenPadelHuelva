"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/modules/tournaments/form-state";

/**
 * Envía un formulario a una acción de servidor sin vaciarlo: React reinicia los campos
 * cuando la acción se pasa directamente a `<form action>`, y se perdería lo escrito al fallar.
 */
export function useFormAction(
  action: (state: FormState, formData: FormData) => Promise<FormState>,
) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState<FormState, FormData>(action, { status: "idle" });
  // El aviso de "guardado" se retira en cuanto se vuelve a tocar el formulario.
  const [edited, setEdited] = useState(false);

  useEffect(() => {
    if (state.status !== "error") return;
    ref.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  return {
    pending,
    /** Para cambios que no pasan por un campo, como añadir o quitar una fila. */
    markEdited: () => setEdited(true),
    saved: state.status === "saved" && !edited && !pending,
    message: state.status === "error" ? state.message : undefined,
    errors: state.status === "error" ? state.fields : {},
    formProps: {
      ref,
      action: dispatch,
      noValidate: true,
      onChange: () => setEdited(true),
      onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        setEdited(false);
        startTransition(() => dispatch(data));
      },
    },
  };
}
