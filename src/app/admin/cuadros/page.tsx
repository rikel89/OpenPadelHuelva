import type { Metadata } from "next";
import Link from "next/link";
import { BracketView } from "@/components/bracket/bracket-view";
import { CategoryTabs } from "@/components/category-tabs";
import { EmptyState } from "@/components/states";
import { TournamentPicker } from "@/components/tournament-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { today } from "@/lib/dates";
import { selectTournament } from "@/modules/admin/select-tournament";
import { requireAdmin } from "@/modules/auth/session";
import { drawProblem } from "@/modules/competition/draw-check";
import { getDraw, listConfirmedPairs, listDrawCategories, type Draw, type DrawCategory } from "@/modules/competition/queries";
import { competitionRulesSchema, provisionalRules, resolveRules, rulesInForce, type RuleKey } from "@/modules/competition/rules";
import { FORMATS, formatOf } from "@/modules/competition/rules-form";
import { getTournamentBySlug, getVisiblePairs, listTournaments } from "@/modules/tournaments/queries";
import { DrawActions } from "./draw-actions";
import { ResultForm } from "./result-form";
import { RulesForm } from "./rules-form";
import { SwapForm } from "./swap-form";

export const metadata: Metadata = { title: "Cuadros" };

const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);
const toChoice = (value: boolean | undefined) => (value === undefined ? "" : value ? "yes" : "no");
/** Texto de la opción que deja la regla como está para todos los torneos. */
function byDefault(key: RuleKey, value: string | undefined) {
  if (value === undefined) return "Sin decidir";
  return provisionalRules({}).includes(key) ? `Provisional, por confirmar: ${value}` : `Lo habitual: ${value}`;
}
const yesNo = (value: boolean | undefined) => (value === undefined ? undefined : value ? "sí" : "no");

export default async function AdminDrawsPage({ searchParams }: PageProps<"/admin/cuadros">) {
  await requireAdmin("/admin/cuadros");
  const query = await searchParams;
  const tournaments = await listTournaments();
  const selected = selectTournament(tournaments, text(query.torneo), today());
  if (!selected) {
    return (
      <EmptyState
        title="Todavía no hay torneos"
        description="Crea un torneo con sus categorías. Cuando tengan parejas confirmadas, aquí podrás sortearlas."
        action={
          <Button asChild>
            <Link href="/admin/torneos/nuevo">Crear el primer torneo</Link>
          </Button>
        }
      />
    );
  }

  const [tournament, categories] = await Promise.all([
    getTournamentBySlug(selected.slug),
    listDrawCategories(selected.id),
  ]);
  const category = categories.find(({ slug }) => slug === text(query.categoria)) ?? categories[0];
  const base = `/admin/cuadros?torneo=${selected.slug}`;

  return (
    <>
      <h1 className="headline text-5xl md:text-6xl">Cuadros</h1>
      <TournamentPicker tournaments={tournaments} current={selected.slug} basePath="/admin/cuadros" />
      {category ? (
        <>
          <div className="mt-5">
            <CategoryTabs
              current={category.slug}
              items={categories.map((item) => ({
                slug: item.slug,
                label: item.shortName,
                href: `${base}&categoria=${item.slug}`,
                note: item.draftId ? "Borrador" : item.publishedId ? "Publicado" : "Sin sortear",
              }))}
            />
          </div>
          <CategoryDraw
            key={category.id}
            tournamentId={selected.id}
            tournamentSlug={selected.slug}
            tournamentRules={tournament?.rules ?? {}}
            category={category}
            path={`${base}&categoria=${category.slug}`}
            matchId={text(query.partido)}
          />
        </>
      ) : (
        <EmptyState
          className="mt-6"
          title="Sin categorías"
          description="Añade categorías a este torneo para poder sortearlas."
          action={
            <Button asChild>
              <Link href={`/admin/torneos/${selected.id}`}>Gestionar torneo</Link>
            </Button>
          }
        />
      )}
    </>
  );
}

