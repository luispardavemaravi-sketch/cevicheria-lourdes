import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test } from './base';

/**
 * Modo oscuro en todas las pantallas: sigue al sistema, boton sol/luna, eleccion por dispositivo, cocina siempre
 * oscuro, sin parpadeo al cargar y AA en ambos temas (axe) a 390 y 1440 px.
 * Corre en un solo proyecto (escritorio): cada caso fija su viewport. Con CAPTURAS=1 guarda las capturas del PR
 * en docs/capturas/tema-oscuro.
 */
type Rol = 'ADMIN' | 'MOZO' | 'COCINA';
type Tema = 'claro' | 'oscuro';

const CARPETA = '../docs/capturas/tema-oscuro';
/** Fondo de pagina de cada tema: espuma y marino-950. */
const FONDO: Record<Tema, string> = { claro: 'rgb(238, 245, 247)', oscuro: 'rgb(11, 18, 32)' };
const ANCHOS = [
  { ancho: 390, alto: 844 },
  { ancho: 1440, alto: 900 },
] as const;
const RUTA_LOGIN = '**/api/v1/auth/login';
/** Bundles de Angular (ng serve y build de produccion): sin ellos solo corre public/tema.js. */
const BUNDLES_ANGULAR = /\/(?:main|polyfills|chunk)[-.\w]*\.js(?:\?.*)?$/;

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'cocina-pantalla', 'cada caso fija su viewport');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

async function conSesion(page: Page, rol: Rol, nombre = 'Lourdes'): Promise<void> {
  await page.addInitScript(
    ([r, n]) =>
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token: 'jwt.e2e',
          usuarioId: 1,
          nombre: n,
          rol: r,
          expiraEn: '2099-01-01T00:00:00Z',
        }),
      ),
    [rol, nombre] as const,
  );
}

async function elegido(page: Page, tema: Tema): Promise<void> {
  await page.addInitScript((t) => localStorage.setItem('cl.tema', t), tema);
}

async function fondo(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
}

async function expectTema(page: Page, tema: Tema): Promise<void> {
  const html = page.locator('html');
  if (tema === 'oscuro') {
    await expect(html).toHaveClass(/tema-oscuro/);
  } else {
    await expect(html).not.toHaveClass(/tema-oscuro/);
  }
  await expect.poll(() => fondo(page)).toBe(FONDO[tema]);
}

async function capturar(page: Page, info: TestInfo, nombre: string): Promise<void> {
  await esperarAnimaciones(page);
  const imagen = await page.screenshot({ animations: 'disabled' });
  await info.attach(nombre, { body: imagen, contentType: 'image/png' });
  if (process.env['CAPTURAS']) {
    mkdirSync(CARPETA, { recursive: true });
    await page.screenshot({ path: `${CARPETA}/${nombre}.png`, animations: 'disabled' });
  }
}

test.describe('tema antes de pintar (public/tema.js, sin Angular)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(BUNDLES_ANGULAR, (ruta) => ruta.abort());
  });

  test('sistema oscuro: la pagina nace oscura, sin esperar a la app', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/login');

    await expectTema(page, 'oscuro');
    await expect(page.locator('app-login-vista')).toHaveCount(0);
  });

  test('sistema claro: nace clara', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/login');

    await expectTema(page, 'claro');
  });

  test('la eleccion del dispositivo manda sobre el sistema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await elegido(page, 'claro');
    await page.goto('/login');

    await expectTema(page, 'claro');
  });

  test('cocina nace oscura aunque el dispositivo haya elegido claro', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await elegido(page, 'claro');
    await page.goto('/cocina');

    await expectTema(page, 'oscuro');
    await expect(page.locator('html')).toHaveClass(/tema-cocina/);
  });

  test('con localStorage bloqueado sigue al sistema, sin errores', async ({ page }) => {
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.addInitScript(() => {
      Storage.prototype.getItem = () => {
        throw new DOMException('bloqueado', 'SecurityError');
      };
    });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/login');

    await expectTema(page, 'oscuro');
    expect(errores).toEqual([]);
  });
});

/** Menu del avatar en la cabecera de un panel. */
async function abrirMenuCuenta(page: Page): Promise<void> {
  await page.getByRole('button', { name: /cuenta y tema$/ }).click();
  await expect(page.locator('#menu-cuenta')).toBeVisible();
}

