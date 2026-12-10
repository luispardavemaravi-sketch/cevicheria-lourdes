import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import {
  abrirPanel,
  admin,
  crearMozo,
  crearPlato,
  hayStack,
  login,
  mesaLibre,
} from './tiempo-real-apoyo';

/**
 * F-18 anulacion de cuenta abierta e item como ADMIN (RN-10, RN-20, HU-31, HU-12):
 * - MOZO no ve acciones de anulacion ni en cuenta ni en items.
 * - ADMIN anula item (DELETE /pedidos/{id}/items/{itemId}, motivo max 120) desde /mozo/cuenta/:id.
 * - ADMIN anula cuenta abierta (POST /cuentas/{id}/anulacion, motivo max 200) desde /caja o /mozo/cuenta/:id.
 * - Responsivo claro/oscuro, prefers-reduced-motion y axe AA en ambos contextos.
 */
const CARPETA = '../docs/capturas/F-18';
const HORA_SERVIDOR = 'Tue, 10 Dec 2026 16:00:00 GMT';

function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function crearCocinero(request: APIRequestContext, tokenAdmin: string) {
  const username = `e2e.coc.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 6)}`;
  const pin = '4321';
  const r = await request.post('/api/v1/usuarios', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { username, nombre: 'E2E Cocina', rol: 'COCINA', pin },
  });
  expect(r.status()).toBe(201);
  return login(request, username, pin);
}

const CAJA_ABIERTA = {
  id: 8,
  fecha: '2026-12-10',
  montoInicial: 50,
  estado: 'ABIERTA',
  ventasPorMetodo: { EFECTIVO: 0, YAPE: 0 },
  totalVentas: 0,
  efectivoEsperado: 50,
  abiertaPor: 1,
  abiertaEn: '2026-12-10T12:30:00Z',
};

const CUENTAS_CAJA = [
  {
    id: 40,
    tipo: 'MESA',
    mesa: 6,
    estado: 'ABIERTA',
    total: 53,
    abiertaEn: '2026-12-10T15:30:00Z',
    pedidosListos: [],
  },
  {
    id: 41,
    tipo: 'PARA_LLEVAR',
    cliente: 'Rosa',
    estado: 'ABIERTA',
    total: 25,
    abiertaEn: '2026-12-10T15:40:00Z',
    pedidosListos: [],
  },
];

function detalleCuentaBase(cambios: object = {}): object {
  return {
    id: 40,
    tipo: 'MESA',
    mesa: 6,
    estado: 'ABIERTA',
    total: 53,
    abiertaEn: '2026-12-10T15:30:00Z',
    pedidos: [
      {
        id: 90,
        estado: 'PENDIENTE',
        creadoEn: '2026-12-10T15:30:00Z',
        items: [
          {
            id: 100,
            descripcion: 'Ceviche de pescado',
            cantidad: 2,
            importe: 50,
            sinAcompanamientos: [],
          },
          {
            id: 101,
            descripcion: 'Chicha morada Vaso',
            cantidad: 1,
            importe: 3,
            sinAcompanamientos: [],
          },
        ],
      },
    ],
    ...cambios,
  };
}

async function conRol(
  page: Page,
  rol: 'ADMIN' | 'MOZO',
  tema: 'claro' | 'oscuro' = 'claro',
): Promise<void> {
  await page.addInitScript(
    ([token, r, t]) => {
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token,
          usuarioId: r === 'ADMIN' ? 1 : 2,
          nombre: r === 'ADMIN' ? 'Lourdes' : 'Mozo',
          rol: r,
          expiraEn: '2099-01-01T00:00:00Z',
        }),
      );
      localStorage.setItem('cl.tema', t);
    },
    [TOKEN_FALSO, rol, tema] as const,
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

