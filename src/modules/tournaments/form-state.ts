import type { z } from "zod";

export type FormState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string; fields: Record<string, string> };

export const formError = (message: string, fields: Record<string, string> = {}): FormState => ({
  status: "error",
  message,
  fields,
});

/** Primer error de cada campo. `nameOf` traduce la ruta al nombre del campo en el formulario. */
export function invalidForm(
  error: z.ZodError,
  nameOf: (path: PropertyKey[]) => string = (path) => String(path[0]),
  message = "Revisa los campos marcados. No se ha guardado nada.",
): FormState {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[nameOf(issue.path)] ??= issue.message;
  return formError(message, fields);
}
