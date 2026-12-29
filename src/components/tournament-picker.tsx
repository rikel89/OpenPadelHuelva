import Link from "next/link";
import { ScrollNav } from "@/components/scroll-nav";
import { cn } from "@/lib/utils";

export function TournamentPicker({
  tournaments,
  current,
  basePath,
}: {
  tournaments: { slug: string; name: string }[];
  current: string;
  basePath: string;
}) {
  if (tournaments.length < 2) return null;
  return (
    <ScrollNav current={current} aria-label="Elegir torneo" className="mt-4 flex gap-2 overflow-x-auto p-1 -mx-1">
      {tournaments.map((tournament) => (
        <Link
          key={tournament.slug}
          href={`${basePath}?torneo=${tournament.slug}`}
          aria-current={tournament.slug === current ? "true" : undefined}
          className={cn(
            "whitespace-nowrap rounded-lg border bg-card px-3 py-2 text-sm",
            tournament.slug === current && "border-blue bg-blue font-semibold text-white",
          )}
        >
          {tournament.name}
        </Link>
      ))}
    </ScrollNav>
  );
}
