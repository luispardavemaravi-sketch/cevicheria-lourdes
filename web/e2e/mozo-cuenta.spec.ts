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
 * F-09 ver la cuenta, agregar items (HU-10) y taper (HU-13).
 *  - Con la API simulada: mapa -> cuenta, el detalle con total del backend, agregar platos a la misma cuenta,
 *    taper, cuenta pagada y responsivo en claro y oscuro con axe. CAPTURAS=1 guarda las capturas en F-09.
 *  - Contra el stack: un mozo abre la cuenta de una mesa ocupada, agrega taper y ve el total del backend.
 */
const CARPETA = '../docs/capturas/F-09';

function cuenta(cambios: object = {}): object {
  return {
    id: 40,
    tipo: 'MESA',
    mesa: 6,
    estado: 'ABIERTA',
    total: 63,
    abiertaEn: '2026-12-08T14:40:00Z',
    pedidos: [
      {
        id: 90,
        estado: 'LISTO',
        creadoEn: '2026-12-08T14:40:00Z',
        subtotal: 50,
        items: [
          {
            id: 100,
            productoId: 2,
            descripcion: 'Ceviche de pescado',
            cantidad: 2,
            precioUnitario: 25,
            importe: 50,
            nota: 'bien picante',
            sinAcompanamientos: [{ id: 7, nombre: 'Camote' }],
          },
        ],
      },
      {
        id: 91,
        estado: 'PENDIENTE',
        creadoEn: '2026-12-08T14:52:00Z',
        subtotal: 12,
        items: [
          {
            id: 101,
            productoId: 4,
            descripcion: 'Leche de tigre',
            cantidad: 1,
            precioUnitario: 12,
            importe: 12,
          },
        ],
      },
      {
        id: 92,
        estado: 'ENTREGADO',
        creadoEn: '2026-12-08T14:58:00Z',
        subtotal: 1,
        items: [
          {
            id: 102,
            productoId: 9,
            descripcion: 'Táper',
            cantidad: 1,
            precioUnitario: 1,
            importe: 1,
          },
        ],
      },
    ],
    ...cambios,
  };
}

const CARTA = {
  contenido: [
    {
      id: 2,
      nombre: 'Ceviche de pescado',
      categoria: 'PLATO',
      precio: 25,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [],
    },
  ],
  pagina: 0,
  tamano: 100,
  totalElementos: 1,
  totalPaginas: 1,
};

