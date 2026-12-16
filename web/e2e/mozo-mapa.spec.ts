import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, mesasLibres, test, TOKEN_FALSO } from './base';
import {
  abrirMesa,
  abrirPanel,
  admin,
  anularCuenta,
  crearMozo,
  crearPlato,
  hayStack,
  login,
  mesaLibre,
} from './tiempo-real-apoyo';

/**
 * F-07 mapa de las 14 mesas.
 *  - Con la API simulada (ng serve y stack): estados, total, minutos con la hora del servidor, error, responsivo,
 *    claro y oscuro, axe. Con CAPTURAS=1 guarda las capturas del PR en docs/capturas/F-07.
 *  - Contra el stack: una mesa que abre ADMIN por REST cambia en el mapa del mozo sin recargar.
 */
const CARPETA = '../docs/capturas/F-07';
/** Hora del servidor fija: la tablet puede ir adelantada, los minutos no. */
const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

function mesasDelMediodia(): object[] {
  const mesas = mesasLibres() as Record<string, unknown>[];
  Object.assign(mesas[1]!, {
    estado: 'OCUPADA',
    cuentaId: 11,
    total: 42.5,
    abiertaEn: '2026-12-08T14:41:00Z',
  });
  Object.assign(mesas[4]!, {
    estado: 'PEDIDO_LISTO',
    cuentaId: 12,
    total: 87,
    abiertaEn: '2026-12-08T14:30:00Z',
    pedidosListos: 1,
  });
  Object.assign(mesas[8]!, {
    estado: 'OCUPADA',
    cuentaId: 13,
    total: 15,
    abiertaEn: '2026-12-08T14:58:00Z',
  });
  return mesas;
}

async function conMozo(page: Page): Promise<void> {
  await page.addInitScript((token) => {
    localStorage.setItem(
      'cl.sesion',
      JSON.stringify({
        token,
        usuarioId: 1,
        nombre: 'Diego',
        rol: 'MOZO',
        expiraEn: '2099-01-01T00:00:00Z',
      }),
    );
  }, TOKEN_FALSO);
  await page.route('**/api/v1/mesas', (ruta) =>
    ruta.fulfill({ json: mesasDelMediodia(), headers: { Date: HORA_SERVIDOR } }),
  );
}

async function capturar(page: Page, info: TestInfo, nombre: string): Promise<void> {
  await esperarAnimaciones(page);
  const imagen = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await info.attach(nombre, { body: imagen, contentType: 'image/png' });
  if (process.env['CAPTURAS']) {
    mkdirSync(CARPETA, { recursive: true });
    await page.screenshot({
      path: `${CARPETA}/${nombre}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
}

const tarjeta = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^Mesa ${n} `) });

test.describe('F-07 mapa de mesas con la API simulada', () => {
  test('14 mesas con estado, total del backend y minutos con la hora del servidor', async ({
    page,
  }) => {
    // La tablet va 2 h adelantada: los minutos siguen saliendo de la hora del servidor.
    await page.clock.setFixedTime(new Date('2026-12-08T17:00:00Z'));
    await conMozo(page);
    await page.goto('/mozo');

    await expect(page.getByRole('heading', { level: 1, name: 'Mesas' })).toBeVisible();
    await expect(page.locator('app-tarjeta-mesa')).toHaveCount(14);
    await expect(page.getByTestId('resumen-mesas')).toHaveText(
      '11 libres · 2 ocupadas · 1 con pedido listo',
    );
    await expect(tarjeta(page, 2)).toContainText('Ocupada');
    await expect(tarjeta(page, 2)).toContainText(/S\/\s?42\.50/);
    await expect(tarjeta(page, 2)).toContainText('19 min');
    await expect(tarjeta(page, 5)).toContainText('Pedido listo');
    await expect(tarjeta(page, 1)).toContainText('Libre');
  });

  test('tocar una mesa abre su pedido (1.er toque de 3)', async ({ page }) => {
    await conMozo(page);
    await page.goto('/mozo');

    await tarjeta(page, 4).click();

    await expect(page).toHaveURL('/mozo/mesa/4');
  });

  test('si la API falla muestra el motivo y "Reintentar" vuelve a pedir', async ({ page }) => {
    await conMozo(page);
    let fallar = true;
    await page.route('**/api/v1/mesas', (ruta) =>
      fallar
        ? ruta.fulfill({ status: 404, json: { code: 'RECURSO_NO_ENCONTRADO' } })
        : ruta.fallback(),
    );
    await page.goto('/mozo');

    await expect(page.getByRole('alert')).toBeVisible();
    fallar = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();

    await expect(page.locator('app-tarjeta-mesa')).toHaveCount(14);
  });

  test.describe('responsivo', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1024,
      'Basta un proyecto: fija el ancho a mano',
    );

    const COLUMNAS: Record<number, number> = {
      360: 2,
      390: 2,
      393: 2,
      430: 2,
      768: 4,
      1024: 4,
      // En xl (>= 1280 px) el mapa comparte fila con la cuadricula "Avisar a cocina" (8/4 columnas).
      1440: 4,
    };

    for (const [ancho, columnas] of Object.entries(COLUMNAS).map(([a, c]) => [Number(a), c])) {
      for (const esquema of ['light', 'dark'] as const) {
        const tema = esquema === 'light' ? 'claro' : 'oscuro';
        test(`${ancho} px ${tema}: ${columnas} columnas, sin desborde y axe`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ colorScheme: esquema });
          await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 900 : 844 });
          await conMozo(page);
          await page.goto('/mozo');
          await expect(page.locator('app-tarjeta-mesa')).toHaveCount(14);
          await esperarAnimaciones(page);

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          const xs = await page
            .locator('app-tarjeta-mesa')
            .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().x)));
          expect(new Set(xs).size).toBe(columnas);
          // Todo lo tocable >= 48 px (regla 11).
          const caja = await tarjeta(page, 1).boundingBox();
          expect(caja!.height).toBeGreaterThanOrEqual(48);
          await expectSinViolacionesGraves(page);
          await capturar(page, info, `mapa-${ancho}-${tema}`);
        });
      }
    }
  });
});

test.describe('F-07 mapa de mesas contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: mesas compartidas');

  test('ADMIN abre una mesa por REST y el mapa del mozo la muestra ocupada, sin recargar', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const plato = await crearPlato(request, sesionAdmin.token);
    const { contexto, pagina } = await abrirPanel(browser, sesionMozo, '/mozo');
    await expect(pagina.locator('app-tarjeta-mesa')).toHaveCount(14);
    let recargas = 0;
    pagina.on('load', () => recargas++);

    const mesa = await mesaLibre(request, sesionAdmin.token);
    await expect(tarjeta(pagina, mesa)).toContainText('Libre');
    const cuenta = await abrirMesa(request, sesionAdmin.token, mesa, plato);

    await expect(tarjeta(pagina, mesa)).toContainText('Ocupada');
    await expect(tarjeta(pagina, mesa)).toContainText(/S\/\s?15\.00/);
    await expect(tarjeta(pagina, mesa)).toContainText('0 min');

    await anularCuenta(request, sesionAdmin.token, cuenta);
    await expect(tarjeta(pagina, mesa)).toContainText('Libre');
    expect(recargas).toBe(0);
    await contexto.close();
  });
});
