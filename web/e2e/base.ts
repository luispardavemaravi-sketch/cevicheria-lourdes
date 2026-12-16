import { test as base, type Route } from '@playwright/test';

export { expect } from '@playwright/test';

/** Token de las sesiones sembradas a mano en las e2e (no es un JWT: el servidor real lo rechazaria con 401). */
export const TOKEN_FALSO = 'jwt.e2e';

/**
 * El tiempo real arranca solo al entrar a un panel. Con una sesion falsa (TOKEN_FALSO) el servidor real rechazaria
 * el CONNECT (CREDENCIALES_INVALIDAS) y la app cerraria la sesion, asi que en esas sesiones `WebSocket` se
 * reemplaza por un servidor STOMP minimo que acepta el CONNECT. Con un JWT real no se toca nada.
 */
function simularSocketDeSesionFalsa(token: string): void {
  class SocketFalso extends EventTarget {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    readonly CONNECTING = 0;
    readonly OPEN = 1;
    readonly CLOSING = 2;
    readonly CLOSED = 3;
    readyState = 0;
    binaryType = 'blob';
    protocol = 'v12.stomp';
    extensions = '';
    bufferedAmount = 0;
    onopen: ((e: Event) => void) | null = null;
    onmessage: ((e: MessageEvent) => void) | null = null;
    onclose: ((e: CloseEvent) => void) | null = null;
    onerror: ((e: Event) => void) | null = null;
    constructor(readonly url: string) {
      super();
      setTimeout(() => {
        this.readyState = 1;
        this.onopen?.(new Event('open'));
      }, 0);
    }
    send(datos: string): void {
      if (typeof datos === 'string' && datos.startsWith('CONNECT')) {
        setTimeout(() => {
          const cuerpo = 'CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0';
          this.onmessage?.(new MessageEvent('message', { data: cuerpo }));
        }, 0);
      }
    }
    close(): void {
      this.readyState = 3;
      this.onclose?.(new CloseEvent('close'));
    }
  }
  const Real = window.WebSocket;
  function Envoltura(this: unknown, url: string | URL, protocolos?: string | string[]): unknown {
    // La sesion puede sembrarse despues de este script: se decide al abrir cada socket.
    const falsa = !!localStorage.getItem('cl.sesion')?.includes(`"${token}"`);
    return falsa ? new SocketFalso(String(url)) : new Real(url, protocolos);
  }
  Object.assign(Envoltura, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3, prototype: Real.prototype });
  (window as unknown as { WebSocket: unknown }).WebSocket = Envoltura;
}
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
  // Reportes administrativos (F-23): valores vacios por defecto en sesiones falsas.
  'GET /api/v1/gastos': () => ({
    contenido: [],
    pagina: 0,
    tamano: 50,
    totalElementos: 0,
    totalPaginas: 0,
  }),
  'GET /api/v1/reportes/ventas-dia': () => ({
    fecha: '2026-12-15',
    total: 0,
    porMetodo: { EFECTIVO: 0, YAPE: 0 },
    cuentas: { mesa: 0, paraLlevar: 0 },
    pedidos: { mesa: 0, paraLlevar: 0 },
    porProducto: [],
  }),
  'GET /api/v1/reportes/ganancia-mes': () => ({
    mes: '2026-12',
    ventas: 0,
    gastosDiarios: 0,
    gastosFijos: 0,
    ganancia: 0,
    diasConVentasSinGasto: [],
  }),
  'GET /api/v1/reportes/ranking': () => ({
    desde: '2026-12-01',
    hasta: '2026-12-15',
    platos: {
      contenido: [],
      pagina: 0,
      tamano: 15,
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
    await page.addInitScript(simularSocketDeSesionFalsa, TOKEN_FALSO);
    await page.route('**/api/v1/**', simular);
    await use(page);
  },
});
