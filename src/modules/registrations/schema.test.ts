import { describe, expect, it } from "vitest";
import { invalidForm } from "@/modules/tournaments/form-state";
import { consentDocuments } from "./consents";
import { pairFormSchema, readPairForm } from "./schema";

const valid: Record<string, string> = {
  categoryId: "70000000-0000-4000-8000-000000000001",
  priceCents: "4000",
  idempotencyKey: "70000000-0000-4000-8000-000000000002",
  "one.firstName": "Ana",
  "one.lastName": "Prueba",
  "one.email": "ana@example.com",
  "one.phone": "600000001",
  "one.birthDate": "1990-01-01",
  "two.firstName": "Eva",
  "two.lastName": "Prueba",
  "two.email": "eva@example.com",
  "two.phone": "600000002",
  "two.birthDate": "1991-01-01",
  notes: "",
  acceptTerms: "on",
  partnerAgrees: "on",
};

function parse(changes: Record<string, string | undefined> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...valid, ...changes })) {
    if (value !== undefined) form.set(name, value);
  }
  return pairFormSchema.safeParse(readPairForm(form));
}

describe("formulario de inscripción", () => {
  it("acepta una pareja completa y normaliza sus datos", () => {
    expect(parse({ "two.email": " EVA@example.com" }).data?.two).toMatchObject({
      email: "eva@example.com",
      phone: "+34600000002",
    });
  });

  it.each(["categoryId", "one.phone", "two.birthDate", "acceptTerms", "partnerAgrees"])(
    "sin %s marca ese campo",
    (name) => {
      const result = parse({ [name]: undefined });
      const state = invalidForm(result.error!, (path) => path.join("."));
      expect(state.status === "error" && Object.keys(state.fields)).toEqual([name]);
    },
  );
});

describe("textos aceptados", () => {
  it("la versión de la normativa cambia con su contenido y no existe sin ella", () => {
    const version = (text: string | null) =>
      consentDocuments(text).find(({ kind }) => kind === "regulations")?.document_version;
    expect(version("A")).not.toBe(version("B"));
    expect(version(null)).toBeUndefined();
  });
});