async function conMozo(page: Page, detalle: object = cuenta()): Promise<void> {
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
  Object.assign(mesas[5]!, {
    estado: 'PEDIDO_LISTO',
    cuentaId: 40,
    total: 63,
    abiertaEn: '2026-12-08T14:40:00Z',
    pedidosListos: 1,
  });
  await page.route('**/api/v1/mesas', (r) =>
    r.fulfill({ json: mesas, headers: { Date: 'Tue, 08 Dec 2026 15:00:00 GMT' } }),
  );
  await page.route('**/api/v1/cuentas/40', (r) =>
    r.fulfill({ json: detalle, headers: { Date: 'Tue, 08 Dec 2026 15:00:00 GMT' } }),
  );
  await page.route('**/api/v1/productos?**', (r) => r.fulfill({ json: CARTA }));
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

test.describe('F-09 cuenta de mesa con la API simulada', () => {
  test('desde el mapa, la mesa ocupada abre su cuenta con pedidos, items y total del backend', async ({
    page,
  }) => {
    await conMozo(page);
    await page.goto('/mozo');

    await page.getByRole('button', { name: /^Mesa 6 / }).click();

    await expect(page).toHaveURL('/mozo/cuenta/40');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mesa 6');
    const pedidos = page.getByTestId('pedidos-cuenta');
    await expect(pedidos).toContainText('Listo para llevar');
    await expect(pedidos).toContainText('En cocina');
    await expect(pedidos).toContainText('2× Ceviche de pescado');
    await expect(pedidos).toContainText('Sin camote · bien picante');
    await expect(page.getByTestId('total-cuenta')).toHaveText(/S\/\s?63\.00/);
  });

  test('Agregar platos: nuevo pedido en la misma cuenta y vuelve a ella (HU-10)', async ({
    page,
  }) => {
    await conMozo(page);
    let cuerpo: unknown;
    await page.route('**/api/v1/cuentas/40/pedidos', async (r) => {
      cuerpo = r.request().postDataJSON();
      await r.fulfill({
        status: 201,
        json: { cuentaId: 40, totalCuenta: 88, pedido: { id: 93, estado: 'PENDIENTE' } },
      });
    });
    await page.goto('/mozo/cuenta/40');

    await page.getByRole('button', { name: 'Agregar platos' }).click();
    await expect(page).toHaveURL('/mozo/cuenta/40/agregar?numero=6');
    await page.getByRole('button', { name: /^Ceviche de pescado/ }).click();
    await page.getByRole('button', { name: 'Enviar pedido' }).click();

    await expect(page).toHaveURL('/mozo/cuenta/40');
    await expect(
      page.getByText(/Mesa 6: pedido enviado a cocina\. Total S\/\s?88\.00/),
    ).toBeVisible();
    expect(cuerpo).toEqual({ items: [{ productoId: 2, cantidad: 1 }] });
  });

  test('Táper: cantidad, POST idempotente y toast con el total del backend (HU-13)', async ({
    page,
  }) => {
    await conMozo(page);
    const peticiones: { cuerpo: unknown; clave: string | null }[] = [];
    await page.route('**/api/v1/cuentas/40/taper', async (r) => {
      peticiones.push({
        cuerpo: r.request().postDataJSON(),
        clave: await r.request().headerValue('Idempotency-Key'),
      });
      await r.fulfill({
        status: 201,
        json: { cuentaId: 40, totalCuenta: 65, pedido: { id: 94, estado: 'ENTREGADO' } },
      });
    });
    await page.goto('/mozo/cuenta/40');

    await page.getByRole('button', { name: 'Táper' }).click();
    const hoja = page.getByRole('dialog');
    await hoja.getByRole('button', { name: 'Un táper más' }).click();
    await hoja.getByRole('button', { name: 'Agregar', exact: true }).click();

    await expect(page.getByText(/Táper agregado\. Total S\/\s?65\.00/)).toBeVisible();
    expect(peticiones).toHaveLength(1);
    expect(peticiones[0]!.cuerpo).toEqual({ cantidad: 2 });
    expect(peticiones[0]!.clave).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('cuenta pagada: lo dice y no ofrece agregar', async ({ page }) => {
    await conMozo(page, cuenta({ estado: 'PAGADA' }));
    await page.goto('/mozo/cuenta/40');

    await expect(page.getByRole('status').filter({ hasText: 'ya está pagada' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Agregar platos' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Táper' })).toHaveCount(0);
  });

  test.describe('responsivo', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1024,
      'Basta un proyecto: fija el ancho a mano',
    );

    for (const ancho of [360, 390, 393, 430, 768, 1024, 1440]) {
      for (const esquema of ['light', 'dark'] as const) {
        const tema = esquema === 'light' ? 'claro' : 'oscuro';
        test(`${ancho} px ${tema}: sin desborde, acciones a la vista y axe`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ colorScheme: esquema });
          await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 900 : 844 });
          await conMozo(page);
          await page.goto('/mozo/cuenta/40');
          await expect(page.getByTestId('total-cuenta')).toBeVisible();

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          await expect(page.getByRole('button', { name: 'Agregar platos' })).toBeInViewport();
          await expect(page.getByRole('button', { name: 'Táper' })).toBeInViewport();
          await expectSinViolacionesGraves(page);
          await capturar(page, info, `cuenta-${ancho}-${tema}`);
        });
      }
    }

    test('hoja del táper en 390 px, claro y oscuro, con axe', async ({ page }, info) => {
      for (const esquema of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: esquema });
        await page.setViewportSize({ width: 390, height: 844 });
        await conMozo(page);
        await page.goto('/mozo/cuenta/40');
        await page.getByRole('button', { name: 'Táper' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `taper-390-${esquema === 'light' ? 'claro' : 'oscuro'}`);
      }
    });
  });
});

test.describe('F-09 cuenta de mesa contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: mesas compartidas');

  test('el mozo abre la cuenta desde el mapa, agrega un táper y ve el total del backend', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const plato = await crearPlato(request, sesionAdmin.token);
    const mesa = await mesaLibre(request, sesionAdmin.token);
    const cuentaId = await abrirMesa(request, sesionAdmin.token, mesa, plato);
    const { contexto, pagina } = await abrirPanel(browser, sesionMozo, '/mozo');

    await pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) }).click();
    await expect(pagina).toHaveURL(`/mozo/cuenta/${cuentaId}`);
    await expect(pagina.getByTestId('total-cuenta')).toHaveText(/S\/\s?15\.00/);
    await pagina.getByRole('button', { name: 'Táper' }).click();
    await pagina.getByRole('dialog').getByRole('button', { name: 'Agregar', exact: true }).click();

    // El total sube lo que cobra la carta por el táper (RN-05): el front no lo suma, lo relee.
    await expect(pagina.getByTestId('total-cuenta')).not.toHaveText(/S\/\s?15\.00/);
    await expect(pagina.getByTestId('pedidos-cuenta')).toContainText('Táper');
    const detalle = (await (
      await request.get(`/api/v1/cuentas/${cuentaId}`, {
        headers: { Authorization: `Bearer ${sesionAdmin.token}` },
      })
    ).json()) as { total: number };
    await expect(pagina.getByTestId('total-cuenta')).toHaveText(
      new RegExp(`S/\\s?${detalle.total.toFixed(2).replace('.', '\\.')}`),
    );

    await anularCuenta(request, sesionAdmin.token, cuentaId);
    await contexto.close();
  });
});
