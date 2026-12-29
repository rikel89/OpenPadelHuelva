import type { Metadata } from "next";
import Link from "next/link";
import { PlayerHistoryView } from "@/components/history/player-history";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/modules/auth/session";
import { getPlayerHistory } from "@/modules/players/history-queries";
import { getMyPlayer } from "@/modules/players/queries";

export const metadata: Metadata = { title: "Mi historial" };

export default async function PlayerHistoryPage() {
  const user = await requireUser("/mi/historial");
  const player = await getMyPlayer(user.id);
  const history = player ? (await getPlayerHistory(player.player_id)).entries : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <Link href="/mi" className="text-sm text-blue underline underline-offset-4">
        Mi competición
      </Link>
      <h1 className="headline mb-3 mt-2 text-6xl md:text-7xl">Mi historial</h1>
      <p className="mb-8 text-muted-foreground">Lo puede ver cualquier persona que haya entrado con su cuenta.</p>
      {history.length > 0 ? (
        <PlayerHistoryView history={history} />
      ) : (
        <EmptyState
          title="Tu historial está por estrenar"
          description="Aquí verás tus torneos, resultados y títulos en cuanto se anote tu primer partido."
          action={
            <Button asChild>
              <Link href="/torneos">Ver torneos</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
