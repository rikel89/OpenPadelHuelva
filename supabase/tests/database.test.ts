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

describe("inscripción de parejas", () => {
  type Person = Record<"first_name" | "last_name" | "email" | "phone" | "birth_date" | "display_name", string>;
  const person = (changes: Partial<Person> = {}): Person => ({
    first_name: "Ana",
    last_name: "Prueba",
    email: `${randomUUID()}@example.com`,
    phone: "+34600000000",
    birth_date: "1990-01-01",
    display_name: "Ana P.",
    ...changes,
  });
  const consents = [
    { kind: "privacy", document_version: "v1" },
    { kind: "regulations", document_version: "v1" },
  ];
  type Options = { key?: string; price?: number; notes?: string };
  const submit = (
    tc: string,
    players: Person[],
    { key = randomUUID(), price = 4000, notes = "" }: Options = {},
    client: pg.Client = db,
  ) =>
    client
      .query("select public.create_pair_registration($1, $2, $3, $4, $5, $6) as token", [
        tc,
        key,
        price,
        JSON.stringify(players),
        JSON.stringify(consents),
        notes,
      ])
      .then(({ rows }) => rows[0].token as string);
  const rejected = async (promise: () => Promise<unknown>, message: string) => {
    await db.query("savepoint s");
    await expect(promise()).rejects.toThrow(message);
    await db.query("rollback to s");
  };
  const byToken = async (token: string) =>
    (await db.query("select * from public.registrations where access_token = $1", [token])).rows[0];
  const expire = (token: string) =>
    db.query("update public.registrations set hold_expires_at = now() - interval '1 minute' where access_token = $1", [token]);

  // Primavera abre en marzo: para inscribir hay que adelantar el plazo.
  beforeEach(() =>
    db.query(
      "update public.tournaments set registration_opens_at = now() - interval '1 day', registration_closes_at = now() + interval '1 day' where id = $1",
      [PRIMAVERA],
    ),
  );

  it("reserva la plaza sin confirmarla y guarda pareja, datos y consentimientos", async () => {
    const tc = await category(PRIMAVERA);
    const token = await submit(tc, [person(), person()], { notes: " Mejor por la tarde " });
    await checkDeferred();
    const row = await byToken(token);
    expect(row).toMatchObject({
      status: "pending_payment",
      source: "online",
      price_cents: 4000,
      confirmed_at: null,
      notes: "Mejor por la tarde",
    });
    expect(await one<number>("select extract(epoch from $1::timestamptz - now())::int / 60", [row.hold_expires_at])).toBe(35);
    const { rows } = await db.query(
      `select rp.slot, c.kind, c.accepted_in_person
         from public.registration_consents c
         join public.registration_players rp using (registration_id, player_id)
        where registration_id = $1 order by rp.slot, c.kind`,
      [row.id],
    );
    expect(rows).toEqual([
      { slot: 1, kind: "regulations", accepted_in_person: true },
      { slot: 1, kind: "privacy", accepted_in_person: true },
      { slot: 2, kind: "regulations", accepted_in_person: false },
      { slot: 2, kind: "privacy", accepted_in_person: false },
    ]);
  });

  it("repetir la misma petición devuelve la misma reserva; con otros datos, se rechaza", async () => {
    const tc = await category(PRIMAVERA);
    const pair = [person(), person()];
    const key = randomUUID();
    const token = await submit(tc, pair, { key });
    expect(await submit(tc, pair, { key })).toBe(token);
    await rejected(() => submit(tc, [person(), person()], { key }), "idempotency_key_reused");
    await expire(token);
    await rejected(() => submit(tc, pair, { key }), "idempotency_key_reused");
  });

  it("reutiliza el perfil existente sin tocarlo y marca las diferencias para revisar", async () => {
    const known = person({ first_name: "José", last_name: "Vega Ruiz", display_name: "José V." });
    await submit(await category(PRIMAVERA), [known, person()]);
    await submit(await category(ENERO, "segunda-masculina"), [
      { ...known, first_name: "jose", last_name: "vega  ruiz" },
      person(),
    ]);
    const other = await submit(await category(ENERO, "tercera-masculina"), [
      person(),
      person(),
    ]);
    expect(await count("select 1 from public.player_private where email = $1", [known.email])).toBe(1);
    expect(await count("select 1 from public.registration_submissions where needs_review")).toBe(0);
    await db.query("update public.registrations set status = 'cancelled' where access_token <> $1", [other]);
    await submit(await category(ENERO, "tercera-masculina"), [
      { ...known, last_name: "Otro", phone: "+34611111111" },
      person(),
    ]);
    expect(await count("select 1 from public.registration_submissions where needs_review")).toBe(1);
    expect(await one("select phone from public.player_private where email = $1", [known.email])).toBe(known.phone);
  });

  it("inscribir un correo ajeno no revela a quién pertenece, ni siquiera a la pareja", async () => {
    const mine = person();
    const user = randomUUID();
    await db.query(
      "insert into auth.users (id, email, aud, role, email_confirmed_at) values ($1, $2, 'authenticated', 'authenticated', now())",
      [user, mine.email],
    );
    await submit(await category(PRIMAVERA), [
      mine,
      person({ email: "jugador@openpadel.test", first_name: "Inventado", display_name: "Inventado X." }),
    ]);
    await actAs(user);
    const { rows } = await db.query("select player_one, player_two from public.visible_pairs($1)", [PRIMAVERA]);
    expect(rows).toEqual([{ player_one: "Ana P.", player_two: "Inventado X." }]);
    expect(await count("select 1 from public.player_private")).toBe(1);
  });

  it("rechaza a quien ya tiene pareja en la categoría, salvo que su reserva haya caducado", async () => {
    const tc = await category(PRIMAVERA);
    const shared = person();
    const first = await submit(tc, [shared, person()]);
    await rejected(() => submit(tc, [person(), shared]), "player_already_registered");
    await expire(first);
    await submit(tc, [person(), shared]);
    await checkDeferred();
    expect(await byToken(first)).toMatchObject({ status: "cancelled", close_reason: "hold_expired" });
  });

  it("varias categorías: bloqueado mientras no se decida, y según la regla después", async () => {
    const shared = person();
    const quinta = await category(PRIMAVERA);
    const cuarta = await category(PRIMAVERA, "cuarta-masculina");
    const first = await submit(quinta, [shared, person()]);
    await rejected(() => submit(cuarta, [shared, person()]), "player_in_other_category");
    await db.query("update public.tournaments set rules = '{\"allowMultipleCategories\": true}' where id = $1", [PRIMAVERA]);
    await db.query("update public.tournament_categories set rules = '{\"allowMultipleCategories\": false}' where id = $1", [cuarta]);
    await rejected(() => submit(cuarta, [shared, person()]), "player_in_other_category");
    await expire(first);
    await submit(cuarta, [shared, person()]);
    await submit(await category(PRIMAVERA, "tercera-masculina"), [shared, person()]);
  });

  it("no admite altas fuera de plazo, en categorías cerradas o llenas, ni con otro precio", async () => {
    const tc = await category(PRIMAVERA);
    const pair = () => [person(), person()];
    await rejected(() => submit(tc, pair(), { price: 3000 }), "price_changed");
    await rejected(() => submit(randomUUID(), pair()), "category_not_available");
    await rejected(() => submit(tc, [person()]), "pair_requires_two_players");
    await db.query("savepoint estado");
    for (const [change, message] of [
      ["update public.tournament_categories set is_open = false where id = $1", "category_not_available"],
      ["update public.tournaments set registration_closes_at = now() where id = (select tournament_id from public.tournament_categories where id = $1)", "registration_closed"],
      ["update public.tournaments set registration_opens_at = now() + interval '1 hour' where id = (select tournament_id from public.tournament_categories where id = $1)", "registration_closed"],
      ["update public.tournaments set status = 'in_progress' where id = (select tournament_id from public.tournament_categories where id = $1)", "registration_closed"],
    ]) {
      await db.query(change, [tc]);
      await rejected(() => submit(tc, pair()), message);
      await db.query("rollback to estado");
    }
    await db.query("update public.tournament_categories set capacity = 2 where id = $1", [tc]);
    const first = await submit(tc, pair());
    await submit(tc, pair());
    await rejected(() => submit(tc, pair()), "category_full");
    await expire(first);
    await submit(tc, pair());
  });

  it("una categoría gratuita queda confirmada, porque no hay pago que esperar", async () => {
    const tc = await category(PRIMAVERA);
    await db.query("update public.tournament_categories set price_cents = 0 where id = $1", [tc]);
    const row = await byToken(await submit(tc, [person(), person()], { price: 0 }));
    expect(row).toMatchObject({ status: "confirmed", hold_expires_at: null });
  });

  it("solo el servidor puede inscribir", async () => {
    const tc = await category(PRIMAVERA);
    for (const user of [null, JUGADOR, ADMIN]) {
      await db.query("savepoint rol");
      await actAs(user);
      await expect(submit(tc, [person(), person()])).rejects.toThrow("permission denied");
      await db.query("rollback to rol");
    }
    await db.query("set local role service_role");
    await submit(tc, [person(), person()]);
  });

  it("dos envíos simultáneos con un jugador en común no crean dos parejas", async () => {
    const a = new pg.Client({ connectionString });
    const b = new pg.Client({ connectionString });
    await Promise.all([a.connect(), b.connect()]);
    try {
      // El Torneo de Enero ya está abierto. Las dos transacciones se deshacen al final.
      const shared = person();
      await a.query("begin");
      await b.query("begin");
      const first = await submit(await category(ENERO, "segunda-masculina"), [shared, person()], {}, a);
      const second = submit(await category(ENERO, "tercera-masculina"), [shared, person()], {}, b).then(
        () => "aceptada",
        (error: Error) => error.message,
      );
      const early = await Promise.race([
        second,
        new Promise((resolve) => setTimeout(() => resolve("esperando"), 300)),
      ]);
      expect(early).toBe("esperando");
      expect(first).toBeTruthy();
      await a.query("rollback");
      expect(await second).toBe("aceptada");
    } finally {
      await b.query("rollback");
      await Promise.all([a.end(), b.end()]);
    }
  });
});

