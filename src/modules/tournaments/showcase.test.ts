import { describe, expect, it } from "vitest";
import { gendersText, groupByGender, stageText } from "./showcase";

const tournament = {
  status: "published",
  registration_opens_at: "2027-01-01T10:00:00+01:00",
  registration_closes_at: "2027-01-20T22:00:00+01:00",
};

describe("stageText", () => {
  it.each([
    ["2026-12-30T10:00:00Z", "Inscripción desde el 01/01/2027"],
    ["2027-01-10T10:00:00Z", "Inscripción abierta"],
    ["2027-01-21T10:00:00Z", "Inscripción cerrada"],
  ])("según el plazo en %s", (now, text) => {
    expect(stageText(tournament, new Date(now))).toBe(text);
  });

  it("no anuncia un plazo que no se ha configurado", () => {
    expect(stageText({ ...tournament, registration_opens_at: null }, new Date())).toBe("Próxima convocatoria");
  });

  it("un torneo en curso no habla de inscripciones", () => {
    expect(stageText({ ...tournament, status: "in_progress" }, new Date("2027-01-10"))).toBe("Se está jugando");
  });
});

it("un torneo terminado no se anuncia como próximo", () => {
  expect(stageText({ ...tournament, status: "finished" }, new Date("2027-02-10"))).toBe("Terminado");
});

describe("modalidades", () => {
  it("agrupa en orden fijo y omite las vacías", () => {
    const groups = groupByGender([
      { gender: "female", id: 1 },
      { gender: "male", id: 2 },
      { gender: "male", id: 3 },
    ]);
    expect(groups.map(({ label, categories }) => [label, categories.map(({ id }) => id)])).toEqual([
      ["Masculina", [2, 3]],
      ["Femenina", [1]],
    ]);
  });

  it("las nombra en una frase", () => {
    expect(gendersText(["female", "male"])).toBe("Masculinas y femeninas");
    expect(gendersText(["mixed", "male", "female"])).toBe("Masculinas, femeninas y mixtas");
    expect(gendersText(["female"])).toBe("Femeninas");
  });
});
