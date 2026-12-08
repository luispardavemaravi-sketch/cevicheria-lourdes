import { expect, test } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';

test.describe('F-01 proyecto base', () => {
  test('la app carga en espanol, con la fuente local y sin pedir nada a internet', async ({
    page,
  }) => {
    const externas: string[] = [];
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
        externas.push(req.url());
      }
    });

    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Cevichería Lourdes' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect
      .poll(() => page.evaluate(() => document.fonts.check('16px "Inter Variable"')))
      .toBe(true);
    expect(externas).toEqual([]);
  });

  test('pasa axe (WCAG AA) en todos los dispositivos', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await expectSinViolacionesGraves(page);
  });

  test('con prefers-reduced-motion no hay animaciones largas', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const duracion = await page
      .locator('section')
      .first()
      .evaluate((el) => getComputedStyle(el).animationDuration);
    expect(duracion).toBe('0.001s');
  });
});
