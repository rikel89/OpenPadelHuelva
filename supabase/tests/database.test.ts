import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";

const connectionString =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const ENERO = "70000000-0000-4000-8000-000000000001";
const PRIMAVERA = "70000000-0000-4000-8000-000000000002";
const VERANO = "70000000-0000-4000-8000-000000000003";
const ADMIN = "a0000000-0000-4000-8000-000000000001";
const JUGADOR = "a0000000-0000-4000-8000-000000000002";

const db = new pg.Client({ connectionString });
beforeAll(() => db.connect());
afterAll(() => db.end());
// Cada prueba se deshace: los datos de demostración quedan intactos.
beforeEach(() => db.query("begin"));
afterEach(() => db.query("rollback"));

async function one<T = string>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query(sql, params);
  return rows[0] ? (Object.values(rows[0])[0] as T) : (undefined as T);
}
const count = (sql: string, params: unknown[] = []) =>
  one<number>(`select count(*)::int from (${sql}) q`, params);

const category = (tournament: string, slug = "quinta-masculina") =>
  one(
    `select tc.id from public.tournament_categories tc join public.categories c on c.id = tc.category_id
      where tc.tournament_id = $1 and c.slug = $2`,
    [tournament, slug],
  );

const player = async () => {
  const id = await one("insert into public.players (display_name) values ('Prueba P.') returning id");
  await db.query(
    `insert into public.player_private (player_id, first_name, last_name, email, phone, birth_date)
     values ($1, 'Prueba', 'Prueba', $2, '+34600000000', '1990-01-01')`,
    [id, `${randomUUID()}@example.com`],
  );
  return id;
};

async function register(
  tournamentCategoryId: string,
  players: string[],
  { status = "confirmed", hold = "1 hour" } = {},
) {
  const id = await one(
    `insert into public.registrations (tournament_category_id, status, price_cents, hold_expires_at, confirmed_at)
     values ($1, $2::public.registration_status, 4000, now() + $3::interval, now()) returning id`,
    [tournamentCategoryId, status, hold],
  );
  for (const [index, playerId] of players.entries()) {
    await db.query(
      `insert into public.registration_players (registration_id, tournament_category_id, player_id, slot)
       values ($1, $2, $3, $4)`,
      [id, tournamentCategoryId, playerId, index + 1],
    );
  }
  return id;
}
const checkDeferred = () => db.query("set constraints all immediate");

async function actAs(userId: string | null) {
  await db.query(`set local role ${userId ? "authenticated" : "anon"}`);
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify(userId ? { sub: userId, role: "authenticated" } : { role: "anon" }),
  ]);
}

describe("parejas", () => {
  it("admite dos jugadores y rechaza uno solo", async () => {
    const tc = await category(PRIMAVERA);
    await register(tc, [await player(), await player()]);
    await checkDeferred();
    await db.query("set constraints all deferred");
    await register(tc, [await player()]);
    await expect(checkDeferred()).rejects.toThrow("pair_requires_two_players");
  });

  it("rechaza a la misma persona en los dos puestos", async () => {
    const id = await player();
    await expect(register(await category(PRIMAVERA), [id, id])).rejects.toThrow("member_key");
  });

  it("rechaza al jugador que ya tiene pareja en esa categoría", async () => {
    const tc = await category(PRIMAVERA);
    const shared = await player();
    await register(tc, [shared, await player()]);
    await expect(register(tc, [await player(), shared])).rejects.toThrow("one_pair_key");
  });

  it("permite cambiar de compañero en otro torneo", async () => {
    const shared = await player();
    await register(await category(PRIMAVERA), [shared, await player()]);
    await register(await category(ENERO, "segunda-masculina"), [shared, await player()]);
    await checkDeferred();
  });

  it("al cancelar, libera al jugador y conserva el histórico", async () => {
    const tc = await category(PRIMAVERA);
    const shared = await player();
    const first = await register(tc, [shared, await player()]);
    await db.query("update public.registrations set status = 'cancelled' where id = $1", [first]);
    await register(tc, [shared, await player()]);
    await checkDeferred();
    expect(await count("select 1 from public.registration_players where player_id = $1", [shared])).toBe(2);
  });
});

