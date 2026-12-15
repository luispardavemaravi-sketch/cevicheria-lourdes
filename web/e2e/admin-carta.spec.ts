import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import { admin, hayStack, login } from './tiempo-real-apoyo';

/**
 * F-19 gestion de carta para ADMIN:
 *  - Proteccion por rol (`MOZO` redirigido a `/mozo`, RN-16).
 *  - CRUD completo (`GET /productos?incluirInactivos=true`, `POST /productos`, `PUT /productos/{id}`,
 *    `PATCH /productos/{id}/disponibilidad`, HU-03, HU-04, HU-05, HU-06), incluyendo bebidas con
 *    presentaciones, validacion de precio > 0, `requiereCocina` y manejo de 409 `PRODUCTO_DUPLICADO`.
 *  - Responsivo 390-1440 px en claro y oscuro con `prefers-reduced-motion: reduce`, objetivos >= 48 px,
 *    `axe-core` WCAG 2.x AA y capturas en `docs/capturas/F-19/`.
 *  - Integracion real contra el stack Docker (Nginx + API + PostgreSQL 17).
 */
const CARPETA = '../docs/capturas/F-19';

interface PresentacionMock {
  id: number;
  nombre: string;
  precio: number;
}

interface ProductoMock {
  id: number;
  nombre: string;
  categoria: 'PLATO' | 'BEBIDA' | 'TAPER';
  precio: number | null;
  requiereCocina: boolean;
  disponible: boolean;
  activo: boolean;
  presentaciones: PresentacionMock[];
  acompanamientos: { id: number; nombre: string }[];
}

const CARTA_BASE: ProductoMock[] = [
  {
    id: 1,
    nombre: 'Ceviche de pescado',
    categoria: 'PLATO',
    precio: 25,
    requiereCocina: true,
    disponible: true,
    activo: true,
    presentaciones: [],
    acompanamientos: [
      { id: 1, nombre: 'Camote' },
      { id: 2, nombre: 'Cancha' },
    ],
  },
  {
    id: 2,
    nombre: 'Chicha morada',
    categoria: 'BEBIDA',
    precio: null,
    requiereCocina: false,
    disponible: true,
    activo: true,
    presentaciones: [
      { id: 10, nombre: 'Vaso', precio: 6 },
      { id: 11, nombre: 'Jarra 1 L', precio: 15 },
    ],
    acompanamientos: [],
  },
  {
    id: 3,
    nombre: 'Táper para mesa',
    categoria: 'TAPER',
    precio: 1,
    requiereCocina: false,
    disponible: true,
    activo: true,
    presentaciones: [],
    acompanamientos: [],
  },
  {
    id: 4,
    nombre: 'Parihuela especial',
    categoria: 'PLATO',
    precio: 38,
    requiereCocina: true,
    disponible: false,
    activo: false,
    presentaciones: [],
    acompanamientos: [],
  },
];

