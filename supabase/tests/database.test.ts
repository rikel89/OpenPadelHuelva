import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { applyResult, resolveBracket, type MatchResult } from "@/modules/competition/bracket";
import { buildMatches, drawEntries } from "@/modules/competition/draw";
import { changedRows, fromRows, toRow } from "@/modules/competition/rows";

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
/** Partidos y parejas de los cuadros publicados, vistos sin restricciones de permisos. */
const publishedMatches = () =>
  count("select 1 from public.matches m join public.draws d on d.id = m.draw_id where d.status = 'published'");
const publishedPairs = (tournament: string) =>
  count(
    `select distinct de.registration_id from public.draw_entries de join public.draws d on d.id = de.draw_id
       join public.tournament_categories tc on tc.id = d.tournament_category_id
      where d.status = 'published' and tc.tournament_id = $1`,
    [tournament],
  );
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

describe("sorteos y resultados", () => {
  /** Categoría con 12 parejas propias: no depende de los datos de demostración que haya. */
  const twelvePairs = async () => {
    const tc = await category(PRIMAVERA, "cuarta-masculina");
    await db.query("update public.tournament_categories set capacity = 16 where id = $1", [tc]);
    for (let i = 0; i < 12; i++) await register(tc, [await player(), await player()]);
    return tc;
  };
  const confirmed = async (tc: string) =>
    (
      await db.query("select id from public.registrations where tournament_category_id = $1 and status = 'confirmed'", [tc])
    ).rows.map(({ id }) => id as string);
  const saveDraft = async (tc: string, ids?: string[]) => {
    const entries = drawEntries(ids ?? (await confirmed(tc)), "semilla");
    const nodes = buildMatches(entries, { consolation: true, byeLosers: true }, randomUUID);
    return one("select public.save_draft_draw($1, $2, 'semilla', '{}', $3, $4, 'draw')", [
      tc,
      ADMIN,
      JSON.stringify(entries.map((e) => ({ registration_id: e.registrationId, position: e.position }))),
      JSON.stringify(resolveBracket(nodes, new Map()).map(toRow)),
    ]);
  };
  const publish = (drawId: string) => db.query("select public.publish_draw($1, $2)", [drawId, ADMIN]);
  const load = async (drawId: string) => {
    const { rows } = await db.query(
      `select m.*, coalesce((select jsonb_agg(s) from public.match_sets s where s.match_id = m.id), '[]') as match_sets
         from public.matches m where m.draw_id = $1`,
      [drawId],
    );
    const { nodes, results } = fromRows(rows);
    return { rows, nodes, results, states: resolveBracket(nodes, results) };
  };
  const version = (drawId: string) => one<number>("select version from public.draws where id = $1", [drawId]);
  /** Gana la pareja A del primer partido que se pueda jugar, o la indicada. */
  const record = async (drawId: string, matchId?: string, winner: "a" | "b" = "a", expected?: number) => {
    const { nodes, results, states } = await load(drawId);
    const match = states.find((s) => (matchId ? s.node.id === matchId : s.status === "ready"))!;
    if (match.a.kind !== "pair" || match.b.kind !== "pair") throw new Error("Partido sin parejas");
    const result: MatchResult = {
      pairA: match.a.id,
      pairB: match.b.id,
      winnerId: match[winner].kind === "pair" ? (match[winner] as { id: string }).id : "",
      outcome: "played",
      sets: winner === "a" ? [{ a: 6, b: 4 }, { a: 7, b: 6 }] : [{ a: 4, b: 6 }, { a: 6, b: 7 }],
      loserContinues: true,
    };
    const next = applyResult(nodes, results, match.node.id, result);
    await db.query("select public.save_match_result($1, $2, $3, $4, $5)", [
      drawId,
      expected ?? (await version(drawId)),
      ADMIN,
      match.node.id,
      JSON.stringify(changedRows(states, next.states)),
    ]);
    return match.node.id;
  };
  const rejected = async (run: () => Promise<unknown>, message: string) => {
    await db.query("savepoint s");
    await expect(run()).rejects.toThrow(message);
    await db.query("rollback to s");
  };

  it("un torneo de 12 parejas se juega entero y lo guardado coincide siempre con el motor", async () => {
    const drawId = await saveDraft(await twelvePairs());
    await publish(drawId);
    for (let played = 0; ; played++) {
      const { rows, states } = await load(drawId);
      for (const state of states) {
        const row = rows.find(({ id }) => id === state.node.id);
        const { state: status, sets, ...expected } = toRow(state);
        expect(row).toMatchObject(expected);
        expect(row.match_sets).toHaveLength(sets.length);
        expect(row.status).toBe({ finished: "finished", void: "cancelled", pending: "pending" }[status]);
      }
      if (!states.some(({ status }) => status === "ready")) {
        expect(played).toBeGreaterThan(11);
        expect(states.every(({ status }) => status !== "pending")).toBe(true);
        break;
      }
      await record(drawId, undefined, played % 2 === 0 ? "a" : "b");
    }
    await checkDeferred();
  });

  it("corregir un resultado limpia los partidos afectados y lo anterior queda en el registro", async () => {
    const drawId = await saveDraft(await twelvePairs());
    await publish(drawId);
    const { states } = await load(drawId);
    const first = states.find(({ status }) => status === "ready")!.node.id;
    const second = states.find(({ node }) => node.id === first)!.node.winnerTo!.matchId;
    await record(drawId, first);
    await record(drawId, second);
    expect(await one("select status from public.matches where id = $1", [second])).toBe("finished");
    await record(drawId, first, "b");
    const { rows } = await db.query("select status, winner_id, outcome from public.matches where id = $1", [second]);
    expect(rows).toEqual([{ status: "pending", winner_id: null, outcome: null }]);
    expect(await count("select 1 from public.match_sets where match_id = $1", [second])).toBe(0);
    const log = await one<{ old: { match_id: string }[] }>(
      "select changes from public.audit_log where action = 'result' and entity_id = $1 order by id desc limit 1",
      [first],
    );
    expect(log.old.map(({ match_id }) => match_id).sort()).toEqual([first, second].sort());
  });

  it("quien anota sobre un cuadro que ya ha cambiado no pisa el resultado del otro", async () => {
    const drawId = await saveDraft(await twelvePairs());
    await rejected(() => record(drawId), "draw_changed"); // Un borrador no admite resultados.
    await publish(drawId);
    const before = await version(drawId);
    await record(drawId);
    await rejected(() => record(drawId, undefined, "a", before), "draw_changed");
  });

  it("no guarda ni publica un sorteo que no tenga justo a las parejas confirmadas", async () => {
    const tc = await twelvePairs();
    const all = await confirmed(tc);
    await rejected(() => saveDraft(tc, all.slice(1)), "entries_changed");
    const drawId = await saveDraft(tc);
    await register(tc, [await player(), await player()]);
    await rejected(() => publish(drawId), "entries_changed");
  });

  it("publicar cierra la categoría y sustituye al cuadro anterior mientras no se haya jugado", async () => {
    const tc = await twelvePairs();
    const first = await saveDraft(tc);
    const again = await saveDraft(tc);
    expect(await count("select 1 from public.draws where id = $1", [first])).toBe(0);
    await publish(again);
    expect(await one("select is_open from public.tournament_categories where id = $1", [tc])).toBe(false);
    const replacement = await saveDraft(tc);
    await publish(replacement);
    expect(await one("select status from public.draws where id = $1", [again])).toBe("superseded");
    await record(replacement);
    await rejected(() => saveDraft(tc), "draw_has_results");
  });

  it("al repetir el sorteo se mantienen las horas si el cuadro tiene la misma forma", async () => {
    const tc = await twelvePairs();
    const times = (drawId: string) =>
      db
        .query(
          `select bracket, round, position, scheduled_at, court_id, status from public.matches
            where draw_id = $1 order by bracket, round, position`,
          [drawId],
        )
        .then(({ rows }) => rows);
    const published = await saveDraft(tc);
    await publish(published);
    await db.query(
      `update public.matches set status = 'scheduled', scheduled_at = '2027-04-10T10:00:00Z',
              court_id = (select id from public.courts limit 1)
        where draw_id = $1 and status = 'pending'`,
      [published],
    );
    const before = await times(published);
    expect(before.filter(({ status }) => status === "scheduled").length).toBeGreaterThan(11);
    expect(await times(await saveDraft(tc))).toEqual(before);
    await db.query(
      `update public.registrations set status = 'cancelled' where id in
         (select id from public.registrations where tournament_category_id = $1 limit 4)`,
      [tc],
    );
    expect((await times(await saveDraft(tc))).some(({ scheduled_at }) => scheduled_at !== null)).toBe(false);
  });

  it("un borrador no se ve en la web, y se puede descartar", async () => {
    const drawId = await saveDraft(await twelvePairs());
    for (const [user, visible] of [[null, 0], [JUGADOR, 0], [ADMIN, 1]] as const) {
      await db.query("savepoint rol");
      await actAs(user);
      expect(await count("select 1 from public.draws where id = $1", [drawId])).toBe(visible);
      await db.query("rollback to rol");
    }
    await db.query("select public.discard_draft_draw($1, $2)", [drawId, ADMIN]);
    expect(await count("select 1 from public.matches where draw_id = $1", [drawId])).toBe(0);
    await rejected(() => publish(drawId), "not_a_draft");
  });

  it("solo el servidor puede sortear, publicar y anotar", async () => {
    for (const user of [null, JUGADOR, ADMIN]) {
      for (const call of [
        "save_draft_draw(gen_random_uuid(), null, '', '{}', '[]', '[]', 'draw')",
        "publish_draw(gen_random_uuid(), null)",
        "discard_draft_draw(gen_random_uuid(), null)",
        "save_match_result(gen_random_uuid(), 1, null, gen_random_uuid(), '[]')",
      ]) {
        await db.query("savepoint rol");
        await actAs(user);
        await expect(db.query(`select public.${call}`)).rejects.toThrow("permission denied");
        await db.query("rollback to rol");
      }
    }
  });
});

