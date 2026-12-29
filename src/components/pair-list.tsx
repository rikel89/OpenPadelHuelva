import { PlayerName } from "@/components/player-name";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ConfirmedPair } from "@/modules/tournaments/queries";

/** Parejas de una categoría. Los nombres enlazan al historial si quien mira ha entrado con su cuenta. */
export function PairList({ pairs, mine, className }: { pairs: ConfirmedPair[]; mine?: string; className?: string }) {
  return (
    <ol className={cn("divide-y border-y", className)}>
      {pairs.map((pair) => (
        <li key={pair.id} className="flex items-center justify-between gap-3 py-2.5">
          <span className={cn("min-w-0", pair.id === mine && "font-semibold")}>
            {pair.players.map(({ name, playerId }, index) => (
              <span key={index}>
                {index > 0 && " / "}
                <PlayerName name={name} href={playerId && `/jugadores/${playerId}`} />
              </span>
            ))}
          </span>
          {pair.id === mine && <Badge variant="info">Tu pareja</Badge>}
        </li>
      ))}
    </ol>
  );
}
