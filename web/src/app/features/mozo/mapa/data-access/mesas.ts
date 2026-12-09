import { API } from '../../../../core/http/api';
import type { EstadoMesa } from '../../../../core/realtime/contrato-ws';

export const RUTA_MESAS = `${API}/mesas`;

/** GET /mesas (HU-11): las 14 mesas, siempre de la 1 a la 14. Total y estado los calcula el backend. */
export interface Mesa {
  readonly numero: number;
  readonly estado: EstadoMesa;
  readonly cuentaId: number | null;
  /** Total de la cuenta abierta, tal como lo manda el backend (solo se formatea). */
  readonly total: number | null;
  /** Instante ISO en que se abrio la cuenta. */
  readonly abiertaEn: string | null;
  readonly pedidosListos: number;
}

const ESTADOS: readonly string[] = ['LIBRE', 'OCUPADA', 'PEDIDO_LISTO'];

function leerMesa(valor: unknown): Mesa | null {
  if (typeof valor !== 'object' || valor === null) {
    return null;
  }
  const m = valor as Record<string, unknown>;
  const numero = m['numero'];
  const estado = m['estado'];
  if (typeof numero !== 'number' || typeof estado !== 'string' || !ESTADOS.includes(estado)) {
    return null;
  }
  return {
    numero,
    estado: estado as EstadoMesa,
    cuentaId: typeof m['cuentaId'] === 'number' ? m['cuentaId'] : null,
    total: typeof m['total'] === 'number' ? m['total'] : null,
    abiertaEn: typeof m['abiertaEn'] === 'string' ? m['abiertaEn'] : null,
    pedidosListos: typeof m['pedidosListos'] === 'number' ? m['pedidosListos'] : 0,
  };
}

/** `parse` del httpResource: una fila que no calza se descarta en vez de romper el mapa. */
export function leerMesas(json: unknown): Mesa[] {
  if (!Array.isArray(json)) {
    throw new Error('GET /mesas no devolvio una lista');
  }
  return json
    .map(leerMesa)
    .filter((m): m is Mesa => m !== null)
    .sort((a, b) => a.numero - b.numero);
}
