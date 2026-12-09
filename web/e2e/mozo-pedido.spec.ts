import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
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
 * F-08 pedido de mesa en 3 toques (HU-07/09): mesa -> platos -> Enviar.
 *  - Con la API simulada: el cuerpo que sale, la bebida con presentacion, el ajuste (sin, nota), el error por
 *    codigo y el responsivo en claro y oscuro con axe. CAPTURAS=1 guarda las del PR en docs/capturas/F-08.
 *  - Contra el stack: un mozo real hace el pedido en 3 toques y la mesa queda ocupada en su mapa.
 */
const CARPETA = '../docs/capturas/F-08';

const CARTA = {
  contenido: [
    {
      id: 1,
      nombre: 'Arroz con mariscos',
      categoria: 'PLATO',
      precio: 28,
      requiereCocina: true,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [{ id: 5, nombre: 'Salsa criolla' }],
    },
    {
      id: 2,
      nombre: 'Ceviche de pescado',
      categoria: 'PLATO',
      precio: 25,
      requiereCocina: true,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [
        { id: 7, nombre: 'Camote' },
        { id: 8, nombre: 'Cancha' },
        { id: 9, nombre: 'Cebolla' },
      ],
    },
    {
      id: 3,
      nombre: 'Chicharrón de pota',
      categoria: 'PLATO',
      precio: 20,
      requiereCocina: true,
      disponible: false,
      activo: true,
      presentaciones: [],
      acompanamientos: [],
    },
    {
      id: 4,
      nombre: 'Leche de tigre',
      categoria: 'PLATO',
      precio: 12,
      requiereCocina: true,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [],
    },
    {
      id: 10,
      nombre: 'Chicha morada',
      categoria: 'BEBIDA',
      precio: null,
      requiereCocina: false,
      disponible: true,
      activo: true,
      presentaciones: [
        { id: 31, nombre: 'Vaso', precio: 3 },
        { id: 32, nombre: 'Jarra', precio: 10 },
      ],
      acompanamientos: [],
    },
    {
      id: 11,
      nombre: 'Inca Kola',
      categoria: 'BEBIDA',
      precio: null,
      requiereCocina: false,
      disponible: true,
      activo: true,
      presentaciones: [{ id: 41, nombre: '500 ml', precio: 4 }],
      acompanamientos: [],
    },
  ],
  pagina: 0,
  tamano: 100,
  totalElementos: 6,
  totalPaginas: 1,
};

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
  await page.route('**/api/v1/productos?**', (ruta) => ruta.fulfill({ json: CARTA }));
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

const plato = (page: Page, nombre: string) =>
  page.getByRole('button', { name: new RegExp(`^${nombre}`) });

