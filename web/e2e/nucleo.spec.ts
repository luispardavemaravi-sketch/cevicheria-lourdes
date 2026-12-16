import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test } from './base';

/**
 * F-04: guards, layouts por rol, menu de ADMIN, Salir e indicador de conexion. La sesion se siembra en
 * localStorage (el login real llega en F-05): ninguna pantalla de F-04 llama a la API.
 * Con CAPTURAS=1 guarda las capturas del PR en docs/capturas/F-04.
 */
type Rol = 'ADMIN' | 'MOZO' | 'COCINA';

const CARPETA = '../docs/capturas/F-04';
const NOMBRES: Record<Rol, string> = { ADMIN: 'Lourdes', MOZO: 'Diego', COCINA: 'Julio' };

async function conSesion(page: Page, rol: Rol): Promise<void> {
  await page.addInitScript(
    ([r, nombre]) =>
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token: 'jwt.e2e',
          usuarioId: 1,
          nombre,
          rol: r,
          expiraEn: '2099-01-01T00:00:00Z',
        }),
      ),
    [rol, NOMBRES[rol]] as const,
  );
}

async function expectSinDesborde(page: Page): Promise<void> {
  const desborde = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(desborde, 'nada se sale por la derecha').toBeLessThanOrEqual(0);
}

async function capturar(page: Page, info: TestInfo, nombre: string): Promise<void> {
  await esperarAnimaciones(page);
  const imagen = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await info.attach(nombre, { body: imagen, contentType: 'image/png' });
  if (process.env['CAPTURAS']) {
    mkdirSync(CARPETA, { recursive: true });
    await page.screenshot({ path: `${CARPETA}/${nombre}.png`, animations: 'disabled' });
  }
}

test.describe('F-04 guards', () => {
  test('sin sesion, un panel manda al login recordando a donde iba', async ({ page }) => {
    await page.goto('/caja');

    await expect(page).toHaveURL(/\/login\?volver=%2Fcaja$/);
  });

  for (const [rol, panel] of [
    ['MOZO', '/mozo'],
    ['COCINA', '/cocina'],
    ['ADMIN', '/caja'],
  ] as const) {
    test(`${rol} entra por la raiz a ${panel}`, async ({ page }) => {
      await conSesion(page, rol);

      await page.goto('/');

      await expect(page).toHaveURL(panel);
      await expect(page.getByRole('main')).toBeVisible();
    });
  }

  test('MOZO no entra a cocina: vuelve a sus mesas con un aviso', async ({ page }) => {
    await conSesion(page, 'MOZO');

    await page.goto('/cocina');

    await expect(page).toHaveURL('/mozo');
    await expect(page.getByRole('alert')).toContainText('Tu rol no tiene acceso a esa pantalla');
  });
});

test.describe('F-04 layouts', () => {
  test('ADMIN cambia de panel desde el menu y el panel actual queda marcado', async ({ page }) => {
    await conSesion(page, 'ADMIN');
    await page.goto('/caja');
    const menu = page.getByRole('navigation', { name: 'Paneles' });

    await expect(menu.getByRole('link', { name: 'Caja' })).toHaveAttribute('aria-current', 'page');
    await menu.getByRole('link', { name: 'Mozo' }).click();
    await expect(page).toHaveURL('/mozo');
    await expect(page.getByRole('heading', { level: 1, name: 'Mesas' })).toBeVisible();
    await menu.getByRole('link', { name: 'Admin' }).click();
    await expect(page).toHaveURL('/admin/reportes');
    await expect(menu.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
  });

  test('Salir borra la sesion: recargar ya no entra', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() =>
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token: 'jwt.e2e',
          usuarioId: 1,
          nombre: 'Julio',
          rol: 'COCINA',
          expiraEn: '2099-01-01T00:00:00Z',
        }),
      ),
    );
    await page.goto('/cocina');
    await expect(page.locator('html')).toHaveClass(/tema-cocina/);

    await page.getByRole('button', { name: 'Salir' }).click();

    await expect(page).toHaveURL('/login');
    await expect(page.locator('html')).not.toHaveClass(/tema-cocina/);
    expect(await page.evaluate(() => localStorage.getItem('cl.sesion'))).toBeNull();
    await page.goto('/cocina');
    await expect(page).toHaveURL(/\/login/);
  });

  test('el indicador muestra "Sin conexión" sin red y vuelve a "En línea"', async ({
    page,
    context,
  }) => {
    await conSesion(page, 'MOZO');
    await page.goto('/mozo');
    const indicador = page.locator('app-indicador-conexion');
    await expect(indicador).toHaveAttribute('data-estado', 'conectado');

    await context.setOffline(true);
    await expect(indicador).toHaveAttribute('data-estado', 'sin-conexion');
    await expect(indicador).toContainText('Sin conexión');

    await context.setOffline(false);
    await expect(indicador).toHaveAttribute('data-estado', 'conectado');
  });
});

test.describe('F-04 responsivo y accesibilidad', () => {
  // Fija el ancho a mano: basta un proyecto (tactil, sin isMobile, como responsivo.spec.ts).
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Basta un proyecto');

  const CASOS: readonly { rol: Rol; ruta: string; anchos: readonly number[] }[] = [
    { rol: 'MOZO', ruta: '/mozo', anchos: [360, 390, 768, 1024] },
    { rol: 'ADMIN', ruta: '/caja', anchos: [360, 390, 1024, 1440] },
    { rol: 'COCINA', ruta: '/cocina', anchos: [390, 1024, 1920] },
  ];

  for (const { rol, ruta, anchos } of CASOS) {
    for (const ancho of anchos) {
      test(`${rol} en ${ruta} a ${ancho} px: sin desborde y axe`, async ({ page }, info) => {
        await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 800 : 844 });
        await conSesion(page, rol);
        await page.goto(ruta);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

        await expectSinDesborde(page);
        await expect(page.getByRole('button', { name: 'Salir' })).toBeInViewport();
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `${rol.toLowerCase()}-${ancho}`);
      });
    }
  }

  test('con prefers-reduced-motion el indicador "Reconectando" no pulsa', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await conSesion(page, 'MOZO');
    await page.goto('/mozo');

    const iteraciones = await page.locator('app-indicador-conexion span span').evaluate((el) => {
      el.classList.add('animate-pulso');
      return getComputedStyle(el).animationIterationCount;
    });

    expect(iteraciones).toBe('1');
  });
});
