import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { TournamentMeta } from "@/components/tournament-meta";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { listPublicTournaments } from "@/modules/tournaments/queries";
import { stageText } from "@/modules/tournaments/showcase";

export function TournamentList({
  tournaments,
  className,
}: {
  tournaments: Awaited<ReturnType<typeof listPublicTournaments>>;
  className?: string;
}) {
  const now = new Date();
  return (
    <ul className={cn("grid gap-4", className)}>
      {tournaments.map((tournament) => (
        <li key={tournament.id}>
          <Link
            href={`/torneos/${tournament.slug}`}
            className="flex h-full items-center justify-between gap-4 rounded-lg border-l-4 border-blue bg-card p-5 hover:bg-accent"
          >
            <span>
              <Badge variant={tournament.status === "in_progress" ? "default" : "info"} className="mb-3">
                {stageText(tournament, now)}
              </Badge>
              <span className="headline block text-4xl">{tournament.name}</span>
              <TournamentMeta
                className="mt-3 text-sm text-muted-foreground"
                startsOn={tournament.starts_on}
                endsOn={tournament.ends_on}
                club={tournament.clubs}
              />
            </span>
            <ChevronRight aria-hidden className="size-6 shrink-0 text-blue" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
