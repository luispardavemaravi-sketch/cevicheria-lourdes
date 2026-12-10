import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import { admin, crearPlato, hayStack, login, mesaLibre } from './tiempo-real-apoyo';

/**
 * F-17 cierre y arqueo de caja (POST /cajas/{id}/cierre, HU-21, RN-11):
 * - Resumen previo de ventas por metodo (EFECTIVO / YAPE) y efectivo esperado del backend.
 * - Arqueo cuadrado y con diferencia (422 OBSERVACION_REQUERIDA -> observacion obligatoria).
 * - Manejo visual de 409 CUENTAS_ABIERTAS listando las cuentas pendientes + navegacion a cobrarlas.
 * - Responsivo claro/oscuro, prefers-reduced-motion y axe AA en todos los anchos.
 */
const CARPETA = '../docs/capturas/F-17';
const HORA_SERVIDOR = 'Tue, 10 Dec 2026 22:00:00 GMT';

function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const CAJA_ABIERTA = {
  id: 8,
  fecha: '2026-12-10',
  montoInicial: 50,
  estado: 'ABIERTA',
  ventasPorMetodo: { EFECTIVO: 120, YAPE: 45 },
  totalVentas: 165,
  efectivoEsperado: 170,
  abiertaPor: 1,
  abiertaEn: '2026-12-10T12:30:00Z',
};

const CUENTAS_PENDIENTES_409 = {
  code: 'CUENTAS_ABIERTAS',
  detail: 'Hay 2 cuenta(s) sin cobrar: cobralas o anulalas antes de cerrar la caja (RN-11)',
  totalCuentas: 2,
  cuentas: [
    {
      id: 31,
      tipo: 'MESA',
      mesa: 5,
      cliente: null,
      total: 42.5,
      creadaEn: '2026-12-10T19:40:00Z',
    },
    {
      id: 32,
      tipo: 'PARA_LLEVAR',
      mesa: null,
      cliente: 'Rosa',
      total: 25,
      creadaEn: '2026-12-10T20:10:00Z',
    },
  ],
};

function paginaVacia(): object {
  return { contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 };
}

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

async function capturar(page: Page, info: TestInfo, nombre: string): Promise<void> {
  if (!process.env['CAPTURAS']) {
    return;
  }
  mkdirSync(CARPETA, { recursive: true });
  await page.screenshot({ path: `${CARPETA}/${nombre}.png`, fullPage: true });
  void info;
}

async function prepararCaja(page: Page, request: APIRequestContext): Promise<number> {
  void request;
  await page.route('**/api/v1/cajas/actual', (r) =>
    r.fulfill({ json: CAJA_ABIERTA, headers: { Date: HORA_SERVIDOR } }),
  );
  await page.route('**/api/v1/cuentas?*', (r) =>
    r.fulfill({ json: paginaVacia(), headers: { Date: HORA_SERVIDOR } }),
  );
  return 8;
}

