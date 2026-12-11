import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, mesasLibres, test, TOKEN_FALSO } from './base';
import {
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
 * F-11 pedidos listos y marcar ENTREGADO (HU-16).
 *  - Con la API simulada: franja en vivo del mapa -> /mozo/listos, hora del servidor, PATCH MARCAR_ENTREGADO,
 *    estado vacio, error 409 PEDIDO_NO_LISTO, boton desde /mozo/cuenta/:id, prefers-reduced-motion y responsivo
 *    360-1440 px claro/oscuro con axe.
 *  - Contra el stack: cocina marca LISTO (mesa + para llevar) -> aparece en vivo en dos pantallas de mozo ->
 *    un mozo marca ENTREGADO y desaparece en las dos pantallas sin recargar.
 */
const CARPETA = '../docs/capturas/F-11';
const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const CUENTAS_LISTAS = [
  {
    id: 40,
    tipo: 'MESA',
    mesa: 5,
    estado: 'ABIERTA',
    total: 50,
    abiertaEn: '2026-12-08T14:35:00Z',
    pedidosListos: [{ id: 90, listoEn: '2026-12-08T14:52:00Z' }],
  },
  {
    id: 41,
    tipo: 'PARA_LLEVAR',
    cliente: 'Rosa',
    estado: 'PAGADA',
    total: 25,
    abiertaEn: '2026-12-08T14:40:00Z',
    pagadaEn: '2026-12-08T14:41:00Z',
    pedidosListos: [{ id: 91, listoEn: '2026-12-08T14:57:00Z' }],
  },
];

function pagina(contenido: object[]): object {
  return {
    contenido,
    pagina: 0,
    tamano: 100,
    totalElementos: contenido.length,
    totalPaginas: contenido.length > 0 ? 1 : 0,
  };
}

async function conMozo(page: Page, iniciales: object[] = CUENTAS_LISTAS): Promise<void> {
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
  const mesas = mesasLibres() as Record<string, unknown>[];
  Object.assign(mesas[4]!, {
    estado: 'PEDIDO_LISTO',
    cuentaId: 40,
    total: 50,
    abiertaEn: '2026-12-08T14:35:00Z',
    pedidosListos: 1,
  });
  await page.route('**/api/v1/mesas', (r) =>
    r.fulfill({ json: mesas, headers: { Date: HORA_SERVIDOR } }),
  );
  await page.route('**/api/v1/cuentas?*', (r) =>
    r.fulfill({ json: pagina(iniciales), headers: { Date: HORA_SERVIDOR } }),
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

test.describe('F-11 pedidos listos con la API simulada', () => {
  test('desde el mapa ve la franja y contador, entra a /mozo/listos y marca ENTREGADO hasta vaciar', async ({
    page,
  }) => {
    // La tablet va 2 h adelantada: los minutos siguen saliendo de la hora del servidor.
    await page.clock.setFixedTime(new Date('2026-12-08T17:00:00Z'));
    let actuales = [...CUENTAS_LISTAS];
    const entregados: { url: string; cuerpo: unknown }[] = [];
    await conMozo(page);
    await page.route('**/api/v1/cuentas?*', (r) =>
      r.fulfill({ json: pagina(actuales), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/pedidos/*/estado', async (r) => {
      const url = new URL(r.request().url()).pathname;
      const id = Number(url.split('/')[4]);
      entregados.push({ url, cuerpo: r.request().postDataJSON() });
      actuales = actuales.filter((c) => !c.pedidosListos.some((p) => p.id === id));
      await r.fulfill({ status: 200, json: { id, estado: 'ENTREGADO' } });
    });

    await page.goto('/mozo');
    await expect(page.getByTestId('contador-listos')).toHaveText('2');
    await expect(page.getByTestId('barra-pedidos-listos')).toContainText('Mesa 5');
    await expect(page.getByTestId('barra-pedidos-listos')).toContainText('Para llevar · Rosa');

    await page.getByRole('button', { name: /^Pedidos listos/ }).click();
    await expect(page).toHaveURL('/mozo/listos');
    const lista = page.getByTestId('lista-pedidos-listos');
    await expect(lista).toContainText('Mesa 5');
    await expect(lista).toContainText('Listo hace 8 min');
    await expect(lista).toContainText('Para llevar · Rosa');
    await expect(lista).toContainText('Listo hace 3 min');

    await page.getByRole('button', { name: 'Entregado · Mesa 5' }).click();
    await expect(page.getByText('Mesa 5: entregado')).toBeVisible();
    await expect(lista).not.toContainText('Mesa 5');
    await expect(page.getByTestId('resumen-listos')).toHaveText('1 pedido por llevar');

    await page.getByRole('button', { name: 'Entregado · Para llevar · Rosa' }).click();
    await expect(page.getByText('Para llevar · Rosa: entregado')).toBeVisible();
    await expect(page.getByText('No hay pedidos listos')).toBeVisible();
    await expect(page.getByTestId('resumen-listos')).toHaveText('Todo entregado');
    expect(entregados).toEqual([
      { url: '/api/v1/pedidos/90/estado', cuerpo: { accion: 'MARCAR_ENTREGADO' } },
      { url: '/api/v1/pedidos/91/estado', cuerpo: { accion: 'MARCAR_ENTREGADO' } },
    ]);
  });

  test('409 PEDIDO_NO_LISTO muestra mensaje en espanol y refresca la lista', async ({ page }) => {
    let actuales = [...CUENTAS_LISTAS];
    await conMozo(page);
    await page.route('**/api/v1/cuentas?*', (r) =>
      r.fulfill({ json: pagina(actuales), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/pedidos/90/estado', async (r) => {
      actuales = [CUENTAS_LISTAS[1]!];
      await r.fulfill({ status: 409, json: { code: 'PEDIDO_NO_LISTO' } });
    });

    await page.goto('/mozo/listos');
    await page.getByRole('button', { name: 'Entregado · Mesa 5' }).click();

    await expect(page.getByText('Ese pedido todavía no está listo')).toBeVisible();
    await expect(page.getByTestId('lista-pedidos-listos')).not.toContainText('Mesa 5');
  });

  test('desde /mozo/cuenta/:id marca ENTREGADO un pedido LISTO', async ({ page }) => {
    await conMozo(page);
    let estadoPedido = 'LISTO';
    await page.route('**/api/v1/cuentas/40', (r) =>
      r.fulfill({
        json: {
          id: 40,
          tipo: 'MESA',
          mesa: 5,
          estado: 'ABIERTA',
          total: 50,
          abiertaEn: '2026-12-08T14:35:00Z',
          pedidos: [
            {
              id: 90,
              estado: estadoPedido,
              creadoEn: '2026-12-08T14:35:00Z',
              subtotal: 50,
              items: [
                {
                  id: 100,
                  productoId: 2,
                  descripcion: 'Ceviche de pescado',
                  cantidad: 2,
                  precioUnitario: 25,
                  importe: 50,
                },
              ],
            },
          ],
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/pedidos/90/estado', async (r) => {
      estadoPedido = 'ENTREGADO';
      await r.fulfill({ status: 200, json: { id: 90, estado: 'ENTREGADO' } });
    });

    await page.goto('/mozo/cuenta/40');
    await page.getByRole('button', { name: /^Marcar entregado/ }).click();

    await expect(page.getByText('Pedido 1 marcado como entregado')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Marcar entregado/ })).toHaveCount(0);
    await expect(page.getByTestId('pedidos-cuenta')).toContainText('Entregado');
  });

  test('prefers-reduced-motion: el estado sigue visible sin pulso y pasa axe', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await conMozo(page);
    await page.goto('/mozo/listos');

    await expect(page.getByTestId('lista-pedidos-listos')).toContainText('Mesa 5');
    await expect(page.getByTestId('lista-pedidos-listos')).toContainText('Listo');
    await expectSinViolacionesGraves(page);
  });

  test.describe('responsivo', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1024,
      'Basta un proyecto: fija el ancho a mano',
    );

    for (const ancho of [360, 390, 393, 430, 768, 1024, 1440]) {
      for (const esquema of ['light', 'dark'] as const) {
        const tema = esquema === 'light' ? 'claro' : 'oscuro';
        test(`${ancho} px ${tema}: sin desborde, targets >= 48 px y axe`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ colorScheme: esquema });
          await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 900 : 844 });
          await conMozo(page);
          await page.goto('/mozo/listos');
          await expect(page.getByTestId('lista-pedidos-listos')).toBeVisible();

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          const caja = await page.getByRole('button', { name: 'Entregado · Mesa 5' }).boundingBox();
          expect(caja!.height).toBeGreaterThanOrEqual(48);
          await expectSinViolacionesGraves(page);
          await capturar(page, info, `listos-${ancho}-${tema}`);
        });
      }
    }
  });
});

