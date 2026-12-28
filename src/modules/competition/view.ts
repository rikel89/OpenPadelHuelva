import { compareMatches, type BracketKind, type MatchState, type SlotState } from "./bracket";
import { roundName } from "./rounds";

const SINGULAR: Record<string, string> = {
  Dieciseisavos: "dieciseisavos",
  Octavos: "octavos",
  Cuartos: "cuartos",
  Semifinales: "semifinal",
  Final: "la final",
};

export type Round = { round: number; name: string; matches: MatchState[] };

/** Rondas de un cuadro, de la primera a la final. */
export function roundsOf(states: readonly MatchState[], bracket: BracketKind): Round[] {
  const matches = states.filter(({ node }) => node.bracket === bracket).sort((a, b) => compareMatches(a.node, b.node));
  const total = Math.max(0, ...matches.map(({ node }) => node.round));
  return Array.from({ length: total }, (_, index) => ({
    round: index + 1,
    name: roundName(index + 1, total),
    matches: matches.filter(({ node }) => node.round === index + 1),
  }));
}

/** Texto de un sitio del cuadro: la pareja o de dónde saldrá. */
export function slotText(
  slot: SlotState,
  states: readonly MatchState[],
  pairName: (id: string) => string,
): string {
  if (slot.kind === "pair") return pairName(slot.id);
  if (slot.kind === "empty") return "Sin rival";
  const source = states.find(({ node }) => node.id === slot.from.matchId);
  if (!source) return "Por decidir";
  // Solo baja una de las dos: la que aún no ha jugado ningún partido.
  if (slot.from.as === "loser" && source.node.round > 1 && source.consolationFor.length === 1) {
    return `${pairName(source.consolationFor[0])}, si pierde`;
  }
  const { bracket, round, position } = source.node;
  const total = Math.max(...states.filter(({ node }) => node.bracket === bracket).map(({ node }) => node.round));
  const name = roundName(round, total);
  const label = SINGULAR[name] ?? name.toLowerCase();
  const place = round === total ? label : `${label} ${position}`;
  return `${slot.from.as === "winner" ? "Ganador" : "Perdedor"} de ${place}`;
}

export const OUTCOME_LABEL = { retirement: "Abandono", walkover: "No presentados" } as const;
