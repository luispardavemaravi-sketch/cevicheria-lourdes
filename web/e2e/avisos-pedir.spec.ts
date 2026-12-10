import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, mesasLibres, test, TOKEN_FALSO } from './base';
import { abrirPanel, admin, crearMozo, hayStack, login } from './tiempo-real-apoyo';

/**
 * F-12 avisos de insumo en modo pedir (HU-28, RN-19).
 *  - Con API simulada: cuadricula en /mozo y /caja, orden de insumos, estados visuales (gris, rojo NORMAL,
 *    rojo URGENTE con chip y parpadeo, ambar PREPARANDO, verde LISTO), vencimiento visual con HoraServidor y
 *    AVISO_LISTO_VISIBLE_SEG, toque NORMAL -> URGENTE (RN-19), mensajes sin llamada en URGENTE/PREPARANDO,
 *    bloqueo durante envio, 409 AVISO_YA_PENDIENTE, vacio y reintento de error, prefers-reduced-motion y
 *    responsivo 390-1440 px claro/oscuro con axe AA.
 *  - Contra el stack: /mozo pide insumo -> llega en vivo a /caja -> /caja escala a URGENTE -> API pasa
 *    PREPARANDO y LISTO -> /mozo y /caja se actualizan por /topic/avisos sin recargar.
 */
const CARPETA = '../docs/capturas/F-12';
const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

const INSUMOS_BASE = [
  { id: 1, nombre: 'Ceviche', orden: 1, activo: true },
  { id: 2, nombre: 'Jugo de ceviche', orden: 2, activo: true },
  { id: 3, nombre: 'Pescado de ceviche', orden: 3, activo: true },
  { id: 4, nombre: 'Cancha', orden: 4, activo: true },
  { id: 5, nombre: 'Camote', orden: 5, activo: true },
  { id: 6, nombre: 'Chicharrón', orden: 6, activo: true },
];

const AVISOS_BASE = [
  {
    id: 10,
    insumoId: 2,
    insumo: 'Jugo de ceviche',
    prioridad: 'NORMAL',
    estado: 'PENDIENTE',
    creadoEn: '2026-12-08T14:58:00Z',
    listoEn: null,
  },
  {
    id: 11,
    insumoId: 3,
    insumo: 'Pescado de ceviche',
    prioridad: 'URGENTE',
    estado: 'PENDIENTE',
    creadoEn: '2026-12-08T14:57:00Z',
    listoEn: null,
  },
  {
    id: 12,
    insumoId: 4,
    insumo: 'Cancha',
    prioridad: 'URGENTE',
    estado: 'PREPARANDO',
    creadoEn: '2026-12-08T14:56:00Z',
    listoEn: null,
  },
  {
    id: 13,
    insumoId: 5,
    insumo: 'Camote',
    prioridad: 'NORMAL',
    estado: 'LISTO',
    creadoEn: '2026-12-08T14:55:00Z',
    listoEn: '2026-12-08T14:59:50Z',
  },
];

function pagina(contenido: object[]): object {
  return {
    contenido,
    pagina: 0,
    tamano: 100,
    totalElementos: contenido.length,
    totalPaginas: contenido.length > 0 ? 1 : 0,
  };
}

async function conSesion(
  page: Page,
  rol: 'MOZO' | 'ADMIN',
  tema: 'claro' | 'oscuro' = 'claro',
): Promise<void> {
  await page.addInitScript(
    ([token, r, t]) => {
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token,
          usuarioId: 1,
          nombre: r === 'MOZO' ? 'Diego' : 'Lourdes',
          rol: r,
          expiraEn: '2099-01-01T00:00:00Z',
        }),
      );
      localStorage.setItem('cl.tema', t);
    },
    [TOKEN_FALSO, rol, tema] as const,
  );
}

async function simularCatalogoYAvisos(
  page: Page,
  obtenerAvisos: () => object[],
  insumos: object[] = INSUMOS_BASE,
  horaServidor = HORA_SERVIDOR,
): Promise<void> {
  await page.route('**/api/v1/mesas', (r) =>
    r.fulfill({ json: mesasLibres(), headers: { Date: horaServidor } }),
  );
  await page.route('**/api/v1/cuentas?*', (r) =>
    r.fulfill({ json: pagina([]), headers: { Date: horaServidor } }),
  );
  await page.route('**/api/v1/insumos', (r) =>
    r.fulfill({ json: pagina(insumos), headers: { Date: horaServidor } }),
  );
  await page.route('**/api/v1/avisos?*', (r) =>
    r.fulfill({ json: pagina(obtenerAvisos()), headers: { Date: horaServidor } }),
  );
}

