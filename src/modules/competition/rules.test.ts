import { describe, expect, it } from "vitest";
import { COMPANY_RULES, PROVISIONAL_RULES, provisionalRules, requireRules, resolveRules, RULE_LABELS, rulesInForce, undecidedRules, UndefinedRulesError } from "./rules";

describe("reglas de competición", () => {
  it("sin configurar, solo se aplica lo decidido por la empresa y lo provisional, y el resto queda sin decidir", () => {
    const rules = resolveRules({});
    expect(rules).toEqual({ ...PROVISIONAL_RULES, ...COMPANY_RULES });
    expect(undecidedRules(rules)).toEqual(
      Object.keys(RULE_LABELS).filter((key) => !(key in COMPANY_RULES) && !(key in PROVISIONAL_RULES)),
    );
  });

  it("un valor provisional deja de serlo cuando el torneo elige, también si elige otro formato", () => {
    expect(provisionalRules({})).toEqual(["byeLoserGoesToConsolation", "scoring"]);
    expect(provisionalRules({ byeLoserGoesToConsolation: false }, { scoring: null })).toEqual([]);
    expect(resolveRules({ byeLoserGoesToConsolation: false, scoring: null })).toMatchObject({
      byeLoserGoesToConsolation: false,
      scoring: null,
    });
  });

  it("un torneo puede cambiar lo decidido por la empresa", () => {
    expect(resolveRules({ minPairs: 6 }).minPairs).toBe(6);
  });

  it("un cuadro conserva las reglas con las que se sorteó y toma las actuales para lo demás", () => {
    expect(rulesInForce({ consolationEnabled: false }, { consolationEnabled: true }, {})).toMatchObject({
      consolationEnabled: false,
      retiredGoesToConsolation: false,
    });
  });

  it("la categoría sustituye solo las reglas que define", () => {
    const rules = resolveRules(
      { consolationEnabled: true, minPairs: 4 },
      { consolationEnabled: false },
    );
    expect(rules).toMatchObject({ consolationEnabled: false, minPairs: 4 });
  });

  it("una regla decidida como 'no' no cuenta como pendiente", () => {
    expect(undecidedRules(resolveRules({ seedingEnabled: false }))).not.toContain("seedingEnabled");
  });

  it("exigir una regla sin decidir falla e indica cuál es", () => {
    const rules = resolveRules({ consolationEnabled: true });
    expect(requireRules(rules, "consolationEnabled").consolationEnabled).toBe(true);
    expect(() => requireRules(rules, "consolationEnabled", "matchMinutes")).toThrow(
      new UndefinedRulesError(["matchMinutes"]),
    );
  });

  it("rechaza claves desconocidas para no ignorar una errata", () => {
    expect(() => resolveRules({ consolacion: true })).toThrow();
  });
});
