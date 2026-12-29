import { test as setup } from "@playwright/test";
import { ACCOUNTS, enter, sessionFile, sql } from "./helpers";

// Repetir las pruebas agotaría el límite de accesos e inscripciones por conexión.
setup.beforeAll(() => sql("delete from private.request_attempts"));

for (const [role, email] of Object.entries(ACCOUNTS)) {
  setup(`entrar como ${role}`, async ({ page }) => {
    await enter(page, email);
    await page.context().storageState({ path: sessionFile(role as keyof typeof ACCOUNTS) });
  });
}
