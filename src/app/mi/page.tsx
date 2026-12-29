import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, Check, History, LogOut, MapPin } from "lucide-react";
import { CourtSurface } from "@/components/brand/court-surface";
import { LiveUpdates } from "@/components/live-updates";
import { EmptyState } from "@/components/states";
import { TournamentPoster } from "@/components/tournament-poster";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateRange, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { signOut } from "@/modules/auth/actions";
import { isOnlyAdmin } from "@/modules/auth/area";
import { requireUser } from "@/modules/auth/session";
import { liveUpdates } from "@/modules/competition/live";
import { unbroken } from "@/modules/competition/view";
import { roundName } from "@/modules/competition/rounds";
import { BRACKET_LABEL, REGISTRATION_STATUS } from "@/modules/labels";
import {
  getMyDraw,
  getMyPlayer,
  getMyRegistrations,
  withPairs,
  type MyRegistration,
} from "@/modules/players/queries";

export const metadata: Metadata = { title: "Mi competición" };

export default async function PlayerPage() {
  const user = await requireUser("/mi");
  if (isOnlyAdmin(user)) redirect("/admin");
  const player = await getMyPlayer(user.id);
  const all = player ? await getMyRegistrations(player.player_id) : [];
  // Los torneos terminados se consultan en el historial.
  const active = all.filter(
    ({ tournament_categories: { tournaments } }) => !["finished", "archived"].includes(tournaments.status),
  );
  const registrations = (await withPairs(active)).sort((a, b) => playOrder(a).localeCompare(playOrder(b)));

  return (
    <>
      <LiveUpdates
        {...liveUpdates(registrations.map((registration) => registration.tournament_categories.tournaments))}
        hidden
      />
      <CourtSurface line={false}>
        <div className="mx-auto flex max-w-3xl items-end justify-between gap-4 px-4 pb-16 pt-10 max-[360px]:gap-0 md:px-6">
          <div className="min-w-0">
            <h1 className="headline text-6xl md:text-7xl">Mi competición</h1>
            <p className="mt-3 text-white/85">{player ? `Hola, ${player.first_name}` : user.email}</p>
            <p className="mt-2 text-sm">
              <Link href="/acceso/contrasena?next=/mi" className="inline-block py-1 text-white underline underline-offset-4">
                Cambiar contraseña
              </Link>
            </p>
            {(user.isAdmin || all.length > 0) && (
              <div className="mt-5 flex flex-wrap gap-3">
                {user.isAdmin && (
                  <Button asChild>
                    <Link href="/admin">Ir a administración</Link>
                  </Button>
                )}
                {all.length > 0 && (
                  <Button asChild variant="outline">
                    <Link href="/mi/historial">
                      <History aria-hidden />
                      Mi historial
                    </Link>
                  </Button>
                )}
              </div>
            )}
          </div>
          <form action={signOut}>
            <Button type="submit" variant="ghost-dark" className="max-sm:-mr-3 max-sm:px-3" aria-label="Cerrar sesión">
              <LogOut aria-hidden />
              <span className="max-sm:hidden">Cerrar sesión</span>
            </Button>
          </form>
        </div>
      </CourtSurface>
      <div className="mx-auto -mt-8 grid max-w-3xl gap-8 px-4 pb-10 md:px-6">
        {registrations.length > 0 ? (
          registrations.map((registration) => (
            <RegistrationPanel key={registration.id} registration={registration} />
          ))
        ) : (
          <EmptyState
            className="border-solid bg-card"
            title={all.length > 0 ? "No tienes torneos por jugar" : "Aún no tienes inscripciones"}
            description={
              all.length > 0
                ? "Tus resultados anteriores están en tu historial."
                : `No hay ninguna pareja inscrita con ${user.email}. Si te inscribiste con otro correo, entra con ese.`
            }
            action={
              <Button asChild>
                <Link href="/torneos">Ver torneos</Link>
              </Button>
            }
          />
        )}
      </div>
    </>
  );
}

/** Primero lo que se juega antes; al final, las inscripciones que ya no valen y los torneos cancelados. */
function playOrder({ status, tournament_categories: { tournaments } }: MyRegistration): string {
  const isOn = status === "confirmed" && tournaments.status !== "cancelled";
  return `${isOn ? 0 : 1} ${tournaments.starts_on}`;
}

