import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import { abrirPanel, admin, hayStack, login } from './tiempo-real-apoyo';

/**
 * F-15 pantalla de Caja: estado actual (GET /cajas/actual, B-03) y apertura con teclado numerico para
 * sencillo inicial (POST /cajas/apertura, HU-18).
 */
const CARPETA = '../docs/capturas/F-15';

async function conAdmin(page: Page, tema: 'claro' | 'oscuro' = 'claro'): Promise<void> {
  await page.addInitScript(
    ([token, t]) => {
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token,
          usuarioId: 1,
          nombre: 'Lourdes',
          rol: 'ADMIN',
          expiraEn: '2099-01-01T00:00:00Z',
        }),
      );
      localStorage.setItem('cl.tema', t);
    },
    [TOKEN_FALSO, tema] as const,
  );
}

function crearCaja(montoInicial: number) {
  return {
    id: 12,
    fecha: '2026-12-10',
    montoInicial,
    estado: 'ABIERTA',
    ventasPorMetodo: { EFECTIVO: 0, YAPE: 0 },
    totalVentas: 0,
    efectivoEsperado: montoInicial,
    abiertaPor: 1,
    abiertaEn: '2026-12-10T12:30:00Z',
  };
}

async function capturar(page: Page, info: TestInfo, nombre: string): Promise<void> {
  await esperarAnimaciones(page);
  const imagen = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await info.attach(nombre, { body: imagen, contentType: 'image/png' });
  if (process.env['CAPTURAS']) {
    mkdirSync(CARPETA, { recursive: true });
    await page.screenshot({ path: `${CARPETA}/${nombre}.png`, fullPage: true, animations: 'disabled' });
  }
}

test.describe('F-15 apertura y estado de caja con API simulada', () => {
  test('404 muestra apertura con teclado numerico (con decimales) -> POST /cajas/apertura -> estado abierta', async ({
    page,
  }) => {
    let actual: object | null = null;
    const aperturas: { montoInicial: number }[] = [];
    let liberar!: () => void;
    const pausa = new Promise<void>((res) => {
      liberar = res;
    });

    await conAdmin(page);
    await page.route('**/api/v1/cajas/actual', (r) =>
      actual
        ? r.fulfill({ json: actual })
        : r.fulfill({ status: 404, json: { code: 'CAJA_NO_ABIERTA' } }),
    );
    await page.route('**/api/v1/cajas/apertura', async (r) => {
      const cuerpo = r.request().postDataJSON() as { montoInicial: number };
      aperturas.push(cuerpo);
      await pausa;
      actual = crearCaja(cuerpo.montoInicial);
      await r.fulfill({ status: 201, json: actual });
    });

    await page.goto('/caja');
    await expect(page.getByTestId('apertura-caja')).toBeVisible();
    const abrirBtn = page.getByRole('button', { name: 'Abrir caja' });
    await expect(abrirBtn).toBeDisabled();

    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    await teclado.getByRole('button', { name: '5', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await teclado.getByRole('button', { name: 'Punto decimal' }).click();
    await teclado.getByRole('button', { name: '5', exact: true }).click();

    await expect(page.getByTestId('display-sencillo')).toContainText('50.5');
    await expect(abrirBtn).toBeEnabled();

    const peticion = page.waitForRequest('**/api/v1/cajas/apertura');
    await abrirBtn.click();
    await peticion;
    await expect(abrirBtn).toBeDisabled();
    liberar();

    const tarjeta = page.getByTestId('estado-caja-abierta');
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta).toContainText('Abierta');
    await expect(tarjeta).toContainText('50.50');
    expect(aperturas).toEqual([{ montoInicial: 50.5 }]);
  });

  test('maneja 409 CAJA_YA_CERRADA (RN-11) y 500 con Reintentar', async ({ page }) => {
    let fallo = true;
    await conAdmin(page);
    await page.route('**/api/v1/cajas/actual', (r) =>
      fallo
        ? r.fulfill({ status: 500, json: { code: 'ERROR_INTERNO' } })
        : r.fulfill({ status: 404, json: { code: 'CAJA_NO_ABIERTA' } }),
    );
    await page.route('**/api/v1/cajas/apertura', (r) =>
      r.fulfill({ status: 409, json: { code: 'CAJA_YA_CERRADA' } }),
    );

    await page.goto('/caja');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();

    fallo = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByTestId('apertura-caja')).toBeVisible();

    await page.getByRole('group', { name: 'Teclado numérico' }).getByRole('button', { name: '0', exact: true }).click();
    await page.getByRole('button', { name: 'Abrir caja' }).click();
    await expect(page.getByTestId('aviso-caja-cerrada')).toBeVisible();
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-15', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1024,
      'Un solo proyecto fija todos los anchos para evitar duplicar capturas',
    );

    for (const [ancho, alto] of [
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ] as const) {
      for (const tema of ['claro', 'oscuro'] as const) {
        test(`${ancho}x${alto} ${tema} apertura y abierta: sin desborde, objetivos >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conAdmin(page, tema);
          await page.route('**/api/v1/cajas/actual', (r) =>
            r.fulfill({ status: 404, json: { code: 'CAJA_NO_ABIERTA' } }),
          );

          await page.goto('/caja');
          await expect(page.getByTestId('apertura-caja')).toBeVisible();
          let desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          for (const b of await page
            .getByRole('group', { name: 'Teclado numérico' })
            .getByRole('button')
            .all()) {
            expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);
          }
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `caja-apertura-${ancho}-${tema}`);
          }

          await page.unroute('**/api/v1/cajas/actual');
          await page.route('**/api/v1/cajas/actual', (r) =>
            r.fulfill({
              json: {
                ...crearCaja(50),
                ventasPorMetodo: { EFECTIVO: 120, YAPE: 85 },
                totalVentas: 205,
                efectivoEsperado: 170,
              },
            }),
          );
          await page.getByRole('button', { name: 'Actualizar' }).click();
          await expect(page.getByTestId('estado-caja-abierta')).toBeVisible();
          desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024 || ancho === 1440) {
            await capturar(page, info, `caja-abierta-${ancho}-${tema}`);
          }
        });
      }
    }
  });
});

test.describe('F-15 caja contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto');

  test('ADMIN consulta GET /cajas/actual y abre la caja desde UI si aun no estaba abierta', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const headers = { Authorization: `Bearer ${sesionAdmin.token}` };
    const inicial = await request.get('/api/v1/cajas/actual', { headers });

    const caja = await abrirPanel(browser, sesionAdmin, '/caja');

    if (inicial.status() === 404) {
      await expect(caja.pagina.getByTestId('apertura-caja')).toBeVisible();
      const teclado = caja.pagina.getByRole('group', { name: 'Teclado numérico' });
      await teclado.getByRole('button', { name: '5', exact: true }).click();
      await teclado.getByRole('button', { name: '0', exact: true }).click();
      await caja.pagina.getByRole('button', { name: 'Abrir caja' }).click();
      await expect(caja.pagina.getByTestId('estado-caja-abierta')).toContainText('50.00');
    } else {
      expect(inicial.status()).toBe(200);
      const datos = (await inicial.json()) as { fecha: string };
      await expect(caja.pagina.getByTestId('estado-caja-abierta')).toContainText(datos.fecha);
      await expect(caja.pagina.getByTestId('estado-caja-abierta')).toContainText('Abierta');
    }

    await caja.contexto.close();
  });
});