test.describe('F-11 pedidos listos contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: datos compartidos');

  test('cocina marca LISTO (mesa y para llevar) -> aparece en vivo -> un mozo entrega y desaparece en las dos pantallas', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const sesionMozo1 = await crearMozo(request, sesionAdmin.token);
    const sesionMozo2 = await crearMozo(request, sesionAdmin.token);
    const platoId = await crearPlato(request, sesionAdmin.token);
    const mesa = await mesaLibre(request, sesionAdmin.token);
    const cliente = `E2E Listo ${Date.now().toString(36)}`.slice(0, 30);

    // Caja abierta para cobrar el para llevar (RN-03/RN-11); 409 CAJA_YA_ABIERTA tambien vale.
    const apertura = await request.post('/api/v1/cajas/apertura', {
      headers: autorizacion,
      data: { montoInicial: 50 },
    });
    expect([201, 409]).toContain(apertura.status());

    const mozo1 = await abrirPanel(browser, sesionMozo1, '/mozo/listos');
    const mozo2 = await abrirPanel(browser, sesionMozo2, '/mozo');
    let recargas1 = 0;
    let recargas2 = 0;
    mozo1.pagina.on('load', () => recargas1++);
    mozo2.pagina.on('load', () => recargas2++);

    // 1. Mesa: abrir y marcar LISTO.
    const rMesa = await request.post('/api/v1/pedidos/mesa', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { mesa, items: [{ productoId: platoId, cantidad: 1 }] },
    });
    expect(rMesa.status()).toBe(201);
    const mesaReg = (await rMesa.json()) as { cuentaId: number; pedido: { id: number } };

    const listoMesa = await request.patch(`/api/v1/pedidos/${mesaReg.pedido.id}/estado`, {
      headers: autorizacion,
      data: { accion: 'MARCAR_LISTO' },
    });
    expect(listoMesa.status()).toBe(200);

    // 2. Para llevar: registrar, cobrar (RN-03) y marcar LISTO.
    const rLlevar = await request.post('/api/v1/pedidos/para-llevar', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { cliente, items: [{ productoId: platoId, cantidad: 1 }] },
    });
    expect(rLlevar.status()).toBe(201);
    const llevarReg = (await rLlevar.json()) as { cuentaId: number; pedido: { id: number } };

    const cobro = await request.post(`/api/v1/cuentas/${llevarReg.cuentaId}/pagos`, {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { metodo: 'YAPE' },
    });
    expect(cobro.status()).toBe(201);

    const listoLlevar = await request.patch(`/api/v1/pedidos/${llevarReg.pedido.id}/estado`, {
      headers: autorizacion,
      data: { accion: 'MARCAR_LISTO' },
    });
    expect(listoLlevar.status()).toBe(200);

    // Ambos aparecen en vivo en las dos pantallas sin recargar.
    await expect(mozo1.pagina.getByTestId('lista-pedidos-listos')).toContainText(`Mesa ${mesa}`);
    await expect(mozo1.pagina.getByTestId('lista-pedidos-listos')).toContainText(
      `Para llevar · ${cliente}`,
    );
    await expect(mozo2.pagina.getByTestId('barra-pedidos-listos')).toContainText(`Mesa ${mesa}`);
    await expect(mozo2.pagina.getByTestId('barra-pedidos-listos')).toContainText(
      `Para llevar · ${cliente}`,
    );

    // Mozo 1 entrega la mesa -> desaparece en los dos mozos y la mesa vuelve a Ocupada.
    const btnEntregarMesa = mozo1.pagina.getByRole('button', {
      name: `Entregado · Mesa ${mesa}`,
      exact: true,
    });
    await btnEntregarMesa.click();
    await expect(btnEntregarMesa).toHaveCount(0);
    await expect(
      mozo2.pagina.getByRole('button', { name: `Entregado · Mesa ${mesa}`, exact: true }),
    ).toHaveCount(0);
    await expect(
      mozo2.pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) }),
    ).toContainText('Ocupada');

    // Mozo 2 entrega el para llevar desde la franja del mapa -> desaparece en ambos.
    await mozo2.pagina
      .getByRole('button', { name: `Entregado · Para llevar · ${cliente}` })
      .click();
    await expect(mozo1.pagina.getByText(`Para llevar · ${cliente}`)).toHaveCount(0);
    await expect(mozo2.pagina.getByText(`Para llevar · ${cliente}`)).toHaveCount(0);

    expect(recargas1).toBe(0);
    expect(recargas2).toBe(0);

    await anularCuenta(request, sesionAdmin.token, mesaReg.cuentaId);
    await mozo1.contexto.close();
    await mozo2.contexto.close();
  });
});
