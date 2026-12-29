/**
 * Mide las páginas de la aplicación compilada con los datos de `load.mts`.
 *
 *   npm run build && npm start      en otra ventana
 *   npm run perf:measure            una visita detrás de otra y 40 a la vez
 *
 * Los tiempos dependen del ordenador: sirven para comparar antes y después de un cambio en el mismo.
 */
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (![site, url].every((value) => URL.canParse(value) && ["127.0.0.1", "localhost"].includes(new URL(value).hostname))) {
  throw new Error("Esta medición es solo para el ordenador local.");
}
const auth = { auth: { persistSession: false } };

/** Cookie de sesión de una cuenta de prueba, sin pasar por el buzón. */
async function signIn(email: string) {
  const { data, error } = await createClient(url, process.env.SUPABASE_SECRET_KEY!, auth)
    .auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const { data: verified, error: failure } = await createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, auth)
    .auth.verifyOtp({ type: "email", token_hash: data.properties.hashed_token });
  if (failure) throw failure;
  const value = `base64-${Buffer.from(JSON.stringify(verified.session)).toString("base64url")}`;
  const name = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
  if (value.length <= 3180) return `${name}=${value}`;
  return value.match(/.{1,3180}/g)!.map((chunk, index) => `${name}.${index}=${chunk}`).join("; ");
}

async function visit(path: string, cookie: string) {
  const start = performance.now();
  const response = await fetch(site + path, { headers: { cookie }, redirect: "manual" });
  const body = await response.text();
  if (response.status !== 200) throw new Error(`${path} responde ${response.status}`);
  return { ms: performance.now() - start, bytes: body.length };
}
const at = (times: number[], part: number) => Math.round(times.toSorted((a, b) => a - b)[Math.ceil(times.length * part) - 1]);

const db = new pg.Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
await db.connect();
const { rows: [current] } = await db.query("select id, slug from public.tournaments where slug like 'carga-%' and status = 'in_progress'");
await db.end();
if (!current) throw new Error("Faltan los datos: npm run perf:load -- --llenar");

const [player, admin] = [await signIn("jugador@openpadel.test"), await signIn("admin@openpadel.test")];
const pages: [string, string, string][] = [
  ["Portada", "/", ""],
  ["Torneo", `/torneos/${current.slug}`, ""],
  ["Cuadros", `/torneos/${current.slug}/cuadros`, ""],
  ["Horarios", `/torneos/${current.slug}/horarios`, ""],
  ["Jugador", "/mi", player],
  ["Historial", "/mi/historial", player],
  ["Panel", `/admin?torneo=${current.id}`, admin],
  ["Panel: torneos", "/admin/torneos", admin],
  ["Panel: inscripciones", `/admin/inscripciones?torneo=${current.id}`, admin],
  ["Panel: horarios", `/admin/horarios?torneo=${current.id}`, admin],
  ["Panel: jugadores", "/admin/jugadores?q=apellido", admin],
];
const report: Record<string, object> = {};
for (const [name, path, cookie] of pages) {
  await visit(path, cookie);
  const times: number[] = [];
  let bytes = 0;
  for (let index = 0; index < 8; index++) {
    const result = await visit(path, cookie);
    times.push(result.ms);
    bytes = result.bytes;
  }
  report[name] = { "mediana (ms)": at(times, 0.5), "peor (ms)": at(times, 1), "página (KB)": Math.round(bytes / 1024) };
}
console.table(report);

// El día del torneo: muchos móviles abriendo a la vez lo público.
const crowd: Record<string, object> = {};
for (const [name, path, cookie] of pages.slice(0, 4)) {
  const times: number[] = [];
  let failed = 0;
  const start = performance.now();
  await Promise.all(Array.from({ length: 40 }, async () => {
    for (let index = 0; index < 4; index++) {
      try {
        times.push((await visit(path, cookie)).ms);
      } catch {
        failed += 1;
      }
    }
  }));
  crowd[name] = {
    "visitas por segundo": Math.round((times.length * 1000) / (performance.now() - start)),
    "mediana (ms)": at(times, 0.5), "95 % (ms)": at(times, 0.95), fallos: failed,
  };
}
console.log("40 visitas a la vez:");
console.table(crowd);
