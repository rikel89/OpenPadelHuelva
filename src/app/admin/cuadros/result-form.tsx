"use client";

import { useState } from "react";
import { FieldError } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveResult } from "@/modules/competition/actions";
import type { MatchResult, Outcome } from "@/modules/competition/bracket";
import { MAX_SETS } from "@/modules/competition/result-form";

type Pair = { id: string; name: string };

const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: "played", label: "Partido terminado" },
  { value: "retirement", label: "Abandono" },
  { value: "walkover", label: "No se presentan" },
];

function Choice({ children, ...props }: { children: React.ReactNode } & React.ComponentProps<"input">) {
  return (
    <Label className="flex min-h-11 items-center gap-3">
      <input type="radio" className="size-5 shrink-0 accent-blue" {...props} />
      {children}
    </Label>
  );
}

export function ResultForm({
  drawId,
  matchId,
  pairA,
  pairB,
  result,
  consolationFor,
}: {
  drawId: string;
  matchId: string;
  pairA: Pair;
  pairB: Pair;
  result: MatchResult | null;
  /** Parejas que pasarían a consolación si pierden. */
  consolationFor: string[];
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    saveResult.bind(null, drawId, matchId),
  );
  const [outcome, setOutcome] = useState<Outcome>(result?.outcome ?? "played");
  const [winner, setWinner] = useState(result ? (result.winnerId === pairA.id ? "a" : "b") : "");
  const [deleting, setDeleting] = useState(false);
  // Al borrarlo, la casilla desaparece y no debe seguir marcada para el siguiente resultado.
  if (!result && deleting) setDeleting(false);
  const loserId = winner === "a" ? pairB.id : winner === "b" ? pairA.id : null;
  const asksConsolation = outcome !== "played" && loserId !== null && consolationFor.includes(loserId);
  const sides = [
    { key: "a", ...pairA },
    { key: "b", ...pairB },
  ] as const;

  return (
    <form {...formProps} className="grid gap-5">
      <input type="hidden" name="pairA" value={pairA.id} />
      <input type="hidden" name="pairB" value={pairB.id} />

      <fieldset className="flex flex-wrap gap-x-6">
        <legend className="sr-only">Cómo ha terminado</legend>
        {OUTCOMES.map(({ value, label }) => (
          <Choice
            key={value}
            name="outcome"
            value={value}
            checked={outcome === value}
            onChange={() => setOutcome(value)}
          >
            {label}
          </Choice>
        ))}
      </fieldset>

      {outcome !== "walkover" && (
        <fieldset aria-describedby={errors.sets ? "sets-error" : undefined}>
          <legend className="sr-only">Juegos de cada set</legend>
          <div className="grid max-w-lg grid-cols-[minmax(0,1fr)_repeat(3,3.25rem)] items-center gap-x-2 gap-y-2">
            <span />
            {Array.from({ length: MAX_SETS }, (_, i) => (
              <span key={i} aria-hidden className="text-center text-sm text-muted-foreground">
                Set {i + 1}
              </span>
            ))}
            {sides.map((side) => (
              <div key={side.key} className="contents">
                <span className="text-sm font-semibold leading-tight">{side.name}</span>
                {Array.from({ length: MAX_SETS }, (_, i) => (
                  <Input
                    key={i}
                    name={`sets.${i}.${side.key}`}
                    aria-label={`Set ${i + 1}, ${side.name}`}
                    aria-invalid={errors.sets ? true : undefined}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={2}
                    className="px-1 text-center tabular-nums"
                    defaultValue={result?.sets[i]?.[side.key] ?? ""}
                  />
                ))}
              </div>
            ))}
          </div>
          <FieldError id="sets-error">{errors.sets}</FieldError>
        </fieldset>
      )}

      {outcome !== "played" && (
        <fieldset aria-describedby={errors.winner ? "winner-error" : undefined}>
          <legend className="text-sm font-semibold">¿Quién gana?</legend>
          {sides.map((side) => (
            <Choice
              key={side.key}
              name="winner"
              value={side.key}
              checked={winner === side.key}
              onChange={() => setWinner(side.key)}
            >
              {side.name}
            </Choice>
          ))}
          <FieldError id="winner-error">{errors.winner}</FieldError>
        </fieldset>
      )}

      {asksConsolation && (
        <fieldset aria-describedby={errors.loserContinues ? "loserContinues-error" : undefined}>
          <legend className="text-sm font-semibold">La pareja que pierde, ¿juega la consolación?</legend>
          <Choice
            name="loserContinues"
            value="yes"
            defaultChecked={result !== null && result.outcome !== "played" && result.loserContinues}
          >
            Sí
          </Choice>
          <Choice name="loserContinues" value="no" defaultChecked={result !== null && !result.loserContinues}>
            No, queda fuera del torneo
          </Choice>
          <FieldError id="loserContinues-error">{errors.loserContinues}</FieldError>
        </fieldset>
      )}

      {result && (
        <Label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="delete"
            className="size-5 shrink-0 accent-blue"
            checked={deleting}
            onChange={(event) => setDeleting(event.target.checked)}
          />
          Borrar el resultado y dejar el partido pendiente
        </Label>
      )}

      {errors.confirm ? (
        <div role="alert" className="grid gap-3 rounded-lg border-l-4 border-destructive bg-accent p-4">
          <p className="text-sm">
            <strong className="block">No se ha guardado nada todavía</strong>
            {message}
          </p>
          <input type="hidden" name="confirm" value={errors.confirm} />
          <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
            Sí, guardar y borrar esos resultados
          </Button>
        </div>
      ) : (
        <FormFooter
          label={deleting ? "Borrar resultado" : "Guardar resultado"}
          pending={pending}
          saved={saved}
          message={message}
        />
      )}
    </form>
  );
}
