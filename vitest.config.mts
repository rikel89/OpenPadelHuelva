import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const resolve = { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } };

export default defineConfig({
  test: {
    projects: [
      { resolve, test: { name: "unit", include: ["src/**/*.test.ts"] } },
      // Necesita la base de datos local con los datos de demostración (npm run db:start).
      { resolve, test: { name: "db", include: ["supabase/tests/**/*.test.ts"], fileParallelism: false } },
    ],
  },
});
