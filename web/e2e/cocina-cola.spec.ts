import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import {
  abrirPanel,
  admin,
  anularCuenta,
  crearPlato,
  hayStack,
  login,
  mesaLibre,
} from './tiempo-real-apoyo';

/**
 * F-13 kiosko de cocina: cola en orden de llegada (HU-14), tema oscuro siempre activo, marcar LISTO con
 * deshacer de 10 s (HU-15) y manejo visual de pedidos/platos anulados (HU-12, HU-31).
 */
const CARPETA = '../docs/capturas/F-13';
const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const COMANDAS = [
  {
    pedidoId: 90,
    cuentaId: 40,
    mesa: 5,
    llegoEn: '2026-12-08T14:38:00Z',
    minutosEspera: 22,
    items: [
      {
        detalleId: 100,
        descripcion: 'Ceviche de pescado',
        cantidad: 2,
        nota: 'bien picante',
        sin: ['Camote'],
      },
      {
        detalleId: 101,
        descripcion: 'Arroz con mariscos',
        cantidad: 1,
        sin: [],
      },
    ],
  },
  {
    pedidoId: 91,
    cuentaId: 41,
    cliente: 'Rosa',
    llegoEn: '2026-12-08T14:48:00Z',
    minutosEspera: 12,
    items: [
      {
        detalleId: 102,
        descripcion: 'Chicharrón de pota',
        cantidad: 1,
        sin: [],
      },
    ],
  },
  {
    pedidoId: 92,
    cuentaId: 42,
    mesa: 2,
    llegoEn: '2026-12-08T14:56:00Z',
    minutosEspera: 4,
    items: [
      {
        detalleId: 103,
        descripcion: 'Leche de tigre',
        cantidad: 1,
        sin: [],
      },
    ],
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

async function conCocina(page: Page, iniciales: object[] = COMANDAS): Promise<void> {
  await page.addInitScript((token) => {
    localStorage.setItem(
      'cl.sesion',
      JSON.stringify({
        token,
        usuarioId: 2,
        nombre: 'Julio',
        rol: 'COCINA',
        expiraEn: '2099-01-01T00:00:00Z',
      }),
    );
  }, TOKEN_FALSO);
  await page.route('**/api/v1/cocina/cola?*', (r) =>
    r.fulfill({ json: pagina(iniciales), headers: { Date: HORA_SERVIDOR } }),
  );
}

async function crearCocinero(request: APIRequestContext, tokenAdmin: string) {
  const username = `e2e.coc.${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const creado = await request.post('/api/v1/usuarios', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { nombre: 'E2E Cocina', username, pin: '2580', rol: 'COCINA' },
  });
  expect(creado.status(), 'crear cocinero').toBe(201);
  return login(request, username, '2580');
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

test.describe('F-13 cola de cocina con la API simulada', () => {
  test('muestra la cola en orden de llegada con tema cocina, hora del servidor y tipografia de kiosko', async ({
    page,
  }) => {
    // El reloj de la pantalla va 2 h adelantado: los minutos siguen saliendo de la hora del servidor.
    await page.clock.setFixedTime(new Date('2026-12-08T17:00:00Z'));
    await conCocina(page);
    await page.goto('/cocina');

    await expect(page.locator('html')).toHaveClass(/tema-cocina/);
    await expect(page.getByRole('heading', { level: 1, name: 'Cola de cocina' })).toBeVisible();
    await expect(page.getByTestId('resumen-cola')).toHaveText('3 pedidos en cola');

    const tarjetas = page.locator('[data-testid="cola-cocina"] article');
    await expect(tarjetas).toHaveCount(3);
    await expect(tarjetas.nth(0)).toHaveAttribute('data-nivel', 'alta');
    await expect(tarjetas.nth(0)).toContainText('Urgente · 22 min');
    await expect(tarjetas.nth(0)).toContainText('Sin Camote');
    await expect(tarjetas.nth(0)).toContainText('Nota: bien picante');
    await expect(tarjetas.nth(1)).toHaveAttribute('data-nivel', 'media');
    await expect(tarjetas.nth(1)).toContainText('Rosa');
    await expect(tarjetas.nth(1)).toContainText('Demorando · 12 min');
    await expect(tarjetas.nth(2)).toHaveAttribute('data-nivel', 'ok');
    await expect(tarjetas.nth(2)).toContainText('A tiempo · 4 min');

    // Tipografia de kiosko (CLAUDE.md): n.o de mesa >= 56 px, platos >= 24 px.
    const tamMesa = await tarjetas
      .nth(0)
      .getByRole('heading', { level: 2 })
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    const tamPlato = await tarjetas
      .nth(0)
      .getByText('Ceviche de pescado')
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(tamMesa).toBeGreaterThanOrEqual(56);
    expect(tamPlato).toBeGreaterThanOrEqual(24);
  });

  test('marcar LISTO saca la comanda y Deshacer dentro de 10 s la devuelve a la cola (HU-15)', async ({
    page,
  }) => {
    let actuales = [...COMANDAS];
    const acciones: unknown[] = [];
    await conCocina(page);
    await page.route('**/api/v1/cocina/cola?*', (r) =>
      r.fulfill({ json: pagina(actuales), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/pedidos/90/estado', async (r) => {
      const cuerpo = r.request().postDataJSON() as { accion: string };
      acciones.push(cuerpo);
      if (cuerpo.accion === 'MARCAR_LISTO') {
        actuales = COMANDAS.slice(1);
        await r.fulfill({
          status: 200,
          json: {
            id: 90,
            estado: 'LISTO',
            listoEn: '2026-12-08T15:00:00Z',
            deshacerHasta: '2026-12-08T15:00:10Z',
          },
        });
      } else {
        actuales = [...COMANDAS];
        await r.fulfill({ status: 200, json: { id: 90, estado: 'PENDIENTE' } });
      }
    });

    await page.goto('/cocina');
    await page.getByRole('button', { name: 'Listo · Mesa 5' }).click();

    await expect(page.getByText('Mesa 5: marcado listo')).toBeVisible();
    await expect(page.locator('[data-testid="cola-cocina"] article')).toHaveCount(2);

    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Mesa 5: volvió a la cola')).toBeVisible();
    await expect(page.locator('[data-testid="cola-cocina"] article')).toHaveCount(3);
    expect(acciones).toEqual([{ accion: 'MARCAR_LISTO' }, { accion: 'DESHACER_LISTO' }]);
  });

  test('409 DESHACER_EXPIRADO muestra el mensaje en espanol', async ({ page }) => {
    let actuales = [...COMANDAS];
    await conCocina(page);
    await page.route('**/api/v1/cocina/cola?*', (r) =>
      r.fulfill({ json: pagina(actuales), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/pedidos/90/estado', async (r) => {
      const cuerpo = r.request().postDataJSON() as { accion: string };
      if (cuerpo.accion === 'MARCAR_LISTO') {
        actuales = COMANDAS.slice(1);
        await r.fulfill({
          status: 200,
          json: { id: 90, estado: 'LISTO', deshacerHasta: '2026-12-08T15:00:10Z' },
        });
      } else {
        await r.fulfill({ status: 409, json: { code: 'DESHACER_EXPIRADO' } });
      }
    });

    await page.goto('/cocina');
    await page.getByRole('button', { name: 'Listo · Mesa 5' }).click();
    await page.getByRole('button', { name: 'Deshacer' }).click();

    await expect(page.getByText('Ya pasaron los 10 segundos para deshacer')).toBeVisible();
  });

  test('cola vacia y prefers-reduced-motion pasan axe en 1920x1080', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await conCocina(page, []);
    await page.goto('/cocina');

    await expect(page.getByText('Sin pedidos en cola')).toBeVisible();
    await expectSinViolacionesGraves(page);
  });

  test.describe('responsivo kiosko (siempre oscuro)', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1920,
      'Basta el proyecto cocina-pantalla: fija cada ancho a mano',
    );

    for (const [ancho, alto] of [
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 900],
      [1920, 1080],
    ] as const) {
      test(`${ancho}x${alto}: sin desborde, boton Listo >= 48 px y axe AA`, async ({
        page,
      }, info) => {
        await page.setViewportSize({ width: ancho, height: alto });
        await conCocina(page);
        await page.goto('/cocina');
        await expect(page.locator('[data-testid="cola-cocina"] article')).toHaveCount(3);

        const desborde = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(desborde).toBeLessThanOrEqual(0);
        const caja = await page.getByRole('button', { name: 'Listo · Mesa 5' }).boundingBox();
        expect(caja!.height).toBeGreaterThanOrEqual(48);
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `cocina-${ancho}-oscuro`);
      });
    }
  });
});

test.describe('F-13 cola de cocina contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1920, 'Un solo proyecto: mesas compartidas');

  test('comanda en vivo, tachado de item anulado, LISTO con deshacer en 10 s y alerta de pedido anulado', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const sesionCocina = await crearCocinero(request, sesionAdmin.token);
    const plato1Id = await crearPlato(request, sesionAdmin.token);
    const plato2Id = await crearPlato(request, sesionAdmin.token);
    const carta = (await (
      await request.get('/api/v1/productos?size=100', { headers: autorizacion })
    ).json()) as { contenido: { id: number; nombre: string }[] };
    const nombre1 = carta.contenido.find((p) => p.id === plato1Id)!.nombre;
    const nombre2 = carta.contenido.find((p) => p.id === plato2Id)!.nombre;
    const mesa = await mesaLibre(request, sesionAdmin.token);

    const cocina = await abrirPanel(browser, sesionCocina, '/cocina');
    let recargas = 0;
    cocina.pagina.on('load', () => recargas++);

    // 1. ADMIN abre una mesa con 2 platos -> llega en vivo a la cola.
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
      pedido: { id: number; items: { id: number; productoId: number }[] };
    };
    const item2Id = reg.pedido.items.find((i) => i.productoId === plato2Id)!.id;

    const tarjeta = cocina.pagina
      .locator('[data-testid="cola-cocina"] article')
      .filter({ hasText: nombre1 });
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta).toContainText(nombre2);

    // 2. ADMIN anula el segundo plato -> se tacha en la comanda (HU-12).
    const rAnulaItem = await request.delete(
      `/api/v1/pedidos/${reg.pedido.id}/items/${item2Id}`,
      { headers: autorizacion, data: { motivo: 'e2e cocina' } },
    );
    expect(rAnulaItem.status()).toBe(200);
    await expect(tarjeta.getByTestId('items-anulados')).toContainText(nombre2);
    await tarjeta.getByRole('button', { name: /^Entendido/ }).click();
    await expect(tarjeta.getByTestId('items-anulados')).toHaveCount(0);

    // 3. Cocina marca LISTO y deshace dentro de 10 s -> vuelve a la cola (HU-15).
    await tarjeta.getByRole('button', { name: `Listo · Mesa ${mesa}` }).click();
    await expect(cocina.pagina.getByText(`Mesa ${mesa}: marcado listo`)).toBeVisible();
    await expect(tarjeta).toHaveCount(0);

    await cocina.pagina.getByRole('button', { name: 'Deshacer' }).click();
    await expect(cocina.pagina.getByText(`Mesa ${mesa}: volvió a la cola`)).toBeVisible();
    await expect(tarjeta).toBeVisible();

    // 4. ADMIN anula la cuenta -> sale de la cola y avisa "no preparar" (HU-31).
    await anularCuenta(request, sesionAdmin.token, reg.cuentaId);
    await expect(tarjeta).toHaveCount(0);
    await expect(cocina.pagina.getByTestId('avisos-anulados')).toContainText(`Mesa ${mesa}`);

    expect(recargas).toBe(0);
    await cocina.contexto.close();
  });
});
