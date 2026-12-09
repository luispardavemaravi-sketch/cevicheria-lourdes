import { API } from '../../../../core/http/api';

/** B-02: cuentas no anuladas con al menos un pedido LISTO por llevar (mesas ABIERTA y para llevar PAGADA). */
export const RUTA_PEDIDOS_LISTOS = `${API}/cuentas?conPedidoListo=true&size=100`;

/** HU-16: marcar un pedido LISTO como ENTREGADO (rol MOZO; ADMIN hereda por RN-16). */
export const rutaEstadoPedido = (pedidoId: number) => `${API}/pedidos/${pedidoId}/estado`;

export const CUERPO_MARCAR_ENTREGADO = { accion: 'MARCAR_ENTREGADO' } as const;

export interface PedidoListo {
  readonly pedidoId: number;
  readonly cuentaId: number;
  readonly tipo: 'MESA' | 'PARA_LLEVAR';
  readonly mesa: number | null;
  readonly cliente: string | null;
  readonly listoEn: string;
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;

function leerPedidosDeCuenta(cuenta: unknown): PedidoListo[] {
  if (
    !esObjeto(cuenta) ||
    typeof cuenta['id'] !== 'number' ||
    (cuenta['tipo'] !== 'MESA' && cuenta['tipo'] !== 'PARA_LLEVAR') ||
    !Array.isArray(cuenta['pedidosListos'])
  ) {
    return [];
  }
  const cuentaId = cuenta['id'];
  const tipo = cuenta['tipo'];
  const mesa = typeof cuenta['mesa'] === 'number' ? cuenta['mesa'] : null;
  const cliente = typeof cuenta['cliente'] === 'string' ? cuenta['cliente'] : null;

  const resultado: PedidoListo[] = [];
  for (const item of cuenta['pedidosListos']) {
    if (
      esObjeto(item) &&
      typeof item['id'] === 'number' &&
      typeof item['listoEn'] === 'string' &&
      !Number.isNaN(Date.parse(item['listoEn']))
    ) {
      resultado.push({
        pedidoId: item['id'],
        cuentaId,
        tipo,
        mesa,
        cliente,
        listoEn: item['listoEn'],
      });
    }
  }
  return resultado;
}

/**
 * `parse` del httpResource: PaginaResponse<CuentaResumenResponse> -> pedidos listos por llevar, ordenados del que
 * lleva mas tiempo esperando al mas reciente (listoEn, pedidoId). Filas malformadas se descartan sin romper la vista.
 */
export function leerPedidosListos(json: unknown): PedidoListo[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /cuentas no devolvio una pagina');
  }
  return json['contenido']
    .flatMap(leerPedidosDeCuenta)
    .sort((a, b) => Date.parse(a.listoEn) - Date.parse(b.listoEn) || a.pedidoId - b.pedidoId);
}

/** Etiqueta clara para el mozo: "Mesa 5" o "Para llevar · Rosa". */
export function destinoDe(p: Pick<PedidoListo, 'mesa' | 'cliente'>): string {
  if (p.mesa !== null) {
    return `Mesa ${p.mesa}`;
  }
  return p.cliente ? `Para llevar · ${p.cliente}` : 'Para llevar';
}
