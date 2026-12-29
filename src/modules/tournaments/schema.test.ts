import { describe, expect, it } from "vitest";
import { invalidForm } from "./form-state";
import {
  NEW_CLUB,
  readCategoryRows,
  readPrizeRows,
  sponsorSchema,
  tournamentCategoriesSchema,
  tournamentPrizesSchema,
  tournamentSchema,
} from "./schema";
import { slugify } from "./slug";

const valid = {
  name: " Torneo de Otoño ",
  description: "",
  regulations: "",
  clubId: "",
  startsOn: "2027-10-09",
  endsOn: "2027-10-10",
  opensAt: "2027-09-01T10:00",
  closesAt: "2027-10-06T22:00",
};
const errorsOf = (changes: Record<string, string>) => {
  const result = tournamentSchema.safeParse({ ...valid, ...changes });
  const state = result.success ? null : invalidForm(result.error);
  return state?.status === "error" ? Object.keys(state.fields) : [];
};

describe("datos del torneo", () => {
  it("limpia los textos y conserva la hora de Madrid", () => {
    expect(tournamentSchema.parse(valid)).toEqual({
      club: null,
      fields: {
        name: "Torneo de Otoño",
        description: null,
        regulations: null,
        starts_on: "2027-10-09",
        ends_on: "2027-10-10",
        registration_opens_at: "2027-09-01 10:00 Europe/Madrid",
        registration_closes_at: "2027-10-06 22:00 Europe/Madrid",
      },
    });
  });

  it("admite un borrador sin plazo de inscripción", () => {
    expect(errorsOf({ opensAt: "", closesAt: "" })).toEqual([]);
  });

  it.each([
    [{ name: "  " }, "name"],
    [{ startsOn: "" }, "startsOn"],
    [{ endsOn: "2027-10-08", closesAt: "2027-10-01T10:00" }, "endsOn"],
    [{ opensAt: "" }, "opensAt"],
    [{ closesAt: "" }, "closesAt"],
    [{ closesAt: "2027-09-01T10:00" }, "closesAt"],
    [{ closesAt: "2027-10-11T00:00" }, "closesAt"],
    [{ clubId: "otro" }, "clubId"],
  ])("rechaza %o y marca %s", (changes, field) => {
    expect(errorsOf(changes)).toEqual([field]);
  });

  it("un club nuevo necesita nombre y localidad", () => {
    expect(errorsOf({ clubId: NEW_CLUB })).toEqual(["clubName", "clubCity"]);
    expect(
      tournamentSchema.parse({ ...valid, clubId: NEW_CLUB, clubName: "Club", clubCity: "Huelva" }).club,
    ).toEqual({ name: "Club", city: "Huelva", address: null });
  });
});

describe("categorías del torneo", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const read = (fields: Record<string, string>) => {
    const form = new FormData();
    form.append("categoryId", A);
    form.append("categoryId", B);
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    return tournamentCategoriesSchema.safeParse(readCategoryRows(form));
  };

  it("lee las incluidas y no exige plazas ni precio a las demás", () => {
    expect(read({ [`included.${A}`]: "on", [`capacity.${A}`]: "8", [`price.${A}`]: "40,50" }).data).toEqual([
      { categoryId: A, included: true, capacity: 8, price: 4050, isOpen: false },
      { categoryId: B, included: false },
    ]);
  });

  it.each([
    ["7", "40"],
    ["17", "40"],
    ["", "40"],
    ["8,5", "40"],
    ["8", ""],
    ["8", "gratis"],
  ])("rechaza %s plazas a %s €", (capacity, price) => {
    expect(
      read({ [`included.${A}`]: "on", [`capacity.${A}`]: capacity, [`price.${A}`]: price }).success,
    ).toBe(false);
  });
});

it("lee los premios en orden y señala la fila sin texto", () => {
  const form = new FormData();
  const id = "11111111-1111-4111-8111-111111111111";
  for (const [key, title, category, bracket] of [["b", " Paletero ", id, "main"], ["a", "", "", ""]]) {
    form.append("prizeKey", key);
    form.set(`title.${key}`, title);
    form.set(`categoryId.${key}`, category);
    form.set(`bracket.${key}`, bracket);
  }
  const { keys, rows } = readPrizeRows(form);
  expect(keys).toEqual(["b", "a"]);
  expect(tournamentPrizesSchema.parse(rows.slice(0, 1))).toEqual([
    { title: "Paletero", categoryId: id, bracket: "main" },
  ]);
  expect(tournamentPrizesSchema.safeParse(rows).error?.issues.map(({ path }) => path)).toEqual([[1, "title"]]);
});

it.each([
  ["Torneo de Ñora 2027", "torneo-de-nora-2027"],
  ["2ª Masculina  +45", "2-masculina-45"],
  ["¡¿?!", "torneo"],
])("la dirección de «%s» es %s", (name, slug) => {
  expect(slugify(name)).toBe(slug);
});

it.each([
  ["www.ejemplo.es", "https://www.ejemplo.es"],
  ["https://ejemplo.es/padel?a=1", "https://ejemplo.es/padel?a=1"],
  ["", undefined],
])("la web «%s» de un patrocinador se guarda como %s", (websiteUrl, saved) => {
  expect(sponsorSchema.parse({ name: "Marisma", websiteUrl })).toEqual({
    name: "Marisma",
    websiteUrl: saved,
    removeLogo: false,
  });
});

it.each(["http://ejemplo.es", "javascript:alert(1)", "ejemplo", "no es una web"])(
  "rechaza la web de patrocinador «%s»",
  (websiteUrl) => {
    expect(sponsorSchema.safeParse({ name: "Marisma", websiteUrl }).success).toBe(false);
  },
);
