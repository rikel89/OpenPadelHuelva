import { expect, test, type Page } from "@playwright/test";
import { day, expectAccessible, mailTo, publishedTournament, sessionFile, sql, unique } from "./helpers";

test.use({ storageState: sessionFile("admin") });

const saved = (page: Page) => expect(page.getByText("Cambios guardados").filter({ visible: true }).first()).toBeVisible();
const section = (page: Page, id: string) => page.locator(`section[aria-labelledby=${id}]`);
const status = (page: Page) => page.locator("h1 + span");

test("crear un torneo, prepararlo y recorrer sus estados", async ({ page, browser }) => {
  const name = `Torneo ${unique()}`;
  await page.goto("/admin/torneos/nuevo");
  await page.locator("[name=name]").fill(name);
  await page.locator("[name=startsOn]").fill(day(31));
  await page.locator("[name=endsOn]").fill(day(30));
  await page.locator("[name=clubId]").selectOption("c0000000-0000-4000-8000-000000000001");
  await page.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.locator("[aria-invalid=true]").first()).toBeFocused();
  await page.locator("[name=endsOn]").fill(day(32));
  await page.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page).toHaveURL(/\/admin\/torneos\/[0-9a-f-]{36}/);
  const url = page.url();
  await expectAccessible(page);

  await test.step("datos, categorías, premios y patrocinadores", async () => {
    await page.locator("[name=opensAt]").fill(`${day(-1)}T10:00`);
    await page.locator("[name=closesAt]").fill(`${day(20)}T22:00`);
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await saved(page);

    const categories = section(page, "categorias");
    const row = categories.locator("li", { hasText: "Quinta masculina" });
    await row.getByRole("checkbox").first().check();
    const fields = row.locator("input:not([type=checkbox]):not([type=hidden])");
    await fields.nth(0).fill("8");
    await fields.nth(1).fill("35,50");
    await categories.getByRole("button", { name: "Guardar categorías" }).click();
    await expect(categories.getByText("Cambios guardados")).toBeVisible();

    const prizes = section(page, "premios");
    await prizes.getByRole("button", { name: "Añadir premio" }).click();
    await prizes.locator("input[name^=title]").last().fill("Trofeo de prueba");
    await prizes.getByRole("button", { name: "Guardar premios" }).click();
    await expect(prizes.getByText("Cambios guardados")).toBeVisible();
    await expectAccessible(page);
  });

  const visitor = await (await browser.newContext({ storageState: undefined })).newPage();
  const publicPath = (await page.getByRole("link", { name: "Vista previa" }).getAttribute("href"))!;
  await test.step("el borrador no se ve en la web y el publicado sí", async () => {
    await visitor.goto(publicPath);
    await expect(visitor.getByRole("heading", { name })).toHaveCount(0);
    await section(page, "estado").getByRole("button", { name: "Publicar" }).click();
    await expect(status(page)).toHaveText("Publicado");
    await visitor.goto(publicPath);
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(visitor.getByText("35,50 € por pareja")).toBeVisible();
    await expect(visitor.getByText("Trofeo de prueba")).toBeVisible();
  });

  await test.step("empezar, finalizar, archivar y recuperar", async () => {
    const change = async (label: string, result: string, confirm = false) => {
      await section(page, "estado").getByRole("button", { name: label }).click();
      if (confirm) await page.getByRole("button", { name: `Sí, ${label.toLowerCase()}` }).click();
      await expect(status(page)).toHaveText(result);
    };
    const listed = async (heading: string, count: number) => {
      await visitor.goto("/torneos");
      const past = visitor.locator("section[aria-labelledby=anteriores]");
      await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(heading === "anteriores" ? past.getByRole("link", { name }) : visitor.getByRole("link", { name })).toHaveCount(count);
    };
    await change("Empezar torneo", "En curso", true);
    await change("Finalizar torneo", "Finalizado", true);
    await listed("anteriores", 1);
    await change("Archivar", "Archivado");
    await listed("todos", 0);
    await change("Recuperar", "Finalizado");
  });

  await test.step("duplicar, cancelar, reactivar y eliminar", async () => {
    await page.goto(`${url}/duplicar`);
    await page.locator("[name=name]").fill(`${name} bis`);
    await page.locator("[name=startsOn]").fill(day(60));
    await page.locator("[name=endsOn]").fill(day(61));
    await page.getByRole("button", { name: "Crear borrador" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${name} bis`);
    const panel = section(page, "estado");
    await panel.getByRole("button", { name: "Publicar" }).click();
    await expect(status(page)).toHaveText("Publicado");
    await panel.getByRole("button", { name: "Cancelar torneo" }).click();
    await page.getByRole("button", { name: "Sí, cancelar torneo" }).click();
    await expect(status(page)).toHaveText("Cancelado");
    await panel.getByRole("button", { name: "Reactivar" }).click();
    await expect(status(page)).toHaveText("Publicado");
    await panel.getByRole("button", { name: "Volver a borrador" }).click();
    await expect(status(page)).toHaveText("Borrador");
    await panel.getByRole("button", { name: "Eliminar borrador" }).click();
    await page.getByRole("button", { name: "Sí, eliminar borrador" }).click();
    await expect(page).toHaveURL(/\/admin\/torneos$/);
  });
});

test("cobrar, anular y cancelar inscripciones, también con el teclado", async ({ page }) => {
  const { slug, key } = await publishedTournament({ pairs: 2 });
  await page.goto(`/admin/inscripciones?torneo=${slug}`);
  const row = page.locator("tbody tr", { hasText: "Pareja1" });
  await row.getByRole("button", { name: /^Cobrar/ }).focus();
  await page.keyboard.press("Enter");
  await expect(row.getByText("Pagada")).toBeVisible();
  await expect(row.getByRole("button", { name: /^Anular cobro/ })).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(row.getByRole("button", { name: "Sí, anular" })).toBeFocused();
  await row.getByRole("button", { name: "No" }).press("Enter");
  await expect(row.getByRole("button", { name: /^Anular cobro/ })).toBeFocused();
  await row.getByRole("button", { name: /^Anular cobro/ }).click();
  await row.getByRole("button", { name: "Sí, anular" }).click();
  await expect(row.getByRole("button", { name: /^Cobrar/ })).toBeVisible();

  await row.getByRole("button", { name: /^Cancelar/ }).click();
  await row.getByRole("button", { name: "Sí, cancelar" }).click();
  await expect(row.getByText("Cancelada", { exact: true }).first()).toBeVisible();
  await mailTo(`ana1.${key}@openpadel.test`, /cancelad/i);

  for (const list of ["inscritos", "cobros"]) {
    const response = await page.request.get(`/admin/inscripciones/exportar?torneo=${slug}&lista=${list}`);
    expect(response.headers()["content-type"]).toContain("spreadsheetml");
  }
});

test("sortear, poner horarios y anotar resultados que se ven en directo", async ({ page, browser }) => {
  test.slow();
  const { slug, key, category } = await publishedTournament({ pairs: 8 });
  const draw = `/admin/cuadros?torneo=${slug}`;
  const visitor = await (await browser.newContext({ storageState: undefined })).newPage();

  await test.step("el sorteo es un borrador hasta que se publica", async () => {
    await page.goto(draw);
    await page.getByRole("button", { name: "Sortear" }).click();
    await expect(page.getByRole("button", { name: "Publicar cuadro" })).toBeVisible();
    await visitor.goto(`/torneos/${slug}/cuadros`);
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Cuadros");
    await expect(visitor.getByText(/Pareja1/)).toHaveCount(0);
  });

  await test.step("los horarios que chocan no se guardan", async () => {
    await page.goto(`/admin/horarios?torneo=${slug}`);
    await page.locator("[name=matchMinutes]").fill("60");
    await page.getByRole("button", { name: "Guardar tiempos" }).click();
    const times = page.locator("input[type=time]");
    const courts = page.locator('select[name^="court."]');
    // Siete partidos del cuadro absoluto y tres de consolación.
    await expect(times).toHaveCount(10);
    const fill = async (time: (index: number) => string) => {
      for (let i = 0; i < 10; i++) {
        await times.nth(i).fill(time(i));
        await courts.nth(i).selectOption({ label: "Pista 1" });
      }
      await page.getByRole("button", { name: "Guardar horario" }).click();
    };
    await fill(() => "10:00");
    await expect(page.locator("input[type=time][aria-invalid=true]").first()).toBeVisible();
    await expectAccessible(page);
    await fill((index) => `${String(8 + index).padStart(2, "0")}:00`);
    await saved(page);
  });

  await test.step("publicar avisa a las parejas", async () => {
    await page.goto(draw);
    await page.getByRole("button", { name: "Publicar cuadro" }).click();
    await page.getByRole("button", { name: "Sí, publicar cuadro" }).click();
    await expect(page.locator("h2 + span")).toHaveText("Publicado");
    await mailTo(`ana1.${key}@openpadel.test`, /cuadro/i);
  });

  const score = async (sets: [string, string][]) => {
    for (const [index, [a, b]] of sets.entries()) {
      await page.locator(`[name="sets.${index}.a"]`).fill(a);
      await page.locator(`[name="sets.${index}.b"]`).fill(b);
    }
    await page.getByRole("button", { name: "Guardar resultado" }).click();
  };
  const open = async (label: RegExp) => {
    await page.goto(draw);
    await page.locator("a:visible", { hasText: label }).first().click();
    await expect(page.locator("#resultado")).toBeVisible();
  };

  await test.step("un marcador imposible se rechaza y el bueno llega en directo a la web", async () => {
    await visitor.goto(`/torneos/${slug}/cuadros`);
    await expect(visitor.getByText("En directo")).toBeVisible();
    const wins = visitor.locator("li:visible", { hasText: "(gana)" });
    await expect(wins).toHaveCount(0);
    await open(/Anotar$/);
    await score([["6", "5"], ["6", "2"]]);
    await expect(page.locator("#sets-error")).toBeVisible();
    await expectAccessible(page);
    await score([["6", "3"], ["6", "2"]]);
    await saved(page);
    await expect(wins.first()).toBeVisible();
  });

  await test.step("se juega hasta que no queda ningún partido", async () => {
    for (let played = 1; played < 10; played++) {
      await open(/Anotar$/);
      await score([["6", "3"], ["4", "6"], ["10", "8"]]);
      await saved(page);
    }
    await page.goto(draw);
    await expect(page.locator("a:visible", { hasText: /Corregir$/ })).toHaveCount(10);
    await expect(page.getByText("Pareja campeona:").first()).toBeAttached();
  });

  await test.step("corregir un cuarto pide confirmación antes de borrar lo posterior", async () => {
    const [quarter] = await sql<{ id: string }>(
      `select m.id from matches m join draws d on d.id = m.draw_id
        where d.tournament_category_id = $1 and m.bracket = 'main' and m.round = 1 and m.position = 1`,
      [category],
    );
    await page.goto(`${draw}&partido=${quarter.id}#resultado`);
    await score([["1", "6"], ["2", "6"], ["", ""]]);
    await expect(page.getByText("No se ha guardado nada todavía")).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Sí, guardar y borrar esos resultados" }).click();
    await saved(page);
    await page.goto(draw);
    // Se borran la semifinal y la final del absoluto, y la semifinal y la final de consolación.
    await expect(page.locator("a:visible", { hasText: /Corregir$/ })).toHaveCount(6);
  });

  const pdf = await visitor.request.get(`/torneos/${slug}/cuadros/pdf`);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
});

