import Image from "next/image";
import Link from "next/link";
import { placesText } from "@/components/category-places";
import { TournamentPoster } from "@/components/tournament-poster";
import { formatDateRange } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { tournamentWindow } from "@/modules/registrations/eligibility";
import type { getAvailability, getTournamentBySlug, listPublicTournaments } from "@/modules/tournaments/queries";
import { groupByGender, stageText } from "@/modules/tournaments/showcase";
import brand from "./assets/brand.webp";
import { Toggle } from "./toggle";
import styles from "./landing.module.css";

type Tournament = NonNullable<Awaited<ReturnType<typeof getTournamentBySlug>>>;
type Availability = Awaited<ReturnType<typeof getAvailability>>;
type TournamentSummary = Awaited<ReturnType<typeof listPublicTournaments>>[number];

/** Categorías con las que empieza el circuito. Solo se enseñan mientras no haya un torneo publicado. */
export const INITIAL_CATEGORIES = [
  { gender: "male" as const, name: "2ª categoría" },
  { gender: "male" as const, name: "3ª categoría" },
  { gender: "male" as const, name: "4ª categoría" },
  { gender: "male" as const, name: "5ª categoría" },
  { gender: "female" as const, name: "2ª / 3ª categoría" },
  { gender: "female" as const, name: "4ª / 5ª categoría" },
];

const clubText = (club: TournamentSummary["clubs"]) =>
  club ? `${club.name}, ${club.city}` : "Sede por confirmar";

