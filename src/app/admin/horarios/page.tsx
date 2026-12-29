import type { Metadata } from "next";
import Link from "next/link";
import { CategoryTabs } from "@/components/category-tabs";
import { DaySchedule, MatchPairs } from "@/components/schedule/day-schedule";
import { LinkTabs } from "@/components/schedule/link-tabs";
import { EmptyState } from "@/components/states";
import { TournamentPicker } from "@/components/tournament-picker";
import { Button } from "@/components/ui/button";
import { dayOf, formatDate, formatTime, formatWeekday, today } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { selectTournament } from "@/modules/admin/select-tournament";
import { requireAdmin } from "@/modules/auth/session";
import { findConflicts, type Conflict } from "@/modules/competition/schedule";
import { getPlanner, type Planner, type ScheduleItem } from "@/modules/competition/schedule-queries";
import { conflictText } from "@/modules/competition/schedule-view";
import { listTournaments } from "@/modules/tournaments/queries";
import { ScheduleForm, type Row } from "./schedule-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Horarios" };

const PATH = "/admin/horarios";
const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export default async function AdminSchedulePage({ searchParams }: PageProps<"/admin/horarios">) {
  await requireAdmin(PATH);
  const query = await searchParams;
  const tournaments = await listTournaments();
  const selected = selectTournament(tournaments, text(query.torneo), today());
  const planner = selected ? await getPlanner(selected.id) : null;
  if (!selected || !planner) {
    return (
      <EmptyState
        title="Todavía no hay torneos"
        description="Crea un torneo y sortea sus categorías. Después podrás asignar aquí las pistas y las horas."
        action={
          <Button asChild>
            <Link href="/admin/torneos/nuevo">Crear el primer torneo</Link>
          </Button>
        }
      />
    );
  }

  const base = `${PATH}?torneo=${selected.slug}`;
  const conflicts = planner.bookings ? findConflicts(planner.bookings, planner.venue) : [];
  const isDayView = text(query.vista) === "dia";
  const activeCourts = planner.courts.filter((court) => court.is_active).length;

  return (
    <>
      <h1 className="headline text-5xl md:text-6xl">Horarios</h1>
      <TournamentPicker tournaments={tournaments} current={selected.slug} basePath={PATH} />

      <div className="mt-6 grid max-w-4xl gap-4">
        <details className="rounded-lg border bg-card" open={planner.minutes === undefined}>
          <summary className="cursor-pointer p-5 font-semibold">
            Duración y descanso
            <span className="ml-2 font-normal text-muted-foreground">
              {planner.minutes === undefined
                ? "Sin decidir"
                : `${planner.minutes} min por partido, ${planner.rest === undefined ? "descanso sin decidir" : `${planner.rest} min de descanso`}`}
            </span>
          </summary>
          <SettingsForm tournamentId={planner.id} minutes={planner.minutes} rest={planner.rest} />
        </details>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {planner.club ? (
            <>
              <span>
                {planner.club.name}: {activeCourts === 1 ? "1 pista disponible" : `${activeCourts} pistas disponibles`}
              </span>
              <Link href={`${PATH}/pistas`} className="text-blue underline underline-offset-4">
                Gestionar pistas
              </Link>
            </>
          ) : (
            <>
              <span>Este torneo no tiene sede. Puedes poner horas, pero no pistas.</span>
              <Link href={`/admin/torneos/${planner.id}`} className="text-blue underline underline-offset-4">
                Elegir sede
              </Link>
            </>
          )}
        </p>
      </div>

      {planner.minutes === undefined ? (
        <p className="mt-6 max-w-4xl rounded-lg border-l-4 border-blue bg-accent p-4">
          Indica cuánto dura cada partido para asignar horas. Sin ese dato no se pueden detectar los conflictos.
        </p>
      ) : (
        <Conflicts conflicts={conflicts} planner={planner} />
      )}

      <div className="mt-8">
        <LinkTabs
          label="Elegir vista"
          current={isDayView ? "dia" : "asignar"}
          items={[
            { key: "asignar", label: "Asignar por categoría", href: base },
            { key: "dia", label: "Ver por día", href: `${base}&vista=dia` },
          ]}
        />
      </div>
      {isDayView ? (
        <DayView planner={planner} conflicts={conflicts} day={text(query.dia)} base={`${base}&vista=dia`} />
      ) : (
        <AssignView planner={planner} slug={text(query.categoria)} base={base} tournamentSlug={selected.slug} />
      )}
    </>
  );
}

