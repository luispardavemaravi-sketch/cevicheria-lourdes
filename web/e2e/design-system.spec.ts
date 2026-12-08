import { expect, test } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';

/**
 * F-03: design system en el catalogo /ui. El catalogo solo existe en desarrollo (ng serve):
 * contra el build de produccion (E2E_BASE_URL) no hay nada que probar aqui.
 */
test.describe('F-03 design system', () => {
  test.skip(!!process.env['E2E_BASE_URL'], 'El catalogo /ui solo existe en desarrollo (ng serve)');

  test.beforeEach(async ({ page }) => {
    await page.goto('/ui');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Catálogo de componentes' }),
    ).toBeVisible();
  });

  test('pasa axe en tema claro y en tema cocina', async ({ page }) => {
    await expectSinViolacionesGraves(page);

    await page.getByRole('button', { name: 'Tema cocina' }).click();
    await expect(page.locator('main.tema-cocina')).toBeVisible();
    await expectSinViolacionesGraves(page);
  });

  test('todo lo tocable mide al menos 48 px de alto', async ({ page }) => {
    const bajos = await page.locator('main button:visible').evaluateAll((botones) =>
      botones
        .map((b) => ({
          texto: b.textContent?.trim() || b.getAttribute('aria-label'),
          alto: b.getBoundingClientRect().height,
        }))
        .filter((b) => b.alto < 48),
    );

    expect(bajos).toEqual([]);
  });

  test('al presionar un boton aparece la onda y un toast de exito que se anuncia', async ({
    page,
  }) => {
    const boton = page.getByRole('button', { name: 'Enviar pedido' });
    await boton.dispatchEvent('pointerdown', { clientX: 20, clientY: 20 });
    await expect(boton.locator('.onda')).toHaveCount(1);
    await expect(boton.locator('.onda')).toHaveCount(0);

    await boton.click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Pedido enviado a cocina' }),
    ).toBeVisible();
  });

  test('los errores se anuncian como alerta y un toast con Deshacer ejecuta la accion', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Error' }).click();
    await expect(page.getByRole('alert')).toContainText('No se pudo enviar el pedido');

    await page.getByRole('button', { name: 'Con deshacer' }).click();
    await page.getByRole('button', { name: 'Deshacer', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Se deshizo' })).toBeVisible();
  });

  test('el dialogo atrapa el foco, cierra con Esc y devuelve el foco al boton que lo abrio', async ({
    page,
  }) => {
    const abrir = page.getByRole('button', { name: 'Anular cuenta' });
    await abrir.click();

    const dialogo = page.getByRole('dialog', { name: 'Anular cuenta' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText('La mesa 4 quedará libre');
    await expectSinViolacionesGraves(page);

    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
    await expect(abrir).toBeFocused();
  });

  test('la hoja inferior queda pegada al borde de abajo en el celular', async ({ page }, info) => {
    await page.getByRole('button', { name: 'Abrir hoja inferior' }).click();
    const hoja = page.getByRole('dialog', { name: 'Sin acompañamientos' });
    await expect(hoja).toBeVisible();

    if (info.project.name === 'mozo-celular') {
      await esperarAnimaciones(page);
      const caja = await hoja.boundingBox();
      const alto = page.viewportSize()!.height;
      expect(Math.round(caja!.y + caja!.height)).toBe(alto);
    }

    await hoja.getByRole('button', { name: 'Listo' }).click();
    await expect(hoja).toBeHidden();
  });

  test('el teclado numerico arma el PIN y habilita Entrar con 4 cifras', async ({ page }) => {
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    const entrar = teclado.getByRole('button', { name: 'Entrar' });
    await expect(entrar).toBeDisabled();

    for (const d of ['1', '2', '3', '9']) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }
    await teclado.getByRole('button', { name: 'Borrar' }).click();
    await teclado.getByRole('button', { name: '4', exact: true }).click();

    await expect(page.getByTestId('pin')).toHaveText('1234');
    await expect(entrar).toBeEnabled();
  });

  test('con prefers-reduced-motion el pulso de "pedido listo" no se anima', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();

    const estilo = await page
      .getByText('Pedido listo', { exact: true })
      .evaluate(
        (el) =>
          getComputedStyle(el).animationIterationCount +
          ' ' +
          getComputedStyle(el).animationDuration,
      );

    expect(estilo).toBe('1 0.001s');
  });
});
