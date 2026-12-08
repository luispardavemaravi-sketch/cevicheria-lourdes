import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test } from './base';

/**
 * F-03: el catalogo y la maqueta del login en anchos reales (celulares chicos y grandes, tablet, laptop,
 * pantalla de cocina), en tema claro y cocina. Cada caso adjunta su captura al reporte; con CAPTURAS=1 ademas
 * guarda las de celular, tablet y PC en docs/capturas/F-03 (las que van en el PR).
 *
 * Corre en un solo proyecto (fija el ancho a mano) y con pantalla tactil sin `isMobile`: Chromium dibuja en
 * blanco las capturas de pagina completa con `isMobile`.
 */
const ANCHOS = [360, 390, 430, 768, 1024, 1280, 1440, 1920] as const;
const PARA_EL_PR: readonly number[] = [390, 1024, 1440];
const CARPETA = '../docs/capturas/F-03';
/** Fondo de pagina del tema cocina (marino-950). */
const FONDO_COCINA = 'rgb(11, 18, 32)';

/** Mesas: 2 columnas en celular, 4 desde 640 px, 7 desde 1280 px. */
function columnasEsperadas(ancho: number): number {
  if (ancho >= 1280) return 7;
  if (ancho >= 640) return 4;
  return 2;
}

test.describe('F-03 responsivo', () => {
  test.skip(!!process.env['E2E_BASE_URL'], 'El catalogo /ui solo existe en desarrollo (ng serve)');
  // Solo en el proyecto caja-tablet (1024 px, tactil sin isMobile): fija el ancho a mano.
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Basta un proyecto');

  for (const ancho of ANCHOS) {
    test(`catalogo en ${ancho} px: sin desborde, mesas en ${columnasEsperadas(ancho)} columnas, claro y cocina`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.goto('/ui');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Catálogo de componentes' }),
      ).toBeVisible();
      await esperarAnimaciones(page);
      await expectSinDesborde(page);

      const columnas = await page
        .locator('app-tarjeta-mesa')
        .first()
        .locator('xpath=..')
        .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
      expect(columnas).toBe(columnasEsperadas(ancho));

      const teclado = await page.getByRole('group', { name: 'Teclado numérico' }).boundingBox();
      expect(teclado!.width).toBeLessThanOrEqual(400);

      await capturar(page, info, `catalogo-${ancho}-claro`, ancho);
      await activarCocina(page);
      await capturar(page, info, `catalogo-${ancho}-cocina`, ancho);
    });
  }

  for (const ancho of [390, 768, 1024, 1440, 1920]) {
    test(`login en ${ancho} px: ${ancho >= 1024 ? 'dividido' : 'apilado'}, axe en claro y cocina`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 900 : 844 });
      await page.goto('/ui/login');
      await expect(page.getByRole('heading', { level: 1, name: 'Bienvenido' })).toBeVisible();
      await esperarAnimaciones(page);
      await expectSinDesborde(page);

      const tarjetasDeVidrio = page.getByText('Funciona sin internet');
      if (ancho >= 1024) {
        await expect(tarjetasDeVidrio).toBeVisible();
      } else {
        await expect(tarjetasDeVidrio).toBeHidden();
      }
      await expectSinViolacionesGraves(page);
      await capturar(page, info, `login-${ancho}-claro`, ancho);

      await activarCocina(page);
      await expectSinViolacionesGraves(page);
      await capturar(page, info, `login-${ancho}-cocina`, ancho);
    });
  }

  test('login en 375x812: cabe sin scroll en claro y cocina, con Limpiar junto al 0', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/ui/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Bienvenido' })).toBeVisible();
    await esperarAnimaciones(page);
    await expectSinScroll(page);

    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    const limpiar = await teclado.getByRole('button', { name: 'Limpiar' }).boundingBox();
    const cero = await teclado.getByRole('button', { name: '0', exact: true }).boundingBox();
    const borrar = await teclado.getByRole('button', { name: 'Borrar' }).boundingBox();
    expect(Math.round(limpiar!.y)).toBe(Math.round(cero!.y));
    expect(Math.round(limpiar!.width)).toBe(Math.round(borrar!.width));
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeInViewport({ ratio: 1 });

    await activarCocina(page);
    await expectSinScroll(page);
  });

  test('login: el 4.o digito envia solo el PIN, sin tocar Entrar', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/ui/login');
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    for (const d of ['1', '2', '3', '4']) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }

    await expect(page.getByRole('status').filter({ hasText: 'PIN correcto' })).toBeVisible();

    await teclado.getByRole('button', { name: 'Limpiar' }).click();
    for (const d of ['0', '0', '0', '0']) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }
    await expect(page.getByRole('alert')).toContainText('PIN incorrecto');
    await expect(page.locator('app-indicador-pin [data-lleno]')).toHaveCount(0);
  });
});

async function expectSinScroll(page: Page): Promise<void> {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(sobra, 'el login cabe en la pantalla sin scroll').toBeLessThanOrEqual(0);
}

async function expectSinDesborde(page: Page): Promise<void> {
  const desborde = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(desborde, 'nada se sale por la derecha').toBeLessThanOrEqual(0);
}

/** El tema pinta toda la pagina, no solo los componentes: el fondo del body es el marino de cocina. */
async function activarCocina(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Tema cocina' }).click();
  await expect(page.locator('html')).toHaveClass(/tema-cocina/);
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe(FONDO_COCINA);
  await esperarAnimaciones(page);
}

async function capturar(page: Page, info: TestInfo, nombre: string, ancho: number): Promise<void> {
  const imagen = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await info.attach(nombre, { body: imagen, contentType: 'image/png' });
  if (process.env['CAPTURAS'] && PARA_EL_PR.includes(ancho)) {
    mkdirSync(CARPETA, { recursive: true });
    await page.screenshot({
      path: `${CARPETA}/${nombre}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
}