describe("pistas y horarios", () => {
  /** Sede con cuatro pistas y un cuadro publicado propios: no depende de los datos que haya. */
  const prepare = async () => {
    const club = await one("insert into public.clubs (name, city) values ('Sede de prueba', 'Huelva') returning id");
    await db.query(
      "insert into public.courts (club_id, name, sort_order) select $1, 'Pista ' || n, n from generate_series(1, 4) n",
      [club],
    );
    await db.query("update public.tournaments set club_id = $1 where id = $2", [club, PRIMAVERA]);
    const draw = await one(
      `insert into public.draws (tournament_category_id, status, random_seed, rules_snapshot, published_at)
       values ($1, 'published', 'prueba', '{}', now()) returning id`,
      [await category(PRIMAVERA)],
    );
    const { rows: courts } = await db.query("select id from public.courts where club_id = $1 order by sort_order", [club]);
    const match = (round: number, court: string | null) =>
      one(
        `insert into public.matches (draw_id, bracket, round, position, status, scheduled_at, court_id)
         values ($1, 'main', $2, 1, 'scheduled', '2027-04-10T10:00:00Z', $3) returning id`,
        [draw, round, court],
      );
    return { club, courts: courts.map(({ id }) => id as string), first: await match(1, courts[0].id), final: await match(2, null) };
  };
  const version = () => one<number>("select schedule_version from public.tournaments where id = $1", [PRIMAVERA]);
  const schedule = async (
    changes: { match_id: string; scheduled_at: string | null; court_id: string | null }[],
    expected?: number,
    tournament = PRIMAVERA,
  ) =>
    db.query("select public.save_match_schedule($1, $2, $3, $4)", [
      tournament, expected ?? (await version()), ADMIN, JSON.stringify(changes),
    ]);
  const row = async (id: string) =>
    (await db.query("select status, scheduled_at, court_id from public.matches where id = $1", [id])).rows[0];
  const rejected = async (run: () => Promise<unknown>, message: string) => {
    await db.query("savepoint s");
    await expect(run()).rejects.toThrow(message);
    await db.query("rollback to s");
  };
  const AT = "2027-04-10T19:00:00Z";

  it("pone, cambia y quita hora y pista, y anota cada cambio sin tocar el registro del torneo", async () => {
    const { final, courts } = await prepare();
    const pista = courts[1];
    const logged = () => count("select 1 from public.audit_log where entity = 'tournaments'");
    const before = await logged();
    await schedule([{ match_id: final, scheduled_at: AT, court_id: pista }]);
    expect(await row(final)).toEqual({ status: "scheduled", scheduled_at: new Date(AT), court_id: pista });
    await schedule([{ match_id: final, scheduled_at: null, court_id: null }]);
    expect(await row(final)).toEqual({ status: "pending", scheduled_at: null, court_id: null });
    expect(await logged()).toBe(before);
    const log = await one<{ old: object; new: object }>(
      "select changes from public.audit_log where action = 'schedule' and entity_id = $1 order by id desc limit 1",
      [final],
    );
    expect(log.old).toMatchObject({ court_id: pista });
    expect(log.new).toEqual({ court_id: null, scheduled_at: null });
  });

  it("no pisa el horario que otra persona ha cambiado, ni guarda a medias", async () => {
    const { final } = await prepare();
    const change = { match_id: final, scheduled_at: AT, court_id: null };
    const seen = await version();
    await schedule([change]);
    await rejected(() => schedule([change], seen), "schedule_changed");
    await rejected(() => schedule([change, { ...change, match_id: randomUUID() }]), "schedule_changed");
    await rejected(() => schedule([change], 1, ENERO), "schedule_changed");
    await db.query("update public.matches set status = 'cancelled' where id = $1", [final]);
    await rejected(() => schedule([change]), "schedule_changed");
  });

  it("solo admite pistas disponibles de la sede, y una pista necesita hora", async () => {
    const { first, final, courts: [one1, two, three] } = await prepare();
    await db.query("update public.courts set is_active = false where id in ($1, $2)", [one1, two]);
    await rejected(() => schedule([{ match_id: final, scheduled_at: AT, court_id: two }]), "court_not_available");
    // Donde ya estaba, se mantiene al cambiar la hora.
    await schedule([{ match_id: first, scheduled_at: AT, court_id: one1 }]);
    const other = await one("insert into public.clubs (name, city) values ('Otra', 'Huelva') returning id");
    const foreign = await one("insert into public.courts (club_id, name) values ($1, 'Pista 1') returning id", [other]);
    await rejected(() => schedule([{ match_id: final, scheduled_at: AT, court_id: foreign }]), "court_not_available");
    await rejected(() => schedule([{ match_id: final, scheduled_at: null, court_id: three }]), "court_not_available");
  });

  it("guarda la lista de pistas, permite intercambiar nombres y no borra las que tienen partidos", async () => {
    const { club } = await prepare();
    const list = async () =>
      (await db.query("select id, name, is_active from public.courts where club_id = $1 order by sort_order", [club])).rows;
    const save = (rows: object[]) =>
      db.query("select public.save_club_courts($1, $2)", [club, JSON.stringify(rows)]);
    await actAs(ADMIN);
    const [a, b, c, d] = await list();
    await save([{ ...a, name: b.name }, { ...b, name: a.name }, c, { ...d, is_active: false }, { id: null, name: "Central", is_active: true }]);
    const saved = await list();
    expect(saved.map(({ name }) => name)).toEqual(["Pista 2", "Pista 1", "Pista 3", "Pista 4", "Central"]);
    expect(saved[3].is_active).toBe(false);
    await rejected(() => save(saved.slice(1)), "court_in_use");
    await save(saved.slice(0, 4));
    expect(await list()).toHaveLength(4);
    await actAs(JUGADOR);
    await rejected(() => save([]), "not_admin");
  });

  it("solo el servidor puede guardar horarios", async () => {
    for (const user of [null, JUGADOR, ADMIN]) {
      await db.query("savepoint rol");
      await actAs(user);
      await expect(
        db.query("select public.save_match_schedule($1, 1, null, '[]')", [PRIMAVERA]),
      ).rejects.toThrow("permission denied");
      await db.query("rollback to rol");
    }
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
    const cuarta = await row("cuarta-masculina", { capacity: 16, price_cents: 9900 });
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
    // La base local puede tener cambios anteriores de este torneo.
    const previous = await one("select coalesce(max(id), 0) from public.audit_log");
    await actAs(ADMIN);
    const update = "update public.tournaments set name = 'Nuevo nombre' where id = $1";
    await db.query(update, [PRIMAVERA]);
    await db.query(update, [PRIMAVERA]);
    const { rows } = await db.query(
      "select actor_id, action, changes from public.audit_log where entity = 'tournaments' and entity_id = $1 and action = 'update' and id > $2",
      [PRIMAVERA, previous],
    );
    expect(rows).toEqual([
      { actor_id: ADMIN, action: "update", changes: { name: { old: "Torneo de Primavera", new: "Nuevo nombre" } } },
    ]);
  });

  it("sustituye los premios del torneo, en orden, y rechaza categorías de otro torneo", async () => {
    const savePrizes = (prizes: Record<string, unknown>[]) =>
      db.query("select public.save_tournament_prizes($1, $2)", [ENERO, JSON.stringify(prizes)]);
    const quinta = await category(ENERO);
    const foreign = await category(PRIMAVERA);
    await actAs(ADMIN);
    await savePrizes([
      { title: "Paletero", tournament_category_id: quinta, bracket: "consolation" },
      { title: "Camiseta", tournament_category_id: null, bracket: null },
    ]);
    const { rows } = await db.query(
      `select title, tournament_category_id, bracket from public.tournament_prizes
        where tournament_id = $1 order by sort_order`,
      [ENERO],
    );
    expect(rows).toEqual([
      { title: "Paletero", tournament_category_id: quinta, bracket: "consolation" },
      { title: "Camiseta", tournament_category_id: null, bracket: null },
    ]);
    await expect(savePrizes([{ title: "x", tournament_category_id: foreign }])).rejects.toThrow("foreign key");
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
      await actAs(user);
      await expect(
        db.query("select public.save_tournament_prizes($1, '[]')", [ENERO]),
      ).rejects.toThrow(message);
      await db.query("rollback to s");
    }
  });
});

