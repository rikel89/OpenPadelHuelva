import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { TournamentPicker } from "@/components/tournament-picker";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { listRegistrations } from "@/modules/admin/queries";
import { selectTournament } from "@/modules/admin/select-tournament";
import { requireAdmin } from "@/modules/auth/session";
import { registrationLabel } from "@/modules/labels";
import { listTournaments } from "@/modules/tournaments/queries";

export const metadata: Metadata = { title: "Inscripciones" };

export default async function AdminRegistrationsPage({
  searchParams,
}: PageProps<"/admin/inscripciones">) {
  await requireAdmin("/admin/inscripciones");
  const { torneo } = await searchParams;
  const tournaments = await listTournaments();
  const selected = selectTournament(
    tournaments,
    typeof torneo === "string" ? torneo : undefined,
    new Date().toISOString().slice(0, 10),
  );
  const now = new Date();
  const registrations = selected ? await listRegistrations(selected.id) : [];

  return (
    <>
      <h1 className="headline text-5xl md:text-6xl">Inscripciones</h1>
      {selected && (
        <TournamentPicker
          tournaments={tournaments}
          current={selected.slug}
          basePath="/admin/inscripciones"
        />
      )}
      <div className="mt-6">
        {registrations.length > 0 ? (
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Pareja</TableHead>
                <TableHead className="hidden md:table-cell">Categoría</TableHead>
                <TableHead className="hidden lg:table-cell">Referencia</TableHead>
                <TableHead className="hidden lg:table-cell">Fecha</TableHead>
                <TableHead className="hidden md:table-cell">Importe</TableHead>
                <TableHead>Estado</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {registrations.map((row) => {
                const status = registrationLabel(row, now);
                const category = row.tournament_categories.categories.short_name;
                const manual = row.payments.some((p) => p.method === "manual" && p.status === "succeeded");
                return (
                  <tr key={row.id}>
                    <TableCell>
                      <span className="font-semibold">{row.pair}</span>
                      <span className="mt-1 block text-xs text-muted-foreground md:hidden">{category}</span>
                      {row.registration_submissions.some((s) => s.needs_review) && (
                        <span className="mt-1 block text-xs font-semibold text-[#5c3d00]">
                          Los datos enviados no coinciden con el perfil
                        </span>
                      )}
                      {row.close_reason === "paid_without_place" && (
                        <span className="mt-1 block text-xs font-semibold text-destructive">
                          Pagada sin plaza: el cobro llegó tarde y hay que resolverlo con la pareja
                        </span>
                      )}
                      {row.notes && (
                        <span className="mt-1 block max-w-prose whitespace-pre-line break-words text-xs text-muted-foreground">
                          {row.notes}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{category}</TableCell>
                    <TableCell className="hidden lg:table-cell">{row.reference}</TableCell>
                    <TableCell className="hidden tabular-nums lg:table-cell">
                      {formatDate(row.created_at)}
                    </TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">
                      {formatCents(row.price_cents)}
                      {manual && <span className="block text-xs text-muted-foreground">Cobro manual</span>}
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
          <EmptyState
            title="Sin inscripciones"
            description="Las parejas que se inscriban en este torneo aparecerán aquí."
          />
        )}
      </div>
    </>
  );
}
