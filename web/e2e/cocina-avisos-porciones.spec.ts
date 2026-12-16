import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { esperarAnimaciones, expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';
import {
  abrirPanel,
  admin,
  anularCuenta,
  crearMozo,
  crearPlato,
  hayStack,
  indicador,
  login,
  mesaLibre,
} from './tiempo-real-apoyo';

/**
 * F-14 cocina: cuadricula de avisos en modo atender junto a la cola (HU-29, sonidos NORMAL/URGENTE),
 * porciones vendidas/pendientes del dia en /cocina/porciones (HU-17) y marcar plato agotado/disponible (HU-06).
 */
const CARPETA = '../docs/capturas/F-14';
const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function pagina(contenido: object[]): object {
  return {
    contenido,
    pagina: 0,
    tamano: 100,
    totalElementos: contenido.length,
    totalPaginas: contenido.length > 0 ? 1 : 0,
  };
}

const COMANDAS = [
  {
    pedidoId: 90,
    cuentaId: 40,
    mesa: 5,
    llegoEn: '2026-12-08T14:48:00Z',
    minutosEspera: 12,
    items: [{ detalleId: 100, descripcion: 'Ceviche mixto', cantidad: 2, sin: ['Camote'] }],
  },
];

const INSUMOS = [
  { id: 1, nombre: 'Ceviche', orden: 1, activo: true },
  { id: 2, nombre: 'Jugo de ceviche', orden: 2, activo: true },
  { id: 3, nombre: 'Pescado de ceviche', orden: 3, activo: true },
  { id: 4, nombre: 'Cancha', orden: 4, activo: true },
  { id: 5, nombre: 'Camote', orden: 5, activo: true },
];

const AVISOS = [
  {
    id: 10,
    insumoId: 1,
    insumo: 'Ceviche',
    prioridad: 'NORMAL',
    estado: 'PENDIENTE',
    creadoEn: '2026-12-08T14:57:00Z',
    listoEn: null,
  },
  {
    id: 11,
    insumoId: 2,
    insumo: 'Jugo de ceviche',
    prioridad: 'URGENTE',
    estado: 'PENDIENTE',
    creadoEn: '2026-12-08T14:56:00Z',
    listoEn: null,
  },
  {
    id: 12,
    insumoId: 3,
    insumo: 'Pescado de ceviche',
    prioridad: 'NORMAL',
    estado: 'PREPARANDO',
    creadoEn: '2026-12-08T14:55:00Z',
    listoEn: null,
  },
  {
    id: 13,
    insumoId: 4,
    insumo: 'Cancha',
    prioridad: 'NORMAL',
    estado: 'LISTO',
    creadoEn: '2026-12-08T14:54:00Z',
    listoEn: '2026-12-08T14:59:50Z',
  },
];

const PORCIONES = {
  fecha: '2026-12-08',
  totalVendidas: 14,
  totalPreparadas: 9,
  totalPendientes: 5,
  platos: pagina([
    { productoId: 1, plato: 'Ceviche mixto', vendidas: 9, preparadas: 4, pendientes: 5 },
    { productoId: 2, plato: 'Arroz con mariscos', vendidas: 5, preparadas: 5, pendientes: 0 },
  ]),
};

const PRODUCTOS = [
  { id: 1, nombre: 'Ceviche mixto', requiereCocina: true, disponible: true, activo: true },
  { id: 2, nombre: 'Arroz con mariscos', requiereCocina: true, disponible: false, activo: true },
  { id: 3, nombre: 'Chicharrón de pota', requiereCocina: true, disponible: true, activo: true },
  { id: 4, nombre: 'Chicha morada', requiereCocina: false, disponible: true, activo: true },
];

async function conCocina(page: Page): Promise<void> {
  await page.addInitScript((token) => {
    localStorage.setItem(
      'cl.sesion',
      JSON.stringify({
        token,
        usuarioId: 3,
        nombre: 'Julio',
        rol: 'COCINA',
        expiraEn: '2099-01-01T00:00:00Z',
      }),
    );
  }, TOKEN_FALSO);
}

async function simularTodo(
  page: Page,
  datos: {
    comandas?: () => object[];
    avisos?: () => object[];
    porciones?: () => object;
    productos?: () => object[];
  } = {},
): Promise<void> {
  await page.route('**/api/v1/cocina/cola?*', (r) =>
    r.fulfill({ json: pagina(datos.comandas?.() ?? COMANDAS), headers: { Date: HORA_SERVIDOR } }),
  );
  await page.route('**/api/v1/insumos', (r) =>
    r.fulfill({ json: pagina(INSUMOS), headers: { Date: HORA_SERVIDOR } }),
  );
  await page.route('**/api/v1/avisos?*', (r) =>
    r.fulfill({ json: pagina(datos.avisos?.() ?? AVISOS), headers: { Date: HORA_SERVIDOR } }),
  );
  await page.route('**/api/v1/cocina/porciones?*', (r) =>
    r.fulfill({ json: datos.porciones?.() ?? PORCIONES, headers: { Date: HORA_SERVIDOR } }),
  );
  await page.route('**/api/v1/productos?*', (r) =>
    r.fulfill({ json: pagina(datos.productos?.() ?? PRODUCTOS), headers: { Date: HORA_SERVIDOR } }),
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

async function crearCocinero(request: APIRequestContext, tokenAdmin: string) {
  const sufix = Date.now().toString(36).slice(-5);
  const username = `coc.${sufix}`;
  const r = await request.post('/api/v1/usuarios', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { username, pin: '4321', nombre: 'Julio E2E', rol: 'COCINA' },
  });
  expect(r.status()).toBe(201);
  return login(request, username, '4321');
}

test.describe('F-14 cocina (avisos atender y /cocina/porciones) con API simulada', () => {
  test('en /cocina atiende avisos rojo -> PREPARANDO -> LISTO, bloquea al enviar y maneja 409', async ({
    page,
  }) => {
    let avisos = [...AVISOS];
    const parches: { id: number; estado: string }[] = [];
    let liberar!: () => void;

    await conCocina(page);
    await simularTodo(page, { avisos: () => avisos });
    await page.route('**/api/v1/avisos/*/estado', async (r) => {
      const id = Number(/\/avisos\/(\d+)\/estado/.exec(r.request().url())?.[1]);
      const cuerpo = r.request().postDataJSON() as { estado: string };
      parches.push({ id, estado: cuerpo.estado });
      if (parches.length === 1) {
        await new Promise<void>((res) => {
          liberar = res;
        });
      }
      if (id === 11) {
        await r.fulfill({ status: 409, json: { code: 'AVISO_TRANSICION_INVALIDA' } });
        return;
      }
      avisos = avisos.map((a) =>
        a.id === id
          ? {
              ...a,
              estado: cuerpo.estado,
              listoEn: cuerpo.estado === 'LISTO' ? '2026-12-08T15:00:00Z' : null,
            }
          : a,
      );
      await r.fulfill({
        status: 200,
        json: avisos.find((a) => a.id === id),
        headers: { Date: HORA_SERVIDOR },
      });
    });

    await page.goto('/cocina');
    const cuadricula = page.getByTestId('cuadricula-avisos');
    await expect(cuadricula).toBeVisible();
    await expect(page.getByText('Avisos de insumo')).toBeVisible();

    // Gris (Camote) y verde (Cancha): tocar en atender no hace llamada.
    await cuadricula.getByRole('button', { name: /^Camote/ }).click();
    await cuadricula.getByRole('button', { name: /^Cancha/ }).click();
    expect(parches).toHaveLength(0);

    // Rojo PENDIENTE (Ceviche, id 10) -> PREPARANDO, bloqueado durante espera.
    const ceviche = cuadricula.getByRole('button', { name: /^Ceviche/ });
    await ceviche.click();
    await expect(ceviche).toBeDisabled();
    await expect(ceviche).toHaveAttribute('aria-busy', 'true');
    liberar();
    await expect(ceviche).toContainText('Cocina preparando');
    await expect(page.getByText('Ceviche: preparando')).toBeVisible();

    // Ahora en ambar PREPARANDO -> LISTO.
    await ceviche.click();
    await expect(ceviche).toContainText('Listo');
    await expect(page.getByText('Ceviche: listo')).toBeVisible();

    // Error 409 en Jugo de ceviche (id 11).
    await cuadricula.getByRole('button', { name: /^Jugo de ceviche/ }).click();
    await expect(page.getByText('Ese aviso ya cambió de estado')).toBeVisible();

    expect(parches).toEqual([
      { id: 10, estado: 'PREPARANDO' },
      { id: 10, estado: 'LISTO' },
      { id: 11, estado: 'PREPARANDO' },
    ]);
  });

  test('/cocina/porciones pinta totales, platos con ventas y platos en 0, y marca agotado/disponible', async ({
    page,
  }) => {
    let productos = [...PRODUCTOS];
    const cambios: { id: number; disponible: boolean }[] = [];

    await conCocina(page);
    await simularTodo(page, { productos: () => productos });
    await page.route('**/api/v1/productos/*/disponibilidad', async (r) => {
      const id = Number(/\/productos\/(\d+)\/disponibilidad/.exec(r.request().url())?.[1]);
      const cuerpo = r.request().postDataJSON() as { disponible: boolean };
      cambios.push({ id, disponible: cuerpo.disponible });
      if (id === 3) {
        await r.fulfill({ status: 409, json: { code: 'PRODUCTO_INACTIVO' } });
        return;
      }
      productos = productos.map((p) => (p.id === id ? { ...p, disponible: cuerpo.disponible } : p));
      await r.fulfill({ status: 200, json: productos.find((p) => p.id === id) });
    });

    await page.goto('/cocina');
    await page.getByTestId('enlace-porciones').click();
    await expect(page).toHaveURL('/cocina/porciones');
    await expect(page.getByTestId('fecha-porciones')).toContainText('2026-12-08');
    await expect(page.getByTestId('totales-porciones')).toContainText('14');
    await expect(page.getByTestId('totales-porciones')).toContainText('9');
    await expect(page.getByTestId('totales-porciones')).toContainText('5');

    const lista = page.getByTestId('lista-porciones');
    await expect(lista).toContainText('Ceviche mixto');
    await expect(lista).toContainText('Arroz con mariscos');
    await expect(lista).toContainText('Chicharrón de pota');
    await expect(lista).not.toContainText('Chicha morada');

    await page.getByRole('button', { name: 'Marcar agotado · Ceviche mixto' }).click();
    await expect(page.getByTestId('plato-1')).toContainText('Agotado');
    await expect(page.getByText('Ceviche mixto: marcado agotado')).toBeVisible();

    await page.getByRole('button', { name: 'Marcar disponible · Ceviche mixto' }).click();
    await expect(page.getByTestId('plato-1')).toContainText('Disponible');
    await expect(page.getByText('Ceviche mixto: disponible')).toBeVisible();

    await page.getByRole('button', { name: 'Marcar agotado · Chicharrón de pota' }).click();
    await expect(page.getByText('Ese producto ya no está en la carta')).toBeVisible();

    expect(cambios).toEqual([
      { id: 1, disponible: false },
      { id: 1, disponible: true },
      { id: 3, disponible: false },
    ]);

    await page.getByRole('link', { name: 'Cola' }).click();
    await expect(page).toHaveURL('/cocina');
  });

  test('con prefers-reduced-motion el chip URGENTE no parpadea y ambas pantallas pasan axe AA', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await conCocina(page);
    await simularTodo(page);

    await page.goto('/cocina');
    const chip = page.getByTestId('chip-urgente').first();
    await expect(chip).toBeVisible();
    const animacion = await chip.evaluate((el) => getComputedStyle(el).animationName);
    expect(animacion).toBe('none');
    await expectSinViolacionesGraves(page);

    await page.goto('/cocina/porciones');
    await expect(page.getByTestId('lista-porciones')).toBeVisible();
    await expectSinViolacionesGraves(page);
  });

  test.describe('responsivo kiosko oscuro (390-1920 px) con AA y capturas F-14', () => {
    test.skip(
      ({ viewport }) => viewport?.width !== 1920,
      'Basta un proyecto: fija cada ancho sin duplicar capturas',
    );

    for (const [ancho, alto] of [
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 900],
      [1920, 1080],
    ] as const) {
      test(`cocina y porciones ${ancho}x${alto}: sin desborde, objetivos >= 48 px y axe AA`, async ({
        page,
      }, info) => {
        await page.setViewportSize({ width: ancho, height: alto });
        await conCocina(page);
        await simularTodo(page);

        await page.goto('/cocina');
        await expect(page.getByTestId('cuadricula-avisos')).toBeVisible();
        let desborde = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(desborde).toBeLessThanOrEqual(0);
        for (const btn of await page.getByTestId('cuadricula-avisos').getByRole('button').all()) {
          expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(48);
        }
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `cocina-avisos-${ancho}-oscuro`);

        await page.goto('/cocina/porciones');
        await expect(page.getByTestId('lista-porciones')).toBeVisible();
        desborde = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(desborde).toBeLessThanOrEqual(0);
        const btnPlato = page.getByRole('button', { name: 'Marcar agotado · Ceviche mixto' });
        expect((await btnPlato.boundingBox())!.height).toBeGreaterThanOrEqual(48);
        await expectSinViolacionesGraves(page);
        await capturar(page, info, `cocina-porciones-${ancho}-oscuro`);
      });
    }
  });
});

