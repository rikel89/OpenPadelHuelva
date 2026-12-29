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
 * Lo que ha hecho una pareja en un cuadro. Si ha habido sustituciones, `playedTogether` dice en qué
 * partidos la formaban las dos personas del historial.
 */
export function pairRecord(
  states: readonly MatchState[],
  pairId: string,
  playedTogether: (matchId: string) => boolean = () => true,
): PairRecord {
  const matches = [...states]
    .sort((x, y) => compareMatches(x.node, y.node))
    .flatMap((state): HistoryMatch[] => {
      const { a, b, result, node } = state;
      if (!result || a.kind !== "pair" || b.kind !== "pair" || (a.id !== pairId && b.id !== pairId)) return [];
      if (!playedTogether(node.id)) return [];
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
  const finalOf = (bracket: BracketKind) =>
    states.filter(({ node }) => node.bracket === bracket).sort((x, y) => y.node.round - x.node.round)[0];
  return {
    matches,
    titles: brackets.filter(
      (bracket) => champion(states, bracket) === pairId && playedTogether(finalOf(bracket).node.id),
    ),
    finals: brackets.filter((bracket) => {
      const final = finalOf(bracket);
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
};

export type Participation = PairRecord & {
  tournamentId: string;
  /** Sin `id` si sus datos están por revisar: no se sabe seguro quién es. */
  partner: { id: string | null; name: string } | null;
};

/** Un abandono o una incomparecencia es una victoria para una pareja y una derrota para la otra. */
export function totalsOf(participations: readonly Participation[]): Totals {
  const matches = participations.flatMap((participation) => participation.matches);
  const titles = participations.flatMap((participation) => participation.titles);
  return {
    // Dos categorías del mismo torneo son un solo torneo.
    tournaments: new Set(participations.map(({ tournamentId }) => tournamentId)).size,
    won: matches.filter(({ won }) => won).length,
    lost: matches.filter(({ won }) => !won).length,
    finals: participations.reduce((sum, { finals }) => sum + finals.length, 0),
    titles: {
      main: titles.filter((bracket) => bracket === "main").length,
      consolation: titles.filter((bracket) => bracket === "consolation").length,
    },
  };
}

/** Historial con cada compañero: primero, con quien más torneos ha jugado. */
export function totalsByPartner(participations: readonly Participation[]) {
  const partners = new Map<string, { key: string; id: string | null; name: string; participations: Participation[] }>();
  for (const participation of participations) {
    const { partner } = participation;
    if (!partner) continue;
    const key = partner.id ?? partner.name;
    const entry = partners.get(key) ?? { ...partner, key, participations: [] };
    entry.participations.push(participation);
    partners.set(key, entry);
  }
  return [...partners.values()]
    .map(({ key, id, name, participations: own }) => ({ key, id, name, ...totalsOf(own) }))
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
