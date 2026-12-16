import { API } from '../../../../core/http/api';

export const rutaCuenta = (id: number) => `${API}/cuentas/${id}`;
export const rutaPedidosDeCuenta = (id: number) => `${API}/cuentas/${id}/pedidos`;
export const rutaTaper = (id: number) => `${API}/cuentas/${id}/taper`;
export const rutaAnularCuenta = (id: number) => `${API}/cuentas/${id}/anulacion`;
export const rutaCambiarMesa = (id: number) => `${API}/cuentas/${id}/mesa`;
export const rutaAnularItem = (pedidoId: number, itemId: number) =>
  `${API}/pedidos/${pedidoId}/items/${itemId}`;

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

/** CuentaAnuladaResponse de POST /cuentas/{id}/anulacion (HU-31, RN-20). */
export interface CuentaAnulada {
  readonly cuentaId: number;
  readonly tipo: 'MESA' | 'PARA_LLEVAR';
  readonly mesa: number | null;
  readonly cliente: string | null;
  readonly estado: string;
  readonly total: number;
  readonly motivo: string;
  readonly anuladaPor: number;
  readonly anuladaEn: string;
  readonly pedidosRetiradosDeCocina: number;
}

/** ItemAnuladoResponse de DELETE /pedidos/{id}/items/{itemId} (HU-12, RN-10). */
export interface ItemAnulado {
  readonly pedidoId: number;
  readonly itemId: number;
  readonly estadoPedido: string;
  readonly importeAnulado: number;
  readonly cuentaId: number;
  readonly totalCuenta: number;
  readonly motivo: string;
  readonly anuladoPor: number;
  readonly anuladoEn: string;
  readonly retiradoDeCocina: boolean;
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
    cliente: typeof json['cliente'] === 'string' && json['cliente'] ? json['cliente'] : null,
    estado: json['estado'] as EstadoCuenta,
    total: json['total'],
    abiertaEn: json['abiertaEn'],
    pedidos: pedidos.map(leerPedido).filter((p): p is PedidoCuenta => p !== null),
  };
}

/** `parse` de POST /cuentas/{id}/anulacion (HU-31). */
export function leerCuentaAnulada(json: unknown): CuentaAnulada {
  if (
    !esObjeto(json) ||
    typeof json['cuentaId'] !== 'number' ||
    (json['tipo'] !== 'MESA' && json['tipo'] !== 'PARA_LLEVAR') ||
    typeof json['estado'] !== 'string' ||
    typeof json['total'] !== 'number' ||
    typeof json['motivo'] !== 'string' ||
    typeof json['anuladaPor'] !== 'number' ||
    typeof json['anuladaEn'] !== 'string' ||
    typeof json['pedidosRetiradosDeCocina'] !== 'number'
  ) {
    throw new Error('POST /cuentas/anulacion no devolvio la estructura esperada');
  }
  return {
    cuentaId: json['cuentaId'],
    tipo: json['tipo'],
    mesa: typeof json['mesa'] === 'number' ? json['mesa'] : null,
    cliente: typeof json['cliente'] === 'string' && json['cliente'] ? json['cliente'] : null,
    estado: json['estado'],
    total: json['total'],
    motivo: json['motivo'],
    anuladaPor: json['anuladaPor'],
    anuladaEn: json['anuladaEn'],
    pedidosRetiradosDeCocina: json['pedidosRetiradosDeCocina'],
  };
}

/** `parse` de DELETE /pedidos/{id}/items/{itemId} (HU-12). */
export function leerItemAnulado(json: unknown): ItemAnulado {
  if (
    !esObjeto(json) ||
    typeof json['pedidoId'] !== 'number' ||
    typeof json['itemId'] !== 'number' ||
    typeof json['estadoPedido'] !== 'string' ||
    typeof json['importeAnulado'] !== 'number' ||
    typeof json['cuentaId'] !== 'number' ||
    typeof json['totalCuenta'] !== 'number' ||
    typeof json['motivo'] !== 'string' ||
    typeof json['anuladoPor'] !== 'number' ||
    typeof json['anuladoEn'] !== 'string' ||
    typeof json['retiradoDeCocina'] !== 'boolean'
  ) {
    throw new Error('DELETE /pedidos/items no devolvio la estructura esperada');
  }
  return {
    pedidoId: json['pedidoId'],
    itemId: json['itemId'],
    estadoPedido: json['estadoPedido'],
    importeAnulado: json['importeAnulado'],
    cuentaId: json['cuentaId'],
    totalCuenta: json['totalCuenta'],
    motivo: json['motivo'],
    anuladoPor: json['anuladoPor'],
    anuladoEn: json['anuladoEn'],
    retiradoDeCocina: json['retiradoDeCocina'],
  };
}