function Conflicts({ conflicts, planner }: { conflicts: Conflict[]; planner: Planner }) {
  if (conflicts.length === 0) return null;
  const errors = conflicts.filter(({ severity }) => severity === "error");
  const warnings = conflicts.filter(({ severity }) => severity === "warning");
  const list = (items: Conflict[]) => (
    <ul className="mt-2 grid list-inside list-disc gap-1 text-sm">
      {items.map((conflict, index) => {
        // Se cuenta desde el último partido, que suele ser el que hay que mover.
        const id = conflict.matchIds.at(-1)!;
        return (
          <li key={index}>
            <strong>{planner.labels.match(id)}:</strong> {conflictText(conflict, id, planner.labels)}
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="mt-6 grid max-w-4xl gap-4">
      {errors.length > 0 && (
        <section className="rounded-lg border-l-4 border-destructive bg-card p-5">
          <h2 className="title text-2xl">{errors.length === 1 ? "1 conflicto" : `${errors.length} conflictos`}</h2>
          {list(errors)}
        </section>
      )}
      {warnings.length > 0 && (
        <details className="rounded-lg border-l-4 border-blue bg-accent p-5">
          <summary className="cursor-pointer font-semibold">
            {warnings.length === 1 ? "1 aviso" : `${warnings.length} avisos`}
          </summary>
          {list(warnings)}
        </details>
      )}
    </div>
  );
}

function AssignView({
  planner,
  slug,
  base,
  tournamentSlug,
}: {
  planner: Planner;
  slug?: string;
  base: string;
  tournamentSlug: string;
}) {
  const category =
    planner.categories.find((item) => item.slug === slug) ??
    planner.categories.find(({ items }) => items.length > 0) ??
    planner.categories[0];
  if (!category) {
    return <EmptyState className="mt-6" title="Sin categorías" description="Este torneo aún no tiene categorías." />;
  }

  const available = planner.courts.filter((court) => court.is_active);
  const rows = category.items.map((item): Row => {
    const isDone = item.winner !== null;
    const when = item.at && `${formatDate(item.at)}, ${formatTime(item.at)}`;
    return {
      id: item.id,
      title: item.title,
      pairs: [item.pairA, item.pairB],
      // Un día fuera del torneo no está en la lista: se propone el primero.
      day: item.day && planner.days.includes(item.day) ? item.day : planner.days[0],
      time: item.at ? formatTime(item.at) : "",
      courtId: item.courtId ?? "",
      oldCourt: item.courtId && !planner.venue.courtIds.has(item.courtId) ? item.court : null,
      done: isDone ? ["Terminado", when, item.court].filter(Boolean).join(" · ") : null,
    };
  });

  return (
    <>
      <div className="mt-5">
        <CategoryTabs
          current={category.slug}
          items={planner.categories.map((item) => {
            const missing = item.items.filter(({ at, winner }) => !at && !winner).length;
            return {
              slug: item.slug,
              label: item.shortName,
              href: `${base}&categoria=${item.slug}`,
              note: item.items.length === 0 ? "Sin sortear" : missing === 0 ? "Completo" : `${missing} sin hora`,
            };
          })}
        />
      </div>
      <h2 className="title mb-1 mt-8 text-4xl">{category.name}</h2>
      {category.items.length === 0 ? (
        <EmptyState
          className="mt-4"
          title="Falta el sorteo"
          description="Cuando la categoría tenga cuadro, aquí aparecerán sus partidos para darles hora y pista."
          action={
            <Button asChild>
              <Link href={`/admin/cuadros?torneo=${tournamentSlug}&categoria=${category.slug}`}>Ir a cuadros</Link>
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-5 max-w-prose text-sm text-muted-foreground">
            {category.isDraft
              ? "El cuadro es un borrador: las horas se verán en la web cuando lo publiques."
              : "Al guardar, las horas se ven en la web y se avisa por correo a quienes les cambie la hora o la pista."}
          </p>
          {planner.minutes !== undefined && (
            <ScheduleForm
              key={category.id}
              tournamentId={planner.id}
              version={planner.version}
              days={planner.days.map((value) => ({ value, label: formatWeekday(value) }))}
              courts={available}
              rows={rows}
            />
          )}
        </>
      )}
    </>
  );
}

function DayView({
  planner,
  conflicts,
  day,
  base,
}: {
  planner: Planner;
  conflicts: Conflict[];
  day?: string;
  base: string;
}) {
  const timed = planner.items.filter(({ at }) => at !== null);
  const days = [...new Set([...planner.days, ...timed.map((item) => item.day!)])].sort();
  const now = dayOf(new Date());
  const current =
    days.find((value) => value === day) ??
    days.find((value) => value === now) ??
    days.find((value) => timed.some((item) => item.day === value)) ??
    days[0];
  const items = timed.filter((item) => item.day === current);
  const marked = new Set(conflicts.filter(({ severity }) => severity === "error").flatMap(({ matchIds }) => matchIds));

  return (
    <>
      <div className="mt-5">
        <CategoryTabs
          label="Elegir día"
          current={current}
          items={days.map((value) => {
            const total = timed.filter((item) => item.day === value).length;
            return {
              slug: value,
              label: formatWeekday(value),
              href: `${base}&dia=${value}`,
              note: total === 1 ? "1 partido" : `${total} partidos`,
            };
          })}
        />
      </div>
      <div className="mt-6">
        {items.length === 0 ? (
          <EmptyState title="Ningún partido este día" description="Asigna las horas por categoría y aparecerán aquí." />
        ) : (
          <>
            <div className="lg:hidden">
              <DaySchedule items={items} conflicts={marked} />
            </div>
            <div className="hidden lg:block">
              <CourtGrid items={items} conflicts={marked} courts={planner.courts} />
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Una fila por hora y una columna por pista, para ver los huecos libres. */
function CourtGrid({
  items,
  conflicts,
  courts,
}: {
  items: ScheduleItem[];
  conflicts: ReadonlySet<string>;
  courts: Planner["courts"];
}) {
  const hours = [...new Set(items.map(({ at }) => formatTime(at!)))];
  const known = new Set(courts.map(({ id }) => id));
  const columns: { id: string | null; name: string }[] = courts.filter(
    (court) => court.is_active || items.some(({ courtId }) => courtId === court.id),
  );
  if (items.some(({ courtId }) => !courtId || !known.has(courtId))) columns.unshift({ id: null, name: "Sin pista" });
  return (
    <div role="region" aria-label="Ocupación de las pistas" tabIndex={0} className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full table-fixed text-left text-sm" style={{ minWidth: `${columns.length * 13 + 5}rem` }}>
        <thead className="bg-muted">
          <tr>
            <th scope="col" className="w-20 px-4 py-3 font-semibold text-muted-foreground">
              Hora
            </th>
            {columns.map((column) => (
              <th key={column.id ?? "none"} scope="col" className="px-2 py-3 font-semibold">
                {column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {hours.map((hour) => (
            <tr key={hour} className="align-top">
              <th scope="row" className="title px-4 py-4 text-2xl tabular-nums">
                {hour}
              </th>
              {columns.map((column) => (
                <td key={column.id ?? "none"} className="px-2 py-2">
                  <div className="grid gap-2">
                    {items
                      .filter(({ at, courtId }) => {
                        const id = courtId && known.has(courtId) ? courtId : null;
                        return formatTime(at!) === hour && id === column.id;
                      })
                      .map((item) => (
                        <div
                          key={item.id}
                          className={cn(
                            "rounded-lg border bg-background p-3",
                            conflicts.has(item.id) && "border-2 border-destructive",
                          )}
                        >
                          <p className="mb-1.5 text-xs font-semibold text-blue">
                            {item.category.shortName}, {item.title.toLowerCase()}
                          </p>
                          <MatchPairs item={item} />
                        </div>
                      ))}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
