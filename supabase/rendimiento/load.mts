/**
 * Llena la base LOCAL como estaría tras cinco años de uso, para medir la aplicación con muchos datos:
 * 60 torneos terminados y uno en juego, cada uno con 96 parejas en seis categorías. Personas ficticias.
 *
 *   npm run perf:load -- --llenar    necesita `npm run db:demo` antes
 *
 * Para quitarlo hay que recrear la base: `npm run db:reset`.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { applyResult, resolveBracket, type MatchResult } from "../../src/modules/competition/bracket.ts";
import { buildMatches, drawEntries } from "../../src/modules/competition/draw.ts";
import { toRow } from "../../src/modules/competition/rows.ts";
import { consentDocuments } from "../../src/modules/registrations/consents.ts";

const connectionString = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname)) {
  throw new Error("Estos datos son solo para una base de datos local.");
}
if (!process.argv.includes("--llenar")) {
  throw new Error("Esto llena la base local con miles de datos ficticios. Si es lo que quieres, añade --llenar.");
}

const FINISHED = 60;
const PLAYERS = 3000;
const PAIRS = 16;
const PRICE = 4000;
const REGULATIONS = "Texto de ejemplo.";
/** Juega en todos los torneos: es el historial más largo posible. */
const VETERAN = "jugador@openpadel.test";

const db = new pg.Client({ connectionString });
const query = (sql: string, params: unknown[] = []) => db.query(sql, params);
const one = async (sql: string, params: unknown[] = []) =>
  Object.values((await query(sql, params)).rows[0] ?? {})[0] as string;

const people = Array.from({ length: PLAYERS }, (_, n) => ({
  first_name: `Nombre${n}`, last_name: `Apellido${n % 700} Segundo${n % 90}`, display_name: `Nombre${n} Apellido${n % 700} Segundo${n % 90}`,
  email: `carga${n}@carga.openpadel.test`, phone: `+34611${String(n).padStart(6, "0")}`, birth_date: "1990-05-10",
}));

/** Resultados de todos los partidos, o solo de la primera ronda. */
function play(nodes: ReturnType<typeof buildMatches>, isOver: boolean) {
  const results = new Map<string, MatchResult>();
  let states = resolveBracket(nodes, results);
  for (;;) {
    const next = states.find(({ a, b, result, node }) =>
      a.kind === "pair" && b.kind === "pair" && !result && (isOver || (node.bracket === "main" && node.round === 1)));
    if (!next || next.a.kind !== "pair" || next.b.kind !== "pair") return states;
    const result: MatchResult = {
      pairA: next.a.id, pairB: next.b.id, winnerId: next.a.id, outcome: "played",
      sets: [{ a: 6, b: 3 }, { a: 4, b: 6 }, { a: 7, b: 5 }], loserContinues: true,
    };
    states = applyResult(nodes, results, next.node.id, result).states;
    results.set(next.node.id, result);
  }
}

async function tournament(index: number, veteran: (typeof people)[number]) {
  const isOver = index < FINISHED;
  const id = randomUUID();
  const day = isOver ? `current_date - ${(FINISHED - index) * 30}` : "current_date";
  await query(
    `insert into public.tournaments (id, slug, name, regulations, status, club_id, starts_on, ends_on,
       registration_opens_at, registration_closes_at, rules, draws_public)
     select $1, $2, $3, $4, 'published', c.id, ${day}, ${day} + 1, now() - interval '9 days', now() + interval '1 day', '{"matchMinutes": 75}', true
       from public.clubs c order by c.created_at limit 1`,
    [id, `carga-${index}`, `Torneo de carga ${index}`, REGULATIONS]);
  await query(
    `insert into public.tournament_categories (tournament_id, category_id, capacity, price_cents)
     select $1, id, $2, $3 from public.categories order by sort_order limit 6`, [id, PAIRS, PRICE]);
  const { rows: categories } = await query("select id from public.tournament_categories where tournament_id = $1", [id]);

  for (const [order, category] of categories.entries()) {
    const ids: string[] = [];
    for (let pair = 0; pair < PAIRS; pair++) {
      const first = (index * 97 + (order * PAIRS + pair) * 2) % PLAYERS;
      const players = [order === 0 && pair === 0 ? veteran : people[first], people[(first + 1) % PLAYERS]];
      const token = await one("select public.create_pair_registration($1, $2, $3, $4, $5, 2)",
        [category.id, randomUUID(), PRICE, JSON.stringify(players), JSON.stringify(consentDocuments(REGULATIONS))]);
      ids.push(await one("select id from public.registrations where access_token = $1", [token]));
    }
    const entries = drawEntries(ids, `carga-${index}-${order}`);
    const nodes = buildMatches(entries, { consolation: true, byeLosers: false }, randomUUID);
    const drawId = await one("select public.save_draft_draw($1, null, $2, '{}', $3, $4, 'draw')", [
      category.id, `carga-${index}-${order}`,
      JSON.stringify(entries.map((entry) => ({ registration_id: entry.registrationId, position: entry.position }))),
      JSON.stringify(play(nodes, isOver).map(toRow)),
    ]);
    // Se publica sin `publish_draw`, que no admite un cuadro ya jugado.
    await query("update public.draws set status = 'published', published_at = now() where id = $1", [drawId]);
  }
  const inTournament = `(select d.id from public.draws d join public.tournament_categories tc
    on tc.id = d.tournament_category_id where tc.tournament_id = $1)`;
  await query(
    `update public.matches m set court_id = x.court_id, scheduled_at = x.at,
            status = case when m.status = 'pending' then 'scheduled' else m.status end
       from (select q.id, c.id as court_id, (${day})::timestamptz + interval '9 hours' + interval '75 minutes' * (q.n / 6) as at
               from (select id, row_number() over (order by round, id) - 1 as n from public.matches where draw_id in ${inTournament}) q
               join lateral (select id from public.courts where club_id = (select club_id from public.tournaments where id = $1)
                              order by sort_order offset q.n % 4 limit 1) c on true) x
      where x.id = m.id and m.status <> 'cancelled'`, [id]);
  await query(
    `insert into public.payments (registration_id, method, status, amount_cents, paid_at)
     select r.id, 'manual', 'succeeded', $2, now() from public.registrations r
       join public.tournament_categories tc on tc.id = r.tournament_category_id where tc.tournament_id = $1`, [id, PRICE]);
  await query("update public.tournaments set status = $2 where id = $1", [id, isOver ? "finished" : "in_progress"]);
}

await db.connect();
try {
  await query("begin");
  const { rows: [veteran] } = await query(
    `select pp.first_name, pp.last_name, pp.email, pp.phone, pp.birth_date::text, p.display_name
       from public.player_private pp join public.players p on p.id = pp.player_id where pp.email = $1`, [VETERAN]);
  if (!veteran) throw new Error("Falta la cuenta de prueba: ejecuta antes `npm run db:demo`.");
  for (let index = 0; index <= FINISHED; index++) await tournament(index, veteran);
  await query("set constraints all immediate");
  // Ningún aviso debe salir hacia el buzón de pruebas.
  await query(`update public.email_messages e set status = 'sent', sent_at = now()
    from public.tournaments t where t.id = e.tournament_id and t.slug like 'carga-%'`);
  await query("commit");
  await query("analyze");
  console.log("Listo: 61 torneos de carga. Para quitarlos, npm run db:reset.");
} catch (error) {
  await query("rollback");
  throw error;
} finally {
  await db.end();
}