describe("duplicar torneos", () => {
  const duplicate = (source: string, slug = `copia-${randomUUID()}`) =>
    one("select public.duplicate_tournament($1, 'Copia', $2, '2027-06-12', '2027-06-13')", [source, slug]);

  it("copia la configuración en un borrador, sin inscripciones ni cartel", async () => {
    const quinta = await category(ENERO);
    await db.query("update public.tournament_categories set is_open = false, capacity = 14, price_cents = 3550 where id = $1", [quinta]);
    await db.query("update public.tournaments set regulations = 'Bolas nuevas', rules = '{\"byeLoserGoesToConsolation\": true}' where id = $1", [ENERO]);
    const sponsor = await one("insert into public.sponsors (name) values ('Prueba') returning id");
    await actAs(ADMIN);
    await db.query("select public.save_tournament_sponsors($1, $2)", [ENERO, [sponsor]]);
    await db.query("select public.set_tournament_poster($1, $2)", [
      ENERO, JSON.stringify({ content: "YQ==", width: 1, height: 1 }),
    ]);
    await db.query("select public.save_tournament_prizes($1, $2)", [ENERO, JSON.stringify([
      { title: "Pala", tournament_category_id: quinta, bracket: "main" },
      { title: "Camiseta" },
    ])]);

    const id = await duplicate(ENERO);
    const { rows } = await db.query(
      `select t.status, t.regulations, t.rules, t.poster_id, t.registration_opens_at, t.club_id = o.club_id as same_club
         from public.tournaments t, public.tournaments o where t.id = $1 and o.id = $2`,
      [id, ENERO],
    );
    expect(rows).toEqual([{
      status: "draft", regulations: "Bolas nuevas", rules: { byeLoserGoesToConsolation: true },
      poster_id: null, registration_opens_at: null, same_club: true,
    }]);
    const copied = await category(id);
    expect(
      (await db.query("select capacity, price_cents, is_open from public.tournament_categories where id = $1", [copied])).rows,
    ).toEqual([{ capacity: 14, price_cents: 3550, is_open: true }]);
    const categories = "select 1 from public.tournament_categories where tournament_id = $1";
    expect(await count(categories, [id])).toBe(await count(categories, [ENERO]));
    const prizes = await db.query(
      "select title, tournament_category_id, bracket from public.tournament_prizes where tournament_id = $1 order by sort_order",
      [id],
    );
    expect(prizes.rows).toEqual([
      { title: "Pala", tournament_category_id: copied, bracket: "main" },
      { title: "Camiseta", tournament_category_id: null, bracket: null },
    ]);
    expect(await one("select sponsor_id from public.tournament_sponsors where tournament_id = $1", [id])).toBe(sponsor);
    // Sin inscripciones, el borrador se puede eliminar.
    await db.query("select public.delete_draft_tournament($1)", [id]);
  });

  it("deja fuera las categorías retiradas del catálogo y sus premios", async () => {
    const quinta = await category(ENERO);
    await actAs(ADMIN);
    await db.query("select public.save_tournament_prizes($1, $2)", [
      ENERO, JSON.stringify([{ title: "Pala", tournament_category_id: quinta }]),
    ]);
    await db.query("update public.categories set is_active = false where slug = 'quinta-masculina'");
    const id = await duplicate(ENERO);
    expect(await category(id)).toBeUndefined();
    expect(await count("select 1 from public.tournament_prizes where tournament_id = $1", [id])).toBe(0);
  });

  it("solo la administración duplica, y solo torneos que existen", async () => {
    for (const [user, message] of [[JUGADOR, "not_admin"], [null, "permission denied"]] as const) {
      await db.query("savepoint s");
      await actAs(user);
      await expect(duplicate(ENERO)).rejects.toThrow(message);
      await db.query("rollback to s");
    }
    await actAs(ADMIN);
    await expect(duplicate(randomUUID())).rejects.toThrow("tournament_not_found");
  });
});

describe("corrección de jugadores", () => {
  const birth = "1990-01-01";
  const update = (id: string, changes: Record<string, string> = {}) => {
    const data = {
      first: "Prueba", last: "Prueba", display: "Prueba P.", email: "nuevo@example.com",
      phone: "+34600000000", birth, ...changes,
    };
    return db.query("select public.update_player($1, $2, $3, $4, $5, $6, $7)", [
      id, data.first, data.last, data.display, data.email, data.phone, data.birth,
    ]);
  };
  const emailOf = (id: string) => one("select email from public.player_private where player_id = $1", [id]);
  const userOf = (id: string) => one<string | null>("select user_id from public.player_private where player_id = $1", [id]);
  const account = async (email: string) => {
    const id = randomUUID();
    await db.query(
      "insert into auth.users (id, email, aud, role, email_confirmed_at) values ($1, $2, 'authenticated', 'authenticated', now())",
      [id, email],
    );
    return id;
  };

  it("cambia la ficha y el nombre público, y anota los campos sin sus valores", async () => {
    const id = await player();
    const email = await emailOf(id);
    await actAs(ADMIN);
    const data = { email, first: "Marta", last: "Gil", display: "Marta G.", phone: "+34611111111" };
    await update(id, data);
    await update(id, data);
    expect(await one("select display_name from public.players where id = $1", [id])).toBe("Marta G.");
    expect(await one("select phone from public.player_private where player_id = $1", [id])).toBe("+34611111111");
    const { rows } = await db.query(
      "select actor_id, action, changes from public.audit_log where entity = 'players' and entity_id = $1", [id],
    );
    expect(rows).toEqual([
      { actor_id: ADMIN, action: "update", changes: { fields: ["first_name", "last_name", "phone"] } },
    ]);
  });

  it("al cambiar el correo, el acceso pasa de la cuenta anterior a la nueva", async () => {
    const id = await player();
    const old = await account(await emailOf(id));
    expect(await userOf(id)).toBe(old);
    const next = await account("nuevo@example.com");
    await actAs(ADMIN);
    await update(id, { email: "sin-cuenta@example.com" });
    expect(await userOf(id)).toBeNull();
    await update(id);
    expect(await userOf(id)).toBe(next);
    // Cambiar otro dato no toca el acceso.
    await update(id, { phone: "+34622222222" });
    expect(await userOf(id)).toBe(next);
  });

  it("no admite el correo de otro jugador", async () => {
    const [id, other] = [await player(), await player()];
    const email = await emailOf(other);
    await actAs(ADMIN);
    await expect(update(id, { email })).rejects.toMatchObject({ code: "23505" });
  });

  it("los datos por revisar se dan por buenos al confirmarlos o al coincidir con la ficha", async () => {
    const id = await player();
    const email = await emailOf(id);
    const submitted = (phone: string) =>
      JSON.stringify({ first_name: "PRUEBA", last_name: "prueba", phone, birth_date: birth, display_name: "PRUEBA P." });
    const first = await register(await category(PRIMAVERA), [id, await player()]);
    const second = await register(await category(PRIMAVERA, "cuarta-masculina"), [await player(), id]);
    await db.query(
      "insert into public.registration_submissions (registration_id, slot, submitted, needs_review) values ($1, 1, $2, true), ($3, 2, $4, true)",
      [first, submitted("+34611111111"), second, submitted("+34622222222")],
    );
    const pending = async () =>
      (await db.query("select registration_id from public.registration_submissions where needs_review and registration_id = any($1)", [[first, second]]))
        .rows.map((row) => row.registration_id);
    await actAs(ADMIN);
    await update(id, { email, phone: "+34611111111" });
    expect(await pending()).toEqual([second]);
    await db.query("select public.resolve_player_review($1, 2::smallint)", [second]);
    expect(await pending()).toEqual([]);
    expect(await one("select phone from public.player_private where player_id = $1", [id])).toBe("+34611111111");
  });

  it("solo la administración corrige y revisa", async () => {
    const id = await player();
    for (const [user, message] of [[JUGADOR, "not_admin"], [null, "permission denied"]] as const) {
      for (const call of [
        () => update(id),
        () => db.query("select public.resolve_player_review($1, 1::smallint)", [randomUUID()]),
      ]) {
        await db.query("savepoint s");
        await actAs(user);
        await expect(call()).rejects.toThrow(message);
        await db.query("rollback to s");
      }
    }
  });
});

