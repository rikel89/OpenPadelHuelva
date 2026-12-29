/**
 * Datos para enseñar la aplicación: un torneo a medias, otro con la inscripción abierta y uno terminado.
 * TODAS las personas, la sede y las marcas son ficticias.
 *
 *   npm run db:demo                  el torneo a medias termina hoy
 *   npm run db:demo -- 2026-12-30    termina ese día
 *
 * Se añade a lo que haya en la base local, sin borrar nada más. Volver a ejecutarlo deja como al principio
 * estos tres torneos: se pierde lo que se haya cambiado o inscrito en ellos.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { applyResult, resolveBracket, type MatchNode, type MatchResult } from "../../src/modules/competition/bracket.ts";
import { buildMatches, drawEntries } from "../../src/modules/competition/draw.ts";
import { changedRows, toRow } from "../../src/modules/competition/rows.ts";
import { localToInstant, today } from "../../src/lib/dates.ts";
import { publicDisplayName } from "../../src/modules/players/schema.ts";
import { consentDocuments } from "../../src/modules/registrations/consents.ts";

const connectionString = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname)) {
  throw new Error("Estos datos son solo para una base de datos local.");
}
const lastDay = process.argv[2] ?? today();
if (!/^\d{4}-\d{2}-\d{2}$/.test(lastDay)) throw new Error("Escribe el día así: 2026-12-30");

const id = (n: number) => `de300000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CLUB = id(1);
const [RUNNING, OPEN, FINISHED] = [id(11), id(12), id(13)];
const TOURNAMENTS = [RUNNING, OPEN, FINISHED];
const SPONSORS = [
  { id: id(21), name: "Marisma Deportes", logo: "logo-marisma" },
  { id: id(22), name: "Clínica Ribera", logo: "logo-clinica" },
  { id: id(23), name: "Hotel Punta Arena", logo: "logo-hotel" },
  { id: id(24), name: "Talleres Odiel", logo: "logo-talleres" },
  { id: id(25), name: "Bodega Dos Esteros", logo: "logo-bodega" },
];
/** El dominio .test no existe: ningún correo puede llegar a nadie. */
const DOMAIN = "demo.openpadel.test";
const PLAYER = "jugador@openpadel.test";
const PRICE = 4000;
const REGULATIONS = `Texto de ejemplo. La normativa real la redactará la organización.

1. Cada categoría se juega por eliminación directa, con cuadro absoluto y de consolación.
2. Quien pierde su primer partido pasa a la consolación.
3. No hay cabezas de serie: todas las parejas entran en el sorteo por igual.
4. Cada jugador puede inscribirse en dos categorías, con una pareja en cada una.
5. La inscripción se paga el día del torneo.`;

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
/** Sábado de esa semana o el siguiente. */
const saturday = (day: string) => addDays(day, (6 - new Date(`${day}T12:00:00Z`).getUTCDay()) % 7);
const at = (day: string, time: string) => new Date(localToInstant(`${day}T${time}`)).toISOString();

const db = new pg.Client({ connectionString });
const query = (sql: string, params: unknown[] = []) => db.query(sql, params);
async function one<T = string>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await query(sql, params);
  return (rows[0] ? Object.values(rows[0])[0] : undefined) as T;
}

/** Siempre los mismos números: cada carga da los mismos resultados. */
let seed = 7;
const random = (max: number) => {
  seed = (seed * 48271) % 2147483647;
  return seed % max;
};

// ---------------------------------------------------------------------------
// Personas
// ---------------------------------------------------------------------------
type Person = { first_name: string; last_name: string; email: string; phone: string; birth_date: string; display_name: string };
type Gender = "male" | "female";

const NAMES: Record<Gender, string[]> = {
  male: ["Álvaro", "Sergio", "Rubén", "Iván", "Hugo", "Adrián", "Mario", "Óscar", "Pablo", "Javier", "Raúl", "Daniel",
    "Marcos", "Nicolás", "Gonzalo", "Víctor", "Samuel", "Jorge", "Alberto", "Diego"],
  female: ["Lucía", "Marta", "Elena", "Sara", "Paula", "Nuria", "Irene", "Alba", "Rocío", "Laura", "Clara", "Inés",
    "Julia", "Silvia", "Eva", "Carmen", "Noelia", "Patricia", "Andrea", "Raquel"],
};
const SURNAMES = ["Molina", "Torres", "Ortega", "Navarro", "Villegas", "Prieto", "Gómez", "Ruiz", "Castro", "Delgado",
  "Vega", "Campos", "Iglesias", "Serrano", "Esteban", "Benítez", "Fuentes", "Herrera", "Jurado", "Luna", "Zamora"];

