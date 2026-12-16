import { type Page } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';

const SESION_ADMIN = {
  token: TOKEN_FALSO,
  usuarioId: 1,
  nombre: 'Lourdes',
  rol: 'ADMIN',
  expiraEn: '2099-01-01T00:00:00Z',
};

const SESION_MOZO = {
  token: TOKEN_FALSO,
  usuarioId: 2,
  nombre: 'Diego',
  rol: 'MOZO',
  expiraEn: '2099-01-01T00:00:00Z',
};

async function simularReportes(page: Page): Promise<void> {
  await page.addInitScript((s) => localStorage.setItem('cl.sesion', JSON.stringify(s)), SESION_ADMIN);
  await page.route('**/api/v1/reportes/ventas-dia*', (r) =>
    r.fulfill({
      json: {
        fecha: '2026-12-15',
        total: 245.5,
        porMetodo: { EFECTIVO: 145.5, YAPE: 100 },
        cuentas: { mesa: 5, paraLlevar: 2 },
        pedidos: { mesa: 7, paraLlevar: 2 },
        porProducto: [
          {
            productoId: 1,
            presentacionId: null,
            descripcion: 'Ceviche clásico',
            categoria: 'PLATO',
            cantidad: 9,
            importe: 180,
          },
          {
            productoId: 2,
            presentacionId: 11,
            descripcion: 'Chicha morada · Jarra',
            categoria: 'BEBIDA',
            cantidad: 3,
            importe: 45,
          },
          {
            productoId: 3,
            presentacionId: null,
            descripcion: 'Táper',
            categoria: 'TAPER',
            cantidad: 2,
            importe: 2,
          },
        ],
      },
    }),
  );
  await page.route('**/api/v1/reportes/ganancia-mes*', (r) =>
    r.fulfill({
      json: {
        mes: '2026-12',
        ventas: 4800,
        gastosDiarios: 1900,
        gastosFijos: 1200,
        ganancia: 1700,
        diasConVentasSinGasto: [{ fecha: '2026-12-11', ventas: 620 }],
      },
    }),
  );
  await page.route('**/api/v1/reportes/ranking*', (r) =>
    r.fulfill({
      json: {
        desde: '2026-12-01',
        hasta: '2026-12-15',
        platos: {
          contenido: [
            { posicion: 1, productoId: 1, nombre: 'Ceviche clásico', cantidad: 84, importe: 1680 },
            { posicion: 2, productoId: 4, nombre: 'Arroz con mariscos', cantidad: 51, importe: 1275 },
          ],
          pagina: 0,
          tamano: 15,
          totalElementos: 2,
          totalPaginas: 1,
        },
      },
    }),
  );
}

test.describe('F-23 reportes administrativos', () => {
  test('MOZO no puede entrar a /admin/reportes y es redirigido a /mozo (RN-16)', async ({
    page,
  }) => {
    await page.addInitScript(
      (s) => localStorage.setItem('cl.sesion', JSON.stringify(s)),
      SESION_MOZO,
    );
    await page.goto('/admin/reportes');
    await expect(page).toHaveURL('/mozo');
  });

  for (const esquema of ['light', 'dark'] as const) {
    const tema = esquema === 'light' ? 'claro' : 'oscuro';
    test(`ADMIN recorre ventas del dia, ganancia del mes con alerta y ranking (${tema}) con axe AA`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: esquema });
      await simularReportes(page);

      await page.goto('/admin/reportes');
      await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();

      // 1. Ventas del dia + filtro por categoria
      await expect(page.getByTestId('kpis-ventas-dia')).toContainText('245.50');
      await expect(page.getByTestId('lista-ventas-productos')).toContainText('Ceviche clásico');
      await page.getByTestId('filtros-ventas-categoria').getByRole('button', { name: 'Bebidas' }).click();
      await expect(page.getByTestId('lista-ventas-productos')).toContainText('Chicha morada · Jarra');
      await expect(page.getByTestId('lista-ventas-productos')).not.toContainText('Ceviche clásico');
      await expectSinViolacionesGraves(page);

      // 2. Ganancia del mes + alerta diasConVentasSinGasto
      await page.getByRole('tab', { name: 'Ganancia del mes' }).click();
      await expect(page.getByTestId('kpi-ganancia-neta')).toContainText('1,700.00');
      await expect(page.getByTestId('alerta-dias-sin-gasto')).toContainText('2026-12-11');
      await expectSinViolacionesGraves(page);

      // 3. Ranking de platos
      await page.getByRole('tab', { name: 'Ranking de platos' }).click();
      await expect(page.getByTestId('lista-ranking')).toContainText('#1');
      await expect(page.getByTestId('lista-ranking')).toContainText('Ceviche clásico');
      await expectSinViolacionesGraves(page);
    });
  }
});
