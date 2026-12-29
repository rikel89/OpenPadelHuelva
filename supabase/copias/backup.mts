/**
 * Copia de seguridad de todos los datos en un solo archivo comprimido, dentro de `copias/`.
 * Incluye los carteles y las cuentas de acceso, porque también están en la base de datos.
 *
 *   npm run db:backup                 la base local
 *   npm run db:backup -- --remote     el proyecto de Supabase conectado con `npx supabase link`
 *
 * El archivo lleva datos personales SIN CIFRAR: no lo subas al repositorio, que es público.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const unknown = process.argv.slice(2).filter((arg) => arg !== "--remote");
if (unknown.length > 0) throw new Error(`No se reconoce ${unknown.join(" ")}. Solo se admite --remote.`);
const source = process.argv.includes("--remote") ? "--remote" : "";

/** Sesiones abiertas y códigos de un solo uso: no hacen falta y permitirían entrar en cuentas ajenas. */
const TEMPORARY = ["auth.sessions", "auth.refresh_tokens", "auth.one_time_tokens", "auth.flow_state",
  "auth.mfa_amr_claims", "auth.mfa_challenges", "auth.audit_log_entries", "auth.schema_migrations"];

const name = `copias/${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}Z-${source ? "supabase" : "local"}`;
mkdirSync("copias", { recursive: true });
try {
  // En Windows, npx solo se encuentra a través del intérprete de comandos. Ningún argumento viene de fuera.
  const { status } = spawnSync(
    ["npx supabase db dump", source, "--data-only", "--schema public,auth", "--exclude", TEMPORARY.join(","), "--file", `${name}.sql`].join(" "),
    { shell: true, stdio: ["inherit", "ignore", "inherit"] },
  );
  if (status !== 0) throw new Error("No se ha podido hacer la copia.");
  const sql = readFileSync(`${name}.sql`);
  // pg_dump escribe esta línea al terminar: sin ella, la copia está a medias.
  if (!sql.includes("PostgreSQL database dump complete")) throw new Error("La copia ha quedado incompleta.");
  writeFileSync(`${name}.sql.gz`, gzipSync(sql), { mode: 0o600 });
} finally {
  rmSync(`${name}.sql`, { force: true });
}
console.log(`Copia guardada en ${name}.sql.gz. Llévala a un sitio privado fuera de este ordenador.`);
