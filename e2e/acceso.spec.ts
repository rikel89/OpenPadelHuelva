import { expect, test } from "@playwright/test";
import { createPassword, LOCAL_PASSWORD, sessionFile, signIn, unique } from "./helpers";

test("crear la contraseña, entrar, equivocarse y recuperarla", async ({ page, browser }) => {
  const email = `nueva.${unique()}@openpadel.test`;
  await createPassword(page, email, "primera-clave-1");
  await expect(page).toHaveURL(/\/mi$/);

  const other = await (await browser.newContext()).newPage();
  await signIn(other, email, "clave-equivocada-1");
  await expect(other.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  await expect(other.getByLabel("Correo electrónico")).toHaveValue(email);
  await signIn(other, email, "primera-clave-1");
  await expect(other).toHaveURL(/\/mi$/);

  const third = await (await browser.newContext()).newPage();
  await createPassword(third, email, "segunda-clave-2");
  await expect(third).toHaveURL(/\/mi$/);
  await third.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(third).toHaveURL("/");
  await signIn(third, email, "primera-clave-1");
  await expect(third.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  await signIn(third, email, "segunda-clave-2");
  await expect(third).toHaveURL(/\/mi$/);
});

test("quien va a una página del panel vuelve a ella al entrar", async ({ page }) => {
  await page.goto("/admin/jugadores");
  await expect(page).toHaveURL(/\/acceso\?next=/);
  await page.getByLabel("Correo electrónico").fill("admin@openpadel.test");
  await page.getByLabel("Contraseña", { exact: true }).fill(LOCAL_PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/jugadores$/);
});

test("sin sesión no se puede elegir contraseña y un enlace gastado pide otro", async ({ page }) => {
  await page.goto("/acceso/contrasena");
  await expect(page).toHaveURL(/\/acceso\/enlace/);
  await page.goto("/auth/confirm?next=&token_hash=no-vale");
  await page.getByRole("button", { name: "Crear mi contraseña" }).click();
  await expect(page.getByText("Ese enlace ha caducado o ya se ha usado. Pide uno nuevo.")).toBeVisible();
});

test.describe("quien organiza y no juega", () => {
  test.use({ storageState: sessionFile("admin") });

  test("los enlaces de acceso llevan al panel, no a una competición vacía", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Área de jugador" })).toHaveCount(0);
    await page.getByRole("banner").getByRole("link", { name: "Administración" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/torneos");
    await expect(page.locator('a[href="/mi"]')).toHaveCount(0);
    await page.goto("/mi");
    await expect(page).toHaveURL(/\/admin$/);
  });
});