async function RegistrationPanel({ registration }: { registration: MyRegistration }) {
  const status = REGISTRATION_STATUS[registration.status];
  const { categories: category, tournaments: tournament } = registration.tournament_categories;
  const draw = registration.status === "confirmed" ? await getMyDraw(registration.id, registration.pairs) : null;

  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="relative rounded-lg border bg-card p-5">
        <div className="flex items-start justify-between gap-5">
          <div className="min-w-0">
            <Badge variant={status.variant}>
              {registration.status === "confirmed" && <Check aria-hidden />}
              {status.text}
            </Badge>
            <h2 className="title mt-3 text-3xl">{tournament.name}</h2>
            <p className="mt-1 text-muted-foreground">
              {formatDateRange(tournament.starts_on, tournament.ends_on)}
            </p>
            <p className="mt-4 font-semibold">{registration.pair}</p>
            <p className="text-sm text-muted-foreground">{category.short_name}</p>
            <p className="mt-4 text-sm text-muted-foreground">Referencia {registration.reference}</p>
          </div>
          {tournament.poster && (
            <TournamentPoster
              poster={tournament.poster}
              name={tournament.name}
              sizes="(min-width: 640px) 128px, 88px"
              loading="eager"
              className="h-auto max-h-48 w-22 shrink-0 rounded-md border object-cover object-top sm:w-32"
            />
          )}
        </div>
        {registration.status === "confirmed" && (
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild variant="secondary">
              <Link href={`/mi/torneos/${tournament.slug}`}>Parejas, premios y normativa</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/inscripcion/${registration.access_token}`}>Ver la inscripción</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/torneos/${tournament.slug}`}>Página del torneo</Link>
            </Button>
          </div>
        )}
      </div>

      {draw?.next && (
        <section className="on-dark rounded-lg bg-navy p-5 text-white">
          <h3 className="title text-2xl">Próximo partido</h3>
          <div className="mt-4 grid items-center justify-items-center gap-3 text-center text-lg font-semibold leading-snug sm:grid-cols-[1fr_auto_1fr]">
            <p>{unbroken(registration.pair)}</p>
            <span className="headline -skew-x-12 bg-lime px-3 py-2 text-xl text-navy">vs</span>
            <p>{draw.rival && unbroken(draw.rival)}</p>
          </div>
          <ul className="mt-5 flex flex-wrap justify-center gap-x-8 gap-y-2 border-t border-white/20 pt-4 [&_svg]:size-5">
            <li className="flex items-center gap-2">
              <CalendarDays aria-hidden />
              {draw.next.at ? `${formatDate(draw.next.at)}, ${formatTime(draw.next.at)}` : "Hora por confirmar"}
            </li>
            <li className="flex items-center gap-2">
              <MapPin aria-hidden />
              {[draw.next.court ?? "Pista por confirmar", tournament.clubs?.name].filter(Boolean).join(", ")}
            </li>
          </ul>
          {(draw.ifWins || draw.ifLoses) && (
            <dl className="mt-4 grid gap-2 border-t border-white/20 pt-4 text-sm sm:grid-cols-2">
              {[
                { label: "Si ganáis", match: draw.ifWins },
                { label: "Si perdéis", match: draw.ifLoses },
              ].map(
                ({ label, match }) =>
                  match && (
                    <div key={label}>
                      <dt className="font-semibold">
                        {label}: {match.title.toLowerCase()}
                      </dt>
                      <dd className="text-white/85">
                        {match.at ? `${formatDate(match.at)}, ${formatTime(match.at)}` : "Hora por confirmar"}
                        {match.court && `, ${match.court}`}
                      </dd>
                    </div>
                  ),
              )}
            </dl>
          )}
        </section>
      )}

      {draw?.current && (
        <section className="rounded-lg border bg-card p-5">
          <h3 className="title text-2xl">Cuadro {BRACKET_LABEL[draw.current.bracket].toLowerCase()}</h3>
          <ol className="mt-5 flex">
            {Array.from({ length: draw.totalRounds }, (_, index) => {
              const round = index + 1;
              const isCurrent = round === draw.current?.round;
              const reached = round <= (draw.current?.round ?? 0);
              return (
                <li
                  key={round}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "flex-1 border-t-4 pt-3 text-sm",
                    reached ? "border-blue" : "border-muted text-muted-foreground",
                    isCurrent && "font-semibold",
                  )}
                >
                  {roundName(round, draw.totalRounds)}
                </li>
              );
            })}
          </ol>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href={`/torneos/${tournament.slug}/cuadros?categoria=${category.slug}`}>Ver el cuadro</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/torneos/${tournament.slug}/horarios?categoria=${category.slug}`}>Ver los horarios</Link>
            </Button>
          </div>
        </section>
      )}
    </article>
  );
}
