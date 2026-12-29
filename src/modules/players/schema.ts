import { z } from "zod";

/** Normaliza a formato internacional. Sin prefijo se entiende que es un número español. */
export function normalizePhone(value: string): string {
  const compact = value.replace(/[\s().-]/g, "").replace(/^00/, "+");
  return /^[6789]\d{8}$/.test(compact) ? `+34${compact}` : compact;
}

const isRealDate = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

export const playerInputSchema = z.object({
  firstName: z.string().trim().min(1, "Escribe el nombre").max(80, "El nombre es demasiado largo"),
  lastName: z
    .string()
    .trim()
    .min(1, "Escribe los apellidos")
    .max(120, "Los apellidos son demasiado largos"),
  email: z.string().trim().toLowerCase().pipe(z.email("Escribe un correo válido")),
  phone: z
    .string()
    .transform(normalizePhone)
    .pipe(z.string().regex(/^\+[1-9]\d{6,14}$/, "Escribe un teléfono válido")),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Escribe la fecha de nacimiento")
    .refine(isRealDate, "Esa fecha no existe")
    .refine((value) => value > "1900-01-01" && new Date(value) < new Date(), {
      message: "Revisa la fecha de nacimiento",
    }),
});

export type PlayerInput = z.infer<typeof playerInputSchema>;

/** Datos de un jugador tal como los guarda cada inscripción en `registration_submissions`. */
export const submittedPlayerSchema = z.object({
  first_name: z.string(),
  last_name: z.string(),
  phone: z.string(),
  birth_date: z.string(),
  display_name: z.string(),
});

/** Datos de un jugador como los reciben las funciones de la base de datos. */
export const toSubmittedPlayer = (player: PlayerInput) => ({
  first_name: player.firstName,
  last_name: player.lastName,
  email: player.email,
  phone: player.phone,
  birth_date: player.birthDate,
  display_name: publicDisplayName(player.firstName, player.lastName),
});

/** Nombre que se muestra a otras personas, con apellidos. */
export const publicDisplayName = (firstName: string, lastName: string): string =>
  `${firstName} ${lastName}`.trim().replace(/\s+/g, " ");