describe("aforo", () => {
  const limitTo = (tc: string, capacity: number) =>
    db.query("update public.tournament_categories set capacity = $2 where id = $1", [tc, capacity]);

  it("cuenta las reservas vigentes e ignora las caducadas", async () => {
    const tc = await category(PRIMAVERA);
    await limitTo(tc, 2);
    await register(tc, [await player(), await player()], { status: "pending_payment", hold: "-1 minute" });
    await register(tc, [await player(), await player()], { status: "pending_payment" });
    await register(tc, [await player(), await player()]);
    await expect(register(tc, [await player(), await player()])).rejects.toThrow("category_full");
  });

  it("confirmar una reserva vigente funciona con la categoría llena; una caducada, no", async () => {
    const tc = await category(PRIMAVERA);
    await limitTo(tc, 2);
    const expired = await register(tc, [await player(), await player()], {
      status: "pending_payment",
      hold: "-1 minute",
    });
    const live = await register(tc, [await player(), await player()], { status: "pending_payment" });
    await register(tc, [await player(), await player()]);
    const confirm = "update public.registrations set status = 'confirmed', confirmed_at = now() where id = $1";
    await db.query(confirm, [live]);
    await expect(db.query(confirm, [expired])).rejects.toThrow("category_full");
  });

  it("dos altas simultáneas no comparten la última plaza", async () => {
    // Necesita dos transacciones reales, así que prepara y limpia sus propios datos.
    const a = new pg.Client({ connectionString });
    const b = new pg.Client({ connectionString });
    await Promise.all([a.connect(), b.connect()]);
    const tc = randomUUID();
    const insert = `insert into public.registrations (tournament_category_id, status, price_cents, confirmed_at)
                    values ($1, 'confirmed', 0, now())`;
    try {
      const temporary = await one(
        `insert into public.categories (slug, name, short_name, gender)
         values ('prueba-concurrencia', 'Prueba', 'Prueba', 'mixed') returning id`,
      );
      await db.query(
        `insert into public.tournament_categories (id, tournament_id, category_id, capacity, price_cents)
         values ($1, $2, $3, 2, 0)`,
        [tc, PRIMAVERA, temporary],
      );
      await db.query("commit");

      await a.query("begin");
      await b.query("begin");
      await a.query(insert, [tc]);
      await a.query(insert, [tc]);
      const second = b.query(insert, [tc]).then(
        () => "aceptada",
        (error: Error) => error.message,
      );
      const early = await Promise.race([
        second,
        new Promise((resolve) => setTimeout(() => resolve("esperando"), 300)),
      ]);
      expect(early).toBe("esperando");
      await a.query("set constraints all deferred");
      // Se descartan las parejas de prueba y la segunda alta ya puede entrar.
      await a.query("rollback");
      expect(await second).toBe("aceptada");
    } finally {
      await a.end();
      await b.query("rollback");
      await b.end();
      await db.query("delete from public.tournament_categories where id = $1", [tc]);
      await db.query("delete from public.categories where slug = 'prueba-concurrencia'");
      await db.query("begin");
    }
  });
});

describe("sorteo y pagos", () => {
  const draw = (tc: string) =>
    one(
      `insert into public.draws (tournament_category_id, random_seed, rules_snapshot)
       values ($1, 's', '{}') returning id`,
      [tc],
    );
  const enter = "insert into public.draw_entries (draw_id, registration_id, position) values ($1, $2, 1)";

  it("solo entran parejas confirmadas de esa categoría", async () => {
    const tc = await category(PRIMAVERA);
    const drawId = await draw(tc);
    const pending = await register(tc, [await player(), await player()], { status: "pending_payment" });
    const other = await register(await category(PRIMAVERA, "cuarta-masculina"), [
      await player(),
      await player(),
    ]);
    const confirmed = await register(tc, [await player(), await player()]);
    await db.query(enter, [drawId, confirmed]);
    for (const id of [pending, other]) {
      await db.query("savepoint s");
      await expect(db.query(enter, [drawId, id])).rejects.toThrow("entry_not_confirmed");
      await db.query("rollback to s");
    }
  });

  it("el ganador debe jugar ese partido, también si pasa sin rival", async () => {
    const tc = await category(PRIMAVERA);
    const drawId = await draw(tc);
    const registration = await register(tc, [await player(), await player()]);
    await db.query(enter, [drawId, registration]);
    const bye = `insert into public.matches (draw_id, bracket, round, position, registration_a_id, winner_id, status, outcome)
                 values ($1, 'main', 1, $2, $3, $4, 'finished', 'bye')`;
    await db.query(bye, [drawId, 1, registration, registration]);
    await expect(db.query(bye, [drawId, 2, registration, randomUUID()])).rejects.toThrow("check constraint");
  });

  it("un evento de Stripe repetido no se registra dos veces", async () => {
    const insert = "insert into public.stripe_events (id, type) values ('evt_1', 'x') on conflict do nothing";
    expect((await db.query(insert)).rowCount).toBe(1);
    expect((await db.query(insert)).rowCount).toBe(0);
  });
});

