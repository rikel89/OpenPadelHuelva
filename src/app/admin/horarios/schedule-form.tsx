"use client";

import { useState } from "react";
import { FieldError } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveSchedule } from "@/modules/competition/schedule-actions";

export type Row = {
  id: string;
  title: string;
  pairs: [string, string];
  day: string;
  time: string;
  courtId: string;
  /** Pista que ya tiene y que no está entre las que se pueden elegir. */
  oldCourt: string | null;
  /** Texto para un partido terminado, que ya no se cambia. */
  done: string | null;
};

export function ScheduleForm({
  tournamentId,
  version,
  days,
  courts,
  rows,
}: {
  tournamentId: string;
  version: number;
  days: { value: string; label: string }[];
  courts: { id: string; name: string }[];
  rows: Row[];
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(saveSchedule.bind(null, tournamentId));
  // La versión de los datos que se ven aquí. Solo avanza con lo que se guarda desde este formulario:
  // si el horario cambió por otro lado, estos campos son antiguos y no deben guardarse encima.
  const [base, setBase] = useState(version);
  if (saved && base !== version) setBase(version);

  return (
    <form {...formProps} className="grid gap-5">
      <input type="hidden" name="version" value={base} />
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {rows.map((row) => {
          const problem = errors[`match.${row.id}`];
          const field = (name: "day" | "time" | "court") => {
            const error = errors[`${name}.${row.id}`];
            return {
              name: `${name}.${row.id}`,
              "aria-invalid": error || (name === "time" && problem) ? (true as const) : undefined,
              "aria-describedby": error || problem ? `error-${row.id}` : undefined,
            };
          };
          return (
            <li
              key={row.id}
              className={cn(
                "grid gap-x-4 gap-y-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center",
                problem && "border-l-4 border-l-destructive",
              )}
            >
              <div className="min-w-0 text-sm">
                <p className="font-semibold">{row.title}</p>
                {row.pairs.map((pair, side) => (
                  <p key={side} className="text-muted-foreground">
                    {pair}
                  </p>
                ))}
              </div>
              {row.done ? (
                <p className="text-sm text-muted-foreground">{row.done}</p>
              ) : (
                <div
                  className={cn(
                    "grid grid-cols-2 gap-2",
                    days.length > 1 ? "lg:grid-cols-[11rem_9rem_11rem]" : "lg:grid-cols-[9rem_11rem]",
                  )}
                >
                  <input type="hidden" name="matchId" value={row.id} />
                  {days.length > 1 ? (
                    <Select
                      {...field("day")}
                      aria-label={`Día, ${row.title}`}
                      className="max-lg:col-span-2"
                      defaultValue={row.day}
                    >
                      {days.map((day) => (
                        <option key={day.value} value={day.value}>
                          {day.label}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <input type="hidden" name={`day.${row.id}`} value={days[0].value} />
                  )}
                  <Input {...field("time")} type="time" aria-label={`Hora, ${row.title}`} defaultValue={row.time} />
                  <Select {...field("court")} aria-label={`Pista, ${row.title}`} defaultValue={row.courtId}>
                    <option value="">Sin pista</option>
                    {row.oldCourt && <option value={row.courtId}>{row.oldCourt} (no disponible)</option>}
                    {courts.map((court) => (
                      <option key={court.id} value={court.id}>
                        {court.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="lg:col-span-2 empty:hidden">
                <FieldError id={`error-${row.id}`}>
                  {[errors[`day.${row.id}`], errors[`time.${row.id}`], errors[`court.${row.id}`], problem]
                    .filter(Boolean)
                    .join(" ")}
                </FieldError>
              </div>
            </li>
          );
        })}
      </ul>
      {errors.confirm ? (
        <div role="alert" className="grid gap-3 rounded-lg border-l-4 border-destructive bg-accent p-4">
          <p className="text-sm">
            <strong className="block">No se ha guardado nada todavía</strong>
            {message}
          </p>
          <input type="hidden" name="confirm" value={errors.confirm} />
          <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
            Guardar de todos modos
          </Button>
        </div>
      ) : (
        <FormFooter label="Guardar horario" pending={pending} saved={saved} message={message} />
      )}
    </form>
  );
}