export function TournamentSection({
  tournament,
  availability,
  others,
  playerPath,
}: {
  tournament: Tournament | null;
  availability: Availability;
  others: TournamentSummary[];
  playerPath: string;
}) {
  const now = new Date();
  return (
    <section id="torneos" className={styles.section}>
      <div className={styles.wrap}>
        <div className={styles.sectionHead}>
          <div>
            <div className={styles.kicker}>Próximas competiciones</div>
            <h2>
              Tu siguiente partido
              <br /> empieza aquí.
            </h2>
          </div>
          <p>
            Encuentra tu categoría, forma tu pareja y descubre cada convocatoria del calendario de Open Pádel
            Huelva.
          </p>
        </div>
        {tournament ? (
          <TournamentCard tournament={tournament} availability={availability} />
        ) : (
          <UpcomingCard playerPath={playerPath} />
        )}
        {others.length > 0 && (
          <div className={styles.others}>
            <h3>Siguientes torneos</h3>
            <ul>
              {others.map((other) => (
                <li key={other.id}>
                  <Link href={`/torneos/${other.slug}`}>
                    <span className={styles.otherName}>
                      <strong>{other.name}</strong>
                      <span className={styles.tag}>{stageText(other, now)}</span>
                    </span>
                    <span className={styles.meta}>
                      <span>{formatDateRange(other.starts_on, other.ends_on)}</span>
                      <span>{clubText(other.clubs)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Link href="/torneos" className={styles.allTournaments}>
          Ver todos los torneos
        </Link>
      </div>
    </section>
  );
}

function BrandArt() {
  return (
    <div className={styles.eventArt}>
      <Image
        src={brand}
        alt="Open Pádel Huelva"
        sizes="(max-width: 700px) 100vw, 420px"
        quality={90}
      />
    </div>
  );
}

function TournamentCard({ tournament, availability }: { tournament: Tournament; availability: Availability }) {
  const now = new Date();
  const path = `/torneos/${tournament.slug}`;
  const stage = tournamentWindow(tournament, now);
  const isOpen = stage === "open";
  // Cuando ya no se inscribe nadie, cada categoría lleva a su cuadro en vez de enseñar plazas y precio.
  const showsPlaces = isOpen || stage === "not_open_yet";
  const categoryLink = (category: Tournament["tournament_categories"][number], available: number) => {
    const { slug, name } = category.categories;
    const price = formatCents(category.price_cents);
    if (showsPlaces) {
      const details = `${price} · ${placesText(available, category.is_open)}`;
      const canJoin = isOpen && category.is_open && available > 0;
      const href = canJoin ? `${path}/inscripcion?categoria=${category.id}` : null;
      return { details, canJoin, href, label: `Inscribirse en ${name}: ${details}` };
    }
    const hasDraw = category.draws.some(({ status }) => status === "published");
    return {
      details: hasDraw ? "Ver cuadro" : "Sorteo pendiente",
      canJoin: false,
      href: hasDraw ? `${path}/cuadros?categoria=${slug}` : null,
      label: `Ver el cuadro de ${name}`,
    };
  };
  const categories = tournament.tournament_categories
    .toSorted((a, b) => a.categories.sort_order - b.categories.sort_order)
    .map((category) => {
      const available = availability.get(category.id)?.available ?? 0;
      return {
        id: category.id,
        gender: category.categories.gender,
        name: category.categories.name,
        shortName: category.categories.short_name,
        ...categoryLink(category, available),
      };
    });
  const canJoin = categories.some((category) => category.canJoin);
  const hasDraws = tournament.tournament_categories.some(({ draws }) =>
    draws.some(({ status }) => status === "published"),
  );

  return (
    <article className={styles.event}>
      {tournament.poster ? (
        <div className={cn(styles.eventArt, styles.eventPoster)}>
          <TournamentPoster
            poster={tournament.poster}
            name={tournament.name}
            sizes="(max-width: 700px) 100vw, 420px"
          />
        </div>
      ) : (
        <BrandArt />
      )}
      <div className={styles.eventBody}>
        <div className={styles.tag}>{stageText(tournament, now)}</div>
        <h3>{tournament.name}</h3>
        <div className={styles.meta}>
          <span>{clubText(tournament.clubs)}</span>
          <span>{formatDateRange(tournament.starts_on, tournament.ends_on)}</span>
        </div>
        {tournament.description && <p>{tournament.description}</p>}
        <div className={styles.eventActions}>
          {canJoin && (
            <Link href={`${path}/inscripcion`} className={cn(styles.btn, styles.navy)}>
              Inscribir pareja
            </Link>
          )}
          <Link href={path} className={cn(styles.btn, canJoin ? styles.soft : styles.navy)}>
            Ver torneo
          </Link>
          {hasDraws && (
            <Link href={`${path}/cuadros`} className={cn(styles.btn, styles.soft)}>
              Ver cuadros
            </Link>
          )}
        </div>
      </div>
      <div className={styles.eventFormats}>
        <h4>{canJoin ? "Elige tu categoría" : "Categorías"}</h4>
        {categories.length > 0 ? (
          <>
            <Toggle
              label="Modalidad"
              options={groupByGender(categories).map((group) => ({
                id: group.gender,
                label: group.label,
                content: (
                  <ul className={styles.categories}>
                    {group.categories.map((category) => (
                      <li key={category.id} className={styles.categoryRow}>
                        {category.href ? (
                          <Link
                            href={category.href}
                            className={styles.chip}
                            aria-label={category.label}
                          >
                            {category.shortName} <small>{category.details}</small>
                          </Link>
                        ) : (
                          <span className={styles.chip}>
                            {category.shortName} <small>{category.details}</small>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ),
              }))}
            />
            {showsPlaces && <small>Precio por pareja. Se paga el día del torneo.</small>}
          </>
        ) : (
          <small>La organización todavía no ha publicado las categorías.</small>
        )}
      </div>
    </article>
  );
}

/** Sin torneos publicados: se anuncia la convocatoria sin inventar fechas, sede ni precios. */
function UpcomingCard({ playerPath }: { playerPath: string }) {
  return (
    <article className={styles.event}>
      <BrandArt />
      <div className={styles.eventBody}>
        <div className={styles.tag}>Próxima convocatoria</div>
        <h3>Open Pádel Huelva</h3>
        <div className={styles.meta}>
          <span>Huelva, España</span>
          <span>Fechas por confirmar</span>
        </div>
        <p>
          Competición por parejas para diferentes niveles de juego. La próxima convocatoria incluirá la sede,
          fechas, premios y condiciones de inscripción.
        </p>
        <div className={styles.eventActions}>
          <Link href={playerPath} className={cn(styles.btn, styles.navy)}>
            Consultar plataforma
          </Link>
        </div>
      </div>
      <div className={styles.eventFormats}>
        <h4>Elige tu categoría</h4>
        <Toggle
          label="Modalidad"
          options={groupByGender(INITIAL_CATEGORIES).map((group) => ({
            id: group.gender,
            label: group.label,
            content: (
              <ul className={styles.categories}>
                {group.categories.map(({ name }) => (
                  <li key={name} className={styles.chip}>
                    {name}
                  </li>
                ))}
              </ul>
            ),
          }))}
        />
        <small>Categorías iniciales, sujetas a confirmación.</small>
      </div>
    </article>
  );
}
