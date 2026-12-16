import { type Page } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';

const SESION_MOZO = {
  token: TOKEN_FALSO,
  usuarioId: 2,
  nombre: 'Diego',
  rol: 'MOZO',
  expiraEn: '2099-01-01T00:00:00Z',
};

const CUENTA_ABIERTA = {
  id: 42,
  tipo: 'MESA',
  mesa: 7,
  cliente: null,
  estado: 'ABIERTA',
  total: 46,
  abiertaEn: '2026-12-15T17:00:00Z',
  pedidos: [
    {
      id: 101,
      estado: 'ENTREGADO',
      creadoEn: '2026-12-15T17:00:00Z',
      items: [
        {
          id: 1,
          descripcion: 'Ceviche clásico',
          cantidad: 2,
          importe: 40,
          nota: 'poco ají',
          sinAcompanamientos: [{ id: 1, nombre: 'cebolla' }],
        },
        {
          id: 2,
          descripcion: 'Chicha morada · Vaso',
          cantidad: 1,
          importe: 6,
          nota: null,
          sinAcompanamientos: [],
        },
      ],
    },
  ],
};

async function prepararMozoConConfigYape(page: Page): Promise<void> {
  await page.addInitScript((s) => localStorage.setItem('cl.sesion', JSON.stringify(s)), SESION_MOZO);
  await page.route('**/config.json', (r) =>
    r.fulfill({
      json: {
        cocinaEsperaAmbarMin: 10,
        cocinaEsperaRojoMin: 20,
        avisoListoVisibleSeg: 30,
        tiempoRealRuta: '/ws',
        yapeTitular: 'Cevichería Lourdes',
        yapeNumero: '999 888 777',
        yapeQrRuta: '/qr-yape.png',
      },
    }),
  );
  await page.route('**/api/v1/cuentas/42', (r) => r.fulfill({ json: CUENTA_ABIERTA }));
}

test.describe('F-25 precuenta y constancia con QR de Yape', () => {
  for (const esquema of ['light', 'dark'] as const) {
    const tema = esquema === 'light' ? 'claro' : 'oscuro';
    test(`abre precuenta en /mozo/cuenta/42 (${tema}) con total, QR, pie legal y axe AA`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: esquema });
      await prepararMozoConConfigYape(page);

      await page.goto('/mozo/cuenta/42');
      await expect(page.getByRole('heading', { level: 1, name: 'Mesa 7' })).toBeVisible();

      await page.getByRole('button', { name: 'Precuenta / QR' }).click();

      const ticket = page.getByTestId('ticket-precuenta');
      await expect(ticket).toBeVisible();
      await expect(ticket).toContainText('CEVICHERÍA LOURDES');
      await expect(ticket).toContainText('Cuenta #42');
      await expect(ticket).toContainText('MESA 7');
      await expect(ticket).toContainText('Ceviche clásico');
      await expect(ticket).toContainText('sin cebolla · poco ají');
      await expect(ticket).toContainText('TOTAL A PAGAR');
      await expect(ticket).toContainText('46.00');
      await expect(ticket).toContainText('¿Pagas con Yape? Escanea aquí');
      await expect(ticket).toContainText('Cevichería Lourdes');
      await expect(ticket).toContainText('999 888 777');
      await expect(page.getByTestId('precuenta-pie-legal')).toContainText(
        'Ticket de control interno — No válido como comprobante de pago',
      );

      const qr = page.getByTestId('precuenta-qr');
      await expect(qr).toBeVisible();
      const cajaQr = await qr.boundingBox();
      expect(cajaQr!.width).toBeGreaterThanOrEqual(180);
      expect(cajaQr!.height).toBeGreaterThanOrEqual(180);

      await expect(page.getByRole('button', { name: 'Imprimir ticket' })).toBeVisible();
      await expectSinViolacionesGraves(page);

      await page.getByRole('button', { name: 'Cerrar' }).first().click();
      await expect(ticket).toBeHidden();
    });
  }
});
