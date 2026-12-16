import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import { admin, hayStack, login } from './tiempo-real-apoyo';

/**
 * F-21 gestion de usuarios para ADMIN (`GET/POST /usuarios`, `PATCH /usuarios/{id}`, HU-02):
 * - Listado de activos e inactivos en /admin.
 * - Crear usuario, cambiar PIN con teclado oculto, desactivar/reactivar y manejo de 409 ULTIMO_ADMIN.
 * - Responsivo 390-1440 px claro/oscuro, prefers-reduced-motion y axe AA.
 */
const CARPETA = '../docs/capturas/F-21';

interface UsuarioMock {
  id: number;
  nombre: string;
  username: string;
  rol: 'ADMIN' | 'MOZO' | 'COCINA';
  activo: boolean;
}

const USUARIOS_BASE: UsuarioMock[] = [
  { id: 1, nombre: 'Lourdes', username: 'lourdes', rol: 'ADMIN', activo: true },
  { id: 2, nombre: 'Diego', username: 'diego', rol: 'MOZO', activo: true },
  { id: 3, nombre: 'Julio', username: 'julio', rol: 'COCINA', activo: false },
];

async function conSesion(
  page: Page,
  rol: 'ADMIN' | 'MOZO' = 'ADMIN',
  tema: 'claro' | 'oscuro' = 'claro',
): Promise<void> {
  await page.addInitScript(
    ([token, r, t]) => {
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token,
          usuarioId: r === 'ADMIN' ? 1 : 2,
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

test.describe('F-21 gestion de usuarios con API simulada', () => {
  test('MOZO no puede entrar a /admin y es redirigido a /mozo (RN-16)', async ({ page }) => {
    await conSesion(page, 'MOZO');
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/mozo$/);
  });

  test('ADMIN crea usuario, cambia PIN, desactiva/reactiva y maneja 409 ULTIMO_ADMIN y USUARIO_DUPLICADO', async ({
    page,
  }) => {
    await conSesion(page, 'ADMIN');
    let usuarios = USUARIOS_BASE.map((u) => ({ ...u }));

    await page.route('**/api/v1/usuarios?*', (r) =>
      r.fulfill({
        json: {
          contenido: usuarios,
          pagina: 0,
          tamano: 100,
          totalElementos: usuarios.length,
          totalPaginas: 1,
        },
      }),
    );
    await page.route('**/api/v1/usuarios', async (r) => {
      const body = r.request().postDataJSON() as {
        nombre: string;
        username: string;
        pin: string;
        rol: 'ADMIN' | 'MOZO' | 'COCINA';
      };
      if (usuarios.some((u) => u.username === body.username)) {
        await r.fulfill({ status: 409, json: { code: 'USUARIO_DUPLICADO' } });
        return;
      }
      const nuevo: UsuarioMock = {
        id: 4,
        nombre: body.nombre,
        username: body.username,
        rol: body.rol,
        activo: true,
      };
      usuarios = [...usuarios, nuevo];
      await r.fulfill({ status: 201, json: nuevo });
    });
    await page.route('**/api/v1/usuarios/*', async (r) => {
      const id = Number(new URL(r.request().url()).pathname.split('/').pop());
      const body = r.request().postDataJSON() as { activo?: boolean; pin?: string };
      const target = usuarios.find((u) => u.id === id);
      if (!target) {
        await r.fulfill({ status: 404, json: { code: 'USUARIO_NO_ENCONTRADO' } });
        return;
      }
      if (body.activo === false && target.rol === 'ADMIN') {
        await r.fulfill({ status: 409, json: { code: 'ULTIMO_ADMIN' } });
        return;
      }
      const actualizado = {
        ...target,
        activo: body.activo ?? target.activo,
      };
      usuarios = usuarios.map((u) => (u.id === id ? actualizado : u));
      await r.fulfill({ json: actualizado });
    });

    await page.goto('/admin/usuarios');
    await expect(page.getByTestId('resumen-usuarios')).toContainText('2 activos · 1 inactivo');

    // 1. Intentar desactivar al ultimo ADMIN -> alerta 409 ULTIMO_ADMIN
    await page.getByRole('button', { name: 'Desactivar a Lourdes' }).click();
    await expect(page.getByTestId('alerta-usuarios')).toContainText('último administrador');

    // 2. Intentar crear duplicado -> error dentro del dialogo; corregir y crear Ana
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    await page.getByLabel('Nombre completo').fill('Diego');
    await page.getByLabel('Usuario', { exact: true }).fill('diego');
    await page.getByLabel('PIN inicial (4 dígitos)').fill('1234');
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.getByTestId('error-crear-usuario')).toContainText('Ya existe un usuario');

    await page.getByLabel('Nombre completo').fill('Ana Pérez');
    await page.getByLabel('Usuario', { exact: true }).fill('Ana.P');
    await page.getByRole('button', { name: 'Cocina', exact: true }).click();
    await page.getByLabel('PIN inicial (4 dígitos)').fill('4826');
    await page.getByRole('button', { name: 'Crear usuario' }).click();

    await expect(page.getByTestId('lista-usuarios')).toContainText('Ana Pérez');
    await expect(page.getByTestId('lista-usuarios')).toContainText('@ana.p');

    // 3. Cambiar PIN a Diego con teclado numerico
    await page.getByRole('button', { name: 'Cambiar PIN de Diego' }).click();
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    for (const d of '9173') {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }
    await page.getByRole('button', { name: 'Guardar PIN' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    // 4. Desactivar a Diego y reactivar a Julio
    await page.getByRole('button', { name: 'Desactivar a Diego' }).click();
    await expect(page.getByTestId('usuario-2')).toContainText('Inactivo');
    await page.getByRole('button', { name: 'Reactivar a Julio' }).click();
    await expect(page.getByTestId('usuario-3')).toContainText('Activo');
  });

  test.describe('responsivo y prefers-reduced-motion con AA y capturas F-21', () => {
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
        test(`${ancho}x${alto} ${tema}: usuarios, dialogo crear y dialogo PIN sin desborde, >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize({ width: ancho, height: alto });
          await conSesion(page, 'ADMIN', tema);
          await page.route('**/api/v1/usuarios?*', (r) =>
            r.fulfill({
              json: {
                contenido: USUARIOS_BASE,
                pagina: 0,
                tamano: 100,
                totalElementos: USUARIOS_BASE.length,
                totalPaginas: 1,
              },
            }),
          );

          await page.goto('/admin/usuarios');
          await expect(page.getByTestId('lista-usuarios')).toBeVisible();
          const btnNuevo = page.getByRole('button', { name: 'Nuevo usuario' });
          expect((await btnNuevo.boundingBox())!.height).toBeGreaterThanOrEqual(48);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          ).toBeLessThanOrEqual(0);
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024 || ancho === 1440) {
            await capturar(page, info, `admin-usuarios-${ancho}-${tema}`);
          }

          await btnNuevo.click();
          await expect(page.getByLabel('Nombre completo')).toBeVisible();
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `admin-usuario-nuevo-${ancho}-${tema}`);
          }
          await page.getByRole('button', { name: 'Cancelar' }).click();

          await page.getByRole('button', { name: 'Cambiar PIN de Diego' }).click();
          await expect(page.getByRole('group', { name: 'Teclado numérico' })).toBeVisible();
          await expectSinViolacionesGraves(page);
          if (ancho === 390 || ancho === 1024) {
            await capturar(page, info, `admin-usuario-pin-${ancho}-${tema}`);
          }
        });
      }
    }
  });
});

test.describe('F-21 usuarios contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: datos compartidos');

  test('ADMIN crea usuario, verifica login inicial, cambia PIN (revoca PIN viejo), desactiva y prueba 409 ULTIMO_ADMIN', async ({
    page,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const nombre = `E2E User ${Date.now().toString(36)}`.slice(0, 24);
    const username = `e2e.usr.${Date.now().toString(36)}`;

    await page.addInitScript(
      (s) => localStorage.setItem('cl.sesion', JSON.stringify(s)),
      {
        token: sesionAdmin.token,
        usuarioId: sesionAdmin.usuarioId,
        nombre: sesionAdmin.nombre,
        rol: sesionAdmin.rol,
        expiraEn: sesionAdmin.expiraEn,
      },
    );

    await page.goto('/admin/usuarios');
    await expect(page.getByTestId('lista-usuarios')).toContainText(`@${admin.username}`);

    // 1. No deja desactivar al ultimo ADMIN (409 ULTIMO_ADMIN real)
    await page.getByRole('button', { name: `Desactivar a ${sesionAdmin.nombre}` }).click();
    await expect(page.getByTestId('alerta-usuarios')).toContainText('último administrador');

    // 2. Crear usuario nuevo desde UI y validar login con PIN inicial 1357
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    await page.getByLabel('Nombre completo').fill(nombre);
    await page.getByLabel('Usuario', { exact: true }).fill(username);
    await page.getByRole('button', { name: 'Mozo', exact: true }).click();
    await page.getByLabel('PIN inicial (4 dígitos)').fill('1357');
    await page.getByRole('button', { name: 'Crear usuario' }).click();

    await expect(page.getByTestId('lista-usuarios')).toContainText(`@${username}`);
    const loginInicial = await request.post('/api/v1/auth/login', {
      data: { username, pin: '1357' },
    });
    expect(loginInicial.status()).toBe(200);

    // 3. Cambiar PIN a 2468 desde UI -> viejo falla (401) y nuevo entra (200)
    await page.getByRole('button', { name: `Cambiar PIN de ${nombre}` }).click();
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    for (const d of '2468') {
      await teclado.getByRole('button', { name: d, exact: true }).click();
    }
    await page.getByRole('button', { name: 'Guardar PIN' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    const loginViejo = await request.post('/api/v1/auth/login', {
      data: { username, pin: '1357' },
    });
    expect(loginViejo.status()).toBe(401);
    const loginNuevo = await request.post('/api/v1/auth/login', {
      data: { username, pin: '2468' },
    });
    expect(loginNuevo.status()).toBe(200);

    // 4. Desactivar usuario y verificar que ya no puede entrar (401)
    await page.getByRole('button', { name: `Desactivar a ${nombre}` }).click();
    await expect(
      page.locator('li').filter({ hasText: `@${username}` }),
    ).toContainText('Inactivo');

    const loginInactivo = await request.post('/api/v1/auth/login', {
      data: { username, pin: '2468' },
    });
    expect(loginInactivo.status()).toBe(401);
  });
});