describe("gestión de torneos", () => {
  const save = (tournament: string, rows: Record<string, unknown>[]) =>
    db.query("select public.save_tournament_categories($1, $2)", [tournament, JSON.stringify(rows)]);
  const catalog = (slug: string) => one("select id from public.categories where slug = $1", [slug]);
  const row = async (slug: string, changes = {}) => ({
    category_id: await catalog(slug),
    included: true,
    capacity: 8,
    price_cents: 4000,
    is_open: true,
    ...changes,
  });

  it("guarda, añade y quita categorías a la vez, sin tocar las que no se envían", async () => {
    await db.query("delete from public.tournament_categories where id = $1", [
      await category(PRIMAVERA, "segunda-masculina"),
    ]);
    const added = await row("segunda-masculina", { capacity: 12, price_cents: 3550 });
    const removed = await row("tercera-masculina", { included: false });
    const edited = await row("cuarta-masculina", { capacity: 16, is_open: false });
    await actAs(ADMIN);
    await save(PRIMAVERA, [added, removed, edited]);
    const { rows } = await db.query(
      `select c.slug, tc.capacity, tc.price_cents, tc.is_open
         from public.tournament_categories tc join public.categories c on c.id = tc.category_id
        where tc.tournament_id = $1 order by c.sort_order`,
      [PRIMAVERA],
    );
    expect(rows).toHaveLength(5);
    expect(rows.slice(0, 2)).toEqual([
      { slug: "segunda-masculina", capacity: 12, price_cents: 3550, is_open: true },
      { slug: "cuarta-masculina", capacity: 16, price_cents: 4000, is_open: false },
    ]);
  });

  it("no baja las plazas por debajo de las ocupadas; las reservas caducadas no cuentan", async () => {
    const tc = await category(PRIMAVERA);
    for (const options of [{}, {}, { status: "pending_payment" }, { status: "pending_payment", hold: "-1 minute" }]) {
      await register(tc, [await player(), await player()], options);
    }
    const quinta = await row("quinta-masculina");
    await actAs(ADMIN);
    await save(PRIMAVERA, [{ ...quinta, capacity: 3 }]);
    await expect(save(PRIMAVERA, [{ ...quinta, capacity: 2 }])).rejects.toMatchObject({
      message: "capacity_below_taken",
      detail: quinta.category_id,
    });
  });

  it("si una categoría falla, no se guarda ninguna", async () => {
    const quinta = await row("quinta-masculina", { included: false });
    const cuarta = await row("cuarta-masculina", { price_cents: 9900 });
    await actAs(ADMIN);
    await db.query("savepoint s");
    await expect(save(ENERO, [cuarta, quinta])).rejects.toMatchObject({
      message: "category_has_registrations",
      detail: quinta.category_id,
    });
    await db.query("rollback to s");
    expect(
      await count("select 1 from public.tournament_categories where tournament_id = $1 and price_cents = 9900", [ENERO]),
    ).toBe(0);
  });

  it("cambiar el precio no altera las inscripciones ya hechas", async () => {
    const tc = await category(ENERO);
    await db.query("update public.tournament_categories set price_cents = 9900 where id = $1", [tc]);
    expect(
      await count("select 1 from public.registrations where tournament_category_id = $1 and price_cents <> 4000", [tc]),
    ).toBe(0);
  });

  it("un torneo con inscripciones no puede volver a borrador; sin ellas, sí", async () => {
    const toDraft = "update public.tournaments set status = 'draft' where id = $1";
    await actAs(ADMIN);
    expect((await db.query(toDraft, [PRIMAVERA])).rowCount).toBe(1);
    await expect(db.query(toDraft, [ENERO])).rejects.toThrow("tournament_has_registrations");
  });

  it("solo se eliminan borradores", async () => {
    await actAs(ADMIN);
    await db.query("select public.delete_draft_tournament($1)", [VERANO]);
    expect(await count("select 1 from public.tournaments where id = $1", [VERANO])).toBe(0);
    await expect(db.query("select public.delete_draft_tournament($1)", [PRIMAVERA])).rejects.toThrow("not_a_draft");
  });

  it("registra quién cambió qué, y no anota lo que queda igual", async () => {
    await actAs(ADMIN);
    const update = "update public.tournaments set name = 'Nuevo nombre' where id = $1";
    await db.query(update, [PRIMAVERA]);
    await db.query(update, [PRIMAVERA]);
    const { rows } = await db.query(
      "select actor_id, action, changes from public.audit_log where entity = 'tournaments' and entity_id = $1 and action = 'update'",
      [PRIMAVERA],
    );
    expect(rows).toEqual([
      { actor_id: ADMIN, action: "update", changes: { name: { old: "Torneo de Primavera", new: "Nuevo nombre" } } },
    ]);
  });

  it("un jugador o una visita no pueden usar las operaciones del panel", async () => {
    const quinta = await row("quinta-masculina", { capacity: 100 });
    for (const [user, message] of [[JUGADOR, "not_admin"], [null, "permission denied"]] as const) {
      await db.query("savepoint s");
      await actAs(user);
      await expect(save(PRIMAVERA, [quinta])).rejects.toThrow(message);
      await db.query("rollback to s");
      await actAs(user);
      await expect(db.query("select public.delete_draft_tournament($1)", [VERANO])).rejects.toThrow(message);
      await db.query("rollback to s");
    }
  });
});

