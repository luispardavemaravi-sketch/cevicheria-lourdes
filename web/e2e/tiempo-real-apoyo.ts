import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { APIRequestContext, Browser, BrowserContext, Page, WebSocket } from '@playwright/test';
import { expect } from './base';

/**
 * Apoyo de las e2e de tiempo real (F-06) contra el stack de docker compose: usuarios propios con sufijo unico, la
 * sesion puesta directo en localStorage (el login ya tiene sus e2e) y acciones REST reales que publican eventos.
 */
export const admin = {
  username: process.env['E2E_ADMIN_USERNAME'] ?? '',
  pin: process.env['E2E_ADMIN_PIN'] ?? '',
};
export const hayStack = !!process.env['E2E_BASE_URL'] && !!admin.username && !!admin.pin;

const PIN = '2580';

interface Login {
  token: string;
  usuarioId: number;
  nombre: string;
  rol: 'ADMIN' | 'MOZO' | 'COCINA';
  expiraEn: string;
}

export async function login(
  request: APIRequestContext,
  username: string,
  pin: string,
): Promise<Login> {
  const r = await request.post('/api/v1/auth/login', { data: { username, pin } });
  expect(r.status(), `login de ${username}`).toBe(200);
  return (await r.json()) as Login;
}

export async function crearMozo(request: APIRequestContext, tokenAdmin: string): Promise<Login> {
  const username = `e2e.tr.${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const creado = await request.post('/api/v1/usuarios', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { nombre: 'E2E Tiempo Real', username, pin: PIN, rol: 'MOZO' },
  });
  expect(creado.status(), 'crear mozo').toBe(201);
  return login(request, username, PIN);
}

/** Abre un panel ya con sesion (sin pasar por el login): el tiempo real conecta solo. */
export async function abrirPanel(
  browser: Browser,
  sesion: Login,
  ruta: string,
): Promise<{ contexto: BrowserContext; pagina: Page; socket: WebSocket }> {
  const contexto = await browser.newContext();
  await contexto.addInitScript(
    (valor) => {
      sessionStorage.setItem('cl.splash-visto', '1');
      localStorage.setItem('cl.sesion', valor);
    },
    JSON.stringify({
      token: sesion.token,
      usuarioId: sesion.usuarioId,
      nombre: sesion.nombre,
      rol: sesion.rol,
      expiraEn: sesion.expiraEn,
    }),
  );
  const pagina = await contexto.newPage();
  const socket = pagina.waitForEvent('websocket');
  await pagina.goto(ruta);
  await expect(indicador(pagina)).toHaveAttribute('data-estado', 'conectado');
  return { contexto, pagina, socket: await socket };
}

export const indicador = (pagina: Page) => pagina.locator('app-indicador-conexion');
export const anuncio = (pagina: Page) => pagina.getByTestId('anuncio-tiempo-real');

/**
 * Todos los anuncios que pasaron por la region aria-live, en orden. Hace falta cuando un rol escucha varios topicos
 * y una sola accion publica en mas de uno (ADMIN: abrir mesa -> /topic/mesas y /topic/cocina): el orden de llegada
 * entre topicos no esta garantizado y la region solo muestra el ultimo.
 */
export async function anotarAnuncios(pagina: Page): Promise<() => Promise<string[]>> {
  await pagina.evaluate(() => {
    const w = window as unknown as { __anuncios: string[] };
    w.__anuncios = [];
    const region = document.querySelector('[data-testid="anuncio-tiempo-real"]')!;
    new MutationObserver(() => {
      const texto = region.textContent?.trim();
      if (texto) {
        w.__anuncios.push(texto);
      }
    }).observe(region, { childList: true, characterData: true, subtree: true });
  });
  return () => pagina.evaluate(() => (window as unknown as { __anuncios: string[] }).__anuncios);
}

/** uuid v4 para el Idempotency-Key, con bytes aleatorios de Node (sin crypto.randomUUID en ningun lado). */
function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Plato propio de la corrida: no depende de la carta sembrada. */
export async function crearPlato(request: APIRequestContext, tokenAdmin: string): Promise<number> {
  const r = await request.post('/api/v1/productos', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { nombre: `E2E Ceviche ${Date.now().toString(36)}`, categoria: 'PLATO', precio: 15 },
  });
  expect(r.status(), 'crear plato').toBe(201);
  return ((await r.json()) as { id: number }).id;
}

export async function mesaLibre(request: APIRequestContext, tokenAdmin: string): Promise<number> {
  const r = await request.get('/api/v1/mesas', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
  });
  expect(r.status(), 'GET /mesas').toBe(200);
  const mesas = (await r.json()) as { numero: number; estado: string }[];
  const libre = mesas.find((m) => m.estado === 'LIBRE');
  expect(libre, 'hace falta una mesa libre').toBeDefined();
  return libre!.numero;
}

export async function abrirMesa(
  request: APIRequestContext,
  tokenAdmin: string,
  mesa: number,
  productoId: number,
): Promise<number> {
  const r = await request.post('/api/v1/pedidos/mesa', {
    headers: { Authorization: `Bearer ${tokenAdmin}`, 'Idempotency-Key': uuid() },
    data: { mesa, items: [{ productoId, cantidad: 1 }] },
  });
  expect(r.status(), 'POST /pedidos/mesa').toBe(201);
  return ((await r.json()) as { cuentaId: number }).cuentaId;
}

export async function anularCuenta(
  request: APIRequestContext,
  tokenAdmin: string,
  cuentaId: number,
): Promise<void> {
  const r = await request.post(`/api/v1/cuentas/${cuentaId}/anulacion`, {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { motivo: 'e2e de tiempo real' },
  });
  expect(r.ok(), 'anular cuenta').toBe(true);
}

/** Contenedor de la API del compose (por defecto "infra"; en e2e:aislado "cevicheria-e2e"). */
function contenedorApi(): string {
  const proyecto = process.env['E2E_COMPOSE_PROJECT'] || 'infra';
  const id = execFileSync('docker', [
    'ps',
    '-aq',
    '--filter',
    `label=com.docker.compose.project=${proyecto}`,
    '--filter',
    'label=com.docker.compose.service=api',
  ])
    .toString()
    .trim();
  expect(id, 'contenedor api del compose').not.toBe('');
  return id;
}

export function detenerApi(): void {
  execFileSync('docker', ['stop', contenedorApi()]);
}

export function arrancarApi(): void {
  execFileSync('docker', ['start', contenedorApi()]);
}

/** Espera a que la API responda detras de Nginx (401 sin token = arriba). */
export async function esperarApi(request: APIRequestContext): Promise<void> {
  await expect
    .poll(async () => (await request.get('/api/v1/productos').catch(() => null))?.status(), {
      timeout: 120_000,
      intervals: [1_000],
    })
    .toBe(401);
}
