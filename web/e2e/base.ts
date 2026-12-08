import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/**
 * `test` de las e2e: marca el splash como visto antes de cargar la app, para que no tape la pantalla.
 * El splash tiene su propio spec (splash.spec.ts), que usa el `test` de Playwright sin esta marca.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => sessionStorage.setItem('cl.splash-visto', '1'));
    await use(page);
  },
});
