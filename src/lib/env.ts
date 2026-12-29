import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url(),
});

/** Falla con un mensaje claro si falta configuración, en lugar de un error de red posterior. */
export function getPublicEnv() {
  // Next sustituye estas referencias al compilar: deben escribirse completas.
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  });
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Faltan variables de entorno o no son válidas: ${names}. Revisa .env.example.`);
  }
  return parsed.data;
}

/** Web publicada para probar: muestra un aviso en todas las páginas y pide a los buscadores que no la incluyan. */
export const isTestSite = process.env.TEST_SITE === "1";