test.describe('F-17 cierre y arqueo de caja con API simulada', () => {
  test('cierra caja con arqueo exacto (Esperado) y muestra resumen post-cierre RN-11', async ({
    page,
    request,
  }) => {
    await conAdmin(page);
    await prepararCaja(page, request);
    let cerrada = false;
    await page.route('**/api/v1/cajas/actual', (r) =>
      cerrada
        ? r.fulfill({ status: 404, json: { code: 'CAJA_NO_ABIERTA' }, headers: { Date: HORA_SERVIDOR } })
        : r.fulfill({ json: CAJA_ABIERTA, headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/cajas/8/cierre', async (r) => {
      const body = r.request().postDataJSON() as { efectivoContado: number; observacion?: string };
      expect(body.efectivoContado).toBe(170);
      expect(body.observacion).toBeUndefined();
      cerrada = true;
      await r.fulfill({
        status: 200,
        json: {
          id: 8,
          fecha: '2026-12-10',
          estado: 'CERRADA',
          montoInicial: 50,
          ventasPorMetodo: { EFECTIVO: 120, YAPE: 45 },
          totalVentas: 165,
          efectivoEsperado: 170,
          efectivoContado: 170,
          diferencia: 0,
          observacion: null,
          abiertaPor: 1,
          cerradaPor: 1,
          cerradaEn: '2026-12-10T22:00:00Z',
        },
      });
    });

    await page.goto('/caja');
    await page.getByRole('button', { name: 'Cerrar caja' }).click();
    await expect(page.getByTestId('resumen-arqueo')).toContainText('170.00');
    await page.getByRole('button', { name: 'Esperado' }).click();
    await page.getByRole('button', { name: 'Confirmar cierre' }).click();

    await expect(page.getByTestId('confirmacion-cierre')).toContainText('Cuadra exacto');
    await page.getByRole('button', { name: 'Listo', exact: true }).click();

    await expect(page.getByTestId('resumen-caja-cerrada')).toContainText('Cerrada');
    await expect(page.getByTestId('resumen-caja-cerrada')).toContainText('RN-11');
  });

  test('diferencia != 0 pide observacion obligatoria (422 OBSERVACION_REQUERIDA) y cierra al escribirla', async ({
    page,
    request,
  }) => {
    await conAdmin(page);
    await prepararCaja(page, request);
    let cerrada = false;
    await page.route('**/api/v1/cajas/actual', (r) =>
      cerrada
        ? r.fulfill({ status: 404, json: { code: 'CAJA_NO_ABIERTA' }, headers: { Date: HORA_SERVIDOR } })
        : r.fulfill({ json: CAJA_ABIERTA, headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/cajas/8/cierre', async (r) => {
      const body = r.request().postDataJSON() as { efectivoContado: number; observacion?: string };
      if (!body.observacion) {
        await r.fulfill({ status: 422, json: { code: 'OBSERVACION_REQUERIDA' } });
        return;
      }
      cerrada = true;
      await r.fulfill({
        status: 200,
        json: {
          id: 8,
          fecha: '2026-12-10',
          estado: 'CERRADA',
          montoInicial: 50,
          ventasPorMetodo: { EFECTIVO: 120, YAPE: 45 },
          totalVentas: 165,
          efectivoEsperado: 170,
          efectivoContado: body.efectivoContado,
          diferencia: -5,
          observacion: body.observacion,
          abiertaPor: 1,
          cerradaPor: 1,
          cerradaEn: '2026-12-10T22:05:00Z',
        },
      });
    });

    await page.goto('/caja');
    await page.getByRole('button', { name: 'Cerrar caja' }).click();
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    await teclado.getByRole('button', { name: '1', exact: true }).click();
    await teclado.getByRole('button', { name: '6', exact: true }).click();
    await teclado.getByRole('button', { name: '5', exact: true }).click();

    await expect(page.getByTestId('aviso-diferencia')).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar cierre' }).click();
    await expect(page.getByTestId('error-cierre')).toContainText('Explica la diferencia');

    await page.getByLabel('Observación (obligatoria por diferencia)').fill('Faltaron monedas');
    await page.getByRole('button', { name: 'Confirmar cierre' }).click();

    await expect(page.getByTestId('confirmacion-cierre')).toContainText('Faltante');
    await expect(page.getByTestId('confirmacion-cierre')).toContainText('Faltaron monedas');
  });

  test('409 CUENTAS_ABIERTAS lista las cuentas pendientes y permite volver a cobrar', async ({
    page,
    request,
  }) => {
    await conAdmin(page);
    await prepararCaja(page, request);
    await page.route('**/api/v1/cajas/8/cierre', (r) =>
      r.fulfill({ status: 409, json: CUENTAS_PENDIENTES_409 }),
    );

    await page.goto('/caja');
    await page.getByRole('button', { name: 'Cerrar caja' }).click();
    await page.getByRole('button', { name: 'Esperado' }).click();
    await page.getByRole('button', { name: 'Confirmar cierre' }).click();

    const alerta = page.getByTestId('alerta-cuentas-abiertas');
    await expect(alerta).toContainText('2 cuentas pendientes');
    await expect(page.getByTestId('lista-cuentas-bloqueo')).toContainText('Mesa 5');
    await expect(page.getByTestId('lista-cuentas-bloqueo')).toContainText('Para llevar · Rosa');

    await page.getByRole('button', { name: 'Ir a cobrar cuentas' }).click();
    await expect(alerta).toBeHidden();
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-17', () => {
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
        test(`${ancho}x${alto} ${tema}: cierre, bloqueo 409 y arqueo sin desborde, >= 48 px y axe AA`, async ({
          page,
          request,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conAdmin(page, tema);
          await prepararCaja(page, request);
          let cerrada = false;
          await page.route('**/api/v1/cajas/actual', (r) =>
            cerrada
              ? r.fulfill({
                  status: 404,
                  json: { code: 'CAJA_NO_ABIERTA' },
                  headers: { Date: HORA_SERVIDOR },
                })
              : r.fulfill({ json: CAJA_ABIERTA, headers: { Date: HORA_SERVIDOR } }),
          );

          let intento = 0;
          await page.route('**/api/v1/cajas/8/cierre', async (r) => {
            intento++;
            if (intento === 1) {
              await r.fulfill({ status: 409, json: CUENTAS_PENDIENTES_409 });
              return;
            }
            cerrada = true;
            await r.fulfill({
              status: 200,
              json: {
                id: 8,
                fecha: '2026-12-10',
                estado: 'CERRADA',
                montoInicial: 50,
                ventasPorMetodo: { EFECTIVO: 120, YAPE: 45 },
                totalVentas: 165,
                efectivoEsperado: 170,
                efectivoContado: 165,
                diferencia: -5,
                observacion: 'Faltaron monedas',
                abiertaPor: 1,
                cerradaPor: 1,
                cerradaEn: '2026-12-10T22:05:00Z',
              },
            });
          });

          await page.goto('/caja');
          const btnCerrar = page.getByRole('button', { name: 'Cerrar caja' });
          expect((await btnCerrar.boundingBox())!.height).toBeGreaterThanOrEqual(48);
          await btnCerrar.click();

          await expect(page.getByTestId('resumen-arqueo')).toBeVisible();
          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024 || ancho === 1440) {
            await capturar(page, info, `caja-cierre-modal-${ancho}-${tema}`);
          }

          await page.getByRole('button', { name: 'Esperado' }).click();
          await page.getByRole('button', { name: 'Confirmar cierre' }).click();
          await expect(page.getByTestId('alerta-cuentas-abiertas')).toBeVisible();
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `caja-cierre-bloqueo-${ancho}-${tema}`);
          }

          await page.getByRole('button', { name: 'Limpiar' }).click();
          const teclado = page.getByRole('group', { name: 'Teclado numérico' });
          await teclado.getByRole('button', { name: '1', exact: true }).click();
          await teclado.getByRole('button', { name: '6', exact: true }).click();
          await teclado.getByRole('button', { name: '5', exact: true }).click();
          await page.getByLabel('Observación (obligatoria por diferencia)').fill('Faltaron monedas');
          await page.getByRole('button', { name: 'Confirmar cierre' }).click();

          await expect(page.getByTestId('confirmacion-cierre')).toBeVisible();
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `caja-cierre-arqueo-${ancho}-${tema}`);
          }
        });
      }
    }
  });
});

