import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import { admin, hayStack, login } from './tiempo-real-apoyo';

/**
 * F-22 registro de gastos para ADMIN (`POST /gastos`, HU-22, HU-23):
 *  - Proteccion por rol (`MOZO` redirigido a `/mozo`, RN-16).
 *  - Separacion clara entre Gasto diario (`PESCADO_MARISCOS`, `POTA`, `VERDURAS`, `ABARROTES`,
 *    `BEBIDAS`, `OTROS`) y Gasto fijo mensual (`LOCAL`, `LUZ`, `AGUA`, `GAS`, `OTROS_FIJOS`),
 *    con `TecladoNumerico` decimal, `Idempotency-Key` y periodo operativo en Lima desde `HoraServidor`.
 *  - Responsivo 390-1440 px en claro y oscuro con `prefers-reduced-motion: reduce`, objetivos >= 48 px,
 *    `axe-core` WCAG 2.x AA y capturas en `docs/capturas/F-22/`.
 *  - Integracion real contra el stack Docker (Nginx + API + PostgreSQL 17).
 */
const CARPETA = '../docs/capturas/F-22';
const HORA_SERVIDOR = 'Tue, 15 Dec 2026 15:30:00 GMT';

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

test.describe('F-22 registro de gastos con API simulada', () => {
  test('MOZO no puede entrar a /admin/gastos y es redirigido a /mozo (RN-16)', async ({ page }) => {
    await conSesion(page, 'MOZO');
    await page.goto('/admin/gastos');
    await expect(page).toHaveURL(/\/mozo$/);
  });

  test('ADMIN registra gasto diario y gasto fijo mensual con TecladoNumerico decimal, HoraServidor e Idempotency-Key', async ({
    page,
  }) => {
    // El reloj de la tablet esta desfasado a enero 2027: al pasar por /admin mide Date del servidor (15-dic-2026).
    await page.clock.setFixedTime(new Date('2027-01-20T18:00:00Z'));
    await conSesion(page, 'ADMIN');

    await page.route('**/api/v1/usuarios?*', (r) =>
      r.fulfill({
        json: { contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    // /admin redirige a /admin/reportes: sus GET entregan el Date del servidor a HoraServidor.
    await page.route('**/api/v1/reportes/**', (r) =>
      r.fulfill({ json: {}, headers: { Date: HORA_SERVIDOR } }),
    );

    const claves: string[] = [];
    let secuencia = 100;
    await page.route('**/api/v1/gastos', async (r) => {
      claves.push(r.request().headers()['idempotency-key'] ?? '');
      const body = r.request().postDataJSON() as {
        categoria: string;
        monto: number;
        nota?: string;
      };
      const esFijo = ['LOCAL', 'LUZ', 'AGUA', 'GAS', 'OTROS_FIJOS'].includes(body.categoria);
      await r.fulfill({
        status: 201,
        headers: { Date: HORA_SERVIDOR },
        json: {
          id: secuencia++,
          tipo: esFijo ? 'FIJO' : 'DIARIO',
          categoria: body.categoria,
          monto: body.monto,
          fecha: esFijo ? null : '2026-12-15',
          mes: '2026-12',
          nota: body.nota ?? null,
          registradoPor: 1,
          registradoEn: '2026-12-15T15:29:00Z',
        },
      });
    });

    await page.goto('/admin');
    await page.getByTestId('nav-admin').getByRole('link', { name: 'Gastos' }).click();
    await expect(page).toHaveURL(/\/admin\/gastos$/);
    await expect(page.getByTestId('periodo-gasto')).toContainText('2026-12-15');

    // 1. Gasto diario: Pescado y mariscos S/ 180.50 con nota
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    for (const k of ['1', '8', '0']) {
      await teclado.getByRole('button', { name: k, exact: true }).click();
    }
    await teclado.getByRole('button', { name: 'Punto decimal' }).click();
    await teclado.getByRole('button', { name: '5', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await page.getByLabel('Nota o detalle (opcional)').fill('Lenguado terminal');
    await page.getByRole('button', { name: 'Registrar gasto diario' }).click();

    await expect(page.getByTestId('gastos-recientes')).toContainText('Pescado y mariscos');
    await expect(page.getByTestId('gastos-recientes')).toContainText('180.50');
    await expect(page.getByTestId('gastos-recientes')).toContainText('Lenguado terminal');

    // 2. Gasto fijo mensual: Gas S/ 95.00
    await page.getByRole('button', { name: /Gasto fijo mensual/ }).click();
    await expect(page.getByTestId('periodo-gasto')).toContainText('2026-12');
    await page.getByTestId('categorias-gasto').getByRole('button', { name: /^Gas\b/ }).click();
    await teclado.getByRole('button', { name: '9', exact: true }).click();
    await teclado.getByRole('button', { name: '5', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar gasto fijo' }).click();

    await expect(page.getByTestId('gastos-recientes')).toContainText('Gas');
    await expect(page.getByTestId('gastos-recientes')).toContainText('95.00');
    expect(claves).toHaveLength(2);
    expect(claves.every((k) => k.length >= 32)).toBe(true);
    expect(claves[0]).not.toBe(claves[1]);
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-22', () => {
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
        test(`${ancho}x${alto} ${tema}: gastos diario y fijo sin desborde, >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conSesion(page, 'ADMIN', tema);

          await page.goto('/admin/gastos');
          await expect(page.getByRole('heading', { level: 1, name: 'Gastos' })).toBeVisible();

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde, 'sin scroll horizontal').toBeLessThanOrEqual(0);

          const cajaRegistrar = await page
            .getByRole('button', { name: 'Registrar gasto diario' })
            .boundingBox();
          expect(cajaRegistrar?.height ?? 0).toBeGreaterThanOrEqual(48);

          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `admin-gastos-diario-${ancho}-${tema}`);
          }

          await page.getByRole('button', { name: /Gasto fijo mensual/ }).click();
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `admin-gastos-fijo-${ancho}-${tema}`);
          }
        });
      }
    }
  });
});

test.describe('F-22 gastos contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');

  test('ADMIN registra un gasto diario y un gasto fijo mensual y persisten en PostgreSQL', async ({
    page,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };

    await page.addInitScript((s) => {
      sessionStorage.setItem('cl.splash-visto', '1');
      localStorage.setItem('cl.sesion', JSON.stringify(s));
    }, sesionAdmin);

    await page.goto('/admin/gastos');
    await expect(page.getByRole('heading', { level: 1, name: 'Gastos' })).toBeVisible();

    const teclado = page.getByRole('group', { name: 'Teclado numérico' });

    // 1. Gasto diario: Verduras S/ 35.50
    await page
      .getByTestId('categorias-gasto')
      .getByRole('button', { name: /^Verduras\b/ })
      .click();
    await teclado.getByRole('button', { name: '3', exact: true }).click();
    await teclado.getByRole('button', { name: '5', exact: true }).click();
    await teclado.getByRole('button', { name: 'Punto decimal' }).click();
    await teclado.getByRole('button', { name: '5', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await page.getByLabel('Nota o detalle (opcional)').fill('Limón sutil E2E');
    await page.getByRole('button', { name: 'Registrar gasto diario' }).click();
    await expect(page.getByTestId('gastos-recientes')).toContainText('Verduras');
    await expect(page.getByTestId('gastos-recientes')).toContainText('35.50');

    // 2. Gasto fijo mensual: Agua S/ 70.00
    await page.getByRole('button', { name: /Gasto fijo mensual/ }).click();
    await page.getByTestId('categorias-gasto').getByRole('button', { name: /^Agua\b/ }).click();
    await teclado.getByRole('button', { name: '7', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar gasto fijo' }).click();
    await expect(page.getByTestId('gastos-recientes')).toContainText('Agua');
    await expect(page.getByTestId('gastos-recientes')).toContainText('70.00');

    // 3. Verifica en GET /reportes/ganancia-mes que los gastos diarios y fijos quedaron registrados
    const rMes = await request.get('/api/v1/reportes/ganancia-mes', { headers: autorizacion });
    expect(rMes.status()).toBe(200);
    const cuerpoMes = (await rMes.json()) as { gastosDiarios: number; gastosFijos: number };
    expect(cuerpoMes.gastosDiarios).toBeGreaterThanOrEqual(35.5);
    expect(cuerpoMes.gastosFijos).toBeGreaterThanOrEqual(70);
  });
});
