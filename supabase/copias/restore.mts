/**
 * Recupera una copia de `npm run db:backup` en una base con las tablas creadas y SIN datos.
 * Si la base ya tiene algo, no toca nada. O entra la copia entera o no entra nada.
 *
 *   npm run db:restore -- copias/archivo.sql.gz    en la base local, tras `npx supabase db reset --no-seed`
 *
 * Para un proyecto nuevo de Supabase, pon su cadena de conexión en RESTORE_DATABASE_URL (ver README).
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import pg from "pg";

const file = process.argv[2];
if (!file) throw new Error("Indica la copia: npm run db:restore -- copias/archivo.sql.gz");
const sql = gunzipSync(readFileSync(file)).toString("utf8");
if (!sql.includes("PostgreSQL database dump complete")) throw new Error("La copia está incompleta.");

const db = new pg.Client({
  connectionString: process.env.RESTORE_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
});
await db.connect();
try {
  await db.query("begin");
  const { rows: [{ used }] } = await db.query(
    `select exists (select 1 from auth.users) or exists (select 1 from public.players)
         or exists (select 1 from public.tournaments) or exists (select 1 from public.categories) as used`);
  if (used) throw new Error("Esa base ya tiene datos. Restaura en una vacía: no se ha cambiado nada.");
  // La copia desactiva los triggers mientras entra: ni se repiten avisos ni se anotan cambios.
  await db.query(sql);
  const { rows: [counts] } = await db.query(
    `select (select count(*) from public.tournaments) as torneos, (select count(*) from public.players) as jugadores,
            (select count(*) from public.registrations) as inscripciones, (select count(*) from public.matches) as partidos,
            (select count(*) from auth.users) as cuentas`);
  await db.query("commit");
  console.log("Copia recuperada:", Object.entries(counts).map(([what, count]) => `${count} ${what}`).join(", "));
} catch (error) {
  await db.query("rollback");
  throw error;
} finally {
  await db.end();
}
