import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import { admin, hayStack, login } from './tiempo-real-apoyo';

/**
 * F-20 administracion de insumos avisables para ADMIN (HU-30):
 *  - Proteccion por rol (`MOZO` redirigido a `/mozo`, RN-16).
 *  - `GET /insumos?incluirInactivos=true` y `PUT /insumos` enviando la lista completa para crear,
 *    renombrar, reordenar posicion en cuadricula y activar/desactivar sin borrar filas existentes.
 *  - Responsivo 390-1440 px en claro y oscuro con `prefers-reduced-motion: reduce`, objetivos >= 48 px,
 *    `axe-core` WCAG 2.x AA y capturas en `docs/capturas/F-20/`.
 *  - Integracion real contra el stack Docker (Nginx + API + PostgreSQL 17), restaurando el orden B-05.
 */
const CARPETA = '../docs/capturas/F-20';

interface InsumoMock {
  id: number;
  nombre: string;
  orden: number;
  activo: boolean;
}

const INSUMOS_BASE: InsumoMock[] = [
  { id: 1, nombre: 'Ceviche', orden: 1, activo: true },
  { id: 2, nombre: 'Jugo de ceviche', orden: 2, activo: true },
  { id: 3, nombre: 'Pescado de ceviche', orden: 3, activo: true },
  { id: 4, nombre: 'Cancha', orden: 4, activo: true },
  { id: 5, nombre: 'Camote', orden: 5, activo: true },
  { id: 6, nombre: 'Limón', orden: 6, activo: false },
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

test.describe('F-20 administracion de insumos con API simulada', () => {
  test('MOZO no puede entrar a /admin/insumos y es redirigido a /mozo (RN-16)', async ({
    page,
  }) => {
    await conSesion(page, 'MOZO');
    await page.goto('/admin/insumos');
    await expect(page).toHaveURL(/\/mozo$/);
  });

  test('ADMIN crea, renombra, reordena y desactiva/reactiva enviando la lista completa en PUT /insumos', async ({
    page,
  }) => {
    await conSesion(page, 'ADMIN');
    let insumos = INSUMOS_BASE.map((i) => ({ ...i }));
    let siguienteId = 20;
    let ultimoCuerpoPut: unknown = null;

    await page.route('**/api/v1/insumos?*', (r) =>
      r.fulfill({
        json: {
          contenido: insumos,
          pagina: 0,
          tamano: 100,
          totalElementos: insumos.length,
          totalPaginas: 1,
        },
      }),
    );
    await page.route('**/api/v1/insumos', async (r) => {
      if (r.request().method() !== 'PUT') {
        await r.fallback();
        return;
      }
      const lista = r.request().postDataJSON() as {
        id?: number;
        nombre: string;
        activo: boolean;
      }[];
      ultimoCuerpoPut = lista;
      insumos = lista.map((item, idx) => ({
        id: item.id ?? siguienteId++,
        nombre: item.nombre,
        orden: idx + 1,
        activo: item.activo,
      }));
      await r.fulfill({ json: insumos });
    });

    await page.goto('/admin');
    await page.getByTestId('nav-admin').getByRole('link', { name: 'Insumos' }).click();
    await expect(page).toHaveURL(/\/admin\/insumos$/);
    await expect(page.getByTestId('resumen-insumos')).toContainText(
      '5 activos en cuadrícula · 1 inactivo',
    );

    // 1. Crear nuevo insumo, subirlo, renombrar uno existente y desactivar/activar
    await page.getByTestId('input-nuevo-insumo').fill('Ají limo');
    await page.getByRole('button', { name: 'Agregar a la lista' }).click();

    await page.getByRole('button', { name: 'Subir Jugo de ceviche' }).click();
    await page.getByRole('button', { name: 'Desactivar Camote' }).click();
    await page.getByRole('button', { name: 'Activar Limón' }).click();

    await page.getByLabel('Nombre del insumo en posición 1').fill('Jugo de tigre');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Cambios sin guardar')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    expect(ultimoCuerpoPut).toEqual([
      { id: 2, nombre: 'Jugo de tigre', activo: true },
      { id: 1, nombre: 'Ceviche', activo: true },
      { id: 3, nombre: 'Pescado de ceviche', activo: true },
      { id: 4, nombre: 'Cancha', activo: true },
      { id: 5, nombre: 'Camote', activo: false },
      { id: 6, nombre: 'Limón', activo: true },
      { nombre: 'Ají limo', activo: true },
    ]);
    await expect(page.getByTestId('resumen-insumos')).toContainText(
      '6 activos en cuadrícula · 1 inactivo',
    );
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-20', () => {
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
        test(`${ancho}x${alto} ${tema}: lista de insumos sin desborde, >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conSesion(page, 'ADMIN', tema);

          await page.route('**/api/v1/insumos?*', (r) =>
            r.fulfill({
              json: {
                contenido: INSUMOS_BASE,
                pagina: 0,
                tamano: 100,
                totalElementos: INSUMOS_BASE.length,
                totalPaginas: 1,
              },
            }),
          );

          await page.goto('/admin/insumos');
          await expect(page.getByTestId('lista-insumos-admin')).toBeVisible();

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde, 'sin scroll horizontal').toBeLessThanOrEqual(0);

          const cajaBajar = await page
            .getByRole('button', { name: 'Bajar Ceviche' })
            .boundingBox();
          expect(cajaBajar?.height ?? 0).toBeGreaterThanOrEqual(48);
          expect(cajaBajar?.width ?? 0).toBeGreaterThanOrEqual(48);

          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `admin-insumos-${ancho}-${tema}`);
          }
        });
      }
    }
  });
});

test.describe('F-20 insumos contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');

  test('ADMIN agrega un insumo, reordena la cuadricula y persiste en PostgreSQL sin borrar filas', async ({
    page,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };

    const rAntes = await request.get('/api/v1/insumos?incluirInactivos=true&size=100', {
      headers: autorizacion,
    });
    expect(rAntes.status()).toBe(200);
    const antes = (
      (await rAntes.json()) as {
        contenido: { id: number; nombre: string; orden: number; activo: boolean }[];
      }
    ).contenido;
    const nombreNuevo = `E2E Rocoto ${Date.now().toString(36).slice(-5)}`;

    try {
      await page.addInitScript((s) => {
        sessionStorage.setItem('cl.splash-visto', '1');
        localStorage.setItem('cl.sesion', JSON.stringify(s));
      }, sesionAdmin);

      await page.goto('/admin/insumos');
      await expect(page.getByTestId('lista-insumos-admin')).toBeVisible();

      await page.getByTestId('input-nuevo-insumo').fill(nombreNuevo);
      await page.getByRole('button', { name: 'Agregar a la lista' }).click();
      await page.getByRole('button', { name: `Subir ${nombreNuevo}` }).click();
      await page.getByRole('button', { name: 'Guardar cambios' }).click();
      await expect(page.getByText('Cambios sin guardar')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();

      // Verifica en GET /insumos (activos para Caja/Mozo/Cocina) que el nuevo insumo quedo activo
      const rActivos = await request.get('/api/v1/insumos', { headers: autorizacion });
      expect(rActivos.status()).toBe(200);
      const activos = ((await rActivos.json()) as { contenido: { nombre: string }[] }).contenido;
      expect(activos.some((i) => i.nombre === nombreNuevo)).toBe(true);
    } finally {
      // Restaura orden y estado de los insumos previos y deja el creado en E2E inactivo al final.
      const rActual = await request.get('/api/v1/insumos?incluirInactivos=true&size=100', {
        headers: autorizacion,
      });
      const todos = (
        (await rActual.json()) as {
          contenido: { id: number; nombre: string; activo: boolean }[];
        }
      ).contenido;
      const mapaPrevios = new Map(antes.map((i) => [i.id, i]));
      const restaurados = [
        ...[...antes]
          .sort((a, b) => a.orden - b.orden)
          .map((i) => ({ id: i.id, nombre: i.nombre, activo: i.activo })),
        ...todos
          .filter((i) => !mapaPrevios.has(i.id))
          .map((i) => ({ id: i.id, nombre: i.nombre, activo: false })),
      ];
      const rRest = await request.put('/api/v1/insumos', {
        headers: autorizacion,
        data: restaurados,
      });
      expect(rRest.status()).toBe(200);
    }
  });
});
