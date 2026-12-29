import { z } from "zod";
import { fromLocalInput } from "@/lib/dates";
import { parseEuros } from "@/lib/money";

/** Plazas que admite la empresa en cada categoría de un torneo (28/12/2026). */
export const CAPACITY_LIMITS = { min: 8, max: 16 };

export const MAX_PRIZES = 100;

/** Valor del desplegable de club que despliega los campos de un club nuevo. */
export const NEW_CLUB = "new";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Usa como máximo ${max} caracteres.`)
    .transform((value) => value || null);
const requiredText = (message: string, max: number) =>
  z.string().trim().min(1, message).max(max, `Usa como máximo ${max} caracteres.`);
const optionalMoment = z.union([z.literal(""), z.iso.datetime({ local: true })], {
  error: "Escribe la fecha y la hora completas.",
});

export const tournamentSchema = z
  .object({
    name: requiredText("Escribe el nombre del torneo.", 120),
    description: optionalText(2000),
    regulations: optionalText(20000),
    clubId: z.union([z.literal(""), z.literal(NEW_CLUB), z.uuid()], { error: "Elige una sede de la lista." }),
    clubName: z.string().trim().max(120, "Usa como máximo 120 caracteres.").default(""),
    clubCity: z.string().trim().max(80, "Usa como máximo 80 caracteres.").default(""),
    clubAddress: optionalText(200).default(null),
    startsOn: z.iso.date("Elige el primer día del torneo."),
    endsOn: z.iso.date("Elige el último día del torneo."),
    opensAt: optionalMoment,
    closesAt: optionalMoment,
  })
  .check(({ value, issues }) => {
    const problem = (path: keyof typeof value, message: string) =>
      issues.push({ code: "custom", input: value[path], path: [path], message });

    if (value.clubId === NEW_CLUB) {
      if (!value.clubName) problem("clubName", "Escribe el nombre de la sede.");
      if (!value.clubCity) problem("clubCity", "Escribe la localidad de la sede.");
    }
    if (value.endsOn < value.startsOn) {
      problem("endsOn", "El último día no puede ser anterior al primero.");
    }
    if (value.opensAt && !value.closesAt) problem("closesAt", "Indica también cuándo se cierra.");
    if (value.closesAt && !value.opensAt) problem("opensAt", "Indica también cuándo se abre.");
    if (value.opensAt && value.closesAt) {
      if (value.closesAt <= value.opensAt) {
        problem("closesAt", "El cierre debe ser posterior a la apertura.");
      } else if (value.closesAt.slice(0, 10) > value.endsOn) {
        problem("closesAt", "El cierre no puede ser posterior al último día del torneo.");
      }
    }
  })
  .transform((value) => ({
    club:
      value.clubId === NEW_CLUB
        ? { name: value.clubName, city: value.clubCity, address: value.clubAddress }
        : value.clubId || null,
    fields: {
      name: value.name,
      description: value.description,
      regulations: value.regulations,
      starts_on: value.startsOn,
      ends_on: value.endsOn,
      registration_opens_at: value.opensAt ? fromLocalInput(value.opensAt) : null,
      registration_closes_at: value.closesAt ? fromLocalInput(value.closesAt) : null,
    },
  }));

const excludedCategory = z.object({ categoryId: z.uuid(), included: z.literal(false) });
const includedCategory = z.object({
  categoryId: z.uuid(),
  included: z.literal(true),
  capacity: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Escribe las plazas con un número.")
    .transform(Number)
    .pipe(
      z
        .number()
        .min(CAPACITY_LIMITS.min, `El mínimo es ${CAPACITY_LIMITS.min} parejas.`)
        .max(CAPACITY_LIMITS.max, `El máximo es ${CAPACITY_LIMITS.max} parejas.`),
    ),
  price: z.string().transform((value, context) => {
    const cents = parseEuros(value);
    if (cents !== null) return cents;
    context.addIssue({ code: "custom", message: "Escribe un precio como 40 o 40,50." });
    return z.NEVER;
  }),
  isOpen: z.boolean(),
});

export const tournamentCategoriesSchema = z
  .array(z.discriminatedUnion("included", [excludedCategory, includedCategory]))
  .max(100);

/** Lee los campos `capacity.<id>`, `price.<id>`... que envía el formulario de categorías. */
export function readCategoryRows(formData: FormData) {
  return formData.getAll("categoryId").map((id) => ({
    categoryId: String(id),
    included: formData.get(`included.${id}`) === "on",
    capacity: String(formData.get(`capacity.${id}`) ?? ""),
    price: String(formData.get(`price.${id}`) ?? ""),
    isOpen: formData.get(`isOpen.${id}`) === "on",
  }));
}

export const tournamentPrizesSchema = z
  .array(
    z.object({
      title: requiredText("Escribe el premio o quita la fila.", 200),
      // Vacío: vale para todas las categorías o para los dos cuadros.
      categoryId: z.union([z.literal(""), z.uuid()]).transform((value) => value || null),
      bracket: z.enum(["", "main", "consolation"]).transform((value) => value || null),
    }),
  )
  .max(MAX_PRIZES);

/** Lee los campos `title.<clave>`, `bracket.<clave>`... de cada fila del formulario de premios. */
export function readPrizeRows(formData: FormData) {
  const keys = formData.getAll("prizeKey").map(String);
  const rows = keys.map((key) => ({
    title: String(formData.get(`title.${key}`) ?? ""),
    categoryId: String(formData.get(`categoryId.${key}`) ?? ""),
    bracket: String(formData.get(`bracket.${key}`) ?? ""),
  }));
  return { keys, rows };
}

export const MAX_SPONSORS = 50;

export const tournamentSponsorsSchema = z
  .array(z.uuid())
  .max(MAX_SPONSORS)
  .transform((ids) => [...new Set(ids)]);

export const sponsorSchema = z.object({
  name: requiredText("Escribe el nombre del patrocinador.", 80),
  // Se admite «www.ejemplo.es»: lo normal es copiarla sin el principio.
  websiteUrl: z
    .string()
    .trim()
    .max(300, "Usa como máximo 300 caracteres.")
    .transform((value) => (value && !/^[a-z][a-z0-9+.-]*:/i.test(value) ? `https://${value}` : value))
    .pipe(
      z.union([
        z.literal(""),
        z.url({ protocol: /^https$/, hostname: z.regexes.domain }),
      ], { error: "Escribe una web como https://www.ejemplo.es." }),
    )
    .transform((value) => value || undefined),
  removeLogo: z.literal("on").optional().transform(Boolean),
});

export const catalogCategorySchema = z.object({
  name: requiredText("Escribe el nombre de la categoría.", 80),
  shortName: requiredText("Escribe el nombre corto.", 30),
  gender: z.enum(["male", "female", "mixed"], "Elige una modalidad."),
  sortOrder: z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, "Escribe un número, por ejemplo 10.")
    .transform(Number),
  isActive: z.literal("on").optional().transform(Boolean),
});
