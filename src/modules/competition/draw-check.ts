import { hasByes } from "./draw";
import { RULE_LABELS, type CompetitionRules, type RuleKey } from "./rules";

/** Por qué no se puede sortear todavía, o null si se puede. `rules`: se arregla eligiendo reglas. */
export function drawProblem(
  pairs: number,
  rules: CompetitionRules,
): { reason: "pairs" | "rules"; message: string } | null {
  const minimum = Math.max(rules.minPairs ?? 2, 2);
  if (pairs < minimum) {
    return {
      reason: "pairs",
      message: `Hay ${pairs} ${pairs === 1 ? "pareja confirmada" : "parejas confirmadas"} y hacen falta al menos ${minimum}.`,
    };
  }
  const missing: RuleKey[] = [];
  if (rules.consolationEnabled === undefined) missing.push("consolationEnabled");
  if (hasByes(pairs) && rules.consolationEnabled !== false && rules.byeLoserGoesToConsolation === undefined) {
    missing.push("byeLoserGoesToConsolation");
  }
  if (missing.length === 0) return null;
  const labels = missing.map((key) => RULE_LABELS[key].toLowerCase());
  return {
    reason: "rules",
    message: `Con ${pairs} parejas hay que decidir antes: ${labels.join(" y ")}. Elígelo en las reglas de juego.`,
  };
}
