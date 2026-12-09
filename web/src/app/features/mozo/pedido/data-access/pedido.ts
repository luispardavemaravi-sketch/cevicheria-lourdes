import type { Producto } from './carta';

export const NOTA_MAXIMA = 80;
/** Nombre del cliente de un pedido para llevar (HU-08). */
export const CLIENTE_MAXIMO = 30;
export const CANTIDAD_MAXIMA = 99;

/**
 * Una linea del pedido que se arma en el celular. Sin precios ni totales: el front no calcula dinero (regla 3);
 * el total lo devuelve el backend al registrar.
 */
export interface Linea {
  /** producto + presentacion: tocar otra vez el mismo producto suma a la misma linea. */
  readonly clave: string;
  readonly productoId: number;
  readonly presentacionId: number | null;
  readonly descripcion: string;
  readonly cantidad: number;
  readonly nota: string;
  /** Ids de acompanamientos que se quitan (HU-09). No cambia el precio (RN-01). */
  readonly sin: readonly number[];
}

export function claveDe(productoId: number, presentacionId: number | null): string {
  return `${productoId}:${presentacionId ?? '-'}`;
}

/** Suma una unidad (o crea la linea). */
export function agregar(
  lineas: readonly Linea[],
  producto: Producto,
  presentacionId: number | null = null,
): Linea[] {
  const clave = claveDe(producto.id, presentacionId);
  const existente = lineas.find((l) => l.clave === clave);
  if (existente) {
    return cambiarCantidad(lineas, clave, existente.cantidad + 1);
  }
  const presentacion = producto.presentaciones.find((p) => p.id === presentacionId);
  return [
    ...lineas,
    {
      clave,
      productoId: producto.id,
      presentacionId,
      descripcion: presentacion ? `${producto.nombre} ${presentacion.nombre}` : producto.nombre,
      cantidad: 1,
      nota: '',
      sin: [],
    },
  ];
}

/** 0 quita la linea; nunca pasa de 99 (limite del backend). */
export function cambiarCantidad(
  lineas: readonly Linea[],
  clave: string,
  cantidad: number,
): Linea[] {
  if (cantidad <= 0) {
    return lineas.filter((l) => l.clave !== clave);
  }
  return lineas.map((l) =>
    l.clave === clave ? { ...l, cantidad: Math.min(CANTIDAD_MAXIMA, cantidad) } : l,
  );
}

export function ajustar(
  lineas: readonly Linea[],
  clave: string,
  cambios: { nota: string; sin: readonly number[] },
): Linea[] {
  const nota = cambios.nota.trim().slice(0, NOTA_MAXIMA);
  return lineas.map((l) => (l.clave === clave ? { ...l, nota, sin: [...cambios.sin] } : l));
}

export function unidades(lineas: readonly Linea[]): number {
  return lineas.reduce((n, l) => n + l.cantidad, 0);
}

/** items de PedidoMesaRequest y NuevoPedidoRequest. Campos vacios se omiten. */
function items(lineas: readonly Linea[]): object[] {
  return lineas.map((l) => ({
    productoId: l.productoId,
    ...(l.presentacionId !== null ? { presentacionId: l.presentacionId } : {}),
    cantidad: l.cantidad,
    ...(l.nota ? { nota: l.nota } : {}),
    ...(l.sin.length > 0 ? { sinAcompanamientos: [...l.sin] } : {}),
  }));
}

/** Cuerpo de POST /pedidos/mesa (abre la cuenta, HU-07). */
export function cuerpoPedidoMesa(mesa: number, lineas: readonly Linea[]): object {
  return { mesa, items: items(lineas) };
}

/** Cuerpo de POST /cuentas/{id}/pedidos (agrega a la cuenta abierta, HU-10). */
export function cuerpoNuevoPedido(lineas: readonly Linea[]): object {
  return { items: items(lineas) };
}

/** Cuerpo de POST /pedidos/para-llevar (HU-08): queda pendiente de pago y no va a cocina hasta pagarse (RN-03). */
export function cuerpoParaLlevar(cliente: string, lineas: readonly Linea[]): object {
  return { cliente: cliente.trim(), items: items(lineas) };
}
