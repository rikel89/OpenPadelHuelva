import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { champion, type BracketKind, type MatchState } from "@/modules/competition/bracket";
import { roundsOf, type Round } from "@/modules/competition/view";
import { BRACKET_LABEL } from "@/modules/labels";
import { MatchCard, pairName, type BracketContext } from "./match-card";
import { FitWidth } from "./fit-width";

/**
 * Cuadro con la disposición de la empresa: primera ronda en el centro, absoluto hacia la derecha
 * y consolación hacia la izquierda. Si no hay ancho para verlo entero,
 * una lista por rondas.
 */
export function BracketView(context: BracketContext) {
  const main = roundsOf(context.states, "main");
  const consolation = roundsOf(context.states, "consolation");
  return (
    <div className="@container">
      <div className="hidden @min-[60rem]:block">
        <FitWidth label="Cuadro completo">
          <WideBracket main={main} consolation={consolation} context={context} />
        </FitWidth>
      </div>
      <div className="grid gap-10 @min-[60rem]:hidden">
        <BracketList bracket="main" rounds={main} context={context} />
        {consolation.length > 0 && (
          <BracketList bracket="consolation" rounds={consolation} context={context} />
        )}
      </div>
    </div>
  );
}

function BracketList({
  bracket,
  rounds,
  context,
}: {
  bracket: BracketKind;
  rounds: Round[];
  context: BracketContext;
}) {
  const winner = champion(context.states, bracket);
  // Una ronda de consolación en la que nadie juega no aporta nada.
  const visible = rounds.filter(({ matches }) =>
    matches.some(({ status }) => status !== "void" && (bracket === "main" || status !== "bye")),
  );
  return (
    <section aria-label={`Cuadro ${BRACKET_LABEL[bracket].toLowerCase()}`}>
      <h3 className="headline text-4xl">{BRACKET_LABEL[bracket]}</h3>
      {winner && <Champion className="mt-3" name={pairName(context.pairs)(winner)} />}
      {visible.map(({ round, name, matches }) => (
        <div key={round} className="mt-5">
          <h4 className="title text-2xl">{name}</h4>
          <ul className="mt-2 grid gap-2.5 sm:grid-cols-2">
            {matches
              .filter(({ status }) => status !== "void")
              .map((match) => (
                <li key={match.node.id}>
                  <MatchCard match={match} context={context} />
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Champion({ name, className }: { name: string; className?: string }) {
  return (
    <p className={cn("flex w-full items-center gap-2 rounded-lg bg-lime px-3 py-2.5 text-sm font-bold text-navy", className)}>
      <Trophy aria-hidden className="size-5 shrink-0" />
      <span className="leading-tight">
        <span className="sr-only">Pareja campeona: </span>
        {name}
      </span>
    </p>
  );
}

type Side = "left" | "right";

/** Líneas que unen un partido con el siguiente (`out`) y con los dos de los que viene (`in`). */
function Connectors({ side, index, joins, incoming }: { side: Side; index: number; joins: boolean; incoming: boolean }) {
  const outer = side === "right" ? "right-0" : "left-0";
  const inner = side === "right" ? "left-0" : "right-0";
  const line = "pointer-events-none absolute border-input";
  return (
    <>
      <span aria-hidden className={cn(line, outer, "top-1/2 w-2 border-t")} />
      {joins && (
        <span
          aria-hidden
          className={cn(
            line,
            outer,
            "h-1/2",
            side === "right" ? "border-r" : "border-l",
            index % 2 === 0 ? "top-1/2" : "bottom-1/2",
          )}
        />
      )}
      {incoming && <span aria-hidden className={cn(line, inner, "top-1/2 w-2 border-t")} />}
    </>
  );
}

function Column({ title, tone, children }: { title: string; tone: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <h4 className={cn("title px-2 py-1.5 text-center text-lg", tone)}>{title}</h4>
      <ol className="flex flex-1 flex-col py-3">{children}</ol>
    </div>
  );
}

const CELL = "relative flex flex-1 items-center px-2 py-1.5";

function WideBracket({
  main,
  consolation,
  context,
}: {
  main: Round[];
  consolation: Round[];
  context: BracketContext;
}) {
  const [first, ...rest] = main;
  const hasConsolation = consolation.length > 0;
  const columns = main.length + 1 + (hasConsolation ? consolation.length + 1 : 0);

  const roundColumn = (side: Side, { round, name, matches }: Round, isFinal: boolean) => (
    <Column key={`${side}-${round}`} title={name} tone="bg-accent text-blue">
      {matches.map((match: MatchState, index) => (
        <li key={match.node.id} className={CELL}>
          {match.status !== "void" && <Connectors side={side} index={index} joins={!isFinal} incoming />}
          <MatchCard match={match} context={context} />
        </li>
      ))}
    </Column>
  );
  const championColumn = (side: Side, bracket: BracketKind) => {
    const winner = champion(context.states, bracket);
    return (
      <Column key={`${side}-champion`} title="Campeones" tone="bg-navy text-white">
        <li className={CELL}>
          <span
            aria-hidden
            className={cn("absolute top-1/2 w-2 border-t border-input", side === "right" ? "left-0" : "right-0")}
          />
          {winner ? (
            <Champion name={pairName(context.pairs)(winner)} />
          ) : (
            <p className="w-full rounded-lg border border-dashed border-input px-3 py-2.5 text-sm text-muted-foreground">
              Por decidir
            </p>
          )}
        </li>
      </Column>
    );
  };

  // Las columnas se reparten el ancho por igual, pero ninguna baja de lo que ocupa su partido más ancho.
  return (
    <div
      className="grid min-w-min overflow-hidden rounded-lg border bg-background"
      style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
    >
      {hasConsolation && (
        <p className="headline bg-blue py-2 text-center text-2xl text-white" style={{ gridColumn: `span ${consolation.length + 1}` }}>
          {BRACKET_LABEL.consolation}
        </p>
      )}
      <p className="bg-navy" />
      <p className="headline bg-lime py-2 text-center text-2xl text-navy" style={{ gridColumn: `span ${rest.length + 1}` }}>
        {BRACKET_LABEL.main}
      </p>
      {hasConsolation && championColumn("left", "consolation")}
      {[...consolation].reverse().map((round) => roundColumn("left", round, round.round === consolation.length))}
      <Column title={first.name} tone="bg-navy text-white">
        {first.matches.map((match, index) => (
          <li key={match.node.id} className={CELL}>
            <Connectors side="right" index={index} joins={rest.length > 0} incoming={false} />
            {hasConsolation && <Connectors side="left" index={index} joins incoming={false} />}
            <MatchCard match={match} context={context} />
          </li>
        ))}
      </Column>
      {rest.map((round) => roundColumn("right", round, round.round === main.length))}
      {championColumn("right", "main")}
    </div>
  );
}
