"use client";

import { useId, useState, useTransition } from "react";
import { useKeepFocus } from "@/components/form/use-keep-focus";
import { Button } from "@/components/ui/button";
import { changeTournamentStatus, deleteDraftTournament } from "@/modules/tournaments/actions";
import type { FormState } from "@/modules/tournaments/form-state";
import type { StatusChange, TournamentStatus } from "@/modules/tournaments/status";

type Option = {
  key: string;
  label: string;
  effect: string;
  confirm?: boolean;
  run: () => Promise<FormState>;
};

export function StatusPanel({
  tournamentId,
  status,
  changes,
}: {
  tournamentId: string;
  status: TournamentStatus;
  changes: StatusChange[];
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const question = useId();
  const box = useKeepFocus<HTMLDivElement>([confirming, status, pending].join());

  const options: Option[] = changes.map(({ to, ...change }) => ({
    ...change,
    key: to,
    run: () => changeTournamentStatus(tournamentId, status, to),
  }));
  if (status === "draft") {
    options.push({
      key: "delete",
      label: "Eliminar borrador",
      effect: "El borrador y sus categorías se borran. No se puede deshacer.",
      confirm: true,
      run: () => deleteDraftTournament(tournamentId),
    });
  }

  function apply(option: Option) {
    setConfirming(null);
    setError(null);
    startTransition(async () => {
      const result = await option.run();
      if (result?.status === "error") setError(result.message);
    });
  }

  return (
    <div ref={box}>
      <ul className="divide-y rounded-lg border bg-card">
        {options.map((option, index) => (
          <li
            key={option.key}
            className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
          >
            <p id={`${question}${option.key}`} className="max-w-prose text-sm">
              {confirming === option.key && <strong className="block">¿Seguro?</strong>}
              {option.effect}
            </p>
            {confirming === option.key ? (
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
                  No
                </Button>
                <Button type="button" variant="secondary" autoFocus aria-describedby={`${question}${option.key}`} onClick={() => apply(option)}>
                  Sí, {option.label.toLowerCase()}
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                className="shrink-0"
                variant={index === 0 ? "default" : "outline"}
                disabled={pending}
                onClick={() => (option.confirm ? setConfirming(option.key) : apply(option))}
              >
                {option.label}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <p role="status" className="mt-3 text-sm font-medium text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
