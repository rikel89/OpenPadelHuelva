import type { SetScore } from "./bracket";
import type { CompetitionRules } from "./rules";

export type Scoring = NonNullable<CompetitionRules["scoring"]>;

const SUPER_TIEBREAK_POINTS = 10;

function isCompleteSet({ a, b }: SetScore, games: number): boolean {
  const [high, low] = a > b ? [a, b] : [b, a];
  return high === games ? low <= games - 2 : high === games + 1 && (low === games - 1 || low === games);
}

function isCompleteSuperTiebreak({ a, b }: SetScore): boolean {
  const [high, low] = a > b ? [a, b] : [b, a];
  return high === SUPER_TIEBREAK_POINTS
    ? low <= SUPER_TIEBREAK_POINTS - 2
    : high > SUPER_TIEBREAK_POINTS && high - low === 2;
}

/**
 * Quién gana un partido terminado: 1 o 2, o el motivo por el que el marcador no puede ser final.
 * Mientras el formato esté sin decidir solo se exige que alguien haya ganado más sets.
 */
export function matchWinner(sets: readonly SetScore[], scoring?: Scoring): 1 | 2 | { error: string } {
  if (sets.length === 0) return { error: "Escribe el resultado de los sets." };
  const wins = { a: 0, b: 0 };
  for (const [index, set] of sets.entries()) {
    const name = `El set ${index + 1}`;
    if (set.a === set.b) return { error: `${name} no puede acabar en empate.` };
    if (scoring) {
      if (Math.max(wins.a, wins.b) === scoring.setsToWin) {
        return { error: `${name} sobra: el partido ya había terminado.` };
      }
      const isLast = index === 2 * scoring.setsToWin - 2;
      const superTiebreak = isLast && index > 0 && scoring.finalSet === "super_tiebreak";
      if (superTiebreak && !isCompleteSuperTiebreak(set)) {
        return { error: `${name} es un súper tie-break a ${SUPER_TIEBREAK_POINTS} puntos, con dos de diferencia.` };
      }
      if (!superTiebreak && !isCompleteSet(set, scoring.gamesPerSet)) {
        return { error: `${name} no puede acabar ${set.a}-${set.b} si se juega a ${scoring.gamesPerSet} juegos.` };
      }
    }
    if (set.a > set.b) wins.a++;
    else wins.b++;
  }
  if (wins.a === wins.b) return { error: "Las dos parejas tienen los mismos sets ganados." };
  if (scoring && Math.max(wins.a, wins.b) < scoring.setsToWin) return { error: "Falta algún set." };
  return wins.a > wins.b ? 1 : 2;
}

/** "6-4 3-6 10-7" */
export const formatSets = (sets: readonly SetScore[]) => sets.map(({ a, b }) => `${a}-${b}`).join(" ");
