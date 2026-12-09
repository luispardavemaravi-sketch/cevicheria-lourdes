import { expect, test } from './base';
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

  test('pasa axe en tema claro y en tema oscuro', async ({ page }) => {
    await expectSinViolacionesGraves(page);

    // Automatico -> Claro -> Oscuro.
    const tema = page.getByRole('button', { name: /^Tema:/ });
    await tema.click();
    await expect(tema).toHaveAccessibleName('Tema: Claro');
    await tema.click();
    await expect(tema).toHaveAccessibleName('Tema: Oscuro');
    await expect(page.locator('html')).toHaveClass(/tema-oscuro/);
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
    // Se desvanece del todo: opacidad final 0 y el elemento se quita (no queda mancha).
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

  test('el PIN se muestra como 4 puntos, nunca los digitos, y habilita Entrar con 4', async ({
    page,
  }) => {
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    const entrar = teclado.getByRole('button', { name: 'Entrar' });
    const indicador = page.locator('app-indicador-pin');
    await expect(entrar).toBeDisabled();
    await expect(indicador.locator('[data-testid="puntos-pin"] > span')).toHaveCount(4);

    for (const d of ['1', '2', '3', '9']) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }
    await teclado.getByRole('button', { name: 'Borrar' }).click();
    await teclado.getByRole('button', { name: '4', exact: true }).click();

    await expect(indicador.locator('[data-lleno]')).toHaveCount(4);
    await expect(indicador).toHaveAttribute('aria-label', 'PIN: 4 de 4 dígitos');
    await expect(indicador).toHaveText('');
    await expect(page.getByText('1234', { exact: true })).toHaveCount(0);
    await expect(entrar).toBeEnabled();

    await entrar.click();
    await expect(page.getByRole('status').filter({ hasText: 'PIN correcto' })).toBeVisible();
    await expect(indicador.locator('[data-lleno]')).toHaveCount(0);
  });

  test('un PIN incorrecto sacude los puntos y avisa el error', async ({ page }) => {
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    for (const d of ['0', '0', '0', '0']) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }
    await teclado.getByRole('button', { name: 'Entrar' }).click();

    const indicador = page.locator('app-indicador-pin');
    await expect(indicador).toHaveAttribute('aria-label', 'PIN incorrecto, vuelve a intentarlo');
    await expect(page.getByRole('alert')).toContainText('PIN incorrecto');
  });

  test('el teclado ocupa el ancho hasta 400 px y queda centrado', async ({ page }) => {
    const teclado = await page.getByRole('group', { name: 'Teclado numérico' }).boundingBox();
    const contenedor = await page
      .locator('section', { has: page.getByRole('group', { name: 'Teclado numérico' }) })
      .boundingBox();

    expect(teclado!.width).toBeLessThanOrEqual(400);
    const izquierda = teclado!.x - contenedor!.x;
    const derecha = contenedor!.x + contenedor!.width - (teclado!.x + teclado!.width);
    expect(Math.abs(izquierda - derecha)).toBeLessThanOrEqual(1);
  });

  test('con un dialogo abierto los toasts se ven y se pueden cerrar encima del velo', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Abrir hoja inferior' }).click();
    const hoja = page.getByRole('dialog', { name: 'Sin acompañamientos' });
    await expect(hoja).toBeVisible();
    const velo = await hoja.evaluate((d) => getComputedStyle(d, '::backdrop').backgroundColor);
    expect(velo).toMatch(/0\.55\)$/);

    await hoja.getByRole('button', { name: 'Avisar a cocina' }).click();
    const toast = hoja.getByRole('status').filter({ hasText: 'Aviso enviado a cocina' });
    await expect(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Cerrar notificación' }).click();
    await expect(toast).toBeHidden();

    await page.keyboard.press('Escape');
    await expect(hoja).toBeHidden();
  });

  test('con prefers-reduced-motion el pulso de "pedido listo" no se anima', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();

    const estilo = await page
      .locator('[data-pulso]')
      .first()
      .evaluate(
        (el) =>
          getComputedStyle(el).animationIterationCount +
          ' ' +
          getComputedStyle(el).animationDuration,
      );

    expect(estilo).toBe('1 0.001s');
  });
});
