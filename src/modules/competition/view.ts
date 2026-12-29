import { compareMatches, type BracketKind, type MatchNode, type MatchState, type SlotState } from "./bracket";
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

/** "Cuartos 1", "Semifinal 2" o "Final"; los de consolación lo indican. */
export function matchTitle({ node }: MatchState, states: readonly MatchState[]): string {
  const total = Math.max(...states.filter((s) => s.node.bracket === node.bracket).map((s) => s.node.round));
  return matchName(node, total);
}

export function matchName(
  { bracket, round, position }: Pick<MatchNode, "bracket" | "round" | "position">,
  totalRounds: number,
): string {
  const name = roundName(round, totalRounds);
  const title = round === totalRounds ? name : `${name === "Semifinales" ? "Semifinal" : name} ${position}`;
  return bracket === "consolation" ? `${title} de consolación` : title;
}

/** Próximo partido de una pareja y a cuál iría si gana o si pierde. */
export function pairPath(states: readonly MatchState[], registrationId: string) {
  const mine = states
    .filter(({ a, b, status }) =>
      status !== "bye" && [a, b].some((slot) => slot.kind === "pair" && slot.id === registrationId),
    )
    .sort((a, b) => compareMatches(a.node, b.node));
  const next = mine.find(({ status }) => status !== "finished") ?? null;
  // Un pase sin rival lleva directamente a la ronda siguiente.
  const follow = (target: MatchNode["winnerTo"]): MatchState | null => {
    const state = states.find(({ node }) => node.id === target?.matchId);
    if (!state || state.status === "void") return null;
    return hasRival(state, target!.slot) ? state : follow(state.node.winnerTo);
  };
  return {
    next,
    current: next ?? mine.at(-1) ?? null,
    ifWins: next && follow(next.node.winnerTo),
    ifLoses: next?.consolationFor.includes(registrationId) ? follow(next.node.loserTo) : null,
  };
}

const hasRival = ({ a, b }: MatchState, slot: 1 | 2) => (slot === 1 ? b : a).kind !== "empty";

/** Si una pareja no cabe en una línea, se parte entre los dos jugadores y no dentro de un nombre. */
export const unbroken = (pair: string) => pair.replace(/ /g, "\u00a0").replace("/\u00a0", "/ ");

export const OUTCOME_LABEL = { retirement: "Abandono", walkover: "No presentados" } as const;
