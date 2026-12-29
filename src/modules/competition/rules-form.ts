import { z } from "zod";
import type { Scoring } from "./score";

const best = (finalSet: Scoring["finalSet"]): Scoring => ({ setsToWin: 2, gamesPerSet: 6, finalSet });

/** Formatos que ofrece el panel. El motor admite otros a través de `rules.scoring`. */
export const FORMATS = {
  super_tiebreak: { label: "2 sets y súper tie-break a 10", scoring: best("super_tiebreak") },
  full_set: { label: "Al mejor de 3 sets completos", scoring: best("full_set") },
} as const;
export type Format = keyof typeof FORMATS | "other";
export const OTHER_FORMAT_LABEL = "Otro formato, sin comprobar los juegos";

export function formatOf(scoring: Scoring | null | undefined): Format | "" {
  if (scoring === undefined) return "";
  if (scoring === null) return "other";
  const match = (Object.keys(FORMATS) as (keyof typeof FORMATS)[]).find((key) => {
    const { setsToWin, gamesPerSet, finalSet } = FORMATS[key].scoring;
    return (
      setsToWin === scoring.setsToWin && gamesPerSet === scoring.gamesPerSet && finalSet === scoring.finalSet
    );
  });
  return match ?? "other";
}

const choice = z.enum(["", "yes", "no"]);
export const rulesFormSchema = z.object({
  consolation: choice,
  byes: choice,
  scoring: z.enum(["", "super_tiebreak", "full_set", "other"]),
});