describe("carteles y patrocinadores", () => {
  const image = (content = "cartel") =>
    JSON.stringify({ content: Buffer.from(content).toString("base64"), width: 10, height: 20 });
  const setPoster = (tournament: string, value: string | null) =>
    db.query("select public.set_tournament_poster($1, $2)", [tournament, value]);
  const posterOf = (tournament: string) =>
    one<string | null>("select poster_id from public.tournaments where id = $1", [tournament]);
  const readImage = (id: string | null) =>
    one<string | null>("select convert_from(decode(public.read_image($1), 'base64'), 'utf8')", [id]);

  it("cambiar o quitar el cartel borra el anterior", async () => {
    await actAs(ADMIN);
    await setPoster(ENERO, image("uno"));
    const first = await posterOf(ENERO);
    expect(await readImage(first)).toBe("uno");
    await setPoster(ENERO, image("dos"));
    const second = await posterOf(ENERO);
    expect(await readImage(second)).toBe("dos");
    expect(await readImage(first)).toBeNull();
    await setPoster(ENERO, null);
    expect(await posterOf(ENERO)).toBeNull();
    expect(await readImage(second)).toBeNull();
  });

  it("eliminar un borrador borra su cartel", async () => {
    await actAs(ADMIN);
    await setPoster(VERANO, image());
    const poster = await posterOf(VERANO);
    await db.query("select public.delete_draft_tournament($1)", [VERANO]);
    expect(await readImage(poster)).toBeNull();
  });

  it("una visita ve el cartel publicado, pero no encuentra el de un borrador ni lee la tabla entera", async () => {
    await actAs(ADMIN);
    await setPoster(ENERO, image());
    await setPoster(VERANO, image());
    const [published, draft] = [await posterOf(ENERO), await posterOf(VERANO)];
    await actAs(null);
    const { rows } = await db.query("select id from public.images where id = any($1)", [[published, draft]]);
    expect(rows).toEqual([{ id: published }]);
    expect(await readImage(published)).toBe("cartel");
    await expect(db.query("select content from public.images")).rejects.toThrow("permission denied");
  });

  it("guarda un patrocinador, conserva su logotipo al editarlo y lo quita si se pide", async () => {
    await actAs(ADMIN);
    const name = `Prueba ${randomUUID()}`;
    const read = async () =>
      (await db.query("select id, website_url, logo_id from public.sponsors where name = $1", [name])).rows[0];
    const saveSponsor = (args: unknown[]) =>
      db.query("select public.save_sponsor($1, $2, $3, $4, $5)", [name, ...args]);
    await saveSponsor(["https://ejemplo.es", null, image("logo"), false]);
    const { id, logo_id: logo } = await read();
    expect(await readImage(logo)).toBe("logo");
    await saveSponsor([null, id, null, false]);
    expect(await read()).toEqual({ id, website_url: null, logo_id: logo });
    await saveSponsor([null, id, null, true]);
    expect((await read()).logo_id).toBeNull();
    expect(await readImage(logo)).toBeNull();
    await expect(saveSponsor([null, randomUUID(), null, false])).rejects.toThrow("sponsor_not_found");
  });

  it("sustituye los patrocinadores del torneo en el orden elegido", async () => {
    await actAs(ADMIN);
    const { rows } = await db.query(
      "insert into public.sponsors (name) values ('Prueba A'), ('Prueba B') returning id",
    );
    const ids = rows.map(({ id }) => id).reverse();
    await db.query("select public.save_tournament_sponsors($1, $2)", [ENERO, ids]);
    const saved = await db.query(
      "select sponsor_id from public.tournament_sponsors where tournament_id = $1 order by sort_order",
      [ENERO],
    );
    expect(saved.rows.map(({ sponsor_id }) => sponsor_id)).toEqual(ids);
  });

  it("solo administración cambia carteles y patrocinadores", async () => {
    for (const [user, message] of [[JUGADOR, "not_admin"], [null, "permission denied"]] as const) {
      for (const call of [
        `set_tournament_poster('${ENERO}', '${image()}')`,
        "save_sponsor('Intruso')",
        `save_tournament_sponsors('${ENERO}', '{}')`,
      ]) {
        await db.query("savepoint s");
        await actAs(user);
        await expect(db.query(`select public.${call}`)).rejects.toThrow(message);
        await db.query("rollback to s");
      }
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
  type Options = { key?: string; price?: number; notes?: string; max?: number };
  const submit = (
    tc: string,
    players: Person[],
    { key = randomUUID(), price = 4000, notes = "", max = 2 }: Options = {},
    client: pg.Client = db,
  ) =>
    client
      .query("select public.create_pair_registration($1, $2, $3, $4, $5, $6, $7) as token", [
        tc,
        key,
        price,
        JSON.stringify(players),
        JSON.stringify(consents),
        max,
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
  const cancel = (token: string) =>
    db.query("update public.registrations set status = 'cancelled' where access_token = $1", [token]);

  // Primavera abre en marzo: para inscribir hay que adelantar el plazo.
  beforeEach(() =>
    db.query(
      "update public.tournaments set registration_opens_at = now() - interval '1 day', registration_closes_at = now() + interval '1 day' where id = $1",
      [PRIMAVERA],
    ),
  );

  it("confirma la plaza al momento y guarda pareja, datos y consentimientos", async () => {
    const tc = await category(PRIMAVERA);
    const token = await submit(tc, [person(), person()], { notes: " Mejor por la tarde " });
    await checkDeferred();
    const row = await byToken(token);
    expect(row).toMatchObject({
      status: "confirmed",
      source: "online",
      price_cents: 4000,
      hold_expires_at: null,
      notes: "Mejor por la tarde",
    });
    expect(await count("select 1 from public.payments where registration_id = $1", [row.id])).toBe(0);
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

  it("la confirmación dice quién le inscribió solo a quien no aceptó en persona", async () => {
    const token = await submit(await category(PRIMAVERA), [person(), person({ display_name: "Eva E." })]);
    await db.query("set constraints all immediate");
    const { rows } = await db.query(
      `select e.payload ->> 'registered_by' as by, rp.slot from public.email_messages e
         join public.registration_players rp on rp.registration_id = e.registration_id and rp.player_id = e.player_id
        where e.registration_id = $1 order by rp.slot`,
      [(await byToken(token)).id],
    );
    expect(rows).toEqual([{ by: null, slot: 1 }, { by: "Ana P.", slot: 2 }]);
  });

  it("repetir la misma petición devuelve la misma inscripción; con otros datos, se rechaza", async () => {
    const tc = await category(PRIMAVERA);
    const pair = [person(), person()];
    const key = randomUUID();
    const token = await submit(tc, pair, { key });
    expect(await submit(tc, pair, { key })).toBe(token);
    await rejected(() => submit(tc, [person(), person()], { key }), "idempotency_key_reused");
    await cancel(token);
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

  it("rechaza a quien ya tiene pareja en la categoría, salvo que se haya cancelado", async () => {
    const tc = await category(PRIMAVERA);
    const shared = person();
    const first = await submit(tc, [shared, person()]);
    await rejected(() => submit(tc, [person(), shared]), "player_already_registered");
    await cancel(first);
    await submit(tc, [person(), shared]);
    await checkDeferred();
  });

  it("un jugador puede estar en dos categorías del torneo, no en tres", async () => {
    const shared = person();
    const quinta = await category(PRIMAVERA);
    const cuarta = await category(PRIMAVERA, "cuarta-masculina");
    const tercera = await category(PRIMAVERA, "tercera-masculina");
    const first = await submit(quinta, [shared, person()]);
    await rejected(() => submit(cuarta, [shared, person()], { max: 1 }), "player_in_too_many_categories");
    await submit(cuarta, [person(), shared]);
    await rejected(() => submit(tercera, [shared, person()]), "player_in_too_many_categories");
    await cancel(first);
    await submit(tercera, [shared, person()]);
    await checkDeferred();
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
    await cancel(first);
    await submit(tc, pair());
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

describe("cobros y cancelaciones desde el panel", () => {
  const act = (operation: string, id: string) => db.query(`select public.${operation}($1)`, [id]);
  const paid = (id: string) =>
    count("select 1 from public.payments where registration_id = $1 and status = 'succeeded'", [id]);
  const couple = async (options = {}) =>
    register(await category(PRIMAVERA), [await player(), await player()], options);

  it("anota el cobro una sola vez, con quién y cuánto, y permite anularlo", async () => {
    const id = await couple();
    await actAs(ADMIN);
    await act("record_registration_payment", id);
    await act("record_registration_payment", id);
    const { rows } = await db.query(
      "select method, amount_cents, recorded_by from public.payments where registration_id = $1",
      [id],
    );
    expect(rows).toEqual([{ method: "manual", amount_cents: 4000, recorded_by: ADMIN }]);
    await act("undo_registration_payment", id);
    expect(await paid(id)).toBe(0);
    await act("record_registration_payment", id);
    expect(await paid(id)).toBe(1);
    const log = await db.query("select action from public.audit_log where entity_id = $1 order by id", [id]);
    expect(log.rows.map((row) => row.action)).toEqual(["payment_recorded", "payment_undone", "payment_recorded"]);
  });

  it("cancelar libera la plaza y a los jugadores, pero no con el cobro hecho", async () => {
    const id = await couple();
    await actAs(ADMIN);
    await act("record_registration_payment", id);
    await db.query("savepoint s");
    await expect(act("cancel_registration", id)).rejects.toThrow("registration_paid");
    await db.query("rollback to s");
    await act("undo_registration_payment", id);
    await act("cancel_registration", id);
    expect(await one("select status from public.registrations where id = $1", [id])).toBe("cancelled");
    expect(await count("select 1 from public.registration_players where registration_id = $1 and is_live", [id])).toBe(0);
    await expect(act("record_registration_payment", id)).rejects.toThrow("registration_not_confirmed");
  });

  it("no cancela a una pareja que ya está en un sorteo", async () => {
    const id = await couple();
    await db.query(
      `with d as (
         insert into public.draws (tournament_category_id, random_seed, rules_snapshot)
         select tournament_category_id, 's', '{}' from public.registrations where id = $1 returning id
       )
       insert into public.draw_entries (draw_id, registration_id, position) select id, $1, 1 from d`,
      [id],
    );
    await actAs(ADMIN);
    await expect(act("cancel_registration", id)).rejects.toThrow("registration_in_draw");
  });

  it("solo la administración puede cobrar, anular o cancelar", async () => {
    const id = await couple();
    for (const [user, message] of [[JUGADOR, "not_admin"], [null, "permission denied"]] as const) {
      for (const operation of ["record_registration_payment", "undo_registration_payment", "cancel_registration"]) {
        await db.query("savepoint s");
        await actAs(user);
        await expect(act(operation, id)).rejects.toThrow(message);
        await db.query("rollback to s");
      }
    }
  });
});

describe("avisos por correo", () => {
  /** Torneo propio con ocho parejas y sus dos pistas. Fechas relativas: no caduca. */
  const prepare = async () => {
    const club = await one("insert into public.clubs (name, city) values ('Sede de prueba', 'Huelva') returning id");
    const { rows: courts } = await db.query(
      "insert into public.courts (club_id, name) select $1, 'Pista ' || n from generate_series(1, 2) n returning id",
      [club],
    );
    const tournament = await one(
      `insert into public.tournaments (slug, name, status, club_id, starts_on, ends_on)
       values ('avisos', 'Avisos', 'published', $1, current_date + 10, current_date + 11) returning id`,
      [club],
    );
    const tc = await one(
      `insert into public.tournament_categories (tournament_id, category_id, capacity, price_cents)
       select $1, id, 16, 4000 from public.categories where slug = 'quinta-masculina' returning id`,
      [tournament],
    );
    const pairs: string[] = [];
    for (let i = 0; i < 8; i++) pairs.push(await register(tc, [await player(), await player()]));
    return { tournament, tc, pairs, courts: courts.map(({ id }) => id as string) };
  };
  /** Lo que ha quedado en la cola desde la última vez, y se da por enviado. */
  const flush = async (tournament: string) => {
    await checkDeferred();
    await db.query("set constraints all deferred");
    const { rows } = await db.query(
      `update public.email_messages set status = 'sent' where tournament_id = $1 and status = 'pending'
       returning kind, registration_id, player_id, payload`,
      [tournament],
    );
    return rows as { kind: string; registration_id: string; player_id: string; payload: Record<string, never> }[];
  };
  const kinds = (rows: { kind: string }[]) => rows.map(({ kind }) => kind).sort();
  const drawFor = async (tc: string, pairs: string[], publish = true) => {
    const nodes = buildMatches(
      pairs.map((registrationId, i) => ({ registrationId, position: i + 1 })) as Parameters<typeof buildMatches>[0],
      { consolation: true, byeLosers: true },
      randomUUID,
    );
    const states = resolveBracket(nodes, new Map());
    const id = await one("select public.save_draft_draw($1, $2, 's', '{}', $3, $4, 'draw')", [
      tc, ADMIN,
      JSON.stringify(pairs.map((registration_id, i) => ({ registration_id, position: i + 1 }))),
      JSON.stringify(states.map(toRow)),
    ]);
    if (publish) await db.query("select public.publish_draw($1, $2)", [id, ADMIN]);
    return { id, nodes, states };
  };
  const setTime = (match: string, days: string | null, court: string | null = null) =>
    db.query(
      `update public.matches set scheduled_at = now() + $2::interval, court_id = $3,
         status = case when $2 is null then 'pending' else 'scheduled' end::public.match_status where id = $1`,
      [match, days, court],
    );
  const win = async (drawId: string, nodes: ReturnType<typeof buildMatches>, before: Map<string, MatchResult>, matchId: string, winner: "a" | "b") => {
    const states = resolveBracket(nodes, before);
    const match = states.find(({ node }) => node.id === matchId)!;
    if (match.a.kind !== "pair" || match.b.kind !== "pair") throw new Error("Partido sin parejas");
    const next = applyResult(nodes, before, matchId, {
      pairA: match.a.id, pairB: match.b.id, winnerId: winner === "a" ? match.a.id : match.b.id,
      outcome: "played", sets: [], loserContinues: true,
    });
    await db.query("select public.save_match_result($1, (select version from public.draws where id = $1), $2, $3, $4)", [
      drawId, ADMIN, matchId, JSON.stringify(changedRows(states, next.states)),
    ]);
    return new Map(next.states.flatMap(({ node, result }) => (result ? [[node.id, result] as const] : [])));
  };

  describe("sustituciones", () => {
    const members = async (registration: string) =>
      (await db.query(
        "select player_id from public.registration_players where registration_id = $1 and replaced_at is null order by slot",
        [registration],
      )).rows.map(({ player_id }) => player_id as string);
    const newcomer = (email = `${randomUUID()}@example.com`) => ({
      first_name: "Eva", last_name: "Nueva", email, phone: "+34600000001", birth_date: "2012-01-01", display_name: "Eva Nueva",
    });
    const substitute = (registration: string, out: string, who: object) =>
      db.query("select public.substitute_player($1, $2, $3, $4, 2)", [
        registration, out, JSON.stringify(who), JSON.stringify([{ kind: "privacy", document_version: "v1" }]),
      ]);
    const rejected = async (run: () => Promise<unknown>, message: string) => {
      await db.query("savepoint s");
      await expect(run()).rejects.toThrow(message);
      await db.query("rollback to s");
    };
    const entries = async (id: string) =>
      (await db.query(
        "select partner_id, only_match_ids, excluded_match_ids from public.player_entries($1) order by only_match_ids is null",
        [id],
      )).rows;

    it("con el cuadro en juego, reparte los partidos, avisa a los tres y da la hora a quien entra", async () => {
      const { tournament, tc, pairs, courts } = await prepare();
      const { id: draw, nodes } = await drawFor(tc, pairs);
      const [first, , semifinal] = [nodes[0].id, null, nodes[0].winnerTo!.matchId];
      await win(draw, nodes, new Map(), first, "a");
      await setTime(semifinal, "9 days", courts[0]);
      await flush(tournament);
      const [out, mate] = await members(pairs[0]);

      await actAs(ADMIN);
      await substitute(pairs[0], out, newcomer());
      const [entered] = await members(pairs[0]);
      expect(entered).not.toBe(out);
      expect(await entries(out)).toEqual([{ partner_id: mate, only_match_ids: [first], excluded_match_ids: [first] }]);
      expect(await entries(entered)).toEqual([{ partner_id: mate, only_match_ids: null, excluded_match_ids: [first] }]);
      expect(await entries(mate)).toEqual([
        { partner_id: out, only_match_ids: [first], excluded_match_ids: [first] },
        { partner_id: entered, only_match_ids: null, excluded_match_ids: [first] },
      ]);

      await db.query("reset role");
      const sent = await flush(tournament);
      expect(sent.map(({ kind, player_id }) => [kind, player_id])).toEqual(
        expect.arrayContaining([
          ["player_removed", out], ["player_added", entered], ["partner_changed", mate], ["match_scheduled", entered],
        ]),
      );
      expect(sent).toHaveLength(4);
      // Un cambio posterior ya no llega a quien salió.
      await setTime(semifinal, "8 days", courts[0]);
      const told = (await flush(tournament)).filter(({ registration_id }) => registration_id === pairs[0]);
      expect(told.map(({ player_id }) => player_id).sort()).toEqual([mate, entered].sort());
    });

    it("quien sale y vuelve conserva cada partido una sola vez", async () => {
      const { tc, pairs } = await prepare();
      const { id: draw, nodes } = await drawFor(tc, pairs);
      const results = await win(draw, nodes, new Map(), nodes[0].id, "a");
      await win(draw, nodes, results, nodes[1].id, "a");
      const [out] = await members(pairs[0]);
      const email = await one("select email from public.player_private where player_id = $1", [out]);
      await actAs(ADMIN);
      await substitute(pairs[0], out, newcomer());
      const [entered] = await members(pairs[0]);
      await substitute(pairs[0], entered, newcomer(email));
      expect((await members(pairs[0]))[0]).toBe(out);
      expect(await entries(entered)).toEqual([]);
      expect((await entries(out)).map(({ only_match_ids }) => only_match_ids)).toEqual([[nodes[0].id], null]);
    });

    it("rechaza a quien ya juega, a quien no está en la pareja, un torneo terminado y a quien no administra", async () => {
      const { tournament, pairs } = await prepare();
      const [out, mate] = await members(pairs[0]);
      const [other] = await members(pairs[1]);
      const email = await one("select email from public.player_private where player_id = $1", [other]);
      await actAs(ADMIN);
      await rejected(() => substitute(pairs[0], out, newcomer(email)), "player_already_registered");
      await rejected(() => substitute(pairs[0], other, newcomer()), "player_not_in_pair");
      await actAs(JUGADOR);
      await rejected(() => substitute(pairs[0], mate, newcomer()), "not_admin");
      await db.query("reset role");
      await db.query("update public.tournaments set status = 'finished' where id = $1", [tournament]);
      await actAs(ADMIN);
      await rejected(() => substitute(pairs[0], out, newcomer()), "tournament_over");
    });
  });

  it("avisa a los dos al confirmar y al cancelar, cada uno con el nombre del otro", async () => {
    const { tournament, pairs } = await prepare();
    const confirmed = await flush(tournament);
    expect(confirmed).toHaveLength(16);
    expect(new Set(kinds(confirmed))).toEqual(new Set(["registration_confirmed"]));
    expect(confirmed[0].payload).toMatchObject({ partner: "Prueba P.", price_cents: 4000 });
    expect(JSON.stringify(confirmed)).not.toContain("@example.com");
    await db.query("update public.registrations set status = 'cancelled' where id = $1", [pairs[0]]);
    expect(kinds(await flush(tournament))).toEqual(["registration_cancelled", "registration_cancelled"]);
  });

  it("si los datos no coinciden con el perfil, el compañero ve el nombre que escribió", async () => {
    const { tournament, pairs } = await prepare();
    await db.query(
      `insert into public.registration_submissions (registration_id, slot, submitted, needs_review)
       values ($1, 2, '{"display_name": "Escrito E."}', true)`,
      [pairs[0]],
    );
    const rows = await flush(tournament);
    const partners = rows.filter((row) => row.registration_id === pairs[0]).map(({ payload }) => payload.partner);
    expect(partners.sort()).toEqual(["Escrito E.", "Prueba P."]);
  });

  it("un borrador no avisa; al publicar, cada jugador recibe el cuadro con su primer partido", async () => {
    const { tournament, tc, pairs, courts } = await prepare();
    await flush(tournament);
    const draft = await drawFor(tc, pairs, false);
    const first = draft.states.find(({ node }) => node.bracket === "main" && node.round === 1)!.node.id;
    await setTime(first, "10 days", courts[0]);
    expect(await flush(tournament)).toEqual([]);

    await db.query("select public.publish_draw($1, $2)", [draft.id, ADMIN]);
    const rows = await flush(tournament);
    expect(rows).toHaveLength(16);
    expect(rows.every(({ kind, payload }) => kind === "draw_published" && payload.replaces === (false as never))).toBe(true);
    expect(rows.filter(({ payload }) => (payload.match as { court: string }).court === "Pista 1")).toHaveLength(4);
    // La hora ya iba en el correo del cuadro: guardarla igual no avisa otra vez.
    await db.query("update public.matches set version = version + 1 where id = $1", [first]);
    expect(await flush(tournament)).toEqual([]);

    await drawFor(tc, pairs);
    const again = await flush(tournament);
    expect(again).toHaveLength(16);
    expect(again.every(({ payload }) => payload.replaces === (true as never))).toBe(true);
  });

  it("avisa de la hora, de los cambios y de quedarse sin ella, solo a quien juega", async () => {
    const { tournament, tc, pairs, courts } = await prepare();
    const { states } = await drawFor(tc, pairs);
    const [first] = states.filter(({ node }) => node.bracket === "main" && node.round === 1).map(({ node }) => node.id);
    const final = states.find(({ node }) => node.bracket === "main" && node.round === 3)!.node.id;
    await flush(tournament);

    await setTime(first, "10 days", courts[0]);
    // La final aún no tiene parejas.
    await setTime(final, "11 days", courts[0]);
    const scheduled = await flush(tournament);
    expect(kinds(scheduled)).toEqual(Array(4).fill("match_scheduled"));
    expect(scheduled[0].payload.match).toMatchObject({ court: "Pista 1", rival: "Prueba P. / Prueba P." });

    await setTime(first, "10 days", courts[1]);
    const changed = await flush(tournament);
    expect(kinds(changed)).toEqual(Array(4).fill("match_changed"));
    expect(changed[0].payload.previous).toMatchObject({ court: "Pista 1" });

    await setTime(first, null);
    expect(kinds(await flush(tournament))).toEqual(Array(4).fill("match_unscheduled"));
    await setTime(first, "10 days", courts[1]);
    expect(kinds(await flush(tournament))).toEqual(Array(4).fill("match_scheduled"));
    // Anotar a posteriori una hora ya pasada no interesa a nadie.
    await setTime(first, "-1 hour", courts[1]);
    expect(await flush(tournament)).toEqual([]);
  });

  it("si cambia dos veces antes de enviarse, solo sale lo último; si vuelve a lo dicho, nada", async () => {
    const { tournament, tc, pairs } = await prepare();
    const { states } = await drawFor(tc, pairs);
    const first = states.find(({ node }) => node.bracket === "main" && node.round === 1)!.node.id;
    await setTime(first, "10 days");
    await flush(tournament);

    await setTime(first, "9 days");
    await checkDeferred();
    await setTime(first, "8 days");
    const rows = await flush(tournament);
    expect(kinds(rows)).toEqual(Array(4).fill("match_changed"));
    expect(new Date(rows[0].payload.previous["at"]).getTime() - new Date(rows[0].payload.match["at"]).getTime())
      .toBe(2 * 86_400_000);

    await setTime(first, "7 days");
    await checkDeferred();
    await setTime(first, "8 days");
    expect(await flush(tournament)).toEqual([]);
  });

  it("un resultado avisa del siguiente partido a ganadores y perdedores; una corrección lo deshace", async () => {
    const { tournament, tc, pairs } = await prepare();
    const { id, nodes, states } = await drawFor(tc, pairs);
    const first = states.find(({ node }) => node.bracket === "main" && node.round === 1)!.node;
    await setTime(first.winnerTo!.matchId, "10 days");
    await flush(tournament);

    const results = await win(id, nodes, new Map(), first.id, "a");
    const winners = await flush(tournament);
    // La consolación aún no tiene hora: a quien pierde no hay nada que decirle todavía.
    expect(kinds(winners)).toEqual(["match_scheduled", "match_scheduled"]);
    expect(winners[0].payload.match).toMatchObject({ round: 2, rival: null });
    await setTime(first.loserTo!.matchId, "9 days");
    const losers = await flush(tournament);
    expect(kinds(losers)).toEqual(["match_scheduled", "match_scheduled"]);
    expect(losers[0].registration_id).not.toBe(winners[0].registration_id);

    await win(id, nodes, results, first.id, "b");
    expect(kinds(await flush(tournament))).toEqual([
      ...Array(4).fill("match_removed"), ...Array(4).fill("match_scheduled"),
    ]);
  });

  it("cancelar el torneo avisa una vez a cada jugador, descarta lo pendiente y reactivarlo lo desmiente", async () => {
    const { tournament, tc, pairs } = await prepare();
    await flush(tournament);
    await drawFor(tc, pairs);
    await checkDeferred();
    await db.query("update public.tournaments set status = 'cancelled' where id = $1", [tournament]);
    expect(kinds(await flush(tournament))).toEqual(Array(16).fill("tournament_cancelled"));
    await db.query("update public.tournaments set status = 'published' where id = $1", [tournament]);
    expect(kinds(await flush(tournament))).toEqual(Array(16).fill("tournament_reactivated"));
  });

  it("cambiar las fechas o la sede avisa una vez a cada inscrito, con lo que sabía antes", async () => {
    const { tournament, pairs } = await prepare();
    await db.query("update public.registrations set status = 'cancelled' where id = $1", [pairs[0]]);
    await flush(tournament);
    const move = (days: number) =>
      db.query("update public.tournaments set starts_on = current_date + $2::int, ends_on = current_date + $2::int + 1 where id = $1", [
        tournament, days,
      ]);
    const day = (days: number) => one(`select (current_date + ${days})::text`);

    // Dos cambios antes de que salga el primero: solo cuenta el resultado.
    await move(15);
    await move(20);
    const moved = await flush(tournament);
    expect(kinds(moved)).toEqual(Array(14).fill("tournament_changed"));
    expect(moved[0].payload.tournament).toMatchObject({ starts_on: await day(20), club: "Sede de prueba" });
    expect(moved[0].payload.previous).toMatchObject({ starts_on: await day(10), ends_on: await day(11) });

    await move(25);
    await move(20);
    expect(await flush(tournament)).toEqual([]);

    await db.query("update public.tournaments set club_id = null where id = $1", [tournament]);
    const [venue] = await flush(tournament);
    expect(venue.payload.previous).toMatchObject({ club: "Sede de prueba", starts_on: await day(20) });

    await db.query("update public.tournaments set name = 'Otro nombre' where id = $1", [tournament]);
    expect(await flush(tournament)).toEqual([]);
  });

  it("un torneo ya terminado no avisa a nadie", async () => {
    const { tournament, pairs } = await prepare();
    await flush(tournament);
    await db.query(
      "update public.tournaments set starts_on = current_date - 5, ends_on = current_date - 4 where id = $1",
      [tournament],
    );
    await db.query("update public.registrations set status = 'cancelled' where id = $1", [pairs[0]]);
    await db.query("update public.tournaments set status = 'cancelled' where id = $1", [tournament]);
    expect(await flush(tournament)).toEqual([]);
  });

  it("cada llamada reserva un solo aviso, también con la tabla casi vacía", async () => {
    await db.query("truncate public.email_messages");
    await prepare();
    await checkDeferred();
    // Con una sola fila en las estadísticas, Postgres elige un plan que repetía la subconsulta.
    await db.query("create temp table waiting as select * from public.email_messages order by seq limit 3");
    await db.query("truncate public.email_messages");
    const add = (where: string) =>
      db.query(`insert into public.email_messages overriding system value select * from waiting ${where}`);
    await add("order by seq limit 1");
    await db.query("analyze public.email_messages");
    await add("order by seq offset 1");
    expect((await db.query("select * from public.claim_email()")).rowCount).toBe(1);
    expect(await count("select 1 from public.email_messages where status = 'sending'")).toBe(1);
  });

  it("la cola reserva, reintenta más tarde, abandona al sexto fallo y no envía lo caducado", async () => {
    await db.query("delete from public.email_messages");
    const { tournament, pairs } = await prepare();
    await checkDeferred();
    await db.query("delete from public.email_messages where registration_id <> $1", [pairs[0]]);
    const claim = async () => (await db.query("select * from public.claim_email()")).rows[0];
    const [one1, two] = [await claim(), await claim()];
    expect(one1).toMatchObject({ kind: "registration_confirmed", first_name: "Prueba" });
    expect(one1.email).toContain("@example.com");
    expect(two.id).not.toBe(one1.id);
    expect(await claim()).toBeUndefined();

    const finish = (id: string, result: string) => db.query("select public.finish_email($1, $2, 'x')", [id, result]);
    const state = (id: string) => one("select status from public.email_messages where id = $1", [id]);
    await finish(one1.id, "sent");
    expect(await state(one1.id)).toBe("sent");
    for (let attempt = 1; attempt <= 6; attempt++) {
      await finish(two.id, "retry");
      expect(await state(two.id)).toBe(attempt < 6 ? "pending" : "failed");
      expect(await claim()).toBeUndefined();
      await db.query("update public.email_messages set next_attempt_at = now() where id = $1", [two.id]);
      if (attempt < 6) expect((await claim()).id).toBe(two.id);
    }

    await db.query("savepoint s");
    await actAs(ADMIN);
    await db.query("select public.retry_emails($1)", [tournament]);
    await db.query("reset role");
    expect(await state(two.id)).toBe("pending");
    await db.query("update public.email_messages set expires_at = now() where id = $1", [two.id]);
    expect(await claim()).toBeUndefined();
    expect(await state(two.id)).toBe("skipped");
  });

  it("solo el servidor envía y solo la administración ve los avisos", async () => {
    const { tournament } = await prepare();
    await checkDeferred();
    await actAs(JUGADOR);
    expect(await count("select 1 from public.email_messages")).toBe(0);
    for (const [sql, message] of [
      ["select * from public.claim_email()", "permission denied"],
      ["select public.finish_email(gen_random_uuid(), 'sent')", "permission denied"],
      [`select public.retry_emails('${tournament}')`, "not_admin"],
      ["update public.email_messages set status = 'sent'", "permission denied"],
    ]) {
      await db.query("savepoint s");
      await expect(db.query(sql)).rejects.toThrow(message);
      await db.query("rollback to s");
    }
    await db.query("reset role");
    await actAs(ADMIN);
    expect(await count("select 1 from public.email_messages where tournament_id = $1", [tournament])).toBe(16);
  });
});

describe("límite de envíos", () => {
  const allow = (client: string, action = "registration") =>
    one<boolean>("select public.allow_request($1, $2, 2, 3)", [action, client]);
  const age = (interval: string) =>
    db.query("update private.request_attempts set attempted_at = attempted_at - $1::interval", [interval]);

  it("limita por hora y por día, sin mezclar conexiones ni formularios", async () => {
    expect([await allow("a"), await allow("a"), await allow("a")]).toEqual([true, true, false]);
    expect(await allow("b")).toBe(true);
    expect(await allow("a", "access")).toBe(true);
    await age("61 minutes");
    expect([await allow("a"), await allow("a")]).toEqual([true, false]);
    await age("23 hours");
    expect(await allow("a")).toBe(true);
    // Lo que tiene más de un día se borra.
    expect(await count("select 1 from private.request_attempts where attempted_at <= now() - interval '1 day'")).toBe(0);
  });

  it("solo lo usa el servidor", async () => {
    await actAs(ADMIN);
    await expect(allow("a")).rejects.toThrow("permission denied");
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
    "email_messages",
  ];

  it.each(privateTables)("una visita anónima no puede leer %s", async (table) => {
    await actAs(null);
    await expect(db.query(`select 1 from public.${table}`)).rejects.toThrow("permission denied");
  });

  const confirmedPairs = (tournament: string) =>
    count(
      `select 1 from public.registrations r join public.tournament_categories tc on tc.id = r.tournament_category_id
        where r.status = 'confirmed' and tc.tournament_id = $1`,
      [tournament],
    );

  it("una visita ve torneos publicados, plazas, cuadros y parejas, pero no borradores", async () => {
    const matches = await publishedMatches();
    expect(matches).toBeGreaterThan(0);
    const pairs = await confirmedPairs(ENERO);
    expect(pairs).toBeGreaterThan(await publishedPairs(ENERO));
    const visible = await count("select 1 from public.tournaments where status <> 'draft'");
    await actAs(null);
    expect(await count("select 1 from public.tournaments where status = 'draft'")).toBe(0);
    expect(await count("select 1 from public.tournaments")).toBe(visible);
    expect(await count("select 1 from public.tournament_availability($1)", [ENERO])).toBe(6);
    expect(await count("select 1 from public.visible_pairs($1)", [ENERO])).toBe(pairs);
    expect(await count("select 1 from public.matches")).toBe(matches);
  });

  it("si un torneo cierra su listado, solo se conocen las parejas de los cuadros publicados", async () => {
    await db.query("update public.tournaments set pairs_public = false where id = $1", [ENERO]);
    const pairs = await publishedPairs(ENERO);
    await actAs(null);
    expect(await count("select 1 from public.visible_pairs($1)", [ENERO])).toBe(pairs);
  });

  it("el historial de otro jugador se ve con cuenta, no de visita", async () => {
    const [one, two] = [await player(), await player()];
    await register(await category(PRIMAVERA), [one, two]);
    await register(await category(PRIMAVERA, "cuarta-masculina"), [one, await player()], { status: "cancelled" });
    await register(await category(VERANO), [one, two]);
    await actAs(JUGADOR);
    const { rows } = await db.query("select partner_id, tournament_id from public.player_entries($1)", [one]);
    expect(rows).toEqual([{ partner_id: two, tournament_id: PRIMAVERA }]);
    expect(await count("select 1 from public.pair_players($1) where player_id = $2", [PRIMAVERA, one])).toBe(1);
    // Ver el historial no abre la ficha.
    expect(await count("select 1 from public.player_private where player_id = $1", [one])).toBe(0);
    await actAs(null);
    for (const sql of ["select * from public.player_entries($1)", "select * from public.pair_players($1)"]) {
      await db.query("savepoint s");
      await expect(db.query(sql, [one])).rejects.toThrow("permission denied");
      await db.query("rollback to s");
    }
  });

  it("con los datos por revisar, la inscripción no se relaciona con el dueño del correo", async () => {
    const [owner, mate] = [await player(), await player()];
    const id = await register(await category(PRIMAVERA), [mate, owner]);
    await db.query(
      `insert into public.registration_submissions (registration_id, slot, submitted, needs_review)
       values ($1, 2, '{"display_name": "Nombre Escrito"}', true)`,
      [id],
    );
    const entries = (of: string) => db.query("select partner_id from public.player_entries($1)", [of]);
    await actAs(JUGADOR);
    expect((await entries(owner)).rows).toEqual([]);
    expect((await entries(mate)).rows).toEqual([{ partner_id: null }]);
    expect(await count("select 1 from public.pair_players($1) where registration_id = $2", [PRIMAVERA, id])).toBe(1);
    await actAs(ADMIN);
    expect((await entries(owner)).rows).toEqual([{ partner_id: mate }]);
  });

  it("un jugador ve lo suyo y su cuadro, nunca los datos personales ajenos", async () => {
    const matches = await publishedMatches();
    expect(matches).toBeGreaterThan(0);
    const own = await count(
      `select 1 from public.registration_players rp join public.player_private pp on pp.player_id = rp.player_id
        where pp.user_id = $1`,
      [JUGADOR],
    );
    expect(own).toBeGreaterThan(0);
    await actAs(JUGADOR);
    expect(await count("select 1 from public.player_private")).toBe(1);
    expect(await count("select 1 from public.registrations")).toBe(own);
    expect(await count("select 1 from public.registration_players")).toBe(2 * own);
    expect(await count("select 1 from public.payments")).toBe(0);
    expect(await count("select 1 from public.staff_members")).toBe(0);
    expect(await count("select 1 from public.matches")).toBe(matches);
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
    const all = await count("select 1 from public.tournaments");
    await actAs(ADMIN);
    expect(await count("select 1 from public.tournaments")).toBe(all);
    expect(await count("select 1 from public.player_private")).toBeGreaterThan(1);
    expect((await db.query("update public.tournaments set name = 'x'")).rowCount).toBe(all);
    await expect(db.query("update public.payments set status = 'refunded'")).rejects.toThrow("permission denied");
  });
});

describe("resultados en directo", () => {
  const sent = (tournament: string) =>
    count("select 1 from realtime.messages where topic = 'torneo:' || $1 and private and event = 'cambio'", [tournament]);

  it("avisa una vez por cada horario guardado, y no de otros cambios ni de borradores", async () => {
    const before = await sent(ENERO);
    await db.query("update public.tournaments set schedule_version = schedule_version + 1 where id = $1", [ENERO]);
    expect(await sent(ENERO)).toBe(before + 1);
    await db.query("update public.tournaments set description = 'Otra' where id = $1", [ENERO]);
    expect(await sent(ENERO)).toBe(before + 1);
    const draft = await sent(VERANO);
    await db.query("update public.tournaments set schedule_version = schedule_version + 1 where id = $1", [VERANO]);
    expect(await sent(VERANO)).toBe(draft);
  });

  it("avisa al publicar un cuadro y al anotar en él, pero no mientras es un borrador", async () => {
    const draw = await one(
      `insert into public.draws (tournament_category_id, random_seed, rules_snapshot) values ($1, 'directo', '{}') returning id`,
      [await category(PRIMAVERA)],
    );
    const before = await sent(PRIMAVERA);
    await db.query("update public.draws set version = version + 1 where id = $1", [draw]);
    expect(await sent(PRIMAVERA)).toBe(before);
    await db.query("update public.draws set status = 'published', published_at = now() where id = $1", [draw]);
    expect(await sent(PRIMAVERA)).toBe(before + 1);
    await db.query("update public.draws set version = version + 1 where id = $1", [draw]);
    expect(await sent(PRIMAVERA)).toBe(before + 2);
  });

  it("nadie puede enviar avisos desde fuera", async () => {
    for (const user of [null, ADMIN]) {
      await db.query("savepoint intento");
      await actAs(user);
      await expect(
        db.query(
          `insert into realtime.messages (topic, extension, event, payload, private)
           values ('torneo:' || $1, 'broadcast', 'cambio', '{}', true)`,
          [ENERO],
        ),
      ).rejects.toThrow(/row-level security|permission denied/);
      await db.query("rollback to savepoint intento");
    }
  });
});
