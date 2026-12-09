import { API } from '../../../../core/http/api';

export const rutaCuenta = (id: number) => `${API}/cuentas/${id}`;
export const rutaPedidosDeCuenta = (id: number) => `${API}/cuentas/${id}/pedidos`;
export const rutaTaper = (id: number) => `${API}/cuentas/${id}/taper`;

export type EstadoCuenta = 'ABIERTA' | 'PAGADA' | 'ANULADA';
export type EstadoPedido = 'PENDIENTE' | 'LISTO' | 'ENTREGADO' | 'ANULADO';

export interface ItemCuenta {
  readonly id: number;
  readonly descripcion: string;
  readonly cantidad: number;
  /** Del backend (cantidad x precio congelado, RN-02): solo se formatea. */
  readonly importe: number;
  readonly nota: string | null;
  readonly sin: readonly string[];
}

export interface PedidoCuenta {
  readonly id: number;
  readonly estado: EstadoPedido;
  readonly creadoEn: string;
  readonly items: readonly ItemCuenta[];
}

/** CuentaDetalleResponse de GET /cuentas/{id} (B-01). */
export interface Cuenta {
  readonly id: number;
  readonly tipo: 'MESA' | 'PARA_LLEVAR';
  readonly mesa: number | null;
  readonly cliente: string | null;
  readonly estado: EstadoCuenta;
  /** Calculado por el backend. */
  readonly total: number;
  readonly abiertaEn: string;
  readonly pedidos: readonly PedidoCuenta[];
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;
const ESTADOS_CUENTA: readonly string[] = ['ABIERTA', 'PAGADA', 'ANULADA'];
const ESTADOS_PEDIDO: readonly string[] = ['PENDIENTE', 'LISTO', 'ENTREGADO', 'ANULADO'];

function leerItem(v: unknown): ItemCuenta | null {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['descripcion'] !== 'string' ||
    typeof v['cantidad'] !== 'number' ||
    typeof v['importe'] !== 'number'
  ) {
    return null;
  }
  const sin = Array.isArray(v['sinAcompanamientos']) ? v['sinAcompanamientos'] : [];
  return {
    id: v['id'],
    descripcion: v['descripcion'],
    cantidad: v['cantidad'],
    importe: v['importe'],
    nota: typeof v['nota'] === 'string' && v['nota'] ? v['nota'] : null,
    sin: sin
      .map((a) => (esObjeto(a) && typeof a['nombre'] === 'string' ? a['nombre'] : null))
      .filter((n): n is string => n !== null),
  };
}

function leerPedido(v: unknown): PedidoCuenta | null {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['estado'] !== 'string' ||
    !ESTADOS_PEDIDO.includes(v['estado']) ||
    typeof v['creadoEn'] !== 'string'
  ) {
    return null;
  }
  const items = Array.isArray(v['items']) ? v['items'] : [];
  return {
    id: v['id'],
    estado: v['estado'] as EstadoPedido,
    creadoEn: v['creadoEn'],
    items: items.map(leerItem).filter((i): i is ItemCuenta => i !== null),
  };
}

/** `parse` del httpResource. Una cuenta sin forma valida es un error (no hay nada parcial que mostrar). */
export function leerCuenta(json: unknown): Cuenta {
  if (
    !esObjeto(json) ||
    typeof json['id'] !== 'number' ||
    (json['tipo'] !== 'MESA' && json['tipo'] !== 'PARA_LLEVAR') ||
    typeof json['estado'] !== 'string' ||
    !ESTADOS_CUENTA.includes(json['estado']) ||
    typeof json['total'] !== 'number' ||
    typeof json['abiertaEn'] !== 'string'
  ) {
    throw new Error('GET /cuentas/{id} no devolvio una cuenta');
  }
  const pedidos = Array.isArray(json['pedidos']) ? json['pedidos'] : [];
  return {
    id: json['id'],
    tipo: json['tipo'],
    mesa: typeof json['mesa'] === 'number' ? json['mesa'] : null,
    cliente: typeof json['cliente'] === 'string' ? json['cliente'] : null,
    estado: json['estado'] as EstadoCuenta,
    total: json['total'],
    abiertaEn: json['abiertaEn'],
    pedidos: pedidos.map(leerPedido).filter((p): p is PedidoCuenta => p !== null),
  };
}