test("sustituir a un jugador avisa a quien entra", async ({ page }) => {
  const { slug, key } = await publishedTournament({ pairs: 1 });
  await page.goto(`/admin/inscripciones?torneo=${slug}`);
  await page.getByRole("link", { name: /^Sustituir a un jugador/ }).click();
  await page.locator("[name=out]").first().check();
  const substitute = { firstName: "Suplente", lastName: "Prueba", email: `suplente.${key}@openpadel.test`, phone: "600199199", birthDate: "1991-01-01" };
  for (const [field, value] of Object.entries(substitute)) await page.locator(`[name=${field}]`).fill(value);
  await page.locator("[name=agrees]").check();
  await expectAccessible(page);
  await page.getByRole("button", { name: /^Sustituir/ }).click();
  await expect(page.locator("tbody tr", { hasText: "Suplente Prueba" })).toBeVisible();
  await mailTo(substitute.email, /./);
});

test("sin sesión de administración no se entra ni se exporta", async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: undefined })).newPage();
  await page.goto("/admin/inscripciones");
  await expect(page).toHaveURL(/\/acceso/);
  const response = await page.request.get("/admin/inscripciones/exportar?torneo=open-de-invierno-demo&lista=inscritos");
  expect(response.headers()["content-type"]).toContain("text/html");
});
