import { CalendarDays, MapPin } from "lucide-react";
import { formatDateRange } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function TournamentMeta({
  startsOn,
  endsOn,
  club,
  className,
}: {
  startsOn: string;
  endsOn: string;
  club: { name: string; city: string } | null;
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col gap-2 [&_svg]:size-5 [&_svg]:shrink-0", className)}>
      <li className="flex items-center gap-2.5">
        <CalendarDays aria-hidden />
        {formatDateRange(startsOn, endsOn)}
      </li>
      <li className="flex items-center gap-2.5">
        <MapPin aria-hidden />
        {club ? `${club.name}, ${club.city}` : "Sede por confirmar"}
      </li>
    </ul>
  );
}