const shown = new Set<string>();
let people = 0;
function person(gender: Gender): Person {
  // Dos personas no pueden verse igual en un cuadro: "Pablo R." es solo una.
  for (;;) {
    const first = NAMES[gender][random(20)];
    const last = `${SURNAMES[random(21)]} ${SURNAMES[random(21)]}`;
    const display = publicDisplayName(first, last);
    if (shown.has(display)) continue;
    shown.add(display);
    people += 1;
    return {
      first_name: first, last_name: last, display_name: display, email: `jugador${people}@${DOMAIN}`,
      phone: `+34600${String(100000 + people)}`, birth_date: `${1975 + random(28)}-0${1 + random(9)}-1${random(10)}`,
    };
  }
}
const makePairs = (gender: Gender, count: number) =>
  Array.from({ length: count }, () => {
    const one = person(gender);
    let two = person(gender);
    while (two.first_name === one.first_name) two = person(gender);
    return [one, two];
  });

// ---------------------------------------------------------------------------
// Torneos, inscripciones y cuadros
// ---------------------------------------------------------------------------
async function image(name: string, width: number, height: number) {
  const content = readFileSync(new URL(`./imagenes/${name}.webp`, import.meta.url));
  return one("insert into public.images (content, width, height) values ($1, $2, $3) returning id", [content, width, height]);
}

async function tournament(values: {
  id: string; slug: string; name: string; description: string; poster: string; days: [string, string];
  sponsors: number[]; prizes: ["main" | "consolation", string, string?][]; capacity: Record<string, number>;
}) {
  await query(
    `insert into public.tournaments (id, slug, name, description, regulations, status, club_id, starts_on, ends_on,
       registration_opens_at, registration_closes_at, poster_id, rules)
     values ($1, $2, $3, $4, $5, 'published', $6, $7, $8, now() - interval '40 days', now() + interval '1 day', $9, $10)`,
    [values.id, values.slug, values.name, values.description, REGULATIONS, CLUB, ...values.days,
      await image(values.poster, 1000, 1414), { matchMinutes: 75 }],
  );
  for (const [slug, capacity] of Object.entries(values.capacity)) {
    await query(
      `insert into public.tournament_categories (tournament_id, category_id, capacity, price_cents)
       select $1, id, $3, $4 from public.categories where slug = $2`,
      [values.id, slug, capacity, PRICE],
    );
  }
  for (const [index, [bracket, title, category]] of values.prizes.entries()) {
    await query(
      `insert into public.tournament_prizes (tournament_id, bracket, title, sort_order, tournament_category_id)
       values ($1, $2, $3, $4, $5)`,
      [values.id, bracket, title, index + 1, category ? await categoryId(values.id, category) : null],
    );
  }
  for (const [index, sponsor] of values.sponsors.entries()) {
    await query("insert into public.tournament_sponsors (tournament_id, sponsor_id, sort_order) values ($1, $2, $3)",
      [values.id, SPONSORS[sponsor].id, index + 1]);
  }
}

const categoryId = (tournamentId: string, slug: string) =>
  one(
    `select tc.id from public.tournament_categories tc join public.categories c on c.id = tc.category_id
      where tc.tournament_id = $1 and c.slug = $2`,
    [tournamentId, slug],
  );

/** Con la misma función que el formulario de la web. Devuelve las inscripciones, en el orden recibido. */
async function register(tournamentId: string, slug: string, pairs: Person[][]) {
  const category = await categoryId(tournamentId, slug);
  const ids: string[] = [];
  for (const players of pairs) {
    const token = await one("select public.create_pair_registration($1, $2, $3, $4, $5, 2)",
      [category, randomUUID(), PRICE, JSON.stringify(players), JSON.stringify(consentDocuments(REGULATIONS))]);
    ids.push(await one("select id from public.registrations where access_token = $1", [token]));
  }
  return ids;
}

type Match = { node: MatchNode; category: string; done: boolean };
type Category = { slug: string; ids: string[]; done: (node: MatchNode) => boolean; favourite?: string };

