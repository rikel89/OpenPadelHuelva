import { describe, expect, it } from "vitest";
import { COMPANY_RULES, requireRules, resolveRules, RULE_LABELS, undecidedRules, UndefinedRulesError } from "./rules";

describe("reglas de competición", () => {
  it("sin configurar, solo se aplica lo decidido por la empresa y el resto queda sin decidir", () => {
    const rules = resolveRules({});
    expect(rules).toEqual(COMPANY_RULES);
    expect(undecidedRules(rules)).toEqual(
      Object.keys(RULE_LABELS).filter((key) => !(key in COMPANY_RULES)),
    );
  });

  it("un torneo puede cambiar lo decidido por la empresa", () => {
    expect(resolveRules({ minPairs: 6 }).minPairs).toBe(6);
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
    expect(() => requireRules(rules, "consolationEnabled", "byeLoserGoesToConsolation")).toThrow(
      new UndefinedRulesError(["byeLoserGoesToConsolation"]),
    );
  });

  it("rechaza claves desconocidas para no ignorar una errata", () => {
    expect(() => resolveRules({ consolacion: true })).toThrow();
  });
});
