import { API } from '../../../../core/http/api';

/** HU-14: pedidos PENDIENTE en orden de llegada (mesa al registrarse; para llevar al pagarse, RN-03). */
export const RUTA_COLA_COCINA = `${API}/cocina/cola?size=100`;

/** HU-15: marcar LISTO o deshacer en 10 s (COCINA; ADMIN hereda por RN-16). */
export const rutaEstadoPedido = (pedidoId: number) => `${API}/pedidos/${pedidoId}/estado`;

export const CUERPO_MARCAR_LISTO = { accion: 'MARCAR_LISTO' } as const;
export const CUERPO_DESHACER_LISTO = { accion: 'DESHACER_LISTO' } as const;

/** Ventana de deshacer en el backend (HU-15): 10 s desde listoEn. */
export const VENTANA_DESHACER_MS = 10_000;

export type NivelEspera = 'ok' | 'media' | 'alta';

export interface ItemComanda {
  readonly detalleId: number;
  readonly descripcion: string;
  readonly cantidad: number;
  readonly nota: string | null;
  readonly sin: readonly string[];
}

export interface ComandaCola {
  readonly pedidoId: number;
  readonly cuentaId: number;
  readonly mesa: number | null;
  readonly cliente: string | null;
  readonly llegoEn: string;
  readonly items: readonly ItemComanda[];
}

export interface EstadoPedidoCambiado {
  readonly id: number;
  readonly estado: string;
  readonly listoEn?: string;
  readonly deshacerHasta?: string;
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;

function leerItem(v: unknown): ItemComanda | null {
  if (
    !esObjeto(v) ||
    typeof v['detalleId'] !== 'number' ||
    typeof v['descripcion'] !== 'string' ||
    typeof v['cantidad'] !== 'number'
  ) {
    return null;
  }
  const sin = Array.isArray(v['sin']) ? v['sin'].filter((s): s is string => typeof s === 'string') : [];
  return {
    detalleId: v['detalleId'],
    descripcion: v['descripcion'],
    cantidad: v['cantidad'],
    nota: typeof v['nota'] === 'string' && v['nota'] ? v['nota'] : null,
    sin,
  };
}

function leerComanda(v: unknown): ComandaCola | null {
  if (
    !esObjeto(v) ||
    typeof v['pedidoId'] !== 'number' ||
    typeof v['cuentaId'] !== 'number' ||
    typeof v['llegoEn'] !== 'string' ||
    Number.isNaN(Date.parse(v['llegoEn'])) ||
    !Array.isArray(v['items'])
  ) {
    return null;
  }
  return {
    pedidoId: v['pedidoId'],
    cuentaId: v['cuentaId'],
    mesa: typeof v['mesa'] === 'number' ? v['mesa'] : null,
    cliente: typeof v['cliente'] === 'string' ? v['cliente'] : null,
    llegoEn: v['llegoEn'],
    items: v['items'].map(leerItem).filter((i): i is ItemComanda => i !== null),
  };
}

/**
 * `parse` del httpResource: PaginaResponse<ComandaEnColaResponse> -> comandas en el orden de llegada del backend.
 * Filas malformadas se descartan sin romper la pantalla.
 */
export function leerColaCocina(json: unknown): ComandaCola[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /cocina/cola no devolvio una pagina');
  }
  return json['contenido'].map(leerComanda).filter((c): c is ComandaCola => c !== null);
}

/** Nivel de espera segun los umbrales de /config.json (regla 8). */
export function nivelEspera(minutos: number, ambarMin: number, rojoMin: number): NivelEspera {
  if (minutos >= rojoMin) {
    return 'alta';
  }
  if (minutos >= ambarMin) {
    return 'media';
  }
  return 'ok';
}

/** Etiqueta corta de la comanda para toasts y avisos de anulacion. */
export function destinoComanda(c: { mesa?: number | null; cliente?: string | null }): string {
  if (c.mesa !== undefined && c.mesa !== null) {
    return `Mesa ${c.mesa}`;
  }
  return c.cliente ? `Para llevar · ${c.cliente}` : 'Para llevar';
}

/**
 * Milisegundos restantes para mostrar el boton "Deshacer" segun `deshacerHasta` del backend y la hora del servidor.
 * El backend sigue siendo quien decide si ya expiro (409 DESHACER_EXPIRADO).
 */
export function duracionDeshacerMs(deshacerHasta: string | undefined, ahoraMs: number): number {
  if (!deshacerHasta) {
    return VENTANA_DESHACER_MS;
  }
  const limite = Date.parse(deshacerHasta);
  if (Number.isNaN(limite)) {
    return VENTANA_DESHACER_MS;
  }
  return Math.min(VENTANA_DESHACER_MS, Math.max(2_000, limite - ahoraMs));
}
