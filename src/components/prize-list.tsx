import { cn } from "@/lib/utils";
import { BRACKET_LABEL } from "@/modules/labels";
import type { PrizeGroup } from "@/modules/tournaments/prizes";

export function PrizeList({ groups, className }: { groups: PrizeGroup[]; className?: string }) {
  return (
    <div className={cn("grid gap-6", className)}>
      {groups.map((group) => (
        <div key={group.id}>
          {group.heading && <h3 className="title mb-2 text-xl">{group.heading}</h3>}
          <ul className="grid gap-3">
            {group.prizes.map((prize) => (
              <li key={prize.id} className="border-l-4 border-lime pl-3">
                <p className="font-semibold">{prize.title}</p>
                {prize.bracket && (
                  <p className="text-sm text-muted-foreground">
                    Cuadro {prize.bracket === "main" ? "" : "de "}
                    {BRACKET_LABEL[prize.bracket].toLowerCase()}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