const SCORES = [[[6, 3], [6, 4]], [[7, 5], [6, 2]], [[6, 4], [4, 6], [6, 3]], [[6, 1], [6, 4]], [[3, 6], [7, 5], [6, 4]],
  [[7, 6], [6, 3]], [[6, 2], [3, 6], [7, 5]], [[6, 4], [7, 6]]];

/** Sortea, asigna horas y pistas, publica y anota resultados como lo hace el panel. */
async function play(tournamentId: string, admin: string | null, categories: Category[], days: { day: string; times: string[] }[]) {
  const courts = (await query("select id from public.courts where club_id = $1 and is_active order by sort_order", [CLUB])).rows;
  const matches: Match[] = [];
  const drawIds = new Map<string, string>();
  for (const { slug, ids, done } of categories) {
    const entries = drawEntries(ids, `demo-${slug}`);
    const nodes = buildMatches(entries, { consolation: true, byeLosers: false }, randomUUID);
    const rules = { minPairs: 8, consolationEnabled: true, seedingEnabled: false, maxCategoriesPerPlayer: 2, matchMinutes: 75 };
    drawIds.set(slug, await one("select public.save_draft_draw($1, $2, $3, $4, $5, $6, 'draw')", [
      await categoryId(tournamentId, slug), admin, `demo-${slug}`, rules,
      JSON.stringify(entries.map((e) => ({ registration_id: e.registrationId, position: e.position }))),
      JSON.stringify(resolveBracket(nodes, new Map()).map(toRow)),
    ]));
    matches.push(...nodes.map((node) => ({ node, category: slug, done: done(node) })));
  }

  // Lo jugado, el primer día; lo pendiente, el segundo. Cada partido espera a que acaben los que lo alimentan.
  // Las finales van a la pista central, y las que ya tienen parejas, a la primera hora.
  const slots = days.flatMap(({ day, times }, index) => times.map((time) => ({ at: at(day, time), day: index })));
  const used = new Map<string, number>();
  const busy = new Map<number, Set<number>>();
  const changes: { match_id: string; scheduled_at: string; court_id: string }[] = [];
  const isFinal = ({ node }: Match) => node.bracket === "main" && !node.winnerTo;
  const isReady = ({ node, done }: Match) =>
    !done && !node.winnerTo && matches.every((other) => other.done || other.node.winnerTo?.matchId !== node.id);
  const ordered = matches.toSorted((a, b) =>
    Number(b.done) - Number(a.done) || Number(isReady(b)) - Number(isReady(a)) || a.node.round - b.node.round);
  for (const match of ordered) {
    const { node, done } = match;
    const feeders = matches.filter(({ node: { winnerTo, loserTo } }) => winnerTo?.matchId === node.id || loserTo?.matchId === node.id);
    const after = Math.max(-1, ...feeders.map((feeder) => used.get(feeder.node.id)!));
    const slot = slots.findIndex((candidate, index) =>
      index > after && (busy.get(index)?.size ?? 0) < courts.length && (days.length === 1 || candidate.day === (done ? 0 : 1)));
    if (slot < 0) throw new Error("No caben todos los partidos en el horario");
    used.set(node.id, slot);
    const taken = busy.get(slot) ?? new Set();
    busy.set(slot, taken);
    // La central es la primera: el resto de partidos la deja para el final.
    const free = courts.map((_, index) => index).filter((index) => !taken.has(index));
    const court = isFinal(match) ? free[0] : (free.find((index) => index > 0) ?? 0);
    taken.add(court);
    changes.push({ match_id: node.id, scheduled_at: slots[slot].at, court_id: courts[court].id });
  }
  await query("select public.save_match_schedule($1, (select schedule_version from public.tournaments where id = $1), $2, $3)",
    [tournamentId, admin, JSON.stringify(changes)]);

  for (const { slug, favourite } of categories) {
    const drawId = drawIds.get(slug)!;
    await query("select public.publish_draw($1, $2)", [drawId, admin]);
    const own = matches.filter(({ category }) => category === slug);
    const nodes = own.map(({ node }) => node);
    let version = 1;
    let states = resolveBracket(nodes, new Map());
    const results = new Map<string, MatchResult>();
    for (const { node } of own.filter(({ done }) => done).toSorted((a, b) => used.get(a.node.id)! - used.get(b.node.id)!)) {
      const { a, b } = states.find((state) => state.node.id === node.id)!;
      if (a.kind !== "pair" || b.kind !== "pair") throw new Error("Falta el resultado de un partido anterior");
      const aWins = a.id === favourite || (b.id !== favourite && random(2) === 0);
      const sets = SCORES[random(SCORES.length)].map(([won, lost]) => (aWins ? { a: won, b: lost } : { a: lost, b: won }));
      const result: MatchResult = {
        pairA: a.id, pairB: b.id, winnerId: aWins ? a.id : b.id, outcome: "played", sets, loserContinues: true,
      };
      const next = applyResult(nodes, results, node.id, result).states;
      results.set(node.id, result);
      await query("select public.save_match_result($1, $2, $3, $4, $5)",
        [drawId, version++, admin, node.id, JSON.stringify(changedRows(states, next))]);
      states = next;
    }
  }
}

