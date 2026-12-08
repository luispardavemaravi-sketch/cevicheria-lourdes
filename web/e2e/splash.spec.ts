import { expect, test, type Page } from '@playwright/test';

/**
 * Splash de entrada (revision de F-03): solo en la primera carga de la sesion, maximo 1,8 s, saltable con un
 * toque y apagado con prefers-reduced-motion. Usa el `test` de Playwright sin la marca de base.ts.
 */
/** Anota cuando aparece el splash: con la maquina cargada puede irse antes de que el test lo consulte. */
async function vigilarSplash(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const ventana = window as unknown as { splashVisto?: boolean };
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="splash"]')) {
        ventana.splashVisto = true;
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

const splashSeVio = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window as unknown as { splashVisto?: boolean }).splashVisto === true);

test.describe('Splash de entrada', () => {
  test('aparece en la primera carga, se va solo en 1,8 s y no vuelve al recargar', async ({
    page,
  }) => {
    await vigilarSplash(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
    expect(await splashSeVio(page)).toBe(true);

    await expect(page.getByTestId('splash')).toHaveCount(0, { timeout: 2500 });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await splashSeVio(page)).toBe(false);
  });

  test('un toque lo salta al instante', async ({ page }) => {
    // El toque se da desde la pagina apenas aparece el splash (con la maquina cargada, el test podria
    // llegar tarde); se mide cuanto tarda en irse despues del toque.
    await page.addInitScript(() => {
      const ventana = window as unknown as { msHastaIrse?: number };
      let tocadoEn: number | null = null;
      new MutationObserver(() => {
        const splash = document.querySelector('[data-testid="splash"]');
        if (splash && tocadoEn === null) {
          tocadoEn = performance.now();
          splash.dispatchEvent(new Event('pointerdown'));
        } else if (!splash && tocadoEn !== null && ventana.msHastaIrse === undefined) {
          ventana.msHastaIrse = performance.now() - tocadoEn;
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/');

    await expect
      .poll(() => page.evaluate(() => (window as unknown as { msHastaIrse?: number }).msHastaIrse))
      .toBeLessThan(300);
  });

  test('con prefers-reduced-motion no aparece', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await vigilarSplash(page);
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await splashSeVio(page)).toBe(false);
  });
});
