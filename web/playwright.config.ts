import { defineConfig, devices } from '@playwright/test';

/**
 * e2e (DoD del frontend): un proyecto por dispositivo real del local.
 * Sin E2E_BASE_URL levanta su propio `ng serve`; con E2E_BASE_URL (p. ej. http://localhost) prueba el stack
 * completo de docker compose (Nginx + API), que es lo que necesitan las HU con backend.
 *
 * El `ng serve` de las e2e es propio y congelado: puerto 4300 (no choca con el 4200 de desarrollo), sin watch,
 * sin live reload ni HMR, y nunca se reusa uno que ya corre. Con un servidor de desarrollo reusado, editar un
 * archivo durante la corrida recompilaba y recargaba las paginas a mitad de un test ("element(s) not found").
 */
const PUERTO_E2E = 4300;
/** Detiene la API del stack (docker stop): corre en su propio proyecto, despues de todos los demas. */
const CORTE = /tiempo-real-corte\.spec\.ts/;
/** Flujo completo del dia hasta cerrar la caja (RN-11): corre solo al final de DISPOSITIVOS y antes del corte. */
const GO_LIVE = /go-live-dia\.spec\.ts/;
const DISPOSITIVOS = ['mozo-celular', 'caja-tablet', 'cocina-pantalla'];
const baseURL = process.env['E2E_BASE_URL'] ?? `http://localhost:${PUERTO_E2E}`;
const enCI = !!process.env['CI'];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: enCI,
  retries: enCI ? 1 : 0,
  reporter: enCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mozo-celular',
      testIgnore: [CORTE, GO_LIVE],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'caja-tablet',
      testIgnore: [CORTE, GO_LIVE],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, hasTouch: true },
    },
    {
      name: 'cocina-pantalla',
      testIgnore: [CORTE, GO_LIVE],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } },
    },
    {
      // Cierra la caja del dia (RN-11): no debe ejecutarse en paralelo con pruebas que cobran o abren caja.
      name: 'go-live-dia',
      testMatch: GO_LIVE,
      dependencies: DISPOSITIVOS,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, hasTouch: true },
    },
    {
      // Con la API detenida cualquier otra prueba fallaria: va al final y sola.
      name: 'tiempo-real-corte',
      testMatch: CORTE,
      dependencies: ['go-live-dia'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: `npx ng serve --port ${PUERTO_E2E} --watch=false --live-reload=false --hmr=false`,
        // Listo cuando sirve la app y su configuracion de runtime (no basta con que el puerto abra).
        url: `${baseURL}/config.json`,
        reuseExistingServer: false,
        // Arranque en frio (cache de .angular vacia) en Windows y en CI.
        timeout: 180_000,
        stdout: 'ignore',
        stderr: 'pipe',
      },
});
