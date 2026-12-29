import { expect, test } from "@playwright/test";
import { expectAccessible, sessionFile } from "./helpers";

const DEMO = "open-de-invierno-demo";
const SCREENS = {
  publica: [
    "/",
    "/torneos",
    `/torneos/${DEMO}`,
    `/torneos/${DEMO}/parejas`,
    `/torneos/${DEMO}/cuadros?categoria=cuarta-masculina`,
    `/torneos/${DEMO}/horarios`,
    "/torneos/open-costa-de-la-luz-demo/inscripcion",
    "/acceso",
    "/acceso/enlace",
    "/privacidad",
    "/no-existe",
  ],
  jugador: ["/mi", "/acceso/contrasena", "/mi/historial", `/mi/torneos/${DEMO}`],
  admin: [
    "/admin",
    "/admin/torneos",
    "/admin/torneos/nuevo",
    `/admin/inscripciones?torneo=${DEMO}`,
    `/admin/cuadros?torneo=${DEMO}`,
    `/admin/cuadros?torneo=${DEMO}&categoria=cuarta-masculina`,
    `/admin/horarios?torneo=${DEMO}&categoria=tercera-masculina`,
    `/admin/horarios?torneo=${DEMO}&vista=dia`,
    "/admin/horarios/pistas",
    "/admin/jugadores",
    `/admin/avisos?torneo=${DEMO}`,
  ],
};

for (const [role, screens] of Object.entries(SCREENS)) {
  test.describe(`accesibilidad: ${role}`, () => {
    if (role !== "publica") test.use({ storageState: sessionFile(role as "admin" | "jugador") });
    for (const url of screens) {
      test(url, async ({ page, isMobile }) => {
        await page.goto(url);
        await expect(page.getByRole("status").filter({ hasText: "Cargando" })).toHaveCount(0);
        await expect(page.locator("h1")).toHaveCount(1);
        await expectAccessible(page);
        if (!isMobile) return;
        // Con el texto ampliado al 400 % en un ordenador queda este ancho: nada debe salirse de lado.
        await page.setViewportSize({ width: 320, height: 640 });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
          .toBeLessThanOrEqual(0);
      });
    }
  });
}

test("el menú de la portada se abre, se recorre y se cierra con Escape", async ({ page, isMobile }) => {
  test.skip(!isMobile, "En el ordenador el menú está siempre a la vista.");
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Abrir menú" });
  await toggle.click();
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});