describe("cuentas", () => {
  it("vincula al jugador solo cuando el correo está verificado", async () => {
    const id = await player();
    const email = await one("select email from public.player_private where player_id = $1", [id]);
    const user = randomUUID();
    const linked = () => one("select user_id from public.player_private where player_id = $1", [id]);
    await db.query(
      "insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')",
      [user, email.toUpperCase()],
    );
    expect(await linked()).toBeNull();
    await db.query("update auth.users set email_confirmed_at = now() where id = $1", [user]);
    expect(await linked()).toBe(user);
  });
});

describe("permisos (RLS)", () => {
  it("todas las tablas públicas tienen RLS", async () => {
    expect(
      await count(
        `select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
      ),
    ).toBe(0);
  });

  const privateTables = [
    "staff_members", "players", "player_private", "registrations", "registration_players",
    "registration_submissions", "registration_consents", "payments", "stripe_events", "audit_log",
  ];

  it.each(privateTables)("una visita anónima no puede leer %s", async (table) => {
    await actAs(null);
    await expect(db.query(`select 1 from public.${table}`)).rejects.toThrow("permission denied");
  });

  it("una visita ve torneos publicados y plazas, pero no borradores, parejas ni cuadros sin decidir", async () => {
    await actAs(null);
    expect(await count("select 1 from public.tournaments")).toBe(2);
    expect(await count("select 1 from public.tournament_availability($1)", [ENERO])).toBe(6);
    expect(await count("select 1 from public.visible_pairs($1)", [ENERO])).toBe(0);
    expect(await count("select 1 from public.matches")).toBe(0);
  });

  it("si el torneo lo permite, las parejas confirmadas y los cuadros pasan a ser públicos", async () => {
    await db.query("update public.tournaments set pairs_public = true, draws_public = true where id = $1", [ENERO]);
    const confirmed = await count(
      `select 1 from public.registrations r join public.tournament_categories tc on tc.id = r.tournament_category_id
        where r.status = 'confirmed' and tc.tournament_id = $1`,
      [ENERO],
    );
    await actAs(null);
    expect(await count("select 1 from public.visible_pairs($1)", [ENERO])).toBe(confirmed);
    expect(await count("select 1 from public.matches")).toBe(7);
  });

  it("un jugador ve lo suyo y su cuadro, nunca los datos personales ajenos", async () => {
    await actAs(JUGADOR);
    expect(await count("select 1 from public.player_private")).toBe(1);
    expect(await count("select 1 from public.registrations")).toBe(1);
    expect(await count("select 1 from public.registration_players")).toBe(2);
    expect(await count("select 1 from public.payments")).toBe(0);
    expect(await count("select 1 from public.staff_members")).toBe(0);
    expect(await count("select 1 from public.matches")).toBe(7);
  });

  it("un jugador no puede darse permisos, confirmar su pago ni editar torneos", async () => {
    await actAs(JUGADOR);
    for (const sql of [
      `insert into public.staff_members (user_id) values ('${JUGADOR}')`,
      "update public.registrations set status = 'confirmed'",
      "update public.payments set status = 'succeeded'",
      "update public.player_private set email = 'x@example.com'",
    ]) {
      await db.query("savepoint s");
      await expect(db.query(sql)).rejects.toThrow("permission denied");
      await db.query("rollback to s");
    }
    expect((await db.query("update public.tournaments set name = 'x'")).rowCount).toBe(0);
    await expect(
      db.query("insert into public.clubs (name, city) values ('x', 'x')"),
    ).rejects.toThrow("row-level security");
  });

  it("administración ve todo y gestiona torneos, pero no altera pagos a mano", async () => {
    await actAs(ADMIN);
    expect(await count("select 1 from public.tournaments")).toBe(3);
    expect(await count("select 1 from public.player_private")).toBeGreaterThan(1);
    expect((await db.query("update public.tournaments set name = 'x'")).rowCount).toBe(3);
    await expect(db.query("update public.payments set status = 'refunded'")).rejects.toThrow("permission denied");
  });
});
