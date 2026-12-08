import { defineConfig, devices } from '@playwright/test';

/**
 * e2e (DoD del frontend): un proyecto por dispositivo real del local.
 * Sin E2E_BASE_URL levanta `ng serve`; con E2E_BASE_URL (p. ej. http://localhost) prueba el stack
 * completo de docker compose (Nginx + API), que es lo que necesitan las HU con backend.
 */
const baseURL = process.env['E2E_BASE_URL'] ?? 'http://localhost:4200';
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
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'caja-tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, hasTouch: true },
    },
    {
      name: 'cocina-pantalla',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } },
    },
  ],
  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : { command: 'npm start', url: baseURL, reuseExistingServer: !enCI, timeout: 120_000 },
});