test.describe('F-14 cocina contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1920, 'Un solo proyecto: datos compartidos');

  test('avisos en vivo NORMAL/URGENTE (sonidos diferenciados), atencion cocina -> mozo, porciones y disponibilidad agotado/disponible', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const sesionCocina = await crearCocinero(request, sesionAdmin.token);
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const platoId = await crearPlato(request, sesionAdmin.token);
    const carta = (await (
      await request.get('/api/v1/productos?size=100', { headers: autorizacion })
    ).json()) as { contenido: { id: number; nombre: string }[] };
    const nombrePlato = carta.contenido.find((p) => p.id === platoId)!.nombre;
    const mesa = await mesaLibre(request, sesionAdmin.token);

    // Elige un insumo sin aviso activo ni reciente si existe.
    const rInsumos = await request.get('/api/v1/insumos?size=100', { headers: autorizacion });
    const insumos = ((await rInsumos.json()) as { contenido: { id: number; nombre: string }[] })
      .contenido;
    const rAvisos = await request.get('/api/v1/avisos?activos=false&size=100', {
      headers: autorizacion,
    });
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

    // Espiamos AudioContext en cocina para verificar tonos diferenciados. El tiempo real conecta solo; el audio se desbloquea con un toque.
    const cocina = await abrirPanel(browser, sesionCocina, '/cocina');
    await cocina.pagina.addInitScript(() => {
      const ondas: { type: string; freq: number }[] = [];
      (window as unknown as { __ondasCocina: { type: string; freq: number }[] }).__ondasCocina =
        ondas;
      const Original = window.AudioContext;
      if (!Original) return;
      class AudioEspia extends Original {
        override createOscillator(): OscillatorNode {
          const osc = super.createOscillator();
          const setVal = osc.frequency.setValueAtTime.bind(osc.frequency);
          osc.frequency.setValueAtTime = (valor: number, t: number) => {
            ondas.push({ type: osc.type, freq: valor });
            return setVal(valor, t);
          };
          return osc;
        }
      }
      window.AudioContext = AudioEspia as unknown as typeof AudioContext;
    });
    await cocina.pagina.reload();
    await expect(indicador(cocina.pagina)).toHaveAttribute('data-estado', 'conectado');
    const activarSonido = cocina.pagina.getByRole('button', { name: 'Activar sonido' });
    if (await activarSonido.isVisible()) {
      await activarSonido.click();
    }

    const mozo = await abrirPanel(browser, sesionMozo, '/mozo');
    let recargasCocina = 0;
    cocina.pagina.on('load', () => recargasCocina++);

    // 1. Mozo envia pedido con el plato nuevo -> entra comanda y suma porciones hoy.
    const rPedido = await request.post('/api/v1/pedidos/mesa', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { mesa, items: [{ productoId: platoId, cantidad: 2 }] },
    });
    expect(rPedido.status()).toBe(201);
    const reg = (await rPedido.json()) as { cuentaId: number };

    // 2. Mozo pide insumo NORMAL y luego escala a URGENTE -> cocina suena distinto y atiende en vivo.
    const btnMozo = mozo.pagina
      .getByTestId('cuadricula-avisos')
      .getByRole('button', { name: new RegExp(`^${insumo.nombre}`) });
    const btnCocina = cocina.pagina
      .getByTestId('cuadricula-avisos')
      .getByRole('button', { name: new RegExp(`^${insumo.nombre}`) });

    await btnMozo.click();
    await expect(btnCocina).toContainText('Pedido a cocina');

    await btnMozo.click();
    await expect(btnCocina.getByTestId('chip-urgente')).toBeVisible();

    const ondas = await cocina.pagina.evaluate(
      () => (window as unknown as { __ondasCocina: { type: string; freq: number }[] }).__ondasCocina,
    );
    expect(ondas.some((o) => o.type === 'triangle' && o.freq < 900)).toBe(true);
    expect(ondas.some((o) => o.type === 'sawtooth' && o.freq > 1000)).toBe(true);

    // Cocina avanza PREPARANDO -> LISTO -> se refleja en mozo sin recargar.
    await btnCocina.click();
    await expect(btnCocina).toContainText('Cocina preparando');
    await expect(btnMozo).toContainText('Cocina preparando');

    await btnCocina.click();
    await expect(btnCocina).toContainText('Listo');
    await expect(btnMozo).toContainText('Listo');

    // 3. Cocina entra a /cocina/porciones (navegacion Angular sin load de pagina), ve 2 pendientes y agota plato.
    await cocina.pagina.getByTestId('enlace-porciones').click();
    await expect(cocina.pagina).toHaveURL('/cocina/porciones');
    const cardPlato = cocina.pagina.getByTestId(`plato-${platoId}`);
    await expect(cardPlato).toContainText(nombrePlato);
    await expect(cardPlato).toContainText('2');

    await cocina.pagina.getByRole('button', { name: `Marcar agotado · ${nombrePlato}` }).click();
    await expect(cardPlato).toContainText('Agotado');

    // Un nuevo pedido con ese plato es rechazado con 422 PRODUCTO_AGOTADO.
    const mesa2 = await mesaLibre(request, sesionAdmin.token);
    const rAgotado = await request.post('/api/v1/pedidos/mesa', {
      headers: { ...autorizacion, 'Idempotency-Key': uuid() },
      data: { mesa: mesa2, items: [{ productoId: platoId, cantidad: 1 }] },
    });
    expect(rAgotado.status()).toBe(422);

    // Cocina vuelve a marcarlo disponible.
    await cocina.pagina.getByRole('button', { name: `Marcar disponible · ${nombrePlato}` }).click();
    await expect(cardPlato).toContainText('Disponible');

    expect(recargasCocina).toBe(0);

    await anularCuenta(request, sesionAdmin.token, reg.cuentaId);
    await mozo.contexto.close();
    await cocina.contexto.close();
  });
});
