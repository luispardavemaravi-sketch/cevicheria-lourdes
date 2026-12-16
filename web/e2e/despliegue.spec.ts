import { expect, test } from './base';

/**
 * F-02: el build servido por Nginx con la API detras (docker compose --profile full).
 * Solo tiene sentido contra el stack completo: sin E2E_BASE_URL (ng serve) no hay Nginx que probar.
 */
const contraStack = !!process.env['E2E_BASE_URL'];

test.describe('F-02 Nginx + API en el mismo origen', () => {
  test.skip(!contraStack, 'Requiere el stack de docker compose: E2E_BASE_URL=http://localhost');

  test('la app carga sin violaciones de CSP y lee /config.json generado por el contenedor', async ({
    page,
  }) => {
    const errores: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errores.push(msg.text());
    });
    page.on('pageerror', (err) => errores.push(err.message));

    const config = page.waitForResponse((r) => r.url().endsWith('/config.json'));
    await page.goto('/');
    const respuesta = await config;

    expect(respuesta.status()).toBe(200);
    expect(respuesta.headers()['cache-control']).toBe('no-store');
    expect(await respuesta.json()).toEqual({
      cocinaEsperaAmbarMin: expect.any(Number),
      cocinaEsperaRojoMin: expect.any(Number),
      avisoListoVisibleSeg: expect.any(Number),
      tiempoRealRuta: '/ws',
      yapeTitular: expect.any(String),
      yapeNumero: expect.any(String),
      yapeQrRuta: expect.any(String),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(errores).toEqual([]);
  });

  test('index.html sale con los headers de seguridad y sin cache', async ({ request }) => {
    const respuesta = await request.get('/');
    const headers = respuesta.headers();

    expect(headers['content-security-policy']).toContain("script-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['cache-control']).toBe('no-cache');
  });

  test('tema.js (tema antes de pintar, sin hash) se revalida en cada carga y lleva la CSP', async ({
    request,
  }) => {
    const respuesta = await request.get('/tema.js');
    const headers = respuesta.headers();

    expect(respuesta.status()).toBe(200);
    expect(headers['content-type']).toContain('javascript');
    expect(headers['cache-control']).toBe('no-cache');
    expect(headers['content-security-policy']).toContain("script-src 'self'");
  });

  test('una ruta profunda de la SPA devuelve index.html', async ({ request }) => {
    const respuesta = await request.get('/mozo/mesas');

    expect(respuesta.status()).toBe(200);
    expect(await respuesta.text()).toContain('<app-root>');
  });

  test('/api llega a la API por el mismo origen y responde ProblemDetail', async ({ request }) => {
    const respuesta = await request.get('/api/v1/productos');

    expect(respuesta.status()).toBe(401);
    expect(respuesta.headers()['content-type']).toContain('application/problem+json');
    expect((await respuesta.json()).code).toBe('NO_AUTENTICADO');
  });

  test('actuator no queda expuesto a la red local', async ({ request }) => {
    const respuesta = await request.get('/actuator/health');

    // Nginx no lo enruta a la API: cae en la SPA.
    expect(await respuesta.text()).toContain('<app-root>');
  });
});
