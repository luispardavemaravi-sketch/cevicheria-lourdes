import { API } from '../../../../core/http/api';

/** La carta entera cabe en una pagina (maximo 100 del backend): el local tiene unas decenas de productos. */
export const RUTA_CARTA = `${API}/productos?size=100`;
export const RUTA_PEDIDO_MESA = `${API}/pedidos/mesa`;
export const RUTA_PARA_LLEVAR = `${API}/pedidos/para-llevar`;

export type Categoria = 'PLATO' | 'BEBIDA';

export interface Presentacion {
  readonly id: number;
  readonly nombre: string;
  /** Precio del backend: solo se formatea. */
  readonly precio: number;
}

export interface Acompanamiento {
  readonly id: number;
  readonly nombre: string;
}

/** ProductoResponse de GET /productos, sin el taper (se agrega a la cuenta en F-09, HU-13). */
export interface Producto {
  readonly id: number;
  readonly nombre: string;
  readonly categoria: Categoria;
  /** null en BEBIDA: el precio va en cada presentacion (HU-04). */
  readonly precio: number | null;
  readonly disponible: boolean;
  readonly presentaciones: readonly Presentacion[];
  readonly acompanamientos: readonly Acompanamiento[];
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;

function leerConId(v: unknown): { id: number; nombre: string; precio: unknown } | null {
  return esObjeto(v) && typeof v['id'] === 'number' && typeof v['nombre'] === 'string'
    ? { id: v['id'], nombre: v['nombre'], precio: v['precio'] }
    : null;
}

function leerProducto(v: unknown): Producto | null {
  const base = leerConId(v);
  if (!base || !esObjeto(v)) {
    return null;
  }
  const categoria = v['categoria'];
  if ((categoria !== 'PLATO' && categoria !== 'BEBIDA') || v['activo'] === false) {
    return null;
  }
  const presentaciones = (Array.isArray(v['presentaciones']) ? v['presentaciones'] : [])
    .map(leerConId)
    .filter(
      (p): p is { id: number; nombre: string; precio: number } => typeof p?.precio === 'number',
    );
  const acompanamientos = (Array.isArray(v['acompanamientos']) ? v['acompanamientos'] : [])
    .map(leerConId)
    .filter((a): a is { id: number; nombre: string; precio: unknown } => a !== null)
    .map(({ id, nombre }) => ({ id, nombre }));
  if (categoria === 'BEBIDA' && presentaciones.length === 0) {
    return null; // pedir una bebida exige presentacion (HU-04)
  }
  return {
    id: base.id,
    nombre: base.nombre,
    categoria,
    precio: typeof base.precio === 'number' ? base.precio : null,
    disponible: v['disponible'] !== false,
    presentaciones,
    acompanamientos,
  };
}

/** `parse` del httpResource: PaginaResponse -> productos pedibles, en el orden del backend (por nombre). */
export function leerCarta(json: unknown): Producto[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /productos no devolvio una pagina');
  }
  return json['contenido'].map(leerProducto).filter((p): p is Producto => p !== null);
}

/** PedidoRegistradoResponse: lo que la pantalla usa del 201. */
export interface PedidoRegistrado {
  readonly cuentaId: number;
  readonly totalCuenta: number;
  readonly pedido: { readonly id: number; readonly estado: string };
}
