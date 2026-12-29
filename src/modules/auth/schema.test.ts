import { expect, it } from "vitest";
import { newPasswordSchema, signInSchema } from "./schema";

const messages = (password: string, confirm = password) =>
  newPasswordSchema.safeParse({ password, confirm }).error?.issues.map((issue) => issue.message) ?? [];

it("admite una contraseña con letras y números", () => {
  expect(messages("padel-huelva-1")).toEqual([]);
});

it.each([
  ["pista1", "Usa al menos 8 caracteres."],
  ["123456789", "Incluye al menos una letra."],
  ["solo-letras", "Incluye al menos un número."],
  [`1${"ñ".repeat(36)}`, "Es demasiado larga."],
])("rechaza %s", (password, message) => {
  expect(messages(password)).toEqual([message]);
});

it("avisa si las dos no coinciden, aunque la primera ya esté mal", () => {
  expect(messages("pista1", "otra")).toEqual(["Usa al menos 8 caracteres.", "Las dos contraseñas no coinciden."]);
});

it("al entrar limpia el correo y no toca la contraseña", () => {
  expect(signInSchema.parse({ email: " Ana@Correo.es ", password: " a " })).toEqual({ email: "ana@correo.es", password: " a " });
});
