import { z } from "zod";

/**
 * Reglas deportivas configurables por torneo y, si hace falta, por categoría.
 *
 * Una clave que no está en el torneo, en la categoría, en COMPANY_RULES ni en PROVISIONAL_RULES está
 * "sin decidir".
 * Nunca se sustituye por un valor supuesto:
 * quien la necesite debe pedirla con `requireRules`, que falla indicando cuál falta.
 * Las opciones de cada regla son vocabulario, no una recomendación (ver PENDING_DECISIONS.md).
 */
export const competitionRulesSchema = z.strictObject({
  consolationEnabled: z.boolean().optional(),
  /**
   * A consolación pasa quien pierde en la primera ronda. Esta regla decide si también pasa quien
   * se la saltó por un BYE y pierde después su primer partido. Con 8 o 16 parejas no influye.
   */
  byeLoserGoesToConsolation: z.boolean().optional(),
  /** Si quien abandona o no se presenta en su primer partido puede jugar la consolación. */
  retiredGoesToConsolation: z.boolean().optional(),
  seedingEnabled: z.boolean().optional(),
  /** No cambia qué marcadores son posibles; sirve para informar. */
  goldenPoint: z.boolean().optional(),
  /** Null: otro formato. Solo se comprueba quién gana más sets. */
  scoring: z
    .strictObject({
      setsToWin: z.number().int().min(1).max(3),
      gamesPerSet: z.number().int().min(1).max(9),
      finalSet: z.enum(["full_set", "super_tiebreak"]),
    })
    .nullable()
    .optional(),
  /** En cuántas categorías del mismo torneo puede inscribirse un jugador. */
  maxCategoriesPerPlayer: z.number().int().min(1).optional(),
  substitutions: z.enum(["never", "before_draw", "always_with_approval"]).optional(),
  minPairs: z.number().int().min(2).optional(),
  minAge: z.number().int().min(0).max(99).optional(),
  /** Tiempo que un partido ocupa la pista al planificar. No limita cuánto dura en realidad. */
  matchMinutes: z.number().int().min(15).max(300).optional(),
  /** Descanso mínimo de un jugador entre dos partidos. Sin decidir, no se comprueba. */
  restMinutes: z.number().int().min(0).max(600).optional(),
});

export type CompetitionRules = z.infer<typeof competitionRulesSchema>;
export type RuleKey = keyof CompetitionRules;

export const RULE_LABELS: Record<RuleKey, string> = {
  consolationEnabled: "Si hay cuadro de consolación",
  byeLoserGoesToConsolation: "Consolación tras un pase sin rival",
  retiredGoesToConsolation: "Consolación tras un abandono o una incomparecencia",
  goldenPoint: "Punto de oro",
  seedingEnabled: "Uso de cabezas de serie",
  scoring: "Formato de puntuación",
  maxCategoriesPerPlayer: "Categorías por jugador",
  substitutions: "Sustitución de jugadores",
  minPairs: "Mínimo de parejas",
  minAge: "Edad mínima",
  matchMinutes: "Duración prevista de los partidos",
  restMinutes: "Descanso mínimo entre partidos",
};

export class UndefinedRulesError extends Error {
  constructor(readonly keys: RuleKey[]) {
    super(`Reglas sin decidir: ${keys.map((key) => RULE_LABELS[key]).join(", ")}`);
    this.name = "UndefinedRulesError";
  }
}

/**
 * Lo que la empresa ya ha decidido para todos sus torneos (28 y 29/12/2026). Un torneo o una
 * categoría pueden cambiarlo; lo que no aparece aquí sigue sin decidir.
 */
export const COMPANY_RULES: CompetitionRules = {
  minPairs: 8,
  consolationEnabled: true,
  retiredGoesToConsolation: false,
  goldenPoint: false,
  seedingEnabled: false,
  maxCategoriesPerPlayer: 2,
};

/**
 * Valores para poder avanzar, SIN confirmar por la empresa (ver PENDING_DECISIONS.md).
 * Al confirmarse, pasan a COMPANY_RULES con el valor que diga la empresa.
 */
export const PROVISIONAL_RULES: CompetitionRules = {
  byeLoserGoesToConsolation: true,
  scoring: { setsToWin: 2, gamesPerSet: 6, finalSet: "super_tiebreak" },
};

/** De menos a más prioridad, clave a clave: provisional, empresa, torneo y categoría. */
export function resolveRules(tournament: unknown, category: unknown = {}): CompetitionRules {
  return {
    ...PROVISIONAL_RULES,
    ...COMPANY_RULES,
    ...competitionRulesSchema.parse(tournament),
    ...competitionRulesSchema.parse(category),
  };
}

/** Reglas de un cuadro ya sorteado: lo que no se fijó al sortear se toma de las actuales. */
export function rulesInForce(snapshot: unknown, tournament: unknown, category: unknown): CompetitionRules {
  return { ...resolveRules(tournament, category), ...competitionRulesSchema.parse(snapshot) };
}

/** Reglas que se aplican con un valor provisional porque nadie las ha elegido todavía. */
export function provisionalRules(tournament: unknown, category: unknown = {}): RuleKey[] {
  const chosen = {
    ...COMPANY_RULES,
    ...competitionRulesSchema.parse(tournament),
    ...competitionRulesSchema.parse(category),
  };
  return (Object.keys(PROVISIONAL_RULES) as RuleKey[]).filter((key) => chosen[key] === undefined);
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