describe("pago con Stripe", () => {
  const HOLD = { status: "pending_payment", hold: "35 minutes" };
  type Started = { payment_id: string; amount_cents: number; session_id: string | null; expires_at: Date };
  const tokenOf = (id: string) => one("select access_token from public.registrations where id = $1", [id]);
  const start = async (token: string): Promise<Started> =>
    (await db.query("select * from public.start_stripe_payment($1)", [token])).rows[0];
  const release = (token: string, session: string | null = null) =>
    one<boolean>("select public.release_registration($1, $2)", [token, session]);
  const notify = (session: string, { paid = true, amount = 4000, currency = "eur", event = randomUUID() } = {}) =>
    one("select public.apply_stripe_checkout_event($1, 'checkout.session.completed', $2, $3, $4, $5, $6)", [
      event,
      session,
      paid,
      paid ? `pi_${session}` : null,
      amount,
      currency,
    ]);
  const state = async (id: string) =>
    (await db.query("select status, close_reason from public.registrations where id = $1", [id])).rows[0];
  const minutesLeft = (id: string) =>
    one<number>("select round(extract(epoch from hold_expires_at - now()) / 60)::int from public.registrations where id = $1", [id]);
  const expire = (id: string) =>
    db.query("update public.registrations set hold_expires_at = now() - interval '1 minute' where id = $1", [id]);

  /** Reserva con la página de pago ya abierta en Stripe. */
  async function checkout(tc: string, players?: string[]) {
    const id = await register(tc, players ?? [await player(), await player()], HOLD);
    const token = await tokenOf(id);
    const payment = await start(token);
    const session = `cs_${randomUUID()}`;
    await db.query("update public.payments set stripe_checkout_session_id = $2 where id = $1", [payment.payment_id, session]);
    return { id, token, payment, session };
  }

  it("la página de pago caduca antes que la plaza, y repetir no abre otro cobro", async () => {
    const { id, token, payment, session } = await checkout(await category(PRIMAVERA));
    expect(payment).toMatchObject({ amount_cents: 4000, session_id: null });
    expect(await minutesLeft(id)).toBe(35);
    expect(await start(token)).toEqual({ ...payment, session_id: session });
    expect(await minutesLeft(id)).toBe(35);
    const margin = "select extract(epoch from hold_expires_at - $2::timestamptz)::int from public.registrations where id = $1";
    expect(await one<number>(margin, [id, payment.expires_at])).toBeGreaterThanOrEqual(120);
  });

  it("si queda poca reserva la alarga una sola vez, para cumplir el mínimo de Stripe", async () => {
    const id = await register(await category(PRIMAVERA), [await player(), await player()], { ...HOLD, hold: "5 minutes" });
    const token = await tokenOf(id);
    await start(token);
    expect(await minutesLeft(id)).toBe(34);
    await db.query("update public.registrations set hold_expires_at = now() + interval '3 minutes' where id = $1", [id]);
    await db.query("update public.payments set stripe_checkout_session_id = 'cs_x' where registration_id = $1", [id]);
    await start(token);
    expect(await minutesLeft(id)).toBe(3);
  });

  it("si Stripe no llegó a abrir la página, prepara un pago nuevo", async () => {
    const id = await register(await category(PRIMAVERA), [await player(), await player()], HOLD);
    const token = await tokenOf(id);
    const first = await start(token);
    await db.query("update public.payments set expires_at = now() + interval '20 minutes' where id = $1", [first.payment_id]);
    expect((await start(token)).payment_id).not.toBe(first.payment_id);
    expect(await one("select status from public.payments where id = $1", [first.payment_id])).toBe("failed");
  });

  it("no se paga una reserva caducada, confirmada o de un torneo que ya no está publicado", async () => {
    const tc = await category(PRIMAVERA);
    const expired = await register(tc, [await player(), await player()], { ...HOLD, hold: "-1 minute" });
    const confirmed = await register(tc, [await player(), await player()]);
    const live = await register(tc, [await player(), await player()], HOLD);
    await db.query("update public.tournaments set status = 'cancelled' where id = $1", [PRIMAVERA]);
    for (const token of [await tokenOf(expired), await tokenOf(confirmed), await tokenOf(live), randomUUID()]) {
      await db.query("savepoint s");
      await expect(start(token)).rejects.toThrow("payment_not_available");
      await db.query("rollback to s");
    }
  });

  it("el aviso del cobro confirma una sola vez, aunque llegue repetido", async () => {
    const { id, session } = await checkout(await category(PRIMAVERA));
    const event = randomUUID();
    expect(await notify(session, { event })).toBe("confirmed");
    expect(await notify(session, { event })).toBe("duplicate");
    expect(await notify(session)).toBe("already_paid");
    // Un aviso atrasado de caducidad no deshace el cobro.
    expect(await notify(session, { paid: false })).toBe("closed");
    expect(await state(id)).toEqual({ status: "confirmed", close_reason: null });
    const { rows } = await db.query(
      "select status, stripe_payment_intent_id, paid_at is not null as dated from public.payments where registration_id = $1",
      [id],
    );
    expect(rows).toEqual([{ status: "succeeded", stripe_payment_intent_id: `pi_${session}`, dated: true }]);
  });

  it("un importe o una moneda distintos no confirman, y el aviso se podrá repetir", async () => {
    const { id, session } = await checkout(await category(PRIMAVERA));
    const event = randomUUID();
    for (const wrong of [{ amount: 100 }, { currency: "usd" }]) {
      await db.query("savepoint s");
      await expect(notify(session, { event, ...wrong })).rejects.toThrow("amount_mismatch");
      await db.query("rollback to s");
    }
    expect(await state(id)).toMatchObject({ status: "pending_payment" });
    expect(await notify(session, { event })).toBe("confirmed");
  });

  it("una página de pago caducada no confirma, y un cobro ajeno se ignora", async () => {
    const { id, session } = await checkout(await category(PRIMAVERA));
    expect(await notify(session, { paid: false })).toBe("closed");
    expect(await notify("cs_de_otra_web")).toBe("unknown_session");
    expect(await state(id)).toMatchObject({ status: "pending_payment" });
  });

  it("un pago tardío confirma si aún hay plaza", async () => {
    const tc = await category(PRIMAVERA);
    const pending = await checkout(tc);
    const cancelled = await checkout(tc);
    await expire(pending.id);
    await expire(cancelled.id);
    await db.query(
      "update public.registrations set status = 'cancelled', closed_at = now(), close_reason = 'hold_expired' where id = $1",
      [cancelled.id],
    );
    for (const { id, session } of [pending, cancelled]) {
      expect(await notify(session)).toBe("confirmed");
      expect(await state(id)).toEqual({ status: "confirmed", close_reason: null });
    }
    expect(await count("select 1 from public.registration_players where registration_id = $1 and is_live", [cancelled.id])).toBe(2);
  });

  it("un pago tardío sin plaza se anota para revisar y no quita la plaza a nadie", async () => {
    const tc = await category(PRIMAVERA);
    const shared = await player();
    const full = await checkout(tc);
    const taken = await checkout(tc, [shared, await player()]);
    const elsewhere = await checkout(await category(PRIMAVERA, "cuarta-masculina"), [await player(), shared]);
    const released = await checkout(tc);
    for (const { id } of [full, taken, elsewhere]) await expire(id);
    await db.query(
      "update public.registrations set status = 'cancelled', close_reason = 'hold_expired' where id = $1",
      [taken.id],
    );
    await release(released.token, released.session);
    // `shared` vuelve a inscribirse en la misma categoría, que además queda llena.
    await register(tc, [shared, await player()]);
    expect(await notify(taken.session)).toBe("paid_without_place");
    expect(await notify(elsewhere.session)).toBe("paid_without_place");
    await register(tc, [await player(), await player()]);
    await db.query("update public.tournament_categories set capacity = 2 where id = $1", [tc]);
    expect(await notify(full.session)).toBe("paid_without_place");
    expect(await notify(released.session)).toBe("paid_without_place");
    for (const { id } of [full, taken, elsewhere, released]) {
      expect(await state(id)).toEqual({ status: "cancelled", close_reason: "paid_without_place" });
      expect(await one("select status from public.payments where registration_id = $1", [id])).toBe("succeeded");
    }
  });

  it("liberar la plaza exige haber anulado antes la página de pago", async () => {
    const { id, token, session } = await checkout(await category(PRIMAVERA));
    await db.query("savepoint s");
    await expect(release(token)).rejects.toThrow("payment_open");
    await db.query("rollback to s");
    expect(await release(token, session)).toBe(true);
    expect(await state(id)).toEqual({ status: "cancelled", close_reason: "released" });
    expect(await one("select status from public.payments where registration_id = $1", [id])).toBe("expired");
    expect(await release(token, session)).toBe(false);
  });

  it("solo el servidor puede usar las operaciones de pago", async () => {
    for (const user of [null, JUGADOR, ADMIN]) {
      for (const call of [() => start(randomUUID()), () => release(randomUUID()), () => notify("cs_x")]) {
        await db.query("savepoint rol");
        await actAs(user);
        await expect(call()).rejects.toThrow("permission denied");
        await db.query("rollback to rol");
      }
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
