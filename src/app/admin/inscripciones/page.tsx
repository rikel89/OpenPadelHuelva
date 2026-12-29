import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { CategoryTabs } from "@/components/category-tabs";
import { EmptyState } from "@/components/states";
import { TournamentPicker } from "@/components/tournament-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { formatDate, today } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { listRegistrations } from "@/modules/admin/queries";
import { selectTournament } from "@/modules/admin/select-tournament";
import { requireAdmin } from "@/modules/auth/session";
import { REGISTRATION_STATUS } from "@/modules/labels";
import { listTournaments } from "@/modules/tournaments/queries";
import { RegistrationActions } from "./registration-actions";

export const metadata: Metadata = { title: "Inscripciones" };

const confirmedText = (count: number) => (count === 1 ? "1 pareja" : `${count} parejas`);

export default async function AdminRegistrationsPage({
  searchParams,
}: PageProps<"/admin/inscripciones">) {
  await requireAdmin("/admin/inscripciones");
  const { torneo, categoria } = await searchParams;
  const tournaments = await listTournaments();
  const selected = selectTournament(
    tournaments,
    typeof torneo === "string" ? torneo : undefined,
    today(),
  );
  const registrations = selected ? await listRegistrations(selected.id) : [];
  const confirmed = registrations.filter((row) => row.status === "confirmed");
  const canSubstitute = selected !== undefined && !["finished", "archived", "cancelled"].includes(selected.status);
  const categories = [
    ...new Map(
      registrations.map(({ tournament_categories: { categories: category } }) => [category.slug, category]),
    ).values(),
  ].sort((a, b) => a.sort_order - b.sort_order);
  const category = categories.find(({ slug }) => slug === categoria);
  const visible = category
    ? registrations.filter((row) => row.tournament_categories.categories.slug === category.slug)
    : registrations;
  const path = `/admin/inscripciones?torneo=${selected?.slug}`;
  const total = (rows: typeof registrations) =>
    formatCents(rows.reduce((sum, row) => sum + row.price_cents, 0));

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
      {confirmed.length > 0 && (
        <p className="mt-6 text-lg">
          <strong>{total(confirmed.filter((row) => row.isPaid))}</strong> cobrados y{" "}
          <strong>{total(confirmed.filter((row) => !row.isPaid))}</strong> por cobrar
        </p>
      )}
      {selected && registrations.length > 0 && (
        <div className="mt-5">
          <div className="flex flex-wrap gap-3">
            {[
              { list: "inscritos", label: "Inscritos en Excel" },
              { list: "cobros", label: "Cobros en Excel" },
            ].map(({ list, label }) => (
              <Button key={list} asChild variant="outline">
                <a href={`/admin/inscripciones/exportar?torneo=${selected.slug}&lista=${list}`}>
                  <Download aria-hidden />
                  {label}
                </a>
              </Button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            El de inscritos lleva teléfonos y correos: compártelo solo con la organización.
          </p>
        </div>
      )}
      {categories.length > 1 && (
        <div className="mt-6">
          <CategoryTabs
            current={category?.slug ?? ""}
            items={[
              { slug: "", label: "Todas", href: path, note: confirmedText(confirmed.length) },
              ...categories.map((item) => ({
                slug: item.slug,
                label: item.short_name,
                href: `${path}&categoria=${item.slug}`,
                note: confirmedText(
                  confirmed.filter((row) => row.tournament_categories.categories.slug === item.slug).length,
                ),
              })),
            ]}
          />
        </div>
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
                <TableHead className="hidden sm:table-cell">Estado</TableHead>
                <TableHead>Cobro</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {visible.map((row) => {
                const status = REGISTRATION_STATUS[row.status];
                const categoryName = row.tournament_categories.categories.short_name;
                return (
                  <tr key={row.id}>
                    <TableCell>
                      <span className="font-semibold">{row.pair}</span>
                      <span className="mt-1 block text-xs text-muted-foreground md:hidden">
                        {categoryName}, {formatCents(row.price_cents)}
                      </span>
                      {canSubstitute && row.status === "confirmed" && (
                        <Link
                          href={`/admin/inscripciones/${row.id}`}
                          aria-label={`Sustituir a un jugador de ${row.pair}`}
                          className="mt-1 block w-fit text-xs text-blue underline underline-offset-4"
                        >
                          Sustituir a un jugador
                        </Link>
                      )}
                      {row.toReview.map(({ playerId, name }) => (
                        <span key={playerId} className="mt-1 block text-xs font-semibold text-[#5c3d00]">
                          Los datos de {name} no coinciden con su ficha.{" "}
                          <Link href={`/admin/jugadores/${playerId}`} className="underline underline-offset-4">
                            Revisar
                          </Link>
                        </span>
                      ))}
                      {row.notes && (
                        <span className="mt-1 block max-w-prose whitespace-pre-line break-words text-xs text-muted-foreground">
                          {row.notes}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{categoryName}</TableCell>
                    <TableCell className="hidden whitespace-nowrap lg:table-cell">{row.reference}</TableCell>
                    <TableCell className="hidden tabular-nums lg:table-cell">
                      {formatDate(row.created_at)}
                    </TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">
                      {formatCents(row.price_cents)}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant={status.variant}>{status.text}</Badge>
                    </TableCell>
                    <TableCell>
                      {row.status === "confirmed" ? (
                        <>
                          {row.isPaid && (
                            <Badge variant="info" className="mb-2">
                              Pagada
                            </Badge>
                          )}
                          <RegistrationActions
                            id={row.id}
                            pair={row.pair}
                            isPaid={row.isPaid}
                            isFree={row.price_cents === 0}
                          />
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground sm:hidden">{status.text}</span>
                      )}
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