async function conSesion(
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
          usuarioId: 1,
          nombre: r === 'ADMIN' ? 'Lourdes' : 'Diego',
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

test.describe('F-19 gestion de carta con API simulada', () => {
  test('MOZO no puede entrar a /admin/carta y es redirigido a /mozo (RN-16)', async ({ page }) => {
    await conSesion(page, 'MOZO');
    await page.goto('/admin/carta');
    await expect(page).toHaveURL(/\/mozo$/);
  });

  test('ADMIN navega desde /admin a Carta, crea plato y bebida, maneja 409, edita, agota y da de baja/reactiva', async ({
    page,
  }) => {
    await conSesion(page, 'ADMIN');
    let productos = CARTA_BASE.map((p) => ({
      ...p,
      presentaciones: p.presentaciones.map((pr) => ({ ...pr })),
      acompanamientos: p.acompanamientos.map((a) => ({ ...a })),
    }));
    let siguienteId = 10;

    await page.route('**/api/v1/productos?*', (r) =>
      r.fulfill({
        json: {
          contenido: productos,
          pagina: 0,
          tamano: 100,
          totalElementos: productos.length,
          totalPaginas: 1,
        },
      }),
    );
    await page.route('**/api/v1/productos', async (r) => {
      if (r.request().method() !== 'POST') {
        await r.fallback();
        return;
      }
      const body = r.request().postDataJSON() as {
        nombre: string;
        categoria: 'PLATO' | 'BEBIDA' | 'TAPER';
        precio?: number;
        requiereCocina: boolean;
        presentaciones?: { nombre: string; precio: number }[];
        acompanamientos?: string[];
      };
      if (productos.some((p) => p.nombre.toLowerCase() === body.nombre.toLowerCase())) {
        await r.fulfill({ status: 409, json: { code: 'PRODUCTO_DUPLICADO' } });
        return;
      }
      const nuevo: ProductoMock = {
        id: siguienteId++,
        nombre: body.nombre,
        categoria: body.categoria,
        precio: body.categoria === 'BEBIDA' ? null : (body.precio ?? 1),
        requiereCocina: body.requiereCocina,
        disponible: true,
        activo: true,
        presentaciones: (body.presentaciones ?? []).map((pr, idx) => ({
          id: 100 + idx,
          nombre: pr.nombre,
          precio: pr.precio,
        })),
        acompanamientos: (body.acompanamientos ?? []).map((n, idx) => ({ id: 200 + idx, nombre: n })),
      };
      productos = [...productos, nuevo];
      await r.fulfill({ status: 201, json: nuevo });
    });
    await page.route('**/api/v1/productos/*/disponibilidad', async (r) => {
      const id = Number(new URL(r.request().url()).pathname.split('/').at(-2));
      const body = r.request().postDataJSON() as { disponible: boolean };
      const objetivo = productos.find((p) => p.id === id)!;
      objetivo.disponible = body.disponible;
      await r.fulfill({ json: objetivo });
    });
    await page.route('**/api/v1/productos/*', async (r) => {
      if (r.request().method() !== 'PUT') {
        await r.fallback();
        return;
      }
      const id = Number(new URL(r.request().url()).pathname.split('/').pop());
      const body = r.request().postDataJSON() as {
        nombre: string;
        categoria: 'PLATO' | 'BEBIDA' | 'TAPER';
        precio?: number;
        requiereCocina: boolean;
        activo?: boolean;
        presentaciones?: { nombre: string; precio: number }[];
        acompanamientos?: string[];
      };
      const objetivo = productos.find((p) => p.id === id)!;
      objetivo.nombre = body.nombre;
      objetivo.precio = body.categoria === 'BEBIDA' ? null : (body.precio ?? objetivo.precio);
      objetivo.requiereCocina = body.requiereCocina;
      objetivo.activo = body.activo ?? true;
      if (body.presentaciones) {
        objetivo.presentaciones = body.presentaciones.map((pr, idx) => ({
          id: 300 + idx,
          nombre: pr.nombre,
          precio: pr.precio,
        }));
      }
      if (body.acompanamientos) {
        objetivo.acompanamientos = body.acompanamientos.map((n, idx) => ({ id: 400 + idx, nombre: n }));
      }
      await r.fulfill({ json: objetivo });
    });

    // 1. Navegar desde /admin mediante la barra de secciones
    await page.goto('/admin');
    await page.getByTestId('nav-admin').getByRole('link', { name: 'Carta' }).click();
    await expect(page).toHaveURL(/\/admin\/carta$/);
    await expect(page.getByTestId('resumen-carta')).toContainText(
      '3 activos · 0 agotados · 1 inactivo',
    );

    // 2. Crear plato: prueba 409 duplicado y luego exito
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    await page.getByLabel('Nombre del producto').fill('Ceviche de pescado');
    await page.getByLabel('Precio (S/)').fill('28.00');
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByTestId('error-producto')).toContainText(
      'Ya existe un producto con ese nombre',
    );

    await page.getByLabel('Nombre del producto').fill('Jalea mixta');
    await page.getByLabel('Acompañamientos incluidos (opcional, sin precio extra)').fill('Yuca');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByTestId('lista-carta')).toContainText('Jalea mixta');

    // 3. Crear bebida con presentaciones
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    await page.getByRole('button', { name: 'Bebida', exact: true }).click();
    await page.getByLabel('Nombre del producto').fill('Limonada');
    await page.getByLabel('Nombre de presentación 1').fill('Jarra 1 L');
    await page.getByLabel('Precio de presentación 1 (S/)').fill('14.00');
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByTestId('lista-carta')).toContainText('Limonada');

    // 4. Agotar, filtrar por Agotados y volver a habilitar Jalea mixta (HU-06)
    await page.getByRole('button', { name: 'Marcar agotado Jalea mixta' }).click();
    await expect(page.getByTestId('resumen-carta')).toContainText('1 agotado');
    await page.getByTestId('filtros-carta').getByRole('button', { name: /Agotados/ }).click();
    await expect(page.getByTestId('lista-carta')).toContainText('Jalea mixta');
    await expect(page.getByTestId('lista-carta')).not.toContainText('Ceviche de pescado');
    await page.getByRole('button', { name: 'Marcar disponible Jalea mixta' }).click();
    await expect(page.getByTestId('resumen-carta')).toContainText('0 agotados');
    await page.getByTestId('filtros-carta').getByRole('button', { name: /Activos/ }).click();

    // 4b. Buscador instantaneo por nombre o presentacion (sin tildes) y limpiar busqueda
    await page.getByTestId('buscador-carta').fill('taper');
    await expect(page.getByTestId('lista-carta')).toContainText('Táper para mesa');
    await expect(page.getByTestId('lista-carta')).not.toContainText('Ceviche de pescado');
    await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
    await expect(page.getByTestId('lista-carta')).toContainText('Ceviche de pescado');

    // 5. Editar precio de Ceviche de pescado (PUT)
    await page.getByRole('button', { name: 'Editar Ceviche de pescado' }).click();
    await page.getByLabel('Precio (S/)').fill('27.00');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByTestId('producto-1')).toContainText('27.00');

    // 6. Dar de baja y reactivar desde la pestana Inactivos
    await page.getByRole('button', { name: 'Dar de baja Limonada' }).click();
    await page.getByTestId('filtros-carta').getByRole('button', { name: /Inactivos/ }).click();
    await expect(page.getByTestId('lista-carta')).toContainText('Limonada');
    await page.getByRole('button', { name: 'Reactivar Limonada' }).click();
    await page.getByTestId('filtros-carta').getByRole('button', { name: /Activos/ }).click();
    await expect(page.getByTestId('lista-carta')).toContainText('Limonada');
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-19', () => {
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
        test(`${ancho}x${alto} ${tema}: carta y dialogo producto sin desborde, >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conSesion(page, 'ADMIN', tema);

          await page.route('**/api/v1/productos?*', (r) =>
            r.fulfill({
              json: {
                contenido: CARTA_BASE,
                pagina: 0,
                tamano: 100,
                totalElementos: CARTA_BASE.length,
                totalPaginas: 1,
              },
            }),
          );

          await page.goto('/admin/carta');
          await expect(page.getByTestId('lista-carta')).toBeVisible();

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde, 'sin scroll horizontal').toBeLessThanOrEqual(0);

          const cajaNuevo = await page.getByRole('button', { name: 'Nuevo producto' }).boundingBox();
          expect(cajaNuevo?.height ?? 0).toBeGreaterThanOrEqual(48);

          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `admin-carta-lista-${ancho}-${tema}`);
          }

          await page.getByRole('button', { name: 'Nuevo producto' }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `admin-carta-dialogo-${ancho}-${tema}`);
          }
          await page.getByRole('button', { name: 'Cancelar' }).click();
        });
      }
    }
  });
});

test.describe('F-19 carta contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');

  test('ADMIN crea plato y bebida con presentaciones, agota/habilita, edita precio y da de baja/reactiva', async ({
    page,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const sufijo = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`;
    const nombrePlato = `E2E Tiradito ${sufijo}`;
    const nombreBebida = `E2E Maracuyá ${sufijo}`;

    await page.addInitScript((s) => {
      sessionStorage.setItem('cl.splash-visto', '1');
      localStorage.setItem('cl.sesion', JSON.stringify(s));
    }, sesionAdmin);

    await page.goto('/admin/carta');
    await expect(page.getByRole('heading', { level: 1, name: 'Carta' })).toBeVisible();

    // 1. Crear plato desde UI
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    await page.getByLabel('Nombre del producto').fill(nombrePlato);
    await page.getByLabel('Precio (S/)').fill('29.50');
    await page.getByLabel('Acompañamientos incluidos (opcional, sin precio extra)').fill('Choclo');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByTestId('lista-carta')).toContainText(nombrePlato);

    // 2. Crear bebida con dos presentaciones desde UI
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    await page.getByRole('button', { name: 'Bebida', exact: true }).click();
    await page.getByLabel('Nombre del producto').fill(nombreBebida);
    await page.getByLabel('Nombre de presentación 1').fill('Vaso');
    await page.getByLabel('Precio de presentación 1 (S/)').fill('6.50');
    await page.getByRole('button', { name: 'Agregar tamaño' }).click();
    await page.getByLabel('Nombre de presentación 2').fill('Jarra 1 L');
    await page.getByLabel('Precio de presentación 2 (S/)').fill('15.00');
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByTestId('lista-carta')).toContainText(nombreBebida);

    // 3. Marcar agotado -> verificar en API -> volver a marcar disponible (HU-06)
    await page.getByRole('button', { name: `Marcar agotado ${nombrePlato}` }).click();
    await expect(
      page.getByRole('button', { name: `Marcar disponible ${nombrePlato}` }),
    ).toBeVisible();

    const rCarta = await request.get('/api/v1/productos?size=100', {
      headers: { Authorization: `Bearer ${sesionAdmin.token}` },
    });
    expect(rCarta.status()).toBe(200);
    const cuerpoCarta = (await rCarta.json()) as {
      contenido: { nombre: string; disponible: boolean }[];
    };
    expect(cuerpoCarta.contenido.find((p) => p.nombre === nombrePlato)?.disponible).toBe(false);

    await page.getByRole('button', { name: `Marcar disponible ${nombrePlato}` }).click();
    await expect(page.getByRole('button', { name: `Marcar agotado ${nombrePlato}` })).toBeVisible();

    // 4. Editar precio (PUT) y dar de baja (activo=false) -> desaparece de GET /productos activo
    await page.getByRole('button', { name: `Editar ${nombrePlato}` }).click();
    await page.getByLabel('Precio (S/)').fill('31.00');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByTestId('lista-carta')).toContainText('31.00');

    await page.getByRole('button', { name: `Dar de baja ${nombrePlato}` }).click();
    await expect(page.getByTestId('lista-carta').getByText(nombrePlato)).toHaveCount(0);

    const rActivos = await request.get('/api/v1/productos?size=100', {
      headers: { Authorization: `Bearer ${sesionAdmin.token}` },
    });
    const activos = (await rActivos.json()) as { contenido: { nombre: string }[] };
    expect(activos.contenido.some((p) => p.nombre === nombrePlato)).toBe(false);

    // 5. Reactivar desde pestana Inactivos y dejar dado de baja los creados E2E para no ensuciar la carta
    await page.getByTestId('filtros-carta').getByRole('button', { name: /Inactivos/ }).click();
    await expect(page.getByTestId('lista-carta')).toContainText(nombrePlato);
    await page.getByRole('button', { name: `Reactivar ${nombrePlato}` }).click();
    await page.getByTestId('filtros-carta').getByRole('button', { name: /Activos/ }).click();
    await expect(page.getByTestId('lista-carta')).toContainText(nombrePlato);

    await page.getByRole('button', { name: `Dar de baja ${nombrePlato}` }).click();
    await expect(page.getByTestId('lista-carta').getByText(nombrePlato)).toHaveCount(0);
    await page.getByRole('button', { name: `Dar de baja ${nombreBebida}` }).click();
    await expect(page.getByTestId('lista-carta').getByText(nombreBebida)).toHaveCount(0);
  });
});
