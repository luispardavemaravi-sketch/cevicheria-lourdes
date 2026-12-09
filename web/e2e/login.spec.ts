import { mkdirSync } from 'node:fs';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test } from './base';

/**
 * F-05 login.
 *  - "con la API simulada": /auth/login lo responde page.route; corre en ng serve y contra el stack.
 *  - "contra el stack real": E2E_BASE_URL + E2E_ADMIN_USERNAME/E2E_ADMIN_PIN (el primer ADMIN del .env). Crea
 *    sus propios usuarios (MOZO, COCINA y uno para bloquear) con un sufijo unico: nunca bloquea al ADMIN real.
 * Con CAPTURAS=1 guarda las capturas del PR en docs/capturas/F-05.
 */
const CARPETA = '../docs/capturas/F-05';
const RUTA_LOGIN = '**/api/v1/auth/login';

function respuesta(rol: 'ADMIN' | 'MOZO' | 'COCINA', nombre = 'Lourdes'): object {
  return {
    token: 'jwt.e2e',
    tipo: 'Bearer',
    expiraEn: '2099-01-01T00:00:00Z',
    usuarioId: 1,
    nombre,
    rol,
  };
}

async function escribirUsuario(page: Page, usuario: string): Promise<void> {
  await page.getByLabel('Usuario').fill(usuario);
}