async function CategoryDraw({
  tournamentId,
  tournamentSlug,
  tournamentRules,
  category,
  path,
  matchId,
}: {
  tournamentId: string;
  tournamentSlug: string;
  tournamentRules: unknown;
  category: DrawCategory;
  path: string;
  matchId?: string;
}) {
  const drawId = category.draftId ?? category.publishedId;
  const [draw, confirmed, pairs] = await Promise.all([
    drawId ? getDraw(drawId) : null,
    listConfirmedPairs(category.id),
    getVisiblePairs(tournamentId),
  ]);
  const isDraft = draw?.status === "draft";
  const hasResults = draw?.states.some(({ status }) => status === "finished") ?? false;
  const problem = drawProblem(confirmed.length, resolveRules(tournamentRules, category.rules));
  const name = (id: string) => pairs.get(id) ?? "Pareja";
  const drawn = new Set(draw?.entries.map(({ registrationId }) => registrationId));
  const outdated = isDraft && (drawn.size !== confirmed.length || confirmed.some((id) => !drawn.has(id)));

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="title text-4xl">{category.name}</h2>
        {draw && <Badge variant={isDraft ? "warning" : "default"}>{isDraft ? "Borrador" : "Publicado"}</Badge>}
        <p className="text-sm text-muted-foreground">
          {confirmed.length === 1 ? "1 pareja confirmada" : `${confirmed.length} parejas confirmadas`}
        </p>
      </div>
      {draw && (
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-blue [&_a]:underline [&_a]:underline-offset-4">
          <Link href={`/admin/horarios?${path.split("?")[1]}`}>Asignar pistas y horas</Link>
          <a
            href={`/torneos/${tournamentSlug}/cuadros/pdf?categoria=${category.slug}${isDraft ? "&borrador=1" : ""}`}
          >
            Descargar el cuadro en PDF
          </a>
        </p>
      )}
      {isDraft && (
        <p className="mt-2 max-w-prose text-sm text-muted-foreground">
          {category.publishedId
            ? "Solo lo ve la organización. En la web sigue el cuadro publicado anterior."
            : "Solo lo ve la organización. Revísalo y publícalo cuando esté listo."}
        </p>
      )}
      {outdated && (
        <p className="mt-4 rounded-lg border-l-4 border-destructive bg-accent p-4 text-sm">
          Las parejas confirmadas han cambiado desde este sorteo. Repítelo antes de publicar.
        </p>
      )}

      <div className="mt-5">
        {!draw && problem ? (
          <EmptyState title="Todavía no se puede sortear" description={problem.message} />
        ) : hasResults ? null : (
          <DrawActions
            key={`${category.draftId}-${category.publishedId}`}
            categoryId={category.id}
            draftId={category.draftId}
            published={category.publishedId !== null}
          />
        )}
      </div>

      {draw && (
        <>
          {!isDraft && <ResultSection draw={draw} matchId={matchId} path={path} name={name} />}
          {/* El panel se ensancha para que el cuadro quepa entero. */}
          <div data-wide className="mt-6">
            <BracketView
              key={draw.id}
              states={draw.states}
              schedule={draw.schedule}
              pairs={pairs}
              selected={matchId}
              matchHref={isDraft ? undefined : (id) => `${path}&partido=${id}#resultado`}
            />
          </div>
        </>
      )}

      <div className="mt-8 grid max-w-3xl gap-4">
        {isDraft && (
          <details className="rounded-lg border bg-card">
            <summary className="cursor-pointer p-5 font-semibold">Cambiar parejas de sitio</summary>
            <SwapForm
              drawId={draw.id}
              pairs={draw.entries.map(({ registrationId }) => ({ id: registrationId, name: name(registrationId) }))}
            />
          </details>
        )}
        <RulesSection tournamentId={tournamentId} rules={tournamentRules} open={!draw && problem?.reason === "rules"} />
      </div>
    </>
  );
}

function ResultSection({
  draw,
  matchId,
  path,
  name,
}: {
  draw: Draw;
  matchId?: string;
  path: string;
  name: (id: string) => string;
}) {
  const match = draw.states.find(({ node }) => node.id === matchId);
  if (match?.a.kind !== "pair" || match.b.kind !== "pair") return null;
  const [a, b] = [match.a.id, match.b.id];
  const { tournaments, rules: categoryRules } = draw.tournament_categories;
  const rules = rulesInForce(draw.rules_snapshot, tournaments.rules, categoryRules);
  return (
    <section id="resultado" aria-labelledby="titulo-resultado" className="mt-6 max-w-3xl scroll-mt-4 rounded-lg border bg-card p-5">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h3 id="titulo-resultado" className="title text-2xl">
          {match.result ? "Corregir resultado" : "Anotar resultado"}
        </h3>
        <Link href={path} className="text-sm text-blue underline underline-offset-4">
          Volver al cuadro
        </Link>
      </div>
      <ResultForm
        key={`${match.node.id}-${a}-${b}`}
        drawId={draw.id}
        matchId={match.node.id}
        pairA={{ id: a, name: name(a) }}
        pairB={{ id: b, name: name(b) }}
        result={match.result}
        consolationFor={match.consolationFor}
        retiredContinues={rules.retiredGoesToConsolation === true}
      />
    </section>
  );
}

function RulesSection({ tournamentId, rules, open }: { tournamentId: string; rules: unknown; open: boolean }) {
  const own = competitionRulesSchema.parse(rules);
  const company = resolveRules({});
  const usual = formatOf(company.scoring);
  return (
    <details className="rounded-lg border bg-card" open={open}>
      <summary className="cursor-pointer p-5 font-semibold">Reglas de juego de este torneo</summary>
      <p className="px-5 pb-5 text-sm text-muted-foreground">
        En todos los torneos se juega sin punto de oro, y quien abandona o no se presenta queda eliminado, sin
        consolación.
      </p>
      <RulesForm
        tournamentId={tournamentId}
        values={{
          consolation: toChoice(own.consolationEnabled),
          byes: toChoice(own.byeLoserGoesToConsolation),
          scoring: formatOf(own.scoring),
        }}
        defaults={{
          consolation: byDefault("consolationEnabled", yesNo(company.consolationEnabled)),
          byes: byDefault("byeLoserGoesToConsolation", yesNo(company.byeLoserGoesToConsolation)),
          scoring: byDefault("scoring", usual && usual !== "other" ? FORMATS[usual].label : undefined),
        }}
      />
    </details>
  );
}
