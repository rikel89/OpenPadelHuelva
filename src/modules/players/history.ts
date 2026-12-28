import type { BracketKind, MatchState, Outcome, SetScore } from "@/modules/competition/bracket";
import { champion, compareMatches } from "@/modules/competition/bracket";
import { matchTitle } from "@/modules/competition/view";

/**
 * Historial deportivo. Funciones puras: salen siempre de los resultados anotados, así que una
 * corrección en el cuadro corrige también el historial.
 */
export type HistoryMatch = {
  id: string;
  title: string;
  rivalId: string;
  won: boolean;
  outcome: Outcome;
  /** `a` son los juegos de la pareja del historial y `b` los de sus rivales. */
  sets: SetScore[];
};

export type PairRecord = {
  matches: HistoryMatch[];
  /** Finales terminadas, ganadas o no. */
  finals: BracketKind[];
  titles: BracketKind[];
};

/**
 * La empresa no ha decidido cómo cuentan un abandono o una incomparecencia (PENDING_DECISIONS.md).
 * Hasta entonces se muestran, pero no suman victorias ni derrotas.
 */
const countsInRecord = ({ outcome }: Pick<HistoryMatch, "outcome">) => outcome === "played";

/** Lo que ha hecho una pareja en un cuadro. */
export function pairRecord(states: readonly MatchState[], pairId: string): PairRecord {
  const matches = [...states]
    .sort((x, y) => compareMatches(x.node, y.node))
    .flatMap((state): HistoryMatch[] => {
      const { a, b, result, node } = state;
      if (!result || a.kind !== "pair" || b.kind !== "pair" || (a.id !== pairId && b.id !== pairId)) return [];
      const isA = a.id === pairId;
      return [
        {
          id: node.id,
          title: matchTitle(state, states),
          rivalId: isA ? b.id : a.id,
          won: result.winnerId === pairId,
          outcome: result.outcome,
          sets: result.sets.map((set) => (isA ? set : { a: set.b, b: set.a })),
        },
      ];
    });

  const brackets: BracketKind[] = ["main", "consolation"];
  return {
    matches,
    titles: brackets.filter((bracket) => champion(states, bracket) === pairId),
    finals: brackets.filter((bracket) => {
      const final = states
        .filter(({ node }) => node.bracket === bracket)
        .sort((x, y) => y.node.round - x.node.round)[0];
      // Quien gana la final sin rival es campeón, pero no ha jugado ninguna final.
      return final?.status === "finished" && matches.some(({ id }) => id === final.node.id);
    }),
  };
}

export type Totals = {
  tournaments: number;
  won: number;
  lost: number;
  finals: number;
  titles: Record<BracketKind, number>;
  /** Abandonos e incomparecencias, que todavía no suman. */
  uncounted: number;
};

export type Participation = PairRecord & {
  tournamentId: string;
  partner: { id: string; name: string } | null;
};

export function totalsOf(participations: readonly Participation[]): Totals {
  const matches = participations.flatMap((participation) => participation.matches);
  const counted = matches.filter(countsInRecord);
  const titles = participations.flatMap((participation) => participation.titles);
  return {
    // Dos categorías del mismo torneo son un solo torneo.
    tournaments: new Set(participations.map(({ tournamentId }) => tournamentId)).size,
    won: counted.filter(({ won }) => won).length,
    lost: counted.filter(({ won }) => !won).length,
    finals: participations.reduce((sum, { finals }) => sum + finals.length, 0),
    titles: {
      main: titles.filter((bracket) => bracket === "main").length,
      consolation: titles.filter((bracket) => bracket === "consolation").length,
    },
    uncounted: matches.length - counted.length,
  };
}

/** Historial con cada compañero: primero, con quien más torneos ha jugado. */
export function totalsByPartner(participations: readonly Participation[]) {
  const partners = new Map<string, { id: string; name: string; participations: Participation[] }>();
  for (const participation of participations) {
    const { partner } = participation;
    if (!partner) continue;
    const entry = partners.get(partner.id) ?? { ...partner, participations: [] };
    entry.participations.push(participation);
    partners.set(partner.id, entry);
  }
  return [...partners.values()]
    .map(({ id, name, participations: own }) => ({ id, name, ...totalsOf(own) }))
    .sort((x, y) => y.tournaments - x.tournaments || y.won - x.won || x.name.localeCompare(y.name, "es"));
}

/** Hasta dónde llegó la pareja. Null si aún puede jugar o no hay resultados. */
export function placement({ matches, finals, titles }: PairRecord, isOver: boolean): string | null {
  if (titles.includes("main")) return "Campeones del absoluto";
  if (finals.includes("main")) return "Finalistas del absoluto";
  if (titles.includes("consolation")) return "Campeones de consolación";
  if (finals.includes("consolation")) return "Finalistas de consolación";
  const last = matches.at(-1);
  if (!isOver || !last || last.won) return null;
  return `Último partido: ${last.title.toLowerCase()}`;
}
