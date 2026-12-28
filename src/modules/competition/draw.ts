import type { BracketKind, MatchNode, Slot } from "./bracket";

/** Pareja colocada en una línea del cuadro. Las líneas sin pareja son pases sin rival (BYE). */
export type Entry = { registrationId: string; position: number };

/** Potencia de dos más pequeña en la que caben todas las parejas. */
export function bracketSize(pairs: number): number {
  if (!Number.isInteger(pairs) || pairs < 2) throw new RangeError("Hacen falta al menos dos parejas");
  return 2 ** Math.ceil(Math.log2(pairs));
}

/** Con 4, 8, 16... parejas nadie pasa sin jugar. */
export const hasByes = (pairs: number) => bracketSize(pairs) !== pairs;

/** Generador sfc32 con 128 bits de estado: la misma semilla da siempre el mismo sorteo. */
function randomFrom(seed: string): () => number {
  const state = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0xdeadbeef];
  for (let i = 0; i < seed.length; i++) {
    for (let j = 0; j < 4; j++) {
      state[j] = Math.imul(state[j] ^ (seed.charCodeAt(i) + j), 0x01000193 + 2 * j);
      state[j] ^= state[j] >>> 15;
    }
  }
  let [a, b, c, d] = state;
  const next = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = ((c << 21) | (c >>> 11)) + t;
    c |= 0;
    return (t >>> 0) / 2 ** 32;
  };
  for (let i = 0; i < 20; i++) next();
  return next;
}

/**
 * Líneas del cuadro ordenadas de forma que dos consecutivas quedan lo más separadas posible.
 * Las últimas son las que se dejan vacías: así los BYE se reparten por todo el cuadro.
 */
function spreadPositions(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap((n) => [n, sum - n]);
  }
  const positions = new Array<number>(size);
  order.forEach((rank, index) => (positions[rank - 1] = index + 1));
  return positions;
}

/** Sorteo puro: todas las parejas tienen las mismas opciones en cada línea, también de BYE. */
export function drawEntries(registrationIds: readonly string[], seed: string): Entry[] {
  const size = bracketSize(registrationIds.length);
  // El orden de llegada no influye: solo cuentan las parejas y la semilla.
  const pairs = [...new Set(registrationIds)].sort();
  if (pairs.length !== registrationIds.length) throw new Error("Hay parejas repetidas en el sorteo");

  const random = randomFrom(seed);
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  return spreadPositions(size)
    .slice(0, pairs.length)
    .sort((a, b) => a - b)
    .map((position, index) => ({ registrationId: pairs[index], position }));
}

/** Ajuste manual del borrador: intercambia dos parejas de sitio. */
export function swapEntries(entries: readonly Entry[], one: string, two: string): Entry[] {
  const position = (id: string) => {
    const entry = entries.find(({ registrationId }) => registrationId === id);
    if (!entry) throw new Error("La pareja no está en este sorteo");
    return entry.position;
  };
  const [first, second] = [position(one), position(two)];
  return entries
    .map((entry) =>
      entry.registrationId === one
        ? { ...entry, position: second }
        : entry.registrationId === two
          ? { ...entry, position: first }
          : entry,
    )
    .sort((a, b) => a.position - b.position);
}

/**
 * Partidos del cuadro y a dónde lleva cada resultado.
 *
 * Consolación, como en los cuadros de la empresa: se cruzan quienes pierden en los partidos 1 y 2
 * de la primera ronda, en el 3 y el 4, etc. Si uno de esos partidos no se jugó por un BYE, su sitio
 * es para la pareja que pasó sin rival, en caso de que pierda después su primer partido.
 */
export function buildMatches(
  entries: readonly Entry[],
  rules: { consolation: boolean; byeLosers: boolean },
  newId: () => string,
): MatchNode[] {
  const size = bracketSize(entries.length);
  const byPosition = new Map(entries.map((entry) => [entry.position, entry.registrationId]));
  const matches: MatchNode[] = [];

  const addBracket = (bracket: BracketKind, firstRound: number) => {
    const rounds: MatchNode[][] = [];
    for (let count = firstRound, round = 1; count >= 1; count /= 2, round++) {
      rounds.push(
        Array.from({ length: count }, (_, index) => ({
          id: newId(),
          bracket,
          round,
          position: index + 1,
          entryA: null,
          entryB: null,
          winnerTo: null,
          loserTo: null,
        })),
      );
    }
    rounds.forEach((round, r) =>
      round.forEach((match, index) => {
        const next = rounds[r + 1]?.[index >> 1];
        if (next) match.winnerTo = { matchId: next.id, slot: slotOf(index) };
      }),
    );
    matches.push(...rounds.flat());
    return rounds;
  };

  const main = addBracket("main", size / 2);
  main[0].forEach((match, index) => {
    match.entryA = byPosition.get(2 * index + 1) ?? null;
    match.entryB = byPosition.get(2 * index + 2) ?? null;
    if (!match.entryA && !match.entryB) throw new Error("Dos pases sin rival en el mismo partido");
  });

  const played = main[0].filter((match) => match.entryA && match.entryB).length;
  // Una consolación necesita al menos dos parejas que puedan llegar a ella.
  if (!rules.consolation || size < 4 || (!rules.byeLosers && played < 2)) return matches;

  const consolation = addBracket("consolation", size / 4);
  main[0].forEach((match, index) => {
    const target = { matchId: consolation[0][index >> 1].id, slot: slotOf(index) };
    if (match.entryA && match.entryB) match.loserTo = target;
    else if (rules.byeLosers) main[1][index >> 1].loserTo ??= target;
  });
  return matches;
}

const slotOf = (index: number): Slot => (index % 2 === 0 ? 1 : 2);