async function pay(ids: string[], when: string, admin: string | null) {
  await query(
    `insert into public.payments (registration_id, method, status, amount_cents, recorded_by, paid_at, created_at)
     select unnest($1::uuid[]), 'manual', 'succeeded', $2, $3, $4, $4`,
    [ids, PRICE, admin, when],
  );
}

/** Borra solo lo que creó una carga anterior y lo que se haya hecho después en estos tres torneos. */
async function clean() {
  const registrations = `(select r.id from public.registrations r join public.tournament_categories tc
    on tc.id = r.tournament_category_id where tc.tournament_id = any($1))`;
  const draws = `(select d.id from public.draws d join public.tournament_categories tc
    on tc.id = d.tournament_category_id where tc.tournament_id = any($1))`;
  for (const sql of [
    "delete from public.email_messages where tournament_id = any($1)",
    `delete from public.matches where draw_id in ${draws}`,
    `delete from public.draws where id in ${draws}`,
    `delete from public.payments where registration_id in ${registrations}`,
    `delete from public.registration_consents where registration_id in ${registrations}`,
    `delete from public.registration_submissions where registration_id in ${registrations}`,
  ]) await query(sql, [TOURNAMENTS]);
  // La pareja y sus integrantes a la vez: la base no admite inscripciones sin dos jugadores.
  const ids = (await query(`select id from ${registrations} q`, [TOURNAMENTS])).rows.map((row) => row.id);
  await query("delete from public.registration_players where registration_id = any($1)", [ids]);
  await query("delete from public.registrations where id = any($1)", [ids]);
  await query("delete from public.tournament_categories where tournament_id = any($1)", [TOURNAMENTS]);
  await query("delete from public.tournaments where id = any($1)", [TOURNAMENTS]);
  // Quien también juegue en otro torneo se queda.
  const { rows } = await query(
    `delete from public.player_private pp where pp.email like $1
       and not exists (select 1 from public.registration_players rp where rp.player_id = pp.player_id) returning player_id`,
    [`%@${DOMAIN}`]);
  await query("delete from public.players where id = any($1)", [rows.map((row) => row.player_id)]);
}

