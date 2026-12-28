import type { BracketKind, MatchState } from "@/modules/competition/bracket";
import { champion } from "@/modules/competition/bracket";
import { roundsOf } from "@/modules/competition/view";

/** Punto del cuadro: columna de izquierda a derecha y altura medida en partidos de la primera ronda. */
type Point = { column: number; y: number };

export type BracketLayout = {
  /** Partidos de la primera ronda: marca la altura del cuadro. */
  rows: number;
  /** `bracket` es null en la primera ronda, que comparten el absoluto y la consolación. */
  columns: { title: string; bracket: BracketKind | null; isChampion: boolean }[];
  matches: (Point & { match: MatchState })[];
  champions: (Point & { bracket: BracketKind; winnerId: string | null })[];
  lines: { from: Point; to: Point }[];
};

/**
 * Coloca el cuadro como los de la empresa: primera ronda en el centro, absoluto hacia la derecha y
 * consolación hacia la izquierda. Es la misma disposición que `BracketView` usa en pantallas anchas.
 */
export function layoutBracket(states: readonly MatchState[]): BracketLayout {
  const main = roundsOf(states, "main");
  const consolation = roundsOf(states, "consolation");
  const rows = main[0].matches.length;
  const center = consolation.length > 0 ? consolation.length + 1 : 0;
  const middle = rows / 2;

  const place = (match: MatchState): Point => {
    const { bracket, round, position } = match.node;
    return bracket === "main"
      ? { column: center + round - 1, y: (position - 0.5) * 2 ** (round - 1) }
      : { column: center - round, y: (position - 0.5) * 2 ** round };
  };

  const champions: BracketLayout["champions"] = [
    { bracket: "main", column: center + main.length, y: middle, winnerId: champion(states, "main") },
  ];
  if (center > 0) {
    champions.push({ bracket: "consolation", column: 0, y: middle, winnerId: champion(states, "consolation") });
  }

  const playable = states.filter(({ status }) => status !== "void");
  const byId = new Map(playable.map((match) => [match.node.id, match]));
  const lines = playable.map((match) => {
    const next = match.node.winnerTo && byId.get(match.node.winnerTo.matchId);
    return { from: place(match), to: next ? place(next) : champions.find((c) => c.bracket === match.node.bracket)! };
  });
  // Cada sitio de la primera ronda de consolación sale de un partido del centro, aunque lo ocupe
  // más tarde quien pasó sin rival. Los sitios a los que no llega nadie no se unen.
  for (const { node } of states) {
    const target = node.bracket === "main" && node.loserTo ? byId.get(node.loserTo.matchId) : undefined;
    if (!target) continue;
    const source = 2 * (target.node.position - 1) + node.loserTo!.slot;
    lines.push({ from: { column: center, y: source - 0.5 }, to: place(target) });
  }

  return {
    rows,
    columns: [
      ...(center > 0 ? [{ title: "Campeones", bracket: "consolation" as const, isChampion: true }] : []),
      ...[...consolation]
        .reverse()
        .map(({ name }) => ({ title: name, bracket: "consolation" as const, isChampion: false })),
      { title: main[0].name, bracket: null, isChampion: false },
      ...main.slice(1).map(({ name }) => ({ title: name, bracket: "main" as const, isChampion: false })),
      { title: "Campeones", bracket: "main", isChampion: true },
    ],
    matches: playable.map((match) => ({ match, ...place(match) })),
    champions,
    lines: lines.map(({ from, to }) => ({
      from: { column: from.column, y: from.y },
      to: { column: to.column, y: to.y },
    })),
  };
}
