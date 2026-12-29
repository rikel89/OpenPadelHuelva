import { defineConfig, devices } from "@playwright/test";

/** Recorridos completos en navegador contra la base local. Necesitan `npm run db:start` y `npm run db:demo`. */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 3,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    actionTimeout: 10_000,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "acceso", testMatch: "sesiones.setup.ts" },
    { name: "ordenador", use: devices["Desktop Chrome"], dependencies: ["acceso"] },
    {
      name: "movil",
      use: devices["Pixel 7"],
      dependencies: ["acceso"],
      testMatch: ["acceso.spec.ts", "accesibilidad.spec.ts", "jugador.spec.ts"],
    },
  ],
  webServer: {
    command: "npm run build && npm start",
    url: "http://127.0.0.1:3000/acceso",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
