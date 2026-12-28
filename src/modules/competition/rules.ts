import { z } from "zod";

/**
 * Reglas deportivas configurables por torneo y, si hace falta, por categoría.
 *
 * Una clave que no está en el torneo, en la categoría ni en COMPANY_RULES está "sin decidir".
 * Nunca se sustituye por un valor supuesto:
 * quien la necesite debe pedirla con `requireRules`, que falla indicando cuál falta.
 * Las opciones de cada regla son vocabulario, no una recomendación (ver PENDING_DECISIONS.md).
 */
export const competitionRulesSchema = z.strictObject({
  consolationEnabled: z.boolean().optional(),
  /** Quién baja a consolación. */
  consolationEntry: z.enum(["first_round_losers", "first_match_losers"]).optional(),
  /** Qué ocurre con quien pasa sin rival y pierde su primer partido jugado. */
  byeLoserGoesToConsolation: z.boolean().optional(),
  seedingEnabled: z.boolean().optional(),
  scoring: z
    .strictObject({
      setsToWin: z.number().int().min(1).max(3),
      gamesPerSet: z.number().int().min(1).max(9),
      goldenPoint: z.boolean(),
      finalSet: z.enum(["full_set", "super_tiebreak"]),
    })
    .optional(),
  /** En cuántas categorías del mismo torneo puede inscribirse un jugador. */
  maxCategoriesPerPlayer: z.number().int().min(1).optional(),
  substitutions: z.enum(["never", "before_draw", "always_with_approval"]).optional(),
  minPairs: z.number().int().min(2).optional(),
  minAge: z.number().int().min(0).max(99).optional(),
});

export type CompetitionRules = z.infer<typeof competitionRulesSchema>;
export type RuleKey = keyof CompetitionRules;

export const RULE_LABELS: Record<RuleKey, string> = {
  consolationEnabled: "Si hay cuadro de consolación",
  consolationEntry: "Quién accede a consolación",
  byeLoserGoesToConsolation: "Consolación tras un pase sin rival",
  seedingEnabled: "Uso de cabezas de serie",
  scoring: "Formato de puntuación",
  maxCategoriesPerPlayer: "Categorías por jugador",
  substitutions: "Sustitución de jugadores",
  minPairs: "Mínimo de parejas",
  minAge: "Edad mínima",
};

export class UndefinedRulesError extends Error {
  constructor(readonly keys: RuleKey[]) {
    super(`Reglas sin decidir: ${keys.map((key) => RULE_LABELS[key]).join(", ")}`);
    this.name = "UndefinedRulesError";
  }
}

/**
 * Lo que la empresa ya ha decidido para todos sus torneos (28/12/2026). Un torneo o una
 * categoría pueden cambiarlo; lo que no aparece aquí sigue sin decidir.
 */
export const COMPANY_RULES: CompetitionRules = {
  minPairs: 8,
  maxCategoriesPerPlayer: 2,
};

/** De menos a más prioridad, clave a clave: empresa, torneo y categoría. */
export function resolveRules(tournament: unknown, category: unknown = {}): CompetitionRules {
  return {
    ...COMPANY_RULES,
    ...competitionRulesSchema.parse(tournament),
    ...competitionRulesSchema.parse(category),
  };
}

export function undecidedRules(rules: CompetitionRules): RuleKey[] {
  return (Object.keys(RULE_LABELS) as RuleKey[]).filter((key) => rules[key] === undefined);
}

export function requireRules<K extends RuleKey>(
  rules: CompetitionRules,
  ...keys: K[]
): Required<Pick<CompetitionRules, K>> {
  const missing = keys.filter((key) => rules[key] === undefined);
  if (missing.length > 0) throw new UndefinedRulesError(missing);
  return rules as Required<Pick<CompetitionRules, K>>;
}