test.describe('F-17 cierre contra el stack real (409 CUENTAS_ABIERTAS y cobro para desbloquear)', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: datos compartidos');

  test('intentar cerrar con cuenta abierta muestra 409 CUENTAS_ABIERTAS real con Mesa pendiente', async ({
    page,
    request,
  }) => {
    // No cierra la caja del dia compartido en este test paralelo (F-24 ejecuta apertura -> cierre completo).
    // Aqui se valida el 409 CUENTAS_ABIERTAS real devuelto por PostgreSQL + API y se cobra la mesa creada.
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const platoId = await crearPlato(request, sesionAdmin.token);
    const mesa = await mesaLibre(request, sesionAdmin.token);

    const apertura = await request.post('/api/v1/cajas/apertura', {
      headers: autorizacion,
      data: { montoInicial: 50 },
    });
    expect([201, 409]).toContain(apertura.status());

    const pedido = await request.post('/api/v1/pedidos/mesa', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { mesa, items: [{ productoId: platoId, cantidad: 1 }] },
    });
    expect(pedido.status()).toBe(201);

    await page.addInitScript(
      (s) => localStorage.setItem('cl.sesion', JSON.stringify(s)),
      {
        token: sesionAdmin.token,
        usuarioId: sesionAdmin.usuarioId,
        nombre: sesionAdmin.nombre,
        rol: sesionAdmin.rol,
        expiraEn: sesionAdmin.expiraEn,
      },
    );
    await page.goto('/caja');
    await expect(page.getByTestId('estado-caja-abierta')).toBeVisible();

    await page.getByRole('button', { name: 'Cerrar caja' }).click();
    await page.getByRole('button', { name: 'Esperado' }).click();
    await page.getByRole('button', { name: 'Confirmar cierre' }).click();

    await expect(page.getByTestId('alerta-cuentas-abiertas')).toBeVisible();
    await expect(page.getByTestId('lista-cuentas-bloqueo')).toContainText(`Mesa ${mesa}`);

    // Ir a cobrar esa mesa para dejar el ambiente limpio.
    await page.getByRole('button', { name: 'Ir a cobrar cuentas' }).click();
    await page.getByRole('button', { name: `Cobrar · Mesa ${mesa}` }).click();
    await page.getByRole('button', { name: 'Yape' }).click();
    await page.getByRole('button', { name: 'Confirmar cobro' }).click();
    await expect(page.getByTestId('efecto-cobro')).toContainText(`Mesa ${mesa} liberada`);
  });
});