async function capturar(page: Page, info: TestInfo, nombre: string): Promise<void> {
  await esperarAnimaciones(page);
  const imagen = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await info.attach(nombre, { body: imagen, contentType: 'image/png' });
  if (process.env['CAPTURAS']) {
    mkdirSync(CARPETA, { recursive: true });
    await page.screenshot({ path: `${CARPETA}/${nombre}.png`, fullPage: true, animations: 'disabled' });
  }
}

test.describe('F-12 avisos en modo pedir con API simulada', () => {
  test('pinta los insumos en orden y los cuatro estados en /mozo y /caja', async ({ page }) => {
    await conSesion(page, 'MOZO');
    await simularCatalogoYAvisos(page, () => AVISOS_BASE);

    await page.goto('/mozo');
    const cuadricula = page.getByTestId('cuadricula-avisos');
    await expect(cuadricula).toBeVisible();
    const botones = cuadricula.getByRole('button');
    await expect(botones).toHaveCount(6);
    await expect(botones.nth(0)).toContainText('Ceviche');
    await expect(botones.nth(0)).toContainText('Sin aviso');
    await expect(botones.nth(1)).toContainText('Jugo de ceviche');
    await expect(botones.nth(1)).toContainText('Pedido a cocina');
    await expect(botones.nth(1).getByTestId('chip-urgente')).toHaveCount(0);
    await expect(botones.nth(2)).toContainText('Pescado de ceviche');
    await expect(botones.nth(2)).toContainText('Pedido a cocina');
    await expect(botones.nth(2).getByTestId('chip-urgente')).toHaveClass(/animate-parpadeo/);
    await expect(botones.nth(3)).toContainText('Cancha');
    await expect(botones.nth(3)).toContainText('Cocina preparando');
    await expect(botones.nth(3).getByTestId('chip-urgente')).not.toHaveClass(/animate-parpadeo/);
    await expect(botones.nth(4)).toContainText('Camote');
    await expect(botones.nth(4)).toContainText('Listo');
    await expect(botones.nth(5)).toContainText('Chicharrón');
    await expect(botones.nth(5)).toContainText('Sin aviso');

    await conSesion(page, 'ADMIN');
    await page.goto('/caja');
    await expect(page.getByTestId('cuadricula-avisos').getByRole('button')).toHaveCount(6);
    await expectSinViolacionesGraves(page);
  });

  test('tocar envia NORMAL, segundo toque escala a URGENTE (RN-19), bloquea durante el envio y URGENTE/PREPARANDO solo muestran aviso', async ({
    page,
  }) => {
    let avisos = [...AVISOS_BASE];
    const peticiones: { insumoId: number; prioridad: string }[] = [];
    let liberar!: () => void;

    await conSesion(page, 'ADMIN');
    await simularCatalogoYAvisos(page, () => avisos);
    await page.route('**/api/v1/avisos', async (r) => {
      if (r.request().method() !== 'POST') {
        await r.fallback();
        return;
      }
      const cuerpo = r.request().postDataJSON() as { insumoId: number; prioridad: string };
      peticiones.push(cuerpo);
      if (peticiones.length === 1) {
        await new Promise<void>((res) => {
          liberar = res;
        });
      }
      const creado = {
        id: 20 + peticiones.length,
        insumoId: cuerpo.insumoId,
        insumo: 'Ceviche',
        prioridad: cuerpo.prioridad,
        estado: 'PENDIENTE',
        creadoEn: '2026-12-08T15:00:00Z',
        listoEn: null,
      };
      avisos = [creado, ...avisos.filter((a) => a.insumoId !== cuerpo.insumoId)];
      await r.fulfill({
        status: cuerpo.prioridad === 'NORMAL' ? 201 : 200,
        json: creado,
        headers: { Date: HORA_SERVIDOR },
      });
    });

    await page.goto('/caja');
    const ceviche = page.getByTestId('cuadricula-avisos').getByRole('button', { name: /^Ceviche/ });
    await ceviche.click();
    await expect(ceviche).toBeDisabled();
    await expect(ceviche).toHaveAttribute('aria-busy', 'true');
    liberar();

    await expect(ceviche).toContainText('Pedido a cocina');
    await expect(page.getByText('Ceviche: cocina avisada')).toBeVisible();
    await expect(ceviche).toBeEnabled();

    // Segundo toque en rojo NORMAL -> escala a URGENTE (RN-19).
    await ceviche.click();
    await expect(ceviche.getByTestId('chip-urgente')).toBeVisible();
    await expect(page.getByText('Ceviche: ahora es urgente')).toBeVisible();

    // Ya URGENTE o PREPARANDO -> solo muestra toast, sin POST.
    await ceviche.click();
    await expect(page.getByText('Ceviche: ya está como urgente')).toBeVisible();

    const cancha = page.getByTestId('cuadricula-avisos').getByRole('button', { name: /^Cancha/ });
    await cancha.click();
    await expect(page.getByText('Cancha: cocina ya lo está preparando')).toBeVisible();

    // Verde LISTO vuelve a enviar NORMAL.
    const camote = page.getByTestId('cuadricula-avisos').getByRole('button', { name: /^Camote/ });
    await camote.click();
    await expect(page.getByText('Camote: cocina avisada')).toBeVisible();

    expect(peticiones).toEqual([
      { insumoId: 1, prioridad: 'NORMAL' },
      { insumoId: 1, prioridad: 'URGENTE' },
      { insumoId: 5, prioridad: 'NORMAL' },
    ]);
  });

  test('el verde de LISTO caduca tras AVISO_LISTO_VISIBLE_SEG medido con HoraServidor y maneja 409/error/vacio', async ({
    page,
  }) => {
    const porExpirar = [
      {
        id: 30,
        insumoId: 5,
        insumo: 'Camote',
        prioridad: 'NORMAL',
        estado: 'LISTO',
        creadoEn: '2026-12-08T14:58:00Z',
        // Con HoraServidor 15:00:00Z faltan ~1.5 s para cumplir los 30 s por defecto.
        listoEn: '2026-12-08T14:59:31.500Z',
      },
    ];
    await conSesion(page, 'MOZO');
    await simularCatalogoYAvisos(page, () => porExpirar);
    await page.route('**/api/v1/avisos', (r) =>
      r.request().method() === 'POST'
        ? r.fulfill({
            status: 409,
            json: { code: 'AVISO_YA_PENDIENTE', detail: 'Ya existe' },
            headers: { Date: HORA_SERVIDOR },
          })
        : r.fallback(),
    );

    await page.goto('/mozo');
    const camote = page.getByTestId('cuadricula-avisos').getByRole('button', { name: /^Camote/ });
    await expect(camote).toContainText('Listo');
    // Espera el tic visual (~1 s) hasta que supere 30 s de HoraServidor y vuelva a gris.
    await expect(camote).toContainText('Sin aviso', { timeout: 4000 });

    const ceviche = page.getByTestId('cuadricula-avisos').getByRole('button', { name: /^Ceviche/ });
    await ceviche.click();
    await expect(page.getByText('Ese insumo ya fue pedido')).toBeVisible();
  });

  test('sin insumos muestra estado vacio y un fallo permite reintentar', async ({ page }) => {
    await conSesion(page, 'ADMIN');
    await page.route('**/api/v1/insumos', (r) => r.fulfill({ status: 500, json: { code: 'ERROR_INTERNO' } }));
    await page.route('**/api/v1/avisos?*', (r) => r.fulfill({ json: pagina([]), headers: { Date: HORA_SERVIDOR } }));

    await page.goto('/caja');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();

    await page.unroute('**/api/v1/insumos');
    await page.route('**/api/v1/insumos', (r) =>
      r.fulfill({ json: pagina([]), headers: { Date: HORA_SERVIDOR } }),
    );
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText('No hay insumos para avisar')).toBeVisible();
  });

  test('con prefers-reduced-motion el chip URGENTE no parpadea y conserva texto, icono y AA', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await conSesion(page, 'MOZO');
    await simularCatalogoYAvisos(page, () => AVISOS_BASE);

    await page.goto('/mozo');
    const chip = page.getByTestId('chip-urgente').first();
    await expect(chip).toBeVisible();
    const animacion = await chip.evaluate((el) => getComputedStyle(el).animationName);
    expect(animacion).toBe('none');
    await expectSinViolacionesGraves(page);
  });

  test.describe('responsivo 390-1440 px claro/oscuro con AA', () => {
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
        test(`caja ${ancho}x${alto} ${tema}: sin desborde, objetivos >= 48 px y axe AA`, async ({
          page,
        }, info) => {
          await page.setViewportSize({ width: ancho, height: alto });
          await conSesion(page, 'ADMIN', tema);
          await simularCatalogoYAvisos(page, () => AVISOS_BASE);

          await page.goto('/caja');
          const cuadricula = page.getByTestId('cuadricula-avisos');
          await expect(cuadricula.getByRole('button')).toHaveCount(6);

          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde).toBeLessThanOrEqual(0);
          const botones = await cuadricula.getByRole('button').all();
          for (const b of botones) {
            const caja = await b.boundingBox();
            expect(caja!.height).toBeGreaterThanOrEqual(48);
          }
          await expectSinViolacionesGraves(page);
          await capturar(page, info, `caja-avisos-${ancho}-${tema}`);
        });
      }
    }
  });
});

