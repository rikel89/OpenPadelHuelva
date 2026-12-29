import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { EmptyState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { formatDateRange } from "@/lib/dates";
import { requireAdmin } from "@/modules/auth/session";
import { TOURNAMENT_STATUS } from "@/modules/labels";
import { listTournaments } from "@/modules/tournaments/queries";

export const metadata: Metadata = { title: "Torneos" };

export default async function AdminTournamentsPage() {
  await requireAdmin("/admin/torneos");
  const tournaments = await listTournaments();
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="headline text-5xl md:text-6xl">Torneos</h1>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/admin/torneos/categorias">Categorías</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/admin/torneos/patrocinadores">Patrocinadores</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/torneos/nuevo">
              <Plus aria-hidden />
              Nuevo torneo
            </Link>
          </Button>
        </div>
      </div>
      {tournaments.length > 0 ? (
        <Table>
          <TableHeader>
            <tr>
              <TableHead>Torneo</TableHead>
              <TableHead className="hidden md:table-cell">Fechas</TableHead>
              <TableHead className="hidden md:table-cell">Sede</TableHead>
              <TableHead>Estado</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {tournaments.map((tournament) => {
              const status = TOURNAMENT_STATUS[tournament.status];
              const dates = formatDateRange(tournament.starts_on, tournament.ends_on);
              return (
                <tr key={tournament.id}>
                  <TableCell>
                    <Link
                      href={`/admin/torneos/${tournament.id}`}
                      className="font-semibold text-blue underline underline-offset-4"
                    >
                      {tournament.name}
                    </Link>
                    <span className="mt-1 block text-xs text-muted-foreground md:hidden">{dates}</span>
                  </TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{dates}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {tournament.clubs?.name ?? "Por confirmar"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={status.variant}>{status.text}</Badge>
                  </TableCell>
                </tr>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <EmptyState title="Todavía no hay torneos" description="Crea el primero con el botón Nuevo torneo. Empieza como borrador y nadie más lo ve." />
      )}
    </>
  );
}
