import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { formatDateRange } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { OUTCOME_LABEL } from "@/modules/competition/view";
import { totalsByPartner, totalsOf, type Totals } from "@/modules/players/history";
import type { PlayerHistory } from "@/modules/players/history-queries";

const titlesText = ({ titles }: Pick<Totals, "titles">) =>
  [
    titles.main > 0 && `${titles.main} de absoluto`,
    titles.consolation > 0 && `${titles.consolation} de consolación`,
  ]
    .filter(Boolean)
    .join(" y ");

/** Totales, compañeros y torneos disputados. Lo usan el área del jugador y el panel. */
export function PlayerHistoryView({ history }: { history: PlayerHistory }) {
  const totals = totalsOf(history);
  const partners = totalsByPartner(history);
  const stats = [
    { label: "Torneos", value: totals.tournaments },
    { label: "Victorias", value: totals.won },
    { label: "Derrotas", value: totals.lost },
    { label: "Finales", value: totals.finals },
    { label: "Títulos", value: totals.titles.main + totals.titles.consolation, note: titlesText(totals) },
  ];

  return (
    <div className="grid gap-10">
      <div>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-5">
          {stats.map(({ label, value, note }) => (
            <div key={label} className="flex flex-col bg-card p-4 last:col-span-2 sm:last:col-span-1">
              <dt className="order-2 text-sm text-muted-foreground">{label}</dt>
              <dd className="title order-1 text-4xl tabular-nums">{value}</dd>
              {note && <dd className="order-3 mt-1 text-xs text-muted-foreground">{note}</dd>}
            </div>
          ))}
        </dl>
        {totals.uncounted > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            {totals.uncounted === 1
              ? "Un partido acabó por abandono o porque una pareja no se presentó. Aparece en la lista, pero no suma victoria ni derrota."
              : `${totals.uncounted} partidos acabaron por abandono o porque una pareja no se presentó. Aparecen en la lista, pero no suman victorias ni derrotas.`}
          </p>
        )}
      </div>

      {partners.length > 0 && (
        <section aria-labelledby="companeros">
          <h2 id="companeros" className="title mb-4 text-3xl">
            Parejas
          </h2>
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Con</TableHead>
                <TableHead>Torneos</TableHead>
                <TableHead>
                  <abbr title="Partidos ganados y perdidos" className="no-underline">
                    G-P
                  </abbr>
                </TableHead>
                <TableHead className="hidden sm:table-cell">Finales</TableHead>
                <TableHead>Títulos</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {partners.map((partner) => (
                <tr key={partner.id}>
                  <TableCell className="font-semibold">{partner.name}</TableCell>
                  <TableCell className="tabular-nums">{partner.tournaments}</TableCell>
                  <TableCell className="tabular-nums">
                    {partner.won}-{partner.lost}
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{partner.finals}</TableCell>
                  <TableCell className="tabular-nums">{partner.titles.main + partner.titles.consolation}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      <section aria-labelledby="torneos-disputados">
        <h2 id="torneos-disputados" className="title mb-4 text-3xl">
          Torneos disputados
        </h2>
        <ol className="grid gap-4">
          {history.map((entry) => (
            <li key={entry.id} className="overflow-hidden rounded-lg border bg-card">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-5">
                <div>
                  <h3 className="title text-2xl">{entry.tournament.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {entry.category.name}, {formatDateRange(entry.tournament.starts_on, entry.tournament.ends_on)}
                  </p>
                  {entry.partner && (
                    <p className="mt-1 text-sm">
                      Con <strong>{entry.partner.name}</strong>
                    </p>
                  )}
                </div>
                {entry.placement && (
                  <Badge variant={entry.titles.length > 0 ? "default" : entry.finals.length > 0 ? "info" : "neutral"}>
                    {entry.placement}
                  </Badge>
                )}
              </div>
              {entry.matches.length > 0 ? (
                <>
                  <ul className="divide-y border-t">
                    {entry.matches.map((match) => (
                      <li
                        key={match.id}
                        className={cn(
                          "flex items-center gap-4 border-l-4 py-3 pl-4 pr-5 text-sm",
                          match.won ? "border-l-lime" : "border-l-transparent",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-muted-foreground">{match.title}</p>
                          <p>{match.rival}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">{match.won ? "Victoria" : "Derrota"}</p>
                          <p className="tabular-nums text-muted-foreground">
                            {[
                              match.sets.map(({ a, b }) => `${a}-${b}`).join(" "),
                              match.outcome !== "played" && OUTCOME_LABEL[match.outcome].toLowerCase(),
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="border-t px-5 py-3 text-sm">
                    <Link
                      href={`/torneos/${entry.tournament.slug}/cuadros?categoria=${entry.category.slug}`}
                      className="text-blue underline underline-offset-4"
                    >
                      Ver el cuadro
                    </Link>
                  </p>
                </>
              ) : (
                <p className="border-t px-5 py-4 text-sm text-muted-foreground">Sin resultados anotados.</p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
