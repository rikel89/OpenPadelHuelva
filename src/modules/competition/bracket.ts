/**
 * Motor de avance. Funciones puras: no conocen la base de datos ni la interfaz.
 * El cuadro es un dato (qué partido alimenta a cuál) y el estado se calcula siempre
 * entero a partir de los resultados anotados.
 */
export type BracketKind = "main" | "consolation";
export type Slot = 1 | 2;
export type Target = { matchId: string; slot: Slot };

export type MatchNode = {
  id: string;
  bracket: BracketKind;
  round: number;
  position: number;
  /** Solo en la primera ronda del absoluto. Null es un pase sin rival. */
  entryA: string | null;
  entryB: string | null;
  winnerTo: Target | null;
  loserTo: Target | null;
};

export type SetScore = { a: number; b: number };
export type Outcome = "played" | "retirement" | "walkover";

export type MatchResult = {
  /** Parejas que lo jugaron: si una corrección cambia el cruce, el resultado deja de valer. */
  pairA: string;
  pairB: string;
  winnerId: string;
  outcome: Outcome;
  sets: SetScore[];
  /** Falso si quien pierde queda eliminado aunque le tocara consolación, por abandonar o no presentarse. */
  loserContinues: boolean;
};

export type SlotState =
  | { kind: "pair"; id: string }
  /** Nadie ocupará este sitio. */
  | { kind: "empty" }
  | { kind: "pending"; from: { matchId: string; as: "winner" | "loser" } };

export type MatchState = {
  node: MatchNode;
  a: SlotState;
  b: SlotState;
  /** `bye`: pasa sin jugar. `void`: no se juega porque no llega ninguna pareja. */
  status: "pending" | "ready" | "finished" | "bye" | "void";
  winnerId: string | null;
  result: MatchResult | null;
  /** Parejas que pasan a consolación si pierden este partido, por ser el primero que juegan. */
  consolationFor: string[];
};

const EMPTY: SlotState = { kind: "empty" };

/** Orden en que se resuelve un cuadro: el absoluto alimenta a la consolación, nunca al revés. */
export function compareMatches(
  a: Pick<MatchNode, "bracket" | "round" | "position">,
  b: Pick<MatchNode, "bracket" | "round" | "position">,
): number {
  if (a.bracket !== b.bracket) return a.bracket === "main" ? -1 : 1;
  return a.round - b.round || a.position - b.position;
}

/** Estado de todos los partidos. Ignora los resultados cuyo cruce ya no es el que se jugó. */
export function resolveBracket(
  nodes: readonly MatchNode[],
  results: ReadonlyMap<string, MatchResult>,
): MatchState[] {
  const slots = new Map<string, SlotState>();
  const hasPlayed = new Set<string>();
  const key = (matchId: string, slot: Slot) => `${matchId}/${slot}`;
  const send = (target: Target | null, state: SlotState) => {
    if (target) slots.set(key(target.matchId, target.slot), state);
  };

  return [...nodes].sort(compareMatches).map((node): MatchState => {
    const slot = (number: Slot, entry: string | null): SlotState =>
      entry ? { kind: "pair", id: entry } : (slots.get(key(node.id, number)) ?? EMPTY);
    const a = slot(1, node.entryA);
    const b = slot(2, node.entryB);
    const consolationFor = node.loserTo
      ? [a, b].flatMap((state) => (state.kind === "pair" && !hasPlayed.has(state.id) ? [state.id] : []))
      : [];
    const base = { node, a, b, winnerId: null, result: null, consolationFor };

    if (a.kind === "pending" || b.kind === "pending") {
      send(node.winnerTo, { kind: "pending", from: { matchId: node.id, as: "winner" } });
      send(node.loserTo, { kind: "pending", from: { matchId: node.id, as: "loser" } });
      return { ...base, status: "pending" };
    }
    if (a.kind === "empty" || b.kind === "empty") {
      const only = a.kind === "pair" ? a : b;
      send(node.winnerTo, only);
      send(node.loserTo, EMPTY);
      return only.kind === "pair"
        ? { ...base, status: "bye", winnerId: only.id }
        : { ...base, status: "void" };
    }

    const saved = results.get(node.id);
    const result = saved && saved.pairA === a.id && saved.pairB === b.id ? saved : null;
    if (!result) {
      send(node.winnerTo, { kind: "pending", from: { matchId: node.id, as: "winner" } });
      send(node.loserTo, { kind: "pending", from: { matchId: node.id, as: "loser" } });
      return { ...base, status: "ready" };
    }

    const loserId = result.winnerId === a.id ? b.id : a.id;
    const continues = result.loserContinues && consolationFor.includes(loserId);
    hasPlayed.add(a.id).add(b.id);
    send(node.winnerTo, { kind: "pair", id: result.winnerId });
    send(node.loserTo, continues ? { kind: "pair", id: loserId } : EMPTY);
    return { ...base, status: "finished", winnerId: result.winnerId, result };
  });
}

/**
 * Anota, corrige o borra (null) un resultado. `invalidated` son los partidos ya jugados cuyo cruce
 * cambia: sus resultados se pierden, así que hay que confirmarlo antes de guardar.
 */
export function applyResult(
  nodes: readonly MatchNode[],
  results: ReadonlyMap<string, MatchResult>,
  matchId: string,
  result: MatchResult | null,
): { states: MatchState[]; invalidated: string[] } {
  const before = resolveBracket(nodes, results);
  const target = before.find(({ node }) => node.id === matchId);
  if (target?.status !== "ready" && target?.status !== "finished") {
    throw new Error("Este partido todavía no se puede jugar");
  }
  const next = new Map(results);
  if (result) next.set(matchId, result);
  else next.delete(matchId);

  const states = resolveBracket(nodes, next);
  const finished = new Set(states.filter(({ status }) => status === "finished").map(({ node }) => node.id));
  if (result && !finished.has(matchId)) throw new Error("El resultado no corresponde a este cruce");
  return {
    states,
    invalidated: before
      .filter(({ node, status }) => status === "finished" && node.id !== matchId && !finished.has(node.id))
      .map(({ node }) => node.id),
  };
}

/** Si se juega. Con un sitio vacío nadie lo jugará, aunque aún no se sepa qué pareja pasa. */
export function hasGame({ a, b }: Pick<MatchState, "a" | "b">): boolean {
  return a.kind !== "empty" && b.kind !== "empty";
}

/** Pareja campeona de un cuadro, si ya se conoce. */
export function champion(states: readonly MatchState[], bracket: BracketKind): string | null {
  return (
    states.filter(({ node }) => node.bracket === bracket).sort((a, b) => b.node.round - a.node.round)[0]
      ?.winnerId ?? null
  );
}
