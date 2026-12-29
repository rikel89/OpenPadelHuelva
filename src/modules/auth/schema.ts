import { z } from "zod";

/** bcrypt solo tiene en cuenta los primeros 72 bytes, y Supabase rechaza contraseñas más largas. */
const MAX_BYTES = 72;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Escribe un correo válido, por ejemplo nombre@correo.es."));

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Escribe tu contraseña."),
});

export const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Usa al menos 8 caracteres.")
      .regex(/\p{L}/u, "Incluye al menos una letra.")
      .regex(/\d/, "Incluye al menos un número.")
      .refine((value) => new TextEncoder().encode(value).length <= MAX_BYTES, "Es demasiado larga."),
    confirm: z.string(),
  })
  .refine(({ password, confirm }) => password === confirm, {
    path: ["confirm"],
    message: "Las dos contraseñas no coinciden.",
    when: () => true,
  });
