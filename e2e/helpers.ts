import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import pg from "pg";

const connectionString = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname)) {
  throw new Error("Estas pruebas crean datos: solo se pueden usar con una base de datos local.");
}
const MAILBOX = "http://127.0.0.1:54324/api/v1";

export const ACCOUNTS = { admin: "admin@openpadel.test", jugador: "jugador@openpadel.test" };
/** La de las cuentas de `supabase/seed.sql`. */
export const LOCAL_PASSWORD = "padel-local-2026";
export const sessionFile = (role: keyof typeof ACCOUNTS) => `test-results/.sesiones/${role}.json`;

/** Texto único, para que cada prueba tenga su torneo y sus jugadores. */
export const unique = () => randomUUID().slice(0, 8);

/** Día a partir de hoy, como 2027-01-31. */
export const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

type Mail = { ID: string; Subject: string; HTML: string; Text: string };

/** Espera al último correo de una persona cuyo asunto encaje, enviado a partir de `since`. */
export async function mailTo(email: string, subject: RegExp, since = 0): Promise<Mail> {
  let found: { ID: string } | undefined;
  await expect
    .poll(
      async () => {
        const response = await fetch(`${MAILBOX}/search?query=${encodeURIComponent(`to:${email}`)}`);
        const { messages } = (await response.json()) as { messages: { ID: string; Subject: string; Created: string }[] };
        found = messages.find((mail) => subject.test(mail.Subject) && Date.parse(mail.Created) >= since);
        return !!found;
      },
      { message: `correo «${subject.source}» a ${email}`, timeout: 15_000 },
    )
    .toBe(true);
  return (await fetch(`${MAILBOX}/message/${found!.ID}`)).json() as Promise<Mail>;
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/acceso");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

/** Pide el enlace, lo abre desde el buzón y elige la contraseña. Vale para la primera vez y para recuperarla. */
export async function createPassword(page: Page, email: string, password: string) {
  const since = Date.now() - 1000;
  await page.goto("/acceso");
  await page.getByRole("link", { name: "Crear contraseña" }).click();
  // Las dos páginas tienen un campo de correo: sin esperar se escribiría en la anterior.
  await expect(page).toHaveURL(/\/acceso\/enlace/);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText("Revisa tu correo")).toBeVisible();
  const mail = await mailTo(email, /contraseña/, since);
  const link = mail.HTML.match(/href="([^"]*auth\/confirm[^"]*)"/)![1].replace(/&amp;/g, "&");
  await page.goto(link);
  await page.getByRole("button", { name: "Crear mi contraseña" }).click();
  await expect(page).toHaveURL(/\/acceso\/contrasena/);
  await page.getByLabel("Contraseña nueva").fill(password);
  await page.getByLabel("Repite la contraseña").fill(password);
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByRole("heading", { name: "Contraseña guardada" })).toBeVisible();
  await page.getByRole("link", { name: "Continuar" }).click();
}

export async function sql<T extends pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const db = new pg.Client({ connectionString });
  await db.connect();
  try {
    return (await db.query<T>(text, params)).rows;
  } finally {
    await db.end();
  }
}

/** Torneo publicado con la 5ª masculina abierta y las parejas confirmadas que se pidan. */
export async function publishedTournament({ pairs = 0, capacity = 8 } = {}) {
  const key = unique();
  const name = `Torneo ${key}`;
  const slug = `torneo-${key}`;
  const [{ id, category }] = await sql<{ id: string; category: string }>(
    `with club as (
       insert into clubs (name, city) values ($1, 'Huelva') returning id
     ), courts as (
       insert into courts (club_id, name, sort_order) select id, 'Pista ' || n, n from club, generate_series(1, 2) n
     ), tournament as (
       insert into tournaments (name, slug, status, club_id, starts_on, ends_on, registration_opens_at, registration_closes_at)
       select $2, $3, 'published', id, $4, $5, now() - interval '1 day', now() + interval '20 days' from club returning id
     )
     insert into tournament_categories (tournament_id, category_id, capacity, price_cents)
     select tournament.id, categories.id, $6, 4000 from tournament, categories where slug = 'quinta-masculina'
     returning tournament_id as id, id as category`,
    [`Club ${key}`, name, slug, day(30), day(31), capacity],
  );
  for (let n = 1; n <= pairs; n++) {
    await sql(
      `with registration as (
         insert into registrations (tournament_category_id, status, price_cents, confirmed_at)
         values ($1, 'confirmed', 4000, now()) returning id
       ), people as (
         insert into players (display_name)
         select unnest(array['Ana Pareja' || $2, 'Eva Pareja' || $2]) returning id, display_name
       ), details as (
         insert into player_private (player_id, first_name, last_name, email, phone, birth_date)
         select id, split_part(display_name, ' ', 1), split_part(display_name, ' ', 2),
                lower(split_part(display_name, ' ', 1)) || $2 || '.' || $3 || '@openpadel.test', '+34600000000', '1990-01-01'
           from people
       )
       insert into registration_players (registration_id, tournament_category_id, player_id, slot)
       select registration.id, $1, people.id, row_number() over (order by display_name) from registration, people`,
      [category, String(n), key],
    );
  }
  return { id, category, name, slug, key };
}

export type Person = { firstName: string; lastName: string; email: string; phone: string; birthDate: string };
export const person = (key: string, firstName: string, changes: Partial<Person> = {}): Person => ({
  firstName,
  lastName: "Prueba",
  email: `${firstName.toLowerCase()}.${key}@openpadel.test`,
  phone: "600100200",
  birthDate: "1990-05-10",
  ...changes,
});

export async function fillPerson(page: Page, side: "one" | "two", data: Person) {
  for (const [field, value] of Object.entries(data)) await page.locator(`[name="${side}.${field}"]`).fill(value);
}

/** Incumplimientos de WCAG 2.2 AA que se pueden detectar solos en la pantalla actual. */
export async function expectAccessible(page: Page) {
  // Durante una animación los colores no son los definitivos.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(
    violations.map(({ id, help, nodes }) => `${id}: ${help} → ${nodes.map((node) => `${node.target} ${node.any[0]?.message ?? ""}`).slice(0, 4).join(" | ")}`),
  ).toEqual([]);
}
