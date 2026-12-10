import { test as base, type Route } from '@playwright/test';

export { expect } from '@playwright/test';

/** Token de las sesiones sembradas a mano en las e2e (no es un JWT: el servidor real lo rechazaria con 401). */
export const TOKEN_FALSO = 'jwt.e2e';

/** Las 14 mesas libres (GET /mesas), lo que ve un local recien abierto. */
export function mesasLibres(): object[] {
  return Array.from({ length: 14 }, (_, i) => ({
    numero: i + 1,
    estado: 'LIBRE',
    pedidosListos: 0,
  }));
}

/** Respuestas por defecto para las sesiones falsas; cada spec puede pisarlas con su propio page.route. */
const SIMULADAS: Record<string, () => unknown> = {
  'GET /api/v1/mesas': mesasLibres,
  // Cuentas listadas (B-02 / F-11): vacio por defecto en sesiones falsas.
  'GET /api/v1/cuentas': () => ({
    contenido: [],
    pagina: 0,
    tamano: 100,
    totalElementos: 0,
    totalPaginas: 0,
  }),
  // Cola de cocina (F-13): vacia por defecto en sesiones falsas.
  'GET /api/v1/cocina/cola': () => ({
    contenido: [],
    pagina: 0,
    tamano: 100,
    totalElementos: 0,
    totalPaginas: 0,
  }),
  // Cuadricula de avisos (F-12): sin insumos ni avisos por defecto en sesiones falsas.
  'GET /api/v1/insumos': () => ({
    contenido: [],
    pagina: 0,
    tamano: 100,
    totalElementos: 0,
    totalPaginas: 0,
  }),
  'GET /api/v1/avisos': () => ({
    contenido: [],
    pagina: 0,
    tamano: 100,
    totalElementos: 0,
    totalPaginas: 0,
  }),
  // Carta vacia (F-08): abrir el pedido de una mesa no debe caer al servidor con el token falso.
  'GET /api/v1/productos': () => ({
    contenido: [],
    pagina: 0,
    tamano: 100,
    totalElementos: 0,
    totalPaginas: 0,
  }),
  // Estado de caja abierta (B-03 / F-15): abierta por defecto en sesiones falsas (p. ej. tema.spec.ts).
  'GET /api/v1/cajas/actual': () => ({
    id: 1,
    fecha: '2026-12-10',
    montoInicial: 50,
    estado: 'ABIERTA',
    ventasPorMetodo: { EFECTIVO: 0, YAPE: 0 },
    totalVentas: 0,
    efectivoEsperado: 50,
    abiertaPor: 1,
    abiertaEn: '2026-12-10T12:00:00Z',
  }),
  // Gestion de usuarios (F-21): lista vacia por defecto en sesiones falsas (p. ej. tema.spec.ts).
  'GET /api/v1/usuarios': () => ({
    contenido: [],
    pagina: 0,
    tamano: 100,
    totalElementos: 0,
    totalPaginas: 0,
  }),
  // Porciones de cocina (F-14): resumen vacio por defecto en sesiones falsas.
  'GET /api/v1/cocina/porciones': () => ({
    fecha: '2026-12-10',
    totalVendidas: 0,
    totalPreparadas: 0,
    totalPendientes: 0,
    platos: {
      contenido: [],
      pagina: 0,
      tamano: 100,
      totalElementos: 0,
      totalPaginas: 0,
    },
  }),
};

async function simular(ruta: Route): Promise<void> {
  const req = ruta.request();
  if (req.headers()['authorization'] !== `Bearer ${TOKEN_FALSO}`) {
    await ruta.fallback();
    return;
  }
  const clave = `${req.method()} ${new URL(req.url()).pathname}`;
  const respuesta = SIMULADAS[clave];
  await (respuesta ? ruta.fulfill({ json: respuesta() }) : ruta.fallback());
}

/**
 * `test` de las e2e:
 *  - marca el splash como visto antes de cargar la app, para que no tape la pantalla (splash.spec.ts usa el `test`
 *    de Playwright sin esta marca);
 *  - con una sesion falsa (TOKEN_FALSO) la API se simula: contra el stack real ese token daria 401 y cerraria la
 *    sesion. Las peticiones con un token real siguen al servidor.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => sessionStorage.setItem('cl.splash-visto', '1'));
    await page.route('**/api/v1/**', simular);
    await use(page);
  },
});