async function escribirPin(page: Page, pin: string): Promise<void> {
  const teclado = page.getByRole('group', { name: 'Teclado numérico' });
  for (const d of pin) {
    await teclado.getByRole('button', { name: d, exact: true }).click();
  }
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

test.describe('F-05 login con la API simulada', () => {
  test('carga en espanol, con la fuente local, sin pedir nada a internet y pasa axe', async ({
    page,
  }) => {
    const externas: string[] = [];
    page.on('request', (req) => {
      const { hostname } = new URL(req.url());
      if (!['localhost', '127.0.0.1', '192.168.0.102'].includes(hostname)) {
        externas.push(req.url());
      }
    });

    await page.goto('/');

    await expect(page).toHaveURL('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Bienvenido' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect
      .poll(() => page.evaluate(() => document.fonts.check('16px "Inter Variable"')))
      .toBe(true);
    expect(externas).toEqual([]);
    await expectSinViolacionesGraves(page);
  });

  test('el 4.o digito envia solo; nunca registra ni muestra el PIN; va al panel del rol', async ({
    page,
  }) => {
    const consola: string[] = [];
    page.on('console', (m) => consola.push(m.text()));
    let cuerpo: unknown;
    await page.route(RUTA_LOGIN, async (ruta) => {
      cuerpo = ruta.request().postDataJSON();
      await ruta.fulfill({ json: respuesta('MOZO', 'Diego') });
    });
    await page.goto('/login');

    await escribirUsuario(page, 'Diego');
    await escribirPin(page, '4826');

    await expect(page).toHaveURL('/mozo');
    expect(cuerpo).toEqual({ username: 'diego', pin: '4826' });
    expect(consola.join('\n')).not.toContain('4826');
    // El nombre sale en el avatar de la cabecera (y otra vez dentro de su menu, cerrado).
    await expect(page.getByRole('button', { name: /^Diego Mozo/ })).toBeVisible();
  });

  test('recuerda al ultimo usuario: la siguiente vez solo pide el PIN', async ({ page }) => {
    await page.route(RUTA_LOGIN, (ruta) => ruta.fulfill({ json: respuesta('ADMIN') }));
    await page.goto('/login');
    await escribirUsuario(page, 'mama');
    await escribirPin(page, '0000');
    await expect(page).toHaveURL('/caja');

    await page.getByRole('button', { name: 'Salir' }).click();

    await expect(page).toHaveURL('/login');
    await expect(page.getByLabel('Usuario')).toHaveCount(0);
    await expect(page.getByText('Administración')).toBeVisible();
    await page.getByRole('button', { name: 'Cambiar de usuario' }).click();
    await expect(page.getByLabel('Usuario')).toBeFocused();
  });

  test('401: "Usuario o PIN incorrecto", sacude y borra los puntos', async ({ page }) => {
    await page.route(RUTA_LOGIN, (ruta) =>
      ruta.fulfill({ status: 401, json: { code: 'CREDENCIALES_INVALIDAS' } }),
    );
    await page.goto('/login');
    await escribirUsuario(page, 'mama');

    await escribirPin(page, '9999');

    await expect(page.getByRole('alert')).toHaveText('Usuario o PIN incorrecto');
    await expect(page.locator('app-indicador-pin [data-lleno]')).toHaveCount(0);
    await expect(page).toHaveURL('/login');
  });

  test('423: muestra los minutos que faltan', async ({ page }) => {
    await page.route(RUTA_LOGIN, (ruta) =>
      ruta.fulfill({
        status: 423,
        json: {
          code: 'USUARIO_BLOQUEADO',
          detail: 'Usuario bloqueado por intentos fallidos. Intenta de nuevo en 3 minutos',
        },
      }),
    );
    await page.goto('/login');
    await escribirUsuario(page, 'mama');

    await escribirPin(page, '9999');

    await expect(page.getByRole('alert')).toHaveText(
      'Usuario bloqueado por intentos fallidos. Intenta de nuevo en 3 minutos',
    );
  });

  test('503: mantiene el PIN y "Entrar" reintenta', async ({ page }) => {
    let intentos = 0;
    await page.route(RUTA_LOGIN, (ruta) =>
      ++intentos === 1
        ? ruta.fulfill({ status: 503, json: { code: 'SERVICIO_NO_DISPONIBLE' } })
        : ruta.fulfill({ json: respuesta('COCINA', 'Julio') }),
    );
    await page.goto('/login');
    await escribirUsuario(page, 'julio');
    await escribirPin(page, '1111');

    await expect(page.getByRole('alert')).toContainText('El sistema no responde');
    await expect(page.locator('app-indicador-pin [data-lleno]')).toHaveCount(4);
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL('/cocina');
  });

  test.describe('responsivo', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1024,
      'Basta un proyecto: fija el ancho a mano',
    );

    for (const ancho of [360, 390, 768, 1024, 1440, 1920]) {
      test(`login a ${ancho} px: ${ancho >= 1024 ? 'dividido' : 'apilado'}, sin desborde y axe`, async ({
        page,
      }, info) => {
        await page.setViewportSize({ width: ancho, height: ancho >= 1024 ? 900 : 844 });
        await page.goto('/login');
        await expect(page.getByRole('heading', { level: 1, name: 'Bienvenido' })).toBeVisible();

        const desborde = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(desborde).toBeLessThanOrEqual(0);
        const tarjetasDeVidrio = page.getByText('Funciona sin internet');
        await (ancho >= 1024
          ? expect(tarjetasDeVidrio).toBeVisible()
          : expect(tarjetasDeVidrio).toBeHidden());
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `login-${ancho}`);
      });
    }

    /** Celulares reales del local (fix tras probar en un Xiaomi 14T). 375x667 es el peor caso. */
    const CELULARES = [
      { nombre: 'redmi-14c', width: 360, height: 800 },
      { nombre: 'iphone-13', width: 390, height: 844 },
      { nombre: 'xiaomi-14t', width: 393, height: 873 },
      { nombre: 'iphone-se', width: 375, height: 667 },
    ] as const;

    for (const celular of CELULARES) {
      test(`${celular.nombre} ${celular.width}x${celular.height}: sin scroll, teclas >= 64 px y aire arriba y abajo`, async ({
        page,
      }, info) => {
        await page.setViewportSize({ width: celular.width, height: celular.height });
        await page.route(RUTA_LOGIN, (ruta) =>
          ruta.fulfill({
            status: 423,
            json: {
              code: 'USUARIO_BLOQUEADO',
              detail: 'Usuario bloqueado por intentos fallidos. Intenta de nuevo en 5 minutos',
            },
          }),
        );

        const revisar = async (estado: string): Promise<void> => {
          await esperarAnimaciones(page);
          const medidas = await page.evaluate(() => {
            const teclas = [
              ...document.querySelectorAll('[aria-label="Teclado numérico"] button'),
            ].map((b) => b.getBoundingClientRect());
            const entrar = [...document.querySelectorAll('button')]
              .find((b) => b.textContent?.trim() === 'Entrar')!
              .getBoundingClientRect();
            const contenido = document.querySelector('main > div')!.getBoundingClientRect();
            // La hoja (main) sube 24 px sobre la franja con su borde redondeado: el aire se mide desde su borde.
            const hoja = document.querySelector('main')!.getBoundingClientRect();
            return {
              sobra: document.documentElement.scrollHeight - window.innerHeight,
              teclaMinima: Math.min(...teclas.map((t) => Math.min(t.height, t.width))),
              bajoEntrar: window.innerHeight - entrar.bottom,
              sobreTitulo: contenido.top - hoja.top,
            };
          });
          expect(medidas.sobra, `${estado}: sin scroll`).toBeLessThanOrEqual(0);
          expect(medidas.teclaMinima, `${estado}: teclas >= 64 px`).toBeGreaterThanOrEqual(64);
          expect(
            medidas.bajoEntrar,
            `${estado}: Entrar no queda contra el borde`,
          ).toBeGreaterThanOrEqual(20);
          expect(medidas.sobreTitulo, `${estado}: aire bajo la franja`).toBeGreaterThanOrEqual(20);
          await capturar(page, info, `${celular.nombre}-${estado}`);
        };

        await page.goto('/login');
        await expect(page.getByRole('heading', { level: 1, name: 'Bienvenido' })).toBeVisible();
        await revisar('campo');

        await escribirUsuario(page, 'mama');
        await escribirPin(page, '9999');
        await expect(page.getByRole('alert')).toContainText('Intenta de nuevo en 5 minutos');
        await revisar('error');

        await page.evaluate(() =>
          localStorage.setItem(
            'cl.ultimo-usuario',
            JSON.stringify({ username: 'mama', nombre: 'Lourdes', rol: 'ADMIN' }),
          ),
        );
        await page.reload();
        await expect(page.getByRole('button', { name: 'Cambiar de usuario' })).toBeVisible();
        await revisar('recordado');
      });
    }

    /** Celulares de los mozos, en claro y en oscuro: subtitulo a la vista, Entrar sin scroll y aire parejo. */
    for (const { width, height } of [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 393, height: 873 },
      { width: 430, height: 932 },
    ]) {
      for (const esquema of ['light', 'dark'] as const) {
        test(`${width}x${height} ${esquema === 'light' ? 'claro' : 'oscuro'}: subtitulo visible, Entrar en pantalla y aire parejo`, async ({
          page,
        }) => {
          await page.emulateMedia({ colorScheme: esquema });
          await page.setViewportSize({ width, height });
          await page.goto('/login');
          const titulo = page.getByRole('heading', { level: 1, name: 'Bienvenido' });
          await expect(titulo).toBeVisible();
          await esperarAnimaciones(page);

          // No basta toBeVisible: sr-only (1 px recortado) tambien cuenta como visible.
          const subtitulo = page.getByText('Escribe tu usuario y tu PIN de 4 dígitos.');
          await expect(subtitulo).toBeInViewport({ ratio: 1 });
          expect((await subtitulo.boundingBox())!.height).toBeGreaterThanOrEqual(16);
          await expect(page.getByRole('button', { name: 'Entrar' })).toBeInViewport({ ratio: 1 });

          const aire = await page.evaluate(() => {
            const hoja = document.querySelector('main')!.getBoundingClientRect();
            const h1 = document.querySelector('h1')!.getBoundingClientRect();
            const entrar = [...document.querySelectorAll('button')]
              .find((b) => b.textContent?.trim() === 'Entrar')!
              .getBoundingClientRect();
            return { arriba: h1.top - hoja.top, abajo: window.innerHeight - entrar.bottom };
          });
          // env(safe-area-inset-bottom) es 0 en Chromium: el aire de arriba y el de abajo deben coincidir.
          expect(Math.abs(aire.arriba - aire.abajo), JSON.stringify(aire)).toBeLessThanOrEqual(4);
        });
      }
    }

    test('Limpiar queda junto al 0 y el borde de abajo respeta la barra de gestos', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/login');
      const teclado = page.getByRole('group', { name: 'Teclado numérico' });
      const limpiar = await teclado.getByRole('button', { name: 'Limpiar' }).boundingBox();
      const cero = await teclado.getByRole('button', { name: '0', exact: true }).boundingBox();
      expect(Math.round(limpiar!.y)).toBe(Math.round(cero!.y));

      // env(safe-area-inset-bottom) es 0 en Chromium: queda el minimo de 1,25 rem (20 px) del calc().
      const relleno = await page
        .getByRole('main')
        .evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
      expect(relleno).toBeGreaterThanOrEqual(20);
    });
  });

  test('iPhone: "Añadir a inicio" abre a pantalla completa y tiene icono', async ({
    page,
    request,
  }) => {
    await page.goto('/login');

    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
      'content',
      'yes',
    );
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
      'content',
      /viewport-fit=cover/,
    );
    const icono = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    const respuesta = await request.get(`/${icono}`);
    expect(respuesta.status()).toBe(200);
    expect(respuesta.headers()['content-type']).toContain('image/png');
  });
});

