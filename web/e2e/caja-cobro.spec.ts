import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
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
 * F-16 cobro de cuentas de mesa y para llevar (HU-19): listado de cuentas ABIERTAS, detalle, cobro en
 * EFECTIVO con vuelto calculado por backend y YAPE con nro. de operacion opcional, liberacion de mesa en
 * /topic/mesas y entrada de para llevar a cocina en /topic/cocina (RN-03).
 */
const CARPETA = '../docs/capturas/F-16';
const HORA_SERVIDOR = 'Tue, 10 Dec 2026 15:00:00 GMT';

function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const CAJA_BASE = {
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

const CUENTAS_BASE = [
  {
    id: 31,
    tipo: 'MESA',
    mesa: 5,
    estado: 'ABIERTA',
    total: 42.5,
    abiertaEn: '2026-12-10T14:40:00Z',
    pedidosListos: [],
  },
  {
    id: 32,
    tipo: 'PARA_LLEVAR',
    cliente: 'Rosa',
    estado: 'ABIERTA',
    total: 25,
    abiertaEn: '2026-12-10T14:50:00Z',
    pedidosListos: [],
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

function detalleDe(id: number): object {
  const base = CUENTAS_BASE.find((c) => c.id === id) ?? CUENTAS_BASE[0]!;
  return {
    ...base,
    pedidos: [
      {
        id: 200 + id,
        estado: 'LISTO',
        creadoEn: base.abiertaEn,
        items: [
          {
            id: 1,
            descripcion: 'Ceviche mixto',
            cantidad: 1,
            importe: base.total,
            sinAcompanamientos: [],
          },
        ],
      },
    ],
  };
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
  await esperarAnimaciones(page);
  const imagen = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await info.attach(nombre, { body: imagen, contentType: 'image/png' });
  if (process.env['CAPTURAS']) {
    mkdirSync(CARPETA, { recursive: true });
    await page.screenshot({ path: `${CARPETA}/${nombre}.png`, fullPage: true, animations: 'disabled' });
  }
}

async function crearCocinero(request: APIRequestContext, tokenAdmin: string) {
  const sufix = Date.now().toString(36).slice(-5);
  const username = `coc.${sufix}`;
  const r = await request.post('/api/v1/usuarios', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { username, pin: '4321', nombre: 'Julio Cobro', rol: 'COCINA' },
  });
  expect(r.status()).toBe(201);
  return login(request, username, '4321');
}

test.describe('F-16 cobro de cuentas con API simulada', () => {
  test('cobra cuenta de mesa en EFECTIVO (vuelto del backend e Idempotency-Key) y para llevar por YAPE', async ({
    page,
  }) => {
    let caja = { ...CAJA_BASE };
    let abiertas = [...CUENTAS_BASE];
    const cabeceras: string[] = [];

    await conAdmin(page);
    await page.route('**/api/v1/cajas/actual', (r) =>
      r.fulfill({ json: caja, headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/cuentas?*', (r) =>
      r.fulfill({ json: pagina(abiertas), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/cuentas/*', (r) => {
      const id = Number(/\/cuentas\/(\d+)$/.exec(r.request().url())?.[1]);
      return r.fulfill({ json: detalleDe(id), headers: { Date: HORA_SERVIDOR } });
    });
    await page.route('**/api/v1/cuentas/*/pagos', async (r) => {
      const id = Number(/\/cuentas\/(\d+)\/pagos/.exec(r.request().url())?.[1]);
      const clave = r.request().headers()['idempotency-key'] ?? '';
      cabeceras.push(clave);
      const body = r.request().postDataJSON() as {
        metodo: 'EFECTIVO' | 'YAPE';
        recibido?: number;
        nroOperacion?: string;
      };
      abiertas = abiertas.filter((c) => c.id !== id);
      if (id === 31) {
        caja = {
          ...caja,
          ventasPorMetodo: { EFECTIVO: 42.5, YAPE: 0 },
          totalVentas: 42.5,
          efectivoEsperado: 92.5,
        };
        await r.fulfill({
          status: 201,
          json: {
            pagoId: 10,
            cuentaId: 31,
            mesa: 5,
            metodo: 'EFECTIVO',
            total: 42.5,
            recibido: body.recibido,
            vuelto: 7.5,
          },
        });
      } else {
        caja = {
          ...caja,
          ventasPorMetodo: { EFECTIVO: 42.5, YAPE: 25 },
          totalVentas: 67.5,
          efectivoEsperado: 92.5,
        };
        await r.fulfill({
          status: 201,
          json: {
            pagoId: 11,
            cuentaId: 32,
            cliente: 'Rosa',
            metodo: 'YAPE',
            total: 25,
            nroOperacion: body.nroOperacion,
          },
        });
      }
    });

    await page.goto('/caja');
    await expect(page.getByTestId('lista-cuentas-cobrar')).toContainText('Mesa 5');
    await expect(page.getByTestId('lista-cuentas-cobrar')).toContainText('Para llevar · Rosa');

    // 1. Cobrar Mesa 5 en EFECTIVO con S/ 50.00 -> vuelto S/ 7.50.
    await page.getByRole('button', { name: 'Cobrar · Mesa 5' }).click();
    await expect(page.getByTestId('detalle-cobro')).toContainText('Ceviche mixto');
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    await teclado.getByRole('button', { name: '5', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar cobro' }).click();

    await expect(page.getByTestId('vuelto-cobro')).toContainText('7.50');
    await expect(page.getByTestId('efecto-cobro')).toContainText('Mesa 5 liberada');
    await page.getByRole('button', { name: 'Listo', exact: true }).click();

    await expect(page.getByTestId('estado-caja-abierta')).toContainText('92.50');

    // 2. Cobrar Para llevar · Rosa por YAPE con nro. de operacion.
    await page.getByRole('button', { name: 'Cobrar · Para llevar · Rosa' }).click();
    await page.getByRole('button', { name: 'Yape' }).click();
    await page.getByLabel('Nro. de operación (opcional)').fill('987654');
    await page.getByRole('button', { name: 'Confirmar cobro' }).click();

    await expect(page.getByTestId('confirmacion-cobro')).toContainText('987654');
    await expect(page.getByTestId('efecto-cobro')).toContainText('enviado a cocina');
    await page.getByRole('button', { name: 'Listo', exact: true }).click();

    await expect(page.getByText('No hay cuentas por cobrar')).toBeVisible();
    expect(cabeceras).toHaveLength(2);
    expect(cabeceras.every((k) => k.length >= 32)).toBe(true);
  });

  test('maneja 422 EFECTIVO_INSUFICIENTE y 409 CUENTA_PAGADA dentro del dialogo', async ({
    page,
  }) => {
    await conAdmin(page);
    await page.route('**/api/v1/cajas/actual', (r) =>
      r.fulfill({ json: CAJA_BASE, headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/cuentas?*', (r) =>
      r.fulfill({ json: pagina([CUENTAS_BASE[0]!]), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/cuentas/31', (r) =>
      r.fulfill({ json: detalleDe(31), headers: { Date: HORA_SERVIDOR } }),
    );
    let intento = 0;
    await page.route('**/api/v1/cuentas/31/pagos', (r) => {
      intento++;
      return intento === 1
        ? r.fulfill({ status: 422, json: { code: 'EFECTIVO_INSUFICIENTE' } })
        : r.fulfill({ status: 409, json: { code: 'CUENTA_PAGADA' } });
    });

    await page.goto('/caja');
    await page.getByRole('button', { name: 'Cobrar · Mesa 5' }).click();
    await page.getByRole('group', { name: 'Teclado numérico' }).getByRole('button', { name: '1', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar cobro' }).click();
    await expect(page.getByTestId('error-cobro')).toContainText('no alcanza para el total');

    await page.getByRole('button', { name: 'Exacto' }).click();
    await page.getByRole('button', { name: 'Confirmar cobro' }).click();
    await expect(page.getByTestId('error-cobro')).toContainText('ya está pagada');
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-16', () => {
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
        test(`${ancho}x${alto} ${tema}: lista y dialogo cobro sin desborde, >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conAdmin(page, tema);
          await page.route('**/api/v1/cajas/actual', (r) =>
            r.fulfill({ json: CAJA_BASE, headers: { Date: HORA_SERVIDOR } }),
          );
          await page.route('**/api/v1/cuentas?*', (r) =>
            r.fulfill({ json: pagina(CUENTAS_BASE), headers: { Date: HORA_SERVIDOR } }),
          );
          await page.route('**/api/v1/cuentas/31', (r) =>
            r.fulfill({ json: detalleDe(31), headers: { Date: HORA_SERVIDOR } }),
          );
          await page.route('**/api/v1/cuentas/31/pagos', (r) =>
            r.fulfill({
              status: 201,
              json: {
                pagoId: 1,
                cuentaId: 31,
                mesa: 5,
                metodo: 'EFECTIVO',
                total: 42.5,
                recibido: 50,
                vuelto: 7.5,
              },
            }),
          );

          await page.goto('/caja');
          await expect(page.getByTestId('lista-cuentas-cobrar')).toBeVisible();
          const btnCobrar = page.getByRole('button', { name: 'Cobrar · Mesa 5' });
          expect((await btnCobrar.boundingBox())!.height).toBeGreaterThanOrEqual(48);
          await expectSinViolacionesGraves(page);

          await btnCobrar.click();
          await expect(page.getByTestId('detalle-cobro')).toBeVisible();
          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024 || ancho === 1440) {
            await capturar(page, info, `caja-cobro-modal-${ancho}-${tema}`);
          }

          await page.getByRole('button', { name: 'Exacto' }).click();
          await page.getByRole('button', { name: 'Confirmar cobro' }).click();
          await expect(page.getByTestId('confirmacion-cobro')).toBeVisible();
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `caja-cobro-vuelto-${ancho}-${tema}`);
          }
        });
      }
    }
  });
});

test.describe('F-16 cobro contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: datos compartidos');

  test('cobro EFECTIVO de mesa libera la mesa en vivo (mozo) y cobro YAPE de para llevar envia comanda en vivo (cocina)', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const sesionCocina = await crearCocinero(request, sesionAdmin.token);
    const platoId = await crearPlato(request, sesionAdmin.token);
    const mesa = await mesaLibre(request, sesionAdmin.token);
    const cliente = `E2E Cobro ${Date.now().toString(36)}`.slice(0, 28);

    const apertura = await request.post('/api/v1/cajas/apertura', {
      headers: autorizacion,
      data: { montoInicial: 50 },
    });
    expect([201, 409]).toContain(apertura.status());

    // Registrar cuenta de mesa + pedido para llevar ANTES o mientras Caja esta abierta.
    const rMesa = await request.post('/api/v1/pedidos/mesa', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { mesa, items: [{ productoId: platoId, cantidad: 1 }] },
    });
    expect(rMesa.status()).toBe(201);

    const rLlevar = await request.post('/api/v1/pedidos/para-llevar', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { cliente, items: [{ productoId: platoId, cantidad: 1 }] },
    });
    expect(rLlevar.status()).toBe(201);
    const llevarReg = (await rLlevar.json()) as { pedido: { id: number } };

    const caja = await abrirPanel(browser, sesionAdmin, '/caja');
    const mozo = await abrirPanel(browser, sesionMozo, '/mozo');
    const cocina = await abrirPanel(browser, sesionCocina, '/cocina');
    let recargasCaja = 0;
    caja.pagina.on('load', () => recargasCaja++);

    // 1. Cobrar mesa en EFECTIVO con S/ 100 -> vuelto calculado y mesa LIBRE en /mozo.
    const lista = caja.pagina.getByTestId('lista-cuentas-cobrar');
    await expect(lista).toContainText(`Mesa ${mesa}`);
    await expect(lista).toContainText(`Para llevar · ${cliente}`);

    await caja.pagina.getByRole('button', { name: `Cobrar · Mesa ${mesa}` }).click();
    await expect(caja.pagina.getByTestId('detalle-cobro')).toBeVisible();
    const teclado = caja.pagina.getByRole('group', { name: 'Teclado numérico' });
    await teclado.getByRole('button', { name: '1', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await caja.pagina.getByRole('button', { name: 'Confirmar cobro' }).click();

    await expect(caja.pagina.getByTestId('vuelto-cobro')).toContainText('S/');
    await expect(caja.pagina.getByTestId('efecto-cobro')).toContainText(`Mesa ${mesa} liberada`);
    await caja.pagina.getByRole('button', { name: 'Listo', exact: true }).click();

    await expect(
      mozo.pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) }),
    ).toContainText('Libre');

    // 2. Cobrar para llevar por YAPE -> entra a /cocina en vivo (RN-03).
    await caja.pagina.getByRole('button', { name: `Cobrar · Para llevar · ${cliente}` }).click();
    await caja.pagina.getByRole('button', { name: 'Yape' }).click();
    await caja.pagina.getByLabel('Nro. de operación (opcional)').fill('554433');
    await caja.pagina.getByRole('button', { name: 'Confirmar cobro' }).click();

    await expect(caja.pagina.getByTestId('efecto-cobro')).toContainText('enviado a cocina');
    await caja.pagina.getByRole('button', { name: 'Listo', exact: true }).click();

    await expect(cocina.pagina.getByTestId('cola-cocina')).toContainText(cliente);
    expect(recargasCaja).toBe(0);

    // Deja limpia la cola compartida marcando LISTO desde la UI de cocina.
    await cocina.pagina
      .locator('[data-testid="cola-cocina"] article')
      .filter({ hasText: cliente })
      .getByRole('button', { name: `Listo · Para llevar · ${cliente}` })
      .click();
    await request.patch(`/api/v1/pedidos/${llevarReg.pedido.id}/estado`, {
      headers: autorizacion,
      data: { accion: 'MARCAR_ENTREGADO' },
    });

    await caja.contexto.close();
    await mozo.contexto.close();
    await cocina.contexto.close();
  });

  test('HU-20 cobro MIXTO (Efectivo + Yape) en mesa y verificacion en arqueo de cierre sin duplicar totales', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const platoId = await crearPlato(request, sesionAdmin.token);
    const mesa = await mesaLibre(request, sesionAdmin.token);

    const apertura = await request.post('/api/v1/cajas/apertura', {
      headers: autorizacion,
      data: { montoInicial: 50 },
    });
    expect([201, 409]).toContain(apertura.status());

    // Captura totales previos de caja para validar incremento exacto (EFECTIVO +10, YAPE +10 sobre plato de S/ 20).
    const antesResp = await request.get('/api/v1/cajas/actual', { headers: autorizacion });
    expect(antesResp.status()).toBe(200);
    const antes = (await antesResp.json()) as {
      ventasPorMetodo: { EFECTIVO: number; YAPE: number };
      totalVentas: number;
      efectivoEsperado: number;
    };

    const rMesa = await request.post('/api/v1/pedidos/mesa', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { mesa, items: [{ productoId: platoId, cantidad: 1 }] },
    });
    expect(rMesa.status()).toBe(201);
    const creada = (await rMesa.json()) as { cuenta: { total: number } };
    const total = creada.cuenta.total;
    // Parte en efectivo = 10, parte en Yape = total - 10 (crearPlato crea un plato de S/ 20 -> 10 + 10).
    const parteEfectivo = 10;
    const parteYape = Number((total - parteEfectivo).toFixed(2));
    const recibido = 20;

    const caja = await abrirPanel(browser, sesionAdmin, '/caja');
    await expect(caja.pagina.getByTestId('lista-cuentas-cobrar')).toContainText(`Mesa ${mesa}`);

    await caja.pagina.getByRole('button', { name: `Cobrar · Mesa ${mesa}` }).click();
    await expect(caja.pagina.getByTestId('detalle-cobro')).toBeVisible();
    await caja.pagina.getByRole('button', { name: 'Mixto', exact: true }).click();
    await expectSinViolacionesGraves(caja.pagina);

    const teclado = caja.pagina.getByRole('group', { name: 'Teclado numérico' });
    for (const d of String(parteEfectivo)) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }

    await caja.pagina.getByTestId('campo-mixto-recibido').click();
    for (const d of String(recibido)) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }

    await caja.pagina.getByTestId('campo-mixto-yape').click();
    for (const d of String(parteYape)) {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }

    await caja.pagina.getByLabel('Nro. de operación Yape (opcional)').fill('998877');
    await caja.pagina.getByRole('button', { name: 'Confirmar cobro' }).click();

    await expect(caja.pagina.getByTestId('desglose-cobro')).toContainText('Efectivo');
    await expect(caja.pagina.getByTestId('desglose-cobro')).toContainText('Yape');
    await expect(caja.pagina.getByTestId('vuelto-cobro')).toContainText('10.00');
    await caja.pagina.getByRole('button', { name: 'Listo', exact: true }).click();

    // Verifica que GET /cajas/actual y el dialogo de cierre reflejan el incremento exacto sin duplicar.
    const despuesResp = await request.get('/api/v1/cajas/actual', { headers: autorizacion });
    expect(despuesResp.status()).toBe(200);
    const despues = (await despuesResp.json()) as {
      ventasPorMetodo: { EFECTIVO: number; YAPE: number };
      totalVentas: number;
      efectivoEsperado: number;
    };
    expect(Number((despues.ventasPorMetodo.EFECTIVO - antes.ventasPorMetodo.EFECTIVO).toFixed(2))).toBe(
      parteEfectivo,
    );
    expect(Number((despues.ventasPorMetodo.YAPE - antes.ventasPorMetodo.YAPE).toFixed(2))).toBe(parteYape);
    expect(Number((despues.totalVentas - antes.totalVentas).toFixed(2))).toBe(total);
    expect(Number((despues.efectivoEsperado - antes.efectivoEsperado).toFixed(2))).toBe(parteEfectivo);

    // Abre dialogo de cierre y valida que muestra efectivo esperado actualizado y pasa axe AA.
    await caja.pagina.getByRole('button', { name: 'Cerrar caja' }).click();
    await expect(caja.pagina.getByTestId('resumen-cierre')).toContainText(
      despues.efectivoEsperado.toFixed(2),
    );
    await expectSinViolacionesGraves(caja.pagina);
    await caja.pagina.getByRole('button', { name: 'Cancelar' }).click();

    await caja.contexto.close();
  });
});
