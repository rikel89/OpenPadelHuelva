import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PlayerHistoryView } from "@/components/history/player-history";
import { EmptyState } from "@/components/states";
import { requireUser } from "@/modules/auth/session";
import { getPlayerHistory } from "@/modules/players/history-queries";

export const metadata: Metadata = { title: "Historial de jugador", robots: { index: false } };

/** Historial de cualquier jugador, para quien haya entrado con su cuenta. No lleva datos de contacto. */
export default async function PublicPlayerPage({ params }: PageProps<"/jugadores/[id]">) {
  const { id } = await params;
  await requireUser(`/jugadores/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const { name, entries } = await getPlayerHistory(id);
  if (!name) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <p className="text-sm text-muted-foreground">Historial de jugador</p>
      <h1 className="headline mb-8 mt-2 text-5xl md:text-6xl">{name}</h1>
      {entries.length > 0 ? (
        <PlayerHistoryView history={entries} />
      ) : (
        <EmptyState
          title="Sin partidos todavía"
          description="Sus resultados y títulos aparecerán aquí en cuanto se anote su primer partido."
        />
      )}
    </div>
  );
}