test.describe('eleccion de tema (Claro, Oscuro, Automatico)', () => {
  test('el boton del login cicla Automatico -> Claro -> Oscuro, lo recuerda y vuelve a Automatico', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/login');
    const boton = page.getByRole('button', { name: /^Tema:/ });
    await expect(boton).toHaveAccessibleName('Tema: Automático');
    await expectTema(page, 'oscuro');

    await boton.click();
    await expect(boton).toHaveAccessibleName('Tema: Claro');
    await expectTema(page, 'claro');
    expect(await page.evaluate(() => localStorage.getItem('cl.tema'))).toBe('claro');

    await boton.click();
    await expect(boton).toHaveAccessibleName('Tema: Oscuro');
    await page.reload();
    await expectTema(page, 'oscuro');
    await expect(boton).toHaveAccessibleName('Tema: Oscuro');

    await boton.click();
    await expect(boton).toHaveAccessibleName('Tema: Automático');
    expect(await page.evaluate(() => localStorage.getItem('cl.tema'))).toBeNull();
    await page.emulateMedia({ colorScheme: 'light' });
    await expectTema(page, 'claro');
  });

  test('sigue al sistema en vivo mientras no se elija', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/login');
    await expectTema(page, 'claro');

    await page.emulateMedia({ colorScheme: 'dark' });
    await expectTema(page, 'oscuro');
  });

  test('la barra del navegador (theme-color) toma el color del tema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/login');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0b1220');
  });

  test('la eleccion vale en los paneles: en mozo cambia y en el login sigue igual', async ({
    page,
  }) => {
    await conSesion(page, 'MOZO', 'Diego');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/mozo');

    await abrirMenuCuenta(page);
    const menu = page.locator('#menu-cuenta');
    await expect(menu.getByRole('radio', { name: /Automático/ })).toBeChecked();
    await menu.getByText('Oscuro', { exact: true }).click();
    await expectTema(page, 'oscuro');
    await expect(menu.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
    await expect(menu, 'elegir no cierra el menu').toBeVisible();
    await expectSinViolacionesGraves(page);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(page.getByRole('button', { name: /cuenta y tema$/ })).toBeFocused();
    await page.getByRole('button', { name: 'Salir' }).click();

    await expect(page).toHaveURL('/login');
    await expectTema(page, 'oscuro');
  });

  test('cocina es siempre oscura y su menu no elige tema; al salir vuelve la eleccion', async ({
    page,
  }) => {
    await conSesion(page, 'COCINA', 'Julio');
    await elegido(page, 'claro');
    await page.goto('/cocina');

    await expectTema(page, 'oscuro');
    await abrirMenuCuenta(page);
    await expect(page.locator('#menu-cuenta').getByRole('radio')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Salir' }).click();
    await expect(page).toHaveURL('/login');
    await expectTema(page, 'claro');
  });
});

test.describe('AA en ambos temas', () => {
  for (const { ancho, alto } of ANCHOS) {
    for (const tema of ['claro', 'oscuro'] as const) {
      test(`login ${ancho} px, ${tema}: axe y captura (tambien con error)`, async ({
        page,
      }, info) => {
        await page.setViewportSize({ width: ancho, height: alto });
        await page.emulateMedia({ colorScheme: tema === 'oscuro' ? 'dark' : 'light' });
        await page.route(RUTA_LOGIN, (ruta) =>
          ruta.fulfill({ status: 401, json: { code: 'CREDENCIALES_INVALIDAS' } }),
        );
        await page.goto('/login');
        await expectTema(page, tema);

        await expectSinViolacionesGraves(page);
        await capturar(page, info, `login-${ancho}-${tema}`);

        await page.getByLabel('Usuario').fill('diego');
        const teclado = page.getByRole('group', { name: 'Teclado numérico' });
        for (const d of '1234') {
          await teclado.getByRole('button', { name: d, exact: true }).click();
        }
        await expect(page.getByRole('alert')).toHaveText('Usuario o PIN incorrecto');
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `login-${ancho}-${tema}-error`);
      });

      for (const [rol, ruta] of [
        ['MOZO', '/mozo'],
        ['ADMIN', '/caja'],
        ['ADMIN', '/admin'],
      ] as const) {
        test(`${ruta} ${ancho} px, ${tema}: axe y captura`, async ({ page }, info) => {
          await page.setViewportSize({ width: ancho, height: alto });
          await conSesion(page, rol, rol === 'MOZO' ? 'Diego' : 'Lourdes');
          await elegido(page, tema);
          await page.goto(ruta);
          await expectTema(page, tema);
          await expect(page.locator(`#menu-cuenta input[value="${tema}"]`)).toBeChecked();

          await expectSinViolacionesGraves(page);
          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde, 'nada se sale por la derecha').toBeLessThanOrEqual(0);
          await capturar(page, info, `${ruta.slice(1)}-${ancho}-${tema}`);
        });
      }
    }
  }

  test('cocina 1440 px: axe y captura (siempre oscura)', async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await conSesion(page, 'COCINA', 'Julio');
    await page.goto('/cocina');
    await expectTema(page, 'oscuro');

    await expectSinViolacionesGraves(page);
    await capturar(page, info, 'cocina-1440-oscuro');
  });
});