test.describe('F-12 avisos en modo pedir contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: insumos compartidos');

  test('mozo pide insumo -> llega en vivo a caja -> caja escala a URGENTE -> cocina avanza PREPARANDO y LISTO sin recargar', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const sesionMozo = await crearMozo(request, sesionAdmin.token);

    const rInsumos = await request.get('/api/v1/insumos?size=100', { headers: autorizacion });
    expect(rInsumos.status()).toBe(200);
    const insumos = ((await rInsumos.json()) as { contenido: { id: number; nombre: string }[] })
      .contenido;
    expect(insumos.length).toBeGreaterThan(0);

    // Elige preferentemente un insumo libre; si todos tienen uno reciente, cierra un activo de respaldo.
    const rAvisos = await request.get('/api/v1/avisos?activos=false&size=100', { headers: autorizacion });
    expect(rAvisos.status()).toBe(200);
    const recientes = ((await rAvisos.json()) as {
      contenido: { id: number; insumoId: number; estado: string }[];
    }).contenido;
    const ocupados = new Set(recientes.map((a) => a.insumoId));
    const insumo = insumos.find((i) => !ocupados.has(i.id)) ?? insumos[insumos.length - 1]!;

    for (const activo of recientes.filter(
      (a) => a.insumoId === insumo.id && a.estado !== 'LISTO',
    )) {
      if (activo.estado === 'PENDIENTE') {
        await request.patch(`/api/v1/avisos/${activo.id}/estado`, {
          headers: autorizacion,
          data: { estado: 'PREPARANDO' },
        });
      }
      await request.patch(`/api/v1/avisos/${activo.id}/estado`, {
        headers: autorizacion,
        data: { estado: 'LISTO' },
      });
    }

    const mozo = await abrirPanel(browser, sesionMozo, '/mozo');
    const caja = await abrirPanel(browser, sesionAdmin, '/caja');
    let recargasMozo = 0;
    let recargasCaja = 0;
    mozo.pagina.on('load', () => recargasMozo++);
    caja.pagina.on('load', () => recargasCaja++);

    const btnMozo = mozo.pagina
      .getByTestId('cuadricula-avisos')
      .getByRole('button', { name: new RegExp(`^${insumo.nombre}`) });
    const btnCaja = caja.pagina
      .getByTestId('cuadricula-avisos')
      .getByRole('button', { name: new RegExp(`^${insumo.nombre}`) });
    await expect(btnMozo).toBeVisible();
    await expect(btnCaja).toBeVisible();

    // 1. Mozo toca el insumo -> crea aviso NORMAL y aparece en Caja en vivo.
    const [respCrear] = await Promise.all([
      mozo.pagina.waitForResponse(
        (res) => res.url().includes('/api/v1/avisos') && res.request().method() === 'POST',
      ),
      btnMozo.click(),
    ]);
    expect([200, 201]).toContain(respCrear.status());
    const aviso = (await respCrear.json()) as { id: number };

    await expect(btnMozo).toContainText('Pedido a cocina');
    await expect(btnCaja).toContainText('Pedido a cocina');

    // 2. Caja vuelve a tocar -> escala a URGENTE (RN-19) en ambas pantallas.
    await btnCaja.click();
    await expect(btnCaja.getByTestId('chip-urgente')).toBeVisible();
    await expect(btnMozo.getByTestId('chip-urgente')).toBeVisible();

    // 3. Cocina avanza PREPARANDO -> LISTO y ambos paneles reflejan el estado en vivo.
    const rPrep = await request.patch(`/api/v1/avisos/${aviso.id}/estado`, {
      headers: autorizacion,
      data: { estado: 'PREPARANDO' },
    });
    expect(rPrep.status()).toBe(200);
    await expect(btnMozo).toContainText('Cocina preparando');
    await expect(btnCaja).toContainText('Cocina preparando');

    const rListo = await request.patch(`/api/v1/avisos/${aviso.id}/estado`, {
      headers: autorizacion,
      data: { estado: 'LISTO' },
    });
    expect(rListo.status()).toBe(200);
    await expect(btnMozo).toContainText('Listo');
    await expect(btnCaja).toContainText('Listo');

    expect(recargasMozo).toBe(0);
    expect(recargasCaja).toBe(0);

    await mozo.contexto.close();
    await caja.contexto.close();
  });
});
