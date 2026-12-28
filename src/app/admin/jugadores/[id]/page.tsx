import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PlayerHistoryView } from "@/components/history/player-history";
import { EmptyState } from "@/components/states";
import { ageOn, formatDate, today } from "@/lib/dates";
import { getPlayer } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { getPlayerHistory } from "@/modules/players/history-queries";

export const metadata: Metadata = { title: "Ficha de jugador" };

export default async function AdminPlayerPage({ params }: PageProps<"/admin/jugadores/[id]">) {
  await requireAdmin("/admin/jugadores");
  const { id } = await params;
  const player = z.uuid().safeParse(id).success ? await getPlayer(id) : null;
  if (!player) notFound();
  const history = await getPlayerHistory(id);

  const contact = [
    { label: "Correo", value: player.email },
    { label: "Teléfono", value: player.phone },
    { label: "Nacimiento", value: `${formatDate(player.birth_date)} (${ageOn(player.birth_date, today())} años)` },
  ];
  return (
    <div className="max-w-4xl">
      <Link href="/admin/jugadores" className="text-sm text-blue underline underline-offset-4">
        Jugadores
      </Link>
      <h1 className="headline mt-2 text-5xl md:text-6xl">
        {player.first_name} {player.last_name}
      </h1>
      <dl className="mb-8 mt-4 flex flex-wrap gap-x-8 gap-y-3 text-sm">
        {contact.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {history.length > 0 ? (
        <PlayerHistoryView history={history} />
      ) : (
        <EmptyState
          title="Sin historial"
          description="Aparecerá cuando se anote el primer resultado de alguna de sus parejas."
        />
      )}
    </div>
  );
}
