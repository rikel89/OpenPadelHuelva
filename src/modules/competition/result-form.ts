import { z } from "zod";
import type { MatchResult } from "./bracket";
import { matchWinner, type Scoring } from "./score";

/** Sets que caben en el formulario. */
export const MAX_SETS = 3;

const games = z.string().trim().regex(/^\d{0,2}$/, "Usa solo números.");

export const resultFormSchema = z.object({
  pairA: z.uuid(),
  pairB: z.uuid(),
  outcome: z.enum(["played", "retirement", "walkover"]),
  winner: z.enum(["a", "b"]).optional(),
  loserContinues: z.enum(["yes", "no"]).optional(),
  sets: z.array(z.object({ a: games, b: games })).length(MAX_SETS),
});

export function readResultForm(formData: FormData) {
  const text = (name: string) => formData.get(name)?.toString();
  return {
    pairA: text("pairA"),
    pairB: text("pairB"),
    outcome: text("outcome"),
    winner: text("winner"),
    loserContinues: text("loserContinues"),
    sets: Array.from({ length: MAX_SETS }, (_, i) => ({
      a: text(`sets.${i}.a`) ?? "",
      b: text(`sets.${i}.b`) ?? "",
    })),
  };
}

type Problem = { field: "sets" | "winner"; message: string };

/** Resultado para el motor, o qué falta. `loserContinues` lo valida quien conoce el cuadro. */
export function toResult(
  input: z.infer<typeof resultFormSchema>,
  scoring?: Scoring,
): { result: MatchResult } | { problem: Problem } {
  const { pairA, pairB, outcome, winner } = input;
  const sets: MatchResult["sets"] = [];
  if (outcome !== "walkover") {
    const last = input.sets.findLastIndex((set) => set.a !== "" || set.b !== "");
    for (const [index, set] of input.sets.slice(0, last + 1).entries()) {
      if (set.a === "" || set.b === "") {
        return { problem: { field: "sets", message: `Completa el set ${index + 1}.` } };
      }
      sets.push({ a: Number(set.a), b: Number(set.b) });
    }
  }

  let side = winner === "a" ? 1 : 2;
  if (outcome === "played") {
    const decided = matchWinner(sets, scoring);
    if (typeof decided === "object") return { problem: { field: "sets", message: decided.error } };
    side = decided;
  } else if (!winner) {
    return { problem: { field: "winner", message: "Elige qué pareja gana." } };
  }
  return {
    result: {
      pairA,
      pairB,
      winnerId: side === 1 ? pairA : pairB,
      outcome,
      sets,
      loserContinues: input.loserContinues !== "no",
    },
  };
}
