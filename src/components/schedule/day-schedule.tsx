import { formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ScheduleItem } from "@/modules/competition/schedule-queries";
import { OUTCOME_LABEL } from "@/modules/competition/view";

/** Las dos parejas de un partido, con el marcador si ya se ha jugado. */
export function MatchPairs({ item }: { item: ScheduleItem }) {
  return (
    <div className="grid content-start gap-0.5 leading-tight">
      {(["a", "b"] as const).map((side) => (
        <p key={side} className={cn("flex justify-between gap-3", item.winner === side && "font-semibold")}>
          <span>
            {side === "a" ? item.pairA : item.pairB}
            {item.winner === side && <span className="sr-only"> (gana)</span>}
          </span>
          {item.sets.length > 0 && (
            <span className="flex shrink-0 gap-2 tabular-nums">
              {item.sets.map((set, index) => (
                <span key={index} className="min-w-3 text-center">
                  {set[side]}
                </span>
              ))}
            </span>
          )}
        </p>
      ))}
      {item.outcome && item.outcome !== "played" && (
        <p className="text-xs text-muted-foreground">{OUTCOME_LABEL[item.outcome]}</p>
      )}
    </div>
  );
}

/** Partidos de un día agrupados por hora. Espera la lista ya ordenada. */
export function DaySchedule({ items, conflicts }: { items: ScheduleItem[]; conflicts?: ReadonlySet<string> }) {
  const hours = [...new Set(items.map(({ at }) => formatTime(at!)))];
  return (
    <ol className="grid gap-6">
      {hours.map((hour) => (
        <li key={hour} className="grid gap-2 sm:grid-cols-[5rem_1fr] sm:gap-4">
          <h3 className="title text-3xl tabular-nums sm:pt-2">{hour}</h3>
          <ul className="divide-y overflow-hidden rounded-lg border bg-card">
            {items
              .filter(({ at }) => formatTime(at!) === hour)
              .map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "grid gap-x-5 gap-y-2 p-4 text-sm md:grid-cols-[13rem_1fr]",
                    conflicts?.has(item.id) && "border-l-4 border-l-destructive",
                  )}
                >
                  <div>
                    <p className="font-semibold text-blue">{item.court ?? "Pista por confirmar"}</p>
                    <p className="text-muted-foreground">
                      {item.category.shortName}, {item.title.toLowerCase()}
                    </p>
                  </div>
                  <MatchPairs item={item} />
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
