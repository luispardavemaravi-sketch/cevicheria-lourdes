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
} from './tiempo-real-apoyo';

/**
 * F-10 pedido para llevar (HU-08): nombre del cliente + platos; queda pendiente de pago y no va a cocina hasta
 * pagarse (RN-03).
 *  - Con la API simulada: el cuerpo, el nombre obligatorio, el error por codigo y el responsivo con axe.
 *  - Contra el stack: un mozo lo registra y el pedido NO aparece en la cola de cocina.
 */
const CARPETA = '../docs/capturas/F-10';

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
      acompanamientos: [{ id: 7, nombre: 'Camote' }],
    },
    {
      id: 4,
      nombre: 'Leche de tigre',
      categoria: 'PLATO',
      precio: 12,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [],
    },
    {
      id: 10,
      nombre: 'Chicha morada',
      categoria: 'BEBIDA',
      disponible: true,
      activo: true,
      presentaciones: [{ id: 31, nombre: 'Vaso', precio: 3 }],
      acompanamientos: [],
    },
  ],
  pagina: 0,
  tamano: 100,
  totalElementos: 3,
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

const plato = (page: Page, nombre: string) =>
  page.getByRole('button', { name: new RegExp(`^${nombre}`) });

test.describe('F-10 para llevar con la API simulada', () => {
  test('desde el mapa: nombre + plato -> Registrar; cuerpo con cliente y aviso de cobrar en caja', async ({
    page,
  }) => {
    await conMozo(page);
    let cuerpo: unknown;
    await page.route('**/api/v1/pedidos/para-llevar', async (r) => {
      cuerpo = r.request().postDataJSON();
      await r.fulfill({
        status: 201,
        json: {
          cuentaId: 70,
          tipoCuenta: 'PARA_LLEVAR',
          cliente: 'Rosa',
          estadoCuenta: 'ABIERTA',
          totalCuenta: 25,
          pedido: { id: 120, estado: 'PENDIENTE' },
        },
      });
    });
    await page.goto('/mozo');

    await page.getByRole('button', { name: 'Para llevar' }).click();
    await expect(page).toHaveURL('/mozo/para-llevar');
    await plato(page, 'Ceviche de pescado').click();
    const registrar = page.getByRole('button', { name: 'Registrar pedido' });
    await expect(registrar).toBeDisabled();
    await page.getByLabel('Nombre del cliente').fill('Rosa');
    await registrar.click();

    await expect(
      page.getByText(
        /Para llevar de Rosa: total S\/\s?25\.00\. Se cocina cuando se pague en caja\./,
      ),
    ).toBeVisible();
    await expect(page).toHaveURL('/mozo');
    expect(cuerpo).toEqual({ cliente: 'Rosa', items: [{ productoId: 2, cantidad: 1 }] });
  });

  test('422 CLIENTE_INVALIDO: mensaje en espanol y el pedido sigue armado', async ({ page }) => {
    await conMozo(page);
    await page.route('**/api/v1/pedidos/para-llevar', (r) =>
      r.fulfill({ status: 422, json: { code: 'CLIENTE_INVALIDO' } }),
    );
    await page.goto('/mozo/para-llevar');

    await page.getByLabel('Nombre del cliente').fill('Rosa');
    await plato(page, 'Leche de tigre').click();
    await page.getByRole('button', { name: 'Registrar pedido' }).click();

    await expect(page.getByText('Escribe el nombre del cliente (máx. 30 letras)')).toBeVisible();
    await expect(page.getByTestId('lineas-pedido')).toContainText('Leche de tigre');
  });

  test('el nombre no pasa de 30 caracteres', async ({ page }) => {
    await conMozo(page);
    await page.goto('/mozo/para-llevar');

    await page.getByLabel('Nombre del cliente').fill('x'.repeat(40));

    await expect(page.getByLabel('Nombre del cliente')).toHaveValue('x'.repeat(30));
  });

  test.describe('responsivo', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1024,
      'Basta un proyecto: fija el ancho a mano',
    );

    for (const ancho of [360, 390, 393, 430, 768, 1024, 1440]) {
      for (const esquema of ['light', 'dark'] as const) {
        const tema = esquema === 'light' ? 'claro' : 'oscuro';
        test(`${ancho} px ${tema}: sin desborde, Registrar a la vista y axe`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ colorScheme: esquema });
          await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 900 : 844 });
          await conMozo(page);
          await page.goto('/mozo/para-llevar');
          await page.getByLabel('Nombre del cliente').fill('Rosa');
          await plato(page, 'Ceviche de pescado').click();

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          await expect(page.getByRole('button', { name: 'Registrar pedido' })).toBeInViewport();
          const campo = await page.getByLabel('Nombre del cliente').boundingBox();
          expect(campo!.height).toBeGreaterThanOrEqual(48);
          await expectSinViolacionesGraves(page);
          await capturar(page, info, `para-llevar-${ancho}-${tema}`);
        });
      }
    }
  });
});

test.describe('F-10 para llevar contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: datos compartidos');

  test('el mozo lo registra: queda ABIERTA a nombre del cliente y NO entra a la cola de cocina (RN-03)', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const platoId = await crearPlato(request, sesionAdmin.token);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const carta = (await (
      await request.get('/api/v1/productos?size=100', { headers: autorizacion })
    ).json()) as { contenido: { id: number; nombre: string }[] };
    const nombre = carta.contenido.find((p) => p.id === platoId)!.nombre;
    const cliente = `E2E ${Date.now().toString(36)}`.slice(0, 30);
    const { contexto, pagina } = await abrirPanel(browser, sesionMozo, '/mozo/para-llevar');

    await pagina.getByLabel('Nombre del cliente').fill(cliente);
    await plato(pagina, nombre).click();
    const respuesta = pagina.waitForResponse('**/api/v1/pedidos/para-llevar');
    await pagina.getByRole('button', { name: 'Registrar pedido' }).click();
    const registrado = (await (await respuesta).json()) as {
      cuentaId: number;
      pedido: { id: number };
    };
    await expect(pagina).toHaveURL('/mozo');

    const cuenta = (await (
      await request.get(`/api/v1/cuentas/${registrado.cuentaId}`, { headers: autorizacion })
    ).json()) as { tipo: string; cliente: string; estado: string; total: number };
    expect(cuenta).toMatchObject({
      tipo: 'PARA_LLEVAR',
      cliente,
      estado: 'ABIERTA',
      total: 15,
    });
    const cola = (await (
      await request.get('/api/v1/cocina/cola?size=100', { headers: autorizacion })
    ).json()) as { contenido: { pedidoId: number }[] };
    expect(cola.contenido.map((c) => c.pedidoId)).not.toContain(registrado.pedido.id);

    await anularCuenta(request, sesionAdmin.token, registrado.cuentaId);
    await contexto.close();
  });
});
