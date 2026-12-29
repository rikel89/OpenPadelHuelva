"use client";

import { useId, useState, useTransition } from "react";
import { useKeepFocus } from "@/components/form/use-keep-focus";
import { Button } from "@/components/ui/button";
import { createDraw, discardDraft, publishDraw } from "@/modules/competition/actions";
import type { FormState } from "@/modules/tournaments/form-state";

type Action = {
  key: string;
  label: string;
  /** Si existe, se pide confirmación con este texto. */
  confirm?: string;
  run: () => Promise<FormState>;
};

export function DrawActions({
  categoryId,
  draftId,
  published,
}: {
  categoryId: string;
  draftId: string | null;
  published: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const question = useId();
  const box = useKeepFocus<HTMLDivElement>([confirming?.key, draftId, published, pending].join());

  const draw = () => createDraw(categoryId);
  const actions: Action[] = draftId
    ? [
        {
          key: "publish",
          label: "Publicar cuadro",
          confirm: published
            ? "Sustituirá al cuadro publicado, cualquiera podrá verlo en la web y sus parejas recibirán un correo."
            : "Cualquiera podrá verlo en la web, la categoría dejará de admitir parejas y las inscritas recibirán un correo.",
          run: () => publishDraw(draftId),
        },
        {
          key: "redraw",
          label: "Repetir sorteo",
          confirm: "Este borrador se pierde, también los cambios hechos a mano. Las horas y pistas se mantienen.",
          run: draw,
        },
        {
          key: "discard",
          label: "Descartar borrador",
          confirm: "El borrador se borra. No se puede deshacer.",
          run: () => discardDraft(draftId),
        },
      ]
    : [
        published
          ? {
              key: "redraw",
              label: "Repetir sorteo",
              confirm: "Se crea un borrador nuevo. El cuadro publicado sigue visible hasta que publiques el nuevo.",
              run: draw,
            }
          : { key: "draw", label: "Sortear", run: draw },
      ];

  function apply(action: Action) {
    setConfirming(null);
    setError(null);
    startTransition(async () => {
      const result = await action.run();
      if (result.status === "error") setError(result.message);
    });
  }

  return (
    <div ref={box}>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4">
          <p id={question} className="mr-auto max-w-prose text-sm">
            <strong className="block">¿Seguro?</strong>
            {confirming.confirm}
          </p>
          <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
            No
          </Button>
          <Button type="button" variant="secondary" autoFocus aria-describedby={question} onClick={() => apply(confirming)}>
            Sí, {confirming.label.toLowerCase()}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {actions.map((action, index) => (
            <Button
              key={action.key}
              type="button"
              variant={index === 0 && !(published && !draftId) ? "default" : "outline"}
              disabled={pending}
              onClick={() => (action.confirm ? setConfirming(action) : apply(action))}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
      <p role="status" className="mt-3 text-sm font-medium text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