test.describe('F-08 pedido de mesa con la API simulada', () => {
  test('3 toques: mesa -> plato -> Enviar, con Idempotency-Key y el total del backend', async ({
    page,
  }) => {
    await conMozo(page);
    const cuerpos: unknown[] = [];
    const claves: (string | undefined)[] = [];
    await page.route('**/api/v1/pedidos/mesa', async (ruta) => {
      cuerpos.push(ruta.request().postDataJSON());
      claves.push(await ruta.request().headerValue('Idempotency-Key'));
      await ruta.fulfill({
        status: 201,
        json: {
          cuentaId: 40,
          tipoCuenta: 'MESA',
          mesa: 6,
          estadoCuenta: 'ABIERTA',
          totalCuenta: 25,
          pedido: { id: 90, estado: 'PENDIENTE', items: [] },
        },
      });
    });
    await page.goto('/mozo');

    await page.getByRole('button', { name: /^Mesa 6 / }).click(); // 1
    await plato(page, 'Ceviche de pescado').click(); // 2
    await page.getByRole('button', { name: 'Enviar pedido' }).click(); // 3

    await expect(
      page.getByText(/Mesa 6: pedido enviado a cocina\. Total S\/\s?25\.00/),
    ).toBeVisible();
    await expect(page).toHaveURL('/mozo');
    expect(cuerpos).toEqual([{ mesa: 6, items: [{ productoId: 2, cantidad: 1 }] }]);
    expect(claves[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  test('bebida con tamano, ajuste sin acompanamiento con nota, y el agotado no se toca', async ({
    page,
  }) => {
    await conMozo(page);
    let cuerpo: unknown;
    await page.route('**/api/v1/pedidos/mesa', async (ruta) => {
      cuerpo = ruta.request().postDataJSON();
      await ruta.fulfill({
        status: 201,
        json: { cuentaId: 1, totalCuenta: 35, pedido: { id: 1, estado: 'PENDIENTE' } },
      });
    });
    await page.goto('/mozo/mesa/2');

    await expect(plato(page, 'Chicharrón de pota')).toBeDisabled();
    await plato(page, 'Ceviche de pescado').click();
    await plato(page, 'Chicha morada').click();
    await page.getByRole('dialog').getByRole('button', { name: /Jarra/ }).click();
    await page.getByRole('button', { name: /Ajustar Ceviche de pescado/ }).click();
    const hoja = page.getByRole('dialog');
    await hoja.getByLabel('Cebolla').check();
    await hoja.getByLabel('Nota para cocina').fill('bien picante');
    await hoja.getByRole('button', { name: 'Listo' }).click();

    await expect(page.getByTestId('lineas-pedido')).toContainText('Sin cebolla · bien picante');
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page).toHaveURL('/mozo');
    expect(cuerpo).toEqual({
      mesa: 2,
      items: [
        { productoId: 2, cantidad: 1, nota: 'bien picante', sinAcompanamientos: [9] },
        { productoId: 10, presentacionId: 32, cantidad: 1 },
      ],
    });
  });

  test('409 MESA_OCUPADA: avisa en espanol y el pedido sigue armado', async ({ page }) => {
    await conMozo(page);
    await page.route('**/api/v1/pedidos/mesa', (ruta) =>
      ruta.fulfill({ status: 409, json: { code: 'MESA_OCUPADA' } }),
    );
    await page.goto('/mozo/mesa/3');

    await plato(page, 'Leche de tigre').click();
    await page.getByRole('button', { name: 'Enviar pedido' }).click();

    await expect(page.getByText('Esa mesa ya tiene una cuenta abierta')).toBeVisible();
    await expect(page.getByTestId('lineas-pedido')).toContainText('Leche de tigre');
    await expect(page).toHaveURL('/mozo/mesa/3');
  });

  test.describe('responsivo', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1024,
      'Basta un proyecto: fija el ancho a mano',
    );

    for (const ancho of [360, 390, 393, 430, 768, 1024, 1440]) {
      for (const esquema of ['light', 'dark'] as const) {
        const tema = esquema === 'light' ? 'claro' : 'oscuro';
        test(`${ancho} px ${tema}: sin desborde, Enviar a la vista y axe`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ colorScheme: esquema });
          await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 900 : 844 });
          await conMozo(page);
          await page.goto('/mozo/mesa/5');
          await plato(page, 'Ceviche de pescado').click();
          await plato(page, 'Ceviche de pescado').click();
          await plato(page, 'Arroz con mariscos').click();

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          await expect(page.getByRole('button', { name: 'Enviar pedido' })).toBeInViewport();
          const caja = await plato(page, 'Leche de tigre').boundingBox();
          expect(caja!.height).toBeGreaterThanOrEqual(48);
          await expectSinViolacionesGraves(page);
          await capturar(page, info, `pedido-${ancho}-${tema}`);
        });
      }
    }

    test('hoja de ajuste en 390 px, claro y oscuro, con axe', async ({ page }, info) => {
      for (const esquema of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: esquema });
        await page.setViewportSize({ width: 390, height: 844 });
        await conMozo(page);
        await page.goto('/mozo/mesa/5');
        await plato(page, 'Ceviche de pescado').click();
        await page.getByRole('button', { name: /Ajustar Ceviche de pescado/ }).click();
        await page.getByRole('dialog').getByLabel('Camote').check();
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `ajuste-390-${esquema === 'light' ? 'claro' : 'oscuro'}`);
      }
    });
  });
});

test.describe('F-08 pedido de mesa contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: mesas compartidas');

  test('un mozo pide en 3 toques y su mapa muestra la mesa ocupada con el total del backend', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const platoId = await crearPlato(request, sesionAdmin.token);
    const carta = (await (
      await request.get('/api/v1/productos?size=100', {
        headers: { Authorization: `Bearer ${sesionAdmin.token}` },
      })
    ).json()) as { contenido: { id: number; nombre: string }[] };
    const nombre = carta.contenido.find((p) => p.id === platoId)!.nombre;
    const mesa = await mesaLibre(request, sesionAdmin.token);
    const { contexto, pagina } = await abrirPanel(browser, sesionMozo, '/mozo');

    await pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) }).click();
    await plato(pagina, nombre).click();
    const respuesta = pagina.waitForResponse('**/api/v1/pedidos/mesa');
    await pagina.getByRole('button', { name: 'Enviar pedido' }).click();
    const registrado = (await (await respuesta).json()) as { cuentaId: number };

    await expect(pagina).toHaveURL('/mozo');
    const tarjeta = pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) });
    await expect(tarjeta).toContainText('Ocupada');
    await expect(tarjeta).toContainText(/S\/\s?15\.00/);

    await anularCuenta(request, sesionAdmin.token, registrado.cuentaId);
    await contexto.close();
  });
});
