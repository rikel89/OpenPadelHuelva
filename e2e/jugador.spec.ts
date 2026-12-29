import { expect, test } from "@playwright/test";
import {
  createPassword, expectAccessible, fillPerson, mailTo, person, publishedTournament, sessionFile, unique,
} from "./helpers";

const CATEGORY = /5ª Masculina|Quinta masculina/;

test("una pareja se inscribe, recibe el correo, entra en su área y cierra la sesión", async ({ page }) => {
  const { name, slug } = await publishedTournament();
  const key = unique();
  const [ana, luis] = [person(key, "Ana"), person(key, "Luis")];

  await page.goto(`/torneos/${slug}`);
  await page.getByRole("link", { name: "Inscribir pareja" }).click();
  const submit = page.getByRole("button", { name: "Inscribir pareja" });

  await test.step("los errores se explican junto a cada campo", async () => {
    await submit.click();
    await expect(page.locator('[name="one.firstName"]')).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("[aria-invalid=true]").first()).toBeFocused();
    await expectAccessible(page);

    await page.getByRole("radio", { name: CATEGORY }).check();
    await fillPerson(page, "one", ana);
    await fillPerson(page, "two", { ...luis, email: ana.email, phone: "123" });
    await page.locator("[name=acceptTerms]").check();
    await page.locator("[name=partnerAgrees]").check();
    await submit.click();
    await expect(page.locator('[name="two.phone"]')).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/inscripcion$/);
  });

  await test.step("con menos de 14 años no se admite", async () => {
    await fillPerson(page, "two", { ...luis, birthDate: `${new Date().getFullYear() - 10}-01-01` });
    await submit.click();
    await expect(page.locator('[name="two.birthDate"]')).toHaveAttribute("aria-invalid", "true");
  });

  await test.step("confirmación en pantalla y por correo", async () => {
    await fillPerson(page, "two", luis);
    await submit.click();
    await expect(page).toHaveURL(/\/inscripcion\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Estáis dentro");
    await expectAccessible(page);
    for (const { email } of [ana, luis]) {
      expect((await mailTo(email, /Inscripción confirmada/)).Subject).toContain(name);
    }
  });

  await test.step("no se puede repetir en la misma categoría", async () => {
    await page.goto(`/torneos/${slug}/inscripcion`);
    await page.getByRole("radio", { name: CATEGORY }).check();
    await fillPerson(page, "one", ana);
    await fillPerson(page, "two", person(key, "Eva"));
    await page.locator("[name=acceptTerms]").check();
    await page.locator("[name=partnerAgrees]").check();
    await submit.click();
    await expect(page.getByText(/ya tiene una inscripción/).first()).toBeVisible();
    await expect(page).toHaveURL(/\/inscripcion$/);
  });

  await test.step("área del jugador", async () => {
    await createPassword(page, luis.email, "luis-juega-1");
    await expect(page).toHaveURL(/\/mi$/);
    await expect(page.getByRole("link", { name: "Página del torneo" })).toHaveAttribute("href", `/torneos/${slug}`);
    await page.goto(`/mi/torneos/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/mi$/);
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/mi");
    await expect(page).toHaveURL(/\/acceso/);
  });
});

test("un torneo completo no admite más parejas", async ({ page }) => {
  const { slug } = await publishedTournament({ pairs: 8 });
  await page.goto(`/torneos/${slug}`);
  await expect(page.getByText("Completa", { exact: true })).toBeVisible();
  await page.goto(`/torneos/${slug}/inscripcion`);
  await expect(page.getByText("No quedan plazas")).toBeVisible();
  await expect(page.getByRole("button", { name: "Inscribir pareja" })).toHaveCount(0);
});

test("la portada lleva a los torneos y a la inscripción", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ver todos los torneos" }).click();
  await expect(page).toHaveURL("/torneos");
  await page.getByRole("link", { name: /Open Costa de la Luz/ }).click();
  await page.getByRole("link", { name: "Inscribir pareja" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inscribe a tu pareja");
});

test("la primera pulsación del tabulador ofrece saltar al contenido", async ({ page, isMobile }) => {
  test.skip(isMobile, "En el móvil no hay tabulador.");
  await page.goto("/torneos");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeInViewport();
});

test.describe("con partido pendiente", () => {
  test.use({ storageState: sessionFile("jugador") });
  test("ve su próximo partido y llega a su cuadro", async ({ page }) => {
    await page.goto("/mi");
    await expect(page.getByRole("heading", { name: "Próximo partido" }).first()).toBeVisible();
    await page.getByRole("link", { name: "Ver el cuadro" }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cuadros");
  });
});