async function load() {
  await clean();

  const admin = await one<string | undefined>("select user_id from public.staff_members order by created_at limit 1") ?? null;
  if (!(await one("select 1 from public.clubs where id = $1", [CLUB]))) {
    await query("insert into public.clubs (id, name, address, city) values ($1, 'Club Pádel Las Salinas', 'Dirección de ejemplo, 12', 'Huelva')", [CLUB]);
    await query(
      `insert into public.courts (club_id, name, sort_order)
       select $1, case n when 1 then 'Pista Central' else 'Pista ' || n end, n from generate_series(1, 6) n`, [CLUB]);
  }
  for (const sponsor of SPONSORS) {
    if (await one("select 1 from public.sponsors where id = $1", [sponsor.id])) continue;
    const size = ["logo-hotel", "logo-bodega"].includes(sponsor.logo) ? [480, 180] : [460, 170];
    await query("insert into public.sponsors (id, name, logo_id) values ($1, $2, $3)",
      [sponsor.id, sponsor.name, await image(sponsor.logo, size[0], size[1])]);
  }
  await query(`insert into public.categories (slug, name, short_name, gender, sort_order) values
    ('segunda-masculina', 'Segunda masculina', '2ª Masculina', 'male', 10),
    ('tercera-masculina', 'Tercera masculina', '3ª Masculina', 'male', 20),
    ('cuarta-masculina', 'Cuarta masculina', '4ª Masculina', 'male', 30),
    ('quinta-masculina', 'Quinta masculina', '5ª Masculina', 'male', 40),
    ('segunda-tercera-femenina', 'Segunda y tercera femenina', '2ª / 3ª Femenina', 'female', 50),
    ('cuarta-quinta-femenina', 'Cuarta y quinta femenina', '4ª / 5ª Femenina', 'female', 60) on conflict do nothing`);

  // La cuenta de prueba conserva su nombre si ya jugaba algún torneo.
  const { rows: [profile] } = await query(
    `select pp.first_name, pp.last_name, pp.email, pp.phone, pp.birth_date::text, p.display_name
       from public.player_private pp join public.players p on p.id = pp.player_id where pp.email = $1`, [PLAYER]);
  const me: Person = profile ?? {
    first_name: "Carlos", last_name: "León Romero", display_name: "Carlos L.", email: PLAYER,
    phone: "+34600000022", birth_date: "1990-11-19",
  };
  shown.add(me.display_name);
  const mine = [me, person("male")];
  const men = { second: makePairs("male", 8), third: makePairs("male", 8), fourth: makePairs("male", 16), fifth: [mine, ...makePairs("male", 7)] };
  const women = { third: makePairs("female", 8), fifth: makePairs("female", 9) };

  // Terminado: da historial al jugador de la cuenta de prueba.
  const autumn = saturday(addDays(lastDay, -45));
  await tournament({
    id: FINISHED, slug: "torneo-de-otono-demo", name: "Torneo de Otoño", poster: "cartel-otono", days: [autumn, autumn],
    description: "La primera cita del circuito, en una sola jornada.", sponsors: [0, 1],
    prizes: [["main", "Trofeo y pala para cada campeón"], ["consolation", "Trofeo para la pareja campeona"]],
    capacity: { "quinta-masculina": 8 },
  });
  const old = await register(FINISHED, "quinta-masculina", men.fifth);
  await play(FINISHED, admin, [{ slug: "quinta-masculina", ids: old, done: () => true, favourite: old[0] }],
    [{ day: autumn, times: ["10:00", "11:15", "12:30", "17:00", "18:15"] }]);
  await pay(old, at(autumn, "09:30"), admin);
  await query("update public.registrations set created_at = $2, confirmed_at = $2 where id = any($1)", [old, at(addDays(autumn, -12), "18:00")]);
  await query("update public.tournaments set status = 'finished', registration_opens_at = $2, registration_closes_at = $3 where id = $1",
    [FINISHED, at(addDays(autumn, -30), "10:00"), at(addDays(autumn, -3), "22:00")]);

  // A medias: la víspera se jugaron casi todas las primeras rondas y hoy quedan semifinales y finales.
  const firstDay = addDays(lastDay, -1);
  await tournament({
    id: RUNNING, slug: "open-de-invierno-demo", name: "Open de Invierno", poster: "cartel-invierno", days: [firstDay, lastDay],
    description: "Dos días de pádel por parejas, con cinco categorías y consolación para seguir jugando.", sponsors: [0, 1, 2, 3, 4],
    prizes: [["main", "Trofeo y 200 € para la pareja campeona"], ["main", "Trofeo y material deportivo para la pareja finalista"],
      ["consolation", "Trofeo y cena para dos parejas"], ["main", "Noche de hotel para la pareja campeona", "cuarta-quinta-femenina"]],
    capacity: { "segunda-masculina": 8, "tercera-masculina": 8, "cuarta-masculina": 16, "quinta-masculina": 8, "cuarta-quinta-femenina": 8 },
  });
  const second = await register(RUNNING, "segunda-masculina", men.second);
  const third = await register(RUNNING, "tercera-masculina", men.third);
  const fourth = await register(RUNNING, "cuarta-masculina", men.fourth);
  const fifth = await register(RUNNING, "quinta-masculina", men.fifth);
  const ladies = await register(RUNNING, "cuarta-quinta-femenina", women.fifth.slice(0, 8));
  const all = [...second, ...third, ...fourth, ...fifth, ...ladies];
  await play(RUNNING, admin, [
    { slug: "quinta-masculina", ids: fifth, favourite: fifth[0], done: ({ bracket, round }) => round <= (bracket === "main" ? 2 : 1) },
    { slug: "tercera-masculina", ids: third, done: ({ bracket, round }) => bracket === "main" && round === 1 },
    { slug: "cuarta-masculina", ids: fourth, done: ({ bracket, round }) => round <= (bracket === "main" ? 2 : 1) },
    { slug: "cuarta-quinta-femenina", ids: ladies, done: () => true },
    // Segunda masculina se queda sin sortear, para hacerlo en directo.
  ], [
    { day: firstDay, times: ["09:00", "10:15", "11:30", "12:45", "16:00", "17:15", "18:30", "19:45", "21:00"] },
    { day: lastDay, times: ["17:00", "18:15", "19:30", "20:45"] },
  ]);
  await pay(all.filter((_, index) => index % 9 !== 4), at(firstDay, "08:45"), admin);
  await query(
    `update public.registrations r set created_at = x.at, confirmed_at = x.at
       from (select id, $2::timestamptz - interval '9 hours' * n as at from unnest($1::uuid[]) with ordinality as u (id, n)) x
      where r.id = x.id`, [all, at(addDays(firstDay, -4), "20:20")]);
  await query("update public.tournaments set status = 'in_progress', registration_opens_at = $2, registration_closes_at = $3 where id = $1",
    [RUNNING, at(addDays(firstDay, -30), "10:00"), at(addDays(firstDay, -3), "22:00")]);

  // Con la inscripción abierta.
  const next = saturday(addDays(lastDay, 35));
  await tournament({
    id: OPEN, slug: "open-costa-de-la-luz-demo", name: "Open Costa de la Luz", poster: "cartel-costa", days: [next, addDays(next, 1)],
    description: "Un fin de semana de competición con seis categorías, masculinas y femeninas.", sponsors: [2, 0, 4, 1],
    prizes: [["main", "Trofeo y 250 € para la pareja campeona"], ["main", "Trofeo para la pareja finalista"], ["consolation", "Trofeo y lote de productos"]],
    capacity: { "segunda-masculina": 8, "tercera-masculina": 8, "cuarta-masculina": 16, "quinta-masculina": 16, "segunda-tercera-femenina": 8, "cuarta-quinta-femenina": 16 },
  });
  const coming = [
    ...(await register(OPEN, "cuarta-quinta-femenina", women.fifth)),
    ...(await register(OPEN, "cuarta-masculina", men.fourth.slice(0, 11))),
    ...(await register(OPEN, "segunda-tercera-femenina", women.third.slice(0, 5))),
    ...(await register(OPEN, "tercera-masculina", men.third)),
    ...(await register(OPEN, "quinta-masculina", men.fifth.slice(1, 7))),
    ...(await register(OPEN, "segunda-masculina", men.second.slice(0, 3))),
  ];
  await query(
    `update public.registrations r set created_at = x.at, confirmed_at = x.at
       from (select id, least(now(), $2::timestamptz) - interval '5 hours' * n as at
               from unnest($1::uuid[]) with ordinality as u (id, n)) x
      where r.id = x.id`, [coming, at(lastDay, "09:10")]);
  await query("update public.tournaments set registration_opens_at = $2, registration_closes_at = $3 where id = $1",
    [OPEN, at(addDays(lastDay, -12), "10:00"), at(addDays(next, -3), "22:00")]);

  // Los avisos quedan como ya enviados: cargar los datos no llena el buzón de pruebas.
  await query("set constraints all immediate");
  await query(
    `update public.email_messages e set status = 'sent', attempts = 1, created_at = x.at, sent_at = x.at
       from (select m.id, least(now(), case when m.kind = 'registration_confirmed' then r.created_at else $2::timestamptz end) as at
               from public.email_messages m left join public.registrations r on r.id = m.registration_id) x
      where x.id = e.id and e.tournament_id = any($1)`, [TOURNAMENTS, at(addDays(firstDay, -1), "19:00")]);
}

await db.connect();
try {
  await query("begin");
  await load();
  await query("commit");
  console.log(`Listo. Open de Invierno (termina el ${lastDay}), Open Costa de la Luz y Torneo de Otoño ya están en la web.`);
} catch (error) {
  await query("rollback");
  throw error;
} finally {
  await db.end();
}