test.describe('F-05 login contra el stack real', () => {
  const admin = {
    username: process.env['E2E_ADMIN_USERNAME'] ?? '',
    pin: process.env['E2E_ADMIN_PIN'] ?? '',
  };
  test.skip(
    !process.env['E2E_BASE_URL'] || !admin.username || !admin.pin,
    'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN',
  );
  test.describe.configure({ mode: 'serial' });

  const PIN = '2580';
  let sufijo = '';

  async function crearUsuario(
    request: APIRequestContext,
    username: string,
    rol: 'MOZO' | 'COCINA',
  ): Promise<void> {
    const login = await request.post('/api/v1/auth/login', { data: admin });
    expect(login.status(), 'login del ADMIN de prueba').toBe(200);
    const { token } = (await login.json()) as { token: string };
    const creado = await request.post('/api/v1/usuarios', {
      headers: { Authorization: `Bearer ${token}` },
      data: { nombre: `E2E ${rol}`, username, pin: PIN, rol },
    });
    expect(creado.status(), `crear ${username}`).toBe(201);
  }

  test.beforeAll(async ({ request }, info) => {
    // Unico por corrida y proyecto: los usuarios no se borran (solo se desactivan) y los proyectos corren a la vez.
    sufijo = `${info.project.name.slice(0, 3)}${Date.now().toString(36)}`.toLowerCase();
    await crearUsuario(request, `e2e.mozo.${sufijo}`, 'MOZO');
    await crearUsuario(request, `e2e.cocina.${sufijo}`, 'COCINA');
    await crearUsuario(request, `e2e.bloq.${sufijo}`, 'MOZO');
  });

  test('ADMIN entra a la caja', async ({ page }) => {
    await page.goto('/login');
    await escribirUsuario(page, admin.username);
    await escribirPin(page, admin.pin);

    await expect(page).toHaveURL('/caja');
    await expect(page.getByRole('navigation', { name: 'Paneles' })).toBeVisible();
  });

  test('MOZO entra a sus mesas', async ({ page }) => {
    await page.goto('/login');
    await escribirUsuario(page, `e2e.mozo.${sufijo}`);
    await escribirPin(page, PIN);

    await expect(page).toHaveURL('/mozo');
    await expect(page.getByRole('button', { name: /^E2E MOZO Mozo/ })).toBeVisible();
  });

  test('COCINA entra a la cola, con el tema oscuro', async ({ page }) => {
    await page.goto('/login');
    await escribirUsuario(page, `e2e.cocina.${sufijo}`);
    await escribirPin(page, PIN);

    await expect(page).toHaveURL('/cocina');
    await expect(page.locator('html')).toHaveClass(/tema-cocina/);
  });

  test('PIN incorrecto', async ({ page }) => {
    await page.goto('/login');
    await escribirUsuario(page, `e2e.mozo.${sufijo}`);
    await escribirPin(page, '0001');

    await expect(page.getByRole('alert')).toHaveText('Usuario o PIN incorrecto');
    await expect(page).toHaveURL('/login');
  });

  test('5 PIN incorrectos seguidos bloquean al usuario y muestran los minutos', async ({
    page,
  }, info) => {
    await page.goto('/login');
    await escribirUsuario(page, `e2e.bloq.${sufijo}`);
    const alerta = page.getByRole('alert');

    for (let i = 1; i <= 4; i++) {
      await escribirPin(page, '0001');
      await expect(alerta).toHaveText('Usuario o PIN incorrecto');
      await expect(page.locator('app-indicador-pin [data-lleno]')).toHaveCount(0);
    }
    await escribirPin(page, '0001');

    await expect(alerta).toHaveText(
      /Usuario bloqueado por intentos fallidos\. Intenta de nuevo en \d+ minutos?\s*$/,
    );
    await capturar(page, info, `login-bloqueado-${page.viewportSize()?.width ?? 0}`);

    // Ni el PIN correcto entra mientras dura el bloqueo.
    await escribirPin(page, PIN);
    await expect(alerta).toContainText('Usuario bloqueado');
    await expect(page).toHaveURL('/login');
  });
});
