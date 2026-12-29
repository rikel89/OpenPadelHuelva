import Link from "next/link";
import { formatDate, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { MatchState, SlotState } from "@/modules/competition/bracket";
import { OUTCOME_LABEL, slotText } from "@/modules/competition/view";

export type BracketContext = {
  states: MatchState[];
  pairs: Map<string, string>;
  schedule: Map<string, { at: string | null; court: string | null }>;
  /** Pareja que se resalta. */
  highlight?: string;
  /** Partido abierto en el panel. */
  selected?: string;
  /** Solo en el panel: página para anotar el resultado. */
  matchHref?: (matchId: string) => string;
};

/** Si no cabe en una línea, se parte entre los dos jugadores y no dentro de un nombre. */
export const pairName = (pairs: Map<string, string>) => (id: string) =>
  (pairs.get(id) ?? "Pareja").replace(/ /g, "\u00a0").replace("/\u00a0", "/ ");

export function MatchCard({ match, context }: { match: MatchState; context: BracketContext }) {
  const { node, status, winnerId, result } = match;
  if (status === "void") return null;

  if (status === "bye") {
    return (
      <div className="w-full rounded-lg border border-dashed border-input px-3 py-2 text-sm">
        <p className={cn("font-semibold", winnerId === context.highlight && "text-blue")}>
          {pairName(context.pairs)(winnerId!)}
        </p>
        <p className="text-xs text-muted-foreground">Pasa sin jugar</p>
      </div>
    );
  }

  const time = context.schedule.get(node.id);
  const details = [
    result && result.outcome !== "played" && OUTCOME_LABEL[result.outcome],
    status !== "finished" && time?.at && `${formatDate(time.at).slice(0, 5)}, ${formatTime(time.at)}`,
    status !== "finished" && time?.court?.replace(/ /g, "\u00a0"),
  ].filter(Boolean);

  const row = (slot: SlotState, side: "a" | "b") => {
    const isPair = slot.kind === "pair";
    const won = isPair && slot.id === winnerId;
    return (
      <div
        className={cn(
          "flex items-center gap-1.5 border-l-4 border-l-transparent py-1.5 pl-2 pr-2",
          won && "border-l-lime font-semibold",
          !isPair && "text-muted-foreground",
          isPair && slot.id === context.highlight && "bg-accent",
        )}
      >
        <span className="flex-1 leading-tight">
          {slotText(slot, context.states, pairName(context.pairs))}
          {won && <span className="sr-only"> (gana)</span>}
        </span>
        {result && result.sets.length > 0 && (
          <span className="flex shrink-0 gap-1 tabular-nums">
            {result.sets.map((set, index) => (
              <span
                key={index}
                className={cn(
                  "min-w-3 text-center",
                  set[side] > set[side === "a" ? "b" : "a"] ? "font-bold" : "font-normal text-muted-foreground",
                )}
              >
                {set[side]}
              </span>
            ))}
          </span>
        )}
      </div>
    );
  };

  const className = cn(
    "block w-full overflow-hidden rounded-lg border bg-card text-sm",
    context.selected === node.id && "border-blue ring-2 ring-blue",
  );
  const href = status === "ready" || status === "finished" ? context.matchHref?.(node.id) : undefined;
  const body = (
    <>
      <div className="divide-y">
        {row(match.a, "a")}
        {row(match.b, "b")}
      </div>
      {(details.length > 0 || href) && (
        <div className="flex flex-wrap justify-between gap-x-2 bg-muted px-3 py-1 text-xs text-muted-foreground">
          <span>{details.join("\u00a0· ")}</span>
          {href && (
            <span className="ml-auto font-semibold text-blue">{status === "finished" ? "Corregir" : "Anotar"}</span>
          )}
        </div>
      )}
    </>
  );
  return href ? (
    <Link href={href} className={cn(className, "hover:border-blue")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
