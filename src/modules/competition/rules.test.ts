import { describe, expect, it } from "vitest";
import { requireRules, resolveRules, RULE_LABELS, undecidedRules, UndefinedRulesError } from "./rules";

describe("reglas de competición", () => {
  it("sin configurar, todas quedan sin decidir y no se inventa ningún valor", () => {
    const rules = resolveRules({});
    expect(rules).toEqual({});
    expect(undecidedRules(rules)).toEqual(Object.keys(RULE_LABELS));
  });

  it("la categoría sustituye solo las reglas que define", () => {
    const rules = resolveRules(
      { consolationEnabled: true, minPairs: 4 },
      { consolationEnabled: false },
    );
    expect(rules).toEqual({ consolationEnabled: false, minPairs: 4 });
  });

  it("una regla decidida como 'no' no cuenta como pendiente", () => {
    expect(undecidedRules(resolveRules({ seedingEnabled: false }))).not.toContain("seedingEnabled");
  });

  it("exigir una regla sin decidir falla e indica cuál es", () => {
    const rules = resolveRules({ consolationEnabled: true });
    expect(requireRules(rules, "consolationEnabled").consolationEnabled).toBe(true);
    expect(() => requireRules(rules, "consolationEnabled", "consolationEntry")).toThrow(
      new UndefinedRulesError(["consolationEntry"]),
    );
  });

  it("rechaza claves desconocidas para no ignorar una errata", () => {
    expect(() => resolveRules({ consolacion: true })).toThrow();
  });
});
