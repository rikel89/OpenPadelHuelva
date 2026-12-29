import type { Metadata } from "next";
import Link from "next/link";
import { Settings } from "lucide-react";
import { EmptyState, OccupancyBar } from "@/components/states";
import { TournamentPicker } from "@/components/tournament-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { formatDate, formatDateRange, formatTime, today } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { getDashboard } from "@/modules/admin/queries";
import { selectTournament } from "@/modules/admin/select-tournament";
import { requireAdmin } from "@/modules/auth/session";
import { provisionalRules, resolveRules, RULE_LABELS, undecidedRules } from "@/modules/competition/rules";
import { unbroken } from "@/modules/competition/view";
import { TOURNAMENT_STATUS } from "@/modules/labels";
import { countEmails } from "@/modules/notifications/queries";
import { getTournamentBySlug, listTournaments } from "@/modules/tournaments/queries";

export const metadata: Metadata = { title: { absolute: "Resumen | Administración" } };

export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const { torneo } = await searchParams;
  const tournaments = await listTournaments();
  const selected = selectTournament(
    tournaments,
    typeof torneo === "string" ? torneo : undefined,
    today(),
  );

  if (!selected) {
    return (
      <EmptyState
        title="Todavía no hay torneos"
        description="Cuando exista el primer torneo, aquí verás sus inscripciones, cobros y partidos."
        action={
          <Button asChild>
            <Link href="/admin/torneos/nuevo">Crear el primer torneo</Link>
          </Button>
        }
      />
    );
  }

  const [dashboard, detail, unsentEmails] = await Promise.all([
    getDashboard(selected.id),
    getTournamentBySlug(selected.slug),
    countEmails(selected.id),
  ]);
  const status = TOURNAMENT_STATUS[selected.status];
  const rules = resolveRules(detail?.rules ?? {});
  const provisional = provisionalRules(detail?.rules ?? {});
  const undecided = [...undecidedRules(rules), ...provisional];
  // Solo interesa mientras aún se pueden sumar parejas.
  const minPairs = selected.status === "published" ? (rules.minPairs ?? 0) : 0;

  const stats = [
    { label: "Parejas confirmadas", value: dashboard.confirmedPairs },
    { label: "Jugadores", value: dashboard.confirmedPairs * 2 },
    { label: "Parejas que han pagado", value: dashboard.confirmedPayments },
    { label: "Recaudación", value: formatCents(dashboard.revenueCents) },
    { label: "Partidos jugados", value: `${dashboard.finishedMatches} de ${dashboard.matchCount}` },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="headline text-5xl md:text-6xl">{selected.name}</h1>
        <Badge variant={status.variant}>{status.text}</Badge>
        <Button asChild className="sm:ml-auto">
          <Link href={`/admin/torneos/${selected.id}`}>
            <Settings aria-hidden />
            Gestionar torneo
          </Link>
        </Button>
      </div>
      <p className="mt-2 text-muted-foreground">
        {formatDateRange(selected.starts_on, selected.ends_on)}
      </p>
      <TournamentPicker tournaments={tournaments} current={selected.slug} basePath="/admin" />

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-5">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse justify-end bg-card p-4 last:col-span-2 lg:last:col-span-1">
            <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="title text-4xl tabular-nums max-[360px]:text-3xl">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm">
        <Link
          href={`/admin/avisos?torneo=${selected.slug}`}
          className={unsentEmails > 0 ? "font-semibold text-destructive underline underline-offset-4" : "text-blue underline underline-offset-4"}
        >
          {unsentEmails === 0
            ? "Ver los avisos por correo"
            : unsentEmails === 1
              ? "1 aviso por correo no ha salido"
              : `${unsentEmails} avisos por correo no han salido`}
        </Link>
        <Link
          href="/acceso/contrasena?next=/admin"
          className="ml-6 text-blue underline underline-offset-4 md:hidden"
        >
          Cambiar contraseña
        </Link>
      </p>

      {undecided.length > 0 && (
        <section className="mt-6 rounded-lg border-l-4 border-blue bg-accent p-5">
          <h2 className="title text-2xl">Reglas por decidir</h2>
          <ul className="mt-2 list-inside list-disc text-sm sm:columns-2 lg:columns-3">
            {undecided.map((key) => (
              <li key={key}>{RULE_LABELS[key]}{provisional.includes(key) && " (se aplica un valor provisional)"}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10" aria-labelledby="ocupacion">
        <h2 id="ocupacion" className="title mb-4 text-3xl">
          Categorías
        </h2>
        {dashboard.categories.length > 0 ? (
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Categoría</TableHead>
                <TableHead>Confirmadas</TableHead>
                <TableHead className="w-2/5">Ocupación</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {dashboard.categories.map((row) => (
                <tr key={row.id}>
                  <TableCell className="font-semibold">
                    <Link
                      href={`/admin/cuadros?torneo=${selected.slug}&categoria=${row.slug}`}
                      className="text-blue underline underline-offset-4"
                    >
                      {row.name}
                    </Link>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.confirmed} / {row.capacity}
                    {row.confirmed < minPairs && (
                      <span className="block text-xs text-muted-foreground">
                        {minPairs - row.confirmed === 1 ? "Falta" : "Faltan"} {minPairs - row.confirmed} para
                        el mínimo
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <OccupancyBar taken={row.confirmed} capacity={row.capacity} />
                  </TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState title="Sin categorías" description="Este torneo aún no tiene categorías asignadas." />
        )}
      </section>

      <section className="mt-10" aria-labelledby="partidos">
        <h2 id="partidos" className="title mb-4 text-3xl">
          Próximos partidos
        </h2>
        {dashboard.upcoming.length > 0 ? (
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Hora</TableHead>
                <TableHead>Partido</TableHead>
                <TableHead className="hidden sm:table-cell">Categoría</TableHead>
                <TableHead className="hidden sm:table-cell">Pista</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {dashboard.upcoming.map((match) => (
                <tr key={match.id}>
                  <TableCell className="tabular-nums">
                    {match.scheduledAt && (
                      <>
                        <span className="font-semibold">{formatTime(match.scheduledAt)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {formatDate(match.scheduledAt)}
                        </span>
                      </>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="mb-1 block text-xs text-muted-foreground sm:hidden">
                      {match.category}, {match.court}
                    </span>
                    <span className="block">{unbroken(match.pairA)}</span>
                    <span className="block max-sm:mt-1.5 max-sm:border-t max-sm:pt-1.5">{unbroken(match.pairB)}</span>
                    <Link
                      href={`/admin/cuadros?torneo=${selected.slug}&categoria=${match.categorySlug}&partido=${match.id}#resultado`}
                      aria-label={`Anotar resultado de ${match.pairA} contra ${match.pairB}`}
                      className="mt-1 block w-fit text-xs text-blue underline underline-offset-4"
                    >
                      Anotar resultado
                    </Link>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{match.category}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant="info">{match.court}</Badge>
                  </TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            title="No hay partidos programados"
            description="Aparecerán aquí cuando se publique el cuadro y se asignen horarios."
          />
        )}
      </section>
    </>
  );
}