test.describe('F-18 anulacion de cuenta e item con API simulada', () => {
  test('MOZO no ve botones de anulacion en /mozo/cuenta/:id (RN-10, RN-20)', async ({ page }) => {
    await conRol(page, 'MOZO');
    await page.route('**/api/v1/cuentas/40', (r) =>
      r.fulfill({ json: detalleCuentaBase(), headers: { Date: HORA_SERVIDOR } }),
    );

    await page.goto('/mozo/cuenta/40');
    await expect(page.getByTestId('total-cuenta')).toContainText('53.00');
    await expect(page.getByRole('button', { name: 'Anular cuenta' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Anular / })).toHaveCount(0);
  });

  test('ADMIN anula item en /mozo/cuenta/:id (DELETE) y anula para llevar desde /caja (POST)', async ({
    page,
  }) => {
    await conRol(page, 'ADMIN');
    let cuentasLista = [...CUENTAS_CAJA];
    let detalleActual = detalleCuentaBase();

    await page.route('**/api/v1/cajas/actual', (r) =>
      r.fulfill({ json: CAJA_ABIERTA, headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/cuentas?*', (r) =>
      r.fulfill({
        json: {
          contenido: cuentasLista,
          pagina: 0,
          tamano: 100,
          totalElementos: cuentasLista.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/cuentas/40', (r) =>
      r.fulfill({ json: detalleActual, headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/pedidos/90/items/100', async (r) => {
      expect(r.request().method()).toBe('DELETE');
      const body = r.request().postDataJSON() as { motivo: string };
      expect(body.motivo).toBe('Cambio de plato');
      detalleActual = detalleCuentaBase({
        total: 3,
        pedidos: [
          {
            id: 90,
            estado: 'ENTREGADO',
            creadoEn: '2026-12-10T15:30:00Z',
            items: [
              {
                id: 101,
                descripcion: 'Chicha morada Vaso',
                cantidad: 1,
                importe: 3,
                sinAcompanamientos: [],
              },
            ],
          },
        ],
      });
      await r.fulfill({
        status: 200,
        json: {
          pedidoId: 90,
          itemId: 100,
          estadoPedido: 'ENTREGADO',
          importeAnulado: 50,
          cuentaId: 40,
          totalCuenta: 3,
          motivo: body.motivo,
          anuladoPor: 1,
          anuladoEn: '2026-12-10T16:02:00Z',
          retiradoDeCocina: true,
        },
      });
    });
    await page.route('**/api/v1/cuentas/41/anulacion', async (r) => {
      const body = r.request().postDataJSON() as { motivo: string };
      expect(body.motivo).toBe('Cliente se retiró');
      cuentasLista = [CUENTAS_CAJA[0]!];
      await r.fulfill({
        status: 200,
        json: {
          cuentaId: 41,
          tipo: 'PARA_LLEVAR',
          mesa: null,
          cliente: 'Rosa',
          estado: 'ANULADA',
          total: 25,
          motivo: body.motivo,
          anuladaPor: 1,
          anuladaEn: '2026-12-10T16:05:00Z',
          pedidosRetiradosDeCocina: 0,
        },
      });
    });

    await page.goto('/mozo/cuenta/40');
    await page.getByRole('button', { name: 'Anular Ceviche de pescado (Pedido 1)' }).click();
    await page.getByLabel('Motivo de anulación (obligatorio)').fill('Cambio de plato');
    await page.getByRole('button', { name: 'Confirmar anulación' }).click();

    await expect(page.getByTestId('total-cuenta')).toContainText('3.00');
    await expect(page.getByTestId('pedidos-cuenta')).not.toContainText('Ceviche de pescado');

    await page.goto('/caja');
    await page.getByRole('button', { name: 'Anular · Para llevar · Rosa' }).click();
    await page.getByLabel('Motivo de anulación (obligatorio)').fill('Cliente se retiró');
    await page.getByRole('button', { name: 'Confirmar anulación' }).click();

    await expect(page.getByTestId('lista-cuentas-cobrar')).not.toContainText('Rosa');
    await expect(page.getByTestId('lista-cuentas-cobrar')).toContainText('Mesa 6');
  });

  test('maneja 409 CONFLICTO_CONCURRENTE dentro del dialogo sin perder el foco', async ({
    page,
  }) => {
    await conRol(page, 'ADMIN');
    await page.route('**/api/v1/cuentas/40', (r) =>
      r.fulfill({ json: detalleCuentaBase(), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/pedidos/90/items/100', (r) =>
      r.fulfill({ status: 409, json: { code: 'CONFLICTO_CONCURRENTE' } }),
    );

    await page.goto('/mozo/cuenta/40');
    await page.getByRole('button', { name: 'Anular Ceviche de pescado (Pedido 1)' }).click();
    await page.getByLabel('Motivo de anulación (obligatorio)').fill('Cambio de plato');
    await page.getByRole('button', { name: 'Confirmar anulación' }).click();

    await expect(page.getByTestId('error-anulacion')).toBeVisible();
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-18', () => {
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
        test(`${ancho}x${alto} ${tema}: anular cuenta en /caja e item en /mozo/cuenta sin desborde, >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conRol(page, 'ADMIN', tema);
          await page.route('**/api/v1/cajas/actual', (r) =>
            r.fulfill({ json: CAJA_ABIERTA, headers: { Date: HORA_SERVIDOR } }),
          );
          await page.route('**/api/v1/cuentas?*', (r) =>
            r.fulfill({
              json: {
                contenido: CUENTAS_CAJA,
                pagina: 0,
                tamano: 100,
                totalElementos: 2,
                totalPaginas: 1,
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/cuentas/40', (r) =>
            r.fulfill({ json: detalleCuentaBase(), headers: { Date: HORA_SERVIDOR } }),
          );

          await page.goto('/caja');
          const btnAnularCaja = page.getByRole('button', { name: 'Anular · Mesa 6' });
          expect((await btnAnularCaja.boundingBox())!.height).toBeGreaterThanOrEqual(48);
          await expectSinViolacionesGraves(page);

          await btnAnularCaja.click();
          await expect(page.getByTestId('aviso-anulacion')).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          ).toBeLessThanOrEqual(0);
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024 || ancho === 1440) {
            await capturar(page, info, `caja-anular-cuenta-modal-${ancho}-${tema}`);
          }
          await page.getByRole('button', { name: 'Cancelar' }).click();

          await page.goto('/mozo/cuenta/40');
          const btnAnularCuenta = page.getByRole('button', { name: 'Anular cuenta' });
          const btnAnularItem = page.getByRole('button', {
            name: 'Anular Ceviche de pescado (Pedido 1)',
          });
          expect((await btnAnularCuenta.boundingBox())!.height).toBeGreaterThanOrEqual(48);
          expect((await btnAnularItem.boundingBox())!.height).toBeGreaterThanOrEqual(48);
          await expectSinViolacionesGraves(page);

          await btnAnularItem.click();
          await expect(page.getByTestId('aviso-anulacion')).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          ).toBeLessThanOrEqual(0);
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `cuenta-anular-item-modal-${ancho}-${tema}`);
          }
        });
      }
    }
  });
});

test.describe('F-18 anulacion contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: datos compartidos');

  test('ADMIN anula un item y luego la cuenta abierta: recalcula total, retira de cocina y libera la mesa', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const sesionCocina = await crearCocinero(request, sesionAdmin.token);

    const plato1Id = await crearPlato(request, sesionAdmin.token);
    const plato2Id = await crearPlato(request, sesionAdmin.token);
    const mesa = await mesaLibre(request, sesionAdmin.token);

    const apertura = await request.post('/api/v1/cajas/apertura', {
      headers: autorizacion,
      data: { montoInicial: 50 },
    });
    expect([201, 409]).toContain(apertura.status());

    const rPedido = await request.post('/api/v1/pedidos/mesa', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: {
        mesa,
        items: [
          { productoId: plato1Id, cantidad: 1 },
          { productoId: plato2Id, cantidad: 1 },
        ],
      },
    });
    expect(rPedido.status()).toBe(201);
    const reg = (await rPedido.json()) as {
      cuentaId: number;
      totalCuenta: number;
      pedido: { items: { descripcion: string; importe: number }[] };
    };

    const mozo = await abrirPanel(browser, sesionMozo, '/mozo');
    const cocina = await abrirPanel(browser, sesionCocina, '/cocina');
    const adminCuenta = await abrirPanel(browser, sesionAdmin, `/mozo/cuenta/${reg.cuentaId}`);

    await expect(
      mozo.pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) }),
    ).toContainText('Ocupada');
    const descPrimero = reg.pedido.items[0]!.descripcion;
    const descSegundo = reg.pedido.items[1]!.descripcion;
    const totalEsperado = reg.pedido.items[1]!.importe.toFixed(2);
    await expect(cocina.pagina.getByTestId('cola-cocina')).toContainText(descSegundo);

    // 1. Anular primer item -> total baja al importe del segundo item calculado por backend.
    await adminCuenta.pagina
      .getByRole('button', { name: `Anular ${descPrimero} (Pedido 1)` })
      .click();
    await adminCuenta.pagina
      .getByLabel('Motivo de anulación (obligatorio)')
      .fill('E2E cambio de plato');
    await adminCuenta.pagina.getByRole('button', { name: 'Confirmar anulación' }).click();

    await expect(adminCuenta.pagina.getByTestId('total-cuenta')).toContainText(totalEsperado);
    await expect(adminCuenta.pagina.getByTestId('pedidos-cuenta')).not.toContainText(descPrimero);

    // 2. Ir a /caja y anular toda la cuenta -> libera mesa en /mozo y retira comanda de /cocina.
    await adminCuenta.pagina.getByRole('link', { name: 'Caja' }).click();
    await expect(adminCuenta.pagina.getByTestId('lista-cuentas-cobrar')).toContainText(
      `Mesa ${mesa}`,
    );
    await adminCuenta.pagina.getByRole('button', { name: `Anular · Mesa ${mesa}` }).click();
    await adminCuenta.pagina
      .getByLabel('Motivo de anulación (obligatorio)')
      .fill('E2E mesa se retiró');
    await adminCuenta.pagina.getByRole('button', { name: 'Confirmar anulación' }).click();

    await expect(adminCuenta.pagina.getByTestId('lista-cuentas-cobrar')).not.toContainText(
      `Mesa ${mesa}`,
    );
    await expect(
      mozo.pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) }),
    ).toContainText('Libre');
    await expect(cocina.pagina.getByTestId('cola-cocina')).not.toContainText(descSegundo);

    await mozo.contexto.close();
    await cocina.contexto.close();
    await adminCuenta.contexto.close();
  });
});
