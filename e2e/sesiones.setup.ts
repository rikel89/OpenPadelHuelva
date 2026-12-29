import { expect, test as setup } from "@playwright/test";
import { ACCOUNTS, LOCAL_PASSWORD, sessionFile, signIn, sql } from "./helpers";

// Repetir las pruebas agotaría el límite de accesos e inscripciones por conexión.
setup.beforeAll(() => sql("delete from private.request_attempts"));

for (const [role, email] of Object.entries(ACCOUNTS)) {
  setup(`entrar como ${role}`, async ({ page }) => {
    await signIn(page, email, LOCAL_PASSWORD);
    await expect(page).toHaveURL(role === "admin" ? /\/admin$/ : /\/mi$/);
    await page.context().storageState({ path: sessionFile(role as keyof typeof ACCOUNTS) });
  });
}
